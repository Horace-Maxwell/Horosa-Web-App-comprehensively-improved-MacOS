#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""主应用版面体检 —— 制度化闸门(壳内三页之外的另一半)。

由来(2026-08-27):用户旧 MacBook 在缩放 0.8 下全站底部一大条死带,新机同版正常。
既有护栏全绿却毫无察觉,原因有二,本脚本各补一条:

  ① preflight [177] 是**结构锁**(查 URL query 在不在、有没有 100vh),不看渲染结果;
     audit_shell_pages.py 会看渲染,但**只覆盖壳内三页,主应用一页都没进闸门**。
  ② 所有护栏都只跑一种引擎语义(Chromium)。而真机实测两台机器语义不同:
        E3  画面缩放、rect 跟着缩放   —— Chromium / 新机 Tahoe
        E2  画面缩放、rect **不**反映 —— 旧 MacBook(Safari 26.2)实测
     出事那段代码「clientHeight ÷ rect探针」在 E3 上恰好正确、在 E2 上算短 z 倍。
     只跑一种语义 ⇒ 这类缺陷在 CI 里天然不可见。

🔴 判据 FILL 是本次缺陷的直接对应:内容是否真的铺满了容器。既有七类判据里没有它,
   所以壳内三页 384 组合全绿也照样漏掉死带。

🔴 裁判不能被 shim 骗:E2 模型改写的是**页面看到的** getBoundingClientRect,
   判据自身走 window.__REAL_GBCR(shim 前保存的原始函数)取真实渲染坐标。

已知局限:E2 模型只能复现「rect 读数域」的差异,无法复现 `vh` 解析差异
(真机 WebKit 上 100vh = 布局视口即正确;Chromium 上 = 物理视口即偏小)。
主应用骨架不依赖 vh(preflight [177]① 已禁),故该局限不影响本闸门结论。

用法:
  python3 scripts/audit_app_layout.py              # 全量,有缺陷 exit 1
  python3 scripts/audit_app_layout.py --self-test  # 只验判据自身的判别力
  python3 scripts/audit_app_layout.py --quick      # 少量组合,本地快验
"""
import http.server
import svc_ports   # 本机后端端口单一来源(HOROSA_CHART_PORT / HOROSA_SERVER_PORT,缺省 8899 / 9999)
import socketserver
import sys
import threading
from pathlib import Path

DIST = Path(__file__).resolve().parent.parent.parent / "Horosa-Web" / "astrostudyui" / "dist-file"
PORT = 8793

# 与 src-tauri/src/config.rs 对齐:MIN_ZOOM 0.7 / MAX_ZOOM 1.8 / ZOOM_STEP 0.1
ZOOMS = [round(0.7 + 0.1 * i, 1) for i in range(12)]
# 主窗最小 1180×760(config.rs);再加常见与极端宽高比
SIZES = [(1180, 760), (1440, 900), (1728, 1117), (2560, 1440), (1180, 1400)]

# 壳注入的缩放实现:运行时从 shell_init.rs(窗口初始化脚本)的 [zoom-apply-fn:begin/end] 锚间抽取——体检永远测
# 「壳跑的那套」,零内嵌拷贝(历史教训:内嵌拷贝随壳演进悄悄漂移,「逐字对齐」注释成假话
# 而闸门毫无察觉)。锚缺失=硬失败 exit 2,不允许静默退回任何本地拷贝。
SHELL_INIT_RS = Path(__file__).resolve().parent.parent / "src-tauri" / "src" / "shell_init.rs"
APPLY_BEGIN = "[zoom-apply-fn:begin]"
APPLY_END = "[zoom-apply-fn:end]"


def extract_apply_zoom_js():
    if not SHELL_INIT_RS.exists():
        print(f"❌ 找不到 {SHELL_INIT_RS} —— 无法抽取壳缩放实现")
        return None
    text = SHELL_INIT_RS.read_text(encoding="utf-8")
    if APPLY_BEGIN not in text or APPLY_END not in text:
        print(f"❌ shell_init.rs 缺 {APPLY_BEGIN}/{APPLY_END} 抽取锚 —— 壳缩放段被改动却没保留锚")
        return None
    seg = text.split(APPLY_BEGIN, 1)[1].split(APPLY_END, 1)[0]
    # 去掉锚行残留的注释收尾(begin 行的 " */" 与 end 行的 "/* "),剩纯 JS(含 JS 注释,合法)
    seg = seg.split("*/", 1)[1].rsplit("/*", 1)[0]
    if "__HOROSA_APPLY_SHELL_ZOOM" not in seg:
        print("❌ 抽取段不含 __HOROSA_APPLY_SHELL_ZOOM —— 锚位错误")
        return None
    return seg


# 调用形态:先把抽取段包函数体 evaluate(挂上 window.__HOROSA_APPLY_SHELL_ZOOM),再逐档调用。
APPLY_CALL_JS = "(z) => { window.__HOROSA_APPLY_SHELL_ZOOM(z); return true; }"

# E2 引擎模型:画面照常缩放,但页面读到的 rect 回到布局域(= Chromium 值 ÷ z)。
# 数值依据真机实测:物理 720、z=0.8 时,1000px 元素在旧机量得 1000(Chromium 给 800,
# 800/0.8=1000 ✓);fixed 铺满在旧机量得 900(Chromium 给 720,720/0.8=900 ✓)。
E2_SHIM_JS = r"""
(() => {
  const real = Element.prototype.getBoundingClientRect;
  window.__REAL_GBCR = real;                 // 判据专用:未被改写的真实渲染坐标
  const zoomOf = () => {
    const z = parseFloat(document.documentElement.style.zoom);
    return (z && z > 0) ? z : 1;
  };
  Element.prototype.getBoundingClientRect = function () {
    const r = real.call(this);
    const z = zoomOf();
    if (z === 1) { return r; }
    return {
      left: r.left / z, top: r.top / z, right: r.right / z, bottom: r.bottom / z,
      width: r.width / z, height: r.height / z, x: r.x / z, y: r.y / z,
      toJSON() { return this; },
    };
  };
})();
"""

E3_SHIM_JS = r"""
(() => { window.__REAL_GBCR = Element.prototype.getBoundingClientRect; })();
"""

AUDIT_JS = r"""
(() => {
  const GB = (el) => window.__REAL_GBCR.call(el);   // 恒取真实渲染坐标,不受引擎模型影响
  const bad = [];
  const host = document.getElementById('mainContent');
  if (!host) { return ['NO-HOST:#mainContent 未渲染']; }

  const vw = window.innerWidth, vh = window.innerHeight;
  const hostBox = GB(host);

  // ① FILL —— 本次缺陷的直接判据:容器里**真的画了内容**的区域,是否铺到了底。
  //
  // 🔴 判据经过一次返工,教训值得留着:首版取「容器内渲染底边最大的元素」,结果恒判 100%
  // —— 因为 .workspaceOuter 是 height:100% 的包裹层,它永远贴底,而死带是**包裹层里面**
  // 的内容短了。拿旧产物一跑就全绿,等于没有判别力。
  // 现版改用 elementsFromPoint 逐点问「这个位置到底画了东西没有」:只命中包裹层 = 空白。
  // 实测(旧产物 · E2 语义):z=1.0 死带 2px/填充 100%;z=0.8 死带 182px/填充 78%;
  // z=0.7 死带 272px/填充 68% —— 填充比恰等于缩放值,与用户照片量出的比例一致。
  const WRAP = /workspaceOuter|workspaceInner/;
  const isWrap = (el) => !el || el === host || el === document.body
                      || el === document.documentElement || WRAP.test(String(el.className || ''));
  // 只看 #mainContent 里面最上层的那个元素:容器外的覆盖层(启动遮罩、浮动坞、弹层)既不能冒充「画了内容」,
  // 也不能把下面真的画了的内容挡成「空白」。遮罩还在时先等露出来是另一道(wait_main_exposed),两道各管一头。
  const topIn = (els) => els.find((e) => host.contains(e));
  let contentBottom = hostBox.top;
  const xs = [0.2, 0.35, 0.5, 0.65, 0.8].map((f) => hostBox.left + hostBox.width * f);
  for (let y = Math.floor(hostBox.bottom) - 2; y > hostBox.top; y -= 3) {
    let hit = false;
    for (const x of xs) {
      const t = topIn(document.elementsFromPoint(x, y));
      if (t && !isWrap(t)) { hit = true; break; }
    }
    if (hit) { contentBottom = y; break; }
  }
  if (hostBox.height > 100) {
    const filled = (contentBottom - hostBox.top) / hostBox.height;
    // 容差 6%:正常版面底部本有内边距;死带是 20%~30% 量级,区分度充足。
    if (filled < 0.94) {
      bad.push('FILL:内容仅铺满容器 ' + Math.round(filled * 100) + '%(底部死带 '
               + Math.round(hostBox.bottom - contentBottom) + 'px)');
    }
  }

  // ② 容器自身要贴住窗口底部(壳层/高度链断裂会在这里现形)
  if (hostBox.bottom < vh - 4) {
    bad.push('HOST-SHORT:容器底边距窗口底 ' + Math.round(vh - hostBox.bottom) + 'px');
  }

  // ③ WIDTH-FILL —— 对应用户说的「不会根据分辨率调整」:窗口变宽了,内容跟不跟。
  //
  // 这里**不判**文档级横向溢出:本应用 html/body 是 overflow:hidden,scrollWidth 永远
  // 不会超过 clientWidth,那条判据恒绿、毫无判别力(自检时判不红才发现);而且应用内部
  // 本就有合法的横向滚动区。留一条触发不了的判据只会制造虚假信心,故换成横向填充。
  let contentRight = hostBox.left;
  const ys = [0.25, 0.45, 0.65, 0.85].map((f) => hostBox.top + hostBox.height * f);
  for (let x = Math.floor(hostBox.right) - 2; x > hostBox.left; x -= 4) {
    let hit = false;
    for (const y of ys) {
      const t = topIn(document.elementsFromPoint(x, y));
      if (t && !isWrap(t)) { hit = true; break; }
    }
    if (hit) { contentRight = x; break; }
  }
  if (hostBox.width > 200) {
    const wf = (contentRight - hostBox.left) / hostBox.width;
    if (wf < 0.94) {
      bad.push('WIDTH-FILL:内容仅铺满容器宽度 ' + Math.round(wf * 100) + '%(右侧留白 '
               + Math.round(hostBox.right - contentRight) + 'px)');
    }
  }

  return bad;
})()
"""

# 量之前主内容区必须「露出来」:#mainContent 的中心与两个对角点上,最上层的元素都在它里面。
# 启动遮罩(「正在连接本地服务」,首个心跳回来前一直盖着全屏)这类覆盖层还在时,elementsFromPoint 命中的是遮罩:
# 内容被压到三成也照样「铺满」—— 判据自证 FILL / WIDTH-FILL 假红,正式体检则假绿。全量预检里后端忙、
# 首个心跳回来晚,固定等 900 ms 正好撞上(单跑恒绿;心跳拒连几秒即可稳定复现)。所以先等露出来,再等版面稳定。
MAIN_EXPOSED_JS = r"""
() => {
  const host = document.getElementById('mainContent');
  if (!host) { return false; }
  const GB = window.__REAL_GBCR || Element.prototype.getBoundingClientRect;
  const b = GB.call(host);
  if (b.width < 50 || b.height < 50) { return false; }
  return [[0.5, 0.5], [0.25, 0.75], [0.75, 0.25]].every(([fx, fy]) => {
    const el = document.elementFromPoint(b.left + b.width * fx, b.top + b.height * fy);
    return !!el && host.contains(el);
  });
}
"""
EXPOSED_WAIT_MS = 20000

# 遮罩判别自证:露出来的判据自己也得能判红 —— 盖一层全屏固定定位的块,必须判「没露出来」;拿掉必须判「露出来」。
COVER_JS = r"""
() => { const d = document.createElement('div'); d.id = '__audit_cover';
  d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#000';
  document.body.appendChild(d); }
"""
UNCOVER_JS = "() => { const d = document.getElementById('__audit_cover'); if (d) { d.remove(); } }"


def wait_main_exposed(page):
    try:
        page.wait_for_function(MAIN_EXPOSED_JS, timeout=EXPOSED_WAIT_MS)
        return True
    except Exception:  # noqa: BLE001 - 超时 = 一直被盖着,由调用方如实记失败
        return False


# 判别向量:人为制造每类缺陷,确认判据都能判红。判据改动后必须先跑这个。
SELF_TEST_JS = r"""
(() => {
  const audit = () => eval(window.__AUDIT_SRC);
  const out = {};
  const host = document.getElementById('mainContent');
  if (!host) { return { fatal: 'no #mainContent' }; }

  out['baseline_clean'] = audit().length === 0 ? 'PASS' : ('DIRTY:' + audit().join(','));

  // FILL:把真实内容压到只剩三成高 —— 正是死带的形状。
  // 注意要压**包裹层里的内容**而不是包裹层本身(压包裹层测不出东西,首版就栽在这)。
  const inner = host.querySelector('[class*=workspaceInner]') || host.firstElementChild;
  const victim = inner && inner.firstElementChild ? inner.firstElementChild : inner;
  if (victim) {
    const o = victim.getAttribute('style') || '';
    victim.style.cssText = o + ';height:30%;max-height:30%;overflow:hidden';
    out['FILL'] = audit().some(v => v.startsWith('FILL')) ? 'PASS' : 'FAIL';
    // 盖一层全屏块再量:覆盖层不许冒充内容(压缩照样判红),也不许把干净版面挡成空白(拿掉压缩必须照样干净)
    const cover = document.createElement('div');
    cover.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#000';
    document.body.appendChild(cover);
    const coveredRed = audit().some(v => v.startsWith('FILL'));
    victim.setAttribute('style', o);
    const coveredClean = audit().length === 0;
    cover.remove();
    out['FILL-UNDER-COVER'] = (coveredRed && coveredClean) ? 'PASS'
      : ('FAIL:压缩判红=' + coveredRed + ' 干净判绿=' + coveredClean);
  }

  // HOST-SHORT:让容器自己短一截。
  // 探针注意:#mainContent 是 flex 项,单给 height 会被 flex 拉回原高 —— 必须同时
  // flex:none 才真的变短(首版就漏了这个,判不红,是探针的问题不是判据漏检)。
  const o2 = host.getAttribute('style') || '';
  host.style.cssText = o2 + ';flex:none;height:40%;max-height:40%';
  out['HOST-SHORT'] = audit().some(v => v.startsWith('HOST-SHORT')) ? 'PASS' : 'FAIL';
  host.setAttribute('style', o2);

  // WIDTH-FILL:把内容压窄到六成 —— 「窗口变宽内容不跟随」的形状
  if (victim) {
    const o3 = victim.getAttribute('style') || '';
    victim.style.cssText = o3 + ';width:60%;max-width:60%;overflow:hidden';
    out['WIDTH-FILL'] = audit().some(v => v.startsWith('WIDTH-FILL')) ? 'PASS' : 'FAIL';
    victim.setAttribute('style', o3);
  }

  return out;
})()
"""


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(DIST), **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


def serve():
    # 首选固定口;被占(另一条预检 / 发版基线同时在跑)就经 port_claim 在退路区间挑一个占住,本模块 PORT 随之改成实际口
    global PORT
    import port_claim
    httpd, PORT = port_claim.bind_http(_Quiet, PORT)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


ENGINES = [("E3", E3_SHIM_JS), ("E2", E2_SHIM_JS)]


def backend_up():
    """本机 Java(:9999)+ Python(:8899)是否在监听。判据自证必须在「主应用能出内容」的前提下做:
    后端不在时主内容区塌成空态,人为压缩 30% 与原本就空 **测不出差别** → 报成「判据无判别力」,
    实际是环境不满足(2026-09-04 实抓:停后端后 FILL/WIDTH-FILL 自证必假红,起回即全绿)。"""
    import socket
    for port in (svc_ports.SERVER_PORT, svc_ports.CHART_PORT):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sk:
            sk.settimeout(1.0)
            if sk.connect_ex(("127.0.0.1", port)) != 0:
                return port
    # 监听 ≠ 能答(2026-10-06 实抓:别的项目的运行时占了 :8899,healthz 回 500,主应用照样无内容,
    # 自证按「判据无判别力」假红)。排盘服务必须 200 + JSON {"service": "chart"} 才算在。
    try:
        import json, urllib.request
        with urllib.request.urlopen(svc_ports.CHART_ROOT + "/healthz", timeout=3) as resp:
            body = json.loads(resp.read().decode("utf-8", "replace"))
        if not (isinstance(body, dict) and body.get("service") == "chart"):
            return "8899(在监听但不是排盘服务:healthz 答的不是 chart)"
    except Exception as exc:  # noqa: BLE001 - 任何不健康形态都按「不在」处理并说清楚
        return f"8899(在监听但不健康:healthz {type(exc).__name__};可能是别的项目的运行时占了口)"
    return None


def main():
    self_test = "--self-test" in sys.argv
    quick = "--quick" in sys.argv
    if not (DIST / "index.html").exists():
        print(f"❌ 找不到前端产物 {DIST}/index.html —— 先 npm run build:file")
        return 2
    missing = backend_up()
    if missing is not None:
        print(f"❌ 本机后端 :{missing} 不可用 —— 主应用无内容可渲染,版面判据与自证都不成立。")
        print("   先起后端:cd Horosa-Web && HOROSA_SKIP_UI_BUILD=1 ./start_horosa_local.sh")
        return 2
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("❌ 需要 playwright：python3 -m pip install playwright && python3 -m playwright install chromium")
        return 2

    apply_src = extract_apply_zoom_js()
    if apply_src is None:
        return 2
    apply_define_js = "() => { " + apply_src + " }"

    httpd = serve()
    failures, checked = [], 0
    env_blocked = False   # 主内容区一直被覆盖层盖着 = 环境不满足(不是判据或版面的毛病)
    sizes = SIZES[:1] if quick else SIZES
    zooms = [0.8, 1.0, 1.5] if quick else ZOOMS
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for code, shim in ENGINES:
                ctx = browser.new_context()
                ctx.add_init_script(shim)
                page = ctx.new_page()
                for (w, h) in sizes:
                    page.set_viewport_size({"width": w, "height": h})
                    page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="load")
                    try:
                        page.wait_for_selector("#mainContent", timeout=15000)
                    except Exception:
                        failures.append(f"{code} {w}x{h}: #mainContent 始终未渲染")
                        continue
                    if not wait_main_exposed(page):
                        failures.append(f"{code} {w}x{h}: 主内容区 {EXPOSED_WAIT_MS // 1000} 秒内一直被全屏覆盖层盖着"
                                        "(多半是本机后端没答心跳、启动遮罩没撤),版面无从量")
                        env_blocked = True
                        break   # 环境不满足:别的尺寸也一样被盖着,不再逐个各等 20 秒
                    page.wait_for_timeout(900)   # 等版面稳定(dva 首次 syncWorkspaceHeight)
                    page.evaluate(apply_define_js)   # 挂上壳抽取版 __HOROSA_APPLY_SHELL_ZOOM

                    if self_test:
                        exposed_clean = page.evaluate(MAIN_EXPOSED_JS)
                        page.evaluate(COVER_JS)
                        exposed_covered = page.evaluate(MAIN_EXPOSED_JS)
                        page.evaluate(UNCOVER_JS)
                        cover_verdict = "PASS" if (exposed_clean and not exposed_covered) else "FAIL"
                        print(f"  {code}  遮罩判别(盖上必判没露出来、拿掉必判露出来): {cover_verdict}")
                        if cover_verdict != "PASS":
                            failures.append(f"{code} 遮罩判别自证失败: 未盖={exposed_clean} 盖上={exposed_covered}")
                        page.evaluate("(src) => { window.__AUDIT_SRC = src; }", AUDIT_JS)
                        res = page.evaluate(SELF_TEST_JS)
                        bad = {k: v for k, v in res.items() if v != "PASS"}
                        print(f"  {code}  {w}x{h}  判别力 {res}")
                        if bad:
                            failures.append(f"{code} 判别力自证失败: {bad}")
                        # [FOLLOW-STUCK 自证] 钉死 #mainContent 宽后拖视口,增幅判据必须能判红
                        # (SELF_TEST_JS 已污染页面 → 先 reload 回干净态再演练)。
                        page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="load")
                        page.wait_for_selector("#mainContent", timeout=15000)
                        if not wait_main_exposed(page):
                            failures.append(f"{code} {w}x{h}: 重载后主内容区一直被全屏覆盖层盖着,FOLLOW-STUCK 自证无从做")
                            env_blocked = True
                            break
                        page.wait_for_timeout(900)
                        page.evaluate(
                            "() => { const m = document.getElementById('mainContent');"
                            " m.style.width = '800px'; m.style.maxWidth = '800px';"
                            " m.style.flex = 'none'; }")
                        fs_before = page.evaluate(
                            "() => window.__REAL_GBCR.call("
                            "document.getElementById('mainContent')).width")
                        page.set_viewport_size({"width": w + 240, "height": h + 160})
                        page.wait_for_timeout(500)
                        fs_after = page.evaluate(
                            "() => window.__REAL_GBCR.call("
                            "document.getElementById('mainContent')).width")
                        follow_verdict = "PASS" if (fs_after - fs_before < 200) else "FAIL"
                        print(f"  {code}  FOLLOW-STUCK 自证(钉宽拖窗须被判红): {follow_verdict}")
                        if follow_verdict != "PASS":
                            failures.append(
                                f"{code} FOLLOW-STUCK 自证失败: 钉宽后拖窗仍量出跟随"
                                f"({fs_before:.0f}→{fs_after:.0f}),判据无判别力")
                        break

                    for z in zooms:
                        page.evaluate(APPLY_CALL_JS, z)
                        page.wait_for_timeout(260)   # 等 resize/RO/rAF 重测拍重算
                        defects = page.evaluate(AUDIT_JS)
                        checked += 1
                        if defects:
                            failures.append(f"{code} {w}x{h} z={z}: {', '.join(defects[:4])}")

                    # [FOLLOW-STUCK] 拖窗跟随判据(直击「不随窗口变化」):缩放档下拖大视口,
                    # #mainContent 的真实(裁判域 __REAL_GBCR)宽度必须即时跟随且版面复审仍绿。
                    # 判别边界(诚实标注):Playwright/Chromium 视口变化必发 resize 事件,复现
                    # 不了 WKWebView 事件源冻结本身——那由壳侧 resize 桥+真机浮层读数覆盖;
                    # 本判据锁的是「事件到了但版面不跟」的回归(钉宽/订阅断/域混挂死)。
                    page.evaluate(APPLY_CALL_JS, 0.9)
                    page.wait_for_timeout(300)
                    fw_before = page.evaluate(
                        "() => { const m = document.getElementById('mainContent');"
                        " return m ? window.__REAL_GBCR.call(m).width : 0; }")
                    page.set_viewport_size({"width": w + 240, "height": h + 160})
                    page.wait_for_timeout(500)
                    fw_after = page.evaluate(
                        "() => { const m = document.getElementById('mainContent');"
                        " return m ? window.__REAL_GBCR.call(m).width : 0; }")
                    checked += 1
                    if fw_after - fw_before < 200:
                        failures.append(
                            f"{code} {w}x{h} FOLLOW-STUCK: 拖窗 +240 后 #mainContent 裁判宽 "
                            f"{fw_before:.0f}→{fw_after:.0f}(增幅<200,版面没跟随)")
                    else:
                        follow_defects = page.evaluate(AUDIT_JS)
                        if follow_defects:
                            failures.append(
                                f"{code} {w + 240}x{h + 160} z=0.9(拖窗后复审): "
                                f"{', '.join(follow_defects[:4])}")
                    page.evaluate(APPLY_CALL_JS, 1)
                ctx.close()
                if self_test or env_blocked:
                    break
            browser.close()
    finally:
        httpd.shutdown()

    print()
    if env_blocked:
        # 退出码 2 = 环境不满足(与「后端没起 / 没有产物」同一档),不报成判据漏检或版面缺陷
        for f in failures:
            print("  ❌ " + f)
        print("\n环境不满足:主内容区一直被覆盖层盖着 —— 先确认本机后端在答心跳(:9999 /heartbeat),再跑。")
        return 2
    if self_test:
        if failures:
            for f in failures:
                print("  ❌ " + f)
            print("\n判据自身有漏检 —— 修好判据再谈版面体检。")
            return 1
        print("✅ 判别力自证通过：每类缺陷人为制造后都能判红。")
        return 0

    if failures:
        print(f"❌ 主应用版面体检发现 {len(failures)} 处缺陷（共检 {checked} 个组合）：")
        for f in failures[:40]:
            print("   " + f)
        if len(failures) > 40:
            print(f"   …… 另有 {len(failures) - 40} 处")
        return 1
    print(f"✅ 主应用版面体检全绿：{checked} 个组合"
          f"（尺寸 × {len(ZOOMS)} 缩放档 × E2/E3 双引擎语义 + 逐组合拖窗跟随复审;"
          f" 缩放实现=运行时抽取 shell_init.rs 锚段,测的=跑的）。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
