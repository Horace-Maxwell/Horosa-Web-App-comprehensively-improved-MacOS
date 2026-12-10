#!/usr/bin/env python3
"""本机临时端口「挑 + 占」(打包自检 / 包后核验用;多条打包流水线(各自的检出)同时跑也不会挑到同一个口)。

只「试绑一下就放开」的挑法有竞态:两条流水线同一时刻都看到 8890 空着,各自起服务时只有一个绑得上,另一个自检失败。
这里在试绑之外再做一次原子占位:<临时目录>/horosa-port-claim.<端口>/ 用 mkdir 建(建得出来 = 占到),里面记占位进程号;
占位的进程还活着 → 别人跳过这个口;进程已死(或没来得及写进程号)且占位超过 10 分钟 → 视为残留,挪开后重占。
整段「扫描 + 回收 + 占位」在 <临时目录>/horosa-port-claim.lock 上持内核文件锁串行做:回收是「读持有者 → 挪开 → 重建」三步,
不串行时两家可能一家刚重建、另一家按旧判断把新占位挪走,结果占到同一个口。
用法:
  port_claim.py claim <起> <止> --owner <进程号>     印出占到的端口(找不到退 1)
  port_claim.py release --owner <进程号>             放掉该进程占的全部端口(收尾调;进程退出后残留的由上面的过期规则回收)
  port_claim.py --self-test
"""
import fcntl, os, socket, sys, tempfile, time

STALE_SEC = 600


def claim_root():
    return os.environ.get("HOROSA_PORT_CLAIM_DIR") or tempfile.gettempdir()


def _alive(pid):
    try:
        os.kill(int(pid), 0)
        return True
    except (OSError, ValueError):
        return False


def _bindable(port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.bind(("127.0.0.1", port))
        return True
    except OSError:
        return False
    finally:
        s.close()


def _try_claim(d, owner):
    try:
        os.mkdir(d)
    except FileExistsError:
        return False
    with open(os.path.join(d, "pid"), "w") as f:
        f.write(str(owner))
    return True


def claim(lo, hi, owner):
    root = claim_root()
    with open(os.path.join(root, "horosa-port-claim.lock"), "a") as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)   # 进程退出即放;串行化扫描与回收
        return _claim_locked(root, lo, hi, owner)


def _claim_locked(root, lo, hi, owner):
    for port in range(lo, hi + 1):
        if not _bindable(port):
            continue
        d = os.path.join(root, f"horosa-port-claim.{port}")
        if _try_claim(d, owner):
            if _bindable(port):
                return port
            release_one(d)   # 占到后复核时口已被别人(非本机制的进程)绑走 → 放掉换下一个
            continue
        try:
            age = time.time() - os.path.getmtime(d)
        except OSError:
            continue
        try:
            holder = open(os.path.join(d, "pid")).read().strip()
        except OSError:
            holder = ""   # 建了目录、没来得及写进程号就死了的占位
        if age > STALE_SEC and not (holder and _alive(holder)):
            junk = f"{d}.stale.{os.getpid()}.{time.time_ns()}"
            try:
                os.rename(d, junk)
            except OSError:
                continue
            release_one(junk)
            if _try_claim(d, owner):
                if _bindable(port):
                    return port
                release_one(d)
    return None


def release_one(d):
    try:
        os.remove(os.path.join(d, "pid"))
    except OSError:
        pass
    try:
        os.rmdir(d)
    except OSError:
        pass


def release(owner):
    root = claim_root()
    n = 0
    try:
        names = os.listdir(root)
    except OSError:
        return 0
    for name in names:
        if not name.startswith("horosa-port-claim.") or ".stale." in name:
            continue
        d = os.path.join(root, name)
        try:
            if open(os.path.join(d, "pid")).read().strip() == str(owner):
                release_one(d); n += 1
        except OSError:
            pass
    return n


FALLBACK_RANGE = (18791, 18990)   # 首选口被占时的退路区间(页面口 + 1999 推出的后端口 20790 起,本机无服务)


def bind_http(handler, preferred, fallback=FALLBACK_RANGE):
    """审计脚本起本地静态服务:先占首选口(与旧的固定口同),被占(另一条预检 / 基线同时在跑)就在退路区间挑一个占住。
    返回 (httpd, 端口);进程退出时自动放掉占位。"""
    import atexit, socketserver
    owner = os.getpid()
    if not getattr(bind_http, "_atexit", False):
        atexit.register(release, owner); bind_http._atexit = True
    socketserver.TCPServer.allow_reuse_address = True
    for lo, hi in ((preferred, preferred), fallback):
        while True:
            port = claim(lo, hi, owner)
            if port is None:
                break
            try:
                return socketserver.TCPServer(("127.0.0.1", port), handler), port
            except OSError:   # 复核与真绑之间被不走占位的进程抢走 → 放掉,区间里接着挑
                release_one(os.path.join(claim_root(), f"horosa-port-claim.{port}"))
                lo = port + 1
                if lo > hi:
                    break
    raise OSError(f"挑不到空闲端口(首选 {preferred},退路 {fallback[0]}–{fallback[1]})")


def self_test():
    with tempfile.TemporaryDirectory() as td:
        os.environ["HOROSA_PORT_CLAIM_DIR"] = td
        s = socket.socket(); s.bind(("127.0.0.1", 0)); base = s.getsockname()[1]; s.close()
        lo, hi = base, base + 40
        me = os.getpid()
        a = claim(lo, hi, me); b = claim(lo, hi, me)
        assert a and b and a != b, (a, b)          # 同一区间连挑两次:第二次跳过已占的口
        busy = socket.socket(); busy.bind(("127.0.0.1", a + 0)); busy.listen(1)
        assert release(me) == 2
        c = claim(lo, hi, me)
        assert c != a, "正被监听的口不许挑"
        busy.close(); release(me)
        dead = 999999
        d = os.path.join(td, f"horosa-port-claim.{lo}"); os.mkdir(d); open(os.path.join(d, "pid"), "w").write(str(dead))
        assert claim(lo, lo, me) is None, "死进程的新鲜占位不抢(过期前)"
        old = time.time() - STALE_SEC - 5; os.utime(d, (old, old))
        assert claim(lo, lo, me) == lo, "死进程的过期占位可回收"
        alive = os.path.join(td, f"horosa-port-claim.{lo + 1}"); os.mkdir(alive); open(os.path.join(alive, "pid"), "w").write(str(os.getppid()))
        os.utime(alive, (old, old))
        assert claim(lo + 1, lo + 1, me) is None, "活进程的占位哪怕很旧也不抢"
        release(me)
        # 并发:多个进程同时在同一区间挑,结果两两不同
        import subprocess
        ps = [subprocess.Popen([sys.executable, __file__, "claim", str(lo), str(hi), "--owner", str(me)], stdout=subprocess.PIPE, text=True)
              for _ in range(8)]
        got = [p.communicate()[0].strip() for p in ps]
        assert all(got) and len(set(got)) == len(got), got
        assert release(me) == 8
        # bind_http:首选口空着 → 用首选;被占 → 退到退路区间
        import http.server
        h1, p1 = bind_http(http.server.SimpleHTTPRequestHandler, lo, (hi + 1, hi + 20))
        h2, p2 = bind_http(http.server.SimpleHTTPRequestHandler, lo, (hi + 1, hi + 20))
        assert p1 == lo and hi + 1 <= p2 <= hi + 20, (p1, p2)
        h1.server_close(); h2.server_close(); release(me)
    print("port_claim self-test ok")
    return 0


def main(argv):
    if argv[:1] == ["--self-test"]:
        return self_test()
    if len(argv) >= 5 and argv[0] == "claim" and argv[3] == "--owner":
        p = claim(int(argv[1]), int(argv[2]), argv[4])
        if p is None:
            return 1
        print(p)
        return 0
    if len(argv) >= 3 and argv[0] == "release" and argv[1] == "--owner":
        release(argv[2])
        return 0
    print(__doc__, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
