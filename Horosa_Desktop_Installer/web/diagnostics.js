(function () {
  const $ = (id) => document.getElementById(id);
  const logPath = $('logPath');
  const appDataDir = $('appDataDir');
  const runtimeDir = $('runtimeDir');
  const sharedWarn = $('sharedRuntimeWarning');
  const logOutput = $('logOutput');
  const assetList = $('assetList');
  const ledgerOutput = $('ledgerOutput');
  const updateHistoryOutput = $('updateHistoryOutput');
  const updateHistoryRaw = $('updateHistoryRaw');
  const History = window.HorosaShellHistory;
  const diagStatus = $('diagStatus');

  // 操作结果 / 报错写在页头下面这一行(日志框每 4 秒自动刷新,写在那里会被冲掉)。
  // 这一行一直在页面里(读屏软件要先认得这块「状态」区,往里写字才会读出来),没字时样式上收起。
  function say(message) {
    diagStatus.textContent = message || '';
  }

  // 壳层报错 → 中文一句 + 原始信息(shell_errors.js,页面先于本文件载入)
  function errorText(error) {
    return window.HorosaShellErrors.withDetail(error);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  // 长路径只在「/」后折行
  function pathHtml(p) {
    return esc(p).replace(/\//g, '/<wbr>');
  }

  // 资产状态 → 中文(与启动器审查页同一套叫法)
  const ASSET_STATE_LABELS = {
    healthy: '可复用',
    outdated: '版本旧',
    broken: '损坏或不完整',
    pending: '待处理',
    cache_only: '待清理缓存'
  };
  const ASSET_STATE_TONE = { healthy: 'ok', outdated: 'warn', broken: 'bad', pending: 'warn', cache_only: 'plain' };

  // 启动账本 JSONL → 人可读分段表:「layer seg  t=…ms (ms=…)」,解析失败的行原样展示(折在「原始账本」里)
  function renderLedger(lines) {
    if (!lines || !lines.length) {
      return '暂无账本数据(完成一次启动后生成)。';
    }
    return lines
      .map((line) => {
        try {
          const row = JSON.parse(line);
          const t = row.t_ms != null ? `t=${row.t_ms}ms` : '';
          const ms = row.ms != null ? ` 段耗时=${row.ms}ms` : '';
          const extra = row.extra ? ` ${JSON.stringify(row.extra)}` : '';
          return `${String(row.layer || '').padEnd(4)} ${String(row.seg || '').padEnd(24)} ${t}${ms}${extra}`;
        } catch (e) {
          return line;
        }
      })
      .join('\n');
  }

  // 上次启动:几个里程碑,全换算到壳进程的时间轴上。
  //   rust.* / web.*:本来就从壳进程起算;
  //   sh.*:起停脚本自己的时钟(从脚本开跑起算),要加上壳拉起脚本那一刻(rust.script_spawn)才对得上;
  //        这一刻没记下来(比如后台是上一轮留下、没重新拉起)就不画 sh.*,不把两条时钟混在一起。
  const BOOT_MARKS = [
    ['web.first_render', '界面首帧'],
    ['sh.py_http_ready', '排盘引擎就绪'],
    ['sh.ready', '后台就绪'],
    ['web.first_chart_paint', '首张盘画出']
  ];
  function renderBoot(lines) {
    const at = {};
    (lines || []).forEach((line) => {
      try {
        const row = JSON.parse(line);
        if (row && row.seg && typeof row.t_ms === 'number') at[row.seg] = row.t_ms;
      } catch (e) {
        /* 原样留在原始账本里 */
      }
    });
    const spawn = at['rust.script_spawn'];
    const onShellClock = (seg) => {
      if (typeof at[seg] !== 'number') return null;
      if (!seg.startsWith('sh.')) return at[seg];
      return typeof spawn === 'number' ? spawn + at[seg] : null;
    };
    const marks = BOOT_MARKS.map(([seg, name]) => [name, onShellClock(seg)]).filter(([, v]) => v != null).sort((x, y) => x[1] - y[1]);
    const total = marks.reduce((m, [, v]) => Math.max(m, v), 0);
    const bar = $('bootBar');
    if (!marks.length || !total) {
      $('bootTotal').innerHTML = '<span class="boot-none">还没有启动记录</span>';
      bar.innerHTML = '';
      $('bootMarks').innerHTML = '<div class="boot-hint">完成一次启动后生成。</div>';
      return;
    }
    $('bootTotal').innerHTML = `${(total / 1000).toFixed(1)}<small>秒</small>`;
    bar.innerHTML = `<i style="width:100%"></i>${marks.slice(0, -1).map(([, v]) => `<b style="left:${(v / total * 100).toFixed(1)}%"></b>`).join('')}`;
    $('bootMarks').innerHTML = marks.map(([name, v]) => `<dt>${esc(name)}</dt><dd>${(v / 1000).toFixed(2)} 秒</dd>`).join('');
  }

  function renderAssets(assets) {
    assetList.innerHTML = (assets || [])
      .map(
        (item) => `
          <div class="asset-row">
            <div class="asset-row-top">
              <div class="asset-row-title">${esc(item.label)}</div>
              <div class="asset-row-state is-${ASSET_STATE_TONE[item.state] || 'plain'}">${esc(ASSET_STATE_LABELS[item.state] || item.state)}</div>
            </div>
            <div class="asset-row-copy">${esc(item.details)}</div>
            <code class="asset-row-path">${pathHtml(item.path)}</code>
          </div>
        `
      )
      .join('') || '当前未检测到需要审查的资产。';
  }

  // 更新历史:新的在上,每条一句人话 + 一句说明;原始 JSONL 折在「原始记录」里
  function renderUpdateHistory(lines) {
    updateHistoryRaw.textContent = (lines || []).join('\n') || '(空)';
    const rows = History.displayRows(History.parse(lines));
    if (!rows.length) {
      updateHistoryOutput.innerHTML = '<li class="history-empty">暂无更新历史(完成一次更新后生成)。</li>';
      return;
    }
    updateHistoryOutput.innerHTML = rows
      .slice()
      .sort((x, y) => (y.ts || 0) - (x.ts || 0))
      .slice(0, 8)
      .map((row) => {
        const d = History.describe(row, rows);
        return `<li><div class="history-when">${esc(History.whenText(row.ts))}</div><div class="history-text">${esc(d.text)}</div>${d.detail ? `<div class="history-detail">${esc(d.detail)}</div>` : ''}</li>`;
      })
      .join('');
  }

  const invoke = window.HorosaShellBridge.invoke;

  async function refresh() {
    const payload = await invoke('read_diagnostics_snapshot');
    logPath.innerHTML = pathHtml(payload.logPath);
    appDataDir.innerHTML = pathHtml(payload.appDataDir);
    runtimeDir.innerHTML = pathHtml(payload.runtimeDir);
    sharedWarn.textContent = payload.sharedRuntimeWarning || '';
    sharedWarn.classList.toggle('hidden', !payload.sharedRuntimeWarning);
    // 自动刷新时日志若已在最底就跟着到底;用户往上翻着看时不打扰
    const atBottom = logOutput.scrollTop + logOutput.clientHeight >= logOutput.scrollHeight - 4;
    logOutput.textContent = payload.lines.join('\n');
    if (atBottom) logOutput.scrollTop = logOutput.scrollHeight;
    ledgerOutput.textContent = renderLedger(payload.ledgerLines);
    renderBoot(payload.ledgerLines);
    renderUpdateHistory(payload.updateHistoryLines);
    renderAssets(payload.assets);
  }

  $('refreshBtn').addEventListener('click', () => {
    refresh()
      .then(() => say(''))
      .catch((error) => say(errorText(error)));
  });

  $('openLogsBtn').addEventListener('click', () => {
    invoke('reveal_special_path', { kind: 'logs' }).catch((error) => say(errorText(error)));
  });

  document.querySelectorAll('[data-reveal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      invoke('reveal_special_path', { kind: btn.dataset.reveal }).catch((error) => say(errorText(error)));
    });
  });

  // 一键诊断包:壳收集 logs/台账/状态文件/系统信息 → 桌面 zip + Finder 定位
  const exportBtn = $('exportBundleBtn');
  exportBtn.addEventListener('click', () => {
    exportBtn.disabled = true;
    exportBtn.textContent = '正在打包…';
    invoke('export_diagnostics_bundle')
      .then((path) => {
        exportBtn.textContent = '已导出到桌面';
        say(`诊断包已生成：${path}`);
      })
      .catch((error) => {
        exportBtn.textContent = '导出诊断包';
        say(errorText(error));
      })
      .finally(() => {
        setTimeout(() => {
          exportBtn.disabled = false;
          exportBtn.textContent = '导出诊断包';
        }, 4000);
      });
  });

  refresh().catch((error) => say(errorText(error)));
  setInterval(() => {
    refresh().catch(() => {});
  }, 4000);
})();

// ── 版面与缩放读数 ────────────────────────────────────────────────────────
// 由来(2026-08-27):旧机缩放档下全站底部一大条死带,而我们手上只有用户拍的照片,
// 只能靠量比例反推病因,来回折腾多轮。把关键读数直接摆在诊断页上,下次一屏截图即定谳。
//
// 三种引擎行为(真机实证):
//   跟随   rect 读数跟着缩放走(新系统 / Chromium)
//   不跟随 画面缩放了但读数不跟(旧 MacBook 实测)—— 历史上按读数换算版面就会算错
//   未缩放 声明了缩放但画面没缩放
// 现行代码两种都不依赖(改为直接量容器),此处读数仅供排障与回归取证。
(function () {
  function measure() {
    var d = document.documentElement;
    var declared = 1;
    var z = parseFloat(d.style.zoom);
    if (z > 0) declared = z;
    try {
      if (declared === 1) {
        var s = window.localStorage.getItem('horosa.shell.zoom');
        var sz = parseFloat(s);
        if (sz > 0) declared = sz;
      }
    } catch (e) {}

    var probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;left:0;top:0;width:1000px;height:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    var rectScale = probe.getBoundingClientRect().width / 1000;
    document.body.removeChild(probe);

    var fx = document.createElement('div');
    fx.setAttribute('aria-hidden', 'true');
    fx.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(fx);
    var lw = fx.offsetWidth, lh = fx.offsetHeight;
    document.body.removeChild(fx);

    var grew = (lh > 0 && window.innerHeight > 0) ? (lh / window.innerHeight) : 1;
    var engine;
    if (declared === 1) {
      engine = '未缩放档(读数无差异)';
    } else if (Math.abs(grew - 1 / declared) > 0.08) {
      engine = '未缩放 — 声明了缩放但画面没缩放';
    } else if (Math.abs(rectScale - declared) < 0.03) {
      engine = '跟随 — 读数随缩放变化';
    } else {
      engine = '不跟随 — 画面已缩放但读数不变';
    }
    return { declared: declared, layoutW: lw, layoutH: lh, engine: engine };
  }

  function paint() {
    try {
      var m = measure();
      var set = function (id, txt) {
        document.getElementById(id).textContent = txt;
      };
      set('zoomDeclared', Math.round(m.declared * 100) + '%');
      set('zoomLayout', (m.layoutW || '?') + ' × ' + (m.layoutH || '?') + ' 点'
        + '(窗口 ' + window.innerWidth + ' × ' + window.innerHeight + ')');
      set('zoomEngine', m.engine);
    } catch (e) {}
  }

  if (document.body) { paint(); } else { document.addEventListener('DOMContentLoaded', paint); }
  window.addEventListener('resize', function () { setTimeout(paint, 60); });
  document.getElementById('refreshBtn').addEventListener('click', function () { setTimeout(paint, 60); });
})();
