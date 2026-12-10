#!/usr/bin/env python3
"""pytest 分片并行跑(发版基线 pytest 套件用;不引入任何第三方依赖)。

N 个 pytest 进程各收集全量用例,由 astropy/tests/conftest.py 的分片钩子按同一份耗时表做同一次确定性分法、
各跑自己那片(见该文件「分片并行」注释)。本脚本只管:起 N 个进程 → 等齐 → 合并结果。
  · 退出码:任一片非 0 → 取第一个非 0(某片恰好分不到用例的 5 不算错,只要合计跑了用例);
  · 末行摘要与单进程 pytest 同形「N passed, M skipped, K warnings in Xs (0:MM:SS)」,秒数 = 墙钟,后缀标片数与最慢一片;
  · junit:各片的 testsuite 合进一份(给「需服务金标逐文件 0 skip」核查用,与单进程同一份结构);
  · 耗时表:各片实测的 {nodeid: 秒} 合并后覆写 --durations(下一轮分法用);某片红了也照写(红片的耗时同样有效)。
用法:
  pytest_sharded.py --astropy <Horosa-Web/astropy> --shards N --junit <合并后的 xml> --durations <耗时表 json>
                    --logdir <各片日志目录> [--python <解释器>] [-- <追加给 pytest 的参数…>]
  pytest_sharded.py --seed-from-junit <旧 junit xml> --astropy <…> --durations <耗时表 json>   从单进程 junit 生成首份耗时表
  pytest_sharded.py --self-test
"""
import argparse, json, os, pathlib, re, signal, subprocess, sys, tempfile, time
import xml.etree.ElementTree as ET

SUMMARY_RX = re.compile(r"=*\s*(?P<body>(?:\d+ \w+(?:, )?)+) in (?P<sec>[\d.]+)s")
COUNT_RX = re.compile(r"(\d+) (\w+)")


def parse_summary(text):
    """取 pytest 末尾摘要里的计数 {passed: n, skipped: m, ...};找不到 → None。"""
    for line in reversed(text.splitlines()):
        m = SUMMARY_RX.search(line)
        if m:
            out = {}
            for n, k in COUNT_RX.findall(m.group("body")):
                k = {"warning": "warnings", "error": "errors"}.get(k, k)
                out[k] = out.get(k, 0) + int(n)
            return out
    return None


ORDER = ("failed", "passed", "skipped", "deselected", "xfailed", "xpassed", "warnings", "errors")


def format_summary(counts, wall, n, slowest):
    keys = [k for k in ORDER if counts.get(k)] + sorted(k for k in counts if k not in ORDER and counts[k])
    keys = [k for k in keys if k != "deselected"]   # 分片时各片互相 deselect,合计无意义
    body = ", ".join(f"{counts[k]} {('warning' if k == 'warnings' and counts[k] == 1 else k)}" for k in keys) or "no tests ran"
    w = int(round(wall))
    return f"{body} in {wall:.2f}s ({w // 3600}:{w % 3600 // 60:02d}:{w % 60:02d}) · 分 {n} 片并行,最慢一片 {slowest:.0f}s"


def merge_junit(paths, out):
    """各片 testsuite 合进一份;模块级跳过(收集时就跳,如缺可选库)每片都收集一遍、各记一条 → 同名的只留一条。
    返回合并后的计数 {passed, failed, errors, skipped}(按用例数,不按片求和)。"""
    root = ET.Element("testsuites")
    seen_skip = set()
    counts = {"passed": 0, "failed": 0, "errors": 0, "skipped": 0}
    for p in paths:
        try:
            t = ET.parse(p).getroot()
        except (ET.ParseError, OSError):
            continue
        suites = [t] if t.tag == "testsuite" else list(t.iter("testsuite"))
        for s in suites:
            for tc in list(s.findall("testcase")):
                key = (tc.get("classname", ""), tc.get("name", ""))
                if tc.find("skipped") is not None:
                    if key in seen_skip:
                        s.remove(tc); continue
                    seen_skip.add(key); counts["skipped"] += 1
                elif tc.find("failure") is not None:
                    counts["failed"] += 1
                elif tc.find("error") is not None:
                    counts["errors"] += 1
                else:
                    counts["passed"] += 1
            root.append(s)
    ET.ElementTree(root).write(out, encoding="utf-8", xml_declaration=True)
    return counts


def nodeid_from_junit(astropy, classname, name):
    """junit 的 classname(tests.test_x[.Cls…])+ name → pytest nodeid(tests/test_x.py[::Cls…]::name)。"""
    parts = classname.split(".")
    for i in range(len(parts), 0, -1):
        rel = "/".join(parts[:i]) + ".py"
        if (pathlib.Path(astropy) / rel).is_file():
            return "::".join([rel] + parts[i:] + [name])
    return None


def seed_from_junit(astropy, xml, out):
    t = ET.parse(xml).getroot()
    d = {}
    for tc in t.iter("testcase"):
        nid = nodeid_from_junit(astropy, tc.get("classname", ""), tc.get("name", ""))
        if nid:
            d[nid] = round(d.get(nid, 0.0) + float(tc.get("time") or 0.0), 4)
    pathlib.Path(out).write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    return len(d)


def run(args, extra):
    astropy = pathlib.Path(args.astropy).resolve()
    logdir = pathlib.Path(args.logdir); logdir.mkdir(parents=True, exist_ok=True)
    n = max(1, int(args.shards))
    py = args.python or sys.executable
    if os.sep in py:
        py = str(pathlib.Path(py).resolve())   # 子进程 cwd 是 astropy,相对路径要先按调用方 cwd 解开
    procs = []
    t0 = time.time()

    def _stop(signum, _frame):
        # 被中断(上层基线收到 Ctrl-C 后发 TERM)→ 各片一并停下,不留孤儿接着写日志 / junit
        for _k, pp, _l, _x, _s in procs:
            if pp.poll() is None:
                pp.terminate()
        for _k, pp, _l, _x, _s in procs:
            try:
                pp.wait(timeout=20)
            except subprocess.TimeoutExpired:
                pp.kill()
        sys.exit(128 + signum)
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    for k in range(1, n + 1):
        env = dict(os.environ)
        env["HOROSA_PYTEST_SHARD"] = f"{k}/{n}"
        env["HOROSA_PYTEST_DURATIONS"] = str(args.durations)
        env["HOROSA_PYTEST_DURATIONS_OUT"] = str(logdir / f"durations.{k}.json")
        xml = logdir / f"junit.{k}.xml"
        for stale in (xml, logdir / f"durations.{k}.json"):
            if stale.exists():
                stale.unlink()
        log = open(logdir / f"shard{k}.log", "w", encoding="utf-8")
        cmd = [py, "-m", "pytest", "-q", "tests/", "-p", "no:cacheprovider", "-rs", f"--junitxml={xml}"] + extra
        p = subprocess.Popen(cmd, cwd=str(astropy), env=env, stdout=log, stderr=subprocess.STDOUT)
        procs.append((k, p, log, xml, time.time()))
    ends = {}
    for k, p, log, _xml, st in procs:
        p.wait(); log.close(); ends[k] = time.time() - st
    wall = time.time() - t0
    counts, rcs, tails = {}, [], []
    for k, p, _log, _xml, _st in procs:
        text = (logdir / f"shard{k}.log").read_text(encoding="utf-8", errors="replace")
        c = parse_summary(text) or {}
        for key, v in c.items():
            counts[key] = counts.get(key, 0) + v
        rcs.append((k, p.returncode))
        tails.append(f"--- 片 {k}/{n} rc={p.returncode} {ends[k]:.0f}s:{(text.strip().splitlines() or [''])[-1]}")
    ran = sum(v for key, v in counts.items() if key in ("passed", "failed", "errors", "xfailed", "xpassed", "skipped"))
    rc = 0
    for k, r in rcs:
        if r == 5 and ran > 0:
            continue
        if r != 0:
            rc = r; break
    if ran == 0 and rc == 0:
        rc = 5
    # 各片日志原样拼进标准输出(红的那片能直接在基线日志里看到失败详情)
    for k, _p, _log, _xml, _st in procs:
        sys.stdout.write(f"===== 片 {k}/{n} =====\n")
        sys.stdout.write((logdir / f"shard{k}.log").read_text(encoding="utf-8", errors="replace"))
    jc = merge_junit([x for _k, _p, _l, x, _s in procs if x.exists()], args.junit)
    if sum(jc.values()):
        # 计数以合并后的 junit 为准(去掉各片重复记的模块级跳过);告警各片同源,取最大一片的数
        warns = max((parse_summary((logdir / f"shard{k}.log").read_text(encoding="utf-8", errors="replace")) or {}).get("warnings", 0)
                    for k in range(1, n + 1))
        counts = {k: v for k, v in jc.items() if v}
        if warns:
            counts["warnings"] = warns
    merged = {}
    for k in range(1, n + 1):
        f = logdir / f"durations.{k}.json"
        if f.exists():
            try:
                merged.update(json.loads(f.read_text(encoding="utf-8")))
            except ValueError:
                pass
    if merged:
        tmp = pathlib.Path(str(args.durations) + ".tmp")
        tmp.write_text(json.dumps(merged, ensure_ascii=False), encoding="utf-8"); tmp.replace(args.durations)
    sys.stdout.write("\n".join(tails) + "\n")
    sys.stdout.write(format_summary(counts, wall, n, max(ends.values()) if ends else 0.0) + "\n")
    return rc


def _plan_self_test():
    """分片计划(在 astropy/tests/conftest.py 里,各片进程各算一遍)的覆盖合同:每个用例恰好分到一片、确定性、大文件被切开。"""
    import importlib.util, random
    conf = pathlib.Path(__file__).resolve().parents[2] / "Horosa-Web" / "astropy" / "tests" / "conftest.py"
    if not conf.exists():
        return
    spec = importlib.util.spec_from_file_location("_horosa_conftest_for_plan", str(conf))
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    rnd = random.Random(7)
    ids, dur = [], {}
    for f in range(40):
        for t in range(rnd.randint(1, 30)):
            nid = f"tests/test_f{f}.py::test_{t}[p{t % 3}]"
            ids.append(nid)
            if rnd.random() < 0.7:
                dur[nid] = rnd.random() * (40 if f == 3 else 1)   # f3 是大文件
    for n in (1, 2, 6, 7, 50):
        own = mod._plan_shards(ids, n, dur)
        assert set(own) == set(ids) and all(0 <= v < n for v in own.values()), n   # 不漏、片号合法(dict 天然不重)
        assert own == mod._plan_shards(list(ids), n, dict(dur)), n                 # 确定性:各片进程算出同一份
    own = mod._plan_shards(ids, 6, dur)
    assert len({own[x] for x in ids if x.startswith("tests/test_f3.py")}) > 1, "大文件应切成几段分到不同片"
    assert mod._plan_shards(ids, 3, {}) and set(mod._plan_shards(ids, 3, {})) == set(ids)   # 没有耗时表也照分


def self_test():
    _plan_self_test()
    s = "....\n=== 12 passed, 2 skipped, 1 warning in 3.21s ===\n"
    assert parse_summary(s) == {"passed": 12, "skipped": 2, "warnings": 1}, parse_summary(s)
    assert parse_summary("1 failed, 3 passed, 5 deselected in 0.5s") == {"failed": 1, "passed": 3, "deselected": 5}
    assert parse_summary("no summary here") is None
    line = format_summary({"passed": 6836, "skipped": 10, "warnings": 1, "deselected": 9000}, 301.4, 6, 290)
    assert line.startswith("6836 passed, 10 skipped, 1 warning in 301.40s (0:05:01)"), line
    assert "deselected" not in line
    with tempfile.TemporaryDirectory() as d:
        dp = pathlib.Path(d)
        (dp / "tests").mkdir(); (dp / "tests" / "test_a.py").write_text("")
        assert nodeid_from_junit(d, "tests.test_a", "test_x[1]") == "tests/test_a.py::test_x[1]"
        assert nodeid_from_junit(d, "tests.test_a.TestK", "test_y") == "tests/test_a.py::TestK::test_y"
        assert nodeid_from_junit(d, "tests.nope", "t") is None
        for i in (1, 2):
            (dp / f"j{i}.xml").write_text(f'<testsuites><testsuite name="pytest" tests="1"><testcase classname="tests.test_a" name="t{i}" time="0.1"/></testsuite></testsuites>')
        skip = '<testcase classname="" name="tests.test_b"><skipped message="collection skipped"/></testcase>'
        (dp / "j3.xml").write_text(f'<testsuites><testsuite name="pytest">{skip}</testsuite></testsuites>')
        (dp / "j4.xml").write_text(f'<testsuites><testsuite name="pytest">{skip}<testcase classname="tests.test_a" name="t4"><failure message="x"/></testcase></testsuite></testsuites>')
        c = merge_junit([dp / "j1.xml", dp / "j2.xml", dp / "j3.xml", dp / "j4.xml", dp / "missing.xml"], dp / "m.xml")
        names = sorted(tc.get("name") for tc in ET.parse(dp / "m.xml").getroot().iter("testcase"))
        assert names == ["t1", "t2", "t4", "tests.test_b"], names
        assert c == {"passed": 2, "failed": 1, "errors": 0, "skipped": 1}, c
        assert seed_from_junit(d, dp / "m.xml", dp / "dur.json") == 3
    print("pytest_sharded self-test ok")
    return 0


def main(argv):
    extra = []
    if "--" in argv:
        i = argv.index("--"); extra = argv[i + 1:]; argv = argv[:i]
    ap = argparse.ArgumentParser()
    ap.add_argument("--astropy"); ap.add_argument("--shards", default="6"); ap.add_argument("--junit")
    ap.add_argument("--durations"); ap.add_argument("--logdir"); ap.add_argument("--python")
    ap.add_argument("--seed-from-junit"); ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    if a.seed_from_junit:
        print(f"耗时表 {seed_from_junit(a.astropy, a.seed_from_junit, a.durations)} 条 → {a.durations}")
        return 0
    if not (a.astropy and a.junit and a.durations and a.logdir):
        ap.error("--astropy / --junit / --durations / --logdir 必填")
    return run(a, extra)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
