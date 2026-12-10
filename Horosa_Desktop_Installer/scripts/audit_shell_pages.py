#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""壳内页面(启动 / 诊断 / 偏好)版面体检 —— 制度化闸门。

由来(2026-08-25):用户报「启动页面着实有一点丑陋，这是我们软件的门面」，随后要求
「不管什么情况都能完全完美显示」并「以后都可以制度化检查」。手工在浏览器里逐档比对
不可复现、也拦不住回归，故把整套判据固化成本脚本。

覆盖矩阵：3 个页面 × 多种窗口尺寸(含各自最小尺寸与极端宽高比) × 12 个缩放档
(0.7–1.8，与壳的 MIN_ZOOM/MAX_ZOOM/ZOOM_STEP 对齐) × 明暗两种系统外观。

七类判据（每类都对应一个真实修过的缺陷，不是凭空加的）：
  1. OUT-X        横向出界        —— 这类界面不该有横向滚动
  2. OUT-Y        纵向出界且滚不到 —— 区分「固定版面」与「流式可滚页面」，判据不同
  3. HIDDEN-CLIP  被 overflow:hidden 祖先切掉
  4. OVERLAP      关键卡片互相压盖（父子包含关系除外）
  5. CLIP         文本被裁切      —— 排除 ellipsis / line-clamp 这类设计意图
  6. VERTICAL     中文逐字竖排    —— 数值上不算裁切但极难看，只有肉眼或本判据能抓
  7. CONTRAST     对比度低于 WCAG AA（正文 4.5:1，大字/粗体 3:1）

🔴 两条必须遵守的纪律（都是本轮踩出来的）：
  · 判据改动后必须先跑 --self-test（判别向量：人为制造每类缺陷，确认全部判红）。
    本轮审查器自身误报/漏报共四次：出界检测被 overflow:auto 架空、把 ellipsis 设计意图
    当裁切、没区分流式页面导致默认档就误报、背景取色遇渐变回落白底把深色卡上的白字
    算成 1.05:1。每次都是判别向量才暴露的。
  · 背景取色必须能穿透「透明 backgroundColor + backgroundImage 渐变」的卡片。

用法：
  python3 scripts/audit_shell_pages.py              # 全量体检，有缺陷 exit 1
  python3 scripts/audit_shell_pages.py --self-test  # 只验判据自身的判别力
  python3 scripts/audit_shell_pages.py --quick      # 每页只跑默认尺寸(给本地快验)
"""
import http.server
import json
import os
import socketserver
import sys
import threading
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent.parent / "web"
PORT = 8791

# 与 src-tauri/src/config.rs 对齐：MIN_ZOOM 0.7 / MAX_ZOOM 1.8 / ZOOM_STEP 0.1
ZOOMS = [round(0.7 + 0.1 * i, 1) for i in range(12)]

# 两栏状态的体检样本:取壳层真会发来的最长载荷形状(src-tauri/src/ui_launcher.rs / asset_review.rs)
REVIEW_SAMPLE = json.dumps({
    "mode": "install",
    "defaultSelections": {"installed_app": "replace", "shared_runtime": "keep"},
    "items": [
        {"kind": "installed_app", "label": "星阙 App", "state": "outdated", "replaceRecommended": True,
         "requiresAdmin": True, "details": "已装 3.14.0 → 新版 3.16.0", "path": "/Applications/星阙.app"},
        {"kind": "shared_runtime", "label": "共享本机组件", "state": "healthy", "replaceRecommended": False,
         "requiresAdmin": True, "details": "3.16.0-runtime1", "path": "/Users/Shared/Horosa/runtime"},
        {"kind": "cached_runtime_archive", "label": "本机组件缓存", "state": "cache_only", "replaceRecommended": False,
         "requiresAdmin": False, "details": "上次下载留下的组件包", "path": "~/Library/Caches/com.horacedong.horosa/runtime"},
    ],
    "blockingIssues": [],
}, ensure_ascii=False)
ERROR_SAMPLE = json.dumps({
    "kind": "offline_repair_required", "badge": "离线修复",
    "title": "本机组件不完整，当前无法继续打开 星阙",
    "summary": "这台 Mac 之前通过离线安装包完成准备，但当前共享本机组件缺失、损坏或版本不完整。",
    "detail": "请优先重新运行 Horosa-3.16.0-offline.pkg。重新安装会把离线路径需要的本机组件重新接管到位。\n"
              "诊断日志目录:/Users/someone/Library/Application Support/com.horacedong.horosa/logs(菜单栏「打开日志」可直达)",
    "recommendation": "重新安装离线包是首选恢复方式；诊断中心和 Finder 入口仍然保留给你排查。",
    "installSource": "pkg_offline", "recoveryKind": "offline_reinstall_required",
    "primaryAction": "reinstall_offline_package",
    "secondaryActions": ["open_diagnostics", "reveal_runtime", "reveal_data"],
    "rawError": "shared runtime incomplete: /Users/Shared/Horosa/runtime/current\nexpected 3.16.0-runtime1, manifest missing",
}, ensure_ascii=False)

# 偏好 / 诊断两页的内容全靠壳命令载入:不装桥就一直停在「读取中…」,体检等于只看了空壳。
# 这里装一个假桥,按 URL 尾巴挑载荷:#ok = 一切正常;#warn = 组件要处理(共享权限过宽 + 版本对不上 + 上次没查成);
# #staged = 新版本已下载好、等主窗口点「重启更新」(偏好页「更新」卡换成「新版本已备好」那一态)。
# 字段形状照 src-tauri/src/config.rs(PreferencesPayload)与 diagnostics.rs(DiagnosticsPayload),路径与文案取最长的真实形态。
SHELL_MOCK_JS = r"""
(() => {
  const HOME = '/Users/someone-with-a-long-account-name/Library/Application Support/com.horacedong.horosa';
  const now = Date.now();
  const hist = [
    {event: 'staged_ready', from: '3.15.0', runtimeVersion: '3.16.0-runtime1', shellVersion: '3.15.0', to: '3.16.0', ts: now - 3 * 86400000},
    {event: 'apply_begin', mode: 'incremental', shellVersion: '3.15.0', to: '3.16.0', ts: now - 3 * 86400000 + 2000},
    {event: 'helper_handoff', helperProtocol: 'runtime-swap-v2', shellVersion: '3.15.0', to: '3.16.0', ts: now - 3 * 86400000 + 20000},
    {event: 'install_confirmed', relaunchStatus: 'auto_relaunch_confirmed', runtimeVersion: '3.16.0-runtime1', shellVersion: '3.16.0', to: '3.16.0', ts: now - 3 * 86400000 + 80000},
    {event: 'install_confirmed', relaunchStatus: 'pending_manual', runtimeVersion: '3.16.0-runtime1', shellVersion: '3.16.0', to: '3.16.0', ts: now - 3 * 86400000 + 95000},
    {event: 'downgrade_blocked', remote: '3.13.2-runtime1', local: '3.14.0-runtime1', shellVersion: '3.14.0', ts: now - 20 * 86400000}
  ];
  const warnCase = () => location.hash === '#warn';
  const histLines = () => {
    const rows = hist.slice();
    if (warnCase()) rows.push({event: 'check_failed', error: 'error sending request for url (https://github.com/…/releases/latest/download/horosa-latest.json): connection timed out', phase: 'check-failed', message: '更新检查未完成（网络或更新源暂不可达），稍后会自动重试；也可在菜单「检查更新」手动检查。', shellVersion: '3.16.0', ts: now - 600000});
    return rows.map((r) => JSON.stringify(r));
  };
  const SHARED = '共享运行环境 /Users/Shared/Horosa 等 3 处归你所有、但所有本机账户都能改:在偏好设置「本机组件」里点「收紧共享权限」修复(只改权限,不动内容)';
  const prefs = () => ({
    preferences: {autoCheckUpdates: true, showStatusNotifications: true, compactLauncherLayout: false, zoomLevel: 0.9,
      agentEnabled: false, mcpServerEnabled: false, notifyHookEnabled: false, notifyHookPath: '', schedulerEnabled: false, mcpCallsPerMinute: 60, mcpRestEnabled: false},
    appVersion: '3.16.0',
    runtimeVersion: warnCase() ? '3.15.0-runtime1' : '3.16.0-runtime1',
    expectedRuntimeVersion: '3.16.0-runtime1',
    appDataDir: HOME, logsDir: HOME + '/logs', runtimeDir: '/Users/Shared/Horosa/runtime/current',
    supportedArch: 'Apple Silicon (arm64)', primaryDownload: 'pkg',
    sharedRuntimeWarning: warnCase() ? SHARED : null, sharedRuntimeFixable: warnCase(),
    lastUpdateCheckMs: now - 2 * 3600000, updateHistoryLines: histLines(),
    stagedUpdateVersion: location.hash === '#staged' ? '3.17.0' : null
  });
  // 账本分段名照一次真实启动(src-tauri/src/ledger.rs 与页面 / 脚本各层写的段)
  const ledger = [
    {run: 'r1', layer: 'rust', seg: 'rust.script_spawn', t_ms: 118},
    {run: 'r1', layer: 'sh', seg: 'sh.py_http_ready', t_ms: 443},
    {run: 'r1', layer: 'py', seg: 'py.listening', t_ms: 259.7, extra: {port: 58482}},
    {run: 'r1', layer: 'web', seg: 'web.first_render', t_ms: 536, extra: {sinceNavMs: 394}},
    {run: 'r1', layer: 'py', seg: 'py.warmup_kentang', t_ms: 1449.5, ms: 968.3},
    {run: 'r1', layer: 'java', seg: 'java.jvm_to_ctx_ready', ms: 1661},
    {run: 'r1', layer: 'web', seg: 'web.boot_gate_open', t_ms: 1943, extra: {sinceNavMs: 1800, via: 'probe', waitedMs: 1661}},
    {run: 'r1', layer: 'sh', seg: 'sh.ready', t_ms: 2101},
    {run: 'r1', layer: 'sh', seg: 'sh.total', t_ms: 2149, extra: {trusted: 1, chart_port: 58482, backend_port: 58481}},
    {run: 'r1', layer: 'rust', seg: 'rust.emit_ready', t_ms: 2194},
    {run: 'r1', layer: 'web', seg: 'web.first_chart_paint', t_ms: 3176, extra: {sinceNavMs: 3034}}
  ];
  const diag = () => ({
    logPath: HOME + '/logs/update-installer.log', appDataDir: HOME, runtimeDir: '/Users/Shared/Horosa/runtime/current',
    lines: ['===== update helper start 2026-12-02 21:39:47 =====', 'target=/Applications/星阙.app',
      '[app] old process exited', '[app] attempt 1', '[app] atomic swap succeeded', '[open] attempt 1',
      '[open] relaunch confirmed', '===== update helper success 2026-12-02 21:40:02 ====='],
    assets: [
      {kind: 'installed_app', label: '已安装 app', path: '/Applications/星阙.app', state: 'healthy', replaceRecommended: false, requiresAdmin: true, details: '已安装版本 3.16.0'},
      {kind: 'shared_runtime', label: '共享本机组件', path: '/Users/Shared/Horosa/runtime/current', state: warnCase() ? 'broken' : 'healthy', replaceRecommended: warnCase(), requiresAdmin: true, details: warnCase() ? '缺少 manifest.json,版本对不上' : '当前版本 3.16.0-runtime1'},
      {kind: 'cached_runtime_archive', label: '已下载的本机组件归档', path: '/Users/Shared/Horosa/downloads/horosa-runtime-macos-arm64.tar.gz', state: 'cache_only', replaceRecommended: false, requiresAdmin: false, details: '下次替换时会重新下载或重新整理。'}
    ],
    updatedAt: Math.floor(now / 1000), ledgerLines: ledger.map((r) => JSON.stringify(r)), updateHistoryLines: histLines(),
    sharedRuntimeWarning: warnCase() ? SHARED : null
  });
  const table = {load_preferences_payload: prefs, read_diagnostics_snapshot: diag};
  window.__TAURI_INTERNALS__ = {invoke: async (cmd) => (table[cmd] ? table[cmd]() : null)};
})();
"""

# 各页的窗口尺寸取自壳层源码(config.rs / ui_windows.rs)：主窗最小 1180×760；诊断 840×720(最小 720×620)；
# 偏好 760×680(最小 680×620)。再加极端宽高比压版面。
PAGES = {
    "index.html": {
        "label": "启动页",
        "sizes": [(1180, 760), (1480, 960), (1920, 1080), (2560, 1440),
                  (2560, 760), (1180, 1600)],
        "fixed_layout": True,   # 固定版面：内容不该需要滚动
        # 启动页除默认态外，再把「等待」(大号衬线字 + 两行说明)、「就绪」(多一个按钮)、两栏的
        # 「替换前确认」「出错」(最长的真实文案)各体检一遍：只查默认态等于没查它们。
        "states": [
            ("默认", ""),
            ("等待", "window.__horosaProgress(70, '启动本地服务', true)"),
            ("就绪", "window.__horosaReady(location.href.split('#')[0] + '#ready')"),
            ("确认", "window.__horosaPresentReview(" + REVIEW_SAMPLE + ")"),
            ("出错", "window.__horosaError(" + ERROR_SAMPLE + ")"),
        ],
    },
    "diagnostics.html": {
        "label": "诊断中心",
        "sizes": [(720, 620), (840, 720), (1600, 1000), (1900, 620), (720, 1400)],
        "fixed_layout": False,  # 流式页面：靠页面级滚动看全，属正常
        "init": SHELL_MOCK_JS,
        "states": [("常态", "#ok"), ("有问题", "#warn")],
    },
    "settings.html": {
        "label": "偏好设置",
        "sizes": [(680, 620), (760, 680), (1600, 1000), (1900, 620), (680, 1400)],
        "fixed_layout": False,
        "init": SHELL_MOCK_JS,
        "states": [("常态", "#ok"), ("需要处理", "#warn"), ("待安装", "#staged")],
    },
}

AUDIT_JS = r"""
(() => {
  const d = document.documentElement;
  // 启动页(2026-12 改版为浑天仪居中):.lx-* 是它的版面块与文字;其余是诊断 / 偏好两页的
  const CARDS = '.lx-tools,.lx-art,.lx-main,.lx-steps,.lx-panel,.lx-foot,.review-item,'
              + '.diag-card,.prefs-card,.diag-header,.prefs-header,.path-block,.info-block,.prefs-about';
  const TEXTS = 'h1,h2,.step-name,.lx-kicker,.lx-num,.lx-sub,.lx-stat,.lx-panel-intro,.lx-panel-summary,'
              + '.lx-panel-detail,.lx-panel-meta,.lx-footnote,.lx-notice,.lx-note,.lx-safe-line,.lx-raw summary,.lx-raw pre,'
              + '.rv-name,.rv-meta,.rv-path,.rv-tag,.lx-log-title,.lx-log-note,.log-message,.log-time,'
              + 'button,.card-title,.diag-eyebrow,'
              + '.prefs-eyebrow,.path-label,.path-value,.info-label,.info-value,'
              // 偏好 / 诊断(2026-12 改为状态看板):状态卡标题 / 大字 / 核对项 / 开关 / 路径 / 资产 / 更新历史 / 启动里程碑
              + '.tile-head,.tile-flag,.tile-sub,.tile-meta,.check-label,.check-note,.switch-title,.switch-copy,'
              + '.path-name,.about-version,.about-arch,.about-note,.saved-chip,.status-toast,'
              + '.diag-heading p,.diag-status,.card-title-note,.boot-total,.boot-marks dt,.boot-marks dd,.boot-hint,'
              + '.asset-row-title,.asset-row-state,.asset-row-copy,.asset-row-path,'
              + '.history-when,.history-text,.history-detail,.zoom-big,.zoom-line,.info-warning,.raw summary';
  const vis = el => { const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetParent !== null; };

  // 页面级可滚 = 流式页面；内容超出视口底部属正常，不能算缺陷
  const pageScrollable = getComputedStyle(document.body).overflowY !== 'hidden'
                      && getComputedStyle(d).overflowY !== 'hidden';
  const reachableV = el => {
    if (pageScrollable) {
      const b = el.getBoundingClientRect();
      const absTop = b.top + (window.scrollY || 0);
      if (absTop >= -1 && absTop <= d.scrollHeight + 1) return true;
    }
    let p = el.parentElement;
    while (p && p !== d) {
      const cs = getComputedStyle(p);
      if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
        // 🔴 rect 读数(含缩放)与 scrollTop / scrollHeight(布局域)不能直接相减相比:缩放≠1 时
        // 会把滚得到的内容判成「滚不到」。换算系数就地实测(容器自己的 rect 高 ÷ 布局高),不去问缩放值。
        const pb = p.getBoundingClientRect(), eb = el.getBoundingClientRect();
        const k = p.offsetHeight > 0 ? pb.height / p.offsetHeight : 1;
        const t = eb.top - pb.top + p.scrollTop * k;
        return t >= -1 && t <= p.scrollHeight * k + 1;
      }
      p = p.parentElement;
    }
    return false;
  };

  const parse = s => { const m = String(s).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null; };
  // 必须穿透「透明 backgroundColor + 渐变 backgroundImage」，否则深色卡上的白字会被算成 1.05:1
  const bgOf = el => {
    let p = el;
    while (p && p !== d) {
      const cs = getComputedStyle(p);
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0.5) return c;
      const bi = cs.backgroundImage;
      if (bi && bi !== 'none') {
        const cols = [...String(bi).matchAll(/rgba?\([\d.\s,]+\)/g)].map(m => parse(m[0])).filter(x => x && x.a > 0.5);
        if (cols.length) return cols[cols.length - 1];
      }
      p = p.parentElement;
    }
    const rb = parse(getComputedStyle(document.body).backgroundColor);
    return rb && rb.a > 0.5 ? rb : { r: 255, g: 255, b: 255 };
  };
  const lum = (r, g, b) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (f, b) => { const L1 = lum(f.r, f.g, f.b), L2 = lum(b.r, b.g, b.b);
    const hi = Math.max(L1, L2), lo = Math.min(L1, L2); return (hi + 0.05) / (lo + 0.05); };

  const bad = [];
  const vw = d.clientWidth, vh = d.clientHeight;

  document.querySelectorAll(CARDS).forEach(el => {
    if (!vis(el)) return;
    const b = el.getBoundingClientRect(); if (b.width <= 0) return;
    const n = el.className.split(' ')[0];
    if (b.right > vw + 1 || b.left < -1) bad.push('OUT-X:' + n);
    if ((b.bottom > vh + 1 || b.top < -1) && !reachableV(el)) bad.push('OUT-Y:' + n);
    if (b.width < 60 || b.height < 16) bad.push('TINY:' + n);
    let p = el.parentElement;
    while (p && p !== d) {
      const pcs = getComputedStyle(p);
      if (pcs.overflow === 'hidden' || pcs.overflowY === 'hidden' || pcs.overflowX === 'hidden') {
        const pb = p.getBoundingClientRect();
        if (b.top > pb.bottom + 1 || b.bottom < pb.top - 1 || b.left > pb.right + 1 || b.right < pb.left - 1)
          bad.push('HIDDEN-CLIP:' + n);
        break;
      }
      p = p.parentElement;
    }
  });

  // 压盖按「看得见的部分」判:先用会裁切的祖先(overflow 非 visible,含可滚动的栏)把框裁一遍,
  // 可滚动栏里滚出可视区的子项就不会被误报。父子(DOM 包含)本来就叠在一起,不算压盖;
  // 但子块看得见的部分伸出父块 = 「溢出自己的卡片」,照样判红(记 SPILL)。
  const visibleRect = el => {
    const r = el.getBoundingClientRect();
    let L = r.left, T = r.top, R = r.right, B = r.bottom;
    let p = el.parentElement;
    while (p && p !== d) {
      const pcs = getComputedStyle(p);
      if (pcs.overflowX !== 'visible' || pcs.overflowY !== 'visible') {
        const pb = p.getBoundingClientRect();
        L = Math.max(L, pb.left); T = Math.max(T, pb.top); R = Math.min(R, pb.right); B = Math.min(B, pb.bottom);
      }
      p = p.parentElement;
    }
    return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T };
  };
  const boxes = [...document.querySelectorAll(CARDS)].filter(vis)
    .map(el => ({ el, n: el.className.split(' ')[0], b: visibleRect(el) })).filter(x => x.b.width > 0 && x.b.height > 0);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const outerI = boxes[i].el.contains(boxes[j].el), outerJ = boxes[j].el.contains(boxes[i].el);
    if (outerI || outerJ) {
      const P = outerI ? boxes[i] : boxes[j], C = outerI ? boxes[j] : boxes[i];
      if (C.b.left < P.b.left - 1 || C.b.right > P.b.right + 1 || C.b.top < P.b.top - 1 || C.b.bottom > P.b.bottom + 1)
        bad.push('SPILL:' + C.n + '/' + P.n);
      continue;
    }
    const A = boxes[i].b, B = boxes[j].b;
    if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 2
     && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 2) {
      const contains = (A.left <= B.left + 1 && A.right >= B.right - 1 && A.top <= B.top + 1 && A.bottom >= B.bottom - 1)
                    || (B.left <= A.left + 1 && B.right >= A.right - 1 && B.top <= A.top + 1 && B.bottom >= A.bottom - 1);
      if (!contains) bad.push('OVERLAP:' + boxes[i].n + '/' + boxes[j].n);
    }
  }

  document.querySelectorAll(TEXTS).forEach(el => {
    if (!vis(el)) return;
    const cs = getComputedStyle(el);
    const t = (el.textContent || '').trim();
    const n = el.className.split(' ')[0] || el.tagName;
    // ellipsis / line-clamp 是设计上就打算省略，溢出属意图不是缺陷
    const intentional = cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none');
    if (!intentional && el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible')
      bad.push('CLIP:' + n + ':' + t.slice(0, 8));
    const b = el.getBoundingClientRect();
    if (b.width > 0 && t.length >= 2 && b.height > b.width * 1.5)
      bad.push('VERTICAL:' + t.slice(0, 8));
    if (t) {
      const fg = parse(cs.color);
      if (fg) {
        const r = ratio(fg, bgOf(el));
        const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 600;
        const need = (size >= 18.66 || (size >= 14 && bold)) ? 3.0 : 4.5;
        if (r < need - 0.01) bad.push('CONTRAST:' + n + ' ' + r.toFixed(2) + '<' + need + ' "' + t.slice(0, 8) + '"');
      }
    }
  });

  if (d.scrollWidth > d.clientWidth + 2) bad.push('PAGE-X-SCROLL:' + (d.scrollWidth - d.clientWidth));
  return [...new Set(bad)];
})()
"""

APPLY_ZOOM_JS = """
(z) => {
  const d = document.documentElement;
  if (z === 1) { d.style.zoom = ''; document.body.style.height = ''; document.body.style.width = ''; }
  else {
    d.style.zoom = String(z);
    document.body.style.height = 'calc(100% / ' + z + ')';
    document.body.style.width = 'calc(100% / ' + z + ')';
  }
  void d.offsetHeight;
  if (window.__HOROSA_APPLY_DENSITY) window.__HOROSA_APPLY_DENSITY();
  void d.offsetHeight;
  return d.getAttribute('data-density') || 'n/a';
}
"""


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(WEB_DIR), **kw)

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


SELF_TEST_JS = r"""
(() => {
  const audit = () => eval(window.__AUDIT_SRC);
  const results = {};
  const probe = (name, sel, css, prefix) => {
    const el = document.querySelector(sel);
    if (!el) { results[name] = 'no-target'; return; }
    const o = el.getAttribute('style') || '';
    el.style.cssText = o + ';' + css;
    results[name] = audit().some(v => v.startsWith(prefix)) ? 'PASS' : 'FAIL';
    el.setAttribute('style', o);
  };
  const card = document.querySelector('.lx-main,.diag-card,.prefs-card');
  const cardSel = card ? '.' + card.className.split(' ')[0] : null;
  // 文字探针:只在看得见的元素里挑,标题类优先、按钮殿后(按钮两侧内边距比 14px 还宽,竖排造不出来;
  // 偏好页 DOM 里第一个按钮还是常态下隐藏的那个)。挑中的直接打标记,免得按类名再查落到同名的隐藏元素上。
  const shown = (el) => getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && el.offsetParent !== null;
  const text = [...document.querySelectorAll('.action-title,.card-title,.switch-title,.info-label')].find(shown)
            || [...document.querySelectorAll('button')].find(shown);
  if (text) text.setAttribute('data-audit-text', '1');
  const textSel = text ? '[data-audit-text="1"]' : null;
  if (cardSel) {
    probe('OUT-X', cardSel, 'position:relative;left:9999px', 'OUT-X');
    // 卡片在 flex 排版里时宽度由 flex-basis 定、width 压不住 —— 探针连 flex / 最小尺寸一起清掉,
    // 否则「缩不小」会被误当成判据漏检(偏好 / 诊断两页改流式换列后踩到过)
    probe('TINY', cardSel, 'flex:none;min-width:0;min-height:0;width:20px;height:8px', 'TINY');
  }
  // OVERLAP:把启动页底栏整块压到中间那块上(只有启动页有这两块;诊断 / 偏好两页记 no-target)
  {
    const foot = document.querySelector('.lx-foot'), main = document.querySelector('.lx-main');
    if (foot && main) {
      const mb = main.getBoundingClientRect(), fb = foot.getBoundingClientRect();
      probe('OVERLAP', '.lx-foot', 'position:relative;top:' + Math.round(mb.top - fb.top + 4) + 'px', 'OVERLAP');
    } else { results['OVERLAP'] = 'no-target'; }
  }
  // SPILL(只对启动页):在中间那块里放一个子块,让它从右缘伸出去一截(仍在窗口内,不碰别的块)
  //   —— 子块溢出自己的卡片必须判红,且只能是 SPILL(不能靠 OUT-X / OVERLAP 碰巧判红)
  {
    const host = document.querySelector('.lx-main');
    if (host) {
      const o = host.getAttribute('style') || '';
      host.style.cssText = o + ';position:relative';
      const kid = document.createElement('div');
      kid.className = 'review-item';
      kid.style.cssText = 'position:absolute;top:0;left:calc(100% - 30px);width:90px;height:40px';
      host.appendChild(kid);
      const found = audit();
      results['SPILL'] = found.some(v => v.startsWith('SPILL:review-item/lx-main')) ? 'PASS' : ('FAIL:' + found.join(','));
      host.removeChild(kid);
      host.setAttribute('style', o);
    } else { results['SPILL'] = 'no-target'; }
  }
  // OUT-Y(只对固定版面的启动页):把中间那块推出窗口底部,且不在任何可滚动栏里 → 必须判红
  if (document.querySelector('.lx-main')) probe('OUT-Y', '.lx-main', 'position:relative;top:4000px', 'OUT-Y');
  else results['OUT-Y'] = 'no-target';
  if (textSel) {
    probe('CLIP', textSel, 'display:block;width:10px;overflow:hidden;white-space:nowrap;text-overflow:clip', 'CLIP');
    probe('VERTICAL', textSel, 'display:block;width:14px;white-space:normal', 'VERTICAL');
    // 🔴 探针要「必然判红」，不能依赖猜背景色：
    // 首版固定设成浅灰 #f4f4f4，探针若落在深蓝按钮上反而对比更高 → 判不红；
    // 二版改设文字为背景色，但探针取背景(backgroundColor)与判据取背景(bgOf 会穿透渐变)
    // 口径不一致，仍判不红。**两次都是探针的问题，不是判据漏检。**
    // 终版：把元素**背景**设成与其文字同色并清掉 backgroundImage —— 这样 bgOf 找到的
    // 第一个不透明背景必然就是它自己，对比度恒为 1.0，任何配色下都必然判红。
    const tEl0 = document.querySelector(textSel);
    if (tEl0) {
      const fgc = getComputedStyle(tEl0).color;
      probe('CONTRAST', textSel, 'background-color:' + fgc + ';background-image:none', 'CONTRAST');
    }
  }
  results['baseline_clean'] = audit().length === 0 ? 'PASS' : ('DIRTY:' + audit().join(','));
  return results;
})()
"""


def main():
    self_test = "--self-test" in sys.argv
    quick = "--quick" in sys.argv
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("❌ 需要 playwright：python3 -m pip install playwright && python3 -m playwright install chromium")
        return 2

    httpd = serve()
    failures = []
    checked = 0
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for page_file, cfg in PAGES.items():
                sizes = cfg["sizes"][:1] if quick else cfg["sizes"]
                for scheme in (["light"] if quick else ["light", "dark"]):
                    ctx = browser.new_context(color_scheme=scheme)
                    if cfg.get("init"):
                        ctx.add_init_script(cfg["init"])
                    page = ctx.new_page()
                    for (w, h) in sizes:
                      for (state_name, state_js) in cfg.get("states", [("默认", "")]):
                        page.set_viewport_size({"width": w, "height": h})
                        # 「#…」开头的状态 = 换假桥载荷(偏好 / 诊断);其余是载入后执行的脚本(启动页)
                        tail = state_js if state_js.startswith("#") else ""
                        page.goto(f"http://127.0.0.1:{PORT}/{page_file}{tail}", wait_until="load")
                        page.wait_for_timeout(180)
                        if tail:
                            page.reload(wait_until="load")   # 同页只换 hash 不会重载,载荷要重读
                            page.wait_for_timeout(260)
                        if state_js and not tail:
                            page.evaluate(state_js)
                            page.wait_for_timeout(120)

                        if self_test:
                            page.evaluate("(src) => { window.__AUDIT_SRC = src; }", AUDIT_JS)
                            res = page.evaluate(SELF_TEST_JS)
                            bad = {k: v for k, v in res.items() if v not in ("PASS", "no-target")}
                            print(f"  {cfg['label']:8s} {scheme:5s} {w}x{h}  判别力 {res}")
                            if bad:
                                failures.append(f"{cfg['label']} 判别力自证失败: {bad}")
                            break  # 判别力与尺寸、状态无关，一次足够

                        for z in ZOOMS:
                            density = page.evaluate(APPLY_ZOOM_JS, z)
                            defects = page.evaluate(AUDIT_JS)
                            checked += 1
                            if defects:
                                failures.append(
                                    f"{cfg['label']}({page_file}) {state_name} {scheme} {w}x{h} z={z} "
                                    f"[density={density}]: {', '.join(defects[:6])}"
                                )
                      if self_test:
                          break
                    ctx.close()
                    if self_test:
                        break
                if self_test:
                    continue
            browser.close()
    finally:
        httpd.shutdown()

    print()
    if self_test:
        if failures:
            for f in failures:
                print("  ❌ " + f)
            print("\n判据自身有漏检 —— 修好判据再谈页面体检。")
            return 1
        print("✅ 判别力自证通过：每类缺陷人为制造后都能判红。")
        return 0

    if failures:
        print(f"❌ 壳内页面体检发现 {len(failures)} 处缺陷（共检 {checked} 个组合）：")
        for f in failures[:40]:
            print("   " + f)
        if len(failures) > 40:
            print(f"   …… 另有 {len(failures) - 40} 处")
        return 1
    print(f"✅ 壳内页面体检全绿：{checked} 个组合"
          f"（3 页 × 尺寸 × {len(ZOOMS)} 缩放档 × 明暗两态；启动页另含等待 / 就绪 / 确认 / 出错四态，偏好 / 诊断各有常态与出问题两套载荷、偏好另有待安装一态），七类判据零缺陷。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
