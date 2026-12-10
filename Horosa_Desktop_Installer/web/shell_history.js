// 更新台账(update-history.jsonl,壳 updater_* 各处 append_update_history 写的那几类事件)→ 人话。
// 偏好设置(最近一次更新 / 已下载好 / 没查成)与诊断中心(更新历史)共用这一份,不各写一套。
(function (root) {
  'use strict';

  function parse(lines) {
    return (lines || [])
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch (e) {
          return null;
        }
      })
      .filter((row) => row && row.event);
  }

  function lastOf(rows, event) {
    for (let i = rows.length - 1; i >= 0; i -= 1) if (rows[i].event === event) return rows[i];
    return null;
  }

  // 时刻 → 「今天 23:05」「昨天 09:12」「12-02 21:40」「2025-11-30 08:00」
  function whenText(ms, nowMs) {
    if (!ms) return '';
    const d = new Date(ms);
    const now = new Date(nowMs || Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 86400000);
    if (diff === 0) return `今天 ${hm}`;
    if (diff === 1) return `昨天 ${hm}`;
    if (d.getFullYear() === now.getFullYear()) return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`;
  }

  // helper 写完成标记时的重开结果(updater_helper.rs:先写 pending_manual,系统确认自动重开后改写成
  // auto_relaunch_confirmed)。pending_manual 只说明「自动重开没被确认」——读到这行时星阙已经开着,
  // 不能写成「需手动重开」,所以不给说法。
  const RELAUNCH = { auto_relaunch_confirmed: '已自动重开' };

  // 同一次更新的「完成」行可能记了不止一条(完成标记被读到不止一次):同一目标版本、中间没有别的
  // 更新完成行的,合成一条 —— 时刻取最早那条,重开结果有一条确认就算确认。新旧顺序与原台账一致。
  function displayRows(rows) {
    const out = [];
    let lastInstalled = null;
    (rows || []).forEach((row) => {
      if (row.event !== 'install_confirmed') {
        out.push(row);
        return;
      }
      if (lastInstalled && lastInstalled.to === row.to) {
        if (RELAUNCH[row.relaunchStatus] && !RELAUNCH[lastInstalled.relaunchStatus]) lastInstalled.relaunchStatus = row.relaunchStatus;
        if ((row.ts || 0) && (!lastInstalled.ts || row.ts < lastInstalled.ts)) lastInstalled.ts = row.ts;
        return;
      }
      lastInstalled = Object.assign({}, row);
      out.push(lastInstalled);
    });
    return out;
  }

  // 一次更新是从哪一版来的:同一个目标版本、在完成之前的「已下载好」带 from,「开始安装」带当时的壳版本
  function fromVersionOf(rows, installed) {
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const r = rows[i];
      if ((r.ts || 0) > (installed.ts || 0)) continue;
      if (r.event === 'staged_ready' && r.to === installed.to && r.from) return r.from;
      if (r.event === 'apply_begin' && r.to === installed.to && r.shellVersion) return r.shellVersion;
    }
    return '';
  }

  // 一行台账 → { text, detail };认不出的事件照原名写,不吞掉
  function describe(row, rows) {
    const to = row.to || '';
    switch (row.event) {
      case 'install_confirmed': {
        const from = fromVersionOf(rows || [], row);
        return { text: from ? `更新完成 ${from} → ${to}` : `更新完成，现在是 ${to}`, detail: RELAUNCH[row.relaunchStatus] || '' };
      }
      case 'staged_ready':
        return { text: `新版本 ${to} 已下载好`, detail: '主窗口会提示「重启更新」，点了才安装' };
      case 'apply_begin':
        return { text: `开始安装 ${to}`, detail: row.mode === 'incremental' ? '增量更新，只换变了的部分' : '完整更新' };
      case 'helper_handoff':
        return { text: `交给安装助手换上 ${to}`, detail: '' };
      case 'apply_runtime_ok':
        return { text: '本机组件已换好', detail: row.runtimeVersion || '' };
      case 'apply_failed':
        return { text: '安装没成功', detail: '原来的版本照常能用；原始信息见下方「原始记录」' };
      case 'watchdog_rollback':
        return { text: '新版本没能正常打开，已退回原来的版本', detail: '' };
      case 'download_error':
        return { text: '下载没成功', detail: '原来的版本照常能用；原始信息见下方「原始记录」' };
      case 'check_failed':
        return { text: '检查更新没成功', detail: '网络或更新源暂时连不上，稍后会自动再查' };
      case 'notify_only':
        return { text: `有新版本 ${to}`, detail: '这一版要手动下载安装包' };
      case 'downgrade_blocked':
        return { text: '没有装回旧版本', detail: row.remote && row.local ? `远端 ${row.remote} 比本机 ${row.local} 旧` : '' };
      default:
        return { text: String(row.event), detail: '' };
    }
  }

  const api = { parse, displayRows, lastOf, whenText, describe, fromVersionOf, RELAUNCH };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.HorosaShellHistory = api;
})(typeof window !== 'undefined' ? window : null);
