// 启动页的浑天仪:几道粗线 + 正中星阙标志,外圈子午环兼作进度环。
// 只画静态仪器(子午环暗轨、地平环、赤道环、天轴);进度弧、进度头、断点标记是叠在上面的
// 独立元素,由 app.js 改属性驱动(不逐帧重画 DOM)。
// 🔴 旋转一律写 SVG 自己的 transform 属性 / SMIL(用户坐标,带圆心),不用 CSS transform + transform-origin:
//    WebKit 在页面 CSS zoom≠1 时把 SVG 元素的 transform-origin 像素值算错,进度头会被转到窗口外(1.4 倍缩放实测)。
//
// 画法要点:
//   · 斜投影:东向坐标映到屏幕上的固定方向,子午环因此永远是正圆,可以直接当进度环读;
//   · 地平 / 赤道与子午环同径(都是大圆),两端搭在子午环上;斜投影下会探出几像素,收回到
//     与子午环外缘对齐,并且与子午环叠着的那一段垫在子午环下面、不出断口;
//   · 前后关系:各段按东向坐标从远到近画,近处的段先垫一道底色描边 → 交叉处出断口,看得出谁压谁;
//   · 天轴两头穿过子午环再戳出去一截,穿过处有枢钉。
// 环色由调用方传入(app.js 从 style.css 的 --arm-* 变量读出,系统换明暗时重画);远近渐变在这里混好再写死,
// 不用 CSS color-mix() —— 没升级 Safari 的 macOS 12(WebKit < 16.2)不认它,整架环线会消失。
// 进度弧 / 进度头 / 断点在另一张叠层 SVG 里:等待态转动只重画叠层,不连带七百多段的仪器每帧重画。
(function (root) {
  const D = Math.PI / 180;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const f = (n) => n.toFixed(1);
  const hex = (c) => {
    const m = String(c || '').trim().replace('#', '');
    const full = m.length === 3 ? m.split('').map((x) => x + x).join('') : m;
    const n = parseInt(full, 16);
    return Number.isFinite(n) && full.length === 6 ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [128, 128, 128];
  };
  const mixHex = (a, b, t) => {
    const k = Math.max(0, Math.min(1, t));
    return `rgb(${[0, 1, 2].map((i) => Math.round(a[i] * k + b[i] * (1 - k))).join(',')})`;
  };

  // 视图盒固定,外面用 CSS 等比缩放
  const VIEW = { w: 360, h: 340, cx: 180, cy: 170, R: 128 };

  function render(options) {
    const o = options || {};
    const uid = o.uid || 'lx';
    const { w: S, h: H0, cx, cy, R } = VIEW;
    const C = [0.3, -0.38];                         // 斜投影:东向 → 屏幕方向
    const pj = (p) => [cx + R * (p[0] + C[0] * p[2]), cy - R * (p[1] + C[1] * p[2]), p[2]];
    const phi = 40 * D;
    const P = [-Math.cos(phi), Math.sin(phi), 0];   // 天轴(北极朝左上)
    const X = [1, 0, 0];
    const Y = [0, 1, 0];
    const Z = [0, 0, 1];
    const U = norm(cross(P, Z));
    const k = 0.65;
    const W = (tier) => R * k * ({ 1: 0.088, 2: 0.07, 4: 0.042 }[tier]);
    const GAP = Math.max(2, R * 0.016);
    const WM = Math.max(2.5, R * 0.018);           // 外圈(进度环)是一道细线
    const ZMAX = 1.12;
    const rings = [
      { key: 'mer', tier: 1, u: Y, v: X },
      { key: 'hor', tier: 1, u: X, v: Z },
      { key: 'equ', tier: 2, u: U, v: Z, bias: 0.08 }
    ];
    const ringPt = (rg, a) => add(mul(rg.u, Math.cos(a * D)), mul(rg.v, Math.sin(a * D)));
    const tzOf = (z) => (z / ZMAX + 1) / 2;         // 0 = 最远 … 1 = 最近
    const near = hex((o.palette && o.palette.rn) || '#c7a26a');
    const far = hex((o.palette && o.palette.rf) || '#3a3022');
    const ringCol = (tz) => mixHex(near, far, Math.pow(tz, 0.85));
    const seg = (p0, p1) => `M${f(p0[0])} ${f(p0[1])}L${f(p1[0])} ${f(p1[1])}`;
    const items = [];
    const N = 100;
    const step = 360 / N;

    rings.forEach((rg) => {
      for (let i = 0; i < N; i += 1) {
        const a0 = i * step;
        const a1 = a0 + step;
        const am = (a0 + a1) / 2;
        const z = ringPt(rg, am)[2];
        const tz = tzOf(z);
        const e = step * 0.5;
        const wr = rg.key === 'mer' ? WM : W(rg.tier) * (0.62 + 0.38 * tz);
        const lim = 1 - Math.max(0, wr - WM) / 2 / R;
        const cl = (q) => {
          if (rg.key === 'mer') return q;
          const ux = (q[0] - cx) / R;
          const uy = (q[1] - cy) / R;
          const rr = Math.hypot(ux, uy);
          return rr > lim ? [cx + (ux / rr) * lim * R, cy + (uy / rr) * lim * R, q[2]] : q;
        };
        const g0 = cl(pj(ringPt(rg, a0 - e * 0.7)));
        const g1 = cl(pj(ringPt(rg, a1 + e * 0.7)));
        const c0 = cl(pj(ringPt(rg, a0 - e)));
        const c1 = cl(pj(ringPt(rg, a1 + e)));
        const pm = pj(ringPt(rg, am));
        const rrm = Math.hypot((pm[0] - cx) / R, (pm[1] - cy) / R);
        const under = rg.key !== 'mer' && (1 - rrm) * R < WM / 2 + wr / 2 + GAP * 2.2 + R * 0.015;
        const col = rg.key === 'mer' ? 'var(--arm-trk)' : ringCol(tz);
        let html = tz > 0.12 && !under ? `<path class="ag" d="${seg(g0, g1)}" style="stroke-width:${f(wr + GAP * 2)}"/>` : '';
        html += `<path class="al" d="${seg(c0, c1)}" style="stroke:${col};stroke-width:${f(wr)}"/>`;
        items.push({ z: under ? z - 3 : z + (rg.bias || 0), html });
      }
    });

    // 天轴:两极之间分段,两头穿过子午环再戳出去一截,端头圆
    const AL = 1.2;
    const NA = 32;
    for (let i = 0; i < NA; i += 1) {
      const s0 = -AL + (2 * AL * i) / NA;
      const s1 = -AL + (2 * AL * (i + 1)) / NA;
      const ex = AL / NA;
      const z = mul(P, (s0 + s1) / 2)[2];
      const wa = W(4);
      const g0 = pj(mul(P, Math.max(-AL, s0 - ex * 0.3)));
      const g1 = pj(mul(P, Math.min(AL, s1 + ex * 0.3)));
      const c0 = pj(mul(P, Math.max(-AL, s0 - ex)));
      const c1 = pj(mul(P, Math.min(AL, s1 + ex)));
      const tip = i === 0 || i === NA - 1 ? ' tip' : '';
      items.push({
        z: z - 0.12,
        html: `<path class="ag${tip}" d="${seg(g0, g1)}" style="stroke-width:${f(wa + GAP * 2)}"/><path class="al${tip}" d="${seg(c0, c1)}" style="stroke:${ringCol(tzOf(z))};stroke-width:${f(wa)}"/>`
      });
    }
    // 枢钉:天轴穿过子午环的两处
    [P, mul(P, -1)].forEach((p3) => {
      const p = pj(p3);
      items.push({
        z: p3[2] + 0.002,
        html: `<circle class="acap" cx="${f(p[0])}" cy="${f(p[1])}" r="${f(Math.max(W(4) * 1.4, R * 0.022))}" style="stroke-width:${f(GAP * 0.9)}"/>`
      });
    });
    items.sort((a, b) => a.z - b.z);

    // 进度环:周长恰为 100 的圆整体放大到外圈,stroke-dasharray 直接按百分比写 —— 不靠 pathLength
    // (旧系统内核若不认 <circle pathLength>,按真实周长算,满格只画出约一成)
    const ARC_UNIT_R = (50 / Math.PI).toFixed(6);
    // 正中星阙标志的净空:圈内不画线(天轴从标志背后穿过)
    const gs = R * 0.46;
    const rc = gs * 0.5 + GAP + 1;
    const br = Math.max(W(1) * 1.25, R * 0.05);
    const pctX = (v) => ((v / S) * 100).toFixed(3);
    const pctY = (v) => ((v / H0) * 100).toFixed(3);
    return `<svg class="lx-arm-svg" viewBox="0 0 ${S} ${H0}" aria-hidden="true" focusable="false">
  <defs><mask id="${uid}-clear" maskUnits="userSpaceOnUse" x="0" y="0" width="${S}" height="${H0}"><rect width="${S}" height="${H0}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${f(rc)}" fill="#000"/></mask></defs>
  <g class="lx-arm-inst"><g mask="url(#${uid}-clear)">${items.map((x) => x.html).join('')}</g></g>
</svg><svg class="lx-arm-over" viewBox="0 0 ${S} ${H0}" aria-hidden="true" focusable="false">
  <g class="lx-arc-g"><circle class="lx-arc" r="${ARC_UNIT_R}" transform="translate(${cx} ${cy}) scale(${(R / ARC_UNIT_R).toFixed(5)}) rotate(-90)" style="stroke-width:${(WM * ARC_UNIT_R / R).toFixed(4)}"/><animateTransform class="lx-orbit" attributeName="transform" type="rotate" values="0 ${cx} ${cy};360 ${cx} ${cy}" dur="2.2s" repeatCount="indefinite" begin="indefinite"/></g>
  <g class="lx-head"><circle class="lx-head-halo" cx="${cx}" cy="${cy - R}" r="${f(br * 1.65)}"/><circle class="lx-head-dot" cx="${cx}" cy="${cy - R}" r="${f(br)}" style="stroke-width:${f(GAP)}"/></g>
  <g class="lx-stop"><circle class="lx-stop-dot" cx="${cx}" cy="${cy - R}" r="${f(Math.max(6, R * 0.05))}" style="stroke-width:${f(Math.max(2.5, R * 0.02))}"/></g>
</svg><span class="lx-glyph" style="left:${pctX(cx - gs / 2)}%;top:${pctY(cy - gs / 2)}%;width:${pctX(gs)}%;height:${pctY(gs)}%"></span>`;
  }

  root.HorosaArmillary = { render, VIEW };
})(typeof window !== 'undefined' ? window : globalThis);
