#!/usr/bin/env python3
"""Verify the desktop launcher console state skeleton.

The launcher is a release surface. This check keeps the default, dynamic
progress, ready, and failed states tied to the same UI skeleton.
"""

from __future__ import annotations

import argparse
import contextlib
import json
import pathlib
import socket
import sys
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Callable

from playwright.sync_api import sync_playwright


ROOT = pathlib.Path(__file__).resolve().parents[1]
WEB_ROOT = ROOT / "web"


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


@contextlib.contextmanager
def serve_web() -> str:
    port = free_port()

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            super().__init__(*args, directory=str(WEB_ROOT), **kwargs)

        def log_message(self, *_args: Any) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{port}/index.html"
    finally:
        server.shutdown()
        server.server_close()


COLLECT_JS = r"""(label) => {
  const q = (sel) => document.querySelector(sel);
  const vis = (sel) => { const el = q(sel); return !!el && getComputedStyle(el).display !== 'none' && !el.closest('.hidden'); };
  const text = (sel) => (q(sel)?.textContent || '').trim();
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  const outside = ['.lx-main', '.lx-panel', '.lx-foot', '.lx-tools', '.lx-art']
    .filter((sel) => vis(sel))
    .filter((sel) => { const b = q(sel).getBoundingClientRect(); return b.left < -1 || b.top < -1 || b.right > vw + 1 || b.bottom > vh + 1; });
  return {
    label,
    tone: document.body.dataset.launcherTone || '',
    panel: document.body.dataset.panel || '',
    title: text('#heroTitle'),
    modeTag: text('#heroModeTag'),
    pct: text('#progressPct'),
    fillWidth: q('#progressFill')?.style.width || '',
    ariaNow: q('#progressBar')?.getAttribute('aria-valuenow') || '',
    arc: q('.lx-arc')?.style.strokeDasharray || '',
    indeterminate: document.body.classList.contains('is-indeterminate'),
    sub: text('#progressSubtitle'),
    enterVisible: vis('#enterMainBtn'),
    enter: text('#enterMainBtn'),
    reviewVisible: vis('#assetReviewPanel'),
    reviewContinue: text('#reviewContinueBtn'),
    adminNoteVisible: vis('#reviewAdminNote'),
    recoveryVisible: vis('#recoveryPanel'),
    recoveryTitle: text('#recoveryTitle'),
    recoveryStatus: text('#recoveryStatus'),
    cta: text('#primaryCtaLabel'),
    ctaVisible: vis('#primaryCtaBtn'),
    repairBtnVisible: vis('#recoveryPrimaryBtn'),
    repairBtn: text('#recoveryPrimaryBtn'),
    secondary: [...document.querySelectorAll('#recoverySecondaryActions button')].map((b) => b.textContent.trim()),
    raw: text('#recoveryRawError'),
    stopVisible: getComputedStyle(q('.lx-stop')).display !== 'none',
    dotVisible: vis('#diagnosticDot'),
    glyph: !!q('#armHost .lx-glyph') && getComputedStyle(q('#armHost .lx-glyph')).maskImage !== 'none',
    steps: [...document.querySelectorAll('[data-step]')].map((node) => ({
      step: node.dataset.step,
      cls: node.className,
      name: node.querySelector('.step-name')?.textContent || ''
    })),
    logs: [...document.querySelectorAll('#statusLog .log-row')].map((node) => node.className + ' ' + node.textContent.replace(/\s+/g, ' ').trim()),
    outside,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    overflowY: document.documentElement.scrollHeight > document.documentElement.clientHeight
  };
}"""


def fail(errors: list[str], message: str) -> None:
    errors.append(message)


def require_common(data: dict[str, Any], errors: list[str]) -> None:
    if not data["glyph"]:
        fail(errors, f"{data['label']}: Xingque glyph is missing from the center of the armillary sphere")
    if data["overflowX"] or data["overflowY"] or data["outside"]:
        fail(errors, f"{data['label']}: layout overflows the 1280x800 viewport: {data['outside']}")


def step(data: dict[str, Any], step_no: int) -> dict[str, str]:
    return next(item for item in data["steps"] if item["step"] == str(step_no))


def require_progress(data: dict[str, Any], pct: int, errors: list[str]) -> None:
    # 三处读数必须同一个真实进度:大数字、外圈进度弧、读屏用的 progressbar
    arc_pct = data["arc"].replace(",", " ").split()[0] if data["arc"] else ""
    if data["fillWidth"] != f"{pct}%" or data["ariaNow"] != str(pct) or arc_pct != str(pct):
        fail(errors, f"{data['label']}: progress readouts disagree with backend value {pct}: {data['fillWidth']} / {data['ariaNow']} / {data['arc']}")


# 🔴 2026-12:启动页改版(浑天仪居中,外圈子午环 = 进度环;审查 / 出错改左右两栏)。
# 本校验器随之改成对新骨架断言,判据强度不降:进度三处读数一致、四步状态逐格精确、出错面板
# 写明「卡在哪一步」且首选动作 / 次要动作按载荷给出、原始错误原文可查、版面不出 1280×800。
# 旧骨架里的「图标出现两处」「至少 3 条日志」「重建 Runtime 绿按钮」「来源 pkg 摘要行」随旧版面一并退役:
# 前两条是旧版面的装饰性要求(旧日志不足 3 条时还会补造带时间戳的假记录),后两条的语义并入新判据
# (出错首选动作、离线就绪的组件版本写在进度说明里)。
# 同轮独立审查补上状态迁移(出错→确认 / 出错→重试 / 出错→就绪)与壳层通用失败的真实载荷形状;
# 「离线组件已就位」改判为一条信息(离线来源每次启动都会先发它、随后才启动服务),真就绪只认 __horosaReady。

def check_default(data: dict[str, Any], errors: list[str]) -> None:
    require_common(data, errors)
    require_progress(data, 8, errors)
    if data["tone"] != "launch" or data["pct"] != "8%" or data["panel"] != "none":
        fail(errors, f"default state mismatch: {data}")
    if data["enterVisible"] or data["recoveryVisible"] or data["reviewVisible"]:
        fail(errors, "default state must not show the enter button or any side panel")
    if data["title"] != "正在打开星阙" or data["modeTag"] != "日常启动":
        fail(errors, "default title / mode tag must read as an in-progress launch")
    if "is-active" not in step(data, 1)["cls"] or any("is-active" in step(data, no)["cls"] for no in (2, 3, 4)):
        fail(errors, "default pipeline must only activate step 1")


def check_dynamic(data: dict[str, Any], pct: int, active_step: int, errors: list[str]) -> None:
    require_common(data, errors)
    require_progress(data, pct, errors)
    if data["pct"] != f"{pct}%" or data["indeterminate"]:
        fail(errors, f"{data['label']}: big number must track the real backend value")
    if data["tone"] != "launch" or data["enterVisible"] or data["recoveryVisible"] or data["reviewVisible"]:
        fail(errors, f"{data['label']}: dynamic progress must stay live without the enter button or side panels")
    if "is-active" not in step(data, active_step)["cls"] or not all("is-complete" in step(data, no)["cls"] for no in range(1, active_step)):
        fail(errors, f"{data['label']}: expected steps before {active_step} complete and step {active_step} active")


def check_waiting(data: dict[str, Any], errors: list[str]) -> None:
    require_common(data, errors)
    if data["pct"] != "请稍候" or not data["indeterminate"]:
        fail(errors, f"waiting state must say 请稍候 instead of a fake percentage: {data['pct']}")
    if "算不出百分比" not in data["sub"]:
        fail(errors, "waiting state must explain why there is no percentage")
    if data["arc"].replace(",", " ").split()[:1] != ["20"]:
        fail(errors, f"waiting state must light a short travelling segment, not the progress arc: {data['arc']}")
    if data["enterVisible"] or any("is-complete" in step(data, no)["cls"] for no in (3, 4)):
        fail(errors, "waiting state must not look finished (service is not ready yet)")


def check_offline_components(data: dict[str, Any], errors: list[str]) -> None:
    # 离线来源每次启动都会先报「离线组件已就位」,随后才启动服务 —— 这时不许亮进入按钮、不许把进度拉满
    require_common(data, errors)
    require_progress(data, 8, errors)
    if data["tone"] != "launch" or data["enterVisible"] or data["modeTag"] != "离线安装":
        fail(errors, f"offline components notice must not look like the app is ready: {data}")
    if any("is-complete" in step(data, no)["cls"] for no in (2, 3, 4)):
        fail(errors, "offline components notice must not tick the remaining steps")
    if "本机组件 3.16.1 来自离线包" not in data["sub"]:
        fail(errors, "offline components notice must keep the offline package component version")


def check_ready(data: dict[str, Any], errors: list[str]) -> None:
    require_common(data, errors)
    require_progress(data, 100, errors)
    if data["tone"] != "ready" or data["pct"] != "100%" or data["title"] != "已准备好" or data["recoveryVisible"]:
        fail(errors, f"ready state mismatch: {data}")
    if not data["enterVisible"] or data["enter"] != "进入主界面":
        fail(errors, "ready state must expose the enter-main-window button")
    if not all("is-complete" in step(data, no)["cls"] for no in (1, 2, 3, 4)):
        fail(errors, "ready state must mark every pipeline step complete")
    if "is-highlight" not in step(data, 4)["cls"]:
        fail(errors, "ready state must lightly highlight handoff step 4")


def check_error(data: dict[str, Any], errors: list[str]) -> None:
    require_common(data, errors)
    if data["tone"] != "error" or data["panel"] != "error" or not data["recoveryVisible"]:
        fail(errors, f"failed state must switch to the error panel: {data}")
    if data["recoveryTitle"] != "这次启动没有完成" or data["recoveryStatus"] != "卡在「检查程序」这一步":
        fail(errors, f"failed state must say where it stopped: {data['recoveryTitle']} / {data['recoveryStatus']}")
    if not data["ctaVisible"] or data["cta"] != "打开诊断中心" or not data["repairBtnVisible"] or data["repairBtn"] != "重建本机组件":
        fail(errors, "generic failure must lead with diagnostics and keep the rebuild action")
    if "is-failed" not in step(data, 1)["cls"] or any("is-active" in step(data, no)["cls"] for no in (2, 3, 4)):
        fail(errors, "failed state must mark the running step failed and nothing after it active")
    if not data["stopVisible"] or not data["dotVisible"]:
        fail(errors, "failed state must mark the stop point on the ring and flag diagnostics")
    if "runtime jar 哈希不符" not in data["raw"] or not any("log-row--error" in row and "runtime jar 哈希不符" in row for row in data["logs"]):
        fail(errors, "failed state must keep the raw error text in details and the process log")


def check_offline_repair(data: dict[str, Any], errors: list[str]) -> None:
    require_common(data, errors)
    if not data["recoveryVisible"] or "本机组件不完整" not in data["recoveryTitle"]:
        fail(errors, f"offline repair must show the backend's own title: {data['recoveryTitle']}")
    if data["recoveryStatus"] != "卡在「本机组件」这一步" or "is-failed" not in step(data, 2)["cls"]:
        fail(errors, "offline repair must stop at the component step")
    if data["cta"] != "重新安装离线包" or data["repairBtnVisible"]:
        fail(errors, "offline repair must lead with reinstalling the offline package (no duplicate button)")
    if data["secondary"] != ["打开诊断中心", "显示本机组件", "显示数据目录"]:
        fail(errors, f"offline repair secondary actions mismatch: {data['secondary']}")


def check_review(data: dict[str, Any], errors: list[str]) -> None:
    require_common(data, errors)
    if data["panel"] != "review" or not data["reviewVisible"]:
        fail(errors, "review must switch to the confirmation panel")
    if data["reviewContinue"] != "替换 1 项并继续" or not data["adminNoteVisible"]:
        fail(errors, f"review must count the chosen items and warn about the admin password: {data['reviewContinue']}")
    if "is-pending" not in step(data, 2)["cls"] or not data["stopVisible"]:
        fail(errors, "review must pause at the component step and mark the stop point")


def check_error_then_review(data: dict[str, Any], errors: list[str]) -> None:
    # 出错后点重建 → 壳要你先确认:确认面板必须露出来(出错面板让位),否则后端会一直等
    require_common(data, errors)
    if data["panel"] != "review" or not data["reviewVisible"] or data["recoveryVisible"] or data["tone"] != "launch":
        fail(errors, f"review after an error must replace the error panel: panel={data['panel']} tone={data['tone']}")


def check_error_then_retry(data: dict[str, Any], errors: list[str]) -> None:
    # 出错后壳切到修复模式并报进度:出错面板收起,四步与进度重新走
    require_common(data, errors)
    require_progress(data, 42, errors)
    if data["tone"] != "launch" or data["recoveryVisible"] or data["modeTag"] != "组件修复":
        fail(errors, f"retry after an error must leave the error state: tone={data['tone']} tag={data['modeTag']}")
    if any("is-failed" in item["cls"] for item in data["steps"]) or "is-active" not in step(data, 2)["cls"]:
        fail(errors, "retry after an error must clear the failed step and track progress again")


def check_error_then_ready(data: dict[str, Any], errors: list[str]) -> None:
    check_ready(data, errors)


def check_state_then_error(data: dict[str, Any], errors: list[str]) -> None:
    # 壳层通用失败的真实形状:kind 是 repair_in_progress、带 recoveryKind —— 必须进出错面板,不能当成修复中
    require_common(data, errors)
    if data["tone"] != "error" or not data["recoveryVisible"] or data["recoveryTitle"] != "这次准备没有按预期完成":
        fail(errors, f"backend generic failure payload must open the error panel: {data['recoveryTitle']}")
    if data["cta"] != "打开诊断中心" or "boom" not in data["raw"]:
        fail(errors, "backend generic failure must lead with diagnostics and keep the raw error")


ERROR_STR_JS = "window.__horosaError('runtime jar 哈希不符');"

GENERIC_FAILURE_JS = """window.__horosaError({ kind: 'repair_in_progress', badge: '需要处理', title: '这次准备没有按预期完成',
  summary: '星阙 还没有准备好，但当前数据和诊断入口都已经保留。', detail: '你可以先查看诊断信息，必要时再重新准备本机组件。',
  recommendation: '如果这是首次启动或刚完成更新，先查看诊断中心通常会更稳妥。', installSource: null,
  recoveryKind: 'generic_failure', primaryAction: 'open_diagnostics', secondaryActions: ['reveal_data', 'reveal_runtime'],
  rawError: 'boom: service did not start' })"""

READY_JS = "window.__horosaReady(location.href.split('#')[0] + '#ready')"

REVIEW_JS = """window.__horosaPresentReview({ mode: 'install',
  defaultSelections: { installed_app: 'replace', shared_runtime: 'keep' },
  items: [
    { kind: 'installed_app', label: '星阙 App', state: 'outdated', replaceRecommended: true, requiresAdmin: true, details: '已装 3.14.0 → 新版 3.16.0', path: '/Applications/星阙.app' },
    { kind: 'shared_runtime', label: '共享本机组件', state: 'healthy', replaceRecommended: false, requiresAdmin: true, details: '3.16.0-runtime1', path: '/Users/Shared/Horosa/runtime' }
  ], blockingIssues: [] })"""

OFFLINE_REPAIR_JS = """window.__horosaState({ kind: 'offline_repair_required', badge: '离线修复',
  title: '本机组件不完整，当前无法继续打开 星阙', summary: '共享本机组件缺失、损坏或版本不完整。',
  detail: '请优先重新运行离线安装包。', recommendation: '重新安装离线包是首选恢复方式。', installSource: 'pkg_offline',
  recoveryKind: 'offline_reinstall_required', primaryAction: 'reinstall_offline_package',
  secondaryActions: ['open_diagnostics', 'reveal_runtime', 'reveal_data'], rawError: 'shared runtime incomplete' })"""


def run(url: str, screenshot_dir: pathlib.Path | None) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    errors: list[str] = []
    states: list[tuple[str, str, Callable[[dict[str, Any], list[str]], None]]] = [
        ("default", "", check_default),
        (
            "dynamic-42",
            "window.__horosaProgress(42, '检查 runtime jar', false)",
            lambda data, errs: check_dynamic(data, 42, 2, errs),
        ),
        (
            "dynamic-73",
            "window.__horosaProgress(73, '启动本地服务', false)",
            lambda data, errs: check_dynamic(data, 73, 3, errs),
        ),
        ("waiting", "window.__horosaProgress(70, '启动本地服务', true)", check_waiting),
        (
            "offline-components",
            "window.__horosaState({ kind: 'offline_ready', installSource: 'pkg_offline', detail: '当前安装来源：离线安装包。本机组件版本 3.16.1 已可直接使用。' })",
            check_offline_components,
        ),
        ("ready", READY_JS, check_ready),
        ("runtime-error", ERROR_STR_JS, check_error),
        ("offline-repair", OFFLINE_REPAIR_JS, check_offline_repair),
        ("generic-failure", GENERIC_FAILURE_JS, check_state_then_error),
        ("review", REVIEW_JS, check_review),
        ("error-then-review", ERROR_STR_JS + REVIEW_JS, check_error_then_review),
        ("error-then-retry", ERROR_STR_JS + "window.__horosaMode('repair'); window.__horosaProgress(42, '重建本机组件', false);", check_error_then_retry),
        ("error-then-ready", ERROR_STR_JS + READY_JS, check_error_then_ready),
    ]

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        for name, setup, checker in states:
            page = browser.new_page(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
            page.goto(f"{url}?launcher-check={name}", wait_until="domcontentloaded")
            page.wait_for_timeout(160)
            if setup:
                page.evaluate(setup)
                page.wait_for_timeout(80)
            data = page.evaluate(COLLECT_JS, name)
            if screenshot_dir:
                screenshot_dir.mkdir(parents=True, exist_ok=True)
                screenshot_path = screenshot_dir / f"launcher-{name}.png"
                page.screenshot(path=str(screenshot_path), full_page=False)
                data["screenshot"] = str(screenshot_path)
            checker(data, errors)
            results.append(data)
            page.close()
        browser.close()

    if errors:
        print(json.dumps({"status": "failed", "errors": errors, "states": results}, ensure_ascii=False, indent=2))
        raise SystemExit(1)
    return results


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", help="Existing launcher URL to test")
    parser.add_argument("--screenshot-dir", type=pathlib.Path, help="Optional screenshot output directory")
    args = parser.parse_args()

    if args.url:
        results = run(args.url, args.screenshot_dir)
    else:
        with serve_web() as local_url:
            results = run(local_url, args.screenshot_dir)
    print(json.dumps({"status": "ok", "states": results}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
