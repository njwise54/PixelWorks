'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · basics2.js — 第二批补齐的功能
 *  · 调整：可选颜色、通道混合器、替换颜色
 *  · 滤镜：表面模糊、智能锐化、减少杂色（都基于保边平滑「导向滤波」）
 *  · 工具：修复画笔、修补工具、背景橡皮擦、红眼工具
 *  · 历史记录快照
 * 在 effects.js、tools.js 之后、ui.js 之前加载
 * ===================================================================== */

/* ---------------------------------------------------------------- 调整 */
ADJUST.selectiveColor = () => runEffect('可选颜色', [
  S('range', '颜色', 'reds', [['reds', '红色'], ['yellows', '黄色'], ['greens', '绿色'], ['cyans', '青色'], ['blues', '蓝色'], ['magentas', '洋红'], ['whites', '白色'], ['neutrals', '中性色'], ['blacks', '黑色']]),
  R('c', '青色', -100, 100, 0, '%'), R('m', '洋红', -100, 100, 0, '%'), R('y', '黄色', -100, 100, 0, '%'), R('k', '黑色', -100, 100, 0, '%'),
  S('method', '方法', 'relative', [['relative', '相对'], ['absolute', '绝对']])],
  v => pixelEffect(d => {
    const adj = [v.c / 100, v.m / 100, v.y / 100], k = v.k / 100, rel = v.method === 'relative';
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), mid = r + g + b - mx - mn;
      let w = 0;   // 这个像素属于所选颜色范围的程度（0–255）
      switch (v.range) {
        case 'reds': w = r === mx ? mx - mid : 0; break;
        case 'yellows': w = b === mn ? mid - mn : 0; break;
        case 'greens': w = g === mx ? mx - mid : 0; break;
        case 'cyans': w = r === mn ? mid - mn : 0; break;
        case 'blues': w = b === mx ? mx - mid : 0; break;
        case 'magentas': w = g === mn ? mid - mn : 0; break;
        case 'whites': w = mn > 128 ? (mn - 128) * 2 : 0; break;
        case 'blacks': w = mx < 128 ? (128 - mx) * 2 : 0; break;
        default: w = clamp(255 - (Math.abs(mx - 128) + Math.abs(mn - 128)), 0, 255);
      }
      if (!w) continue;
      const f = w / 255;
      for (let c = 0; c < 3; c++) {
        const val = d[i + c] / 255, cmy = 1 - val;
        let delta = rel ? adj[c] * cmy : adj[c];          // 正值 = 加墨 = 通道变暗
        delta += rel ? k * (1 - cmy * 0.5) * (1 - val * 0.5) : k;
        d[i + c] = clamp((val - delta * f) * 255, 0, 255);
      }
    }
  }));
ADJUST.channelMixer = () => runEffect('通道混合器', [
  { type: 'header', label: '输出：红' }, R('rr', '红色', -200, 200, 100, '%'), R('rg', '绿色', -200, 200, 0, '%'), R('rb', '蓝色', -200, 200, 0, '%'), R('rc', '常数', -200, 200, 0, '%'),
  { type: 'header', label: '输出：绿' }, R('gr', '红色', -200, 200, 0, '%'), R('gg', '绿色', -200, 200, 100, '%'), R('gb', '蓝色', -200, 200, 0, '%'), R('gc', '常数', -200, 200, 0, '%'),
  { type: 'header', label: '输出：蓝' }, R('br', '红色', -200, 200, 0, '%'), R('bg', '绿色', -200, 200, 0, '%'), R('bb', '蓝色', -200, 200, 100, '%'), R('bc', '常数', -200, 200, 0, '%'),
  K('mono', '单色（使用「输出：红」的设置）', false)],
  v => pixelEffect(d => {
    const M = v.mono ? [[v.rr, v.rg, v.rb, v.rc], [v.rr, v.rg, v.rb, v.rc], [v.rr, v.rg, v.rb, v.rc]]
      : [[v.rr, v.rg, v.rb, v.rc], [v.gr, v.gg, v.gb, v.gc], [v.br, v.bg, v.bb, v.bc]];
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      for (let c = 0; c < 3; c++) { const m = M[c]; d[i + c] = (r * m[0] + g * m[1] + b * m[2]) / 100 + m[3] * 2.55; }
    }
  }), { wide: true });
ADJUST.replaceColor = () => runEffect('替换颜色', [
  C('color', '要替换的颜色', state.fg), R('fuzz', '颜色容差', 0, 200, 40),
  R('h', '色相', -180, 180, 0, '°'), R('s', '饱和度', -100, 100, 0), R('l', '明度', -100, 100, 0)],
  v => pixelEffect(d => {
    const [R0, G0, B0] = hexToRgb(v.color), fz = Math.max(1, v.fuzz) * 1.6;
    for (let i = 0; i < d.length; i += 4) {
      const dist = Math.hypot(d[i] - R0, d[i + 1] - G0, d[i + 2] - B0), wgt = clamp(1 - dist / fz, 0, 1);
      if (!wgt) continue;
      let [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      h += v.h; s = clamp(s * (1 + v.s / 100), 0, 1); l = clamp(v.l >= 0 ? l + (1 - l) * v.l / 100 : l * (1 + v.l / 100), 0, 1);
      const [nr, ng, nb] = hslToRgb(h, s, l);
      d[i] += (nr - d[i]) * wgt; d[i + 1] += (ng - d[i + 1]) * wgt; d[i + 2] += (nb - d[i + 2]) * wgt;
    }
  }));

/* ---------------------------------------------------------------- 保边平滑：导向滤波（He et al.），每个通道各自以自身为导向
 * 平坦区域被抹平，强边缘基本不动；比逐像素的双边滤波快得多（和半径无关）。 */
function boxMean(src, w, h, r, out) {
  const W1 = w + 1, I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += src[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      out[y * w + x] = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}
function guidedSmooth(d, w, h, r, eps) {
  const N = w * h, p = new Float32Array(N), m = new Float32Array(N), m2 = new Float32Array(N), a = new Float32Array(N), b = new Float32Array(N), out = [];
  for (let c = 0; c < 3; c++) {
    for (let k = 0; k < N; k++) { p[k] = d[k * 4 + c]; }
    boxMean(p, w, h, r, m);
    for (let k = 0; k < N; k++) a[k] = p[k] * p[k];
    boxMean(a, w, h, r, m2);
    for (let k = 0; k < N; k++) { const varp = m2[k] - m[k] * m[k], ak = varp / (varp + eps); a[k] = ak; b[k] = m[k] - ak * m[k]; }
    const ma = boxMean(a, w, h, r, new Float32Array(N)), mb = boxMean(b, w, h, r, new Float32Array(N)), q = new Float32Array(N);
    for (let k = 0; k < N; k++) q[k] = ma[k] * p[k] + mb[k];
    out.push(q);
  }
  return out;
}
FILTERS.surfaceBlur = () => runFilter('表面模糊', [R('r', '半径', 1, 50, 5, 'px'), R('t', '阈值', 2, 255, 15, '色阶')],
  v => pixelEffect((d, w, h) => {
    const q = guidedSmooth(d, w, h, Math.round(v.r), (v.t * v.t) * 0.6);
    for (let k = 0, i = 0; k < w * h; k++, i += 4) { d[i] = q[0][k]; d[i + 1] = q[1][k]; d[i + 2] = q[2][k]; }
  }));
FILTERS.reduceNoise = () => runFilter('减少杂色', [R('s', '强度', 0, 10, 6), R('p', '保留细节', 0, 100, 40, '%')],
  v => pixelEffect((d, w, h) => {
    if (!v.s) return;
    const q = guidedSmooth(d, w, h, 1 + Math.round(v.s / 3), (v.s * 7) ** 2), keep = v.p / 100;
    for (let k = 0, i = 0; k < w * h; k++, i += 4) for (let c = 0; c < 3; c++) d[i + c] = q[c][k] + (d[i + c] - q[c][k]) * keep;
  }));
FILTERS.smartSharpen = () => runFilter('智能锐化', [R('a', '数量', 1, 500, 150, '%'), R('r', '半径', 1, 30, 2, 'px'), R('n', '减少杂色', 0, 100, 10, '%')],
  v => pixelEffect((d, w, h) => {
    // 用保边平滑作底，细节 = 原图 − 底：边缘两侧不会出现普通 USM 那样的白边；「减少杂色」把很小的细节（噪点）当作 0
    const q = guidedSmooth(d, w, h, Math.round(v.r), 900), amt = v.a / 100, nt = v.n * 0.25;
    for (let k = 0, i = 0; k < w * h; k++, i += 4) for (let c = 0; c < 3; c++) {
      let det = d[i + c] - q[c][k];
      det = Math.sign(det) * Math.max(0, Math.abs(det) - nt);
      d[i + c] = d[i + c] + det * amt;
    }
  }));

/* ---------------------------------------------------------------- 修复融合：源的纹理 + 目标周围的颜色和明暗
 * 结果 = 源 − 模糊(源) + 模糊(目标在遮罩外的部分)。目标只用遮罩外的像素求平均（归一化卷积），
 * 所以要修掉的瑕疵本身的颜色不会混进来。遮罩按其不透明度过渡。 */
function healBlend(tctx, S, maskCanvas, x, y, w, h, rad) {
  if (w <= 0 || h <= 0) return;
  const D = tctx.getImageData(x, y, w, h), d = D.data;
  const s = S.getContext('2d').getImageData(x, y, w, h).data, md = maskCanvas.getContext('2d').getImageData(x, y, w, h).data;
  const blurOf = (pixels, useMask) => {
    const img = new ImageData(new Uint8ClampedArray(pixels), w, h);
    if (useMask) for (let i = 3; i < img.data.length; i += 4) img.data[i] = Math.round(img.data[i] * (1 - md[i] / 255));
    const c = makeCanvas(w, h); c.getContext('2d').putImageData(img, 0, 0);
    const b = makeCanvas(w, h), bx = b.getContext('2d'); bx.filter = `blur(${rad}px)`; bx.drawImage(c, 0, 0);
    return bx.getImageData(0, 0, w, h).data;
  };
  const bS = blurOf(s, false), bD = blurOf(d, true);
  for (let i = 0; i < d.length; i += 4) {
    const m = md[i + 3] / 255; if (!m) continue;
    const okD = bD[i + 3] > 4;                 // 远离遮罩外像素的地方没有可参考的颜色，就直接用源
    for (let c = 0; c < 3; c++) {
      const v = okD ? s[i + c] - bS[i + c] + bD[i + c] : s[i + c];
      d[i + c] += (v - d[i + c]) * m;
    }
    if (s[i + 3] > d[i + 3]) d[i + 3] += (s[i + 3] - d[i + 3]) * m;
  }
  tctx.putImageData(D, x, y);
}
/* 修复画笔：像仿制图章一样取样和涂抹，松开鼠标时做颜色融合（由 painter.up 调用） */
function finishHealBrush() {
  const t = editTarget(), mask = stroke.canvas, off = drag.off, b = drag.bb;
  stroke.active = false;
  const rad = Math.max(6, state.brushSize * 0.6), pad = Math.ceil(rad * 2) + 4;
  const x = clamp(Math.floor(b.x1) - pad, 0, doc.w), y = clamp(Math.floor(b.y1) - pad, 0, doc.h);
  const w = clamp(Math.ceil(b.x2) + pad, 0, doc.w) - x, h = clamp(Math.ceil(b.y2) + pad, 0, doc.h) - y;
  const S = makeCanvas(doc.w, doc.h); S.getContext('2d').drawImage(drag.source, -off.x, -off.y);
  healBlend(t.ctx, S, mask, x, y, w, h, rad);
  touchTarget(t); render(); pushHistory('修复画笔');
}
/* 修补工具：先圈出要修的区域（没有选区时就是套索），再把选区拖到干净的地方，松开后用那里的纹理修补 */
const patchTool = {
  down(p, e) {
    if (!doc.sel || selAlphaAt(p) < 128) { drag.lasso = true; return lassoTool.down(p, e); }
    const t = prepareEdit(); if (!t) return false;
    if (t.kind !== 'layer') { toast('该工具只能用于图层像素'); return false; }
    drag.patch = { t, start: p, outline: doc.sel.outline, dx: 0, dy: 0 };
  },
  move(p, e) {
    if (drag.lasso) return lassoTool.move(p, e);
    const P = drag.patch; P.dx = Math.round(p.x - P.start.x); P.dy = Math.round(p.y - P.start.y);
    const path = new Path2D(); path.addPath(P.outline, new DOMMatrix().translate(P.dx, P.dy));
    tempSelPath = path; drawOverlay();
  },
  up(p, e) {
    if (drag.lasso) return lassoTool.up(p, e);
    tempSelPath = null;
    const P = drag.patch;
    if (!P.dx && !P.dy) { drawOverlay(); return; }
    const t = P.t, S = makeCanvas(doc.w, doc.h); S.getContext('2d').drawImage(t.canvas, -P.dx, -P.dy);
    const b = selBounds(), rad = Math.max(6, Math.max(b.w, b.h) / 3), pad = Math.ceil(rad * 2) + 4;
    const x = clamp(b.x - pad, 0, doc.w), y = clamp(b.y - pad, 0, doc.h), w = clamp(b.x + b.w + pad, 0, doc.w) - x, h = clamp(b.y + b.h + pad, 0, doc.h) - y;
    healBlend(t.ctx, S, doc.sel.mask, x, y, w, h, rad);
    touchTarget(t); render(); pushHistory('修补'); drawOverlay();
  },
};
/* 背景橡皮擦：每一下取笔刷中心的颜色，只擦掉笔刷范围内和它相近（容差内）的颜色，适合沿着物体边缘擦背景 */
const bgEraserTool = {
  down(p) {
    const t = prepareEdit(); if (!t) return false;
    if (t.kind !== 'layer') { toast('该工具只能用于图层像素'); return false; }
    if (t.L.lockAlpha) { toast('透明像素已锁定'); return false; }
    drag.bge = { t, img: t.ctx.getImageData(0, 0, doc.w, doc.h) }; drag.last = { ...p };
    this.dab(p);
  },
  move(p) {
    const sp = Math.max(1, state.brushSize / 4), L = Math.hypot(p.x - drag.last.x, p.y - drag.last.y), n = Math.floor(L / sp);
    for (let i = 1; i <= n; i++) this.dab({ x: drag.last.x + (p.x - drag.last.x) * i * sp / L, y: drag.last.y + (p.y - drag.last.y) * i * sp / L });
    if (n) drag.last = { x: drag.last.x + (p.x - drag.last.x) * n * sp / L, y: drag.last.y + (p.y - drag.last.y) * n * sp / L };
  },
  dab(p) {
    const { t, img } = drag.bge, d = img.data, w = doc.w, h = doc.h, r = Math.max(1, state.brushSize / 2);
    const cx = clamp(Math.round(p.x), 0, w - 1), cy = clamp(Math.round(p.y), 0, h - 1), ci = (cy * w + cx) * 4;
    if (!d[ci + 3]) return;
    const c0 = [d[ci], d[ci + 1], d[ci + 2]], tol = Math.max(1, state.tolerance), soft = tol * 0.3;
    const x0 = Math.max(0, Math.floor(p.x - r)), x1 = Math.min(w - 1, Math.ceil(p.x + r)), y0 = Math.max(0, Math.floor(p.y - r)), y1 = Math.min(h - 1, Math.ceil(p.y + r));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if ((x - p.x) ** 2 + (y - p.y) ** 2 > r * r) continue;
      const k = y * w + x, i = k * 4;
      if (doc.sel && doc.sel.data[k] < 128) continue;
      const dist = Math.max(Math.abs(d[i] - c0[0]), Math.abs(d[i + 1] - c0[1]), Math.abs(d[i + 2] - c0[2]));
      if (dist > tol) continue;
      const f = dist < tol - soft ? 0 : (dist - (tol - soft)) / soft;
      d[i + 3] = Math.round(d[i + 3] * f);
    }
    t.ctx.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    touchTarget(t); requestRender();
  },
  up() { render(); pushHistory('背景橡皮擦'); },
};
/* 红眼工具：单击眼睛，把附近偏红的像素去红并压暗 */
const redEyeTool = {
  down(p) {
    const t = prepareEdit(); if (!t) return false;
    if (t.kind !== 'layer') { toast('该工具只能用于图层像素'); return false; }
    const r = Math.max(4, state.brushSize / 2), x0 = clamp(Math.floor(p.x - r), 0, doc.w), y0 = clamp(Math.floor(p.y - r), 0, doc.h);
    const w = clamp(Math.ceil(p.x + r), 0, doc.w) - x0, h = clamp(Math.ceil(p.y + r), 0, doc.h) - y0;
    if (w <= 0 || h <= 0) return false;
    const img = t.ctx.getImageData(x0, y0, w, h), d = img.data, dark = 1 - state.redEyeDarken / 100;
    let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if ((x0 + x - p.x) ** 2 + (y0 + y - p.y) ** 2 > r * r) continue;
      const i = (y * w + x) * 4, R0 = d[i], G0 = d[i + 1], B0 = d[i + 2];
      if (R0 > 70 && R0 > (G0 + B0) * 0.75 && R0 - Math.max(G0, B0) > 30) { d[i] = (G0 + B0) / 2 * dark; d[i + 1] = G0 * dark; d[i + 2] = B0 * dark; n++; }
    }
    if (!n) { toast('这里没有找到红眼'); return false; }
    t.ctx.putImageData(img, x0, y0); touchTarget(t); render(); pushHistory('红眼');
    return false;
  },
};

/* ---------------------------------------------------------------- 历史记录快照 */
function takeSnapshot() {
  doc.snapshots = doc.snapshots || [];
  const n = (doc.snapCounter = (doc.snapCounter || 0) + 1);
  doc.snapshots.push({ name: `快照 ${n}`, entry: doc.hist.list[doc.hist.index] });
  refreshHistory(); toast(`已创建快照 ${n}`);
}
function restoreSnapshot(i) {
  const sn = (doc.snapshots || [])[i]; if (!sn) return;
  applyHistoryEntry(sn.entry); pushHistory(`快照：${sn.name}`);
}
function deleteSnapshot(i) { if (doc.snapshots) { doc.snapshots.splice(i, 1); refreshHistory(); } }

/* ---------------------------------------------------------------- 注册新工具 */
Object.assign(TOOLS, {
  healBrush: { name: '修复画笔工具', key: 'j', cursor: 'crosshair', paint: true },
  patch: { name: '修补工具', key: 'j', cursor: 'crosshair' },
  redEye: { name: '红眼工具', key: 'j', cursor: 'crosshair', paint: true },
  bgEraser: { name: '背景橡皮擦工具', key: 'e', cursor: 'crosshair', paint: true },
});
Object.assign(ICONS, {
  healBrush: '<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M10 10l4 4"/>',
  patch: '<path d="M4 7c3-3 7 0 9-2s5 1 5 4-2 5 0 7-2 5-5 4-6 1-8-1-4-9-1-12Z"/><path d="M9 11h6M12 8v6"/>',
  redEye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path d="M12 12h.01"/>',
  bgEraser: '<path d="m15 3 6 6-10 10H6l-3-3 12-13Z"/><path d="M3 21h4M17 17l4 4M21 17l-4 4"/>',
});
Object.assign(toolHandlers, { healBrush: painter, patch: patchTool, redEye: redEyeTool, bgEraser: bgEraserTool });
{
  const gHeal = TOOL_GROUPS.find(g => g.includes('spotHeal'));
  gHeal.splice(gHeal.indexOf('spotHeal') + 1, 0, 'healBrush', 'patch', 'redEye');
  const gErase = TOOL_GROUPS.find(g => g.includes('eraser'));
  gErase.splice(gErase.indexOf('eraser') + 1, 0, 'bgEraser');
}
if (state.redEyeDarken === undefined) state.redEyeDarken = 50;
