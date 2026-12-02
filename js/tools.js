'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · tools.js — 全部工具的行为
 * ===================================================================== */

const ICONS = {
  move: '<path d="M12 2v20M2 12h20M12 2 9 5M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3"/>',
  marquee: '<rect x="4" y="5" width="16" height="14" stroke-dasharray="3 2.4"/>',
  lasso: '<path d="M6 16C2 13 3 6 11 5s11 3 9 8-9 5-12 4"/><path d="M8 17c-1 2 0 4 2 4"/>',
  polyLasso: '<path d="M4 18 7 5l10 3 3 9-11 2Z"/>',
  wand: '<path d="m4 20 11-11"/><path d="m14 10 2 2"/><path d="M17 3v3M15.5 4.5h3M20 8v2M19 9h2M12 4v1.5"/>',
  crop: '<path d="M6 2v16h16M2 6h16v16"/>',
  eyedropper: '<path d="m14 7 3 3M5 19l1-4 9-9 3 3-9 9-4 1Z"/><path d="m15 5 2-2a2 2 0 0 1 3 3l-2 2"/>',
  ruler: '<path d="m3 17 14-14 4 4L7 21Z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>',
  spotHeal: '<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M11 11h.01M13 13h.01M11 13h.01M13 11h.01"/>',
  clone: '<path d="M9 3h6v4l-1 5h-4L9 7Z"/><path d="M4 15h16v3H4zM6 21h12"/>',
  historyBrush: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/>',
  brush: '<path d="m19 3 2 2-9 10-2-2 9-10Z"/><path d="M9 14c-3 0-4 2-4 4 0 1-1 2-3 3 4 1 9 0 9-4"/>',
  pencil: '<path d="m15 4 5 5L9 20H4v-5Z"/><path d="m13 6 5 5"/>',
  eraser: '<path d="m15 3 6 6-10 10H6l-3-3 12-13ZM8 10l6 6M11 19h10"/>',
  magicEraser: '<path d="m13 7 6 6-8 8H7l-3-3 9-11Z"/><path d="M18 2v3M16.5 3.5h3M21 6v2"/>',
  gradient: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M7 4v16M10.5 4v16" opacity=".8"/><path d="M14 4v16" opacity=".5"/><path d="M17.5 4v16" opacity=".25"/>',
  bucket: '<path d="m5 11 7-7 8 8-7 7-8-8ZM5 11h15"/><path d="M20 16s2 2 2 3.5a2 2 0 0 1-4 0c0-1.5 2-3.5 2-3.5Z"/>',
  blurTool: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z"/>',
  sharpenTool: '<path d="M12 3 7 21h10Z"/>',
  smudge: '<path d="M9 13V5a2 2 0 0 1 4 0v6M13 11V9a2 2 0 0 1 4 0v6c0 4-2 7-6 7-3 0-5-2-6-5l-1-3a1.6 1.6 0 0 1 3-1l1 2"/>',
  dodge: '<circle cx="9" cy="9" r="5"/><path d="m13 13 8 8"/>',
  burn: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v5M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12c0 5-3 9-7 9-3 0-5-3-6-6l-1-3a1.5 1.5 0 0 1 3-1l1 2"/>',
  sponge: '<rect x="4" y="7" width="16" height="11" rx="3"/><circle cx="9" cy="11" r="1"/><circle cx="14" cy="13" r="1"/><circle cx="11" cy="15" r=".8"/>',
  text: '<path d="M5 5h14M12 5v15M9 20h6"/>',
  pen: '<path d="M12 3 6 13l3 6h6l3-6-6-10Z"/><path d="M12 3v8"/><circle cx="12" cy="12.5" r="1.5"/><path d="M8 21h8"/>',
  shape: '<rect x="3" y="3" width="11" height="11"/><circle cx="16" cy="16" r="5"/>',
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V12M17 12V9.5a1.5 1.5 0 0 1 3 0V15c0 4-3 7-7 7h-1c-3 0-4.5-1.5-6-4l-2.5-4.5a1.5 1.5 0 0 1 2.6-1.5L8 14"/>',
  zoom: '<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6M7 10h6M10 7v6"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  quickMask: '<rect x="3" y="5" width="18" height="14" rx="1"/><circle cx="12" cy="12" r="4" stroke-dasharray="2 2"/>',
};

const TOOLS = {
  move: { name: '移动工具', key: 'v', cursor: 'move' },
  marquee: { name: '选框工具', key: 'm', cursor: 'crosshair' },
  lasso: { name: '套索工具', key: 'l', cursor: 'crosshair' },
  polyLasso: { name: '多边形套索工具', key: 'l', cursor: 'crosshair' },
  wand: { name: '魔棒工具', key: 'w', cursor: 'crosshair' },
  crop: { name: '裁剪工具', key: 'c', cursor: 'crosshair' },
  eyedropper: { name: '吸管工具', key: 'i', cursor: 'crosshair' },
  ruler: { name: '标尺工具', key: 'i', cursor: 'crosshair' },
  spotHeal: { name: '污点修复画笔工具', key: 'j', cursor: 'crosshair', paint: true },
  clone: { name: '仿制图章工具', key: 's', cursor: 'crosshair', paint: true },
  historyBrush: { name: '历史记录画笔工具', key: 'y', cursor: 'crosshair', paint: true },
  brush: { name: '画笔工具', key: 'b', cursor: 'crosshair', paint: true },
  pencil: { name: '铅笔工具', key: 'b', cursor: 'crosshair', paint: true },
  eraser: { name: '橡皮擦工具', key: 'e', cursor: 'crosshair', paint: true },
  magicEraser: { name: '魔术橡皮擦工具', key: 'e', cursor: 'crosshair' },
  gradient: { name: '渐变工具', key: 'g', cursor: 'crosshair' },
  bucket: { name: '油漆桶工具', key: 'g', cursor: 'crosshair' },
  blurTool: { name: '模糊工具', key: 'r', cursor: 'crosshair', paint: true },
  sharpenTool: { name: '锐化工具', key: 'r', cursor: 'crosshair', paint: true },
  smudge: { name: '涂抹工具', key: 'r', cursor: 'crosshair', paint: true },
  dodge: { name: '减淡工具', key: 'o', cursor: 'crosshair', paint: true },
  burn: { name: '加深工具', key: 'o', cursor: 'crosshair', paint: true },
  sponge: { name: '海绵工具', key: 'o', cursor: 'crosshair', paint: true },
  text: { name: '文字工具', key: 't', cursor: 'text' },
  pen: { name: '钢笔工具', key: 'p', cursor: 'crosshair' },
  shape: { name: '形状工具', key: 'u', cursor: 'crosshair' },
  hand: { name: '抓手工具', key: 'h', cursor: 'grab' },
  zoom: { name: '缩放工具', key: 'z', cursor: 'zoom-in' },
};
const TOOL_GROUPS = [['move'], ['marquee'], ['lasso', 'polyLasso'], ['wand'], ['crop'], ['eyedropper', 'ruler'],
  ['spotHeal', 'clone', 'historyBrush'], ['brush', 'pencil'], ['eraser', 'magicEraser'], ['gradient', 'bucket'],
  ['blurTool', 'sharpenTool', 'smudge'], ['dodge', 'burn', 'sponge'], ['pen'], ['text'], ['shape'], ['hand'], ['zoom']];

let drag = null;            // 当前指针拖拽状态
let tf = null;              // 自由变换
let cropState = null;       // 裁剪框
let polyPts = null;         // 多边形套索
let rulerLine = null;       // 标尺
let tempSelPath = null;     // 拖拽中的选区轮廓
let guideLine = null;       // 渐变方向线
let lastPaintPoint = null;

/* ---------------------------------------------------------------- 通用几何 */
function rectPath(x, y, w, h) { const p = new Path2D(); p.rect(x, y, w, h); return p; }
function ellipsePath(x, y, w, h) { const p = new Path2D(); p.ellipse(x + w / 2, y + h / 2, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2); return p; }
function normRect(a, b, square, centered) {
  let w = b.x - a.x, h = b.y - a.y;
  if (square) { const s = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * s; h = Math.sign(h || 1) * s; }
  let x0 = a.x, y0 = a.y;
  if (centered) { x0 -= w; y0 -= h; w *= 2; h *= 2; }
  const x1 = Math.round(Math.min(x0, x0 + w)), y1 = Math.round(Math.min(y0, y0 + h));
  const x2 = Math.round(Math.max(x0, x0 + w)), y2 = Math.round(Math.max(y0, y0 + h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
function translatedPath(path, dx, dy) { const p = new Path2D(); p.addPath(path, new DOMMatrix([1, 0, 0, 1, dx, dy])); return p; }
const prOf = e => (e.pointerType === 'pen' ? (e.pressure || 0.5) : 1);
function modeFromEvent(e) { if (e.shiftKey && e.altKey) return 'int'; if (e.shiftKey) return 'add'; if (e.altKey) return 'sub'; return state.selMode; }

/* 对齐：参考线 / 画布边缘与中心 / 网格 */
function snapPt(p) {
  if (!state.snap) return p;
  const tol = 8 / doc.view.zoom, xs = [0, doc.w, doc.w / 2], ys = [0, doc.h, doc.h / 2];
  if (state.showGuides) for (const g of doc.guides) (g.axis === 'v' ? xs : ys).push(g.pos);
  if (state.showGrid) { const s = state.gridSize; xs.push(Math.round(p.x / s) * s); ys.push(Math.round(p.y / s) * s); }
  let { x, y } = p, bx = tol, by = tol;
  for (const v of xs) if (Math.abs(p.x - v) < bx) { bx = Math.abs(p.x - v); x = v; }
  for (const v of ys) if (Math.abs(p.y - v) < by) { by = Math.abs(p.y - v); y = v; }
  return { x, y };
}
function guideAt(p) {
  if (!state.showGuides) return null;
  const tol = 5 / doc.view.zoom;
  return doc.guides.find(g => Math.abs((g.axis === 'v' ? p.x : p.y) - g.pos) < tol) || null;
}

/* ---------------------------------------------------------------- 取色 */
function sampleColor(p, all = state.eyeSampleAll) {
  const n = state.sampleSize, x = Math.floor(p.x) - (n >> 1), y = Math.floor(p.y) - (n >> 1);
  if (p.x < 0 || p.y < 0 || p.x >= doc.w || p.y >= doc.h) return null;
  const src = all ? comp : activeLayer().canvas;
  const d = src.getContext('2d').getImageData(x, y, n, n).data;
  let r = 0, g = 0, b = 0, a = 0;
  for (let i = 0; i < d.length; i += 4) { const w = d[i + 3]; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; a += w; }
  return a ? rgbToHex(r / a, g / a, b / a) : null;
}
function pickColor(p, toBg) { const c = sampleColor(p); if (c) setColor(toBg ? 'bg' : 'fg', c); }

/* ---------------------------------------------------------------- 泛洪 */
function floodMask(img, sx, sy, tol, contiguous) {
  const w = img.width, h = img.height, d = img.data;
  sx = Math.floor(sx); sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
  const i0 = (sy * w + sx) * 4, t0 = d[i0], t1 = d[i0 + 1], t2 = d[i0 + 2], t3 = d[i0 + 3];
  const match = k => { const i = k * 4; return Math.abs(d[i] - t0) <= tol && Math.abs(d[i + 1] - t1) <= tol && Math.abs(d[i + 2] - t2) <= tol && Math.abs(d[i + 3] - t3) <= tol; };
  const mask = new Uint8Array(w * h);
  if (!contiguous) { for (let k = 0; k < w * h; k++) if (match(k)) mask[k] = 1; return mask; }
  const stack = [sx, sy];
  while (stack.length) {
    const y = stack.pop(); let x = stack.pop(), k = y * w + x;
    while (x >= 0 && !mask[k] && match(k)) { x--; k--; }
    x++; k++;
    let up = false, down = false;
    while (x < w && !mask[k] && match(k)) {
      mask[k] = 1;
      if (y > 0) { const ku = k - w; if (!mask[ku] && match(ku)) { if (!up) { stack.push(x, y - 1); up = true; } } else up = false; }
      if (y < h - 1) { const kd = k + w; if (!mask[kd] && match(kd)) { if (!down) { stack.push(x, y + 1); down = true; } } else down = false; }
      x++; k++;
    }
  }
  return mask;
}
function maskArrayToCanvas(mask, w = doc.w, h = doc.h) {
  const img = new ImageData(w, h), d = img.data;
  for (let k = 0; k < mask.length; k++) if (mask[k]) { const o = k * 4; d[o] = d[o + 1] = d[o + 2] = d[o + 3] = 255; }
  const c = makeCanvas(w, h); c.getContext('2d').putImageData(img, 0, 0); return c;
}
function sourceImage(all, t) { return (all ? flattenCanvas() : t.canvas).getContext('2d').getImageData(0, 0, doc.w, doc.h); }

/* ---------------------------------------------------------------- 笔触引擎 */
function beginStroke(t, mode, alpha, { clip = true, lockAlpha = false } = {}) {
  stroke.active = true; stroke.target = t.kind; stroke.mode = mode; stroke.alpha = alpha;
  stroke.clip = clip && !doc.quickMask; stroke.lockAlpha = lockAlpha;
  stroke.canvas = scratch('stroke'); stroke.ctx = stroke.canvas.getContext('2d');
}
function endStroke(label) {
  const t = editTarget();
  t.ctx.save(); t.ctx.globalAlpha = stroke.alpha; t.ctx.globalCompositeOperation = strokeOp();
  t.ctx.drawImage(strokeMasked(), 0, 0); t.ctx.restore();
  touchTarget(t); stroke.active = false;
  render();
  if (t.kind !== 'qm') pushHistory(label);
}
function cancelStroke() { if (stroke.active) { stroke.active = false; render(); } }

const tipCache = new Map();
function makeTip(size, color, aliased) {
  const key = [Math.round(size * 10), state.hardness, state.brushShape, state.brushAngle, state.brushRound, color, aliased].join('|');
  if (tipCache.has(key)) return tipCache.get(key);
  if (tipCache.size > 48) tipCache.clear();
  const s = Math.max(1, size), d = Math.ceil(s) + 2, r = s / 2, c = makeCanvas(d, d), x = c.getContext('2d');
  const hard = aliased ? 1 : state.hardness / 100;
  x.translate(d / 2, d / 2); x.rotate(state.brushAngle * DEG); x.scale(1, Math.max(0.05, state.brushRound / 100));
  if (state.brushShape === 'square') {
    const k = 1 - (1 - hard) * 0.4; x.fillStyle = color;
    if (hard < 0.99) x.filter = `blur(${(1 - hard) * r * 0.35}px)`;
    x.fillRect(-r * k, -r * k, 2 * r * k, 2 * r * k);
  } else {
    if (hard >= 0.99 || s < 3) x.fillStyle = color;
    else {
      const [R0, G0, B0] = hexToRgb(color), g = x.createRadialGradient(0, 0, r * hard, 0, 0, r);
      g.addColorStop(0, `rgba(${R0},${G0},${B0},1)`); g.addColorStop(1, `rgba(${R0},${G0},${B0},0)`); x.fillStyle = g;
    }
    x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();
  }
  if (aliased) {
    const img = x.getImageData(0, 0, d, d);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] >= 128 ? 255 : 0;
    x.putImageData(img, 0, 0);
  }
  tipCache.set(key, c);
  return c;
}
function stampAt(x, y, pr = 1) {
  const D = drag, ctx = stroke.ctx;
  const size = state.brushSize * (D.pen && state.pressure ? clamp(pr, 0.05, 1) : 1);
  if (state.scatter && !D.noScatter) { const j = state.scatter / 100 * state.brushSize; x += (Math.random() - 0.5) * 2 * j; y += (Math.random() - 0.5) * 2 * j; }
  const half = size / 2 + 2;
  D.bb = D.bb ? { x1: Math.min(D.bb.x1, x - half), y1: Math.min(D.bb.y1, y - half), x2: Math.max(D.bb.x2, x + half), y2: Math.max(D.bb.y2, y + half) } : { x1: x - half, y1: y - half, x2: x + half, y2: y + half };
  ctx.globalAlpha = D.flow;
  if (D.kind === 'spray') {
    ctx.fillStyle = D.color; const n = Math.max(4, size / 2) | 0;
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * size / 2; ctx.fillRect(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 1.3, 1.3); }
    return;
  }
  const tip = D.tip;
  if (D.kind === 'source') {
    const dd = Math.max(1, Math.ceil(tip.width * size / Math.max(1, state.brushSize)));
    const t = scratch('clone-tip', dd, dd), tx = t.getContext('2d');
    tx.drawImage(D.source, Math.round(x + D.off.x - dd / 2), Math.round(y + D.off.y - dd / 2), dd, dd, 0, 0, dd, dd);
    tx.globalCompositeOperation = 'destination-in'; tx.drawImage(tip, 0, 0, dd, dd);
    ctx.drawImage(t, Math.round(x - dd / 2), Math.round(y - dd / 2));
    return;
  }
  if (D.aliased) ctx.drawImage(tip, Math.round(x - tip.width / 2), Math.round(y - tip.height / 2));
  else { const dd = tip.width * size / Math.max(1, state.brushSize); ctx.drawImage(tip, x - dd / 2, y - dd / 2, dd, dd); }
}
function strokeTo(p, pr, stampFn = stampAt, spacingPct = state.spacing) {
  const D = drag, sp = Math.max(1, state.brushSize * spacingPct / 100);
  const last = D.last, dx = p.x - last.x, dy = p.y - last.y, dist = Math.hypot(dx, dy);
  if (dist < sp) return false;
  const n = Math.floor(dist / sp);
  for (let i = 1; i <= n; i++) { const t = i * sp / dist; stampFn(last.x + dx * t, last.y + dy * t, D.lastPr + (pr - D.lastPr) * t); }
  D.last = { x: last.x + dx * n * sp / dist, y: last.y + dy * n * sp / dist }; D.lastPr = pr;
  return true;
}

/* ---------------------------------------------------------------- 绘画类工具（画笔/铅笔/橡皮/图章/历史画笔/污点修复） */
const painter = {
  down(p, e) {
    const tool = state.tool;
    if (e.altKey && (tool === 'brush' || tool === 'pencil')) { pickColor(p, false); return false; }
    if ((tool === 'clone' || tool === 'healBrush') && e.altKey) { doc.cloneSrc = { ...p }; doc.cloneOffset = null; toast('已设置仿制源点'); return false; }
    const t = prepareEdit(); if (!t) return false;
    let pp = paintParams(tool === 'eraser');
    if (tool === 'eraser' && t.kind === 'layer' && t.L.lockAlpha) pp = { mode: 'paint', color: state.bg, mul: 1 };
    Object.assign(drag, { pen: e.pointerType === 'pen', flow: state.flow / 100, aliased: tool === 'pencil', color: pp.color, kind: state.brushShape === 'spray' ? 'spray' : 'tip' });
    drag.tip = makeTip(state.brushSize, ['clone', 'historyBrush', 'spotHeal', 'healBrush'].includes(tool) ? '#ffffff' : pp.color, drag.aliased);
    let alpha = state.opacity / 100 * pp.mul, mode = pp.mode;
    if (tool === 'clone' || tool === 'historyBrush' || tool === 'healBrush') {
      if (t.kind !== 'layer') { toast('该工具只能用于图层像素'); return false; }
      drag.kind = 'source'; drag.noScatter = true; mode = 'paint';
      if (tool === 'clone' || tool === 'healBrush') {
        if (!doc.cloneSrc) { toast('请先按住 Alt 键单击图像来设置仿制源点'); return false; }
        drag.source = state.cloneSampleAll ? flattenCanvas() : cloneCanvas(t.canvas);
        if (!(state.cloneAligned && doc.cloneOffset)) doc.cloneOffset = { x: doc.cloneSrc.x - p.x, y: doc.cloneSrc.y - p.y };
        drag.off = doc.cloneOffset;
      } else {
        const s = doc.hist.list[doc.histSource], o = s && s.layers.find(l => l.id === t.L.id);
        if (!o || s.w !== doc.w || s.h !== doc.h) { toast('历史记录源状态中没有当前图层'); return false; }
        const c = makeCanvas(doc.w, doc.h); c.getContext('2d').putImageData(o.data, 0, 0);
        drag.source = c; drag.off = { x: 0, y: 0 };
      }
    }
    if (tool === 'spotHeal') { if (t.kind !== 'layer') { toast('该工具只能用于图层像素'); return false; } drag.tip = makeTip(state.brushSize, '#ff3c3c', false); alpha = 0.45; mode = 'paint'; drag.flow = 1; drag.noScatter = true; drag.kind = 'tip'; }
    beginStroke(t, mode, alpha, { lockAlpha: t.kind === 'layer' && t.L.lockAlpha && mode === 'paint' });
    const pr = prOf(e);
    if (e.shiftKey && lastPaintPoint && tool !== 'spotHeal') { drag.last = { ...lastPaintPoint }; drag.lastPr = pr; stampAt(drag.last.x, drag.last.y, pr); strokeTo(p, pr); }
    else { drag.last = { ...p }; drag.lastPr = pr; stampAt(p.x, p.y, pr); }
    requestRender();
  },
  move(p, e) { if (strokeTo(p, prOf(e))) requestRender(); },
  up(p) {
    lastPaintPoint = { ...p };
    const tool = state.tool;
    if (tool === 'healBrush') { finishHealBrush(); return; }
    if (tool === 'spotHeal') {
      const t = editTarget(), mask = stroke.canvas;
      stroke.active = false;
      const b = drag.bb, x = clamp(Math.floor(b.x1) - 4, 0, doc.w), y = clamp(Math.floor(b.y1) - 4, 0, doc.h);
      const w = clamp(Math.ceil(b.x2) + 4, 0, doc.w) - x, h = clamp(Math.ceil(b.y2) + 4, 0, doc.h) - y;
      if (w > 0 && h > 0) { inpaint(t.ctx, mask, x, y, w, h); touchTarget(t); }
      render(); pushHistory('污点修复画笔');
      return;
    }
    endStroke(TOOLS[tool].name.replace('工具', ''));
  },
};
/* 简易修复：洋葱剥皮填充 + 调和平滑 */
function inpaint(ctx, maskCanvas, x, y, w, h) {
  const img = ctx.getImageData(x, y, w, h), d = img.data, md = maskCanvas.getContext('2d').getImageData(x, y, w, h).data;
  const unk = new Uint8Array(w * h), filled = [];
  let count = 0;
  for (let k = 0; k < w * h; k++) if (md[k * 4 + 3] > 8) { unk[k] = 1; count++; }
  const N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  while (count > 0) {
    const upd = [];
    for (let k = 0; k < w * h; k++) {
      if (!unk[k]) continue;
      const px = k % w, py = (k / w) | 0; let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (const [ox, oy] of N8) {
        const qx = px + ox, qy = py + oy; if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
        const q = qy * w + qx; if (unk[q]) continue;
        r += d[q * 4]; g += d[q * 4 + 1]; b += d[q * 4 + 2]; a += d[q * 4 + 3]; n++;
      }
      if (n) upd.push(k, r / n, g / n, b / n, a / n);
    }
    if (!upd.length) break;
    for (let i = 0; i < upd.length; i += 5) { const k = upd[i], o = k * 4; d[o] = upd[i + 1]; d[o + 1] = upd[i + 2]; d[o + 2] = upd[i + 3]; d[o + 3] = upd[i + 4]; unk[k] = 0; filled.push(k); count--; }
  }
  const iters = clamp(Math.round(Math.sqrt(filled.length)), 10, 80);
  for (let it = 0; it < iters; it++) for (const k of filled) {
    const px = k % w, py = (k / w) | 0, o = k * 4;
    for (let c = 0; c < 4; c++) {
      let s = 0, n = 0;
      if (px > 0) { s += d[o - 4 + c]; n++; } if (px < w - 1) { s += d[o + 4 + c]; n++; }
      if (py > 0) { s += d[o - w * 4 + c]; n++; } if (py < h - 1) { s += d[o + w * 4 + c]; n++; }
      d[o + c] = s / n;
    }
  }
  const rnd = seededRandom(filled.length + 3);
  for (const k of filled) { const n = (rnd() - 0.5) * 6, o = k * 4; d[o] += n; d[o + 1] += n; d[o + 2] += n; }
  ctx.putImageData(img, x, y);
}

/* ---------------------------------------------------------------- 局部修饰工具（模糊/锐化/涂抹/减淡/加深/海绵） */
const localTool = {
  down(p, e) {
    const t = prepareEdit(); if (!t) return false;
    if (t.kind === 'qm') { toast('快速蒙版模式下不可用'); return false; }
    Object.assign(drag, { t, orig: cloneCanvas(t.canvas), tip: makeTip(state.brushSize, '#ffffff', false), last: { ...p }, lastPr: 1 });
    if (state.tool === 'smudge') {
      const d = Math.max(2, Math.round(state.brushSize));
      drag.pickup = makeCanvas(d, d);
      drag.pickup.getContext('2d').drawImage(t.canvas, Math.round(p.x - d / 2), Math.round(p.y - d / 2), d, d, 0, 0, d, d);
    }
    localStamp(p.x, p.y); touchTarget(t); requestRender();
  },
  move(p) { if (strokeTo(p, 1, localStamp, 20)) { touchTarget(drag.t); requestRender(); } },
  up() {
    const t = drag.t;
    if (doc.sel) replaceInSel(t.ctx, drag.orig, cloneCanvas(t.canvas));
    touchTarget(t); render(); pushHistory(TOOLS[state.tool].name.replace('工具', ''));
  },
};
function localStamp(x, y) {
  const D = drag, t = D.t, d = Math.max(2, Math.round(state.brushSize)), sx = Math.round(x - d / 2), sy = Math.round(y - d / 2), k = state.strength / 100, tool = state.tool;
  const tc = scratch('lt', d, d), tx = tc.getContext('2d');
  if (tool === 'smudge') {
    if (D.pickup.width !== d) return;
    tx.drawImage(D.pickup, 0, 0); tx.globalCompositeOperation = 'destination-in'; tx.drawImage(D.tip, 0, 0, d, d);
    t.ctx.save(); t.ctx.globalAlpha = 0.25 + k * 0.75; t.ctx.drawImage(tc, sx, sy); t.ctx.restore();
    const px = D.pickup.getContext('2d'); px.save(); px.globalAlpha = 0.08 + (1 - k) * 0.5; px.drawImage(t.canvas, sx, sy, d, d, 0, 0, d, d); px.restore();
    return;
  }
  if (tool === 'blurTool') {
    const pad = Math.ceil(3 + k * 8), big = scratch('lt-big', d + pad * 2, d + pad * 2), bx = big.getContext('2d');
    bx.filter = `blur(${0.6 + k * 3}px)`; bx.drawImage(t.canvas, sx - pad, sy - pad, d + pad * 2, d + pad * 2, 0, 0, d + pad * 2, d + pad * 2);
    tx.drawImage(big, -pad, -pad);
  } else if (tool === 'sharpenTool') {
    const img = t.ctx.getImageData(sx, sy, d, d), a = k * 0.3;
    convolve(img.data, d, d, [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0]);
    tx.putImageData(img, 0, 0);
  } else {
    tx.filter = tool === 'dodge' ? `brightness(${1 + k * 0.12})` : tool === 'burn' ? `brightness(${1 - k * 0.12})`
      : state.spongeMode === 'desaturate' ? `saturate(${1 - k * 0.15})` : `saturate(${1 + k * 0.15})`;
    tx.drawImage(t.canvas, sx, sy, d, d, 0, 0, d, d); tx.filter = 'none';
  }
  tx.globalCompositeOperation = 'destination-in'; tx.drawImage(D.tip, 0, 0, d, d);
  t.ctx.save(); t.ctx.globalCompositeOperation = 'source-atop'; t.ctx.drawImage(tc, sx, sy); t.ctx.restore();
}

/* ---------------------------------------------------------------- 填充类 */
const bucketTool = {
  down(p) {
    const t = prepareEdit(); if (!t) return false;
    const m = floodMask(sourceImage(state.sampleAll && t.kind === 'layer', t), p.x, p.y, state.tolerance, state.contiguous);
    if (!m) return false;
    const pp = paintParams(false), fill = scratch('fill'), fx = fill.getContext('2d');
    fx.fillStyle = state.fillSource === 'pattern' && patternCanvas && t.kind === 'layer' ? fx.createPattern(patternCanvas, 'repeat') : pp.color;
    fx.fillRect(0, 0, doc.w, doc.h);
    fx.globalCompositeOperation = 'destination-in'; fx.drawImage(maskArrayToCanvas(m), 0, 0);
    maskBySel(fill);
    t.ctx.save(); t.ctx.globalAlpha = state.opacity / 100 * pp.mul;
    t.ctx.globalCompositeOperation = pp.mode === 'erase' ? 'destination-out' : t.kind === 'layer' && t.L.lockAlpha ? 'source-atop' : 'source-over';
    t.ctx.drawImage(fill, 0, 0); t.ctx.restore();
    touchTarget(t); render(); if (t.kind !== 'qm') pushHistory('油漆桶');
    return false;
  },
};
const magicEraserTool = {
  down(p) {
    const t = prepareEdit(); if (!t) return false;
    if (t.kind !== 'layer') { toast('该工具只能用于图层像素'); return false; }
    const m = floodMask(sourceImage(false, t), p.x, p.y, state.tolerance, state.contiguous);
    if (!m) return false;
    const mc = maskBySel(maskArrayToCanvas(m));
    t.ctx.save(); t.ctx.globalAlpha = state.opacity / 100; t.ctx.globalCompositeOperation = 'destination-out'; t.ctx.drawImage(mc, 0, 0); t.ctx.restore();
    touchTarget(t); render(); pushHistory('魔术橡皮擦');
    return false;
  },
};

/* ---------------------------------------------------------------- 选区工具 */
const marqueeTool = {
  down(p, e) {
    const mode = modeFromEvent(e);
    if (mode === 'new' && !e.shiftKey && !e.altKey && doc.sel && selAlphaAt(p) >= 128) {
      drag.moveSel = { start: p, mask: doc.sel.mask, outline: doc.sel.outline }; return;
    }
    p = snapPt(p);
    if (state.marqueeShape === 'row' || state.marqueeShape === 'col') {
      applySelMask(rectMask(state.marqueeShape === 'row' ? { x: 0, y: Math.floor(p.y), w: doc.w, h: 1 } : { x: Math.floor(p.x), y: 0, w: 1, h: doc.h }), mode);
      return false;
    }
    drag.start = p; drag.mode = mode;
  },
  move(p, e) {
    if (drag.moveSel) return moveSelOutline(p);
    p = snapPt(p);
    const r = normRect(drag.start, p, e.shiftKey && drag.mode === 'new', e.altKey && drag.mode === 'new');
    drag.rect = r;
    tempSelPath = state.marqueeShape === 'ellipse' ? ellipsePath(r.x, r.y, r.w, r.h) : rectPath(r.x, r.y, r.w, r.h);
    updateStatus(r); drawOverlay();
  },
  up() {
    if (drag.moveSel) return finishMoveSel();
    tempSelPath = null;
    const r = drag.rect;
    if (!r || r.w < 1 || r.h < 1) { if (drag.mode === 'new') deselect(); drawOverlay(); return; }
    applySelMask(state.marqueeShape === 'ellipse' ? pathMask(ellipsePath(r.x, r.y, r.w, r.h)) : rectMask(r), drag.mode, state.feather);
  },
};
function moveSelOutline(p) {
  const M = drag.moveSel; M.dx = Math.round(p.x - M.start.x); M.dy = Math.round(p.y - M.start.y);
  tempSelPath = translatedPath(M.outline, M.dx, M.dy); drawOverlay();
}
function finishMoveSel() {
  const M = drag.moveSel; tempSelPath = null;
  if (M.dx || M.dy) setSel(newMaskCanvas(x => x.drawImage(M.mask, M.dx, M.dy)), true, '移动选区');
  drawOverlay();
}
function nudgeSelection(dx, dy) { if (!doc.sel) return; const m = doc.sel.mask; setSel(newMaskCanvas(x => x.drawImage(m, dx, dy)), true, '移动选区'); }

const lassoTool = {
  down(p, e) { drag.pts = [p]; drag.mode = modeFromEvent(e); },
  move(p) {
    drag.pts.push(p);
    const path = new Path2D(); path.moveTo(drag.pts[0].x, drag.pts[0].y);
    for (const q of drag.pts) path.lineTo(q.x, q.y);
    tempSelPath = path; drawOverlay();
  },
  up() {
    tempSelPath = null;
    const pts = drag.pts;
    if (pts.length < 3) { if (drag.mode === 'new') deselect(); drawOverlay(); return; }
    const path = new Path2D(); path.moveTo(pts[0].x, pts[0].y);
    for (const q of pts) path.lineTo(q.x, q.y);
    path.closePath();
    applySelMask(pathMask(path), drag.mode, state.feather);
  },
};
const polyLassoTool = {
  down(p, e) {
    if (!polyPts) { polyPts = { pts: [p], mode: modeFromEvent(e) }; drawOverlay(); return false; }
    const f = polyPts.pts[0];
    if (polyPts.pts.length > 2 && Math.hypot(f.x - p.x, f.y - p.y) * doc.view.zoom < 9) { finishPoly(); return false; }
    polyPts.pts.push(p); drawOverlay(); return false;
  },
};
function finishPoly() {
  if (!polyPts) return;
  const pts = polyPts.pts.filter((q, i, a) => i === 0 || Math.hypot(q.x - a[i - 1].x, q.y - a[i - 1].y) > 0.5), mode = polyPts.mode;
  polyPts = null;
  if (pts.length < 3) { drawOverlay(); return; }
  const path = new Path2D(); path.moveTo(pts[0].x, pts[0].y); for (const q of pts) path.lineTo(q.x, q.y); path.closePath();
  applySelMask(pathMask(path), mode, state.feather);
}
const wandTool = {
  down(p, e) {
    const t = editTarget();
    const m = floodMask(sourceImage(state.sampleAll || t.kind === 'qm', t.kind === 'qm' ? { canvas: activeLayer().canvas } : t), p.x, p.y, state.tolerance, state.contiguous);
    if (m) applySelMask(maskArrayToCanvas(m), modeFromEvent(e), state.feather);
    return false;
  },
};

/* ---------------------------------------------------------------- 取色 / 标尺 */
const eyedropperTool = { down(p, e) { pickColor(p, e.altKey); }, move(p, e) { pickColor(p, e.altKey); } };
const rulerTool = {
  down(p) { drag.a = snapPt(p); rulerLine = { a: drag.a, b: drag.a }; },
  move(p, e) {
    let b = snapPt(p);
    if (e.shiftKey) { const a = Math.round(Math.atan2(b.y - drag.a.y, b.x - drag.a.x) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(b.x - drag.a.x, b.y - drag.a.y); b = { x: drag.a.x + Math.cos(a) * L, y: drag.a.y + Math.sin(a) * L }; }
    rulerLine = { a: drag.a, b }; drawOverlay(); renderOptions();
  },
  up() { renderOptions(); },
};
function rulerInfo() {
  if (!rulerLine) return null;
  const { a, b } = rulerLine, dx = b.x - a.x, dy = b.y - a.y;
  return { x: a.x, y: a.y, w: dx, h: dy, len: Math.hypot(dx, dy), angle: -Math.atan2(dy, dx) / DEG };
}
function straightenLayer() {
  const info = rulerInfo(); if (!info || info.len < 2) { toast('请先用标尺工具拉出一条线'); return; }
  let a = -info.angle;
  while (a > 45) a -= 90; while (a < -45) a += 90;
  const t = prepareEdit(); if (!t || t.kind === 'qm') return;
  const src = cloneCanvas(t.canvas), c = t.ctx;
  c.save(); c.clearRect(0, 0, doc.w, doc.h); c.translate(doc.w / 2, doc.h / 2); c.rotate(-a * DEG); c.translate(-doc.w / 2, -doc.h / 2);
  c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, 0); c.restore();
  touchTarget(t); rulerLine = null; render(); pushHistory('拉直图层'); renderOptions();
}

/* ---------------------------------------------------------------- 裁剪 */
function cropRatioNum() {
  const r = state.cropRatio;
  if (r === 'free') return null;
  if (r === 'orig') return doc.w / doc.h;
  const [a, b] = r.split(':').map(Number); return a / b;
}
function cropHit(p) {
  if (!cropState) return null;
  const r = cropState.rect, tol = 8 / doc.view.zoom;
  const nx = Math.abs(p.x - r.x) < tol ? 'w' : Math.abs(p.x - (r.x + r.w)) < tol ? 'e' : '';
  const ny = Math.abs(p.y - r.y) < tol ? 'n' : Math.abs(p.y - (r.y + r.h)) < tol ? 's' : '';
  const inX = p.x > r.x - tol && p.x < r.x + r.w + tol, inY = p.y > r.y - tol && p.y < r.y + r.h + tol;
  if (inX && inY && (nx || ny)) return ny + nx;
  if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) return 'move';
  return null;
}
const cropTool = {
  down(p) {
    p = snapPt(p);
    const h = cropHit(p);
    drag.crop = h ? { h, start: p, r0: { ...cropState.rect } } : { h: 'new', start: p };
  },
  move(p, e) {
    p = snapPt(p);
    const D = drag.crop, ratio = cropRatioNum() || (e.shiftKey ? 1 : null);
    let r;
    if (D.h === 'new') {
      let w = p.x - D.start.x, h = p.y - D.start.y;
      if (ratio) h = Math.sign(h || 1) * Math.abs(w) / ratio;
      r = normRect(D.start, { x: D.start.x + w, y: D.start.y + h });
    } else if (D.h === 'move') r = { ...D.r0, x: Math.round(D.r0.x + p.x - D.start.x), y: Math.round(D.r0.y + p.y - D.start.y) };
    else {
      let x1 = D.r0.x, y1 = D.r0.y, x2 = x1 + D.r0.w, y2 = y1 + D.r0.h;
      if (D.h.includes('w')) x1 = p.x; if (D.h.includes('e')) x2 = p.x;
      if (D.h.includes('n')) y1 = p.y; if (D.h.includes('s')) y2 = p.y;
      r = normRect({ x: x1, y: y1 }, { x: x2, y: y2 });
      if (ratio) { if (D.h === 'n' || D.h === 's') r.w = Math.round(r.h * ratio); else r.h = Math.round(r.w / ratio); }
    }
    cropState = { rect: r }; updateStatus(r); drawOverlay();
  },
  up() {
    if (cropState && (cropState.rect.w < 2 || cropState.rect.h < 2)) cropState = null;
    if (cropState) toast('按 Enter 或双击确认裁剪，Esc 取消');
    renderOptions(); drawOverlay();
  },
};
function applyCrop() {
  if (!cropState) return;
  const r = cropState.rect; cropState = null;
  transformDoc(r.w, r.h, (c, s) => c.drawImage(s, -r.x, -r.y), '裁剪');
  doc.guides = doc.guides.map(g => ({ ...g, pos: g.pos - (g.axis === 'v' ? r.x : r.y) }));
  fitView(1); renderOptions();
}
function cancelCrop() { cropState = null; drawOverlay(); renderOptions(); }

/* ---------------------------------------------------------------- 渐变 */
function gradientStops() {
  const P = {
    'fg-bg': [[0, state.fg], [1, state.bg]], 'fg-tr': [[0, state.fg], [1, rgba(state.fg, 0)]], bw: [[0, '#000000'], [1, '#ffffff']],
    rainbow: [[0, '#ff0000'], [1 / 6, '#ff8000'], [2 / 6, '#ffff00'], [3 / 6, '#00ff00'], [4 / 6, '#00ffff'], [5 / 6, '#0000ff'], [1, '#ff00ff']],
    sunset: [[0, '#2e1760'], [0.5, '#e8505b'], [1, '#f9d56e']], chrome: [[0, '#1e2a38'], [0.48, '#9fb3c8'], [0.5, '#2b1a0e'], [0.75, '#c98d4b'], [1, '#fff6e0']],
    ocean: [[0, '#021b3a'], [0.5, '#0a7bb8'], [1, '#9ff0ff']],
  };
  let s = P[state.gradientPreset] || P['fg-bg'];
  if (state.gradientReverse) s = s.map(([t, c]) => [1 - t, c]).reverse();
  return s;
}
function drawGradient(ctx, a, b) {
  const stops = gradientStops(), len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), type = state.gradientType;
  if (type === 'diamond') {
    const lut = gradientLUT(stops), img = new ImageData(doc.w, doc.h), d = img.data, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) {
      const px = x + 0.5 - a.x, py = y + 0.5 - a.y, t = Math.min(1, (Math.abs(px * ux + py * uy) + Math.abs(-px * uy + py * ux)) / len), k = (t * 255 | 0) * 4, o = (y * doc.w + x) * 4;
      d[o] = lut[k]; d[o + 1] = lut[k + 1]; d[o + 2] = lut[k + 2]; d[o + 3] = lut[k + 3];
    }
    const c = scratch('diamond'); c.getContext('2d').putImageData(img, 0, 0); ctx.drawImage(c, 0, 0); return;
  }
  let g;
  if (type === 'radial') g = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, len);
  else if (type === 'angle') g = ctx.createConicGradient(Math.atan2(b.y - a.y, b.x - a.x), a.x, a.y);
  else if (type === 'reflected') g = ctx.createLinearGradient(2 * a.x - b.x, 2 * a.y - b.y, b.x, b.y);
  else g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  if (type === 'reflected') for (const [t, c] of stops) { g.addColorStop(0.5 - t / 2, c); g.addColorStop(0.5 + t / 2, c); }
  else for (const [t, c] of stops) g.addColorStop(t, c);
  ctx.fillStyle = g; ctx.fillRect(0, 0, doc.w, doc.h);
}
const gradientTool = {
  down(p) {
    const t = prepareEdit(); if (!t) return false;
    drag.t = t; drag.start = snapPt(p);
    if (t.kind === 'layer') beginStroke(t, 'paint', state.opacity / 100, { lockAlpha: t.L.lockAlpha });
    else drag.orig = cloneCanvas(t.canvas);
  },
  move(p, e) {
    let b = snapPt(p); const a = drag.start;
    if (e.shiftKey) { const an = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(b.x - a.x, b.y - a.y); b = { x: a.x + Math.cos(an) * L, y: a.y + Math.sin(an) * L }; }
    drag.end = b; guideLine = { a, b };
    if (drag.t.kind === 'layer') { stroke.ctx.clearRect(0, 0, doc.w, doc.h); drawGradient(stroke.ctx, a, b); }
    else {
      const g = scratch('grad-mask'); drawGradient(g.getContext('2d'), a, b);
      const gx = g.getContext('2d'), img = gx.getImageData(0, 0, doc.w, doc.h), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) * d[i + 3] / 255; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = l; }
      gx.putImageData(img, 0, 0);
      const keep = cloneCanvas(drag.orig); replaceInSel(drag.t.ctx, keep, g); touchTarget(drag.t);
    }
    requestRender();
  },
  up() {
    guideLine = null;
    if (drag.t.kind === 'layer') { if (drag.end) endStroke('渐变'); else cancelStroke(); }
    else { render(); if (drag.t.kind !== 'qm' && drag.end) pushHistory('渐变'); }
  },
};

/* ---------------------------------------------------------------- 形状 */
const SHAPE_NAMES = { rect: '矩形', rounded: '圆角矩形', ellipse: '椭圆', triangle: '三角形', polygon: '多边形', star: '星形', heart: '心形', arrow: '箭头', line: '直线' };
/* o：圆角、边数、内径等参数（形状图层传自己的 L.shape，否则用工具选项） */
function shapePath(type, r, o = state) {
  const { x, y, w, h } = r, p = new Path2D(), cx = x + w / 2, cy = y + h / 2;
  switch (type) {
    case 'rounded': p.roundRect(x, y, w, h, Math.max(0, Math.min(o.cornerRadius, w / 2, h / 2))); break;
    case 'ellipse': return ellipsePath(x, y, w, h);
    case 'triangle': p.moveTo(cx, y); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.closePath(); break;
    case 'polygon': case 'star': {
      const n = o.polySides, pts = type === 'star' ? n * 2 : n;
      for (let i = 0; i < pts; i++) {
        const a = -Math.PI / 2 + i * 2 * Math.PI / pts, k = type === 'star' && i % 2 ? o.starInner / 100 : 1;
        const px = cx + Math.cos(a) * w / 2 * k, py = cy + Math.sin(a) * h / 2 * k;
        i ? p.lineTo(px, py) : p.moveTo(px, py);
      }
      p.closePath(); break;
    }
    case 'heart':
      p.moveTo(cx, y + h * 0.3); p.bezierCurveTo(cx, y, x, y, x, y + h * 0.3); p.bezierCurveTo(x, y + h * 0.6, cx, y + h * 0.8, cx, y + h);
      p.bezierCurveTo(cx, y + h * 0.8, x + w, y + h * 0.6, x + w, y + h * 0.3); p.bezierCurveTo(x + w, y, cx, y, cx, y + h * 0.3); p.closePath(); break;
    case 'arrow': {
      const head = Math.min(w * 0.45, h), sh = h * 0.2;
      p.moveTo(x, cy - sh); p.lineTo(x + w - head, cy - sh); p.lineTo(x + w - head, y); p.lineTo(x + w, cy);
      p.lineTo(x + w - head, y + h); p.lineTo(x + w - head, cy + sh); p.lineTo(x, cy + sh); p.closePath(); break;
    }
    default: p.rect(x, y, w, h);
  }
  return p;
}
/* 勾选「新建图层」时画出可编辑的形状图层（shapes.js）；否则直接画成像素。单击（不拖动）已有的形状图层会打开编辑对话框 */
const shapeTool = {
  down(p) {
    p = snapPt(p);
    if (state.shapeNewLayer && !doc.quickMask && !doc.editMask) {
      const L = createLayer(`${I18N.name(SHAPE_NAMES[state.shapeType])} ${++doc.layerCounter}`);
      L.shape = shapeFromState(state.shapeType); L.opacity = state.opacity / 100;
      insertLayer(L); refreshLayers();
      Object.assign(drag, { live: L, start: p }); return;
    }
    const t = prepareEdit(); if (!t) return false;
    const pp = paintParams(false);
    Object.assign(drag, { t, start: p, pp });
    beginStroke(t, pp.mode, state.opacity / 100 * pp.mul, { lockAlpha: t.kind === 'layer' && t.L.lockAlpha });
  },
  move(p, e) {
    p = snapPt(p);
    if (drag.live) { drag.end = p; setShapeGeom(drag.live.shape, drag.start, p, e); renderShapeLayer(drag.live); requestRender(); return; }
    const c = stroke.ctx, a = drag.start, isLayer = drag.t.kind === 'layer';
    c.clearRect(0, 0, doc.w, doc.h); drag.end = p;
    const fillC = isLayer ? state.fg : drag.pp.color, strokeC = isLayer ? (state.shapeFill ? state.bg : state.fg) : drag.pp.color;
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (state.shapeType === 'line') {
      let b = p;
      if (e.shiftKey) { const an = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(p.x - a.x, p.y - a.y); b = { x: a.x + Math.cos(an) * L, y: a.y + Math.sin(an) * L }; }
      c.strokeStyle = fillC; c.fillStyle = fillC; c.lineWidth = state.strokeWidth;
      const an = Math.atan2(b.y - a.y, b.x - a.x), hl = state.strokeWidth * 4;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(state.arrowHead ? b.x - Math.cos(an) * hl * 0.8 : b.x, state.arrowHead ? b.y - Math.sin(an) * hl * 0.8 : b.y); c.stroke();
      if (state.arrowHead) {
        c.beginPath(); c.moveTo(b.x, b.y);
        c.lineTo(b.x - Math.cos(an - 0.45) * hl, b.y - Math.sin(an - 0.45) * hl); c.lineTo(b.x - Math.cos(an + 0.45) * hl, b.y - Math.sin(an + 0.45) * hl); c.closePath(); c.fill();
      }
    } else {
      const r = normRect(a, p, e.shiftKey, e.altKey), path = shapePath(state.shapeType, r);
      if (state.shapeFill) { c.fillStyle = fillC; c.fill(path); }
      if (state.shapeStroke || !state.shapeFill) { c.strokeStyle = strokeC; c.lineWidth = state.strokeWidth; c.stroke(path); }
    }
    requestRender();
  },
  up() {
    const moved = drag.end && Math.hypot(drag.end.x - drag.start.x, drag.end.y - drag.start.y) > 1;
    if (drag.live) {
      if (moved) { render(); pushHistory(SHAPE_NAMES[state.shapeType]); refreshLayers(); return; }
      doc.layers.splice(doc.layers.indexOf(drag.live), 1); doc.active = clamp(doc.active - 1, 0, doc.layers.length - 1); doc.layerCounter--; refreshLayers(); render();
    } else if (moved) { endStroke(SHAPE_NAMES[state.shapeType]); return; }
    else cancelStroke();
    const hit = shapeLayerAt(drag.start);
    if (hit) { doc.active = doc.layers.indexOf(hit); doc.editMask = false; refreshLayers(); drawOverlay(); setTimeout(() => editShapeLayer(hit), 0); }
  },
};

/* ---------------------------------------------------------------- 文字 */
function textLayerAt(p) {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i], b = L.text && L.text.bbox;
    if (L.visible && b && p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 4 && p.y <= b.y + b.h + 4) return L;
  }
  return null;
}
async function editTextLayer(L, isNew) {
  const before = { ...L.text };
  const FONTS = SystemFonts.options(L.text.font);   // 系统字体（basics.js）
  const t = L.text;
  const v = await showDialog({
    title: isNew ? '添加文字' : '编辑文字', fields: [
      { key: 'text', label: '内容', type: 'textarea', value: t.text },
      S('font', '字体', t.font, FONTS), R('size', '字号', 4, 600, t.size, 'px'), C('color', '颜色', t.color),
      K('bold', '加粗', t.bold), K('italic', '倾斜', t.italic),
      S('align', '对齐', t.align, [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']]),
      R('lineHeight', '行距 (×100)', 60, 300, Math.round(t.lineHeight * 100)), R('letterSpacing', '字距', -20, 100, t.letterSpacing, 'px'),
      K('underline', '下划线', !!t.underline), K('strike', '删除线', !!t.strike), K('vertical', '竖排（对齐的左/右对应顶/底）', !!t.vertical),
      R('boxW', '文本框宽（0 = 不换行）', 0, Math.max(doc.w, doc.h) * 2, Math.round(t.boxW || 0), 'px'),
      R('boxH', '文本框高', 0, Math.max(doc.w, doc.h) * 2, Math.round(t.boxH || 0), 'px'),
      S('warp', '变形', t.warp || 'none', TEXT_WARPS), R('warpBend', '弯曲', -100, 100, t.warpBend ?? 50, '%'),
    ],
    onChange: vv => { Object.assign(L.text, { ...vv, lineHeight: vv.lineHeight / 100 }); renderTextLayer(L); requestRender(); },
  });
  if (v && String(v.text).trim()) {
    Object.assign(L.text, { ...v, lineHeight: v.lineHeight / 100 }); renderTextLayer(L);
    Object.assign(state, { font: v.font, fontSize: v.size, bold: v.bold, italic: v.italic, align: v.align, textVertical: v.vertical });
    L.name = String(v.text).trim().split('\n')[0].slice(0, 24);
    render(); pushHistory(isNew ? '文字' : '编辑文字');
  } else if (isNew) {
    doc.layers.splice(doc.layers.indexOf(L), 1); doc.active = clamp(doc.active - 1, 0, doc.layers.length - 1); render(); refreshLayers();
  } else { L.text = before; renderTextLayer(L); render(); }
}
const textTool = {
  down(p) {
    const hit = textLayerAt(p);
    if (hit) { doc.active = doc.layers.indexOf(hit); doc.editMask = false; refreshLayers(); editTextLayer(hit, false); return false; }
    Object.assign(drag, { textStart: p, end: p });   // 单击 = 点文字；拖出方框 = 段落文本框
  },
  move(p) { drag.end = p; drawOverlay(); },
  up() {
    const a = drag.textStart, e = drag.end, box = Math.abs(e.x - a.x) > 8 && Math.abs(e.y - a.y) > 8;
    const L = createLayer('文字');
    L.text = { text: '', x: Math.round(box ? Math.min(a.x, e.x) : a.x), y: Math.round(box ? Math.min(a.y, e.y) : a.y), size: state.fontSize, font: state.font, color: state.fg,
      bold: state.bold, italic: state.italic, align: state.align, lineHeight: state.lineHeight, letterSpacing: state.letterSpacing, vertical: !!state.textVertical,
      boxW: box ? Math.round(Math.abs(e.x - a.x)) : 0, boxH: box ? Math.round(Math.abs(e.y - a.y)) : 0 };
    insertLayer(L); refreshLayers(); drawOverlay();
    setTimeout(() => editTextLayer(L, true), 0);
  },
};

/* ---------------------------------------------------------------- 移动 */
function layerIndexAt(p) {
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return -1;
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i]; if (!L.visible) continue;
    if (L.ctx.getImageData(x, y, 1, 1).data[3] > 10) return i;
  }
  return -1;
}
const moveTool = {
  down(p, e) {
    const g = guideAt(p);
    if (g) { drag.guide = g; return; }
    if (state.autoSelect || e.ctrlKey) { const i = layerIndexAt(p); if (i >= 0 && i !== doc.active) { doc.active = i; doc.editMask = false; refreshLayers(); } }
    const G = activeLayer(), multi = multiSelected();
    if (G.type === 'group' || multi) {
      const roots = multi ? selectedRoots() : [G], free = roots.filter(r => !r.lockAll && !r.lockPos);
      if (!free.length) { toast('所选图层已锁定'); return false; }
      const items = new Set();
      for (const r of free) { items.add(r); if (r.type === 'group') descendantsOf(r).forEach(d => items.add(d)); }
      drag.groupItems = [...items].filter(l => l.type !== 'group' || l.mask).map(l => ({ L: l, base: l.type === 'layer' ? cloneCanvas(l.canvas) : null, mask: l.mask ? cloneCanvas(l.mask.canvas) : null, text: l.text ? { x: l.text.x, y: l.text.y } : null, shape: l.shape ? { ...l.shape } : null }));
      drag.multi = multi; drag.start = p; drag.moved = false; return;
    }
    const t = prepareEdit({ allowText: true }); if (!t) return false;
    if (t.kind === 'qm') { toast('快速蒙版模式下不可用'); return false; }
    if (t.kind === 'layer' && t.L.lockPos) { toast('图层位置已锁定'); return false; }
    Object.assign(drag, { t, start: p, moved: false });
    if (t.kind === 'layer' && t.L.text && !doc.sel) { drag.text = { x: t.L.text.x, y: t.L.text.y }; return; }
    if (t.kind === 'layer' && t.L.shape && !doc.sel) { drag.shape = { ...t.L.shape }; return; }
    if (t.kind === 'layer') rasterizeText(t.L, true);
    drag.base = cloneCanvas(t.canvas); drag.copy = e.altKey;
    if (doc.sel) {
      drag.float = maskBySel(cloneCanvas(t.canvas));
      if (!drag.copy) subtract(drag.base, doc.sel.mask);
      drag.selMask = doc.sel.mask; drag.selOutline = doc.sel.outline;
    } else if (t.kind === 'layer' && t.L.mask) drag.maskBase = cloneCanvas(t.L.mask.canvas);
  },
  move(p, e) {
    if (drag.guide) { const g = drag.guide; g.pos = Math.round(g.axis === 'v' ? p.x : p.y); drawOverlay(); return; }
    let dx = Math.round(p.x - drag.start.x), dy = Math.round(p.y - drag.start.y);
    if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
    moveContent(dx, dy);
  },
  up(p, e) {
    if (drag.guide) { finishGuideDrag(drag.guide, e); return; }
    if (!drag.moved) return;
    if (drag.groupItems) { render(); pushHistory(drag.multi ? '移动所选图层' : '移动图层组'); return; }
    if (drag.float) setSel(newMaskCanvas(x => x.drawImage(drag.selMask, drag.dx, drag.dy)));
    tempSelPath = null;
    touchTarget(drag.t); render(); pushHistory(drag.copy ? '移动复制' : '移动');
  },
};
function moveContent(dx, dy) {
  const D = drag, t = D.t;
  D.moved = D.moved || dx !== 0 || dy !== 0; D.dx = dx; D.dy = dy;
  if (D.groupItems) {
    for (const it of D.groupItems) {
      if (it.text) { it.L.text.x = it.text.x + dx; it.L.text.y = it.text.y + dy; renderTextLayer(it.L); }
      else if (it.shape) { it.L.shape = shapeShifted(it.shape, dx, dy); renderShapeLayer(it.L); }
      else if (it.base) { it.L.ctx.clearRect(0, 0, doc.w, doc.h); it.L.ctx.drawImage(it.base, dx, dy); }
      if (it.mask) { it.L.mask.ctx.clearRect(0, 0, doc.w, doc.h); it.L.mask.ctx.drawImage(it.mask, dx, dy); }
      touch(it.L);
    }
    requestRender(); return;
  }
  if (D.text) { t.L.text.x = D.text.x + dx; t.L.text.y = D.text.y + dy; renderTextLayer(t.L); requestRender(); return; }
  if (D.shape) { t.L.shape = shapeShifted(D.shape, dx, dy); renderShapeLayer(t.L); requestRender(); return; }
  const c = t.ctx; c.clearRect(0, 0, doc.w, doc.h);
  if (D.float) { c.drawImage(D.base, 0, 0); c.drawImage(D.float, dx, dy); tempSelPath = translatedPath(D.selOutline, dx, dy); }
  else c.drawImage(D.base, dx, dy);
  if (D.maskBase) { const m = t.L.mask.ctx; m.clearRect(0, 0, doc.w, doc.h); m.drawImage(D.maskBase, dx, dy); }
  touchTarget(t); requestRender();
}
function nudge(dx, dy) {
  if (state.tool === 'move') {
    drag = { tool: 'move' };
    if (moveTool.down({ x: 0, y: 0 }, { altKey: false, ctrlKey: false }) === false) { drag = null; return; }
    if (drag.guide) { drag = null; return; }
    moveContent(dx, dy); moveTool.up({ x: dx, y: dy }, {}); drag = null; render();
  } else if (['marquee', 'lasso', 'polyLasso', 'wand'].includes(state.tool)) nudgeSelection(dx, dy);
}

/* ---------------------------------------------------------------- 参考线 */
function finishGuideDrag(g, e) {
  const r = viewport.getBoundingClientRect();
  const sx = e.clientX - r.left, sy = e.clientY - r.top, ruler = state.showRulers ? RULER : 0;
  const outside = g.axis === 'v' ? (sx < ruler || g.pos < 0 || g.pos > doc.w) : (sy < ruler || g.pos < 0 || g.pos > doc.h);
  if (outside) doc.guides.splice(doc.guides.indexOf(g), 1);
  drawOverlay();
}

/* ---------------------------------------------------------------- 自由变换
 * 平时是「位置 + 缩放 + 旋转」（cx, cy, sx, sy, angle）。
 * 斜切 / 扭曲 / 透视时改用四个角点 tf.quad（左上、右上、右下、左下），按透视关系分块贴图。
 * 「变换选区」(tf.selOnly) 用同一套框和手柄，只变换选区，不动像素。 */
function startTransform(opts = {}) {
  if (tf) return;
  if (doc.quickMask) { toast('快速蒙版模式下不可用'); return; }
  if (opts.selOnly) {
    if (!doc.sel) { toast('当前没有选区'); return; }
    const b = selBounds(), src = makeCanvas(b.w, b.h), pv = makeCanvas(doc.w, doc.h);
    src.getContext('2d').drawImage(doc.sel.mask, -b.x, -b.y);
    tf = { selOnly: true, t: { kind: 'selonly', canvas: pv, ctx: pv.getContext('2d') }, src, selCrop: null, w: b.w, h: b.h, cx: b.x + b.w / 2, cy: b.y + b.h / 2, sx: 1, sy: 1, angle: 0, quad: null, mode: null };
    applyTransformPreview(); renderOptions(); return;
  }
  const A = activeLayer(), keepShape = !!(A && A.shape && !doc.sel && !doc.editMask && !doc.quickMask);
  const t = prepareEdit({ allowText: keepShape }); if (!t) return;
  if (t.kind === 'layer' && t.L.lockPos) { toast('图层位置已锁定'); return; }
  let bounds, float, base;
  if (doc.sel) {
    bounds = selBounds();
    float = maskBySel(cloneCanvas(t.canvas)); base = cloneCanvas(t.canvas); subtract(base, doc.sel.mask);
  } else {
    bounds = contentBounds(t.canvas);
    if (!bounds) { toast('图层为空，无法变换'); return; }
    float = t.canvas; base = makeCanvas(doc.w, doc.h);
  }
  const src = makeCanvas(bounds.w, bounds.h); src.getContext('2d').drawImage(float, -bounds.x, -bounds.y);
  let selCrop = null;
  if (doc.sel) { selCrop = makeCanvas(bounds.w, bounds.h); selCrop.getContext('2d').drawImage(doc.sel.mask, -bounds.x, -bounds.y); }
  tf = { t, orig: cloneCanvas(t.canvas), base, src, selCrop, w: bounds.w, h: bounds.h, cx: bounds.x + bounds.w / 2, cy: bounds.y + bounds.h / 2, sx: 1, sy: 1, angle: 0, quad: null, mode: null };
  if (keepShape && t.L.shape) { tf.shape0 = structuredClone(t.L.shape); tf.B0 = { x: tf.cx, y: tf.cy }; }   // 形状图层：提交时改参数（shapes.js）
  applyTransformPreview(); renderOptions();
}
/* 从菜单进入斜切 / 扭曲 / 透视（正在变换时直接切换模式，不提交） */
function transformMode(mode) {
  if (!tf) startTransform();
  if (!tf) return;
  tf.mode = mode; ensureQuad(); applyTransformPreview(); renderOptions();
  toast({ skew: '斜切：拖动边上的手柄平移这条边', distort: '扭曲：随意拖动四个角', perspective: '透视：拖动角点，对边的角会对称移动' }[mode]);
}
transformMode.keepTransform = true;
function selectionTransform() { startTransform({ selOnly: true }); }
function ensureQuad() { if (!tf.quad) tf.quad = [tfPoint(-1, -1), tfPoint(1, -1), tfPoint(1, 1), tfPoint(-1, 1)]; }

/* 单位正方形 → 四边形 的透视映射（Heckbert） */
function squareToQuad(q) {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1 || 1e-9;
    g = (dx3 * dy2 - dx2 * dy3) / den; h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, c = p0.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y, f = p0.y;
  return (u, v) => { const w = g * u + h * v + 1; return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w }; };
}
/* 把图像 img 上的三角形 s 贴到画布上的三角形 d（仿射），三角形向外扩一点点，避免拼缝 */
function drawTriangle(ctx, img, s0, s1, s2, d0, d1, d2) {
  const cx = (d0.x + d1.x + d2.x) / 3, cy = (d0.y + d1.y + d2.y) / 3;
  const grow = p => { const dx = p.x - cx, dy = p.y - cy, L = Math.hypot(dx, dy) || 1; return { x: p.x + dx / L * 0.7, y: p.y + dy / L * 0.7 }; };
  const e0 = grow(d0), e1 = grow(d1), e2 = grow(d2);
  const den = s0.x * (s2.y - s1.y) - s1.x * s2.y + s2.x * s1.y + (s1.x - s2.x) * s0.y;
  if (Math.abs(den) < 1e-9) return;
  const m11 = -(s0.y * (d2.x - d1.x) - s1.y * d2.x + s2.y * d1.x + (s1.y - s2.y) * d0.x) / den;
  const m12 = (s1.y * d2.y + s0.y * (d1.y - d2.y) - s2.y * d1.y + (s2.y - s1.y) * d0.y) / den;
  const m21 = (s0.x * (d2.x - d1.x) - s1.x * d2.x + s2.x * d1.x + (s1.x - s2.x) * d0.x) / den;
  const m22 = -(s1.x * d2.y + s0.x * (d1.y - d2.y) - s2.x * d1.y + (s2.x - s1.x) * d0.y) / den;
  const dx = (s0.x * (s2.y * d1.x - s1.y * d2.x) + s0.y * (s1.x * d2.x - s2.x * d1.x) + (s2.x * s1.y - s1.x * s2.y) * d0.x) / den;
  const dy = (s0.x * (s2.y * d1.y - s1.y * d2.y) + s0.y * (s1.x * d2.y - s2.x * d1.y) + (s2.x * s1.y - s1.x * s2.y) * d0.y) / den;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(e0.x, e0.y); ctx.lineTo(e1.x, e1.y); ctx.lineTo(e2.x, e2.y); ctx.closePath(); ctx.clip();
  ctx.transform(m11, m12, m21, m22, dx, dy);
  const x0 = Math.max(0, Math.floor(Math.min(s0.x, s1.x, s2.x)) - 1), y0 = Math.max(0, Math.floor(Math.min(s0.y, s1.y, s2.y)) - 1);
  const x1 = Math.min(img.width, Math.ceil(Math.max(s0.x, s1.x, s2.x)) + 1), y1 = Math.min(img.height, Math.ceil(Math.max(s0.y, s1.y, s2.y)) + 1);
  if (x1 > x0 && y1 > y0) ctx.drawImage(img, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
}
function drawQuad(ctx, img, quad) {
  const map = squareToQuad(quad), W = img.width, H = img.height;
  const span = Math.max(Math.hypot(quad[0].x - quad[2].x, quad[0].y - quad[2].y), Math.hypot(quad[1].x - quad[3].x, quad[1].y - quad[3].y));
  const N = clamp(Math.round(span / 40), 6, 28);
  const P = [];
  for (let j = 0; j <= N; j++) { P[j] = []; for (let i = 0; i <= N; i++) P[j][i] = map(i / N, j / N); }
  ctx.save(); ctx.imageSmoothingQuality = 'high';
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u0 = i / N * W, u1 = (i + 1) / N * W, v0 = j / N * H, v1 = (j + 1) / N * H;
    drawTriangle(ctx, img, { x: u0, y: v0 }, { x: u1, y: v0 }, { x: u1, y: v1 }, P[j][i], P[j][i + 1], P[j + 1][i + 1]);
    drawTriangle(ctx, img, { x: u0, y: v0 }, { x: u1, y: v1 }, { x: u0, y: v1 }, P[j][i], P[j + 1][i + 1], P[j + 1][i]);
  }
  ctx.restore();
}
function tfDraw(ctx, img) {
  if (tf.quad) { drawQuad(ctx, img, tf.quad); return; }
  ctx.save(); ctx.translate(tf.cx, tf.cy); ctx.rotate(tf.angle); ctx.scale(tf.sx, tf.sy);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, -tf.w / 2, -tf.h / 2); ctx.restore();
}
function applyTransformPreview() {
  if (tf.selOnly) {                    // 选区：在叠加层上显示半透明蓝色预览
    const c = tf.t.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, doc.w, doc.h);
    tfDraw(c, tf.src); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#2d8cf0'; c.fillRect(0, 0, doc.w, doc.h); c.restore();
    drawOverlay(); return;
  }
  const c = tf.t.ctx;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, doc.w, doc.h); c.drawImage(tf.base, 0, 0); c.restore();
  tfDraw(c, tf.src); touchTarget(tf.t); requestRender();
}
function commitTransform() {
  if (!tf) return;
  const T = tf;
  if (T.selOnly) {
    const m = makeCanvas(doc.w, doc.h); tfDraw(m.getContext('2d'), T.src); tf = null;
    setSel(m, true, '变换选区'); drawOverlay(); renderOptions(); return;
  }
  if (T.selCrop) { const m = makeCanvas(doc.w, doc.h); tfDraw(m.getContext('2d'), T.selCrop); tf = null; setSel(m, false); }
  tf = null;
  if (T.shape0 && T.t.L.shape && !shapeAfterTransform(T)) rasterizeText(T.t.L);   // 无法用参数表示的变换（斜切、扭曲等）：栅格化
  render(); pushHistory(T.quad ? { skew: '斜切', distort: '扭曲', perspective: '透视' }[T.mode] || '扭曲' : '自由变换'); renderOptions();
}
function cancelTransform() {
  if (!tf) return;
  if (tf.selOnly) { tf = null; drawOverlay(); renderOptions(); return; }
  const c = tf.t.ctx; c.clearRect(0, 0, doc.w, doc.h); c.drawImage(tf.orig, 0, 0); touchTarget(tf.t);
  tf = null; render(); renderOptions();
}
function tfPoint(hx, hy) {
  const lx = hx * tf.w * tf.sx / 2, ly = hy * tf.h * tf.sy / 2, c = Math.cos(tf.angle), s = Math.sin(tf.angle);
  return { x: tf.cx + lx * c - ly * s, y: tf.cy + lx * s + ly * c };
}
const QUAD_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];           // 角点顺序：左上、右上、右下、左下
const QUAD_SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];              // 边 i 连接角点 i 和 i+1
/* 叠加层画框用：四个角和手柄位置 */
function tfOutline() { return tf.quad || [tfPoint(-1, -1), tfPoint(1, -1), tfPoint(1, 1), tfPoint(-1, 1)]; }
function tfHandlePoints() {
  if (!tf.quad) { const out = []; for (const hx of [-1, 0, 1]) for (const hy of [-1, 0, 1]) if (hx || hy) out.push(tfPoint(hx, hy)); return out; }
  const q = tf.quad; return [...q, ...q.map((p, i) => { const n = q[(i + 1) % 4]; return { x: (p.x + n.x) / 2, y: (p.y + n.y) / 2 }; })];
}
function insidePoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function tfHandleAt(p) {
  const tol = 9 / doc.view.zoom;
  if (tf.quad) {
    const q = tf.quad;
    for (let i = 0; i < 4; i++) if (Math.hypot(q[i].x - p.x, q[i].y - p.y) < tol) return { hx: QUAD_CORNERS[i][0], hy: QUAD_CORNERS[i][1], corner: i };
    for (let i = 0; i < 4; i++) { const n = q[(i + 1) % 4], m = { x: (q[i].x + n.x) / 2, y: (q[i].y + n.y) / 2 }; if (Math.hypot(m.x - p.x, m.y - p.y) < tol) return { hx: QUAD_SIDES[i][0], hy: QUAD_SIDES[i][1], side: i }; }
    return insidePoly(p, q) ? 'inside' : 'rotate';
  }
  for (const hx of [-1, 0, 1]) for (const hy of [-1, 0, 1]) {
    if (!hx && !hy) continue;
    const q = tfPoint(hx, hy); if (Math.hypot(q.x - p.x, q.y - p.y) < tol) return { hx, hy };
  }
  const dx = p.x - tf.cx, dy = p.y - tf.cy, c = Math.cos(-tf.angle), s = Math.sin(-tf.angle);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  if (Math.abs(lx) <= Math.abs(tf.w * tf.sx) / 2 && Math.abs(ly) <= Math.abs(tf.h * tf.sy) / 2) return 'inside';
  return 'rotate';
}
const quadCenter = q => ({ x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 });
const transformHandler = {
  down(p, e) {
    let h = tfHandleAt(p);
    // 和 Photoshop 一样的快捷键：Ctrl 拖角 = 扭曲，Ctrl+Shift 拖边 = 斜切，Ctrl+Alt+Shift 拖角 = 透视
    if (typeof h === 'object' && e.ctrlKey && !tf.quad) {
      tf.mode = e.shiftKey && e.altKey ? 'perspective' : e.shiftKey ? 'skew' : 'distort';
      ensureQuad(); h = tfHandleAt(p);
    }
    if (tf.quad) {
      const mode = e.ctrlKey ? (e.shiftKey && e.altKey ? 'perspective' : e.shiftKey ? 'skew' : 'distort') : tf.mode || 'distort';
      Object.assign(drag, { h, start: p, q0: tf.quad.map(o => ({ ...o })), qmode: mode, c0: quadCenter(tf.quad) });
      return;
    }
    Object.assign(drag, { h, start: p, s0: { cx: tf.cx, cy: tf.cy, sx: tf.sx, sy: tf.sy, angle: tf.angle } });
    if (typeof h === 'object') drag.anchor = e.altKey ? { x: tf.cx, y: tf.cy } : tfPoint(-h.hx, -h.hy);
  },
  move(p, e) {
    const D = drag;
    if (D.q0) {
      const q0 = D.q0, q = q0.map(o => ({ ...o })), dx = p.x - D.start.x, dy = p.y - D.start.y;
      if (D.h === 'inside') q.forEach(o => { o.x += dx; o.y += dy; });
      else if (D.h === 'rotate') {
        const c = D.c0, a = Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(D.start.y - c.y, D.start.x - c.x), cs = Math.cos(a), sn = Math.sin(a);
        q0.forEach((o, i) => { const x = o.x - c.x, y = o.y - c.y; q[i] = { x: c.x + x * cs - y * sn, y: c.y + x * sn + y * cs }; });
      } else if (D.h.corner !== undefined) {
        const i = D.h.corner;
        if (D.qmode === 'perspective') {
          // 横向拖：同一条水平边上的另一个角反向移动；纵向拖：同一条竖边上的另一个角反向移动
          if (Math.abs(dx) >= Math.abs(dy)) { const j = [1, 0, 3, 2][i]; q[i].x = q0[i].x + dx; q[j].x = q0[j].x - dx; }
          else { const j = [3, 2, 1, 0][i]; q[i].y = q0[i].y + dy; q[j].y = q0[j].y - dy; }
        } else { q[i].x = q0[i].x + dx; q[i].y = q0[i].y + dy; }
      } else {
        const i = D.h.side, j = (i + 1) % 4;
        if (D.qmode === 'distort') { for (const k of [i, j]) { q[k].x = q0[k].x + dx; q[k].y = q0[k].y + dy; } }
        else {                                        // 斜切：沿着这条边的方向平移这条边
          const vx = q0[j].x - q0[i].x, vy = q0[j].y - q0[i].y, L = Math.hypot(vx, vy) || 1, t = (dx * vx + dy * vy) / L;
          for (const k of [i, j]) { q[k].x = q0[k].x + vx / L * t; q[k].y = q0[k].y + vy / L * t; }
        }
      }
      tf.quad = q; const c = quadCenter(q); tf.cx = c.x; tf.cy = c.y;
      applyTransformPreview(); syncTransformOptions(); return;
    }
    const s0 = D.s0;
    if (D.h === 'inside') { tf.cx = s0.cx + p.x - D.start.x; tf.cy = s0.cy + p.y - D.start.y; }
    else if (D.h === 'rotate') {
      let a = s0.angle + Math.atan2(p.y - s0.cy, p.x - s0.cx) - Math.atan2(D.start.y - s0.cy, D.start.x - s0.cx);
      if (e.shiftKey) a = Math.round(a / (15 * DEG)) * 15 * DEG;
      tf.angle = a;
    } else {
      const { hx, hy } = D.h, A = D.anchor, c = Math.cos(-tf.angle), s = Math.sin(-tf.angle), k = e.altKey ? 2 : 1;
      const dx = p.x - A.x, dy = p.y - A.y, qx = dx * c - dy * s, qy = dx * s + dy * c;
      let nsx = hx ? qx / hx * k / tf.w : s0.sx, nsy = hy ? qy / hy * k / tf.h : s0.sy;
      if (hx && hy && e.shiftKey) {
        const m = Math.max(Math.abs(nsx / s0.sx), Math.abs(nsy / s0.sy));
        nsx = Math.sign(nsx || 1) * Math.abs(s0.sx) * m; nsy = Math.sign(nsy || 1) * Math.abs(s0.sy) * m;
      }
      if (Math.abs(nsx * tf.w) < 1) nsx = Math.sign(nsx || 1) / tf.w;
      if (Math.abs(nsy * tf.h) < 1) nsy = Math.sign(nsy || 1) / tf.h;
      tf.sx = nsx; tf.sy = nsy;
      if (!e.altKey) {
        const lx = hx * nsx * tf.w / 2, ly = hy * nsy * tf.h / 2, c2 = Math.cos(tf.angle), s2 = Math.sin(tf.angle);
        tf.cx = A.x + lx * c2 - ly * s2; tf.cy = A.y + lx * s2 + ly * c2;
      }
    }
    applyTransformPreview(); syncTransformOptions();
  },
  up() { syncTransformOptions(); },
};
function quickTransform(fn, label) {
  const had = !!tf;
  if (!had) startTransform();
  if (!tf) return;
  if (tf.quad) {                       // 四角点模式下：旋转/翻转直接作用在角点上
    const before = { cx: tf.cx, cy: tf.cy, sx: 1, sy: 1, angle: 0 }, probe = { ...before }; fn(probe);
    const c = quadCenter(tf.quad), cs = Math.cos(probe.angle), sn = Math.sin(probe.angle);
    tf.quad = tf.quad.map(o => { const x = (o.x - c.x) * probe.sx, y = (o.y - c.y) * probe.sy; return { x: c.x + x * cs - y * sn, y: c.y + x * sn + y * cs }; });
  } else fn(tf);
  applyTransformPreview();
  if (!had) { commitTransform(); doc.hist.list[doc.hist.index].label = label; historyChanged(); }
  else syncTransformOptions();
}

/* ---------------------------------------------------------------- 钢笔与路径
 * doc.paths = [{ name, work, subs: [{ pts: [{x,y,i:{x,y},o:{x,y}}], closed, done }] }] */
function activePathObj(create) {
  if (doc.activePath >= 0 && doc.paths[doc.activePath]) return doc.paths[doc.activePath];
  if (!create) return null;
  let i = doc.paths.findIndex(p => p.work);
  if (i < 0) { doc.paths.push({ name: '工作路径', work: true, subs: [] }); i = doc.paths.length - 1; }
  doc.activePath = i;
  return doc.paths[i];
}
function pathToPath2D(P) {
  const pa = new Path2D();
  for (const s of P.subs) {
    if (!s.pts.length) continue;
    pa.moveTo(s.pts[0].x, s.pts[0].y);
    for (let k = 1; k < s.pts.length; k++) { const a = s.pts[k - 1], b = s.pts[k]; pa.bezierCurveTo(a.o.x, a.o.y, b.i.x, b.i.y, b.x, b.y); }
    if (s.closed) { const a = s.pts[s.pts.length - 1], b = s.pts[0]; pa.bezierCurveTo(a.o.x, a.o.y, b.i.x, b.i.y, b.x, b.y); pa.closePath(); }
  }
  return pa;
}
const openSub = P => { const s = P.subs[P.subs.length - 1]; return s && !s.closed && !s.done ? s : null; };
function pathHit(P, p) {
  const tol = 7 / doc.view.zoom;
  for (const s of P.subs) for (const a of s.pts) {
    for (const part of ['i', 'o']) if ((a[part].x !== a.x || a[part].y !== a.y) && Math.hypot(a[part].x - p.x, a[part].y - p.y) < tol) return { a, part, s };
    if (Math.hypot(a.x - p.x, a.y - p.y) < tol) return { a, part: 'a', s };
  }
  return null;
}
function pathsChanged(label) { if (typeof refreshPaths === 'function') refreshPaths(); drawOverlay(); if (label) recordSoon(label); }
const penTool = {
  down(p, e) {
    const P = activePathObj(true);
    if (e.ctrlKey) {
      const h = pathHit(P, p);
      if (h) { drag.pathEdit = h; drag.start = p; drag.orig = structuredClone({ x: h.a.x, y: h.a.y, i: h.a.i, o: h.a.o }); return; }
      return false;
    }
    if (e.altKey) {
      const h = pathHit(P, p);
      if (h && h.part === 'a') { h.a.i = { x: h.a.x, y: h.a.y }; h.a.o = { x: h.a.x, y: h.a.y }; drag.anchor = h.a; drag.breakOnly = true; return; }
    }
    const auto = penAutoAddDelete(P, p, e);   // pathtools.js
    if (auto === 'stop') return false;
    if (auto === 'drag') return;
    let sub = openSub(P);
    const tol = 7 / doc.view.zoom;
    if (sub && sub.pts.length > 1 && Math.hypot(sub.pts[0].x - p.x, sub.pts[0].y - p.y) < tol) { sub.closed = true; drag.anchor = sub.pts[0]; drag.closing = true; pathsChanged(); return; }
    if (!sub) { sub = { pts: [], closed: false }; P.subs.push(sub); }
    const a = { x: p.x, y: p.y, i: { x: p.x, y: p.y }, o: { x: p.x, y: p.y } };
    sub.pts.push(a); drag.anchor = a; pathsChanged();
  },
  move(p, e) {
    if (drag.added) { movePts(p); return; }
    if (drag.pathEdit) {
      const { a, part } = drag.pathEdit, o = drag.orig, dx = p.x - drag.start.x, dy = p.y - drag.start.y;
      if (part === 'a') { a.x = o.x + dx; a.y = o.y + dy; a.i = { x: o.i.x + dx, y: o.i.y + dy }; a.o = { x: o.o.x + dx, y: o.o.y + dy }; }
      else {
        a[part] = { x: p.x, y: p.y };
        if (!e.altKey) {
          const other = part === 'i' ? 'o' : 'i', L = Math.hypot(o[other].x - o.x, o[other].y - o.y), ang = Math.atan2(a.y - p.y, a.x - p.x);
          if (L > 0.01) a[other] = { x: a.x + Math.cos(ang) * L, y: a.y + Math.sin(ang) * L };
        }
      }
      drawOverlay(); return;
    }
    const a = drag.anchor; if (!a) return;
    let q = p;
    if (e.shiftKey) { const an = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(p.x - a.x, p.y - a.y); q = { x: a.x + Math.cos(an) * L, y: a.y + Math.sin(an) * L }; }
    a.o = { x: q.x, y: q.y };
    if (!drag.breakOnly && !e.altKey) a.i = { x: 2 * a.x - q.x, y: 2 * a.y - q.y };
    drawOverlay();
  },
  up() { pathsChanged(drag.added ? '添加锚点' : drag.pathEdit ? '编辑锚点' : drag.closing ? '闭合路径' : '钢笔'); },
};
function finishPathSub() { const P = activePathObj(false); const s = P && openSub(P); if (s) { s.done = true; pathsChanged('完成路径'); return true; } return false; }
function deleteLastAnchor() {
  const P = activePathObj(false), s = P && openSub(P); if (!s) return false;
  s.pts.pop(); if (!s.pts.length) P.subs.pop(); pathsChanged('删除锚点'); return true;
}
function requirePath() { const P = activePathObj(false); if (!P || !P.subs.some(s => s.pts.length > 1)) { toast('没有可用的路径，请先用钢笔工具 (P) 绘制'); return null; } return P; }
function pathToSelection(mode = 'new') { const P = requirePath(); if (P) applySelMask(pathMask(pathToPath2D(P)), mode, state.feather); }
function paintPath(kind, asLayer) {
  const P = requirePath(); if (!P) return;
  let t;
  if (asLayer) { insertLayer(createLayer(`${P.name === '工作路径' ? I18N.name('形状') : P.name} ${++doc.layerCounter}`)); refreshLayers(); t = editTarget(); }
  else { t = prepareEdit(); if (!t) return; }
  const pp = paintParams(false), c = scratch('path-paint'), x = c.getContext('2d'), path = pathToPath2D(P);
  x.fillStyle = x.strokeStyle = pp.color;
  if (kind === 'fill') x.fill(path, 'evenodd');
  else {
    x.lineWidth = state.brushSize; x.lineCap = 'round'; x.lineJoin = 'round';
    if (state.hardness < 95) x.filter = `blur(${(1 - state.hardness / 100) * state.brushSize * 0.2}px)`;
    x.stroke(path);
  }
  t.ctx.save(); t.ctx.globalAlpha = state.opacity / 100 * pp.mul;
  t.ctx.globalCompositeOperation = pp.mode === 'erase' ? 'destination-out' : t.kind === 'layer' && t.L.lockAlpha ? 'source-atop' : 'source-over';
  t.ctx.drawImage(c, 0, 0); t.ctx.restore();
  touchTarget(t); render(); if (t.kind !== 'qm') pushHistory(kind === 'fill' ? '填充路径' : '描边路径');
}
function simplifyLoop(pts, eps) {
  const rdp = (arr) => {
    const keep = new Uint8Array(arr.length); keep[0] = keep[arr.length - 1] = 1;
    const stack = [[0, arr.length - 1]];
    while (stack.length) {
      const [s, e] = stack.pop(); let md = 0, mi = -1;
      const ax = arr[s].x, ay = arr[s].y, bx = arr[e].x, by = arr[e].y, L = Math.hypot(bx - ax, by - ay) || 1;
      for (let i = s + 1; i < e; i++) { const d = Math.abs((bx - ax) * (ay - arr[i].y) - (ax - arr[i].x) * (by - ay)) / L; if (d > md) { md = d; mi = i; } }
      if (md > eps && mi > 0) { keep[mi] = 1; stack.push([s, mi], [mi, e]); }
    }
    return arr.filter((_, i) => keep[i]);
  };
  const half = pts.length >> 1;
  const a = rdp(pts.slice(0, half + 1)), b = rdp(pts.slice(half).concat([pts[0]]));
  return a.slice(0, -1).concat(b.slice(0, -1));
}
function selectionToPath() {
  if (!doc.sel) { toast('当前没有选区'); return; }
  const w = doc.w, h = doc.h, a = doc.sel.data, b = doc.sel.bounds, W1 = w + 1;
  const ins = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[y * w + x] >= 128;
  const next = new Map();
  const add = (x1, y1, x2, y2) => { const k = y1 * W1 + x1, e = y2 * W1 + x2, arr = next.get(k); if (arr) arr.push(e); else next.set(k, [e]); };
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    if (!ins(x, y)) continue;
    if (!ins(x, y - 1)) add(x, y, x + 1, y);
    if (!ins(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!ins(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!ins(x - 1, y)) add(x, y + 1, x, y);
  }
  const subs = [];
  for (const startKey of next.keys()) {
    let arr = next.get(startKey);
    while (arr && arr.length) {
      const loop = [startKey]; let cur = arr.pop(), guard = 0;
      while (cur !== startKey && guard++ < 5e6) { loop.push(cur); const nx = next.get(cur); if (!nx || !nx.length) break; cur = nx.pop(); }
      if (loop.length > 3) {
        const pts = loop.map(k => ({ x: k % W1, y: (k / W1) | 0 }));
        const simp = simplifyLoop(pts, 1.2);
        if (simp.length > 2) subs.push({ closed: true, pts: simp.map(q => ({ x: q.x, y: q.y, i: { x: q.x, y: q.y }, o: { x: q.x, y: q.y } })) });
      }
      arr = next.get(startKey);
    }
  }
  if (!subs.length) { toast('选区太小，无法生成路径'); return; }
  let i = doc.paths.findIndex(p => p.work);
  if (i < 0) { doc.paths.push({ name: '工作路径', work: true, subs }); i = doc.paths.length - 1; } else doc.paths[i].subs = subs;
  doc.activePath = i; pathsChanged('从选区生成路径'); toast(`已从选区生成路径（${subs.length} 个子路径）`);
}

/* ---------------------------------------------------------------- 工具 → 处理器 */
const toolHandlers = {
  move: moveTool, marquee: marqueeTool, lasso: lassoTool, polyLasso: polyLassoTool, wand: wandTool, crop: cropTool,
  eyedropper: eyedropperTool, ruler: rulerTool,
  spotHeal: painter, clone: painter, historyBrush: painter, brush: painter, pencil: painter, eraser: painter,
  magicEraser: magicEraserTool, gradient: gradientTool, bucket: bucketTool,
  blurTool: localTool, sharpenTool: localTool, smudge: localTool, dodge: localTool, burn: localTool, sponge: localTool,
  text: textTool, shape: shapeTool, pen: penTool,
  zoom: { down(p, e) { const s = docToScreen(p); zoomStep(e.altKey ? -1 : 1, s.x, s.y); return false; } },
};
