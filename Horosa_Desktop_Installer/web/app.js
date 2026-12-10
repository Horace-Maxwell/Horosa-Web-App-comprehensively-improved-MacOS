// 🔴 CSS 媒体查询在 CSS zoom 下**看不见真实可用空间**。
// 实测:窗口 1180×760、zoom=1.8 时,matchMedia('(max-height:720px)') 仍为 false
// (它按视口 rect 域 1180×760 评估),而实际布局空间只剩 656×422 —— 断点永不触发,
// 内容被挤爆也不会切紧凑布局。故改用 JS 实测布局空间,挂 data-density 给 CSS 用。
(function(){
  var LAST = '';
  // 🔴 2026-08-27 根修:直接量布局空间,不再「物理读数 ÷ 缩放」。
  // 旧写法拿 rect 探针当缩放值去除 clientWidth/Height,而旧 MacBook(Safari 26.2)上
  // rect 根本不反映 zoom、探针恒测得 1 ⇒ 等于没除 ⇒ 密度档判错(高缩放下该切 micro
  // 却仍按 normal 排,内容挤爆)。主应用同一处错误造成了工作区底部死带。
  // 正解是不去问缩放:position:fixed;inset:0 的 offsetWidth/offsetHeight 就是布局空间,
  // 任何 zoom 语义下都直接成立。实测(物理 720):0.7→1029 / 0.8→900 / 1.8→400 = 720/z。
  function layoutSpace(){
    try {
      if (!document.body) return null;
      var probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;visibility:hidden;pointer-events:none';
      document.body.appendChild(probe);
      var w = probe.offsetWidth, h = probe.offsetHeight;
      document.body.removeChild(probe);
      if (w > 0 && h > 0) return { w: w, h: h };
    } catch (e) {}
    return null;
  }
  function apply(){
    try {
      if (!document.body) return;
      var d = document.documentElement;
      var sp = layoutSpace();
      // 量不到时退物理读数:缩放≠1 会偏保守(更早切紧凑),但绝不会排爆版面。
      var w = sp ? sp.w : d.clientWidth, h = sp ? sp.h : d.clientHeight;
      // 仪器大小按实测布局空间缩放(CSS 里 calc(var(--lx-vh) * k)),同样是直接量、不经缩放换算。
      d.style.setProperty('--lx-vw', w + 'px');
      d.style.setProperty('--lx-vh', h + 'px');
      // 阀值按实测定:1180×760 窗口在 1.5 倍缩放下布局高 507px,刚好卡在 500 外而走不到 micro,
      // 提到 530 后 0.7–1.8 全 12 档均无需滚动。
      var mode = (h < 530 || w < 800) ? 'micro' : ((h < 640 || w < 1000) ? 'compact' : 'normal');
      if (mode !== LAST) { d.setAttribute('data-density', mode); LAST = mode; }
    } catch (e) {}
  }
  if (document.body) apply(); else document.addEventListener('DOMContentLoaded', apply);
  window.addEventListener('resize', apply);
  // 壳改缩放后会 dispatch resize,但 zoom 应用与 resize 可能同帧,补一次延迟兜底。
  window.addEventListener('resize', function(){ setTimeout(apply, 50); });
  window.__HOROSA_APPLY_DENSITY = apply;
})();

(function () {
  const armHost = document.getElementById('armHost');
  const progressFill = document.getElementById('progressFill');
  const progressTrack = progressFill.parentElement;
  const progressPct = document.getElementById('progressPct');
  const progressSubtitle = document.getElementById('progressSubtitle');
  const phaseLabel = document.getElementById('phaseLabel');
  const heroModeTag = document.getElementById('heroModeTag');
  const heroTitle = document.getElementById('heroTitle');
  const enterMainBtn = document.getElementById('enterMainBtn');
  const stepItems = Array.from(document.querySelectorAll('[data-step]'));
  const diagnosticDot = document.getElementById('diagnosticDot');
  const openPreferencesBtn = document.getElementById('openPreferencesBtn');
  const openDiagnosticsBtn = document.getElementById('openDiagnosticsBtn');
  const footerNote = document.getElementById('footerNote');
  const toggleLogBtn = document.getElementById('toggleLogBtn');
  const toggleLogLabel = document.getElementById('toggleLogLabel');
  const logDrawer = document.getElementById('logDrawer');
  const logSummaryNote = document.getElementById('logSummaryNote');
  const statusLog = document.getElementById('statusLog');
  const assetReviewPanel = document.getElementById('assetReviewPanel');
  const reviewKicker = document.getElementById('reviewKicker');
  const reviewIntro = document.getElementById('reviewIntro');
  const reviewBlocking = document.getElementById('reviewBlocking');
  const reviewItems = document.getElementById('reviewItems');
  const reviewAdminNote = document.getElementById('reviewAdminNote');
  const reviewContinueBtn = document.getElementById('reviewContinueBtn');
  const reviewCancelBtn = document.getElementById('reviewCancelBtn');
  const recoveryPanel = document.getElementById('recoveryPanel');
  const recoveryBadge = document.getElementById('recoveryBadge');
  const recoveryTitle = document.getElementById('recoveryTitle');
  const recoveryStatus = document.getElementById('recoveryStatus');
  const recoverySummary = document.getElementById('recoverySummary');
  const recoveryDetail = document.getElementById('recoveryDetail');
  const recoveryRecommendation = document.getElementById('recoveryRecommendation');
  const recoveryInstallSource = document.getElementById('recoveryInstallSource');
  const primaryCtaBtn = document.getElementById('primaryCtaBtn');
  const primaryCtaLabel = document.getElementById('primaryCtaLabel');
  const recoveryPrimaryBtn = document.getElementById('recoveryPrimaryBtn');
  const recoverySecondaryActions = document.getElementById('recoverySecondaryActions');
  const recoveryDetails = document.getElementById('recoveryDetails');
  const recoveryRawError = document.getElementById('recoveryRawError');
  const noticeLine = document.getElementById('noticeLine');
  const openDataBtn = document.getElementById('openDataBtn');
  const openRuntimeBtn = document.getElementById('openRuntimeBtn');
  const lines = [];
  let currentMode = 'launch';
  let currentTone = 'launch';
  let currentPanel = 'none';
  let currentPct = 8;
  let activeStep = 1;
  let progressIsIndeterminate = false;
  let currentReviewPayload = null;
  let currentReviewDecisions = {};
  let currentStatePayload = null;
  let hasExplicitState = false;
  let currentErrorPayload = null;
  let showLog = false;
  let retryActionKind = 'repair_runtime';
  let primaryActionKind = null;
  let retryPending = false;
  let noticeTimer = null;
  const APP_VERSION = '3.16.1';

  const invoke = window.HorosaShellBridge.invoke;

  // 引号写成 \x22 / \x27:字表生成器按引号配对剥注释,正则里落单的引号会把后面整段注释当成界面文字收进字表
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;')
      .replace(/\x27/g, '&#39;');
  }

  function nowTime() {
    return new Date().toLocaleTimeString('zh-CN', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  // ── 各模式的说法:标题、四步、底下那句安心话 ──
  const MODE_CONFIG = {
    launch: {
      tag: '日常启动',
      title: '正在打开星阙',
      steps: ['检查程序', '本机组件', '排盘服务', '进入主界面'],
      footer: '只做检查，不改动你的命盘、事盘和设置。'
    },
    offline: {
      tag: '离线安装',
      title: '离线安装已完成',
      steps: ['检查程序', '本机组件', '排盘服务', '进入主界面'],
      footer: '组件都来自离线包，这次不会联网下载。'
    },
    install: {
      tag: '首次准备',
      title: '正在为这台 Mac 准备星阙',
      steps: ['检查程序', '部署组件', '排盘服务', '进入主界面'],
      footer: '只准备需要的组件，不会删除你的数据。'
    },
    repair: {
      tag: '组件修复',
      title: '正在修复本机组件',
      steps: ['检查程序', '修复组件', '排盘服务', '进入主界面'],
      footer: '只替换损坏的部分，命盘、事盘和设置不受影响。'
    },
    update: {
      tag: '版本更新',
      title: '正在更新星阙',
      steps: ['准备更新', '下载部件', '替换应用', '重开星阙'],
      footer: '校验完成后自动重开，命盘、事盘和设置不受影响。'
    },
    error: {
      tag: '需要处理',
      title: '启动没有完成',
      steps: ['检查程序', '本机组件', '排盘服务', '进入主界面'],
      footer: '命盘、事盘、设置和日志都还在。'
    }
  };

  const ACTION_LABELS = {
    reinstall_offline_package: '重新安装离线包',
    open_diagnostics: '打开诊断中心',
    reveal_data: '显示数据目录',
    reveal_runtime: '显示本机组件'
  };

  const ASSET_STATE_LABELS = {
    healthy: '可以复用',
    outdated: '版本较旧',
    broken: '损坏或不完整',
    pending: '待处理',
    cache_only: '待清理缓存'
  };

  function sourceLabel(source) {
    return (
      {
        pkg_offline: '安装来源：离线安装包',
        pkg_online: '安装来源：在线安装包',
        dmg_online: '安装来源：DMG 安装'
      }[source] || ''
    );
  }

  function runtimeVersionForPayload(payload) {
    const direct = payload?.runtimeVersion || payload?.runtime_version || payload?.version;
    if (direct) return String(direct);
    const sourceText = [payload?.detail, payload?.summary, payload?.rawError].filter(Boolean).join(' ');
    const match = sourceText.match(/(?:runtime|本机组件|版本)\s*(?:version|版本)?\s*([0-9]+\.[0-9]+\.[0-9]+(?:[-\w.]*)?)/i);
    return match?.[1] || APP_VERSION;
  }

  function stepName(step) {
    const names = (MODE_CONFIG[currentMode] || MODE_CONFIG.launch).steps;
    return names[Math.max(1, Math.min(4, step)) - 1];
  }

  // ── 浑天仪(静态仪器只画一次,进度靠改叠层属性) ──
  const ARM_C = `${window.HorosaArmillary.VIEW.cx} ${window.HorosaArmillary.VIEW.cy}`;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const darkScheme = window.matchMedia('(prefers-color-scheme: dark)');
  let armArc = null;
  let armHead = null;
  let armStop = null;
  let armOrbit = null;
  let orbiting = false;

  // 环色从 style.css 的 --arm-rn / --arm-rf 读(远近渐变在引擎里混好,不靠 CSS color-mix)
  function drawArmillary() {
    const root = getComputedStyle(document.documentElement);
    armHost.innerHTML = window.HorosaArmillary.render({
      uid: 'lx',
      palette: { rn: root.getPropertyValue('--arm-rn'), rf: root.getPropertyValue('--arm-rf') }
    });
    armArc = armHost.querySelector('.lx-arc');
    armHead = armHost.querySelector('.lx-head');
    armStop = armHost.querySelector('.lx-stop');
    armOrbit = armHost.querySelector('.lx-orbit');
    orbiting = false;
  }
  drawArmillary();

  function setArc(pct) {
    // 等待态只亮一小段(由 setOrbit 带着转);否则亮到当前进度
    armArc.style.strokeDasharray = progressIsIndeterminate && currentTone !== 'error' ? '20 100' : `${pct} 100`;
    // 旋转写 SVG 属性(用户坐标 + 圆心),不走 CSS transform:WebKit 在 CSS zoom≠1 时算错 transform-origin
    const turn = `rotate(${(pct * 3.6).toFixed(2)} ${ARM_C})`;
    armHead.setAttribute('transform', turn);
    armStop.setAttribute('transform', turn);
    document.body.classList.toggle('is-full', pct >= 100 || pct <= 0);
  }

  // 算不出百分比:外圈一段金光绕圈流动(SMIL,用户坐标);系统设了「减少动态效果」就停在原处
  function setOrbit(on) {
    const want = on && !reduceMotion.matches;
    if (want === orbiting) return;
    orbiting = want;
    if (want) armOrbit.beginElement();
    else armOrbit.endElement();
  }

  // ── 进度主文 ──
  function setProgressNumber(value) {
    // 进度不可测时这里放的是状态词而非数字:「非数字一律原样显示」。
    if (typeof value === 'string' && !/^-?\d/.test(value)) {
      progressPct.textContent = value;
      return;
    }
    const clamped = Math.max(0, Math.min(100, Number(value) || 0));
    progressPct.innerHTML = `${Math.round(clamped)}<span class="pct-sign">%</span>`;
  }

  // 🔴 进度不可测时的措辞必须分路(2026-08-27 用户实报:离线安装启动本地服务时大字写着
  // 「接收中」——那一刻什么都没在接收,该词只在联网下载路径成立)。
  //   下载路径(安装/更新/修复)→ 接收中
  //   本机路径(离线/普通启动)→ 请稍候(此时在等本地服务就绪)
  function indeterminateLabel() {
    return (currentMode === 'install' || currentMode === 'update' || currentMode === 'repair')
      ? '接收中'
      : '请稍候';
  }
  function indeterminateWhy() {
    return indeterminateLabel() === '接收中'
      ? '这一步算不出百分比，收完会自动继续。'
      : '这一步算不出百分比，好了会自动进入。';
  }
  // 读屏用的完整说法(#phaseLabel 是 visually-hidden,只给辅助技术)
  function indeterminateA11yLabel() {
    return indeterminateLabel() === '接收中' ? '正在接收组件' : '正在启动本机服务';
  }

  function setSubtitle(text) {
    progressSubtitle.textContent = text || '';
  }

  // ── 四步 ──
  function resolvePhase(pct) {
    if (pct >= 100) return { step: 4, complete: true };
    if (pct >= 90) return { step: 4 };
    if (pct >= 65) return { step: 3 };
    if (pct >= 25) return { step: 2 };
    return { step: 1 };
  }

  function renderSteps(active, { completeAll = false, failedStep = null, pendingStep = null } = {}) {
    stepItems.forEach((item) => {
      const step = Number(item.dataset.step || 0);
      const isFailed = failedStep === step;
      const isPending = !failedStep && pendingStep === step;
      const stopAt = failedStep || pendingStep;
      const isComplete = completeAll || (stopAt ? step < stopAt : step < active);
      const isActive = !completeAll && !stopAt && step === active;
      const isHighlight = completeAll && step === 4;
      item.classList.toggle('is-active', isActive);
      item.classList.toggle('is-complete', isComplete);
      item.classList.toggle('is-failed', isFailed);
      item.classList.toggle('is-pending', isPending);
      item.classList.toggle('is-highlight', isHighlight);
      if (isActive || isPending || isFailed) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      const marker = item.querySelector('.step-marker');
      if (isComplete || isHighlight) marker.innerHTML = '<svg aria-hidden="true"><use href="#xq-check"></use></svg>';
      else if (isFailed) marker.textContent = '!';
      else if (isPending) marker.textContent = '?';
      else marker.textContent = '';
      const desc = item.querySelector('.step-desc');
      if (isComplete || isHighlight) desc.textContent = '已完成';
      else if (isFailed) desc.textContent = '没有通过';
      else if (isPending) desc.textContent = '等你确认';
      else if (isActive) desc.textContent = '进行中';
      else if (stopAt && step > stopAt) desc.textContent = '未执行';
      else desc.textContent = '等待';
    });
  }

  // ── 模式 / 语气 / 两栏 ──
  function applyMode(mode) {
    const nextMode = MODE_CONFIG[mode] ? mode : 'launch';
    const config = MODE_CONFIG[nextMode];
    currentMode = nextMode;
    document.body.dataset.mode = nextMode;
    heroModeTag.textContent = config.tag;
    heroTitle.textContent = config.title;
    footerNote.textContent = config.footer;
    stepItems.forEach((item, index) => {
      item.querySelector('.step-name').textContent = config.steps[index];
    });
    phaseLabel.textContent = progressIsIndeterminate ? indeterminateA11yLabel() : stepName(activeStep);
  }

  function applyTone(tone) {
    currentTone = tone || 'launch';
    document.body.dataset.launcherTone = currentTone;
    diagnosticDot.classList.toggle('hidden', currentTone !== 'error');
    enterMainBtn.classList.toggle('hidden', currentTone !== 'ready');
  }

  function setPanel(panel) {
    currentPanel = panel;
    document.body.dataset.panel = panel;
    assetReviewPanel.classList.toggle('hidden', panel !== 'review');
    recoveryPanel.classList.toggle('hidden', panel !== 'error');
  }

  // ── 出错 ──
  function repairActionLabel() {
    return retryActionKind === 'reinstall_offline_package' ? '重新安装离线包' : '重建本机组件';
  }

  async function runRepairAction() {
    retryPending = true;
    try {
      if (retryActionKind === 'reinstall_offline_package') {
        await runLauncherAction('reinstall_offline_package');
      } else {
        await invoke('trigger_runtime_repair_command');
      }
    } catch (error) {
      retryPending = false;
      throw error;
    }
  }

  async function runLauncherAction(action) {
    if (!action) return;
    await invoke('perform_launcher_action', { action });
  }

  function setText(el, text) {
    el.textContent = text || '';
    el.classList.toggle('hidden', !text);
  }

  function showErrorPanel(payload) {
    currentErrorPayload = payload;
    retryActionKind = payload.kind === 'offline_repair_required' || payload.primaryAction === 'reinstall_offline_package'
      ? 'reinstall_offline_package'
      : 'repair_runtime';
    const failedStep = payload.kind === 'offline_repair_required' ? 2 : Math.max(1, activeStep);
    applyTone('error');
    setPanel('error');
    retryPending = false;
    progressIsIndeterminate = false;
    setOrbit(false);
    document.body.classList.remove('is-indeterminate');
    progressTrack.removeAttribute('aria-valuetext');
    setProgressNumber(currentPct);
    recoveryBadge.textContent = payload.badge || '需要处理';
    recoveryTitle.textContent = payload.title || '启动没有完成';
    recoveryStatus.textContent = `卡在「${stepName(failedStep)}」这一步`;
    setText(recoverySummary, payload.summary);
    setText(recoveryDetail, payload.detail);
    setText(recoveryRecommendation, payload.recommendation);
    setText(recoveryInstallSource, payload.installSource ? sourceLabel(payload.installSource) : '');
    // 首选动作:载荷点名的优先;没点名就是重建 / 重装。另一个退为次要按钮,不重复。
    primaryActionKind = payload.primaryAction || null;
    primaryCtaLabel.textContent = primaryActionKind ? ACTION_LABELS[primaryActionKind] || '继续处理' : repairActionLabel();
    const repairIsPrimary = !primaryActionKind || (primaryActionKind === 'reinstall_offline_package' && retryActionKind === 'reinstall_offline_package');
    recoveryPrimaryBtn.textContent = repairActionLabel();
    recoveryPrimaryBtn.classList.toggle('hidden', repairIsPrimary);
    recoverySecondaryActions.innerHTML = '';
    (payload.secondaryActions || [])
      .filter((action) => action !== primaryActionKind)
      .forEach((action) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'lx-btn lx-btn--ghost';
        button.textContent = ACTION_LABELS[action] || action;
        bindAction(button, () => runLauncherAction(action));
        recoverySecondaryActions.appendChild(button);
      });
    recoveryRawError.textContent = payload.rawError || '没有额外的技术细节。';
    recoveryDetails.open = false;
    renderSteps(failedStep, { failedStep });
    setArc(currentPct);
    footerNote.textContent = MODE_CONFIG.error.footer;
    hideNotice();
    phaseLabel.textContent = `出错：${recoveryTitle.textContent}。${recoveryStatus.textContent}。`;
    primaryCtaBtn.focus({ preventScroll: true });
  }

  function hideErrorPanel() {
    currentErrorPayload = null;
    primaryActionKind = null;
    recoverySecondaryActions.innerHTML = '';
    recoveryRawError.textContent = '没有额外的技术细节。';
    recoveryDetails.open = false;
    if (currentPanel === 'error') setPanel(currentReviewPayload ? 'review' : 'none');
  }

  // 出错之后又开始新的一轮(壳切了模式、发来非出错的状态、要你确认、或你点了重建后进度动了):
  // 收起出错面板、语气回到进行中,四步与进度从这里重新走。
  function exitError(mode) {
    if (currentTone !== 'error') return;
    hideErrorPanel();
    applyTone('launch');
    retryPending = false;
    applyMode(MODE_CONFIG[mode] && mode !== 'error' ? mode : 'repair');
    renderSteps(activeStep);
  }

  // ── 状态载荷 ──
  function preferredModeForState(payload) {
    switch (payload?.kind) {
      case 'offline_ready':
        return 'offline';
      case 'launch_ready':
        return 'launch';
      case 'offline_repair_required':
        return 'error';
      case 'repair_in_progress':
        return 'repair';
      case 'update_review':
      case 'update_in_progress':
        return 'update';
      default:
        return null;
    }
  }

  function setLauncherState(payload) {
    if (!payload) return;
    currentStatePayload = payload;
    hasExplicitState = true;
    const preferredMode = preferredModeForState(payload);
    if (payload.kind === 'offline_repair_required' || payload.recoveryKind) {
      applyMode('error');
      showErrorPanel(payload);
      return;
    }
    exitError(preferredMode || 'launch');
    if (preferredMode) applyMode(preferredMode);
    // 离线来源每次启动都会先报一次「离线组件已就位」,随后才启动服务 —— 这只是一条信息,
    // 不是「可以进主界面了」:不亮进入按钮、不把进度拉满(真就绪只经 __horosaReady)。
    if (payload.kind === 'offline_ready') {
      setSubtitle(`本机组件 ${runtimeVersionForPayload(payload)} 来自离线包，这次不会联网下载。`);
      return;
    }
    if (payload.kind === 'launch_ready') {
      applyTone('ready');
      heroTitle.textContent = '已准备好';
      setProgress(100, payload.currentStep || '正在进入主界面');
      return;
    }
    if (currentTone !== 'ready') applyTone('launch');
  }

  // ── 替换前确认 ──
  function renderBlockingIssues(issues) {
    reviewBlocking.innerHTML = (issues || []).map((issue) => `<div>${escapeHtml(issue)}</div>`).join('');
    reviewBlocking.classList.toggle('hidden', !issues?.length);
  }

  function collectReviewDecisions() {
    return Array.from(reviewItems.querySelectorAll('[data-review-kind]')).reduce((acc, input) => {
      acc[input.dataset.reviewKind] = input.checked ? 'replace' : 'keep';
      return acc;
    }, {});
  }

  function syncReviewChoice() {
    currentReviewDecisions = collectReviewDecisions();
    const items = currentReviewPayload?.items || [];
    let replaceCount = 0;
    let needsAdmin = false;
    reviewItems.querySelectorAll('[data-review-kind]').forEach((input) => {
      const row = input.closest('.review-item');
      row.classList.toggle('is-on', input.checked);
      row.querySelector('.rv-act').textContent = input.checked ? '替换' : '保留';
      if (input.checked) {
        replaceCount += 1;
        const item = items.find((it) => it.kind === input.dataset.reviewKind);
        if (item?.requiresAdmin) needsAdmin = true;
      }
    });
    reviewAdminNote.classList.toggle('hidden', !needsAdmin);
    if (currentReviewPayload?.mode === 'update') {
      reviewContinueBtn.textContent = '开始更新';
    } else {
      reviewContinueBtn.textContent = replaceCount > 0 ? `替换 ${replaceCount} 项并继续` : '全部保留并继续';
    }
  }

  function renderReviewItems(payload) {
    reviewItems.innerHTML = (payload.items || [])
      .map((item) => {
        const selected = (currentReviewDecisions[item.kind] || payload.defaultSelections?.[item.kind]) === 'replace';
        const stateTag = ASSET_STATE_LABELS[item.state] || item.state;
        const tags = [
          `<span class="rv-tag${item.state === 'healthy' ? ' rv-tag--good' : item.state === 'outdated' || item.state === 'broken' ? ' rv-tag--warn' : ''}">${escapeHtml(stateTag)}</span>`,
          item.replaceRecommended ? '<span class="rv-tag rv-tag--good">建议替换</span>' : '<span class="rv-tag">建议保留</span>',
          item.requiresAdmin ? '<span class="rv-tag">需要管理员权限</span>' : ''
        ].join('');
        return `<label class="review-item">
          <input class="rv-cb" type="checkbox" data-review-kind="${escapeHtml(item.kind)}" ${selected ? 'checked' : ''} />
          <span class="rv-box" aria-hidden="true"><svg><use href="#xq-check"></use></svg></span>
          <span class="rv-main">
            <span class="rv-name">${escapeHtml(item.label)}<span class="rv-act"></span></span>
            <span class="rv-meta">${escapeHtml(item.details)}</span>
            <span class="rv-path">${escapeHtml(item.path)}</span>
            <span class="rv-tags">${tags}</span>
          </span>
        </label>`;
      })
      .join('');
    reviewItems.querySelectorAll('[data-review-kind]').forEach((input) => {
      input.addEventListener('change', syncReviewChoice);
    });
    syncReviewChoice();
  }

  function presentReview(payload) {
    const mode = payload.mode === 'update' ? 'update' : payload.mode === 'repair' ? 'repair' : 'install';
    exitError(mode);
    currentReviewPayload = payload;
    currentReviewDecisions = { ...(payload.defaultSelections || {}) };
    applyMode(mode);
    reviewKicker.textContent = mode === 'update' ? '更新前确认' : mode === 'repair' ? '修复前确认' : '替换前确认';
    // 取消 = 这一轮停下(壳层会报「已取消本次…」),不是「保留并继续」:如实写
    reviewIntro.textContent = '勾选要替换的项目，没勾选的原样保留。点「取消」就停在这里，什么都不会改动。';
    reviewCancelBtn.textContent = '取消';
    renderBlockingIssues(payload.blockingIssues || []);
    renderReviewItems(payload);
    setPanel('review');
    renderSteps(activeStep, { pendingStep: mode === 'update' ? 1 : 2 });
    setArc(currentPct);
    pushLine('已打开替换前确认，等你选择要替换的项目。');
    phaseLabel.textContent = '停在这里，等你确认要替换的项目。';
    reviewContinueBtn.focus({ preventScroll: true });
  }

  function clearReview() {
    currentReviewPayload = null;
    currentReviewDecisions = {};
    reviewItems.innerHTML = '';
    renderBlockingIssues([]);
    reviewAdminNote.classList.add('hidden');
    if (currentPanel === 'review') setPanel('none');
    if (currentTone !== 'error') renderSteps(activeStep);
  }

  // ── 过程记录 ──
  function inferLogLevel(message) {
    const text = String(message || '').toLowerCase();
    if (/错误|失败|未通过|不符|损坏|error|failed|mismatch|invalid/.test(text)) return 'error';
    if (/警告|warn|偏好读取失败/.test(text)) return 'warn';
    if (/完成|就绪|通过|ok|ready|成功/.test(text)) return 'ok';
    return 'info';
  }

  const LEVEL_LABELS = { info: '进行', ok: '完成', warn: '提醒', error: '出错' };

  function normalizeLogEntry(entry) {
    if (entry && typeof entry === 'object') {
      return { time: entry.time || nowTime(), level: entry.level || inferLogLevel(entry.message), message: entry.message || '' };
    }
    return { time: nowTime(), level: inferLogLevel(entry), message: String(entry || '') };
  }

  function renderLog() {
    statusLog.innerHTML = lines.length
      ? lines
          .map((entry) => `<div class="log-row${entry.level === 'error' ? ' log-row--error' : ''}">
            <span class="log-time">${escapeHtml(entry.time)}</span>
            <span class="log-level log-level--${escapeHtml(entry.level)}">${escapeHtml(LEVEL_LABELS[entry.level] || entry.level)}</span>
            <span class="log-message">${escapeHtml(entry.message)}</span>
          </div>`)
          .join('')
      : '<div class="log-row"><span class="log-message">还没有记录。</span></div>';
    statusLog.scrollTop = statusLog.scrollHeight;
    logSummaryNote.textContent = lines.length ? `共 ${lines.length} 条` : '';
  }

  function setLogOpen(open) {
    showLog = open;
    logDrawer.classList.toggle('hidden', !open);
    toggleLogBtn.setAttribute('aria-expanded', String(open));
    toggleLogLabel.textContent = open ? '收起记录' : '过程记录';
    if (open) statusLog.scrollTop = statusLog.scrollHeight;
  }

  function hideNotice() {
    clearTimeout(noticeTimer);
    noticeLine.classList.add('hidden');
    document.body.classList.remove('has-notice');
  }

  function showNotice(entry) {
    noticeLine.textContent = entry.message;
    noticeLine.classList.toggle('lx-notice--error', entry.level === 'error');
    noticeLine.classList.remove('hidden');
    document.body.classList.add('has-notice');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(hideNotice, 8000);
  }

  function pushLine(line, { always = false } = {}) {
    const entry = normalizeLogEntry(line);
    lines.push(entry);
    while (lines.length > 60) lines.shift();
    renderLog();
    // 出错面板已经把原因写在右栏,不再重复;其余的失败 / 提醒在底栏亮一行。
    // always:用户点的按钮自己失败了(如出错面板上的「重建本机组件」)—— 这条右栏里没有,必须亮出来,否则看着像点了没反应
    if ((entry.level === 'error' || entry.level === 'warn') && (always || currentTone !== 'error')) showNotice(entry);
  }

  // ── 由状态消息推断模式 ──
  function inferMode(message) {
    const text = String(message || '');
    if (!text) return null;
    if (hasExplicitState && currentStatePayload?.kind === 'offline_repair_required') {
      return 'error';
    }
    if (
      hasExplicitState &&
      currentStatePayload?.kind === 'offline_ready' &&
      /离线安装|本次不会联网下载|Trusted pkg|Ready/.test(text)
    ) {
      return 'offline';
    }
    if (/更新|替换应用|重开/.test(text)) return 'update';
    if (/修复|重装/.test(text)) return 'repair';
    if (
      /下载运行环境|准备安装运行环境|解压运行环境|运行环境安装完成|准备本机组件|部署本机组件|本机组件已准备完成|离线安装已自带完整本机组件/.test(
        text
      )
    ) {
      return currentMode === 'repair' ? 'repair' : 'install';
    }
    if (/检测到运行环境|检测到本机组件|正在检查安装配置|启动本地服务|本地服务已就绪/.test(text)) {
      return currentMode === 'update' ? 'update' : currentMode === 'repair' ? 'repair' : 'launch';
    }
    return null;
  }

  // ── 进度 ──
  function setProgress(pct, text, options = {}) {
    const indeterminate = Boolean(options.indeterminate);
    const numericPct = Number(pct);
    const clamped = Number.isFinite(numericPct) ? Math.max(0, Math.min(100, numericPct)) : currentPct;
    // 出错面板亮着时停在断点不动(重试开始时 __horosaProgress 会先退出出错再进来)
    if (currentTone === 'error') return;
    const inferredMode = inferMode(text);
    if (inferredMode) applyMode(inferredMode);
    currentPct = clamped;
    const phase = resolvePhase(clamped);
    // indeterminate = 正在等本地服务就绪(心跳每秒刷新此态)。此刻服务尚未真就绪,绝不能把四步全标完成
    // 或亮「进入主界面」—— 真就绪只经 __horosaReady 的非 indeterminate setProgress(100) 路径。
    const completeAll = !indeterminate && (currentTone === 'ready' || Boolean(phase.complete));
    progressIsIndeterminate = indeterminate;
    document.body.classList.toggle('is-indeterminate', indeterminate);
    setOrbit(indeterminate);
    progressTrack.classList.toggle('is-indeterminate', indeterminate);
    progressFill.style.width = `${clamped}%`;
    progressTrack.setAttribute('aria-valuenow', String(Math.round(clamped)));
    if (indeterminate) progressTrack.setAttribute('aria-valuetext', indeterminateA11yLabel());
    else progressTrack.removeAttribute('aria-valuetext');
    setProgressNumber(indeterminate ? indeterminateLabel() : clamped);
    setArc(clamped);
    activeStep = phase.step;
    phaseLabel.textContent = indeterminate ? indeterminateA11yLabel() : stepName(phase.step);
    if (currentPanel === 'review') {
      renderSteps(activeStep, { pendingStep: currentReviewPayload?.mode === 'update' ? 1 : 2 });
    } else {
      renderSteps(activeStep, { completeAll });
    }
    const message = text && text !== '—' ? text : '';
    setSubtitle(indeterminate ? [message, indeterminateWhy()].filter(Boolean).join('\n') : message);
  }

  function bindAction(button, handler) {
    button.addEventListener('click', async () => {
      try {
        await handler();
      } catch (error) {
        pushLine({ level: 'error', message: `操作失败：${window.HorosaShellErrors ? window.HorosaShellErrors.plain(error) : error.message || error}` }, { always: true });
      }
    });
  }

  async function bootstrapPreferences() {
    try {
      const payload = await invoke('load_preferences_payload');
      document.body.classList.toggle('compact-layout', Boolean(payload?.preferences?.compactLauncherLayout));
    } catch (error) {
      if (window.HorosaShellBridge.available()) {
        pushLine({ level: 'warn', message: '无法读取偏好设置，继续使用默认布局。' });
      }
    }
  }

  // ── 壳层调用的入口(名字与参数是壳 ↔ 页面的合同,不能改) ──
  window.__horosaMode = function (mode) {
    if (currentTone === 'error' && mode !== 'error') {
      exitError(mode);
      return;
    }
    applyMode(mode);
  };

  window.__horosaState = function (payload) {
    setLauncherState(payload);
  };

  window.__horosaStatus = function (message) {
    if (currentTone !== 'error') {
      const inferredMode = inferMode(message);
      if (inferredMode) applyMode(inferredMode);
    }
    pushLine(message);
  };

  window.__horosaProgress = function (pct, message, indeterminate) {
    if (currentTone === 'error' && retryPending) exitError(inferMode(message) || 'repair');
    setProgress(pct, message, { indeterminate: Boolean(indeterminate) });
    if (message) pushLine(message);
  };

  window.__horosaError = function (payload) {
    const normalized =
      typeof payload === 'string'
        ? {
            badge: '需要处理',
            title: '这次启动没有完成',
            summary: '星阙还没有准备好，你的数据和诊断记录都还在。',
            detail: '',
            recommendation: '先打开诊断中心看看；需要时再重建本机组件。',
            recoveryKind: 'generic_failure',
            primaryAction: 'open_diagnostics',
            secondaryActions: ['reveal_data', 'reveal_runtime'],
            rawError: payload
          }
        : payload;
    applyMode('error');
    setLauncherState(normalized);
    pushLine({
      level: 'error',
      message: normalized.rawError || normalized.detail || normalized.summary || normalized.title || '需要处理'
    });
  };

  window.__horosaReady = function (url) {
    hideErrorPanel();
    currentStatePayload = null;
    hasExplicitState = false;
    applyMode('launch');
    applyTone('ready');
    heroTitle.textContent = '已准备好';
    setProgress(100, '正在进入主界面');
    pushLine('星阙已准备完成，正在进入主界面…');
    setTimeout(() => {
      window.location.replace(url);
    }, 450);
  };

  window.__horosaPresentReview = function (payload) {
    presentReview(payload);
  };

  window.__horosaClearReview = function () {
    clearReview();
  };

  function replayPendingState() {
    if (window.__horosaPendingStatePayload) {
      window.__horosaState(window.__horosaPendingStatePayload);
    }
    if (window.__horosaPendingReviewPayload) {
      window.__horosaPresentReview(window.__horosaPendingReviewPayload);
    }
    if (window.__horosaPendingMode) {
      window.__horosaMode(window.__horosaPendingMode);
    }
    if (window.__horosaPendingProgress) {
      window.__horosaProgress(
        window.__horosaPendingProgress.pct,
        window.__horosaPendingProgress.message,
        window.__horosaPendingProgress.indeterminate
      );
    }
    if (Array.isArray(window.__horosaPendingStatusLines)) {
      window.__horosaPendingStatusLines.forEach((line) => {
        window.__horosaStatus(line);
      });
      window.__horosaPendingStatusLines = [];
    }
    if (window.__horosaPendingError) {
      window.__horosaError(window.__horosaPendingError);
      return;
    }
    if (window.__horosaPendingReadyUrl) {
      window.__horosaReady(window.__horosaPendingReadyUrl);
    }
  }

  bindAction(openPreferencesBtn, () => invoke('open_preferences_window_command'));
  bindAction(openDataBtn, () => invoke('reveal_special_path', { kind: 'data' }));
  bindAction(openRuntimeBtn, () => invoke('reveal_special_path', { kind: 'runtime' }));
  bindAction(openDiagnosticsBtn, () => invoke('open_diagnostics_window_command'));
  bindAction(enterMainBtn, () => {
    if (window.__horosaPendingReadyUrl) {
      window.location.replace(window.__horosaPendingReadyUrl);
      return Promise.resolve();
    }
    pushLine({ level: 'ok', message: '主界面马上就好' });
    return Promise.resolve();
  });
  bindAction(primaryCtaBtn, () => {
    if (!primaryActionKind) return runRepairAction();
    if (primaryActionKind === 'reinstall_offline_package') retryPending = true;
    return runLauncherAction(primaryActionKind);
  });
  bindAction(recoveryPrimaryBtn, () => runRepairAction());
  bindAction(toggleLogBtn, async () => {
    setLogOpen(!showLog);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && showLog) {
      setLogOpen(false);
      toggleLogBtn.focus();
    }
  });
  bindAction(reviewCancelBtn, () =>
    invoke('commit_asset_review', {
      request: {
        mode: currentReviewPayload?.mode,
        decisions: currentReviewDecisions,
        cancelled: true
      }
    })
  );
  bindAction(reviewContinueBtn, async () => {
    if (!currentReviewPayload) return;
    const result = await invoke('commit_asset_review', {
      request: {
        mode: currentReviewPayload.mode,
        decisions: currentReviewDecisions,
        cancelled: false
      }
    });
    renderBlockingIssues(result?.blockingIssues || []);
    if (result?.allowed) {
      pushLine('已确认要替换的项目，继续执行。');
    }
  });

  darkScheme.addEventListener('change', () => {
    drawArmillary();
    setArc(currentPct);
    setOrbit(progressIsIndeterminate && currentTone !== 'error');
  });
  reduceMotion.addEventListener('change', () => {
    if (orbiting) {
      armOrbit.endElement();
      orbiting = false;
    }
    setOrbit(progressIsIndeterminate && currentTone !== 'error');
  });

  applyMode('launch');
  applyTone('launch');
  setPanel('none');
  setProgress(8, '检查程序签名');
  renderLog();
  bootstrapPreferences();
  replayPendingState();
})();
