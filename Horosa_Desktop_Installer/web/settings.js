(function () {
  const $ = (id) => document.getElementById(id);
  const statusToast = $('statusToast');
  const savedChip = $('savedChip');
  const sealSharedBtn = $('sealSharedBtn');
  const switches = Array.from(document.querySelectorAll('.switch[data-key]'));
  let prefs = null; // 偏好窗只改自己那三个开关;其余键原样带回(壳那边也会再保一次)

  // 壳层报错 → 一句看得懂的中文(shell_errors.js,页面先于本文件载入)
  function errorText(error) {
    return window.HorosaShellErrors.plain(error);
  }

  const invoke = window.HorosaShellBridge.invoke;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function normPath(p) {
    return String(p || '').replace(/\/+$/, '');
  }
  // 长路径只在「/」后折行
  function pathHtml(p) {
    return esc(p).replace(/\//g, '/<wbr>');
  }

  // 提示区一直在页面里(读屏软件要先认得这块「状态」区,往里写字才会读出来);没字时样式上收起
  function showToast(message) {
    statusToast.textContent = message;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      statusToast.textContent = '';
    }, 2400);
  }

  function flashSaved() {
    savedChip.textContent = '已保存';
    savedChip.classList.add('is-on');
    clearTimeout(flashSaved._timer);
    flashSaved._timer = setTimeout(() => {
      savedChip.classList.remove('is-on');
      savedChip.textContent = '';
    }, 2000);
  }

  const History = window.HorosaShellHistory;
  const whenText = (ms) => History.whenText(ms);

  const ICONS = {
    ok: '<svg viewBox="0 0 24 24"><path d="M12 3.5 19 6v5.2c0 4.4-2.7 7.5-7 9.3-4.3-1.8-7-4.9-7-9.3V6l7-2.5Z"/><path d="m8.8 12 2.1 2.1 4.5-5"/></svg>',
    warn: '<svg viewBox="0 0 24 24"><path d="M12 4.2 20.8 19.5H3.2z"/><path d="M12 10v4.4"/><path d="M12 17.1v.1"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/></svg>'
  };

  // 核对项:形状(勾 / 叉)+ 字,不只靠颜色
  function checkItem(ok, label, note, extraClass) {
    const mark = ok
      ? '<span class="check-mark is-ok" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.5 6.3 5 8.6 9.6 3.6"/></svg></span>'
      : '<span class="check-mark is-bad" aria-hidden="true">!</span>';
    const word = ok ? '' : '<span class="visually-hidden">（有问题）</span>';
    return `<li class="${extraClass || ''}">${mark}<span class="check-label">${esc(label)}${word}</span>${note ? `<span class="check-note">${note}</span>` : ''}</li>`;
  }

  function setTile(prefix, tone, title, sub) {
    const tile = $(`${prefix}Tile`);
    const icon = $(`${prefix}Icon`);
    tile.classList.toggle('tile--warn', tone === 'warn');
    icon.className = `tile-icon tile-icon--${tone === 'warn' ? 'warn' : tone === 'accent' ? 'accent' : tone === 'neutral' ? 'neutral' : 'ok'}`;
    $(`${prefix}Title`).textContent = title;
    $(`${prefix}Sub`).innerHTML = sub || '';
  }

  // ── 本机组件 ──
  function renderRuntime(payload, assets) {
    const rt = payload.runtimeVersion || '';
    const expect = payload.expectedRuntimeVersion || '';
    // 只看真在用的那一份(位置 = 本页「位置」那一行);另一份没在用的坏了、已下载的归档坏了,都不算组件坏
    const inUse = normPath(payload.runtimeDir);
    const broken = Boolean(inUse) && (assets || []).some((a) => normPath(a.path) === inUse && a.state === 'broken');
    const filesOk = Boolean(rt) && !broken;
    const versionOk = Boolean(rt) && (!expect || rt === expect);
    const warn = payload.sharedRuntimeWarning || '';
    const flag = $('runtimeFlag');
    const icon = $('runtimeIcon');
    let tone = 'ok';
    let title = '可正常使用';
    let sub = `<span class="num">${esc(rt)}</span>`;
    let note = '排盘用的计算引擎和后台服务';
    if (!rt) {
      tone = 'warn';
      title = '还没装好';
      sub = '排盘要用的组件不在这台 Mac 上';
      note = '点「重装本机组件」装上，命盘、事盘和设置不受影响。';
    } else if (broken) {
      tone = 'warn';
      title = '需要重装';
      sub = `<span class="num">${esc(rt)}</span> · 文件不全或已损坏`;
      note = '点「重装本机组件」修好，命盘、事盘和设置不受影响。';
    } else if (!versionOk) {
      tone = 'warn';
      title = '版本对不上';
      sub = `本机 <span class="num">${esc(rt)}</span> · 这一版要 <span class="num">${esc(expect)}</span>`;
      note = '一般是更新做到一半。重开星阙会接着装；还不行就重装本机组件。';
    } else if (warn) {
      tone = 'warn';
      title = payload.sharedRuntimeFixable ? '权限需要收紧' : '权限过宽';
      sub = `组件本身可正常使用 · <span class="num">${esc(rt)}</span>`;
      note = esc(warn);
    }
    setTile('runtime', tone, title, sub);
    icon.innerHTML = tone === 'warn' ? (warn && rt && filesOk && versionOk ? ICONS.lock : ICONS.warn) : ICONS.ok;
    flag.classList.toggle('hidden', tone !== 'warn');
    $('runtimeNote').innerHTML = note;
    const checks = [
      checkItem(filesOk, '文件齐全', filesOk ? '运行要用的文件都在' : (rt ? '缺文件或已损坏' : '没找到组件')),
      checkItem(versionOk, '版本配套', versionOk ? `与星阙 ${esc(payload.appVersion)} 对得上` : (rt ? `本机 ${esc(rt)}，这一版要 ${esc(expect)}` : '—'))
    ];
    const needsRepair = !rt || broken || !versionOk;
    // 权限问题排在修复之后时,标题与说明都让给了修复 —— 原话放在这一项里,不丢
    if (warn) checks.push(checkItem(false, '权限过宽', needsRepair ? esc(warn) : '这台 Mac 上的其他账户也能改动里面的文件'));
    checks.push(`<li class="check-path"><span class="check-mark is-plain" aria-hidden="true"></span><span class="check-label">位置</span><code class="path-value">${pathHtml(payload.runtimeDir)}</code></li>`);
    $('runtimeChecks').innerHTML = checks.join('');
    // 主按钮按问题主次给:组件没装好 / 坏了 / 版本对不上 → 重装;只剩权限问题 → 收紧权限
    sealSharedBtn.classList.toggle('hidden', !payload.sharedRuntimeFixable);
    sealSharedBtn.classList.toggle('btn--primary', !needsRepair);
    $('repairRuntimeBtn').classList.toggle('btn--primary', needsRepair);
  }

  // ── 更新:台账 → 最近一次更新 / 已下载好待装 / 上次没查成(翻译规则在 shell_history.js,诊断中心同一份) ──
  // 「1.2.10」比「1.2.9」新:按点分的数字逐段比(预发布后缀不参与)
  function versionNewer(a, b) {
    const parts = (v) => String(v || '').split(/[-+]/)[0].split('.').map((x) => parseInt(x, 10) || 0);
    const x = parts(a);
    const y = parts(b);
    for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
      if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    }
    return false;
  }

  function renderUpdate(payload) {
    const rows = History.displayRows(History.parse(payload.updateHistoryLines));
    const lastCheck = payload.lastUpdateCheckMs || 0;
    const installed = History.lastOf(rows, 'install_confirmed');
    const failed = History.lastOf(rows, 'check_failed');
    const ver = payload.appVersion;
    const autoOn = Boolean(payload.preferences && payload.preferences.autoCheckUpdates);
    const icon = $('updateIcon');
    // 「已备好」只信壳当下的暂存状态(没过期、下载的文件都还在),不信台账里的旧「已下载好」行
    const staged = String(payload.stagedUpdateVersion || '').trim();
    if (staged && versionNewer(staged, ver)) {
      const how = autoOn ? '主窗口提示「重启更新」时点一下就装' : '打开「自动检查更新」，主窗口才会提示安装';
      setTile('update', 'accent', '新版本已备好', `<span class="num">${esc(staged)}</span> 已下载好 · ${how}`);
      icon.innerHTML = ICONS.down;
    } else if (failed && (failed.ts || 0) > lastCheck) {
      setTile('update', 'warn', '上次没查成', '网络或更新源暂时连不上，稍后会自动再查');
      icon.innerHTML = ICONS.warn;
    } else {
      const sub = lastCheck ? `上次检查 ${esc(whenText(lastCheck))}` : '还没检查过';
      setTile('update', 'neutral', `星阙 ${ver}`, sub + (autoOn ? '' : ' · 自动检查已关'));
      icon.innerHTML = ICONS.clock;
    }
    const items = [];
    if (installed) {
      const from = History.fromVersionOf(rows, installed);
      const what = from ? `${esc(from)} → ${esc(installed.to)}` : `更新到 ${esc(installed.to)}`;
      const relaunch = History.RELAUNCH[installed.relaunchStatus];
      const how = relaunch ? ` · ${relaunch}` : '';
      items.push(checkItem(true, '最近一次更新', `${esc(whenText(installed.ts))} · ${what}${how}`));
    } else {
      items.push(`<li><span class="check-mark is-plain" aria-hidden="true"></span><span class="check-label">最近一次更新</span><span class="check-note">还没有更新记录</span></li>`);
    }
    $('updateChecks').innerHTML = items.join('');
  }

  function renderSwitches() {
    switches.forEach((btn) => {
      btn.setAttribute('aria-checked', String(Boolean(prefs && prefs[btn.dataset.key])));
    });
  }

  async function loadPayload() {
    const payload = await invoke('load_preferences_payload');
    prefs = Object.assign({}, payload.preferences);
    renderSwitches();
    $('appDataDir').innerHTML = pathHtml(payload.appDataDir);
    $('logsDir').innerHTML = pathHtml(payload.logsDir);
    $('appVersion').textContent = payload.appVersion;
    $('supportedArch').textContent = payload.supportedArch;
    renderUpdate(payload);
    // 组件文件是否齐全:诊断中心同一份资产核对(读不到就只按版本号判)
    let assets = [];
    try {
      const diag = await invoke('read_diagnostics_snapshot');
      assets = (diag && diag.assets) || [];
    } catch (e) {
      assets = [];
    }
    renderRuntime(payload, assets);
  }

  // 拨开关即保存;失败就拨回去并说原因
  async function toggle(btn) {
    if (!prefs) return;
    const key = btn.dataset.key;
    const next = !prefs[key];
    const before = prefs[key];
    prefs[key] = next;
    renderSwitches();
    try {
      await invoke('save_preferences_command', { preferences: prefs });
      flashSaved();
    } catch (error) {
      prefs[key] = before;
      renderSwitches();
      showToast(errorText(error));
    }
  }
  switches.forEach((btn) => btn.addEventListener('click', () => toggle(btn)));

  async function sealShared() {
    sealSharedBtn.disabled = true;
    try {
      const out = await invoke('seal_shared_runtime_permissions_command');
      showToast(out && out.sharedRuntimeWarning ? '还有没收紧的地方，见上面的说明' : '共享权限已收紧');
      await loadPayload();
    } finally {
      sealSharedBtn.disabled = false;
    }
  }

  function bind(id, fn) {
    $(id).addEventListener('click', async () => {
      try {
        await fn();
      } catch (error) {
        showToast(errorText(error));
      }
    });
  }

  bind('sealSharedBtn', sealShared);
  bind('openRuntimeBtn', () => invoke('reveal_special_path', { kind: 'runtime' }));
  bind('repairRuntimeBtn', () => invoke('trigger_runtime_repair_command'));
  bind('checkUpdatesBtn', async () => {
    await invoke('trigger_update_check_command');
    showToast('正在检查，结果见主窗口的更新卡');
    // 检查在主窗口那边跑;过一会儿重读一次,好把「上次检查」刷新
    setTimeout(() => loadPayload().catch(() => {}), 8000);
  });
  bind('openDataBtn', () => invoke('reveal_special_path', { kind: 'data' }));
  bind('openLogsBtn', () => invoke('reveal_special_path', { kind: 'logs' }));
  bind('openDiagnosticsBtn', () => invoke('open_diagnostics_window_command'));

  loadPayload().catch((error) => showToast(errorText(error)));
})();
