//! 启动页:状态载荷、覆盖层渲染与各类启动事件。

use super::*;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum LauncherStateKind {
    LaunchReady,
    OfflineReady,
    OfflineReview,
    OfflineRepairRequired,
    RepairInProgress,
    UpdateReview,
    UpdateInProgress,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum RecoveryKind {
    OfflineReinstallRequired,
    RepairAvailable,
    GenericFailure,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum LauncherActionKind {
    ReinstallOfflinePackage,
    OpenDiagnostics,
    RevealData,
    RevealRuntime,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LauncherStatePayload {
    pub(crate) kind: LauncherStateKind,
    badge: String,
    pub(crate) title: String,
    pub(crate) summary: String,
    pub(crate) detail: String,
    recommendation: Option<String>,
    install_source: Option<InstallSource>,
    recovery_kind: Option<RecoveryKind>,
    primary_action: Option<LauncherActionKind>,
    secondary_actions: Vec<LauncherActionKind>,
    raw_error: Option<String>,
}

pub(crate) fn build_offline_ready_state(config: &ReleaseConfig) -> LauncherStatePayload {
    LauncherStatePayload {
        kind: LauncherStateKind::OfflineReady,
        badge: "离线安装已完成".to_string(),
        title: "这台 Mac 已准备好，可直接打开使用".to_string(),
        summary: "当前离线安装来源已经把所需本机组件准备到位，本次不会联网下载。".to_string(),
        detail: format!(
            "当前安装来源：{}。本机组件版本 {} 已可直接使用；如需修复，请重新安装离线包。",
            source_label(InstallSource::PkgOffline),
            config.runtime_version
        ),
        recommendation: Some(
            "后续日常打开会直接进入主界面，只有在你主动修复或更新时才会继续处理。".to_string(),
        ),
        install_source: Some(InstallSource::PkgOffline),
        recovery_kind: None,
        primary_action: None,
        secondary_actions: vec![
            LauncherActionKind::RevealRuntime,
            LauncherActionKind::RevealData,
        ],
        raw_error: None,
    }
}

pub(crate) fn build_offline_review_state(mode: AssetReviewMode) -> LauncherStatePayload {
    LauncherStatePayload {
        kind: LauncherStateKind::OfflineReview,
        badge: mode.title().to_string(),
        title: "已发现本机已有内容，请决定这次要替换哪些项目".to_string(),
        summary: "这次不会自动覆盖已有资产，只有你勾选为“替换”的内容才会被处理。".to_string(),
        detail: "离线路径下会尽量复用已经可用的本机组件，不会因为审查而自动转为联网准备。"
            .to_string(),
        recommendation: Some("如果这台 Mac 已经能正常使用，通常保留可复用内容就够了。".to_string()),
        install_source: Some(InstallSource::PkgOffline),
        recovery_kind: None,
        primary_action: None,
        secondary_actions: vec![
            LauncherActionKind::OpenDiagnostics,
            LauncherActionKind::RevealRuntime,
        ],
        raw_error: None,
    }
}

pub(crate) fn build_repair_in_progress_state() -> LauncherStatePayload {
    LauncherStatePayload {
        kind: LauncherStateKind::RepairInProgress,
        badge: "组件修复".to_string(),
        title: "正在整理并恢复本机组件".to_string(),
        summary: "星阙 会尽量保留当前数据，并在准备完成后自动回到主界面。".to_string(),
        detail: "技术细节和完整日志仍然可用，但会退到第二层，避免打断当前恢复流程。".to_string(),
        recommendation: None,
        install_source: None,
        recovery_kind: None,
        primary_action: None,
        secondary_actions: vec![],
        raw_error: None,
    }
}

pub(crate) fn build_update_review_state() -> LauncherStatePayload {
    LauncherStatePayload {
        kind: LauncherStateKind::UpdateReview,
        badge: "发现更新".to_string(),
        title: "已获取新版本信息，等待你确认是否开始更新".to_string(),
        summary: "这一步只负责检查和展示结果；只有你明确确认后，才会开始下载与替换。".to_string(),
        detail: "如果你选择稍后再说，本次不会下载任何资产，也不会替换当前 app 或本机组件。"
            .to_string(),
        recommendation: Some("确认开始后，星阙 才会进入下载、校验与重开流程。".to_string()),
        install_source: None,
        recovery_kind: None,
        primary_action: None,
        secondary_actions: vec![],
        raw_error: None,
    }
}

pub(crate) fn build_update_in_progress_state() -> LauncherStatePayload {
    LauncherStatePayload {
        kind: LauncherStateKind::UpdateInProgress,
        badge: "版本更新".to_string(),
        title: "正在准备新版本并保持当前数据不变".to_string(),
        summary: "下载、校验和替换都会在 app 内完成，准备好后会自动重开。".to_string(),
        detail: "只有被确认要替换的 app 或本机组件会参与这次更新。".to_string(),
        recommendation: None,
        install_source: None,
        recovery_kind: None,
        primary_action: None,
        secondary_actions: vec![],
        raw_error: None,
    }
}

fn build_generic_launcher_error(raw_error: &str) -> LauncherStatePayload {
    LauncherStatePayload {
        kind: LauncherStateKind::RepairInProgress,
        badge: "需要处理".to_string(),
        title: "这次准备没有按预期完成".to_string(),
        summary: "星阙 还没有准备好，但当前数据和诊断入口都已经保留。".to_string(),
        detail: "你可以先查看诊断信息，必要时再重新准备本机组件。".to_string(),
        recommendation: Some(
            "如果这是首次启动或刚完成更新，先查看诊断中心通常会更稳妥。".to_string(),
        ),
        install_source: None,
        recovery_kind: Some(RecoveryKind::GenericFailure),
        primary_action: Some(LauncherActionKind::OpenDiagnostics),
        secondary_actions: vec![
            LauncherActionKind::RevealData,
            LauncherActionKind::RevealRuntime,
        ],
        raw_error: Some(raw_error.to_string()),
    }
}

fn build_offline_repair_required_state(
    config: &ReleaseConfig,
    raw_error: &str,
) -> LauncherStatePayload {
    LauncherStatePayload {
        kind: LauncherStateKind::OfflineRepairRequired,
        badge: "离线修复".to_string(),
        title: "本机组件不完整，当前无法继续打开 星阙".to_string(),
        summary: "这台 Mac 之前通过离线安装包完成准备，但当前共享本机组件缺失、损坏或版本不完整。"
            .to_string(),
        detail: format!(
            "请优先重新运行 {}。重新安装会把离线路径需要的本机组件重新接管到位。",
            config.desktop_offline_pkg_name
        ),
        recommendation: Some(
            "重新安装离线包是首选恢复方式；诊断中心和 Finder 入口仍然保留给你排查。".to_string(),
        ),
        install_source: Some(InstallSource::PkgOffline),
        recovery_kind: Some(RecoveryKind::OfflineReinstallRequired),
        primary_action: Some(LauncherActionKind::ReinstallOfflinePackage),
        secondary_actions: vec![
            LauncherActionKind::OpenDiagnostics,
            LauncherActionKind::RevealRuntime,
            LauncherActionKind::RevealData,
        ],
        raw_error: Some(raw_error.to_string()),
    }
}

pub(crate) fn build_launcher_error_payload(
    app: &AppHandle,
    error: &anyhow::Error,
) -> LauncherStatePayload {
    let raw_error = format!("{error:#}");
    let mut payload = 'built: {
        if let Ok(config) = load_release_config(app) {
            if current_install_source(&config) == Some(InstallSource::PkgOffline)
                && !shared_runtime_matches_expected(&config.runtime_version)
                && !user_runtime_matches_expected(app, &config.runtime_version).unwrap_or(false)
            {
                break 'built build_offline_repair_required_state(&config, &raw_error);
            }
        }
        build_generic_launcher_error(&raw_error)
    };
    // 全球用户自助:失败面必须给出日志的确切路径(菜单「打开日志」不一定被发现;
    // 远程求助时用户只要把这个目录打包发来即可定位)。
    if let Ok(dir) = app.path().app_data_dir() {
        payload.detail = format!(
            "{}\n诊断日志目录:{}(菜单栏「打开日志」可直达)",
            payload.detail,
            dir.join("logs").display()
        );
    }
    payload
}

fn escape_js(text: &str) -> String {
    serde_json::to_string(text).unwrap_or_else(|_| "\"\"".to_string())
}

fn overlay_json(value: Option<&str>) -> String {
    value.map(escape_js).unwrap_or_else(|| "null".to_string())
}

fn overlay_bool_json(value: Option<bool>) -> String {
    match value {
        Some(true) => "true".to_string(),
        Some(false) => "false".to_string(),
        None => "null".to_string(),
    }
}

fn emit_overlay(
    window: &WebviewWindow,
    mode: Option<&str>,
    pct: Option<u8>,
    message: Option<&str>,
    error: Option<&str>,
    ready: bool,
    indeterminate: Option<bool>,
) {
    let mode = overlay_json(mode);
    let message = overlay_json(message);
    let error = overlay_json(error);
    let pct = pct
        .map(|value| value.to_string())
        .unwrap_or_else(|| "null".to_string());
    let ready = if ready { "true" } else { "false" };
    let indeterminate = overlay_bool_json(indeterminate);
    let _ = window.eval(&format!(
        r##"
(function () {{
  if (!window.__horosaInlineProgress) {{
    window.__horosaInlineProgress = (function () {{
      const STYLE_ID = 'horosa-inline-progress-style';
      const CARD_ID = 'horosa-inline-progress';
      let hideTimer = null;
      let lastMode = 'launch';
      let lastPct = 0;
      let lastIndeterminate = false;
      let orbiting = false;

      function isLauncherPage() {{
        return !!document.querySelector('.launcher-shell');
      }}

      // 与启动窗口同一套黑金:暗色为基,主界面切到亮色时(<html data-horosa-appearance="light">)换纸色
      function injectStyle() {{
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
          #${{CARD_ID}} {{
            --hip-bg: #171512;
            --hip-fg: #efe4d2;
            --hip-mut: #a39a8e;
            --hip-acc-text: #f2cf91;
            --hip-bad: #ec644e;
            --hip-line: rgba(231, 189, 117, 0.22);
            --hip-rn: #c7a26a;
            --hip-rf: #5a4a33;
            --hip-trk: #3d3429;
            --hip-prog: #f4cb80;
            --hip-glyph: #efe4d2;
            position: fixed;
            top: 18px;
            right: 18px;
            width: min(388px, calc(100vw - 48px));
            z-index: 2147483646;
            display: grid;
            grid-template-columns: 64px minmax(0, 1fr);
            gap: 14px;
            align-items: center;
            padding: 14px 18px 14px 14px;
            border-radius: 14px;
            border: 1px solid var(--hip-line);
            background: var(--hip-bg);
            color: var(--hip-fg);
            box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5);
            opacity: 0;
            transform: translateY(-8px);
            pointer-events: none;
            transition: opacity 180ms ease, transform 180ms ease;
            font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif;
            letter-spacing: 0;
            -webkit-font-smoothing: antialiased;
          }}
          :root[data-horosa-appearance='light'] #${{CARD_ID}} {{
            --hip-bg: #fbf8f2;
            --hip-fg: #1f1a14;
            --hip-mut: #6b6257;
            --hip-acc-text: #7a541c;
            --hip-bad: #b8352f;
            --hip-line: rgba(122, 84, 28, 0.24);
            --hip-rn: #8a6a3c;
            --hip-rf: #d3c4a6;
            --hip-trk: #cbbb9c;
            --hip-prog: #a4661a;
            --hip-glyph: #7a541c;
            box-shadow: 0 18px 44px rgba(31, 26, 20, 0.16);
          }}
          #${{CARD_ID}}.is-visible {{
            opacity: 1;
            transform: none;
          }}
          @media (prefers-reduced-motion: reduce) {{
            #${{CARD_ID}} {{ transition: none; }}
          }}
          #${{CARD_ID}} .hip-art {{ width: 64px; height: 64px; }}
          #${{CARD_ID}} .hip-art svg {{ display: block; width: 64px; height: 64px; overflow: visible; }}
          #${{CARD_ID}} .hip-far {{ fill: none; stroke: var(--hip-rf); stroke-width: 1.6; }}
          #${{CARD_ID}} .hip-near {{ fill: none; stroke: var(--hip-rn); stroke-width: 2.4; }}
          #${{CARD_ID}} .hip-gap {{ fill: none; stroke: var(--hip-bg); stroke-width: 4.6; }}
          #${{CARD_ID}} .hip-axis {{ fill: none; stroke: var(--hip-rn); stroke-width: 1.5; stroke-linecap: round; }}
          #${{CARD_ID}} .hip-cap {{ fill: var(--hip-rn); stroke: var(--hip-bg); stroke-width: 1.2; }}
          #${{CARD_ID}} .hip-trk {{ fill: none; stroke: var(--hip-trk); stroke-width: 1.6; }}
          #${{CARD_ID}} .hip-arc {{ fill: none; stroke: var(--hip-prog); stroke-width: 1.1937; stroke-dasharray: 0 100; transition: stroke-dasharray 0.4s ease; }}
          #${{CARD_ID}} .hip-head {{ fill: var(--hip-prog); stroke: var(--hip-bg); stroke-width: 1.4; }}
          #${{CARD_ID}} .hip-glyph {{ fill: var(--hip-glyph); }}
          #${{CARD_ID}}[data-indeterminate='true'] .hip-head,
          #${{CARD_ID}}[data-tone='error'] .hip-head {{ display: none; }}
          #${{CARD_ID}}[data-indeterminate='true'] .hip-arc {{ transition: none; }}
          #${{CARD_ID}}[data-tone='error'] .hip-arc {{ stroke: var(--hip-bad); }}
          #${{CARD_ID}} .hip-kicker {{
            display: flex;
            gap: 8px;
            align-items: baseline;
            font-size: 11.5px;
            letter-spacing: 0.2em;
            color: var(--hip-acc-text);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }}
          #${{CARD_ID}}[data-tone='error'] .hip-kicker {{ color: var(--hip-bad); }}
          #${{CARD_ID}}[data-tone='error'] .hip-metrics {{ display: none; }}
          #${{CARD_ID}} .hip-phase {{ letter-spacing: 0.08em; color: var(--hip-mut); }}
          #${{CARD_ID}} .hip-title {{
            margin-top: 3px;
            font: 600 15px/1.35 "Songti SC", "STSong", serif;
            letter-spacing: 0.04em;
            color: var(--hip-fg);
          }}
          #${{CARD_ID}} .hip-metrics {{ display: flex; align-items: baseline; gap: 10px; margin-top: 2px; }}
          #${{CARD_ID}} .hip-percent {{
            font: 200 28px/1.1 "New York", "Songti SC", serif;
            font-variant-numeric: tabular-nums;
            color: var(--hip-fg);
          }}
          #${{CARD_ID}}[data-indeterminate='true'] .hip-percent {{
            font: 400 17px/1.6 "Songti SC", "STSong", serif;
            letter-spacing: 0.1em;
          }}
          #${{CARD_ID}} .hip-step {{ font-size: 12px; color: var(--hip-mut); white-space: nowrap; }}
          #${{CARD_ID}} .hip-copy {{
            margin-top: 2px;
            font-size: 12.5px;
            line-height: 1.55;
            color: var(--hip-mut);
            word-break: break-word;
            overflow-wrap: anywhere;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
          }}
        `;
        document.head.appendChild(style);
      }}

      // 迷你浑天仪:外圈细线 = 进度(从正上方顺时针),地平 / 赤道两道环前粗后细,
      // 天轴两头戳出外圈,正中星阙标志(弯月 + 星点)。旋转一律写 SVG 属性(CSS zoom 下 WebKit 会算错 CSS 旋转原点)。
      const ART = `
        <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <defs>
            <mask id="hip-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
              <rect width="64" height="64" fill="#fff"/><circle cx="32" cy="32" r="9" fill="#000"/>
            </mask>
            <mask id="hip-moon" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
              <circle cx="32.6" cy="32.6" r="6.6" fill="#fff"/><circle cx="31.1" cy="31.1" r="5.5" fill="#000"/>
            </mask>
          </defs>
          <g mask="url(#hip-cut)">
            <path class="hip-far" d="M8 32 A24 8 0 0 1 56 32" transform="rotate(-6 32 32)"/>
            <path class="hip-far" d="M9 32 A23 9 0 0 1 55 32" transform="rotate(-48 32 32)"/>
            <line class="hip-axis" x1="9.8" y1="13.6" x2="54.2" y2="50.4"/>
            <path class="hip-gap" d="M8 32 A24 8 0 0 0 56 32" transform="rotate(-6 32 32)"/>
            <path class="hip-near" d="M8 32 A24 8 0 0 0 56 32" transform="rotate(-6 32 32)"/>
            <path class="hip-gap" d="M9 32 A23 9 0 0 0 55 32" transform="rotate(-48 32 32)"/>
            <path class="hip-near" d="M9 32 A23 9 0 0 0 55 32" transform="rotate(-48 32 32)"/>
          </g>
          <circle class="hip-trk" cx="32" cy="32" r="24"/>
          <circle class="hip-cap" cx="13.6" cy="16.6" r="1.7"/>
          <circle class="hip-cap" cx="50.4" cy="47.4" r="1.7"/>
          <g class="hip-orbit-g">
            <circle class="hip-arc" r="15.915494" transform="translate(32 32) scale(1.507964) rotate(-90)"/>
            <animateTransform class="hip-orbit" attributeName="transform" type="rotate" values="0 32 32;360 32 32" dur="2.2s" repeatCount="indefinite" begin="indefinite"/>
          </g>
          <circle class="hip-head" cx="32" cy="8" r="2.6"/>
          <circle class="hip-glyph" cx="32" cy="32" r="7" mask="url(#hip-moon)"/>
          <circle class="hip-glyph" cx="28.3" cy="28.3" r="1.6"/>
        </svg>`;

      function ensureCard() {{
        if (isLauncherPage()) return null;
        injectStyle();
        let card = document.getElementById(CARD_ID);
        if (card) return card;
        card = document.createElement('section');
        card.id = CARD_ID;
        card.setAttribute('role', 'status');
        card.setAttribute('aria-live', 'polite');
        card.innerHTML = `
          <div class="hip-art">${{ART}}</div>
          <div class="hip-body">
            <div class="hip-kicker"><span class="hip-badge-text">版本更新</span><span class="hip-phase">准备中</span></div>
            <div class="hip-title">正在下载并安装更新</div>
            <div class="hip-metrics"><span class="hip-percent">0%</span><span class="hip-step">下载资产</span></div>
            <div class="hip-copy">正在准备下载与替换，不需要额外操作。</div>
          </div>
        `;
        document.body.appendChild(card);
        return card;
      }}

      function shouldShow(mode, text, hasError) {{
        if (hasError) return true;
        if (mode === 'update') return true;
        return /下载|更新|替换应用|运行环境更新|本机组件更新|安装运行环境|安装本机组件|解压运行环境|解压本机组件|准备本机组件|部署本机组件|校验/.test(text || '');
      }}

      function tone(mode, hasError) {{
        if (hasError) return 'error';
        if (mode === 'update' || mode === 'install' || mode === 'repair') return mode;
        return 'update';
      }}

      function titleFor(mode, hasError) {{
        if (hasError) return '更新没有完成';
        if (mode === 'install') return '正在准备本机组件';
        if (mode === 'repair') return '正在修复本机组件';
        return '正在下载并安装更新';
      }}

      function badgeFor(mode, hasError) {{
        if (hasError) return '需要处理';
        if (mode === 'install') return '首次准备';
        if (mode === 'repair') return '组件修复';
        return '版本更新';
      }}

      function stepFor(text, ready, indeterminate) {{
        if (ready) return '即将完成';
        if (indeterminate && /下载|接收/.test(text || '')) return '接收部件';
        if (/校验/.test(text || '')) return '校验部件';
        if (/替换应用|重开/.test(text || '')) return '替换应用';
        if (/解压|切换|部署本机组件/.test(text || '')) return '部署组件';
        if (/运行环境更新|本机组件更新|运行环境|本机组件/.test(text || '')) return '准备组件';
        return '下载部件';
      }}

      function phaseFor(pct, text, ready, indeterminate) {{
        if (ready || pct >= 96) return '即将完成';
        if (indeterminate && /下载|接收/.test(text || '')) return '接收中';
        if (/替换应用|重开/.test(text || '') || pct >= 88) return '替换与重开';
        if (/运行环境|本机组件/.test(text || '') || pct >= 56) return '处理组件';
        if (/下载/.test(text || '') || pct >= 10) return '下载中';
        return '准备中';
      }}

      function setOrbit(card, on) {{
        const want = on && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        if (want === orbiting) return;
        orbiting = want;
        const anim = card.querySelector('.hip-orbit');
        if (!anim || !anim.beginElement) return;
        if (want) anim.beginElement();
        else anim.endElement();
      }}

      function show(card) {{
        if (hideTimer) {{
          clearTimeout(hideTimer);
          hideTimer = null;
        }}
        card.classList.add('is-visible');
      }}

      function hideSoon(card) {{
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {{
          card.classList.remove('is-visible');
          setOrbit(card, false);
        }}, 1800);
      }}

      function setState(payload) {{
        const mode = payload.mode || lastMode;
        const text = payload.error || payload.message || '';
        const hasError = !!payload.error;
        const ready = !!payload.ready;
        const indeterminate = payload.indeterminate == null ? lastIndeterminate : !!payload.indeterminate;
        lastMode = mode;
        const card = ensureCard();
        if (!card) return;
        if (!shouldShow(mode, text, hasError)) {{
          if (!ready) {{
            card.classList.remove('is-visible');
            setOrbit(card, false);
          }}
          return;
        }}
        card.dataset.tone = tone(mode, hasError);
        card.dataset.indeterminate = indeterminate && !hasError ? 'true' : 'false';
        card.querySelector('.hip-badge-text').textContent = badgeFor(mode, hasError);
        card.querySelector('.hip-title').textContent = titleFor(mode, hasError);
        card.querySelector('.hip-copy').textContent = text || '正在处理下载与安装。';
        const pct = payload.pct == null ? lastPct : Math.max(0, Math.min(100, Number(payload.pct) || 0));
        lastPct = pct;
        lastIndeterminate = indeterminate;
        const spinning = indeterminate && !hasError;
        card.querySelector('.hip-percent').textContent = spinning ? '接收中' : `${{Math.round(pct)}}%`;
        card.querySelector('.hip-phase').textContent = hasError ? '' : phaseFor(pct, text, ready, indeterminate);
        card.querySelector('.hip-step').textContent = hasError ? '' : stepFor(text, ready, indeterminate);
        card.querySelector('.hip-arc').style.strokeDasharray = spinning ? '20 100' : `${{pct}} 100`;
        card.querySelector('.hip-head').setAttribute('transform', `rotate(${{(pct * 3.6).toFixed(1)}} 32 32)`);
        setOrbit(card, spinning);
        show(card);
        if (ready && !hasError) {{
          card.querySelector('.hip-copy').textContent = '更新准备完成，正在切回新版本。';
          hideSoon(card);
        }}
      }}

      return {{ setState }};
    }})();
  }}
  window.__horosaInlineProgress.setState({{
    mode: {mode},
    pct: {pct},
    message: {message},
    error: {error},
    ready: {ready},
    indeterminate: {indeterminate}
  }});
}})();
"##,
    ));
}

pub(crate) fn emit_status(window: &WebviewWindow, message: &str) {
    let raw_message = message;
    let message = escape_js(message);
    let _ = window.eval(&format!(
        "window.__horosaPendingStatusLines = window.__horosaPendingStatusLines || []; \
window.__horosaPendingStatusLines.push({message}); \
if (window.__horosaStatus) {{ window.__horosaStatus({message}); }}",
    ));
    emit_overlay(window, None, None, Some(raw_message), None, false, None);
}

pub(crate) fn emit_progress(window: &WebviewWindow, pct: u8, message: &str) {
    let raw_message = message;
    let message = escape_js(message);
    let _ = window.eval(&format!(
        "window.__horosaPendingProgress = {{ pct: {}, message: {}, indeterminate: false }}; \
if (window.__horosaProgress) {{ window.__horosaProgress({}, {}, false); }}",
        pct, message, pct, message
    ));
    emit_overlay(
        window,
        None,
        Some(pct),
        Some(raw_message),
        None,
        false,
        Some(false),
    );
}

pub(crate) fn emit_indeterminate_progress(window: &WebviewWindow, pct: u8, message: &str) {
    let raw_message = message;
    let message = escape_js(message);
    let _ = window.eval(&format!(
        "window.__horosaPendingProgress = {{ pct: {}, message: {}, indeterminate: true }}; \
if (window.__horosaProgress) {{ window.__horosaProgress({}, {}, true); }}",
        pct, message, pct, message
    ));
    emit_overlay(
        window,
        None,
        Some(pct),
        Some(raw_message),
        None,
        false,
        Some(true),
    );
}

pub(crate) fn emit_mode(window: &WebviewWindow, mode: &str) {
    let raw_mode = mode;
    let mode = escape_js(mode);
    let _ = window.eval(&format!(
        "window.__horosaPendingMode = {mode}; \
if (window.__horosaMode) {{ window.__horosaMode({mode}); }}",
    ));
    emit_overlay(window, Some(raw_mode), None, None, None, false, None);
}

pub(crate) fn emit_ready(window: &WebviewWindow, url: &str) {
    // 🔴 壳缩放经 URL query 确定性送达页面:随导航天然到达正确 document/origin。
    // (初始 document 上 eval 写的 localStorage 键分 origin,页面读不到——真机实锤。)
    let zoom = window
        .app_handle()
        .try_state::<AppState>()
        .and_then(|s| s.zoom_level.lock().ok().map(|z| *z))
        .unwrap_or(DEFAULT_ZOOM);
    let sep = if url.contains('?') { '&' } else { '?' };
    let url = format!("{url}{sep}shellZoom={zoom}");
    let url = escape_js(&url);
    let _ = window.eval(&format!(
        "window.__horosaPendingReadyUrl = {url}; \
if (window.__horosaReady) {{ window.__horosaReady({url}); }} else {{ window.location.replace({url}); }}",
    ));
    emit_overlay(
        window,
        None,
        Some(100),
        Some("已准备就绪，正在进入主界面…"),
        None,
        true,
        Some(false),
    );
}

pub(crate) fn emit_launcher_state(window: &WebviewWindow, payload: &LauncherStatePayload) {
    let json = serde_json::to_string(payload).unwrap_or_else(|_| "null".to_string());
    let _ = window.eval(&format!(
        "window.__horosaPendingStatePayload = {json}; \
if (window.__horosaState) {{ window.__horosaState({json}); }}"
    ));
}

pub(crate) fn emit_launcher_error(window: &WebviewWindow, payload: &LauncherStatePayload) {
    let json = serde_json::to_string(payload).unwrap_or_else(|_| "null".to_string());
    let overlay_message = payload
        .recommendation
        .as_deref()
        .or(Some(payload.summary.as_str()));
    let _ = window.eval(&format!(
        "window.__horosaPendingStatePayload = {json}; \
window.__horosaPendingError = {json}; \
if (window.__horosaState) {{ window.__horosaState({json}); }} \
if (window.__horosaError) {{ window.__horosaError({json}); }}"
    ));
    emit_overlay(
        window,
        Some("error"),
        None,
        None,
        overlay_message,
        false,
        Some(false),
    );
}

pub(crate) fn emit_asset_review(window: &WebviewWindow, payload: &AssetReviewPayload) {
    let json = serde_json::to_string(payload).unwrap_or_else(|_| "null".to_string());
    let _ = window.eval(&format!(
        "window.__horosaPendingReviewPayload = {json}; \
if (window.__horosaPresentReview) {{ window.__horosaPresentReview({json}); }}"
    ));
}

pub(crate) fn clear_asset_review(window: &WebviewWindow) {
    let _ = window.eval(
        "window.__horosaPendingReviewPayload = null; \
if (window.__horosaClearReview) { window.__horosaClearReview(); }",
    );
}

#[tauri::command]
pub(crate) fn perform_launcher_action(
    app: AppHandle,
    action: LauncherActionKind,
) -> std::result::Result<(), String> {
    match action {
        LauncherActionKind::ReinstallOfflinePackage => {
            open_offline_reinstall_flow(&app).map_err(|err| format!("{err:#}"))
        }
        LauncherActionKind::OpenDiagnostics => {
            open_diagnostics_window(&app).map_err(|err| format!("{err:#}"))
        }
        LauncherActionKind::RevealData => reveal_special_path(app, "data".to_string()),
        LauncherActionKind::RevealRuntime => reveal_special_path(app, "runtime".to_string()),
    }
}
