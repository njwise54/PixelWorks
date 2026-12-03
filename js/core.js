'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · core.js
 * 工具函数 / 多文档 / 图层（蒙版·样式·文字·剪贴蒙版）/ 像素选区 / 历史 / 合成
 * ===================================================================== */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180;

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
function cloneCanvas(src) { const c = makeCanvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; }
function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbToHex(r, g, b) { return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function luminance(hex) { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, mx ? d / mx : 0, mx];
}
function hsvToRgb(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5) * 255, f(3) * 255, f(1) * 255]; }
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0;
  if (d) {
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/* 复用的临时画布（每次取用都会清空） */
const _scratch = new Map();
function scratch(name, w = doc.w, h = doc.h) {
  let c = _scratch.get(name);
  if (!c) { c = makeCanvas(w, h); _scratch.set(name, c); }
  if (c.width !== w || c.height !== h) { c.width = Math.max(1, w); c.height = Math.max(1, h); }
  const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.imageSmoothingEnabled = true;
  x.clearRect(0, 0, c.width, c.height);
  return c;
}

/* ---------------------------------------------------------------- 全局状态 */
const state = {
  tool: 'brush', fg: '#000000', bg: '#ffffff',
  brushSize: 20, hardness: 80, opacity: 100, flow: 100, spacing: 12, brushShape: 'round', brushAngle: 0, brushRound: 100, pressure: true, scatter: 0,
  tolerance: 32, contiguous: true, sampleAll: false, units: 'px', historyMax: 60, uiScale: 100,
  selMode: 'new', feather: 0, marqueeShape: 'rect',
  shapeType: 'rect', shapeFill: true, shapeStroke: false, strokeWidth: 4, polySides: 6, starInner: 50, cornerRadius: 24, arrowHead: true, shapeNewLayer: true,
  gradientType: 'linear', gradientPreset: 'fg-bg', gradientReverse: false,
  font: 'Microsoft YaHei', fontSize: 64, bold: false, italic: false, align: 'left', lineHeight: 1.25, letterSpacing: 0, textVertical: false,
  strength: 50, spongeMode: 'desaturate',
  cloneAligned: true, cloneSampleAll: false,
  sampleSize: 1, eyeSampleAll: true,
  cropRatio: 'free', autoSelect: false, fillSource: 'fg', alignTo: 'layers',
  showRulers: true, showGrid: false, showGuides: true, snap: true, gridSize: 50, showExtras: true, pixelGrid: true, autosaveMin: 2,
  swatches: null,
};
let globalRev = 1, layerIdSeq = 1, docSeq = 0;
let doc = null;
const docs = [];
let patternCanvas = null;
let lastFilter = null;

function createDoc(w, h, name) {
  return {
    id: ++docSeq, w, h, name: name || `${I18N.name('未命名')}-${docSeq}`, layers: [], active: 0, layerCounter: 0, editMask: false,
    sel: null, lastSel: null, savedSels: [], guides: [], quickMask: null, cloneSrc: null, cloneOffset: null,
    paths: [], activePath: -1, filePath: null, dpi: 72, snapshots: [],
    hist: { list: [], index: -1 }, histSource: 0, savedState: null,
    view: { zoom: 1, x: 0, y: 0, needFit: true },
  };
}
/* 只改了选区的历史步骤不算"未存储的修改"：每步记着它之前最近一次内容修改（base） */
const isDirty = d => { const cur = d.hist.list[d.hist.index]; return !cur || !d.savedState || cur.base !== d.savedState.base; };

/* ---------------------------------------------------------------- 图层 */
function createLayer(name, w = doc.w, h = doc.h) {
  const canvas = makeCanvas(w, h);
  return {
    id: layerIdSeq++, name, canvas, ctx: canvas.getContext('2d'), visible: true, opacity: 1, blend: 'source-over',
    clip: false, lockAlpha: false, lockAll: false, mask: null, fx: null, text: null, shape: null,
    type: 'layer', parent: null, collapsed: false, adj: null,
    rev: ++globalRev, snapRev: -1, snapData: null, snapMask: null, _cache: null,
  };
}
function createMask(w, h, fill) {
  const canvas = makeCanvas(w, h), ctx = canvas.getContext('2d');
  if (fill) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
  return { canvas, ctx, enabled: true };
}
const touch = L => { L.rev = ++globalRev; };
const activeLayer = () => doc.layers[doc.active];
function nextLayerName(prefix = '图层') { doc.layerCounter++; return `${I18N.name(prefix)} ${doc.layerCounter}`; }
function insertLayer(L, index = doc.active + 1, inherit = true) {
  const A = doc.layers[doc.active];
  if (inherit && A) L.parent = A.type === 'group' && !A.collapsed ? A.id : (A.parent ?? null);
  doc.layers.splice(index, 0, L); doc.active = index; doc.editMask = false; doc.selIds = null; return L;
}
function addLayer(name, canvas) {
  const L = createLayer(name || nextLayerName());
  if (canvas) L.ctx.drawImage(canvas, 0, 0);
  return insertLayer(L);
}
function contentBounds(canvas) {
  const w = canvas.width, h = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) if (d[row + x * 4 + 3]) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; y2 = y; }
  }
  return x2 < 0 ? null : { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 };
}

/* 文字图层 */
function textFont(t) { return `${t.italic ? 'italic ' : ''}${t.bold ? 'bold ' : ''}${t.size}px "${t.font}"`; }
/* v2.4 文字增强：L.text 新增可选字段
 *   underline / strike：下划线、删除线；vertical：竖排（列从右往左，t.x 是第一列的中线）
 *   boxW / boxH：段落文本框（t.x,t.y 是框的左上角，自动换行，超出部分隐藏）；0 或没有 = 点文字
 *   warp / warpBend：文字变形（TEXT_WARPS 之一，弯曲 -100..100）                                   */
const TEXT_WARPS = [['none', '无'], ['arc', '扇形'], ['arcLower', '下弧'], ['arcUpper', '上弧'], ['arch', '拱形'], ['bulge', '凸起'],
  ['flag', '旗帜'], ['wave', '波浪'], ['fish', '鱼形'], ['rise', '增加']];
const isCJKChar = ch => /[⺀-鿿가-힯豈-﫿＀-￯　-〿]/.test(ch);
const NO_LINE_START = /[，。、；：？！）」』》〉】〕…—·,.;:!?)\]}%]/, NO_LINE_END = /[（「『《〈【〔([{]/;
function wrapTextLine(c, s, maxW) {   // 段落框自动换行：中日韩字符之间、空格处可断行，太长的英文单词强制断开
  const ch = Array.from(s); if (!(maxW > 0) || !ch.length) return [s];
  const out = []; let start = 0, brk = -1;
  for (let i = 0; i < ch.length; i++) {
    if (i > start && c.measureText(ch.slice(start, i + 1).join('')).width > maxW) {
      let cut = isCJKChar(ch[i]) || ch[i] === ' ' ? i : brk > start ? brk : i;
      // 避头尾：，。、等标点不放行首，（「《等开括号不放行尾——把前一个字一起挪到下一行
      while (cut - 1 > start && isCJKChar(ch[cut - 1]) && (NO_LINE_START.test(ch[cut] || '') || NO_LINE_END.test(ch[cut - 1]))) cut--;
      out.push(ch.slice(start, cut).join('').replace(/\s+$/, ''));
      start = cut; while (start < ch.length && ch[start] === ' ') start++;
      brk = -1; i = start - 1; continue;
    }
    if (ch[i] === ' ' || isCJKChar(ch[i])) brk = i + 1;
  }
  if (start < ch.length) out.push(ch.slice(start).join(''));
  return out.length ? out : [''];
}
function layoutText(c, t) {
  const size = t.size, ls = t.letterSpacing || 0, lh = size * (t.lineHeight || 1.25), box = t.boxW > 0 && t.boxH > 0;
  c.font = textFont(t); c.letterSpacing = ls + 'px'; c.textBaseline = 'top';
  const items = [], deco = [], th = Math.max(1, Math.round(size / 15));
  const mH = c.measureText('H'), base = mH.actualBoundingBoxDescent > 0 ? mH.actualBoundingBoxDescent : size * 0.8;
  const al = t.align || 'left';
  let bbox;
  if (!t.vertical) {
    const lines = [];
    String(t.text).split('\n').forEach(ln => lines.push(...(box ? wrapTextLine(c, ln, t.boxW) : [ln])));
    const ax = box ? (al === 'left' ? t.x : al === 'center' ? t.x + t.boxW / 2 : t.x + t.boxW) : t.x;
    let maxW = 0;
    lines.forEach((ln, i) => {
      const w = ln ? c.measureText(ln).width : 0, x = al === 'left' ? ax : al === 'center' ? ax - w / 2 : ax - w, y = t.y + i * lh;
      items.push({ s: ln, x, y }); maxW = Math.max(maxW, w);
      if (ln && t.underline) deco.push({ x, y: y + base + th * 1.5, w, h: th });
      if (ln && t.strike) deco.push({ x, y: y + base - size * 0.3, w, h: th });
    });
    bbox = box ? { x: t.x, y: t.y, w: t.boxW, h: t.boxH }
      : { x: al === 'left' ? t.x : al === 'center' ? t.x - maxW / 2 : t.x - maxW, y: t.y, w: maxW, h: lines.length * lh };
  } else {
    const adv = size + ls, cols = [];
    String(t.text).split('\n').forEach(ln => {
      const ch = Array.from(ln);
      if (!box || !ch.length) { cols.push(ch); return; }
      const n = Math.max(1, Math.floor((t.boxH + ls) / adv));
      for (let i = 0; i < ch.length; i += n) cols.push(ch.slice(i, i + n));
    });
    const x0 = box ? t.x + t.boxW - size / 2 : t.x, ay = box ? (al === 'left' ? t.y : al === 'center' ? t.y + t.boxH / 2 : t.y + t.boxH) : t.y;
    let maxH = 0;
    cols.forEach((col, j) => {
      const cx = x0 - j * lh, h = col.length ? col.length * adv - ls : 0, y0 = al === 'left' ? ay : al === 'center' ? ay - h / 2 : ay - h;
      col.forEach((ch, k) => items.push({ ch, cx, y: y0 + k * adv }));
      maxH = Math.max(maxH, h);
      if (h && t.underline) deco.push({ x: cx + size / 2 + th, y: y0, w: th, h });
      if (h && t.strike) deco.push({ x: cx - th / 2, y: y0, w: th, h });
    });
    bbox = box ? { x: t.x, y: t.y, w: t.boxW, h: t.boxH }
      : { x: t.x - (cols.length - 1) * lh - size / 2, y: al === 'left' ? t.y : al === 'center' ? t.y - maxH / 2 : t.y - maxH, w: (cols.length - 1) * lh + size, h: maxH };
  }
  return { items, deco, bbox };
}
function drawTextLayout(c, t, lay) {
  c.fillStyle = t.color; c.textBaseline = 'top'; c.font = textFont(t);
  if (!t.vertical) { c.textAlign = 'left'; c.letterSpacing = (t.letterSpacing || 0) + 'px'; lay.items.forEach(it => c.fillText(it.s, it.x, it.y)); }
  else { c.textAlign = 'center'; c.letterSpacing = '0px'; lay.items.forEach(it => c.fillText(it.ch, it.cx, it.y)); }
  lay.deco.forEach(r => c.fillRect(r.x, r.y, r.w, r.h));
}
/* 文字变形：返回变形后的画布，以及原画布左上角在新画布中的位置 (ox, oy) */
function warpTextCanvas(src, style, b, textH) {
  const W = src.width, H = src.height;
  if (style === 'arc') {
    const flip = b < 0; b = Math.abs(b);
    let s = src;
    if (flip) { s = makeCanvas(W, H); const sc = s.getContext('2d'); sc.translate(0, H); sc.scale(1, -1); sc.drawImage(src, 0, 0); }
    const Th = b * Math.PI, R = W / Th, R2 = R + H;
    const W2 = Math.ceil(2 * R2 * Math.sin(Th / 2)), H2 = Math.ceil(R2 - R * Math.cos(Th / 2));
    const sd = s.getContext('2d').getImageData(0, 0, W, H).data, out = makeCanvas(W2, H2), oc = out.getContext('2d'), img = oc.createImageData(W2, H2), od = img.data;
    for (let Y = 0; Y < H2; Y++) for (let X = 0; X < W2; X++) {
      const dx = X + 0.5 - W2 / 2, dy = Y + 0.5 - R2, r = Math.hypot(dx, dy), phi = Math.atan2(dx, -dy);
      const sx = (0.5 + phi / Th) * W - 0.5, sy = R2 - r - 0.5;
      if (sx < -1 || sx > W || sy < -1 || sy > H) continue;
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      let A = 0, Rr = 0, G = 0, Bb = 0;
      for (let k = 0; k < 4; k++) {
        const xx = x0 + (k & 1), yy = y0 + (k >> 1); if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const w = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy), i = (yy * W + xx) * 4, a = sd[i + 3] * w;
        A += a; Rr += sd[i] * a; G += sd[i + 1] * a; Bb += sd[i + 2] * a;
      }
      if (A <= 0) continue;
      const o = (Y * W2 + X) * 4; od[o] = Rr / A; od[o + 1] = G / A; od[o + 2] = Bb / A; od[o + 3] = A;
    }
    oc.putImageData(img, 0, 0);
    if (!flip) return { canvas: out, ox: (W2 - W) / 2, oy: 0 };
    const f = makeCanvas(W2, H2), fc = f.getContext('2d'); fc.translate(0, H2); fc.scale(1, -1); fc.drawImage(out, 0, 0);
    return { canvas: f, ox: (W2 - W) / 2, oy: H2 - H };
  }
  const A = Math.max(textH, W * 0.3), q = u => 1 - (2 * u - 1) ** 2, S = Math.sin, P = Math.PI;   // 弯曲幅度跟文字宽度走，和 Photoshop 观感接近
  const prof = {
    arch: u => { const k = -b * A * 0.5 * q(u); return [k, H + k]; },
    arcLower: u => [0, H + b * A * 0.5 * q(u)],
    arcUpper: u => [-b * A * 0.5 * q(u), H],
    bulge: u => { const k = b * (b > 0 ? A : textH) * 0.4 * q(u); return [-k, H + k]; },   // 负值是挤压，幅度按字高，避免压没
    flag: u => { const k = b * A * 0.25 * S(2 * P * u); return [k, H + k]; },
    wave: u => [b * A * 0.2 * S(3 * P * u), H + b * A * 0.2 * S(3 * P * u + P)],
    fish: u => [-b * A * 0.3 * S(2 * P * u), H + b * A * 0.3 * S(2 * P * u)],
    rise: u => { const k = -b * A * 0.5 * (2 * u - 1); return [k, H + k]; },
  }[style];
  if (!prof) return { canvas: src, ox: 0, oy: 0 };
  const cols = []; let top = Infinity, bot = -Infinity;
  for (let x = 0; x < W; x++) { const v = prof((x + 0.5) / W); cols.push(v); top = Math.min(top, v[0]); bot = Math.max(bot, v[1]); }
  const out = makeCanvas(W, Math.max(1, Math.ceil(bot - top))), oc = out.getContext('2d');
  for (let x = 0; x < W; x++) { const [a, z] = cols[x]; if (z - a >= 0.5) oc.drawImage(src, x, 0, 1, H, x, a - top, 1, z - a); }
  return { canvas: out, ox: 0, oy: -top };
}
function renderTextLayer(L) {
  const t = L.text, c = L.ctx;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, L.canvas.width, L.canvas.height);
  const lay = layoutText(c, t), box = t.boxW > 0 && t.boxH > 0, b = lay.bbox;
  let bbox = b;
  if (!t.warp || t.warp === 'none' || !t.warpBend || !(b.w > 0 && b.h > 0)) {
    if (box) { c.beginPath(); c.rect(t.x, t.y, t.boxW, t.boxH); c.clip(); }
    drawTextLayout(c, t, lay);
  } else {
    const pad = Math.ceil(t.size * 0.4), full = makeCanvas(Math.ceil(b.w) + pad * 2, Math.ceil(b.h) + pad * 2), fc = full.getContext('2d');
    fc.translate(pad - b.x, pad - b.y);
    if (box) { fc.beginPath(); fc.rect(t.x, t.y, t.boxW, t.boxH); fc.clip(); }
    drawTextLayout(fc, t, lay);
    const ink = contentBounds(full);   // 按文字实际占的范围变形（段落框里的空白不参与）
    if (!ink) { c.restore(); t.bbox = b; touch(L); return; }
    const src = makeCanvas(ink.w + pad * 2, ink.h + pad * 2); src.getContext('2d').drawImage(full, ink.x - pad, ink.y - pad, src.width, src.height, 0, 0, src.width, src.height);
    const w = warpTextCanvas(src, t.warp, clamp(t.warpBend / 100, -1, 1), ink.h);
    const dx = Math.round(b.x - pad + ink.x - pad - w.ox), dy = Math.round(b.y - pad + ink.y - pad - w.oy);
    c.drawImage(w.canvas, dx, dy);
    bbox = { x: dx + pad, y: dy + pad, w: Math.max(1, w.canvas.width - 2 * pad), h: Math.max(1, w.canvas.height - 2 * pad) };
  }
  c.restore();
  t.bbox = bbox;
  touch(L);
}
/* 文字图层、形状图层（shapes.js）都靠这个栅格化：去掉参数，只留像素 */
function rasterizeText(L, quiet) {
  if (!L || !(L.text || L.shape)) return;
  const wasText = !!L.text; L.text = null; L.shape = null; touch(L);
  if (!quiet) toast(wasText ? '文字图层已栅格化' : '形状图层已栅格化');
}

/* ---------------------------------------------------------------- 像素选区
 * doc.sel = { mask: canvas(alpha=选择程度), bounds, outline: Path2D, data: alpha 数组 }   */
function computeSel(mask) {
  const w = doc.w, h = doc.h, d = mask.getContext('2d').getImageData(0, 0, w, h).data;
  const a = new Uint8Array(w * h);
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
    const v = d[k * 4 + 3];
    if (v) { a[k] = v; if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; y2 = y; }
  }
  if (x2 < 0) return null;
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[y * w + x] >= 128;
  const path = new Path2D();
  for (let y = y1; y <= y2 + 1; y++) {            // 水平边
    let start = -1;
    for (let x = x1; x <= x2 + 1; x++) {
      const edge = x <= x2 && inside(x, y - 1) !== inside(x, y);
      if (edge && start < 0) start = x;
      if (!edge && start >= 0) { path.moveTo(start, y); path.lineTo(x, y); start = -1; }
    }
  }
  for (let x = x1; x <= x2 + 1; x++) {            // 垂直边
    let start = -1;
    for (let y = y1; y <= y2 + 1; y++) {
      const edge = y <= y2 && inside(x - 1, y) !== inside(x, y);
      if (edge && start < 0) start = y;
      if (!edge && start >= 0) { path.moveTo(x, start); path.lineTo(x, y); start = -1; }
    }
  }
  return { mask, data: a, bounds: { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 }, outline: path };
}
function setSel(mask, remember = true, label = '修改选区') {
  if (remember && doc.sel) doc.lastSel = doc.sel.mask;
  doc.sel = mask ? computeSel(mask) : null;
  selectionChanged();
  recordSoon(label, true);
}
/* 选区、路径的改动在当前事件结束时记一步历史；同一事件里如果已经 pushHistory（比如移动、变换），就不再重复记录 */
let histPending = null;
function recordSoon(label, selOnly = false) {
  if (histPending && histPending.doc === doc) { histPending.label = label; histPending.selOnly = histPending.selOnly && selOnly; return; }
  const p = histPending = { doc, label, selOnly, cancelled: false };
  queueMicrotask(() => {
    if (histPending === p) histPending = null;
    if (p.cancelled || doc !== p.doc) return;
    pushHistory(p.label, p.selOnly);
  });
}
function cancelPendingRecord() { if (histPending) { histPending.cancelled = true; histPending = null; } }
function newMaskCanvas(draw) { const c = makeCanvas(doc.w, doc.h), x = c.getContext('2d'); x.fillStyle = '#fff'; x.strokeStyle = '#fff'; if (draw) draw(x); return c; }
const rectMask = r => newMaskCanvas(x => x.fillRect(r.x, r.y, r.w, r.h));
const pathMask = p => newMaskCanvas(x => x.fill(p, 'evenodd'));
function applySelMask(newMask, mode = 'new', feather = 0) {
  if (feather > 0) newMask = featherMask(newMask, feather);
  const cur = doc.sel && doc.sel.mask;
  const label = { new: '新建选区', add: '添加到选区', sub: '从选区减去', int: '与选区交叉' }[mode] || '新建选区';
  if (!cur || mode === 'new') {
    if (!cur && mode === 'sub') return;
    if (!cur && mode === 'int') { setSel(null, true, label); return; }
    setSel(newMask, true, label); return;
  }
  const res = cloneCanvas(cur), x = res.getContext('2d');
  x.globalCompositeOperation = mode === 'add' ? 'source-over' : mode === 'sub' ? 'destination-out' : 'destination-in';
  x.drawImage(newMask, 0, 0);
  setSel(res, true, label);
}
function selectAll() { setSel(rectMask({ x: 0, y: 0, w: doc.w, h: doc.h }), true, '全选'); }
function deselect() { if (doc.sel) setSel(null, true, '取消选择'); }
function reselect() { if (doc.lastSel) setSel(doc.lastSel, true, '重新选择'); }
function invertSelection() {
  if (!doc.sel) return;
  setSel(newMaskCanvas(x => { x.fillRect(0, 0, doc.w, doc.h); x.globalCompositeOperation = 'destination-out'; x.drawImage(doc.sel.mask, 0, 0); }), true, '反选');
}
function selAlphaAt(p) {
  if (!doc.sel) return 255;
  const x = Math.floor(p.x), y = Math.floor(p.y);
  if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) return 0;
  return doc.sel.data[y * doc.w + x];
}
function selBounds() {
  if (!doc.sel) return { x: 0, y: 0, w: doc.w, h: doc.h };
  return { ...doc.sel.bounds };
}
function layerAlphaMask(L) { return newMaskCanvas(x => { x.drawImage(L.canvas, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillRect(0, 0, doc.w, doc.h); }); }

/* 选区作用：把 canvas 内容按选区遮罩 */
function maskBySel(canvas) {
  if (!doc.sel) return canvas;
  const x = canvas.getContext('2d');
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = 'destination-in';
  x.drawImage(doc.sel.mask, 0, 0); x.restore();
  return canvas;
}
/* 用 res 替换 ctx 选区内的像素（选区外保持 orig），按羽化程度线性混合 */
function replaceInSel(ctx, orig, res) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (!doc.sel) { ctx.drawImage(res, 0, 0); ctx.restore(); return; }
  ctx.drawImage(orig, 0, 0);
  ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(doc.sel.mask, 0, 0);
  const m = scratch('replace-sel'); m.getContext('2d').drawImage(res, 0, 0); maskBySel(m);
  ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(m, 0, 0);
  ctx.restore();
}

/* ---------------------------------------------------------------- 编辑目标（图层 / 图层蒙版 / 快速蒙版） */
function editTarget() {
  if (doc.quickMask) return { kind: 'qm', canvas: doc.quickMask.canvas, ctx: doc.quickMask.ctx };
  const L = activeLayer();
  if (doc.editMask && L.mask) return { kind: 'mask', canvas: L.mask.canvas, ctx: L.mask.ctx, L };
  return { kind: 'layer', canvas: L.canvas, ctx: L.ctx, L };
}
function prepareEdit({ allowText = false } = {}) {
  if (doc.quickMask) return editTarget();
  const L = activeLayer();
  if (L.type === 'group') { toast('当前选中的是图层组，请选择一个图层'); return null; }
  if (L.type === 'adjust') {
    if (!L.mask) { L.mask = createMask(doc.w, doc.h, true); touch(L); }
    doc.editMask = true;
    if (typeof refreshLayers === 'function') refreshLayers();
  }
  if (!L.visible) { toast('当前图层已隐藏，无法编辑'); return null; }
  if (L.lockAll) { toast('当前图层已锁定'); return null; }
  if ((L.text || L.shape) && !allowText && !(doc.editMask && L.mask)) rasterizeText(L);
  return editTarget();
}
function touchTarget(t) { if (t.kind === 'qm') doc.quickMask.rev = (doc.quickMask.rev || 0) + 1; else touch(t.L); }
/* 蒙版/快速蒙版上：白色=显示，黑色=隐藏 */
function paintParams(erase) {
  const t = editTarget();
  if (t.kind === 'layer') return { mode: erase ? 'erase' : 'paint', color: state.fg, mul: 1 };
  const v = luminance(erase ? state.bg : state.fg);
  return v >= 0.5 ? { mode: 'paint', color: '#ffffff', mul: v } : { mode: 'erase', color: '#ffffff', mul: 1 - v };
}

/* ---------------------------------------------------------------- 历史记录 */
function snapLayer(L) {
  if (L.snapRev !== L.rev) {
    L.snapData = L.ctx.getImageData(0, 0, L.canvas.width, L.canvas.height);
    L.snapMask = L.mask ? L.mask.ctx.getImageData(0, 0, L.canvas.width, L.canvas.height) : null;
    L.snapRev = L.rev;
  }
  return {
    id: L.id, name: L.name, visible: L.visible, opacity: L.opacity, blend: L.blend, clip: L.clip, lockAlpha: L.lockAlpha, lockAll: L.lockAll, lockPos: !!L.lockPos,
    fx: L.fx ? structuredClone(L.fx) : null, text: L.text ? { ...L.text } : null, shape: L.shape ? { ...L.shape } : null,
    type: L.type, parent: L.parent, collapsed: L.collapsed, adj: L.adj ? structuredClone(L.adj) : null,
    maskEnabled: L.mask ? L.mask.enabled : false, rev: L.rev, data: L.snapData, maskData: L.mask ? L.snapMask : null,
  };
}
function pushHistory(label, selOnly = false) {
  const H = doc.hist;
  if (histPending && histPending.doc === doc) cancelPendingRecord();
  H.list.length = H.index + 1;
  const prev = H.list[H.index];
  const entry = {
    label, w: doc.w, h: doc.h, active: doc.active, editMask: doc.editMask, layers: doc.layers.map(snapLayer),
    sel: doc.sel, paths: structuredClone(doc.paths || []), activePath: doc.activePath, selOnly,
    channels: (doc.savedSels || []).map(a => ({ name: a.name, mask: a.mask })),   // Alpha 通道的画布不会被原地修改，可以直接共用
  };
  entry.base = selOnly && prev ? prev.base : entry;
  H.list.push(entry);
  if (H.list.length > (state.historyMax || 60)) { H.list.shift(); doc.histSource = Math.max(0, doc.histSource - 1); }
  H.index = H.list.length - 1;
  historyChanged();
}
function resetHistory(label) { doc.hist = { list: [], index: -1 }; doc.histSource = 0; pushHistory(label); doc.savedState = doc.hist.list[0]; historyChanged(); }
function layerFromSnap(o, w, h) {
  const L = createLayer(o.name, w, h);
  L.ctx.putImageData(o.data, 0, 0);
  if (o.maskData) { L.mask = createMask(w, h); L.mask.ctx.putImageData(o.maskData, 0, 0); L.mask.enabled = o.maskEnabled; }
  Object.assign(L, {
    id: o.id, visible: o.visible, opacity: o.opacity, blend: o.blend, clip: o.clip, lockAlpha: o.lockAlpha, lockAll: o.lockAll, lockPos: !!o.lockPos,
    fx: o.fx ? structuredClone(o.fx) : null, text: o.text ? { ...o.text } : null, shape: o.shape ? { ...o.shape } : null,
    type: o.type || 'layer', parent: o.parent ?? null, collapsed: !!o.collapsed, adj: o.adj ? structuredClone(o.adj) : null,
    rev: o.rev, snapRev: o.rev, snapData: o.data, snapMask: o.maskData,
  });
  return L;
}
function restoreHistory(i) {
  const H = doc.hist;
  if (i < 0 || i >= H.list.length) return;
  if (typeof tf !== 'undefined' && tf) cancelTransform();
  cancelPendingRecord();
  H.index = i;
  applyHistoryEntry(H.list[i]);
}
/* 把文档恢复成某个历史状态（历史记录和快照共用） */
function applyHistoryEntry(s) {
  if (typeof tf !== 'undefined' && tf) cancelTransform();
  cancelPendingRecord();
  const sizeChanged = s.w !== doc.w || s.h !== doc.h;
  doc.w = s.w; doc.h = s.h;
  doc.layers = s.layers.map(o => layerFromSnap(o, s.w, s.h));
  doc.active = clamp(s.active, 0, doc.layers.length - 1);
  doc.editMask = s.editMask && !!activeLayer().mask;
  if (sizeChanged) { doc.lastSel = null; cropState = null; onDocResized(); fitView(1); }
  // Alpha 通道随历史一起回退（新建/删除/重命名通道都是历史步骤；裁剪、翻转等整图变换后撤销也不会错位）
  if (s.channels) doc.savedSels = s.channels.map(a => ({ name: a.name, mask: a.mask }));
  // 选区和路径随历史一起回退（选区对象创建后不会再被修改，可以直接共用）
  if ('sel' in s) {
    if (doc.sel !== s.sel && doc.sel) doc.lastSel = doc.sel.mask;
    doc.sel = s.sel || null;
    doc.paths = structuredClone(s.paths || []);
    doc.activePath = s.activePath < doc.paths.length ? s.activePath : -1;
    if (typeof refreshPaths === 'function') refreshPaths();
  } else if (sizeChanged) doc.sel = null;
  if (doc.sel && (doc.sel.mask.width !== doc.w || doc.sel.mask.height !== doc.h)) doc.sel = null;
  selectionChanged();
  render(); historyChanged();
}
const undo = () => restoreHistory(doc.hist.index - 1);
const redo = () => restoreHistory(doc.hist.index + 1);

/* ---------------------------------------------------------------- 合成渲染 */
const stroke = { active: false, canvas: null, ctx: null, mode: 'paint', alpha: 1, target: 'layer', clip: true, lockAlpha: false };
function strokeOp() { return stroke.mode === 'erase' ? 'destination-out' : stroke.lockAlpha ? 'source-atop' : 'source-over'; }
function strokeMasked() {
  if (!stroke.clip || !doc.sel) return stroke.canvas;
  const c = scratch('stroke-masked'); c.getContext('2d').drawImage(stroke.canvas, 0, 0);
  return maskBySel(c);
}
function previewOf(base, name) {
  const c = scratch(name), x = c.getContext('2d');
  x.drawImage(base, 0, 0);
  x.globalAlpha = stroke.alpha; x.globalCompositeOperation = strokeOp(); x.drawImage(strokeMasked(), 0, 0);
  return c;
}

function layerPixels(L, isActive) {
  const live = isActive && stroke.active;
  let content = L.canvas;
  let mask = L.mask && L.mask.enabled ? L.mask.canvas : null;
  if (live && stroke.target === 'layer') content = previewOf(L.canvas, 'pv-content');
  if (live && stroke.target === 'mask' && L.mask) mask = previewOf(L.mask.canvas, 'pv-mask');
  const hasFx = fxActive(L.fx);
  if (!mask && !hasFx) return content;
  const key = `${L.rev}|${mask ? (L.mask.enabled ? 1 : 0) : 0}|${hasFx ? JSON.stringify(L.fx) : ''}`;
  if (!live && L._cache && L._cache.key === key && L._cache.canvas.width === doc.w && L._cache.canvas.height === doc.h) return L._cache.canvas;
  let out;
  if (live) out = scratch('pv-out');
  else {
    if (!L._cache || L._cache.canvas.width !== doc.w || L._cache.canvas.height !== doc.h) L._cache = { key: '', canvas: makeCanvas(doc.w, doc.h) };
    out = L._cache.canvas; out.getContext('2d').clearRect(0, 0, doc.w, doc.h);
  }
  let src = content;
  if (mask) {
    const m = scratch(live ? 'pv-masked' : 'masked'), mx = m.getContext('2d');
    mx.drawImage(content, 0, 0); mx.globalCompositeOperation = 'destination-in'; mx.drawImage(mask, 0, 0);
    src = m;
  }
  const ox = out.getContext('2d');
  if (hasFx) renderFx(ox, src, L.fx); else ox.drawImage(src, 0, 0);
  if (!live) L._cache.key = key;
  return out;
}

/* 图层树：parent 指向所在图层组的 id，同级顺序由 doc.layers 中的索引决定 */
const childrenOf = (layers, pid) => layers.filter(l => (l.parent ?? null) === pid);
function descendantsOf(G, layers = doc.layers) {
  const out = [];
  for (const c of childrenOf(layers, G.id)) { out.push(c); if (c.type === 'group') out.push(...descendantsOf(c, layers)); }
  return out;
}
function ancestorsHidden(L) {
  let p = L.parent;
  while (p != null) { const G = doc.layers.find(l => l.id === p); if (!G) break; if (!G.visible) return true; p = G.parent; }
  return false;
}
let renderSeq = 0;
function composite(ctx, layers = doc.layers, pid = null, depth = 0) {
  if (depth === 0) renderSeq++;
  const list = childrenOf(layers, pid), live = layers === doc.layers;
  ctx.save();
  for (let i = 0; i < list.length; i++) {
    const L = list[i];
    let j = i + 1; while (j < list.length && list[j].clip) j++;
    if (!L.visible) { i = j - 1; continue; }
    if (L.type === 'adjust') { applyAdjustLayer(ctx, L, layers); i = j - 1; continue; }
    let px;
    if (L.type === 'group') {
      const g = scratch('group-' + depth); composite(g.getContext('2d'), layers, L.id, depth + 1);
      if (L.mask && L.mask.enabled) { const gx = g.getContext('2d'); gx.globalCompositeOperation = 'destination-in'; gx.drawImage(L.mask.canvas, 0, 0); gx.globalCompositeOperation = 'source-over'; }
      px = g;
      if (fxActive(L.fx)) { const f = scratch('groupfx-' + depth); renderFx(f.getContext('2d'), g, L.fx); px = f; }
    } else px = layerPixels(L, live && layers.indexOf(L) === doc.active);
    const clipped = list.slice(i + 1, j).filter(c => c.visible && c.type !== 'adjust');
    if (clipped.length) {
      const g = scratch('clipgroup-' + depth), gx = g.getContext('2d');
      gx.drawImage(px, 0, 0);
      for (const Cl of clipped) {
        gx.globalAlpha = Cl.opacity; gx.globalCompositeOperation = 'source-atop';
        gx.drawImage(layerPixels(Cl, live && layers.indexOf(Cl) === doc.active), 0, 0);
      }
      px = g;
    }
    ctx.globalAlpha = L.opacity; ctx.globalCompositeOperation = L.blend;
    ctx.drawImage(px, 0, 0);
    i = j - 1;
  }
  ctx.restore();
}
/* 调整图层：对其下方已合成的结果应用调整（带缓存），按蒙版×不透明度混合 */
function applyAdjustLayer(ctx, L, layers) {
  const def = adjDef(L.adj.type); if (!def) return;
  const idx = layers.indexOf(L), act = doc.layers[doc.active];
  const below = layers.slice(0, idx);
  let key = below.map(b => `${b.id}:${b.rev}:${b.visible ? 1 : 0}:${b.opacity}:${b.blend}:${b.clip ? 1 : 0}:${b.parent}:${fxActive(b.fx) ? JSON.stringify(b.fx) : ''}:${b.adj ? JSON.stringify(b.adj) : ''}`).join('|');
  key += '#' + JSON.stringify(L.adj.vals) + '#' + doc.w + 'x' + doc.h;
  if (stroke.active && act && layers === doc.layers && layers.indexOf(act) < idx) key += '#live' + renderSeq;
  const base = ctx.canvas;
  let res;
  if (L._adjCache && L._adjCache.key === key) res = L._adjCache.canvas;
  else {
    res = def.makeEffect(L.adj.vals)(cloneCanvas(base));
    L._adjCache = { key, canvas: res };
  }
  const k = scratch('adj-mask'), kx = k.getContext('2d');
  if (L.mask && L.mask.enabled) {
    const mk = (stroke.active && stroke.target === 'mask' && act === L) ? previewOf(L.mask.canvas, 'pv-adjmask') : L.mask.canvas;
    kx.drawImage(mk, 0, 0);
  } else { kx.fillStyle = '#fff'; kx.fillRect(0, 0, doc.w, doc.h); }
  const r = scratch('adj-res'), rx = r.getContext('2d');
  rx.drawImage(res, 0, 0); rx.globalAlpha = 1; rx.globalCompositeOperation = 'destination-in'; rx.drawImage(k, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (L.blend === 'source-over') {
    ctx.globalAlpha = L.opacity; ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(k, 0, 0);
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(r, 0, 0);
  } else { ctx.globalAlpha = L.opacity; ctx.globalCompositeOperation = L.blend; ctx.drawImage(r, 0, 0); }
  ctx.restore();
}
function flattenCanvas(bgColor, layers) {
  const c = makeCanvas(doc.w, doc.h), x = c.getContext('2d');
  if (bgColor) { x.fillStyle = bgColor; x.fillRect(0, 0, doc.w, doc.h); }
  composite(x, layers);
  return c;
}
/* 把一个图层（含蒙版、样式）烘焙为普通像素 */
function bakedLayerCanvas(L) { const c = makeCanvas(doc.w, doc.h); c.getContext('2d').drawImage(layerPixels(L, false), 0, 0); return c; }
