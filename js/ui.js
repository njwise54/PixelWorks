'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · ui.js — 视图 / 叠加层 / 对话框 / 菜单 / 面板 / 文件 / 命令 / 交互
 * ===================================================================== */

const viewport = $('#viewport');
const comp = $('#composite'), compCtx = comp.getContext('2d');
const overlay = $('#overlay'), ovCtx = overlay.getContext('2d');
const RULER = 20;
let cursorPos = null, spaceDown = false, antsOffset = 0, internalClip = null, allowClose = false;

const BLENDS = [['source-over', '正常'], ['multiply', '正片叠底'], ['color-burn', '颜色加深'], ['darken', '变暗'], ['screen', '滤色'], ['color-dodge', '颜色减淡'],
  ['lighten', '变亮'], ['overlay', '叠加'], ['soft-light', '柔光'], ['hard-light', '强光'], ['difference', '差值'], ['exclusion', '排除'],
  ['hue', '色相'], ['saturation', '饱和度'], ['color', '颜色'], ['luminosity', '明度']];
const blendName = v => (BLENDS.find(b => b[0] === v) || BLENDS[0])[1];

/* ================================================================ 视图 */
function onDocResized() { comp.width = doc.w; comp.height = doc.h; applyView(); }
/* 视图模型（v2.7 起支持旋转视图）：屏幕坐标 = (v.x, v.y) + 旋转(v.rot) · (文档坐标 × zoom)
 * (v.x, v.y) 是文档左上角在视口里的位置；画布元素用 CSS rotate，以左上角为轴。只改显示，不改像素。 */
const viewRot = () => (doc && doc.view.rot) || 0;
function screenToDoc(sx, sy) {
  const v = doc.view, a = -viewRot(), dx = sx - Math.round(v.x), dy = sy - Math.round(v.y), c = Math.cos(a), s = Math.sin(a);
  return { x: (dx * c - dy * s) / v.zoom, y: (dx * s + dy * c) / v.zoom };
}
function anchorView(d, sx, sy) {   // 让文档点 d 落在屏幕点 (sx, sy)
  const v = doc.view, a = viewRot(), c = Math.cos(a), s = Math.sin(a), x = d.x * v.zoom, y = d.y * v.zoom;
  v.x = sx - (x * c - y * s); v.y = sy - (x * s + y * c);
}
function viewCenter() { const r = state.showRulers ? RULER : 0; return { x: r + (viewport.clientWidth - r) / 2, y: r + (viewport.clientHeight - r) / 2 }; }
function setViewRotation(deg, keepCenter = true) {
  if (!doc) return;
  const c = viewCenter(), d = screenToDoc(c.x, c.y);
  deg = ((Math.round(deg * 10) / 10) % 360 + 540) % 360 - 180;   // 规范到 -180..180
  doc.view.rot = deg * Math.PI / 180;
  if (keepCenter) anchorView(d, c.x, c.y);
  applyView(); renderOptions();
}
const viewRotDeg = () => Math.round(viewRot() * 1800 / Math.PI) / 10;
function applyView() {
  const v = doc.view;
  comp.style.left = Math.round(v.x) + 'px'; comp.style.top = Math.round(v.y) + 'px';
  comp.style.width = doc.w * v.zoom + 'px'; comp.style.height = doc.h * v.zoom + 'px';
  comp.style.transformOrigin = '0 0'; comp.style.transform = viewRot() ? `rotate(${viewRot()}rad)` : '';
  comp.classList.toggle('pixelated', v.zoom >= 2);
  applyChannelFilter();
  drawOverlay(); updateStatus(); scheduleAux();
}
function fitView(maxZoom = Infinity) {
  const vw = viewport.clientWidth, vh = viewport.clientHeight, r = state.showRulers ? RULER : 0;
  if (vw < 100 || vh < 100) { doc.view.needFit = maxZoom; return; }
  doc.view.needFit = false;
  const v = doc.view, a = viewRot(), bw = doc.w * Math.abs(Math.cos(a)) + doc.h * Math.abs(Math.sin(a)), bh = doc.w * Math.abs(Math.sin(a)) + doc.h * Math.abs(Math.cos(a));
  v.zoom = clamp(Math.min((vw - r - 48) / bw, (vh - r - 48) / bh, maxZoom), 0.02, 64);
  if (!a) { v.x = Math.round(r + (vw - r - doc.w * v.zoom) / 2); v.y = Math.round(r + (vh - r - doc.h * v.zoom) / 2); }
  else { const c = viewCenter(); anchorView({ x: doc.w / 2, y: doc.h / 2 }, c.x, c.y); }
  applyView();
}
function zoomAt(z, sx, sy) {
  if (sx === undefined) { sx = viewport.clientWidth / 2; sy = viewport.clientHeight / 2; }
  const v = doc.view; z = clamp(z, 0.02, 64);
  const d = screenToDoc(sx, sy);
  v.zoom = z; anchorView(d, sx, sy); v.x = Math.round(v.x); v.y = Math.round(v.y);
  applyView();
}
const ZOOM_STEPS = [0.02, 0.05, 0.083, 0.125, 0.167, 0.25, 0.333, 0.5, 0.667, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];
function zoomStep(dir, sx, sy) {
  const z = doc.view.zoom;
  const next = dir > 0 ? ZOOM_STEPS.find(s => s > z * 1.001) : [...ZOOM_STEPS].reverse().find(s => s < z / 1.001);
  if (next) zoomAt(next, sx, sy);
}
function toDoc(e) { const r = viewport.getBoundingClientRect(); return screenToDoc(e.clientX - r.left, e.clientY - r.top); }
function docToScreen(p) {
  const v = doc.view, a = viewRot(), c = Math.cos(a), s = Math.sin(a), x = p.x * v.zoom, y = p.y * v.zoom;
  return { x: x * c - y * s + Math.round(v.x), y: x * s + y * c + Math.round(v.y) };
}
function resizeOverlay() {
  const dpr = window.devicePixelRatio || 1;
  overlay.width = Math.max(1, Math.round(viewport.clientWidth * dpr)); overlay.height = Math.max(1, Math.round(viewport.clientHeight * dpr));
  if (doc) { if (doc.view.needFit) fitView(doc.view.needFit === true ? 1 : doc.view.needFit); drawOverlay(); }
}

let renderQueued = false;
function requestRender() { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); }
function render() {
  if (!doc) return;
  compCtx.setTransform(1, 0, 0, 1, 0, 0); compCtx.globalAlpha = 1; compCtx.globalCompositeOperation = 'source-over';
  compCtx.clearRect(0, 0, comp.width, comp.height);
  composite(compCtx);
  drawOverlay(); scheduleAux();
}

/* ================================================================ 叠加层 */
let qmTint = { key: '', canvas: null };
function ants(c, path, lw) {
  c.setLineDash([]); c.strokeStyle = '#fff'; c.lineWidth = lw; c.stroke(path);
  c.setLineDash([4 * lw, 4 * lw]); c.lineDashOffset = -antsOffset * lw; c.strokeStyle = '#000'; c.stroke(path); c.setLineDash([]);
}
function drawOverlay() {
  if (!doc) return;
  const dpr = window.devicePixelRatio || 1, c = ovCtx, v = doc.view, z = v.zoom, lw = 1 / z, ox = Math.round(v.x), oy = Math.round(v.y);
  const vw = viewport.clientWidth, vh = viewport.clientHeight;
  const corners = [[0, 0], [vw, 0], [0, vh], [vw, vh]].map(([sx, sy]) => screenToDoc(sx, sy));   // 旋转后可见区域取四角的外接框
  const vis = { x1: Math.min(...corners.map(q => q.x)), y1: Math.min(...corners.map(q => q.y)), x2: Math.max(...corners.map(q => q.x)), y2: Math.max(...corners.map(q => q.y)) };
  const ra = viewRot(), rc = Math.cos(ra), rs = Math.sin(ra);
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, overlay.width, overlay.height);
  c.setTransform(dpr * z * rc, dpr * z * rs, -dpr * z * rs, dpr * z * rc, dpr * ox, dpr * oy); c.lineWidth = lw;

  if (doc.quickMask) {
    const live = stroke.active && stroke.target === 'qm', key = `${doc.quickMask.rev}|${doc.w}x${doc.h}`;
    if (live || qmTint.key !== key || !qmTint.canvas) {
      const m = live ? previewOf(doc.quickMask.canvas, 'pv-qm') : doc.quickMask.canvas;
      if (!qmTint.canvas || qmTint.canvas.width !== doc.w || qmTint.canvas.height !== doc.h) qmTint.canvas = makeCanvas(doc.w, doc.h);
      const tx = qmTint.canvas.getContext('2d');
      tx.globalCompositeOperation = 'source-over'; tx.clearRect(0, 0, doc.w, doc.h);
      tx.fillStyle = 'rgba(255,0,0,0.5)'; tx.fillRect(0, 0, doc.w, doc.h);
      tx.globalCompositeOperation = 'destination-out'; tx.drawImage(m, 0, 0);
      qmTint.key = live ? '' : key;
    }
    c.imageSmoothingEnabled = z < 2; c.drawImage(qmTint.canvas, 0, 0); c.imageSmoothingEnabled = true;
  }
  drawChannelOverlay(c, z);   // Alpha 通道（panels2.js）
  if (state.pixelGrid && z >= 8) {
    const x1 = Math.max(0, Math.floor(vis.x1)), x2 = Math.min(doc.w, Math.ceil(vis.x2)), y1 = Math.max(0, Math.floor(vis.y1)), y2 = Math.min(doc.h, Math.ceil(vis.y2));
    c.beginPath();
    for (let x = x1; x <= x2; x++) { c.moveTo(x, y1); c.lineTo(x, y2); }
    for (let y = y1; y <= y2; y++) { c.moveTo(x1, y); c.lineTo(x2, y); }
    c.strokeStyle = 'rgba(128,128,128,.35)'; c.stroke();
  }
  if (state.showGrid) {
    const s = state.gridSize; c.beginPath();
    for (let x = 0; x <= doc.w; x += s) { c.moveTo(x, 0); c.lineTo(x, doc.h); }
    for (let y = 0; y <= doc.h; y += s) { c.moveTo(0, y); c.lineTo(doc.w, y); }
    c.strokeStyle = 'rgba(60,150,255,.45)'; c.stroke();
  }
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.strokeRect(0, 0, doc.w, doc.h);

  if (cropState) {
    const r = cropState.rect, p = new Path2D(); p.rect(vis.x1, vis.y1, vis.x2 - vis.x1, vis.y2 - vis.y1); p.rect(r.x, r.y, r.w, r.h);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fill(p, 'evenodd');
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.beginPath();
    for (let k = 1; k < 3; k++) { c.moveTo(r.x + r.w * k / 3, r.y); c.lineTo(r.x + r.w * k / 3, r.y + r.h); c.moveTo(r.x, r.y + r.h * k / 3); c.lineTo(r.x + r.w, r.y + r.h * k / 3); }
    c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 1.5 * lw; c.strokeRect(r.x, r.y, r.w, r.h); c.lineWidth = lw;
    const hs = 6 * lw; c.fillStyle = '#fff';
    for (const [hx, hy] of [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]]) c.fillRect(r.x + r.w * hx - hs / 2, r.y + r.h * hy - hs / 2, hs, hs);
  }
  if (state.showExtras && !doc.quickMask) {
    const hide = drag && (drag.float || drag.moveSel);
    if (doc.sel && !hide && !tf) ants(c, doc.sel.outline, lw);
    if (tempSelPath) ants(c, tempSelPath, lw);
  }
  if (polyPts) {
    const p = new Path2D(), pts = polyPts.pts; p.moveTo(pts[0].x, pts[0].y);
    for (const q of pts) p.lineTo(q.x, q.y);
    if (cursorPos) p.lineTo(cursorPos.x, cursorPos.y);
    ants(c, p, lw); c.strokeStyle = '#fff'; c.strokeRect(pts[0].x - 3 * lw, pts[0].y - 3 * lw, 6 * lw, 6 * lw);
  }
  if (state.showGuides && doc.guides.length) {
    c.beginPath();
    for (const g of doc.guides) { if (g.axis === 'v') { c.moveTo(g.pos, vis.y1); c.lineTo(g.pos, vis.y2); } else { c.moveTo(vis.x1, g.pos); c.lineTo(vis.x2, g.pos); } }
    c.strokeStyle = '#00d8ff'; c.lineWidth = lw; c.stroke();
  }
  const PA = doc.activePath >= 0 ? doc.paths[doc.activePath] : null;
  if (PA && state.showExtras) {
    c.strokeStyle = '#2d8cf0'; c.lineWidth = 1.2 * lw; c.stroke(pathToPath2D(PA)); c.lineWidth = lw;
    const os = openSub(PA);
    if (os && os.pts.length && state.tool === 'pen' && cursorPos && !drag) {
      const a = os.pts[os.pts.length - 1];
      c.setLineDash([4 * lw, 3 * lw]); c.beginPath(); c.moveTo(a.x, a.y); c.bezierCurveTo(a.o.x, a.o.y, cursorPos.x, cursorPos.y, cursorPos.x, cursorPos.y); c.stroke(); c.setLineDash([]);
    }
    if (PATH_EDIT_TOOLS.has(state.tool)) {   // pathtools.js；路径选择工具只显示选中子路径的锚点（实心）
      const hs = 6 * lw, pick = livePick(), whole = state.tool === 'pathSelect';
      for (const s of PA.subs) {
        if (whole && !pick.subs.includes(s)) continue;
        if (whole) { c.lineWidth = 2 * lw; c.strokeStyle = '#2d8cf0'; c.stroke(pathToPath2D({ subs: [s] })); c.lineWidth = lw; }
        for (const a of s.pts) {
          if (!whole) for (const part of ['i', 'o']) if (a[part].x !== a.x || a[part].y !== a.y) {
            c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(a[part].x, a[part].y); c.strokeStyle = '#2d8cf0'; c.stroke();
            c.beginPath(); c.arc(a[part].x, a[part].y, 3 * lw, 0, Math.PI * 2); c.fillStyle = '#2d8cf0'; c.fill();
          }
          c.fillStyle = whole || pick.pts.includes(a) || (state.tool === 'pen' && s.pts[0] === a && !s.closed) ? '#2d8cf0' : '#fff'; c.fillRect(a.x - hs / 2, a.y - hs / 2, hs, hs);
          c.strokeStyle = '#2d8cf0'; c.strokeRect(a.x - hs / 2, a.y - hs / 2, hs, hs);
        }
      }
      if (drag && drag.box) { const { a, b } = drag.box; c.setLineDash([4 * lw, 3 * lw]); c.strokeStyle = '#2d8cf0'; c.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)); c.setLineDash([]); }
    }
  }
  if (tf) {
    if (tf.selOnly) { c.save(); c.globalAlpha = 0.35; c.drawImage(tf.t.canvas, 0, 0); c.restore(); }
    const pts = tfOutline();
    c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath();
    c.strokeStyle = '#2d8cf0'; c.lineWidth = 1.5 * lw; c.stroke(); c.lineWidth = lw;
    const hs = 8 * lw;
    for (const q of tfHandlePoints()) { c.fillStyle = '#fff'; c.fillRect(q.x - hs / 2, q.y - hs / 2, hs, hs); c.strokeStyle = '#2d8cf0'; c.strokeRect(q.x - hs / 2, q.y - hs / 2, hs, hs); }
    c.beginPath(); c.arc(tf.cx, tf.cy, 4 * lw, 0, Math.PI * 2); c.strokeStyle = '#2d8cf0'; c.stroke();
  }
  const line = (a, b, col = '#fff') => {
    c.strokeStyle = '#000'; c.lineWidth = 3 * lw; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    c.strokeStyle = col; c.lineWidth = lw; c.stroke();
  };
  if (guideLine) line(guideLine.a, guideLine.b);
  if (rulerLine && state.tool === 'ruler') {
    line(rulerLine.a, rulerLine.b, '#ffd400');
    for (const q of [rulerLine.a, rulerLine.b]) { c.beginPath(); c.moveTo(q.x - 6 * lw, q.y); c.lineTo(q.x + 6 * lw, q.y); c.moveTo(q.x, q.y - 6 * lw); c.lineTo(q.x, q.y + 6 * lw); c.strokeStyle = '#ffd400'; c.stroke(); }
  }
  if ((state.tool === 'text' || state.tool === 'move') && state.showExtras) {
    const L = activeLayer();
    if (drag && drag.textStart && drag.end) {   // 正在拖出段落文本框
      const a = drag.textStart, e = drag.end; c.setLineDash([4 * lw, 3 * lw]); c.strokeStyle = '#2d8cf0'; c.lineWidth = lw;
      c.strokeRect(Math.min(a.x, e.x), Math.min(a.y, e.y), Math.abs(e.x - a.x), Math.abs(e.y - a.y)); c.setLineDash([]);
    } else if (L && L.text && L.text.bbox) { const b = L.text.bbox; c.setLineDash([3 * lw, 3 * lw]); c.strokeStyle = '#2d8cf0'; c.strokeRect(b.x - 2 * lw, b.y - 2 * lw, b.w + 4 * lw, b.h + 4 * lw); c.setLineDash([]); }
  }
  if ((state.tool === 'shape' || state.tool === 'move') && state.showExtras && !tf && !drag) {   // 形状图层的外框（shapes.js）
    const L = activeLayer();
    if (L && L.shape && L.visible) {
      const q = shapeOutline(L.shape);
      c.setLineDash([3 * lw, 3 * lw]); c.strokeStyle = '#2d8cf0'; c.lineWidth = lw; c.beginPath();
      q.forEach((p, k) => (k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); if (q.length > 2) c.closePath(); c.stroke(); c.setLineDash([]);
    }
  }
  if (state.tool === 'clone' && doc.cloneSrc && cursorPos) {
    const off = drag && drag.off ? drag.off : state.cloneAligned && doc.cloneOffset ? doc.cloneOffset : null;
    const q = off ? { x: cursorPos.x + off.x, y: cursorPos.y + off.y } : doc.cloneSrc, s = 8 * lw;
    c.beginPath(); c.moveTo(q.x - s, q.y); c.lineTo(q.x + s, q.y); c.moveTo(q.x, q.y - s); c.lineTo(q.x, q.y + s);
    c.strokeStyle = '#000'; c.lineWidth = 3 * lw; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = lw; c.stroke();
  }
  if (cursorPos && TOOLS[state.tool].paint && !spaceDown && !(drag && drag.pan) && !tf) {
    const r = Math.max(state.brushSize / 2, 2 * lw);
    c.lineWidth = lw;
    c.beginPath(); c.arc(cursorPos.x, cursorPos.y, r, 0, Math.PI * 2); c.strokeStyle = 'rgba(0,0,0,.8)'; c.stroke();
    c.beginPath(); c.arc(cursorPos.x, cursorPos.y, r + lw, 0, Math.PI * 2); c.strokeStyle = 'rgba(255,255,255,.8)'; c.stroke();
  }
  if (state.showRulers) drawRulers(c, dpr);
}
function drawRulers(c, dpr) {
  const v = doc.view, z = v.zoom, vw = viewport.clientWidth, vh = viewport.clientHeight, ox = Math.round(v.x), oy = Math.round(v.y);
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.lineWidth = 1;
  c.fillStyle = '#2a2a2a'; c.fillRect(0, 0, vw, RULER); c.fillRect(0, 0, RULER, vh);
  if (viewRot()) { c.fillStyle = '#9a9a9a'; c.font = '10px Segoe UI, sans-serif'; c.textBaseline = 'top'; c.fillText(`↻ ${viewRotDeg()}°`, RULER + 4, 5); return; }   // 旋转视图时标尺没有意义，只显示角度
  const unit = state.units || 'px', k = toPx(1, unit, docDpi());          // 每个单位等于多少文档像素
  const steps = unit === 'px' ? [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000] : [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
  const stepU = steps.find(s => s * k * z >= 64) || steps[steps.length - 1];
  const step = stepU * k, minor = step / (unit === 'px' ? (stepU % 10 === 0 ? 10 : stepU % 5 === 0 ? 5 : 2) : (String(stepU).includes('5') || String(stepU).includes('25') ? 5 : 10));
  const label = d => { const u = d / k; return unit === 'px' ? String(Math.round(u)) : String(Math.round(u * 100) / 100); };
  c.fillStyle = '#9a9a9a'; c.strokeStyle = '#6a6a6a'; c.font = '10px Segoe UI, sans-serif'; c.textBaseline = 'top'; c.beginPath();
  const isMajor = d => Math.abs(d / step - Math.round(d / step)) < 1e-6;
  for (let d = Math.floor(-ox / z / minor) * minor; d * z + ox < vw; d += minor) {
    const x = Math.round(d * z + ox) + 0.5; if (x < RULER) continue;
    const mj = isMajor(d); c.moveTo(x, mj ? 3 : RULER - 5); c.lineTo(x, RULER); if (mj) c.fillText(label(d), x + 2, 2);
  }
  for (let d = Math.floor(-oy / z / minor) * minor; d * z + oy < vh; d += minor) {
    const y = Math.round(d * z + oy) + 0.5; if (y < RULER) continue;
    const mj = isMajor(d); c.moveTo(mj ? 3 : RULER - 5, y); c.lineTo(RULER, y);
    if (mj) { c.save(); c.translate(3, y + 2); c.rotate(Math.PI / 2); c.fillText(label(d), 0, -12); c.restore(); }
  }
  c.stroke();
  if (cursorPos) {
    const s = docToScreen(cursorPos); c.strokeStyle = '#2d8cf0'; c.beginPath();
    c.moveTo(Math.round(s.x) + 0.5, 0); c.lineTo(Math.round(s.x) + 0.5, RULER); c.moveTo(0, Math.round(s.y) + 0.5); c.lineTo(RULER, Math.round(s.y) + 0.5); c.stroke();
  }
  c.strokeStyle = '#444'; c.beginPath(); c.moveTo(0, RULER + 0.5); c.lineTo(vw, RULER + 0.5); c.moveTo(RULER + 0.5, 0); c.lineTo(RULER + 0.5, vh); c.stroke();
  c.fillStyle = '#2a2a2a'; c.fillRect(0, 0, RULER, RULER);
}
setInterval(() => { if (doc && (doc.sel || tempSelPath || polyPts)) { antsOffset = (antsOffset + 1) % 8; drawOverlay(); } }, 120);

/* ================================================================ 对话框 */
function showDialog({ title, fields = [], onChange, onField, okText = '确定', wide = false, buttons = null, html = '' }) {
  return new Promise(resolve => {
    const modal = $('#modal');
    const box = document.createElement('div'); box.className = 'dialog' + (wide === 'xl' ? ' xl' : wide ? ' wide' : '');
    const btns = buttons || [{ label: '取消', value: null }, { label: okText, value: true, primary: true }];
    box.innerHTML = `<h3>${esc(title)}</h3><div class="fields">${html}</div><div class="btns"></div>`;
    const fbox = $('.fields', box), vals = {}, inputs = {};
    let pending = false;
    const fire = () => { if (!onChange || pending) return; pending = true; requestAnimationFrame(() => { pending = false; onChange({ ...vals }); }); };
    const set = (k, v) => {
      vals[k] = v; const el = inputs[k]; if (!el) return;
      if (el.type === 'checkbox') el.checked = v; else el.value = v;
      if (el._out) el._out.value = v;
    };
    for (const f of fields) {
      if (f.type === 'header') {
        const h = document.createElement('div'); h.className = 'dlg-header';
        if (f.key) {
          vals[f.key] = f.value;
          const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = f.value; inputs[f.key] = cb;
          cb.onchange = () => { vals[f.key] = cb.checked; if (onField) onField(f.key, vals, set); fire(); };
          const lab = document.createElement('label'); lab.append(cb, document.createTextNode(' ' + f.label)); h.append(lab);
        } else h.textContent = f.label;
        fbox.append(h); continue;
      }
      if (f.type === 'histogram') {
        const cv = makeCanvas(256, 80); cv.className = 'dlg-hist'; drawHistInto(cv, f.hist, 'l'); fbox.append(cv); continue;
      }
      if (f.type === 'custom') { fbox.append(f.render(vals, fire)); continue; }
      if (f.type === 'curve') { vals[f.key] = structuredClone(f.value); fbox.append(curveWidget(f, vals, fire)); continue; }
      vals[f.key] = f.value;
      const row = document.createElement('div'); row.className = 'field';
      row.innerHTML = `<span>${esc(f.label)}</span><div class="ctl"></div>`;
      const ctl = $('.ctl', row); let el;
      if (f.type === 'range') {
        el = document.createElement('input'); el.type = 'range'; Object.assign(el, { min: f.min, max: f.max, step: f.step || 1, value: f.value });
        const num = document.createElement('input'); num.type = 'number'; Object.assign(num, { min: f.min, max: f.max, step: f.step || 1, value: f.value });
        el._out = num;
        num.addEventListener('input', () => { if (num.value === '' || isNaN(+num.value)) return; el.value = num.value; vals[f.key] = +num.value; if (onField) onField(f.key, vals, set); fire(); });
        ctl.append(el, num);
        if (f.unit) ctl.append(Object.assign(document.createElement('span'), { className: 'unit', textContent: f.unit }));
      } else if (f.type === 'select') {
        el = document.createElement('select');
        for (const [v, t] of f.options) el.append(new Option(t, v, false, v === f.value));
        ctl.append(el);
      } else if (f.type === 'textarea') { el = document.createElement('textarea'); el.value = f.value; ctl.append(el); }
      else if (f.type === 'checkbox') { el = document.createElement('input'); el.type = 'checkbox'; el.checked = f.value; ctl.append(el); }
      else if (f.type === 'color') { el = document.createElement('input'); el.type = 'color'; el.value = f.value; ctl.append(el); }
      else {
        el = document.createElement('input'); el.type = f.type || 'text'; el.value = f.value;
        if (f.min !== undefined) el.min = f.min; if (f.max !== undefined) el.max = f.max;
        ctl.append(el);
      }
      inputs[f.key] = el;
      const read = () => {
        vals[f.key] = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? +el.value : el.value;
        if (el._out) el._out.value = el.value;
        if (onField) onField(f.key, vals, set);
        fire();
      };
      el.addEventListener('input', read);
      if (f.type === 'checkbox' || f.type === 'select') el.addEventListener('change', read);
      fbox.append(row);
    }
    const close = result => { modal.hidden = true; modal.innerHTML = ''; document.removeEventListener('keydown', onKey, true); resolve(result); };
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); }
      else if (e.key === 'Enter' && (e.target.tagName !== 'TEXTAREA' || e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); close(buttons ? { ...vals, _btn: btns.find(b => b.primary).value } : { ...vals }); }
      else e.stopPropagation();
    };
    const bbox = $('.btns', box);
    for (const b of btns) {
      const el = document.createElement('button'); el.textContent = b.label; if (b.primary) el.className = 'primary';
      el.onclick = () => close(b.value === null ? null : buttons ? { ...vals, _btn: b.value } : { ...vals });
      bbox.append(el);
    }
    document.addEventListener('keydown', onKey, true);
    modal.innerHTML = ''; modal.append(box); modal.hidden = false;
    const first = box.querySelector('textarea, input[type=text], input[type=number]');
    if (first) { first.focus(); if (first.select) first.select(); }
    if (onChange) onChange({ ...vals });
  });
}
function drawHistInto(cv, H, ch) {
  const x = cv.getContext('2d'), W = cv.width, Hh = cv.height;
  x.clearRect(0, 0, W, Hh); x.fillStyle = '#1b1b1b'; x.fillRect(0, 0, W, Hh);
  const chans = ch === 'rgb' ? [['r', 'rgba(255,60,60,.7)'], ['g', 'rgba(60,255,60,.7)'], ['b', 'rgba(70,120,255,.7)']] : [[ch, { l: '#cfcfcf', r: '#ff5050', g: '#50e050', b: '#5080ff' }[ch]]];
  let max = 1; for (const [k] of chans) for (let i = 0; i < 256; i++) max = Math.max(max, H[k][i]);
  x.globalCompositeOperation = ch === 'rgb' ? 'lighter' : 'source-over';
  for (const [k, col] of chans) {
    x.fillStyle = col;
    for (let i = 0; i < 256; i++) { const hh = Math.sqrt(H[k][i] / max) * (Hh - 2); x.fillRect(i * W / 256, Hh - hh, W / 256 + 0.6, hh); }
  }
  x.globalCompositeOperation = 'source-over';
}
function curveWidget(f, vals, fire) {
  const wrap = document.createElement('div'); wrap.className = 'curve-wrap';
  const sel = document.createElement('select');
  for (const [v, t] of [['rgb', 'RGB'], ['r', '红'], ['g', '绿'], ['b', '蓝']]) sel.append(new Option(t, v));
  const cv = makeCanvas(256, 256); cv.className = 'curve-canvas';
  const tip = Object.assign(document.createElement('div'), { className: 'note', textContent: '单击添加控制点，拖动调整，拖出画布删除' });
  wrap.append(sel, cv, tip);
  let ch = 'rgb', dragIdx = -1;
  const pts = () => vals[f.key][ch];
  const draw = () => {
    const x = cv.getContext('2d');
    drawHistInto(cv, f.hist, ch === 'rgb' ? 'l' : ch);
    x.strokeStyle = '#3a3a3a'; x.beginPath();
    for (let k = 1; k < 4; k++) { x.moveTo(k * 64, 0); x.lineTo(k * 64, 256); x.moveTo(0, k * 64); x.lineTo(256, k * 64); }
    x.moveTo(0, 256); x.lineTo(256, 0); x.stroke();
    const lut = curveLUT(pts());
    x.strokeStyle = { rgb: '#fff', r: '#ff5050', g: '#50e050', b: '#5080ff' }[ch]; x.lineWidth = 1.5; x.beginPath();
    for (let i = 0; i < 256; i++) i ? x.lineTo(i, 255 - lut[i]) : x.moveTo(i, 255 - lut[i]);
    x.stroke(); x.lineWidth = 1;
    for (const [px, py] of pts()) { x.fillStyle = '#fff'; x.fillRect(px - 3, 252 - py, 6, 6); }
  };
  const pos = e => { const r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width * 256, 0, 255), (1 - (e.clientY - r.top) / r.height) * 256]; };
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    const [x, y] = pos(e), P = pts();
    dragIdx = P.findIndex(([px, py]) => Math.abs(px - x) < 8 && Math.abs(py - y) < 8);
    if (dragIdx < 0) { P.push([Math.round(x), clamp(Math.round(y), 0, 255)]); P.sort((a, b) => a[0] - b[0]); dragIdx = P.findIndex(q => q[0] === Math.round(x)); }
    draw(); fire();
  });
  cv.addEventListener('pointermove', e => {
    if (dragIdx < 0) return;
    const [x, y] = pos(e), P = pts();
    const lo = dragIdx > 0 ? P[dragIdx - 1][0] + 1 : 0, hi = dragIdx < P.length - 1 ? P[dragIdx + 1][0] - 1 : 255;
    if ((y < -24 || y > 280) && P.length > 2 && dragIdx > 0 && dragIdx < P.length - 1) { P.splice(dragIdx, 1); dragIdx = -1; }
    else P[dragIdx] = [Math.round(clamp(x, lo, hi)), clamp(Math.round(y), 0, 255)];
    draw(); fire();
  });
  cv.addEventListener('pointerup', () => { dragIdx = -1; });
  sel.onchange = () => { ch = sel.value; draw(); };
  draw();
  return wrap;
}
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2400); }

/* ================================================================ 文档管理 / 文件 */
const fileInput = $('#fileInput');
function addDoc(d) { docs.push(d); switchDoc(d); }
function switchDoc(d) {
  if (doc === d) return;
  if (doc) { if (tf) commitTransform(); cropState = null; polyPts = null; rulerLine = null; }
  doc = d;
  onDocResized();
  if (d.view.needFit) fitView(d.view.needFit === true ? 1 : d.view.needFit); else applyView();
  render(); refreshTabs(); refreshLayers(); refreshHistory(); refreshPaths(); renderOptions(); updateTitle(); updateQMButton();
}
function newDocument(w, h, fill, name) {
  const d = createDoc(w, h, name), L = createLayer(I18N.name('背景'), w, h);
  if (fill) { L.ctx.fillStyle = fill; L.ctx.fillRect(0, 0, w, h); }
  d.layers = [L];
  addDoc(d); resetHistory('新建');
  return d;
}
async function closeDoc(d = doc) {
  if (isDirty(d)) {
    if (doc !== d) switchDoc(d);
    const v = await showDialog({ title: `是否在关闭之前存储对「${d.name}」的更改？`, buttons: [{ label: '取消', value: null }, { label: '不存储', value: 'discard' }, { label: '存储工程', value: 'save', primary: true }] });
    if (!v) return false;
    if (v._btn === 'save' && !(await saveDoc())) return false;
  }
  autosaveForget(d);
  const i = docs.indexOf(d); docs.splice(i, 1);
  if (!docs.length) { doc = null; newDocument(1200, 800, '#ffffff'); }
  else if (doc === d) { doc = null; switchDoc(docs[Math.min(i, docs.length - 1)]); }
  refreshTabs();
  return true;
}
async function closeAllDocs() { for (const d of [...docs]) if (!(await closeDoc(d))) break; }
async function newDocDialog() {
  const presets = { hd: [1920, 1080], uhd: [3840, 2160], web: [1280, 720], sq: [1080, 1080], phone: [1080, 1920], a4: [2480, 3508], icon: [512, 512], banner: [1500, 500] };
  if (internalClip) presets.clip = [internalClip.canvas.width, internalClip.canvas.height];
  const opts = [['custom', '自定义'], ['hd', '全高清 1920×1080'], ['uhd', '4K 3840×2160'], ['web', '网页 1280×720'], ['sq', '方形 1080×1080'], ['phone', '手机竖屏 1080×1920'],
    ['a4', 'A4 300dpi 2480×3508'], ['banner', '横幅 1500×500'], ['icon', '图标 512×512']];
  if (presets.clip) opts.splice(1, 0, ['clip', `剪贴板 ${presets.clip[0]}×${presets.clip[1]}`]);
  const v = await showDialog({
    title: '新建文档', fields: [
      { key: 'name', label: '名称', type: 'text', value: `${I18N.name('未命名')}-${docSeq + 1}` },
      S('preset', '预设', presets.clip ? 'clip' : 'custom', opts),
      { key: 'w', label: '宽度 (px)', type: 'number', min: 1, max: 16000, value: presets.clip ? presets.clip[0] : 1200 },
      { key: 'h', label: '高度 (px)', type: 'number', min: 1, max: 16000, value: presets.clip ? presets.clip[1] : 800 },
      { key: 'dpi', label: '分辨率 (ppi)', type: 'number', min: 1, max: 9600, value: 72 },
      S('bg', '背景内容', 'white', [['white', '白色'], ['transparent', '透明'], ['black', '黑色'], ['bgcolor', '背景色'], ['fgcolor', '前景色']]),
    ],
    onField(key, vals, set) { if (key === 'preset' && presets[vals.preset]) { set('w', presets[vals.preset][0]); set('h', presets[vals.preset][1]); set('dpi', vals.preset === 'a4' ? 300 : 72); } },
  });
  if (!v) return;
  const fill = { white: '#ffffff', transparent: null, black: '#000000', bgcolor: state.bg, fgcolor: state.fg }[v.bg];
  newDocument(clamp(v.w | 0, 1, 16000), clamp(v.h | 0, 1, 16000), fill, v.name || undefined);
  doc.dpi = clamp(+v.dpi || 72, 1, 9600);
}
function loadImage(src) { return new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = src; }); }
async function loadImageFile(f) { const url = URL.createObjectURL(f); try { return await loadImage(url); } finally { URL.revokeObjectURL(url); } }
function openImageAsDoc(img, name) {
  const d = newDocument(img.naturalWidth || img.width, img.naturalHeight || img.height, null, name.replace(/\.[^.]+$/, ''));
  d.layers[0].ctx.drawImage(img, 0, 0); touch(d.layers[0]);
  render(); resetHistory('打开');
}
function importAsLayer(img, name, x, y, withTransform = false) {
  if (tf) commitTransform();
  if (doc.quickMask) exitQuickMask();
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const L = addLayer(name || '置入图像');
  let s = 1;
  if (x === undefined) { s = Math.min(1, doc.w / w, doc.h / h); x = (doc.w - w * s) / 2; y = (doc.h - h * s) / 2; }
  L.ctx.imageSmoothingQuality = 'high'; L.ctx.drawImage(img, x, y, w * s, h * s); touch(L);
  doc.sel = null; render(); pushHistory(name === '粘贴' ? '粘贴' : '置入');
  if (withTransform) { setTool('move'); startTransform(); toast('拖动控制点调整大小，Enter 确认'); }
}
function openFile(mode) {
  fileInput.accept = mode === 'open' ? 'image/*,.pfp' : 'image/*';
  fileInput.multiple = mode === 'open';
  fileInput.onchange = async () => {
    const files = [...fileInput.files]; fileInput.value = '';
    for (const f of files) await handleFile(f, mode);
  };
  fileInput.click();
}
/* handleFile 已移至 io.js */
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function exportDialog(quick) {
  let v = { fmt: 'png', q: 92, scale: 100 };
  if (!quick) {
    v = await showDialog({
      title: '导出为', fields: [S('fmt', '格式', 'png', [['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']]), R('q', '品质', 1, 100, 92, '%'), R('scale', '缩放', 1, 400, 100, '%'),
        { type: 'header', label: `原始尺寸：${doc.w} × ${doc.h} px` }],
    });
    if (!v) return;
  }
  let c = flattenCanvas(v.fmt === 'jpeg' ? '#ffffff' : null);
  if (v.scale !== 100) {
    const s = v.scale / 100, o = makeCanvas(Math.max(1, Math.round(doc.w * s)), Math.max(1, Math.round(doc.h * s))), x = o.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); c = o;
  }
  c.toBlob(b => { download(b, `${doc.name}.${v.fmt === 'jpeg' ? 'jpg' : v.fmt}`); toast('已导出'); }, `image/${v.fmt}`, v.q / 100);
}
/* saveProject 已移至 io.js */
async function loadProject(text, fileName, filePath = null) {
  const data = JSON.parse(text);
  if (data.app !== 'PixelWorks' && data.app !== 'PixelForge') throw new Error('not a project');
  const imgs = await Promise.all(data.layers.map(l => (l.data ? loadImage(l.data) : null)));
  const masks = await Promise.all(data.layers.map(l => (l.mask ? loadImage(l.mask.data) : null)));
  const d = createDoc(data.w, data.h, fileName.replace(/\.pfp$/i, ''));
  d.layers = data.layers.map((l, i) => {
    const L = createLayer(l.name, data.w, data.h); if (imgs[i]) L.ctx.drawImage(imgs[i], 0, 0);
    Object.assign(L, { visible: l.visible, opacity: l.opacity, blend: l.blend, clip: !!l.clip, lockAlpha: !!l.lockAlpha, lockAll: !!l.lockAll, lockPos: !!l.lockPos, fx: l.fx || null, text: l.text || null, shape: l.shape || null });
    if (l.mask) { L.mask = createMask(data.w, data.h); L.mask.ctx.drawImage(masks[i], 0, 0); L.mask.enabled = l.mask.enabled; }
    return L;
  });
  const idMap = {};
  data.layers.forEach((l, i) => {
    const L = d.layers[i]; if (l.id != null) idMap[l.id] = L.id;
    Object.assign(L, { type: l.type || 'layer', collapsed: !!l.collapsed, adj: l.adj || null });
  });
  data.layers.forEach((l, i) => { d.layers[i].parent = l.parent != null ? idMap[l.parent] ?? null : null; });
  d.active = clamp(data.active, 0, d.layers.length - 1); d.guides = data.guides || []; d.layerCounter = d.layers.length; d.dpi = data.dpi || 72;
  d.paths = data.paths || []; d.activePath = -1; d.filePath = filePath;
  d.savedSels = await Promise.all((data.channels || []).map(async ch => { const m = makeCanvas(data.w, data.h); m.getContext('2d').drawImage(await loadImage(ch.data), 0, 0); return { name: ch.name, mask: m }; }));   // Alpha 通道（v2.6）
  addDoc(d); resetHistory('打开工程');
}
function updateTitle() { document.title = `${doc.name}${isDirty(doc) ? ' *' : ''} @ ${Math.round(doc.view.zoom * 100)}% - ${tr('像素工坊')}`; }

/* ================================================================ 编辑命令 */
function fillTarget(t, style, { alpha = 1, mode = 'source-over', keep = false, label = '填充' } = {}) {
  const f = scratch('fill-t'), fx = f.getContext('2d');
  if (t.kind !== 'layer') {
    const lum = typeof style === 'string' ? luminance(style) : 1;
    fx.fillStyle = `rgba(255,255,255,${lum})`; fx.fillRect(0, 0, doc.w, doc.h);
    replaceInSel(t.ctx, cloneCanvas(t.canvas), f);
  } else {
    fx.fillStyle = typeof style === 'string' ? style : fx.createPattern(style, 'repeat'); fx.fillRect(0, 0, doc.w, doc.h); maskBySel(f);
    t.ctx.save(); t.ctx.globalAlpha = alpha; t.ctx.globalCompositeOperation = keep || t.L.lockAlpha ? 'source-atop' : mode; t.ctx.drawImage(f, 0, 0); t.ctx.restore();
  }
  touchTarget(t); render(); if (t.kind !== 'qm') pushHistory(label);
}
function quickFill(color, label) { const t = prepareEdit(); if (t) fillTarget(t, color, { label }); }
function clearPixels(label = '清除') {
  const t = prepareEdit(); if (!t) return;
  if (t.kind !== 'layer') return fillTarget(t, '#000000', { label });
  if (t.L.lockAlpha) return fillTarget(t, state.bg, { label });
  t.ctx.save();
  if (doc.sel) { t.ctx.globalCompositeOperation = 'destination-out'; t.ctx.drawImage(doc.sel.mask, 0, 0); } else t.ctx.clearRect(0, 0, doc.w, doc.h);
  t.ctx.restore(); touchTarget(t); render(); pushHistory(label);
}
async function fillDialog() {
  const t = prepareEdit(); if (!t) return;
  const v = await showDialog({
    title: '填充', fields: [
      S('src', '内容', doc.sel ? 'content' : 'fg', [['content', '内容识别'], ['fg', '前景色'], ['bg', '背景色'], ['color', '颜色…'], ['black', '黑色'], ['gray', '50% 灰色'], ['white', '白色'], ['pattern', '图案']]),
      C('color', '颜色', state.fg), S('mode', '模式', 'source-over', BLENDS), R('op', '不透明度', 1, 100, 100, '%'), K('keep', '保留透明区域', false)],
  });
  if (!v) return;
  if (v.src === 'content') return contentAwareFill();
  if (v.src === 'pattern' && !patternCanvas) { toast('请先使用「编辑 > 定义图案」'); return; }
  const style = v.src === 'pattern' ? patternCanvas : { fg: state.fg, bg: state.bg, color: v.color, black: '#000000', gray: '#808080', white: '#ffffff' }[v.src];
  fillTarget(t, style, { alpha: v.op / 100, mode: v.mode, keep: v.keep, label: '填充' });
}
async function strokeDialog() {
  if (!doc.sel) { toast('请先建立选区'); return; }
  const t = prepareEdit(); if (!t || t.kind === 'qm') return;
  const v = await showDialog({
    title: '描边', fields: [R('w', '宽度', 1, 250, 4, 'px'), C('color', '颜色', state.fg),
      S('pos', '位置', 'center', [['inside', '内部'], ['center', '居中'], ['outside', '居外']]), S('mode', '模式', 'source-over', BLENDS), R('op', '不透明度', 1, 100, 100, '%')],
  });
  if (!v) return;
  const ring = strokeRing(doc.sel.mask, v.w, v.pos, t.kind === 'layer' ? v.color : '#ffffff');
  t.ctx.save(); t.ctx.globalAlpha = v.op / 100;
  t.ctx.globalCompositeOperation = t.kind === 'layer' ? (t.L.lockAlpha ? 'source-atop' : v.mode) : luminance(v.color) >= 0.5 ? 'source-over' : 'destination-out';
  t.ctx.drawImage(ring, 0, 0); t.ctx.restore();
  touchTarget(t); render(); pushHistory('描边');
}
async function fadeDialog() {
  const H = doc.hist;
  if (H.index < 1) { toast('没有可渐隐的操作'); return; }
  const cur = H.list[H.index], prev = H.list[H.index - 1], L = activeLayer();
  const a = prev.layers.find(l => l.id === L.id), b = cur.layers.find(l => l.id === L.id);
  if (cur.w !== prev.w || cur.h !== prev.h || !a || !b || a.data === b.data) { toast('上一步操作无法渐隐'); return; }
  const pc = makeCanvas(doc.w, doc.h), nc = makeCanvas(doc.w, doc.h);
  pc.getContext('2d').putImageData(a.data, 0, 0); nc.getContext('2d').putImageData(b.data, 0, 0);
  const apply = v => {
    const c = L.ctx; c.save(); c.clearRect(0, 0, doc.w, doc.h);
    if (v.mode === 'source-over') { c.globalAlpha = 1 - v.op / 100; c.drawImage(pc, 0, 0); c.globalCompositeOperation = 'lighter'; c.globalAlpha = v.op / 100; c.drawImage(nc, 0, 0); }
    else { c.drawImage(pc, 0, 0); c.globalAlpha = v.op / 100; c.globalCompositeOperation = v.mode; c.drawImage(nc, 0, 0); }
    c.restore(); touch(L); requestRender();
  };
  const v = await showDialog({ title: `渐隐「${cur.label}」`, fields: [R('op', '不透明度', 0, 100, 100, '%'), S('mode', '模式', 'source-over', BLENDS)], onChange: apply });
  if (v) { apply(v); render(); pushHistory('渐隐 ' + cur.label); }
  else { L.ctx.clearRect(0, 0, doc.w, doc.h); L.ctx.drawImage(nc, 0, 0); touch(L); render(); }
}
function definePattern() {
  const b = selBounds(); if (b.w < 1 || b.h < 1) return;
  if (b.w > 2048 || b.h > 2048) { toast('图案尺寸过大（最大 2048）'); return; }
  const c = makeCanvas(b.w, b.h); c.getContext('2d').drawImage(maskBySel(flattenCanvas()), -b.x, -b.y);
  patternCanvas = c; toast(`已定义图案 ${b.w}×${b.h}`); renderOptions();
}
async function copySel(cut, merged) {
  const t = editTarget();
  if (t.kind === 'qm') return;
  const src = merged ? flattenCanvas() : t.canvas, b = selBounds();
  if (b.w < 1 || b.h < 1) return;
  const c = makeCanvas(b.w, b.h); c.getContext('2d').drawImage(maskBySel(cloneCanvas(src)), -b.x, -b.y);
  internalClip = { canvas: c, x: b.x, y: b.y, size: -1 };
  try {
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    internalClip.size = blob.size;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  } catch (e) { /* 系统剪贴板不可用时仅用内部剪贴板 */ }
  if (cut && !merged) clearPixels('剪切'); else toast(merged ? '已合并拷贝' : '已拷贝');
}
async function readClipboardImage() {
  try {
    for (const it of await navigator.clipboard.read()) {
      const type = it.types.find(t => t.startsWith('image/'));
      if (type) return await it.getType(type);
    }
  } catch (e) { /* ignore */ }
  return null;
}
async function paste(inPlace) {
  const blob = await readClipboardImage();
  if (blob && !(internalClip && blob.size === internalClip.size)) { importAsLayer(await loadImageFile(blob), '粘贴'); return; }
  if (internalClip) {
    const c = internalClip.canvas;
    const x = inPlace || doc.sel || (internalClip.x + c.width <= doc.w && internalClip.y + c.height <= doc.h) ? internalClip.x : Math.round((doc.w - c.width) / 2);
    const y = x === internalClip.x ? internalClip.y : Math.round((doc.h - c.height) / 2);
    importAsLayer(c, '粘贴', x, y);
  } else toast('剪贴板中没有图像');
}
async function newFromClipboard() {
  const blob = await readClipboardImage();
  if (blob) return openImageAsDoc(await loadImageFile(blob), '剪贴板');
  if (internalClip) return openImageAsDoc(internalClip.canvas, '剪贴板');
  toast('剪贴板中没有图像');
}

/* ================================================================ 图像命令 */
function transformDoc(newW, newH, drawFn, label) {
  if (tf) commitTransform();
  if (doc.quickMask) exitQuickMask();
  newW = Math.max(1, Math.round(newW)); newH = Math.max(1, Math.round(newH));
  for (const L of doc.layers) {
    const c = makeCanvas(newW, newH), x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    drawFn(x, L.canvas); L.canvas = c; L.ctx = x;
    if (L.mask) { const m = makeCanvas(newW, newH), mx = m.getContext('2d'); mx.imageSmoothingQuality = 'high'; drawFn(mx, L.mask.canvas); L.mask.canvas = m; L.mask.ctx = mx; }
    if (L.text) L.text = null;
    if (L.shape) L.shape = null;
    L._cache = null; touch(L);
  }
  // Alpha 通道（存储的选区）跟着一起变换；换成新画布而不是原地修改，历史记录里的旧版本才不受影响
  doc.savedSels = (doc.savedSels || []).map(a => { const m = makeCanvas(newW, newH), mx = m.getContext('2d'); mx.imageSmoothingQuality = 'high'; drawFn(mx, a.mask); return { name: a.name, mask: m }; });
  doc.w = newW; doc.h = newH; doc.sel = null; doc.lastSel = null; cropState = null;
  onDocResized(); render(); pushHistory(label);
}
const flipCanvasH = () => transformDoc(doc.w, doc.h, (c, s) => { c.translate(s.width, 0); c.scale(-1, 1); c.drawImage(s, 0, 0); }, '水平翻转画布');
const flipCanvasV = () => transformDoc(doc.w, doc.h, (c, s) => { c.translate(0, s.height); c.scale(1, -1); c.drawImage(s, 0, 0); }, '垂直翻转画布');
function rotateCanvas(deg, label) {
  const a = deg * DEG, w = doc.w, h = doc.h, cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
  const nw = Math.round(w * cs + h * sn), nh = Math.round(w * sn + h * cs);
  transformDoc(nw, nh, (c, s) => { c.translate(nw / 2, nh / 2); c.rotate(a); c.drawImage(s, -w / 2, -h / 2); }, label || `旋转画布 ${deg}°`);
  fitView(1);
}
async function rotateArbitrary() {
  const v = await showDialog({ title: '旋转画布', fields: [R('a', '角度', -360, 360, 15, '°', 0.1), S('dir', '方向', 'cw', [['cw', '顺时针'], ['ccw', '逆时针']])] });
  if (v) rotateCanvas(v.dir === 'cw' ? v.a : -v.a);
}
/* 图像大小对话框在 basics.js（支持厘米/英寸和分辨率） */
async function canvasSizeDialog() {
  const v = await showDialog({
    title: '画布大小', fields: [
      { key: 'w', label: '宽度 (px)', type: 'number', min: 1, max: 16000, value: doc.w }, { key: 'h', label: '高度 (px)', type: 'number', min: 1, max: 16000, value: doc.h },
      K('rel', '相对', false),
      S('anchor', '定位', 'c', [['tl', '左上'], ['t', '上'], ['tr', '右上'], ['l', '左'], ['c', '居中'], ['r', '右'], ['bl', '左下'], ['b', '下'], ['br', '右下']]),
      S('ext', '扩展颜色', 'none', [['none', '透明'], ['bg', '背景色'], ['fg', '前景色'], ['white', '白色'], ['black', '黑色']])],
  });
  if (!v) return;
  const w = clamp((v.rel ? doc.w + v.w : v.w) | 0, 1, 16000), h = clamp((v.rel ? doc.h + v.h : v.h) | 0, 1, 16000);
  const ax = v.anchor.includes('l') ? 0 : v.anchor.includes('r') ? 1 : 0.5, ay = v.anchor.includes('t') ? 0 : v.anchor.includes('b') ? 1 : 0.5;
  const dx = Math.round((w - doc.w) * ax), dy = Math.round((h - doc.h) * ay), ow = doc.w, oh = doc.h;
  const ext = { none: null, bg: state.bg, fg: state.fg, white: '#ffffff', black: '#000000' }[v.ext], bottom = doc.layers[0];
  transformDoc(w, h, (c, s) => {
    if (ext && s === bottom.canvas) { c.fillStyle = ext; c.fillRect(0, 0, w, h); c.clearRect(dx, dy, ow, oh); }
    c.drawImage(s, dx, dy);
  }, '画布大小');
  doc.guides.forEach(g => { g.pos += g.axis === 'v' ? dx : dy; });
  fitView(1);
}
function cropToSelection() {
  if (!doc.sel) { toast('请先建立选区'); return; }
  const b = selBounds();
  transformDoc(b.w, b.h, (c, s) => c.drawImage(s, -b.x, -b.y), '裁剪');
  fitView(1);
}
async function trimDialog() {
  const v = await showDialog({ title: '裁切', fields: [S('by', '基于', 'transparent', [['transparent', '透明像素'], ['tl', '左上角像素颜色'], ['br', '右下角像素颜色']])] });
  if (!v) return;
  const f = flattenCanvas(), d = f.getContext('2d').getImageData(0, 0, doc.w, doc.h).data;
  const ref = v.by === 'tl' ? 0 : (doc.w * doc.h - 1) * 4;
  const keep = i => v.by === 'transparent' ? d[i + 3] > 0 : Math.abs(d[i] - d[ref]) + Math.abs(d[i + 1] - d[ref + 1]) + Math.abs(d[i + 2] - d[ref + 2]) + Math.abs(d[i + 3] - d[ref + 3]) > 6;
  let x1 = doc.w, y1 = doc.h, x2 = -1, y2 = -1;
  for (let y = 0; y < doc.h; y++) for (let x = 0; x < doc.w; x++) if (keep((y * doc.w + x) * 4)) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; y2 = y; }
  if (x2 < 0) { toast('没有可保留的像素'); return; }
  transformDoc(x2 - x1 + 1, y2 - y1 + 1, (c, s) => c.drawImage(s, -x1, -y1), '裁切');
  fitView(1);
}
function duplicateDoc() {
  if (tf) commitTransform();
  const src = doc, d = createDoc(src.w, src.h, src.name + ' 拷贝');
  d.layers = src.layers.map(L => layerFromSnap(snapLayer(L), src.w, src.h));
  const idMap = {};
  d.layers.forEach(L => { idMap[L.id] = layerIdSeq; L.id = layerIdSeq++; });
  d.layers.forEach(L => { if (L.parent != null) L.parent = idMap[L.parent] ?? null; });
  d.active = src.active; d.guides = src.guides.map(g => ({ ...g })); d.layerCounter = src.layerCounter; d.dpi = src.dpi;
  d.paths = structuredClone(src.paths); d.activePath = src.activePath;
  d.savedSels = (src.savedSels || []).map(s => ({ name: s.name, mask: cloneCanvas(s.mask) }));
  addDoc(d); resetHistory('复制');
}

/* ================================================================ 图层命令 */
function cloneLayer(s, name) {
  const L = createLayer(name);
  L.ctx.drawImage(s.canvas, 0, 0);
  Object.assign(L, { opacity: s.opacity, blend: s.blend, visible: s.visible, clip: s.clip, lockAlpha: s.lockAlpha, lockPos: !!s.lockPos, fx: s.fx ? structuredClone(s.fx) : null, text: s.text ? { ...s.text } : null, shape: s.shape ? { ...s.shape } : null,
    type: s.type, parent: s.parent, collapsed: s.collapsed, adj: s.adj ? structuredClone(s.adj) : null });
  if (s.mask) { L.mask = createMask(doc.w, doc.h); L.mask.ctx.drawImage(s.mask.canvas, 0, 0); L.mask.enabled = s.mask.enabled; }
  return L;
}
const LayerOps = {
  newLayer() { if (tf) commitTransform(); addLayer(); render(); pushHistory('新建图层'); },
  async newLayerDialog() {
    const v = await showDialog({ title: '新建图层', fields: [{ key: 'name', label: '名称', type: 'text', value: `${I18N.name('图层')} ${doc.layerCounter + 1}` }, S('mode', '模式', 'source-over', BLENDS), R('op', '不透明度', 0, 100, 100, '%'), K('clip', '使用前一图层创建剪贴蒙版', false)] });
    if (!v) return;
    doc.layerCounter++; const L = insertLayer(createLayer(v.name || nextLayerName()));
    Object.assign(L, { blend: v.mode, opacity: v.op / 100, clip: v.clip }); render(); pushHistory('新建图层');
  },
  viaCopy(cut) {
    const t = prepareEdit(); if (!t || t.kind === 'qm') return;
    const L0 = activeLayer();
    if (!doc.sel) { if (!cut) LayerOps.dupLayer(); return; }
    const c = maskBySel(cloneCanvas(L0.canvas));
    if (cut) { L0.ctx.save(); L0.ctx.globalCompositeOperation = 'destination-out'; L0.ctx.drawImage(doc.sel.mask, 0, 0); L0.ctx.restore(); touch(L0); }
    addLayer(undefined, c); render(); pushHistory(cut ? '通过剪切的图层' : '通过拷贝的图层');
  },
  dupLayer() {
    if (multiSelected()) return duplicateSelectedLayers();
    if (tf) commitTransform();
    const s = activeLayer();
    if (s.type !== 'group') { const L = cloneLayer(s, s.name + ' 拷贝'); doc.layers.splice(doc.active + 1, 0, L); doc.active++; doc.editMask = false; render(); pushHistory('复制图层'); return; }
    const items = [s, ...descendantsOf(s)].sort((a, b) => doc.layers.indexOf(a) - doc.layers.indexOf(b));
    const map = {}, clones = items.map(o => { const c = cloneLayer(o, o === s ? o.name + ' 拷贝' : o.name); map[o.id] = c.id; return c; });
    clones.forEach((c, k) => { if (items[k] !== s && c.parent != null && map[c.parent] != null) c.parent = map[c.parent]; });
    const at = Math.max(...items.map(o => doc.layers.indexOf(o))) + 1;
    doc.layers.splice(at, 0, ...clones); doc.active = doc.layers.indexOf(clones[items.indexOf(s)]); doc.editMask = false;
    render(); pushHistory('复制图层组');
  },
  delLayer() {
    if (multiSelected()) return deleteSelectedLayers();
    const L = activeLayer(), gone = new Set([L, ...(L.type === 'group' ? descendantsOf(L) : [])]);
    if (!doc.layers.some(l => !gone.has(l))) { toast('至少需要保留一个图层'); return; }
    if (tf) cancelTransform();
    const oldIdx = doc.layers.indexOf(L), belowKeep = doc.layers.slice(0, oldIdx).filter(l => !gone.has(l)).pop();
    doc.layers = doc.layers.filter(l => !gone.has(l));
    doc.active = belowKeep ? doc.layers.indexOf(belowKeep) : 0; doc.editMask = false;
    render(); pushHistory(L.type === 'group' ? '删除图层组' : '删除图层');
  },
  sibMove(where, label) {
    const L = activeLayer(), sibs = doc.layers.filter(l => (l.parent ?? null) === (L.parent ?? null)), k = sibs.indexOf(L);
    const T = where === 'up' ? sibs[k + 1] : where === 'down' ? sibs[k - 1] : where === 'front' ? (k < sibs.length - 1 ? sibs[sibs.length - 1] : null) : (k > 0 ? sibs[0] : null);
    if (!T) return;
    dropLayer(doc.active, doc.layers.indexOf(T), where === 'up' || where === 'front' ? 'above' : 'below', label);
  },
  layerUp() { LayerOps.sibMove('up', '前移一层'); },
  layerDown() { LayerOps.sibMove('down', '后移一层'); },
  toFront() { LayerOps.sibMove('front', '置为顶层'); },
  toBack() { LayerOps.sibMove('back', '置为底层'); },
  mergeDown() {
    if (multiSelected()) return mergeSelectedLayers();
    const L = activeLayer(), sibs = doc.layers.filter(l => (l.parent ?? null) === (L.parent ?? null)), below = sibs[sibs.indexOf(L) - 1];
    if (!below) { toast('下方没有图层可合并'); return; }
    if (L.type === 'group' || below.type !== 'layer') { toast('只能向下合并到普通像素图层'); return; }
    if (tf) commitTransform();
    const base = bakedLayerCanvas(below);
    below.ctx.clearRect(0, 0, doc.w, doc.h); below.ctx.drawImage(base, 0, 0);
    if (L.visible && L.type === 'adjust') {
      const res = adjDef(L.adj.type).makeEffect(L.adj.vals)(cloneCanvas(base)), k = makeCanvas(doc.w, doc.h), kx = k.getContext('2d');
      if (L.mask && L.mask.enabled) kx.drawImage(L.mask.canvas, 0, 0); else { kx.fillStyle = '#fff'; kx.fillRect(0, 0, doc.w, doc.h); }
      const rx = res.getContext('2d'); rx.globalCompositeOperation = 'destination-in'; rx.drawImage(k, 0, 0);
      const c = below.ctx; c.save(); c.globalAlpha = L.opacity; c.globalCompositeOperation = 'destination-out'; c.drawImage(k, 0, 0);
      c.globalCompositeOperation = 'lighter'; c.drawImage(res, 0, 0); c.restore();
    } else if (L.visible) {
      const topPx = bakedLayerCanvas(L);
      below.ctx.save(); below.ctx.globalAlpha = L.opacity; below.ctx.globalCompositeOperation = L.clip ? 'source-atop' : L.blend; below.ctx.drawImage(topPx, 0, 0); below.ctx.restore();
    }
    below.mask = null; below.fx = null; below.text = null; below.shape = null; touch(below);
    doc.layers.splice(doc.layers.indexOf(L), 1); doc.active = doc.layers.indexOf(below); doc.editMask = false;
    render(); pushHistory('向下合并');
  },
  mergeVisible() {
    if (tf) commitTransform();
    const vis = doc.layers.filter(l => l.visible && !ancestorsHidden(l));
    if (vis.filter(l => l.type !== 'group').length < 2) return;
    const L = createLayer('合并图层'); L.ctx.drawImage(flattenCanvas(), 0, 0);
    doc.layers = doc.layers.filter(l => !vis.includes(l)); fixParents();
    doc.layers.push(L); doc.active = doc.layers.length - 1; doc.editMask = false;
    render(); pushHistory('合并可见图层');
  },
  newGroup() {
    if (tf) commitTransform();
    const G = createLayer(nextLayerName('组')); G.type = 'group';
    insertLayer(G); render(); pushHistory('新建组');
  },
  groupLayers() {
    if (multiSelected()) return groupSelectedLayers();
    if (tf) commitTransform();
    const L = activeLayer(), G = createLayer(nextLayerName('组')); G.type = 'group'; G.parent = L.parent ?? null;
    insertLayer(G, doc.layers.indexOf(L) + 1, false); L.parent = G.id;
    render(); pushHistory('图层编组');
  },
  ungroup() {
    const A = activeLayer(), G = A.type === 'group' ? A : doc.layers.find(l => l.id === A.parent);
    if (!G) { toast('当前图层不在组中'); return; }
    for (const c of childrenOf(doc.layers, G.id)) c.parent = G.parent ?? null;
    const gi = doc.layers.indexOf(G); doc.layers.splice(gi, 1);
    doc.active = clamp(A === G ? gi - 1 : doc.layers.indexOf(A), 0, doc.layers.length - 1);
    render(); pushHistory('取消图层编组');
  },
  toggleCollapse(G) { G.collapsed = !G.collapsed; refreshLayers(); },
  flatten() {
    if (tf) commitTransform();
    const L = createLayer(I18N.name('背景')); L.ctx.drawImage(flattenCanvas('#ffffff'), 0, 0);
    doc.layers = [L]; doc.active = 0; doc.editMask = false; render(); pushHistory('拼合图像');
  },
  stampVisible() { const L = createLayer('盖印图层'); L.ctx.drawImage(flattenCanvas(), 0, 0); doc.layers.push(L); doc.active = doc.layers.length - 1; doc.editMask = false; render(); pushHistory('盖印可见图层'); },
  async rename() {
    const L = activeLayer();
    const v = await showDialog({ title: '图层属性', fields: [{ key: 'name', label: '名称', type: 'text', value: L.name }] });
    if (v && v.name.trim()) { L.name = v.name.trim(); pushHistory('重命名图层'); }
  },
  toggleClip() { const L = activeLayer(); if (doc.active === 0 && !L.clip) { toast('最底层无法创建剪贴蒙版'); return; } L.clip = !L.clip; render(); pushHistory(L.clip ? '创建剪贴蒙版' : '释放剪贴蒙版'); },
  lockAlpha() { const L = activeLayer(); L.lockAlpha = !L.lockAlpha; pushHistory(L.lockAlpha ? '锁定透明像素' : '解锁透明像素'); },
  lockAll() { const L = activeLayer(); L.lockAll = !L.lockAll; pushHistory(L.lockAll ? '锁定图层' : '解锁图层'); },
  lockPos() { const L = activeLayer(); L.lockPos = !L.lockPos; pushHistory(L.lockPos ? '锁定位置' : '解锁位置'); },
  rasterize() {
    const L = activeLayer();
    if (L.text) { rasterizeText(L, true); pushHistory('栅格化文字'); return; }
    if (L.shape) { rasterizeText(L, true); refreshLayers(); pushHistory('栅格化形状'); return; }
    if (fxActive(L.fx)) return LayerOps.rasterizeStyle();
    toast('当前图层不需要栅格化');
  },
  rasterizeStyle() {
    const L = activeLayer(); if (!fxActive(L.fx)) { toast('当前图层没有图层样式'); return; }
    rasterizeText(L, true);
    const c = makeCanvas(doc.w, doc.h); renderFx(c.getContext('2d'), L.canvas, L.fx);
    L.ctx.clearRect(0, 0, doc.w, doc.h); L.ctx.drawImage(c, 0, 0); L.fx = null; touch(L); render(); pushHistory('栅格化图层样式');
  },
  addMask(kind) {
    const L = activeLayer(); if (L.mask) { doc.editMask = true; refreshLayers(); toast('该图层已有蒙版'); return; }
    if (!kind) kind = doc.sel ? 'selection' : 'reveal';
    L.mask = createMask(doc.w, doc.h, kind === 'reveal' || kind === 'hideSelection');
    if (kind === 'selection' && doc.sel) L.mask.ctx.drawImage(doc.sel.mask, 0, 0);
    if (kind === 'hideSelection' && doc.sel) { L.mask.ctx.globalCompositeOperation = 'destination-out'; L.mask.ctx.drawImage(doc.sel.mask, 0, 0); L.mask.ctx.globalCompositeOperation = 'source-over'; }
    if (doc.sel && (kind === 'selection' || kind === 'hideSelection')) { doc.lastSel = doc.sel.mask; doc.sel = null; }
    doc.editMask = true; touch(L); render(); pushHistory('添加图层蒙版');
  },
  applyMask() {
    const L = activeLayer(); if (!L.mask) return;
    rasterizeText(L, true);
    if (L.mask.enabled) { L.ctx.save(); L.ctx.globalCompositeOperation = 'destination-in'; L.ctx.drawImage(L.mask.canvas, 0, 0); L.ctx.restore(); }
    L.mask = null; doc.editMask = false; touch(L); render(); pushHistory('应用图层蒙版');
  },
  deleteMask() { const L = activeLayer(); if (!L.mask) return; L.mask = null; doc.editMask = false; touch(L); render(); pushHistory('删除图层蒙版'); },
  toggleMask() { const L = activeLayer(); if (!L.mask) return; L.mask.enabled = !L.mask.enabled; touch(L); render(); pushHistory(L.mask.enabled ? '启用图层蒙版' : '停用图层蒙版'); },
  maskToSelection() { const L = activeLayer(); if (L.mask) setSel(cloneCanvas(L.mask.canvas)); },
  copyStyle() { const L = activeLayer(); if (!fxActive(L.fx)) { toast('当前图层没有图层样式'); return; } LayerOps._style = structuredClone(L.fx); toast('已拷贝图层样式'); },
  pasteStyle() { if (!LayerOps._style) { toast('没有可粘贴的样式'); return; } activeLayer().fx = structuredClone(LayerOps._style); render(); pushHistory('粘贴图层样式'); },
  clearStyle() { const L = activeLayer(); if (!L.fx) return; L.fx = null; render(); pushHistory('清除图层样式'); },
  fillLayer(kind) {
    if (kind === 'pattern' && !patternCanvas) { toast('请先使用「编辑 > 定义图案」'); return; }
    const L = createLayer({ solid: '颜色填充', gradient: '渐变填充', pattern: '图案填充' }[kind] + ' ' + (++doc.layerCounter)), x = L.ctx;
    if (kind === 'solid') x.fillStyle = state.fg;
    else if (kind === 'gradient') { const g = x.createLinearGradient(0, 0, 0, doc.h); g.addColorStop(0, state.fg); g.addColorStop(1, state.bg); x.fillStyle = g; }
    else x.fillStyle = x.createPattern(patternCanvas, 'repeat');
    x.fillRect(0, 0, doc.w, doc.h);
    if (doc.sel) { L.mask = createMask(doc.w, doc.h); L.mask.ctx.drawImage(doc.sel.mask, 0, 0); doc.lastSel = doc.sel.mask; doc.sel = null; }
    insertLayer(L); render(); pushHistory('新建填充图层');
  },
  align(kind) { alignLayers(kind); },
  loadAlpha(L = activeLayer()) { setSel(layerAlphaMask(L)); },
};
async function layerStyleDialog() {
  const L = activeLayer(), before = L.fx ? structuredClone(L.fx) : null;
  const fx = {}; for (const k of Object.keys(FX_DEFAULTS)) fx[k] = { ...FX_DEFAULTS[k], ...(before && before[k]) };
  const SECTIONS = {
    shadow: ['投影', f => [C('color', '颜色', f.color), R('opacity', '不透明度', 0, 100, f.opacity, '%'), R('angle', '角度', -180, 180, f.angle, '°'), R('distance', '距离', 0, 200, f.distance, 'px'), R('size', '大小', 0, 150, f.size, 'px')]],
    outerGlow: ['外发光', f => [C('color', '颜色', f.color), R('opacity', '不透明度', 0, 100, f.opacity, '%'), R('size', '大小', 0, 150, f.size, 'px')]],
    innerShadow: ['内阴影', f => [C('color', '颜色', f.color), R('opacity', '不透明度', 0, 100, f.opacity, '%'), R('angle', '角度', -180, 180, f.angle, '°'), R('distance', '距离', 0, 200, f.distance, 'px'), R('size', '大小', 0, 150, f.size, 'px')]],
    innerGlow: ['内发光', f => [C('color', '颜色', f.color), R('opacity', '不透明度', 0, 100, f.opacity, '%'), R('size', '大小', 0, 150, f.size, 'px')]],
    colorOverlay: ['颜色叠加', f => [C('color', '颜色', f.color), R('opacity', '不透明度', 0, 100, f.opacity, '%')]],
    gradientOverlay: ['渐变叠加', f => [C('color1', '起始颜色', f.color1), C('color2', '结束颜色', f.color2), R('angle', '角度', -180, 180, f.angle, '°'), R('opacity', '不透明度', 0, 100, f.opacity, '%')]],
    stroke: ['描边', f => [C('color', '颜色', f.color), R('size', '大小', 1, 100, f.size, 'px'), S('position', '位置', f.position, [['outside', '外部'], ['inside', '内部'], ['center', '居中']]), R('opacity', '不透明度', 0, 100, f.opacity, '%')]],
  };
  const fields = [];
  for (const [k, [title, mk]] of Object.entries(SECTIONS)) {
    fields.push({ type: 'header', key: `${k}.on`, label: title, value: fx[k].on });
    for (const f of mk(fx[k])) fields.push({ ...f, key: `${k}.${f.key}` });
  }
  const toFx = vals => { const o = structuredClone(fx); for (const [key, val] of Object.entries(vals)) { const [s, p] = key.split('.'); if (o[s]) o[s][p] = val; } return o; };
  const v = await showDialog({
    title: `图层样式 —「${L.name}」`, wide: true, fields,
    onField(key, vals, set) { const [s, p] = key.split('.'); if (p !== 'on' && !vals[`${s}.on`]) set(`${s}.on`, true); },
    onChange: vals => { L.fx = toFx(vals); requestRender(); },
  });
  if (v) { const o = toFx(v); L.fx = fxActive(o) ? o : null; render(); pushHistory('图层样式'); }
  else { L.fx = before; render(); }
}

/* ================================================================ 选择命令 */
async function modifySel(kind) {
  if (!doc.sel) { toast('当前没有选区'); return; }
  const T = { border: ['边界选区', '宽度', 10], smooth: ['平滑选区', '取样半径', 5], expand: ['扩展选区', '扩展量', 5], contract: ['收缩选区', '收缩量', 5], feather: ['羽化选区', '羽化半径', 10] }[kind];
  const v = await showDialog({ title: T[0], fields: [R('r', T[1], 1, 200, T[2], 'px')] });
  if (!v) return;
  const m = doc.sel.mask; let out;
  if (kind === 'expand') out = dilate(m, v.r);
  else if (kind === 'contract') out = erode(m, v.r);
  else if (kind === 'feather') out = featherMask(m, v.r);
  else if (kind === 'smooth') out = thresholdAlpha(featherMask(m, v.r));
  else { out = dilate(m, v.r / 2); subtract(out, erode(m, v.r / 2)); }
  setSel(out);
}
async function colorRangeDialog() {
  const v = await showDialog({
    title: '色彩范围', fields: [S('what', '选择', 'color', [['color', '取样颜色'], ['high', '高光'], ['mid', '中间调'], ['shadow', '阴影'], ['skin', '肤色']]),
      C('color', '取样颜色', state.fg), R('fuzz', '颜色容差', 0, 200, 40), K('all', '对所有图层取样', true), S('mode', '选区', 'new', [['new', '新选区'], ['add', '添加到选区'], ['sub', '从选区减去'], ['int', '与选区交叉']])],
  });
  if (!v) return;
  const src = v.all ? flattenCanvas() : activeLayer().canvas, img = src.getContext('2d').getImageData(0, 0, doc.w, doc.h), d = img.data, [cr, cg, cb] = hexToRgb(v.color);
  const out = new ImageData(doc.w, doc.h), od = out.data, fz = Math.max(1, v.fuzz);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2], l = (0.299 * r + 0.587 * g + 0.114 * b) / 255; let a = 0;
    if (v.what === 'color') { const dist = Math.hypot(r - cr, g - cg, b - cb); a = dist <= fz * 0.5 ? 1 : dist >= fz * 1.5 ? 0 : 1 - (dist - fz * 0.5) / fz; }
    else if (v.what === 'high') a = clamp((l - 0.6) / 0.2, 0, 1);
    else if (v.what === 'shadow') a = clamp((0.4 - l) / 0.2, 0, 1);
    else if (v.what === 'mid') a = clamp(1 - Math.abs(l - 0.5) * 4, 0, 1);
    else { const [h, s] = rgbToHsl(r, g, b); a = (h <= 50 || h >= 345) && s > 0.15 && s < 0.75 && l > 0.2 && l < 0.92 ? 1 : 0; }
    od[i] = od[i + 1] = od[i + 2] = 255; od[i + 3] = a * 255;
  }
  const c = makeCanvas(doc.w, doc.h); c.getContext('2d').putImageData(out, 0, 0);
  applySelMask(c, v.mode);
  if (!doc.sel) toast('没有像素被选中');
}
async function saveSelectionDialog() {
  if (!doc.sel) { toast('当前没有选区'); return; }
  const v = await showDialog({ title: '存储选区', fields: [{ key: 'name', label: '名称', type: 'text', value: `Alpha ${doc.savedSels.length + 1}` }] });
  if (v) { doc.savedSels.push({ name: v.name || 'Alpha', mask: cloneCanvas(doc.sel.mask) }); toast('选区已存储'); pushHistory('存储选区'); refreshChannels(); }
}
async function loadSelectionDialog() {
  if (!doc.savedSels.length) { toast('没有已存储的选区'); return; }
  const v = await showDialog({
    title: '载入选区', fields: [S('i', '通道', '0', doc.savedSels.map((s, i) => [String(i), s.name])), K('inv', '反相', false),
      S('mode', '操作', 'new', [['new', '新建选区'], ['add', '添加到选区'], ['sub', '从选区中减去'], ['int', '与选区交叉']])],
  });
  if (!v) return;
  let m = doc.savedSels[+v.i].mask; if (v.inv) m = invertAlpha(m);
  applySelMask(cloneCanvas(m), v.mode);
}
function toggleQuickMask() { if (doc.quickMask) exitQuickMask(); else enterQuickMask(); }
function enterQuickMask() {
  if (tf) commitTransform();
  const c = makeCanvas(doc.w, doc.h), x = c.getContext('2d');
  if (doc.sel) x.drawImage(doc.sel.mask, 0, 0); else { x.fillStyle = '#fff'; x.fillRect(0, 0, doc.w, doc.h); }
  doc.quickMask = { canvas: c, ctx: x, rev: 1 };
  updateQMButton(); renderOptions(); drawOverlay(); updateStatus();
  toast('快速蒙版：黑色绘画 = 取消选择，白色绘画 = 选择；按 Q 退出');
}
function exitQuickMask() {
  const m = doc.quickMask.canvas; doc.quickMask = null;
  setSel(m); updateQMButton(); renderOptions(); render();
}
function updateQMButton() { const b = $('#quickMaskBtn'); if (b && doc) b.classList.toggle('active', !!doc.quickMask); }

/* ================================================================ 视图命令 */
function toggleState(k, label) { state[k] = !state[k]; drawOverlay(); savePrefs(); if (label) toast(`${label}：${state[k] ? '开' : '关'}`); }
async function newGuideDialog() {
  const v = await showDialog({ title: '新建参考线', fields: [S('axis', '取向', 'h', [['h', '水平'], ['v', '垂直']]), { key: 'pos', label: '位置 (px)', type: 'number', value: 0 }] });
  if (v) { doc.guides.push({ axis: v.axis, pos: +v.pos }); state.showGuides = true; drawOverlay(); }
}
async function gridDialog() {
  const v = await showDialog({ title: '网格设置', fields: [R('s', '网格间距', 2, 1000, state.gridSize, 'px')] });
  if (v) { state.gridSize = v.s; state.showGrid = true; drawOverlay(); savePrefs(); }
}

/* ================================================================ 菜单 */
const T = (fn, label) => () => quickTransform(fn, label);
const MENUS = () => [
  ['文件', [
    ['新建…', 'Ctrl+N', newDocDialog], ['从剪贴板新建', '', newFromClipboard], ['打开…', 'Ctrl+O', () => openFiles('open')],
    ['最近打开的文件', recentMenuItems()], ['置入嵌入对象…', 'Ctrl+Shift+O', () => openFiles('layer')], '-',
    ['关闭', 'Ctrl+W', () => closeDoc()], ['关闭全部', 'Ctrl+Alt+W', closeAllDocs], '-',
    ['存储', 'Ctrl+S', saveDoc], ['存储为…', 'Ctrl+Shift+S', saveAsDialog], ['恢复', '', revertDoc, { enabled: () => !!doc.filePath }], ['自动存储设置…', '', autosaveSettingsDialog], '-',
    ['导出', [
      ['快速导出为 PNG', 'Ctrl+Alt+Shift+S', () => exportDialog(true)], ['导出为…', 'Ctrl+Alt+Shift+W', () => exportDialog(false)], '-',
      ['将图层导出到文件…', '', exportLayersDialog], ['导出选区…', '', exportSelectionDialog, { enabled: () => !!doc.sel }], ['多倍尺寸导出…', '', exportMultiSizeDialog], '-',
      ['导出为 PSD…', '', exportPsdOnly], ['导出为 PDF…', '', exportPdfDialog], ['导出图标 (ICO)…', '', exportIcoDialog], ['路径导出为 SVG…', '', exportSvgDialog],
    ]], '-',
    ['打印…', 'Ctrl+P', printDialog],
  ]],
  ['编辑', [
    [`还原 ${doc.hist.list[doc.hist.index] && doc.hist.index > 0 ? doc.hist.list[doc.hist.index].label : ''}`, 'Ctrl+Z', undo, { enabled: () => doc.hist.index > 0 }],
    ['重做', 'Ctrl+Shift+Z', redo, { enabled: () => doc.hist.index < doc.hist.list.length - 1 }],
    ['渐隐…', 'Ctrl+Shift+F', fadeDialog], '-',
    ['剪切', 'Ctrl+X', () => copySel(true)], ['拷贝', 'Ctrl+C', () => copySel(false)], ['合并拷贝', 'Ctrl+Shift+C', () => copySel(false, true)],
    ['粘贴', 'Ctrl+V', () => paste(false)], ['原位粘贴', 'Ctrl+Shift+V', () => paste(true)], ['清除', 'Delete', () => clearPixels()], '-',
    ['填充…', 'Shift+F5', fillDialog], ['内容识别填充', 'Shift+Backspace', contentAwareFill, { enabled: () => !!doc.sel }], ['描边…', '', strokeDialog], '-',
    ['自由变换', 'Ctrl+T', startTransform],
    ['变换', [
      ['缩放/旋转', '', startTransform], ['斜切', '', () => transformMode('skew')], ['扭曲', '', () => transformMode('distort')], ['透视', '', () => transformMode('perspective')], '-',
      ['旋转 180°', '', T(t => { t.angle += Math.PI; }, '旋转 180°')], ['顺时针旋转 90°', '', T(t => { t.angle += Math.PI / 2; }, '顺时针旋转 90°')],
      ['逆时针旋转 90°', '', T(t => { t.angle -= Math.PI / 2; }, '逆时针旋转 90°')], '-',
      ['水平翻转', '', T(t => { t.sx = -t.sx; }, '水平翻转')], ['垂直翻转', '', T(t => { t.sy = -t.sy; }, '垂直翻转')],
    ]], '-', ['首选项…', 'Ctrl+K', preferencesDialog], ['语言 / Language', I18N.menuItems()], '-',
    ['定义图案', '', definePattern],
  ]],
  ['图像', [
    ['调整', [
      ['亮度/对比度…', '', ADJUST.brightness], ['色阶…', 'Ctrl+L', ADJUST.levels], ['曲线…', 'Ctrl+M', ADJUST.curves], ['曝光度…', '', ADJUST.exposure], '-',
      ['自然饱和度…', '', ADJUST.vibrance], ['色相/饱和度…', 'Ctrl+U', ADJUST.hueSat], ['色彩平衡…', 'Ctrl+B', ADJUST.colorBalance], ['黑白…', 'Ctrl+Alt+Shift+B', ADJUST.blackWhite],
      ['照片滤镜…', '', ADJUST.photoFilter], '-', ['反相', 'Ctrl+I', ADJUST.invert], ['色调分离…', '', ADJUST.posterize], ['阈值…', '', ADJUST.threshold], ['渐变映射…', '', ADJUST.gradientMap], '-',
      ['可选颜色…', '', ADJUST.selectiveColor], ['通道混合器…', '', ADJUST.channelMixer], ['替换颜色…', '', ADJUST.replaceColor], '-',
      ['阴影/高光…', '', ADJUST.shadowsHighlights], ['去色', 'Ctrl+Shift+U', ADJUST.desaturate], ['怀旧', '', ADJUST.sepia], ['色调均化', '', ADJUST.equalize],
    ]], '-',
    ['自动色调', 'Ctrl+Shift+L', ADJUST.autoTone], ['自动对比度', 'Ctrl+Alt+Shift+L', ADJUST.autoContrast], ['自动颜色', 'Ctrl+Shift+B', ADJUST.autoColor], '-',
    ['图像大小…', 'Ctrl+Alt+I', imageSizeDialog], ['画布大小…', 'Ctrl+Alt+C', canvasSizeDialog],
    ['图像旋转', [
      ['180°', '', () => rotateCanvas(180)], ['顺时针 90°', '', () => rotateCanvas(90)], ['逆时针 90°', '', () => rotateCanvas(-90)], ['任意角度…', '', rotateArbitrary], '-',
      ['水平翻转画布', '', flipCanvasH], ['垂直翻转画布', '', flipCanvasV],
    ]],
    ['裁剪', '', cropToSelection, { enabled: () => !!doc.sel }], ['裁切…', '', trimDialog], '-', ['复制…', '', duplicateDoc],
  ]],
  ['图层', [
    ['新建', [['图层…', 'Ctrl+Shift+N', LayerOps.newLayerDialog], ['通过拷贝的图层', 'Ctrl+J', () => LayerOps.viaCopy(false)], ['通过剪切的图层', 'Ctrl+Shift+J', () => LayerOps.viaCopy(true)]]],
    ['新建填充图层', [['纯色', '', () => LayerOps.fillLayer('solid')], ['渐变', '', () => LayerOps.fillLayer('gradient')], ['图案', '', () => LayerOps.fillLayer('pattern')]]],
    ['新建调整图层', ADJ_LAYER_TYPES.map(([k, n]) => [n + '…', '', () => newAdjustLayer(k)])],
    ['新建组', '', LayerOps.newGroup], ['图层编组', 'Ctrl+G', LayerOps.groupLayers], ['取消图层编组', 'Ctrl+Shift+G', LayerOps.ungroup], '-',
    ['复制图层', '', LayerOps.dupLayer], ['删除图层', '', LayerOps.delLayer], ['图层属性…', '', LayerOps.rename], '-',
    ['图层样式', [['混合选项…', '', layerStyleDialog], '-', ['拷贝图层样式', '', LayerOps.copyStyle], ['粘贴图层样式', '', LayerOps.pasteStyle], ['清除图层样式', '', LayerOps.clearStyle]]],
    ['图层蒙版', [
      ['显示全部', '', () => LayerOps.addMask('reveal')], ['隐藏全部', '', () => LayerOps.addMask('hide')],
      ['显示选区', '', () => LayerOps.addMask('selection'), { enabled: () => !!doc.sel }], ['隐藏选区', '', () => LayerOps.addMask('hideSelection'), { enabled: () => !!doc.sel }], '-',
      ['删除', '', LayerOps.deleteMask, { enabled: () => !!activeLayer().mask }], ['应用', '', LayerOps.applyMask, { enabled: () => !!activeLayer().mask }],
      ['停用/启用', '', LayerOps.toggleMask, { enabled: () => !!activeLayer().mask }], ['载入蒙版为选区', '', LayerOps.maskToSelection, { enabled: () => !!activeLayer().mask }],
    ]],
    ['创建/释放剪贴蒙版', 'Ctrl+Alt+G', LayerOps.toggleClip, { check: () => activeLayer().clip }], '-',
    ['栅格化', [['文字', '', LayerOps.rasterize, { enabled: () => !!activeLayer().text }], ['形状', '', LayerOps.rasterize, { enabled: () => !!activeLayer().shape }],['图层样式', '', LayerOps.rasterizeStyle, { enabled: () => fxActive(activeLayer().fx) }]]],
    ['排列', [['置为顶层', 'Ctrl+Shift+]', LayerOps.toFront], ['前移一层', 'Ctrl+]', LayerOps.layerUp], ['后移一层', 'Ctrl+[', LayerOps.layerDown], ['置为底层', 'Ctrl+Shift+[', LayerOps.toBack]]],
    ['对齐', [['顶边', '', () => alignLayers('top')], ['垂直居中', '', () => alignLayers('vcenter')], ['底边', '', () => alignLayers('bottom')], '-',
      ['左边', '', () => alignLayers('left')], ['水平居中', '', () => alignLayers('hcenter')], ['右边', '', () => alignLayers('right')], '-',
      ['多选时对齐到所选图层', '', () => { state.alignTo = 'layers'; savePrefs(); renderOptions(); }, { check: () => state.alignTo !== 'canvas' }],
      ['多选时对齐到画布', '', () => { state.alignTo = 'canvas'; savePrefs(); renderOptions(); }, { check: () => state.alignTo === 'canvas' }]]],
    ['分布', [['顶边', '', () => distributeLayers('top')], ['垂直居中', '', () => distributeLayers('vcenter')], ['底边', '', () => distributeLayers('bottom')], '-',
      ['左边', '', () => distributeLayers('left')], ['水平居中', '', () => distributeLayers('hcenter')], ['右边', '', () => distributeLayers('right')], '-',
      ['水平间距', '', () => distributeLayers('hspace')], ['垂直间距', '', () => distributeLayers('vspace')]], { enabled: () => selectedRoots().length >= 3 }],
    ['锁定', [['锁定透明像素', '/', LayerOps.lockAlpha, { check: () => activeLayer().lockAlpha }], ['锁定位置', '', LayerOps.lockPos, { check: () => !!activeLayer().lockPos }], ['锁定全部', 'Ctrl+/', LayerOps.lockAll, { check: () => activeLayer().lockAll }]]], '-',
    ['向下合并', 'Ctrl+E', LayerOps.mergeDown], ['合并可见图层', 'Ctrl+Shift+E', LayerOps.mergeVisible], ['盖印可见图层', 'Ctrl+Alt+Shift+E', LayerOps.stampVisible], ['拼合图像', '', LayerOps.flatten],
  ]],
  ['选择', [
    ['全部', 'Ctrl+A', selectAll], ['取消选择', 'Ctrl+D', deselect], ['重新选择', 'Ctrl+Shift+D', reselect], ['反选', 'Ctrl+Shift+I', invertSelection], '-',
    ['所有图层', 'Ctrl+Alt+A', selectAllLayers], ['取消选择图层', '', deselectLayers, { enabled: () => multiSelected() }], '-',
    ['色彩范围…', '', colorRangeDialog], ['扩大选取', '', () => growSelection(false), { enabled: () => !!doc.sel }], ['选取相似', '', () => growSelection(true), { enabled: () => !!doc.sel }], ['变换选区', '', selectionTransform, { enabled: () => !!doc.sel }], ['载入图层透明度', '', () => LayerOps.loadAlpha()],
    ['从路径建立选区', 'Ctrl+Enter', () => pathToSelection()], ['从选区建立工作路径', '', selectionToPath, { enabled: () => !!doc.sel }], '-',
    ['修改', [['边界…', '', () => modifySel('border')], ['平滑…', '', () => modifySel('smooth')], ['扩展…', '', () => modifySel('expand')], ['收缩…', '', () => modifySel('contract')], ['羽化…', 'Shift+F6', () => modifySel('feather')]]], '-',
    ['在快速蒙版模式下编辑', 'Q', toggleQuickMask, { check: () => !!doc.quickMask }], '-',
    ['存储选区…', '', saveSelectionDialog], ['载入选区…', '', loadSelectionDialog],
  ]],
  ['滤镜', [
    [lastFilter ? `上次滤镜：${lastFilter.label}` : '上次滤镜', 'Ctrl+Alt+F', repeatLastFilter, { enabled: () => !!lastFilter }], '-',
    ['液化…', 'Ctrl+Shift+X', liquifyDialog], '-',
    ['模糊', [['高斯模糊…', '', FILTERS.blur], ['动感模糊…', '', FILTERS.motionBlur], ['径向模糊…', '', FILTERS.radialBlur], ['旋转模糊…', '', FILTERS.spinBlur], ['表面模糊…', '', FILTERS.surfaceBlur]]],
    ['锐化', [['锐化…', '', FILTERS.sharpen], ['USM 锐化…', '', FILTERS.unsharp], ['智能锐化…', '', FILTERS.smartSharpen]]],
    ['杂色', [['添加杂色…', '', FILTERS.noise], ['中间值（减少杂色）…', '', FILTERS.median], ['减少杂色…', '', FILTERS.reduceNoise]]],
    ['扭曲', [['旋转扭曲…', '', FILTERS.twirl], ['挤压…', '', FILTERS.pinch], ['球面化…', '', FILTERS.spherize], ['波浪…', '', FILTERS.wave], ['水波…', '', FILTERS.ripple], ['极坐标…', '', FILTERS.polar]]],
    ['像素化', [['马赛克…', '', FILTERS.pixelate], ['晶格化…', '', FILTERS.crystallize], ['彩色半调…', '', FILTERS.halftone]]],
    ['渲染', [['云彩…', '', FILTERS.clouds], ['镜头光晕…', '', FILTERS.lensFlare]]],
    ['风格化', [['浮雕效果…', '', FILTERS.emboss], ['查找边缘', '', FILTERS.edges], ['曝光过度', '', FILTERS.solarize], ['油画…', '', FILTERS.oilPaint]]],
    ['其它', [['高反差保留…', '', FILTERS.highPass], ['位移…', '', FILTERS.offset], ['最小值…', '', FILTERS.minimum], ['最大值…', '', FILTERS.maximum]]],
    ['光效：暗角…', '', FILTERS.vignette],
  ]],
  ['视图', [
    ['放大', 'Ctrl++', () => zoomStep(1)], ['缩小', 'Ctrl+-', () => zoomStep(-1)], ['按屏幕大小缩放', 'Ctrl+0', () => fitView()], ['100%', 'Ctrl+1', () => zoomAt(1)], ['200%', '', () => zoomAt(2)], '-',
    ['旋转视图', [['逆时针 15°', '', () => setViewRotation(viewRotDeg() - 15)], ['顺时针 15°', '', () => setViewRotation(viewRotDeg() + 15)], ['旋转 90°', '', () => setViewRotation(viewRotDeg() + 90)], '-', ['复位视图', '', () => setViewRotation(0)]]], '-',
    ['显示额外内容', 'Ctrl+H', () => toggleState('showExtras'), { check: () => state.showExtras }],
    ['标尺', 'Ctrl+R', () => { toggleState('showRulers'); }, { check: () => state.showRulers }],
    ['网格', "Ctrl+'", () => toggleState('showGrid'), { check: () => state.showGrid }], ['参考线', 'Ctrl+;', () => toggleState('showGuides'), { check: () => state.showGuides }],
    ['像素网格', '', () => toggleState('pixelGrid'), { check: () => state.pixelGrid }], ['对齐', 'Ctrl+Shift+;', () => toggleState('snap'), { check: () => state.snap }], '-',
    ['新建参考线…', '', newGuideDialog], ['清除参考线', '', () => { doc.guides = []; drawOverlay(); }], ['网格设置…', '', gridDialog],
  ]],
  ['窗口', [
    ...Object.entries(Dock.PAGE_TITLES).map(([k, t]) => [t, '', () => Dock.togglePage(k), { check: () => Dock.pageVisible(k) }]), '-',
    ['隐藏/显示所有面板', 'Tab', togglePanelsAll], ['复位工作区', '', resetWorkspace], ['全屏', 'F11', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }],
    '-', ...docs.map(d => [d.name, '', () => switchDoc(d), { check: () => d === doc }]),
  ]],
  ['AI', [['连接 AI（MCP）…', '', mcpSettingsDialog], ['AI 操作记录…', '', mcpLogDialog]]],
  ['帮助', [['键盘快捷键', 'F1', showHelp], '-', ['复制问题报告…', '', () => ErrorLog.showReport()], '-', ['关于像素工坊', '', () => showDialog({ title: '关于像素工坊', buttons: [{ label: '关闭', value: true, primary: true }], html: '<p class="note">像素工坊 PixelWorks 2.7.1（原名 PixelForge）— 一款用 Web 技术实现的类 Photoshop 桌面图像编辑器。<br>支持图层、蒙版、图层样式、选区、调整、滤镜、变换、文字等。</p>' })]]],
];
function runCmd(fn, path) {
  if (fn === finishPoly || fn === commitTransform || fn === cancelTransform) return fn();
  if (tf && typeof path === 'object' && path && /斜切|扭曲|透视/.test(path[path.length - 1])) return fn();
  if (tf) commitTransform();
  if (polyPts) { polyPts = null; drawOverlay(); }
  recordMenuStep(path);
  return fn();
}
function buildMenuItems(drop, items, path = []) {
  drop.innerHTML = '';
  for (const it of items) {
    if (it === '-') { drop.append(Object.assign(document.createElement('div'), { className: 'menu-sep' })); continue; }
    const [label, sc, fn, opts = {}] = it;
    const b = document.createElement('div'); b.className = 'menu-item';
    const sub = Array.isArray(sc);
    const enabled = !opts.enabled || opts.enabled(), checked = opts.check && opts.check();
    b.innerHTML = `<span class="ck">${checked ? '✓' : ''}</span><span class="lbl">${esc(label)}</span><span class="sc">${sub ? '▸' : esc(sc || '')}</span>`;
    if (!enabled) b.classList.add('disabled');
    if (sub) {
      b.classList.add('has-sub');
      const sd = document.createElement('div'); sd.className = 'menu-drop sub'; buildMenuItems(sd, sc, [...path, label]); b.append(sd);
    } else if (enabled) b.onclick = e => { e.stopPropagation(); closeMenus(); runCmd(fn, [...path, label]); };
    drop.append(b);
  }
}
let openMenu = null;
function closeMenus() { if (openMenu) openMenu.classList.remove('open'); openMenu = null; }
function buildMenus() {
  const bar = $('#menubar');
  ['文件', '编辑', '图像', '图层', '选择', '滤镜', '视图', '窗口', 'AI', '帮助'].forEach((title, idx) => {
    const m = document.createElement('div'); m.className = 'menu';
    const btn = document.createElement('button'); btn.className = 'menu-title'; btn.textContent = title;
    const drop = document.createElement('div'); drop.className = 'menu-drop';
    const open = () => { closeMenus(); buildMenuItems(drop, MENUS()[idx][1], [title]); m.classList.add('open'); openMenu = m; };
    btn.onclick = e => { e.stopPropagation(); if (openMenu === m) closeMenus(); else open(); };
    btn.onmouseenter = () => { if (openMenu && openMenu !== m) open(); };
    m.append(btn, drop); bar.append(m);
  });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu')) closeMenus(); if (!e.target.closest('#flyout') && !e.target.closest('.tool-btn')) hideFlyout(); });
}
function showHelp() {
  const rows = [
    ['V M L W C', '移动 / 选框 / 套索 / 魔棒 / 裁剪'], ['I J S Y', '吸管·标尺 / 污点修复 / 仿制图章 / 历史画笔'], ['B E G', '画笔·铅笔 / 橡皮擦 / 渐变·油漆桶'],
    ['R O T U', '模糊·锐化·涂抹 / 减淡·加深·海绵 / 文字 / 形状'], ['H Z', '抓手 / 缩放（重复按键切换同组工具）'], ['Q', '快速蒙版'],
    ['[ ]　Shift+[ ]', '画笔大小　/ 硬度'], ['1 … 0', '绘画不透明度 10% … 100%'], ['X / D', '交换颜色 / 默认黑白'], ['空格+拖动　Ctrl/Alt+滚轮', '平移　/ 缩放'],
    ['Shift / Alt（选区）', '添加 / 减去（同时按下 = 交叉）'], ['Alt+单击（图章）', '设置仿制源'], ['Ctrl+T', '自由变换（Shift 等比、Alt 中心、外侧拖动旋转）'],
    ['Ctrl+J / Ctrl+Shift+J', '通过拷贝 / 剪切的图层'], ['Ctrl+单击图层缩略图', '载入图层选区'], ['Alt+Backspace / Ctrl+Backspace', '填充前景色 / 背景色'],
    ['Ctrl+Shift+F', '渐隐上一步'], ['Ctrl+Alt+F', '重复上次滤镜'], ['Tab', '隐藏/显示面板'], ['Ctrl+Tab', '切换文档'],
    ['P　Ctrl+Enter', '钢笔工具　/ 路径转为选区'], ['A', '路径选择 / 直接选择工具'], ['H（再按一次）　Esc', '旋转视图工具　/ 复位视图'], ['Ctrl+2 / 3 / 4 / 5', '查看 RGB / 红 / 绿 / 蓝 通道'], ['Ctrl+G / Ctrl+Shift+G', '图层编组 / 取消编组'], ['Ctrl+Shift+X', '液化'], ['Shift+Backspace', '内容识别填充（有选区时）'],
  ];
  showDialog({ title: '键盘快捷键', wide: true, buttons: [{ label: '关闭', value: true, primary: true }],
    html: rows.map(([k, d]) => `<div class="field"><span class="kbd">${esc(k)}</span><span>${esc(d)}</span></div>`).join('') });
}

/* ================================================================ 工具栏 */
const groupCurrent = TOOL_GROUPS.map(g => g[0]);
const groupOf = id => TOOL_GROUPS.findIndex(g => g.includes(id));
function buildToolbar() {
  const box = $('#tools');
  TOOL_GROUPS.forEach((g, gi) => {
    const b = document.createElement('button'); b.className = 'tool-btn'; b.dataset.group = gi;
    b.onclick = () => setTool(groupCurrent[gi]);
    b.oncontextmenu = e => { e.preventDefault(); showFlyout(gi, b); };
    let timer;
    b.onpointerdown = () => { if (g.length > 1) timer = setTimeout(() => showFlyout(gi, b), 380); };
    b.onpointerup = b.onpointerleave = () => clearTimeout(timer);
    box.append(b);
  });
  const qm = $('#quickMaskBtn'); qm.innerHTML = `<svg viewBox="0 0 24 24">${ICONS.quickMask}</svg>`; qm.onclick = () => runCmd(toggleQuickMask);
  refreshToolbar();
}
function refreshToolbar() {
  document.querySelectorAll('#tools .tool-btn').forEach(b => {
    const gi = +b.dataset.group, id = groupCurrent[gi], t = TOOLS[id];
    b.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[id]}</svg>${TOOL_GROUPS[gi].length > 1 ? '<i class="corner"></i>' : ''}`;
    b.title = `${t.name} (${t.key.toUpperCase()})${TOOL_GROUPS[gi].length > 1 ? '　右键/长按显示同组工具' : ''}`;
    b.classList.toggle('active', TOOL_GROUPS[gi].includes(state.tool));
  });
}
function showFlyout(gi, btn) {
  const f = $('#flyout'), r = btn.getBoundingClientRect();
  f.innerHTML = TOOL_GROUPS[gi].map(id => `<button data-id="${id}" class="${id === state.tool ? 'on' : ''}"><svg viewBox="0 0 24 24">${ICONS[id]}</svg><span>${TOOLS[id].name}</span><kbd>${TOOLS[id].key.toUpperCase()}</kbd></button>`).join('');
  f.style.left = r.right + 4 + 'px'; f.style.top = r.top + 'px'; f.hidden = false;
  f.querySelectorAll('button').forEach(b => b.onclick = () => { setTool(b.dataset.id); hideFlyout(); });
}
function hideFlyout() { $('#flyout').hidden = true; }
function setTool(id) {
  if (drag) return;
  if (id === 'text') SystemFonts.load();      // 选文字工具是一次用户操作，此时读取系统字体
  if (tf) commitTransform();
  if (state.tool === 'crop' && id !== 'crop') cancelCrop();
  if (id !== 'polyLasso') polyPts = null;
  state.tool = id; groupCurrent[groupOf(id)] = id;
  refreshToolbar(); updateCursor(); renderOptions(); drawOverlay(); updateStatus();
}
function updateCursor(p) {
  let cur = spaceDown ? (drag && drag.pan ? 'grabbing' : 'grab') : TOOLS[state.tool].cursor;
  if (!spaceDown && p && !drag) {
    if (tf) { const h = tfHandleAt(p); cur = h === 'inside' ? 'move' : h === 'rotate' ? 'alias' : (h.hx * h.hy > 0 ? 'nwse-resize' : h.hx * h.hy < 0 ? 'nesw-resize' : h.hx ? 'ew-resize' : 'ns-resize'); }
    else if (state.tool === 'crop' && cropState) { const h = cropHit(p); if (h) cur = h === 'move' ? 'move' : { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' }[h]; }
    else if (state.tool === 'move') { const g = guideAt(p); if (g) cur = g.axis === 'v' ? 'col-resize' : 'row-resize'; }
    else if (state.tool === 'marquee' && doc.sel && selAlphaAt(p) >= 128) cur = 'move';
  }
  viewport.style.cursor = cur;
}

/* ================================================================ 选项栏 */
function renderOptions() {
  const t = state.tool, bar = $('#optionsbar');
  const rng = (k, label, min, max, unit = '', step = 1) => `<label>${label}<input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${state[k]}"><output data-unit="${unit}">${state[k]}${unit}</output></label>`;
  const chk = (k, label) => `<label><input type="checkbox" data-k="${k}" ${state[k] ? 'checked' : ''}>${label}</label>`;
  const sel = (k, label, opts) => `<label>${label}<select data-k="${k}">${opts.map(([v, n]) => `<option value="${v}" ${String(state[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const hint = s => `<span class="hint">${s}</span>`;
  const btn = (act, label, title = '') => `<button data-act="${act}" title="${title}">${label}</button>`;
  const modes = `<span class="modes">${[['new', '新选区'], ['add', '添加到选区 (Shift)'], ['sub', '从选区减去 (Alt)'], ['int', '与选区交叉 (Shift+Alt)']].map(([m, n]) =>
    `<button data-mode="${m}" class="${state.selMode === m ? 'on' : ''}" title="${n}"><i class="mi mi-${m}"></i></button>`).join('')}</span>`;
  const brushBasics = (hard = true) => [rng('brushSize', '大小', 1, 1000, 'px'), hard ? rng('hardness', '硬度', 0, 100, '%') : ''];
  const parts = [`<span class="tool-name">${tf ? '自由变换' : TOOLS[t].name}</span>`];
  if (tf) {
    parts.push(`<label>X<input type="number" data-tf="cx" value="${tf.cx.toFixed(1)}"></label><label>Y<input type="number" data-tf="cy" value="${tf.cy.toFixed(1)}"></label>`,
      `<label>W<input type="number" data-tf="sx" value="${(tf.sx * 100).toFixed(1)}">%</label><label>H<input type="number" data-tf="sy" value="${(tf.sy * 100).toFixed(1)}">%</label>`,
      `<label>∠<input type="number" data-tf="angle" value="${(tf.angle / DEG).toFixed(1)}">°</label>`,
      btn('tfFlipH', '⇋', '水平翻转'), btn('tfFlipV', '⇵', '垂直翻转'), btn('tfOk', '✓ 提交', 'Enter'), btn('tfCancel', '✕ 取消', 'Esc'),
      hint('Shift 等比 · Alt 以中心缩放 · 框外拖动旋转'));
  } else switch (t) {
    case 'brush': case 'pencil': case 'eraser':
      parts.push(...brushBasics(t !== 'pencil'), rng('opacity', '不透明度', 1, 100, '%'), t !== 'pencil' ? rng('flow', '流量', 1, 100, '%') : '',
        sel('brushShape', '笔尖', [['round', '圆形'], ['square', '方形'], ['spray', '喷枪颗粒']]), btn('brushMore', '画笔设置…'), chk('pressure', '压感'));
      break;
    case 'clone':
      parts.push(...brushBasics(), rng('opacity', '不透明度', 1, 100, '%'), rng('flow', '流量', 1, 100, '%'), chk('cloneAligned', '对齐'), chk('cloneSampleAll', '所有图层'), hint('Alt+单击设置源点'));
      break;
    case 'historyBrush': parts.push(...brushBasics(), rng('opacity', '不透明度', 1, 100, '%'), hint('在历史记录面板左侧单击以设置源状态')); break;
    case 'healBrush': parts.push(...brushBasics(), chk('cloneAligned', '对齐'), chk('cloneSampleAll', '所有图层'), hint('Alt+单击设置源点，涂抹后松开鼠标自动融合颜色')); break;
    case 'patch': parts.push(hint('先圈出要修补的区域，再把选区拖到干净的地方，松开鼠标完成修补')); break;
    case 'redEye': parts.push(rng('brushSize', '瞳孔范围', 4, 300, 'px'), rng('redEyeDarken', '变暗量', 0, 100, '%'), hint('单击眼睛')); break;
    case 'bgEraser': parts.push(...brushBasics(false), rng('tolerance', '容差', 1, 255), hint('只擦掉和笔刷中心颜色相近的像素')); break;
    case 'spotHeal': parts.push(...brushBasics(false), hint('涂抹瑕疵区域，松开鼠标自动修复')); break;
    case 'blurTool': case 'sharpenTool': case 'smudge': case 'dodge': case 'burn':
      parts.push(...brushBasics(), rng('strength', t === 'dodge' || t === 'burn' ? '曝光度' : '强度', 1, 100, '%')); break;
    case 'sponge': parts.push(...brushBasics(), sel('spongeMode', '模式', [['desaturate', '去色'], ['saturate', '加色']]), rng('strength', '流量', 1, 100, '%')); break;
    case 'bucket':
      parts.push(sel('fillSource', '填充', [['fg', '前景色'], ['pattern', patternCanvas ? '图案' : '图案（未定义）']]), rng('tolerance', '容差', 0, 255), chk('contiguous', '连续的'), chk('sampleAll', '所有图层'), rng('opacity', '不透明度', 1, 100, '%'));
      break;
    case 'magicEraser': parts.push(rng('tolerance', '容差', 0, 255), chk('contiguous', '连续的'), rng('opacity', '不透明度', 1, 100, '%')); break;
    case 'gradient':
      parts.push(sel('gradientPreset', '渐变', [['fg-bg', '前景色到背景色'], ['fg-tr', '前景色到透明'], ['bw', '黑白'], ['rainbow', '色谱'], ['sunset', '日落'], ['ocean', '海洋'], ['chrome', '铬黄']]),
        `<span class="gpreview" style="background:linear-gradient(90deg,${gradientStops().map(([p, c]) => `${c} ${p * 100}%`).join(',')})"></span>`,
        sel('gradientType', '样式', [['linear', '线性'], ['radial', '径向'], ['angle', '角度'], ['reflected', '对称'], ['diamond', '菱形']]), chk('gradientReverse', '反向'), rng('opacity', '不透明度', 1, 100, '%'));
      break;
    case 'marquee': parts.push(modes, rng('feather', '羽化', 0, 250, 'px'), sel('marqueeShape', '样式', [['rect', '矩形'], ['ellipse', '椭圆'], ['row', '单行'], ['col', '单列']]), hint('拖动选区内部可移动选区')); break;
    case 'lasso': parts.push(modes, rng('feather', '羽化', 0, 250, 'px')); break;
    case 'polyLasso': parts.push(modes, rng('feather', '羽化', 0, 250, 'px'), hint('单击添加顶点 · 双击/Enter 闭合 · Backspace 撤销顶点 · Esc 取消')); break;
    case 'quickSelect': parts.push(modes, rng('brushSize', '大小', 1, 400, 'px'), rng('tolerance', '容差', 0, 255), chk('sampleAll', '对所有图层取样'), rng('feather', '羽化', 0, 250, 'px'), hint('在要选的东西上涂抹 · Alt 从选区减去')); break;
    case 'wand': parts.push(modes, rng('tolerance', '容差', 0, 255), chk('contiguous', '连续的'), chk('sampleAll', '对所有图层取样'), rng('feather', '羽化', 0, 250, 'px')); break;
    case 'move':
      parts.push(chk('autoSelect', '自动选择图层'),
        alignButtonsHTML(), sel('alignTo', '多选时对齐到', [['layers', '所选图层'], ['canvas', '画布']]),
        btn('transform', '变换控件', 'Ctrl+T'), hint('Alt+拖动复制 · Shift 约束方向 · 方向键微移'));
      break;
    case 'crop':
      parts.push(sel('cropRatio', '比例', [['free', '不受约束'], ['orig', '原始比例'], ['1:1', '1:1 方形'], ['4:3', '4:3'], ['3:4', '3:4'], ['16:9', '16:9'], ['9:16', '9:16'], ['3:2', '3:2'], ['2:3', '2:3']]));
      if (cropState) parts.push(`<span class="hint">${cropState.rect.w} × ${cropState.rect.h}</span>`, btn('cropOk', '✓ 提交'), btn('cropCancel', '✕ 取消'));
      else parts.push(hint('拖出裁剪框，可超出画布以扩展'));
      break;
    case 'eyedropper': parts.push(sel('sampleSize', '取样大小', [[1, '取样点'], [3, '3×3 平均'], [5, '5×5 平均'], [11, '11×11 平均'], [31, '31×31 平均']]), chk('eyeSampleAll', '所有图层'), hint('Alt+单击 设为背景色')); break;
    case 'ruler': {
      const info = rulerInfo();
      parts.push(info ? hint(`X: ${info.x.toFixed(1)}　Y: ${info.y.toFixed(1)}　W: ${info.w.toFixed(1)}　H: ${info.h.toFixed(1)}　角度: ${info.angle.toFixed(1)}°　长度: ${info.len.toFixed(1)}`) : hint('拖动测量距离和角度'),
        btn('straighten', '拉直图层'), btn('rulerClear', '清除'));
      break;
    }
    case 'text':
      parts.push(sel('font', '字体', SystemFonts.options(state.font)),
        rng('fontSize', '字号', 4, 600, 'px'), chk('bold', '粗'), chk('italic', '斜'), sel('align', '对齐', [['left', '左'], ['center', '中'], ['right', '右']]), chk('textVertical', '竖排'), hint('单击新建点文字；拖出方框新建段落文字；单击已有文字可编辑'));
      break;
    case 'shape': {
      parts.push(sel('shapeType', '形状', Object.entries(SHAPE_NAMES)), chk('shapeFill', '填充(前景)'), chk('shapeStroke', '描边(背景)'), rng('strokeWidth', '线宽', 1, 200, 'px'));
      if (state.shapeType === 'polygon' || state.shapeType === 'star') parts.push(rng('polySides', state.shapeType === 'star' ? '角数' : '边数', 3, 24));
      if (state.shapeType === 'star') parts.push(rng('starInner', '内径', 5, 95, '%'));
      if (state.shapeType === 'rounded') parts.push(rng('cornerRadius', '圆角', 0, 500, 'px'));
      if (state.shapeType === 'line') parts.push(chk('arrowHead', '箭头'));
      parts.push(chk('shapeNewLayer', '新建图层'), rng('opacity', '不透明度', 1, 100, '%'));
      parts.push(hint(state.shapeNewLayer ? '画出的形状可再编辑：单击已有形状改颜色和大小，Ctrl+T 缩放旋转' : '不新建图层时，形状直接画成像素'));
      break;
    }
    case 'pen': case 'pathSelect': case 'directSelect': case 'addAnchor': case 'deleteAnchor': case 'convertAnchor':
      parts.push(btn('pSel', '建立选区', 'Ctrl+Enter'), btn('pFill', '填充'), btn('pStroke', '描边'), btn('pLayer', '填充到新图层'), btn('pFromSel', '从选区生成'),
        hint({
          pen: '单击：角点 · 拖动：平滑点 · 单击起点闭合 · Ctrl+拖动：调整锚点/手柄 · Alt+单击锚点：转为角点 · Enter 结束 · 画完后单击线段加锚点、单击锚点删锚点',
          pathSelect: '单击选中整条子路径并拖动 · Shift+单击：加选 · Alt+拖动：复制 · Delete：删除',
          directSelect: '单击/框选锚点后拖动 · 拖线段移动两端锚点 · 拖手柄改弧度（Alt：只动一侧） · Delete：删除锚点',
          addAnchor: '单击线段添加锚点，按住可直接拖动',
          deleteAnchor: '单击锚点删除',
          convertAnchor: '单击平滑点：转为角点 · 从锚点拖出：转为平滑点 · 拖手柄：单独调整一侧',
        }[t]));
      break;
    case 'hand': case 'zoom':
      parts.push(btn('100', '100%'), btn('fit', '适合屏幕'), btn('fill', '填充屏幕'), hint(t === 'zoom' ? '单击放大 · Alt+单击缩小' : '拖动平移视图'));
      break;
    case 'rotateView':
      parts.push(`<label>旋转角度<input type="number" id="viewRotInput" min="-180" max="180" step="1" value="${doc ? viewRotDeg() : 0}" style="width:64px">°</label>`,
        btn('rotL', '↺ 15°'), btn('rotR', '↻ 15°'), btn('rotReset', '复位视图', 'Esc'), hint('拖动旋转画布视图（不改变图像）· Shift：按 15° 吸附 · Esc：复位'));
      break;
  }
  bar.innerHTML = parts.join('');
  bar.querySelectorAll('[data-k]').forEach(el => {
    const k = el.dataset.k;
    const upd = () => {
      const raw = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
      state[k] = typeof state[k] === 'number' && el.tagName === 'SELECT' ? +raw : raw;
      const out = el.nextElementSibling;
      if (out && out.tagName === 'OUTPUT') out.textContent = el.value + out.dataset.unit;
      if (['shapeType', 'shapeNewLayer', 'gradientPreset', 'gradientReverse', 'fillSource'].includes(k)) renderOptions();
      drawOverlay(); savePrefsSoon();
    };
    el.addEventListener(el.type === 'range' ? 'input' : 'change', upd);
    if (el.type === 'range') el.addEventListener('change', () => el.blur());
    if (el.tagName === 'SELECT') el.addEventListener('change', () => el.blur());
  });
  bar.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { state.selMode = b.dataset.mode; renderOptions(); });
  const rotIn = bar.querySelector('#viewRotInput');
  if (rotIn) rotIn.addEventListener('change', () => { const d = +rotIn.value; if (!isNaN(d)) setViewRotation(d); rotIn.blur(); });
  bar.querySelectorAll('[data-tf]').forEach(el => el.addEventListener('change', () => {
    const k = el.dataset.tf, v = +el.value; if (isNaN(v)) return;
    if (k === 'sx' || k === 'sy') tf[k] = (v / 100) || 0.01; else if (k === 'angle') tf.angle = v * DEG; else tf[k] = v;
    applyTransformPreview(); drawOverlay();
  }));
  const acts = {
    fit: () => fitView(), 100: () => zoomAt(1), fill: () => { const r = state.showRulers ? RULER : 0; zoomAt(Math.max((viewport.clientWidth - r) / doc.w, (viewport.clientHeight - r) / doc.h)); },
    cropOk: applyCrop, cropCancel: cancelCrop, straighten: straightenLayer, rulerClear: () => { rulerLine = null; drawOverlay(); renderOptions(); },
    tfOk: commitTransform, tfCancel: cancelTransform, tfFlipH: () => { tf.sx = -tf.sx; applyTransformPreview(); syncTransformOptions(); }, tfFlipV: () => { tf.sy = -tf.sy; applyTransformPreview(); syncTransformOptions(); },
    transform: startTransform, brushMore: brushSettingsDialog,
    rotL: () => setViewRotation(viewRotDeg() - 15), rotR: () => setViewRotation(viewRotDeg() + 15), rotReset: () => setViewRotation(0),
    pSel: () => pathToSelection(), pFill: () => paintPath('fill'), pStroke: () => paintPath('stroke'), pLayer: () => paintPath('fill', true), pFromSel: selectionToPath,
  };
  bar.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
    const a = b.dataset.act;
    if (a.startsWith('align-')) LayerOps.align(a.slice(6)); else acts[a]();
  });
  bindAlignButtons(bar);
}
function syncTransformOptions() {
  if (!tf) return;
  const set = (k, v) => { const el = $(`#optionsbar [data-tf="${k}"]`); if (el && document.activeElement !== el) el.value = v; };
  set('cx', tf.cx.toFixed(1)); set('cy', tf.cy.toFixed(1)); set('sx', (tf.sx * 100).toFixed(1)); set('sy', (tf.sy * 100).toFixed(1)); set('angle', (tf.angle / DEG).toFixed(1));
}
async function brushSettingsDialog() {
  const v = await showDialog({
    title: '画笔设置', fields: [R('spacing', '间距', 1, 200, state.spacing, '%'), R('brushAngle', '角度', -180, 180, state.brushAngle, '°'), R('brushRound', '圆度', 5, 100, state.brushRound, '%'),
      R('scatter', '散布', 0, 300, state.scatter, '%'), K('pressure', '钢笔压力控制大小', state.pressure)],
  });
  if (v) { Object.assign(state, v); renderOptions(); savePrefs(); }
}
function setBrushSize(v) { state.brushSize = clamp(Math.round(v), 1, 1000); renderOptions(); drawOverlay(); }

/* ================================================================ 颜色 */
let colorEditing = 'fg', hueMemo = 0;
const PALETTE = ['#000000', '#262626', '#4d4d4d', '#808080', '#b3b3b3', '#d9d9d9', '#ffffff', '#7f0000', '#ff0000', '#ff6a00', '#ffb300', '#ffd800',
  '#ffff00', '#b6ff00', '#4cff00', '#00a651', '#00ff90', '#00ffff', '#0094ff', '#0026ff', '#4800ff', '#b200ff', '#ff00dc', '#ff006e',
  '#8b4513', '#a0522d', '#d2b48c', '#f5deb3', '#ffe4c4', '#ffc0cb', '#e6e6fa', '#2f4f4f', '#556b2f', '#191970', '#800080', '#c71585'];
function setColor(which, hex, fromPanel) {
  state[which] = hex.toLowerCase();
  $('#fgSwatch').style.background = state.fg; $('#bgSwatch').style.background = state.bg;
  if (!fromPanel) { const [h, s] = rgbToHsv(...hexToRgb(state[colorEditing])); if (s > 0) hueMemo = h; }
  drawColorPanel();
  if (['gradient'].includes(state.tool)) renderOptions();
  savePrefsSoon();
}
function drawColorPanel() {
  const hex = state[colorEditing], [r, g, b] = hexToRgb(hex); let [h, s, v] = rgbToHsv(r, g, b);
  if (s === 0 || v === 0) h = hueMemo;
  const sv = $('#svCanvas'), x = sv.getContext('2d'), W = sv.width, H = sv.height;
  x.fillStyle = `hsl(${h},100%,50%)`; x.fillRect(0, 0, W, H);
  let gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
  gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
  x.beginPath(); x.arc(s * W, (1 - v) * H, 5, 0, Math.PI * 2); x.strokeStyle = v > 0.5 ? '#000' : '#fff'; x.lineWidth = 1.5; x.stroke();
  const hc = $('#hueCanvas'), hx = hc.getContext('2d');
  gr = hx.createLinearGradient(0, 0, hc.width, 0);
  for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`);
  hx.fillStyle = gr; hx.fillRect(0, 0, hc.width, hc.height);
  hx.fillStyle = '#fff'; hx.fillRect(h / 360 * hc.width - 1.5, 0, 3, hc.height); hx.strokeStyle = '#000'; hx.strokeRect(h / 360 * hc.width - 1.5, 0, 3, hc.height);
  const vals = { h: Math.round(h), s: Math.round(s * 100), b: Math.round(v * 100), r, g, bb: b };
  document.querySelectorAll('[data-c]').forEach(el => { if (document.activeElement !== el) el.value = vals[el.dataset.c]; });
  if (document.activeElement !== $('#cHex')) $('#cHex').value = hex;
  $('#cPreview').style.background = hex;
}
function buildColors() {
  const fgP = $('#fgPicker'), bgP = $('#bgPicker');
  $('#fgSwatch').onclick = () => { fgP.value = state.fg; fgP.click(); };
  $('#bgSwatch').onclick = () => { bgP.value = state.bg; bgP.click(); };
  fgP.oninput = () => setColor('fg', fgP.value); bgP.oninput = () => setColor('bg', bgP.value);
  $('#swapColors').onclick = swapColors; $('#resetColors').onclick = resetColors;
  document.querySelectorAll('input[name=cedit]').forEach(r => r.onchange = () => { colorEditing = r.value; drawColorPanel(); });
  const svDrag = e => {
    const c = $('#svCanvas'), r = c.getBoundingClientRect(), s = clamp((e.clientX - r.left) / r.width, 0, 1), v = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
    const [h] = rgbToHsv(...hexToRgb(state[colorEditing])), hh = rgbToHsv(...hexToRgb(state[colorEditing]))[1] ? h : hueMemo;
    setColor(colorEditing, rgbToHex(...hsvToRgb(hh, s, v)), true);
  };
  const hueDrag = e => {
    const c = $('#hueCanvas'), r = c.getBoundingClientRect(); hueMemo = clamp((e.clientX - r.left) / r.width, 0, 0.9999) * 360;
    const [, s, v] = rgbToHsv(...hexToRgb(state[colorEditing]));
    setColor(colorEditing, rgbToHex(...hsvToRgb(hueMemo, s || 1, v || 1)), true);
  };
  for (const [id, fn] of [['#svCanvas', svDrag], ['#hueCanvas', hueDrag]]) {
    const el = $(id);
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); fn(e); el._drag = true; });
    el.addEventListener('pointermove', e => { if (el._drag) fn(e); });
    el.addEventListener('pointerup', () => { el._drag = false; });
  }
  document.querySelectorAll('[data-c]').forEach(el => el.addEventListener('change', () => {
    const g = k => +$(`[data-c="${k}"]`).value;
    if (['h', 's', 'b'].includes(el.dataset.c)) { hueMemo = g('h'); setColor(colorEditing, rgbToHex(...hsvToRgb(clamp(g('h'), 0, 360), clamp(g('s'), 0, 100) / 100, clamp(g('b'), 0, 100) / 100)), true); }
    else setColor(colorEditing, rgbToHex(g('r'), g('g'), g('bb')));
  }));
  $('#cHex').addEventListener('change', () => { let v = $('#cHex').value.trim(); if (!v.startsWith('#')) v = '#' + v; if (/^#[0-9a-f]{6}$/i.test(v)) setColor(colorEditing, v); });
  const pal = $('#palette');
  for (const c of PALETTE) pal.append(swatchBtn(c));
  $('#addSwatch').onclick = () => { state.swatches = [...(state.swatches || []), state.fg]; refreshUserSwatches(); savePrefs(); };
  refreshUserSwatches();
  setColor('fg', state.fg); setColor('bg', state.bg);
}
function swatchBtn(c, removable) {
  const b = document.createElement('button'); b.style.background = c; b.title = `${c}　左键：前景色　右键/Alt：背景色${removable ? '　Ctrl+单击：删除' : ''}`;
  b.onclick = e => {
    if (removable && e.ctrlKey) { state.swatches = state.swatches.filter((s, i) => i !== +b.dataset.i); refreshUserSwatches(); savePrefs(); return; }
    setColor(e.altKey ? 'bg' : 'fg', c);
  };
  b.oncontextmenu = e => { e.preventDefault(); setColor('bg', c); };
  return b;
}
function refreshUserSwatches() {
  const box = $('#userSwatches'); box.innerHTML = '';
  (state.swatches || []).forEach((c, i) => { const b = swatchBtn(c, true); b.dataset.i = i; box.append(b); });
}
function swapColors() { const f = state.fg; setColor('fg', state.bg); setColor('bg', f); }
function resetColors() { setColor('fg', '#000000'); setColor('bg', '#ffffff'); }

/* ================================================================ 面板 */
function buildPanels() {
  // 页签切换、折叠、拖动停靠都由 dock.js 负责
  const bs = $('#blendSelect');
  for (const [v, t] of BLENDS) bs.append(new Option(t, v));
  bs.onchange = () => { for (const L of selectedRoots()) L.blend = bs.value; render(); pushHistory('混合模式'); bs.blur(); };
  const op = $('#layerOpacity');
  op.oninput = () => { for (const L of selectedRoots()) L.opacity = op.value / 100; $('#layerOpacityOut').value = op.value + '%'; requestRender(); };
  op.onchange = () => { pushHistory('图层不透明度'); op.blur(); };
  $('#snapBtn').onclick = () => takeSnapshot();
  $('#lockAlpha').onclick = () => LayerOps.lockAlpha();
  $('#lockPos').onclick = () => LayerOps.lockPos();
  $('#lockAll').onclick = () => LayerOps.lockAll();
  document.querySelectorAll('.panel-btns [data-act]').forEach(b => b.onclick = () => {
    if (b.dataset.act === 'adj') { showListFlyout(b, ADJ_LAYER_TYPES.map(([k, n]) => [k, n + '…', () => runCmd(() => newAdjustLayer(k))])); return; }
    runCmd({
      fx: layerStyleDialog, addMask: () => LayerOps.addMask(), clip: LayerOps.toggleClip, newLayer: LayerOps.newLayer, dupLayer: LayerOps.dupLayer,
      mergeDown: LayerOps.mergeDown, delLayer: LayerOps.delLayer, group: LayerOps.groupLayers,
    }[b.dataset.act]);
  });
  // 导航器
  const nav = $('#navCanvas');
  const navTo = e => {
    if (!nav._g) return;
    const r = nav.getBoundingClientRect(), g = nav._g, px = ((e.clientX - r.left) * nav.width / r.width - g.ox) / g.s, py = ((e.clientY - r.top) * nav.height / r.height - g.oy) / g.s;
    anchorView({ x: px, y: py }, viewport.clientWidth / 2, viewport.clientHeight / 2); applyView();
  };
  nav.addEventListener('pointerdown', e => { nav.setPointerCapture(e.pointerId); nav._drag = true; navTo(e); });
  nav.addEventListener('pointermove', e => { if (nav._drag) navTo(e); });
  nav.addEventListener('pointerup', () => { nav._drag = false; });
  const nz = $('#navZoom'), toZ = v => 0.02 * Math.pow(64 / 0.02, v / 1000);
  nz.oninput = () => zoomAt(toZ(+nz.value));
  $('#navIn').onclick = () => zoomStep(1); $('#navOut').onclick = () => zoomStep(-1);
  $('#histChannel').onchange = () => scheduleAux();
  initLayerDnD(); initPathsPanel(); initActionsPanel(); initChannelsPanel(); initPropsPanel();   // 后两个在 panels2.js
}
function togglePanelsAll() { $('#app').classList.toggle('hide-panels'); setTimeout(resizeOverlay, 30); scheduleAux(); }
function resetWorkspace() { $('#app').classList.remove('hide-panels'); Dock.reset(); setTimeout(resizeOverlay, 30); }

function fixParents() { const ids = new Set(doc.layers.map(l => l.id)); for (const L of doc.layers) if (L.parent != null && !ids.has(L.parent)) L.parent = null; }
function dropLayer(from, target, where, label = '移动图层') {
  const L = doc.layers[from], T = doc.layers[target];
  if (!L || !T || L === T) return;
  if (L.type === 'group' && descendantsOf(L).includes(T)) return;
  doc.layers.splice(from, 1);
  const ti = doc.layers.indexOf(T);
  if (where === 'into') { L.parent = T.id; T.collapsed = false; doc.layers.splice(ti, 0, L); }
  else { L.parent = T.parent ?? null; doc.layers.splice(where === 'above' ? ti + 1 : ti, 0, L); }
  doc.active = doc.layers.indexOf(L); doc.editMask = false;
  render(); pushHistory(label);
}
function layerRow(L, i, depth) {
  const active = i === doc.active, isGroup = L.type === 'group', isAdj = L.type === 'adjust';
  const li = document.createElement('li');
  li.className = 'layer' + (active ? ' active' : isLayerSelected(L) ? ' multi' : '') + (L.clip ? ' clipped' : '') + (isGroup ? ' group' : '') + (ancestorsHidden(L) ? ' dimmed' : '');
  li.dataset.i = i; li.draggable = true; li.style.paddingLeft = (6 + depth * 16 + (L.clip ? 8 : 0)) + 'px';
  const thumb = isGroup ? `<button class="twisty" title="展开/折叠">${L.collapsed ? '▸' : '▾'}</button><span class="ficon">📁</span>`
    : isAdj ? `<span class="adjicon thumb ${active && !doc.editMask ? 'target' : ''}" title="双击修改调整">◑</span>`
    : `<canvas class="thumb ${active && !doc.editMask ? 'target' : ''}" width="40" height="30" title="单击：编辑图层　Ctrl+单击：载入选区${L.text ? '　双击：编辑文字' : L.shape ? '　双击：编辑形状' : ''}"></canvas>`;
  li.innerHTML = `<button class="eye ${L.visible ? '' : 'off'}" title="显示/隐藏（Alt+单击：只显示此图层）"><svg viewBox="0 0 24 24">${ICONS.eye}</svg></button>${L.clip ? '<span class="clip-arrow">↳</span>' : ''}
    ${thumb}
    ${L.mask ? `<canvas class="mthumb ${active && doc.editMask ? 'target' : ''} ${L.mask.enabled ? '' : 'disabled'}" width="40" height="30" title="单击：编辑蒙版　Shift+单击：停用/启用　Ctrl+单击：载入选区"></canvas>` : ''}
    <div class="lname"></div><span class="badges"></span>`;
  const nm = $('.lname', li); nm.textContent = (L.text ? 'T  ' : L.shape ? '◆  ' : '') + L.name;
  if (L.opacity < 1 || L.blend !== 'source-over') nm.append(Object.assign(document.createElement('div'), { className: 'meta', textContent: `${blendName(L.blend)} · ${Math.round(L.opacity * 100)}%` }));
  const badges = $('.badges', li);
  if (fxActive(L.fx)) badges.append(Object.assign(document.createElement('span'), { className: 'fxb', textContent: 'fx', title: '双击编辑图层样式', ondblclick: e => { e.stopPropagation(); doc.active = i; layerStyleDialog(); } }));
  if (L.lockAll) badges.append(Object.assign(document.createElement('span'), { textContent: '🔒' }));
  else if (L.lockPos) badges.append(Object.assign(document.createElement('span'), { textContent: '✥', title: '位置已锁定' }));
  else if (L.lockAlpha) badges.append(Object.assign(document.createElement('span'), { textContent: '▦', title: '透明像素已锁定' }));
  const drawThumb = (cv, src, isMask) => {
    const tc = cv.getContext('2d'), s = Math.min(40 / doc.w, 30 / doc.h), dw = doc.w * s, dh = doc.h * s;
    if (isMask) { tc.fillStyle = '#000'; tc.fillRect((40 - dw) / 2, (30 - dh) / 2, dw, dh); }
    tc.drawImage(src, (40 - dw) / 2, (30 - dh) / 2, dw, dh);
  };
  if (!isGroup && !isAdj) drawThumb($('canvas.thumb', li), L.canvas);
  const mth = $('.mthumb', li); if (mth) drawThumb(mth, L.mask.canvas, true);
  li.onclick = e => {
    if (e.target.closest('.eye')) return;
    if (e.target.classList.contains('twisty')) { LayerOps.toggleCollapse(L); return; }
    if (e.target.classList.contains('thumb') && e.ctrlKey && !isGroup && !isAdj) { LayerOps.loadAlpha(L); return; }
    if (e.target.classList.contains('mthumb')) {
      if (e.ctrlKey) { setSel(cloneCanvas(L.mask.canvas)); return; }
      if (e.shiftKey) { doc.active = i; LayerOps.toggleMask(); return; }
      if (tf) commitTransform(); doc.active = i; doc.editMask = true; refreshLayers(); updateStatus(); return;
    }
    if (e.altKey && !isGroup) { doc.active = i; LayerOps.toggleClip(); return; }
    if (tf && i !== doc.active) commitTransform();
    clickSelect(L, e); refreshLayers(); updateStatus(); drawOverlay();
  };
  li.ondblclick = e => {
    if (e.target.closest('.eye') || e.target.classList.contains('fxb') || e.target.classList.contains('twisty')) return;
    doc.active = i;
    if (isAdj && !e.target.closest('.lname') && !e.target.classList.contains('mthumb')) editAdjustLayer(L, false);
    else if (L.text && e.target.classList.contains('thumb')) editTextLayer(L, false);
    else if (L.shape && e.target.classList.contains('thumb')) editShapeLayer(L);
    else if (e.target.closest('.lname') || isGroup) LayerOps.rename();
    else layerStyleDialog();
  };
  $('.eye', li).onclick = e => {
    if (e.altKey) { const only = doc.layers.every((l, k) => k === i || !l.visible || l.type === 'group'); doc.layers.forEach((l, k) => { if (l.type !== 'group') l.visible = only || k === i; }); }
    else L.visible = !L.visible;
    render(); pushHistory(L.visible ? '显示图层' : '隐藏图层');
  };
  li.ondragstart = e => { e.dataTransfer.setData('text/layer', String(i)); e.dataTransfer.effectAllowed = 'move'; };
  return li;
}
function refreshLayers() {
  if (!doc) return;
  const ul = $('#layerList'); ul.innerHTML = '';
  const addRows = (pid, depth) => {
    const kids = doc.layers.map((L, i) => ({ L, i })).filter(o => (o.L.parent ?? null) === pid).reverse();
    for (const { L, i } of kids) { ul.append(layerRow(L, i, depth)); if (L.type === 'group' && !L.collapsed) addRows(L.id, depth + 1); }
  };
  addRows(null, 0);
  const L = activeLayer();
  $('#blendSelect').value = L.blend;
  $('#layerOpacity').value = Math.round(L.opacity * 100);
  $('#layerOpacityOut').value = Math.round(L.opacity * 100) + '%';
  $('#lockAlpha').classList.toggle('on', L.lockAlpha); $('#lockAll').classList.toggle('on', L.lockAll); $('#lockPos').classList.toggle('on', !!L.lockPos);
  refreshAlignStrip();
  setTimeout(() => refreshProps(), 0);
  $('#layerTarget').textContent = doc.quickMask ? '快速蒙版' : multiSelected() ? `已选 ${selectedRoots().length} 个图层` : L.type === 'group' ? '图层组' : L.type === 'adjust' ? '调整图层' : doc.editMask && L.mask ? '正在编辑：图层蒙版' : L.text ? '文字图层' : L.shape ? '形状图层' : '';
}
function initLayerDnD() {
  const ul = $('#layerList');
  const zone = (li, e) => {
    const r = li.getBoundingClientRect(), f = (e.clientY - r.top) / r.height;
    if (li.classList.contains('group')) return f < 0.28 ? 'above' : f > 0.72 ? 'below' : 'into';
    return f < 0.5 ? 'above' : 'below';
  };
  const clear = () => ul.querySelectorAll('.drop-above,.drop-below,.drop-into').forEach(x => x.classList.remove('drop-above', 'drop-below', 'drop-into'));
  ul.addEventListener('dragover', e => { e.preventDefault(); clear(); const li = e.target.closest('.layer'); if (li) li.classList.add('drop-' + zone(li, e)); });
  ul.addEventListener('dragleave', e => { if (!ul.contains(e.relatedTarget)) clear(); });
  ul.addEventListener('drop', e => {
    e.preventDefault(); e.stopPropagation(); clear();
    const from = +e.dataTransfer.getData('text/layer'), li = e.target.closest('.layer');
    if (isNaN(from) || !li) return;
    dropLayer(from, +li.dataset.i, zone(li, e));
  });
}

/* ---------------------------------------------------------------- 调整图层 */
const ADJ_LAYER_TYPES = [['brightness', '亮度/对比度'], ['levels', '色阶'], ['curves', '曲线'], ['exposure', '曝光度'], ['vibrance', '自然饱和度'], ['hueSat', '色相/饱和度'],
  ['colorBalance', '色彩平衡'], ['blackWhite', '黑白'], ['photoFilter', '照片滤镜'], ['invert', '反相'], ['posterize', '色调分离'], ['threshold', '阈值'], ['gradientMap', '渐变映射'], ['desaturate', '去色']];
async function newAdjustLayer(type) {
  if (tf) commitTransform();
  if (doc.quickMask) exitQuickMask();
  const def = adjDef(type); if (!def) return;
  const L = createLayer(`${def.label.replace('…', '')} ${++doc.layerCounter}`);
  L.type = 'adjust'; L.adj = { type, vals: {} }; L.mask = createMask(doc.w, doc.h, true);
  if (doc.sel) { L.mask.ctx.clearRect(0, 0, doc.w, doc.h); L.mask.ctx.drawImage(doc.sel.mask, 0, 0); doc.lastSel = doc.sel.mask; doc.sel = null; }
  insertLayer(L); refreshLayers();
  if (!(await editAdjustLayer(L, true))) {
    doc.layers.splice(doc.layers.indexOf(L), 1); doc.active = clamp(doc.active - 1, 0, doc.layers.length - 1); doc.layerCounter--; render(); refreshLayers(); return;
  }
  pushHistory('新建调整图层');
}
async function editAdjustLayer(L, isNew) {
  const def = adjDef(L.adj.type); if (!def) return false;
  if (!def.fields) { render(); return true; }
  const before = structuredClone(L.adj.vals);
  let fields = typeof def.fields === 'function' ? def.fields(comp) : def.fields;
  fields = fields.map(f => (f.key && f.key in L.adj.vals ? { ...f, value: structuredClone(L.adj.vals[f.key]) } : f));
  const v = await showDialog({ title: `${def.label.replace('…', '')}（调整图层）`, fields, wide: def.opts && def.opts.wide, onChange: vv => { L.adj.vals = vv; requestRender(); } });
  if (!v) { L.adj.vals = before; render(); return false; }
  L.adj.vals = v; render(); if (!isNew) pushHistory('修改调整图层');
  return true;
}
function showListFlyout(anchor, items) {
  const f = $('#flyout'), r = anchor.getBoundingClientRect();
  f.innerHTML = items.map(([, n], k) => `<button data-k="${k}"><span>${esc(n)}</span></button>`).join('');
  f.hidden = false;
  const h = f.offsetHeight;
  f.style.left = Math.min(r.left, innerWidth - 220) + 'px'; f.style.top = Math.max(4, r.top - h - 4) + 'px';
  f.querySelectorAll('button').forEach(b => b.onclick = () => { hideFlyout(); items[+b.dataset.k][2](); });
}

/* ---------------------------------------------------------------- 路径面板 */
function refreshPaths() {
  const ul = $('#pathList'); if (!ul || !doc) return;
  ul.innerHTML = '';
  doc.paths.forEach((P, i) => {
    const li = document.createElement('li'); li.className = 'pathrow' + (i === doc.activePath ? ' active' : '');
    li.innerHTML = `<canvas width="40" height="30"></canvas><span class="${P.work ? 'work' : ''}"></span>`;
    $('span', li).textContent = P.name;
    const cv = $('canvas', li), x = cv.getContext('2d'), s = Math.min(40 / doc.w, 30 / doc.h);
    x.fillStyle = '#fff'; x.fillRect((40 - doc.w * s) / 2, (30 - doc.h * s) / 2, doc.w * s, doc.h * s);
    x.translate((40 - doc.w * s) / 2, (30 - doc.h * s) / 2); x.scale(s, s); x.fillStyle = '#555'; x.fill(pathToPath2D(P), 'evenodd');
    li.onclick = e => { e.stopPropagation(); doc.activePath = i; refreshPaths(); drawOverlay(); };
    li.ondblclick = async () => {
      const v = await showDialog({ title: P.work ? '存储路径' : '重命名路径', fields: [{ key: 'name', label: '名称', type: 'text', value: P.work ? `${I18N.name('路径')} ${doc.paths.filter(p => !p.work).length + 1}` : P.name }] });
      if (v && v.name.trim()) { P.name = v.name.trim(); P.work = false; refreshPaths(); recordSoon('存储路径'); }
    };
    ul.append(li);
  });
  if (!doc.paths.length) ul.innerHTML = '<li class="empty">用钢笔工具 (P) 绘制路径</li>';
}
function initPathsPanel() {
  $('#pathList').addEventListener('click', e => { if (e.target === $('#pathList')) { doc.activePath = -1; refreshPaths(); drawOverlay(); } });
  document.querySelectorAll('[data-pact]').forEach(b => b.onclick = () => runCmd({
    fill: () => paintPath('fill'), stroke: () => paintPath('stroke'), sel: () => pathToSelection(), fromSel: selectionToPath,
    new: () => { doc.paths.push({ name: `${I18N.name('路径')} ${doc.paths.filter(p => !p.work).length + 1}`, subs: [] }); doc.activePath = doc.paths.length - 1; refreshPaths(); setTool('pen'); recordSoon('新建路径'); },
    del: () => { if (doc.activePath < 0) return; doc.paths.splice(doc.activePath, 1); doc.activePath = -1; refreshPaths(); drawOverlay(); recordSoon('删除路径'); },
  }[b.dataset.pact]));
}

/* ---------------------------------------------------------------- 动作（录制 / 播放） */
let actions = [], actionSel = 0, recording = null, lastMenuStep = null, playing = false;
const NO_RECORD = path => ['文件', '视图', '窗口', '帮助'].includes(path[0]) || /^(还原|重做)/.test(path[1] || '');
function loadActions() {
  try { actions = JSON.parse(localStorage.getItem('pixelforge.actions') || 'null'); } catch (e) { actions = null; }
  if (!Array.isArray(actions)) actions = [
    { name: '复古照片', steps: [{ type: 'effect', label: '怀旧', vals: {} }, { type: 'effect', label: '暗角', vals: { a: 60, r: 50 } }, { type: 'effect', label: '添加杂色', vals: { a: 8, mono: true, gauss: true } }] },
    { name: '自动修饰', steps: [{ type: 'effect', label: '自动色调', vals: {} }, { type: 'effect', label: '自然饱和度', vals: { v: 25, s: 0 } }, { type: 'effect', label: 'USM 锐化', vals: { a: 80, r: 1.5, t: 2 } }] },
    { name: '黑白高对比', steps: [{ type: 'effect', label: '去色', vals: {} }, { type: 'effect', label: '亮度/对比度', vals: { b: 0, c: 35 } }] },
  ];
}
function saveActions() { try { localStorage.setItem('pixelforge.actions', JSON.stringify(actions)); } catch (e) { /* ignore */ } }
function recordMenuStep(path) {
  if (!recording || playing || !path || NO_RECORD(path)) return;
  lastMenuStep = { type: 'menu', path, label: path.slice(1).join(' > ') };
  recording.steps.push(lastMenuStep); saveActions(); refreshActions();
}
function recordEffectStep(label, vals) {
  if (!recording || playing) return;
  const step = { type: 'effect', label, vals: structuredClone(vals) }, st = recording.steps;
  if (lastMenuStep && st[st.length - 1] === lastMenuStep) st[st.length - 1] = step; else st.push(step);
  lastMenuStep = null; saveActions(); refreshActions();
}
function recordEffectCancel() {
  if (!recording || !lastMenuStep) return;
  const st = recording.steps; if (st[st.length - 1] === lastMenuStep) st.pop();
  lastMenuStep = null; saveActions(); refreshActions();
}
function findMenuFn(path) {
  let items = (MENUS().find(m => m[0] === path[0]) || [])[1]; if (!items) return null;
  for (let i = 1; i < path.length; i++) {
    const it = items.find(x => x !== '-' && x[0] === path[i]); if (!it) return null;
    if (Array.isArray(it[1])) items = it[1]; else return i === path.length - 1 ? it[2] : null;
  }
  return null;
}
async function playAction(A) {
  if (!A) return;
  if (recording) { toast('请先停止录制'); return; }
  if (!A.steps.length) { toast('该动作没有步骤'); return; }
  playing = true;
  try {
    for (const step of A.steps) {
      if (step.type === 'effect') {
        const d = effectByLabel(step.label);
        if (!d) { toast('找不到命令：' + step.label); continue; }
        await runEffect(d.label, d.fields, d.makeEffect, { ...d.opts, reuse: step.vals });
      } else {
        const fn = findMenuFn(step.path);
        if (!fn) { toast('找不到菜单项：' + step.label); continue; }
        if (tf) commitTransform();
        await fn();
      }
      await new Promise(r => setTimeout(r, 0));
    }
    toast(`动作「${A.name}」播放完毕`);
  } catch (e) { console.error(e); toast('动作执行出错'); }
  finally { playing = false; }
}
function refreshActions() {
  const ul = $('#actionList'); if (!ul) return;
  ul.innerHTML = '';
  actions.forEach((A, i) => {
    const li = document.createElement('li'); li.className = 'action' + (i === actionSel ? ' active' : '');
    li.innerHTML = `<div class="ahead"><span class="arec">${recording === A ? '●' : ''}</span><span class="aname"></span><span class="acount">${A.steps.length} 步</span></div>`;
    $('.aname', li).textContent = A.name;
    if (i === actionSel) {
      const steps = document.createElement('ol'); steps.className = 'asteps';
      A.steps.forEach((s, k) => {
        const st = document.createElement('li'); st.innerHTML = `<span></span><button title="删除此步骤">×</button>`;
        $('span', st).textContent = s.label + (s.type === 'effect' && Object.keys(s.vals || {}).length ? '  ⚙' : '');
        $('button', st).onclick = e => { e.stopPropagation(); A.steps.splice(k, 1); saveActions(); refreshActions(); };
        steps.append(st);
      });
      li.append(steps);
    }
    li.onclick = () => { actionSel = i; refreshActions(); };
    li.ondblclick = async e => {
      if (e.target.closest('.asteps')) return;
      const v = await showDialog({ title: '动作名称', fields: [{ key: 'name', label: '名称', type: 'text', value: A.name }] });
      if (v && v.name.trim()) { A.name = v.name.trim(); saveActions(); refreshActions(); }
    };
    ul.append(li);
  });
  document.querySelectorAll('[data-aact="record"]').forEach(b => b.classList.toggle('rec', !!recording));
  if (doc) updateStatus();
}
function initActionsPanel() {
  loadActions();
  document.querySelectorAll('[data-aact]').forEach(b => b.onclick = async () => {
    const a = b.dataset.aact;
    if (a === 'new') {
      const v = await showDialog({ title: '新建动作', fields: [{ key: 'name', label: '名称', type: 'text', value: `动作 ${actions.length + 1}` }], okText: '开始录制' });
      if (!v) return;
      actions.push({ name: v.name || '动作', steps: [] }); actionSel = actions.length - 1; recording = actions[actionSel]; saveActions();
      toast('正在录制：通过菜单执行的命令和所有调整/滤镜会被记录');
    } else if (a === 'record') { if (actions[actionSel]) { recording = actions[actionSel]; toast(`开始录制到「${recording.name}」`); } }
    else if (a === 'stop') { if (recording) toast(`已停止录制「${recording.name}」`); recording = null; lastMenuStep = null; }
    else if (a === 'play') playAction(actions[actionSel]);
    else if (a === 'del') { if (!actions[actionSel]) return; if (recording === actions[actionSel]) recording = null; actions.splice(actionSel, 1); actionSel = Math.max(0, actionSel - 1); saveActions(); }
    refreshActions();
  });
  refreshActions();
}
function refreshHistory() {
  if (!doc) return;
  const ul = $('#historyList'); ul.innerHTML = '';
  (doc.snapshots || []).forEach((sn, i) => {
    const li = document.createElement('li'); li.className = 'snap';
    li.innerHTML = '<span class="hsrc">📷</span><span class="hl"></span><button class="snapdel" title="删除快照">×</button>';
    $('.hl', li).textContent = sn.name;
    li.onclick = e => { if (e.target.classList.contains('snapdel')) { e.stopPropagation(); deleteSnapshot(i); return; } restoreSnapshot(i); };
    ul.append(li);
  });
  doc.hist.list.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = i === doc.hist.index ? 'current' : i > doc.hist.index ? 'future' : '';
    li.innerHTML = `<span class="hsrc ${i === doc.histSource ? 'on' : ''}" title="设置历史记录画笔的源">${i === doc.histSource ? '✎' : ''}</span><span class="hl"></span>`;
    $('.hl', li).textContent = s.label;
    li.onclick = e => { if (e.target.classList.contains('hsrc')) { doc.histSource = i; refreshHistory(); return; } restoreHistory(i); };
    ul.append(li);
  });
  const cur = ul.children[doc.hist.index + (doc.snapshots || []).length]; if (cur) cur.scrollIntoView({ block: 'nearest' });
}
function refreshTabs() {
  const bar = $('#tabbar'); bar.innerHTML = '';
  for (const d of docs) {
    const t = document.createElement('div'); t.className = 'doctab' + (d === doc ? ' on' : '');
    t.innerHTML = `<span class="tname"></span><button class="tclose" title="关闭 (Ctrl+W)">×</button>`;
    $('.tname', t).textContent = `${d.name}${isDirty(d) ? ' *' : ''} @ ${Math.round(d.view.zoom * 100)}%`;
    t.onclick = e => { if (e.target.classList.contains('tclose')) closeDoc(d); else switchDoc(d); };
    t.onauxclick = e => { if (e.button === 1) closeDoc(d); };
    bar.append(t);
  }
  const add = document.createElement('button'); add.className = 'tabadd'; add.textContent = '＋'; add.title = '新建文档 (Ctrl+N)'; add.onclick = newDocDialog;
  bar.append(add);
  if (doc) updateTitle();
}
function historyChanged() { refreshLayers(); refreshHistory(); refreshTabs(); }
function selectionChanged() { drawOverlay(); updateStatus(); }

let auxTimer = null;
function scheduleAux() { clearTimeout(auxTimer); auxTimer = setTimeout(updateAux, 160); }
function updateAux() {
  if (!doc) return;
  if (Dock.pageVisible('navigator')) drawNavigator();
  if (Dock.pageVisible('histogram')) drawHistogramPanel();
  refreshChannels(); refreshProps();   // 只在面板显示时才真正刷新
  const nz = $('#navZoom'); nz.value = Math.log(doc.view.zoom / 0.02) / Math.log(64 / 0.02) * 1000;
  $('#navZoomText').textContent = Math.round(doc.view.zoom * 100) + '%';
  refreshTabs();
}
function drawNavigator() {
  const cv = $('#navCanvas'), x = cv.getContext('2d'), W = cv.width, H = cv.height;
  x.clearRect(0, 0, W, H);
  const s = Math.min(W / doc.w, H / doc.h), ox = (W - doc.w * s) / 2, oy = (H - doc.h * s) / 2;
  cv._g = { s, ox, oy };
  x.fillStyle = '#fff'; x.fillRect(ox, oy, doc.w * s, doc.h * s);
  x.imageSmoothingQuality = 'high'; x.drawImage(comp, ox, oy, doc.w * s, doc.h * s);
  const v = doc.view, z = v.zoom;
  x.strokeStyle = '#ff3b3b'; x.lineWidth = 1.5;
  const vw = viewport.clientWidth, vh = viewport.clientHeight;   // 可见区域四角（旋转视图时是斜的四边形）
  x.beginPath(); [[0, 0], [vw, 0], [vw, vh], [0, vh]].forEach(([sx, sy], i) => { const q = screenToDoc(sx, sy); x[i ? 'lineTo' : 'moveTo'](ox + q.x * s, oy + q.y * s); }); x.closePath(); x.stroke();
}
function drawHistogramPanel() {
  const H = histogramOf(comp, 120000), ch = $('#histChannel').value;
  drawHistInto($('#histCanvas'), H, ch);
  const arr = ch === 'rgb' ? H.l : H[ch]; let sum = 0, sq = 0, n = 0, med = 0, acc = 0;
  for (let i = 0; i < 256; i++) { sum += i * arr[i]; sq += i * i * arr[i]; n += arr[i]; }
  for (let i = 0; i < 256; i++) { acc += arr[i]; if (acc >= n / 2) { med = i; break; } }
  const mean = n ? sum / n : 0;
  $('#histStats').textContent = `平均值 ${mean.toFixed(1)}　标准偏差 ${n ? Math.sqrt(sq / n - mean * mean).toFixed(1) : 0}　中间值 ${med}　像素 ${n}`;
}
let infoQueued = false;
function updateInfo() {
  if (infoQueued) return; infoQueued = true;
  requestAnimationFrame(() => {
    infoQueued = false;
    const g = $('#infoGrid'); if (!g || !doc) return;
    let rgb = '—', hsb = '—', hex = '—';
    if (cursorPos && cursorPos.x >= 0 && cursorPos.y >= 0 && cursorPos.x < doc.w && cursorPos.y < doc.h) {
      const d = compCtx.getImageData(Math.floor(cursorPos.x), Math.floor(cursorPos.y), 1, 1).data;
      if (d[3]) { const [h, s, v] = rgbToHsv(d[0], d[1], d[2]); rgb = `${d[0]}, ${d[1]}, ${d[2]}`; hsb = `${Math.round(h)}°, ${Math.round(s * 100)}%, ${Math.round(v * 100)}%`; hex = rgbToHex(d[0], d[1], d[2]); }
      else rgb = '透明';
    }
    const b = doc.sel && doc.sel.bounds;
    g.innerHTML = [['R G B', rgb], ['H S B', hsb], ['十六进制', hex], ['X / Y', cursorPos ? `${Math.floor(cursorPos.x)}, ${Math.floor(cursorPos.y)} px` : '—'],
      ['选区', b ? `${b.w} × ${b.h} px @ ${b.x}, ${b.y}` : '—'], ['文档', `${doc.w} × ${doc.h} px · ${doc.layers.length} 个图层`]]
      .map(([k, v]) => `<span>${k}</span><b>${esc(v)}</b>`).join('');
  });
}

/* ================================================================ 状态栏 */
function updateStatus(rect) {
  if (!doc) return;
  $('#stZoom').textContent = `${Math.round(doc.view.zoom * 1000) / 10}%`;
  $('#stSize').textContent = `${doc.w} × ${doc.h} px`;
  $('#stPos').textContent = cursorPos ? `X ${Math.floor(cursorPos.x)}  Y ${Math.floor(cursorPos.y)}` : '';
  const r = rect || (doc.sel && doc.sel.bounds);
  $('#stSel').textContent = r ? `选区 ${Math.round(Math.abs(r.w))} × ${Math.round(Math.abs(r.h))}` : '';
  const L = activeLayer();
  $('#stMode').textContent = (recording ? '● 正在录制动作「' + recording.name + '」　' : '') + (doc.quickMask ? '● 快速蒙版' : doc.editMask && L && L.mask ? '● 编辑图层蒙版' : '');
  $('#stHint').textContent = `${TOOLS[state.tool].name}　·　F1 快捷键`;
  updateInfo();
}

/* ================================================================ 指针交互 */
viewport.addEventListener('pointerdown', e => {
  if (drag || !doc) return;
  hideFlyout(); closeMenus();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  viewport.setPointerCapture(e.pointerId);
  const r = viewport.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  if (e.button === 0 && state.showRulers && (sx < RULER || sy < RULER)) {
    if (sx < RULER && sy < RULER) return;
    const p = toDoc(e), g = { axis: sy < RULER ? 'h' : 'v', pos: Math.round(sy < RULER ? p.y : p.x) };
    doc.guides.push(g); state.showGuides = true; drag = { tool: '__guide', guide: g }; return;
  }
  const p = toDoc(e);
  if (e.button === 1 || (e.button === 0 && (spaceDown || state.tool === 'hand'))) {
    drag = { pan: true, sx: e.clientX, sy: e.clientY, vx: doc.view.x, vy: doc.view.y }; updateCursor(); drawOverlay(); return;
  }
  if (e.button !== 0) return;
  if (tf) { drag = { tool: '__tf' }; transformHandler.down(p, e); return; }
  const h = toolHandlers[state.tool]; if (!h || !h.down) return;
  drag = { tool: state.tool };
  if (h.down(p, e) === false) drag = null;
});
viewport.addEventListener('pointermove', e => {
  if (!doc) return;
  cursorPos = toDoc(e);
  if (drag && drag.pan) { doc.view.x = drag.vx + e.clientX - drag.sx; doc.view.y = drag.vy + e.clientY - drag.sy; applyView(); return; }
  if (drag) {
    if (drag.tool === '__guide') { const g = drag.guide; g.pos = Math.round(g.axis === 'v' ? cursorPos.x : cursorPos.y); }
    else if (drag.tool === '__tf') transformHandler.move(cursorPos, e);
    else {
      const h = toolHandlers[drag.tool];
      if (h && h.move) {
        const evs = TOOLS[drag.tool].paint && e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        for (const ev of (evs.length ? evs : [e])) h.move(toDoc(ev), ev);
      }
    }
  } else updateCursor(cursorPos);
  drawOverlay(); updateStatus(drag && drag.rect ? drag.rect : drag && drag.crop && cropState ? cropState.rect : undefined);
});
function endPointer(e) {
  if (!drag) return;
  const d = drag;
  try {
    if (d.tool === '__guide') finishGuideDrag(d.guide, e);
    else if (d.tool === '__tf') transformHandler.up();
    else if (!d.pan) { const h = toolHandlers[d.tool]; if (h && h.up) h.up(toDoc(e), e); }
  } finally { drag = null; updateCursor(); drawOverlay(); }
}
viewport.addEventListener('pointerup', endPointer);
viewport.addEventListener('pointercancel', endPointer);
viewport.addEventListener('pointerleave', () => { if (!drag) { cursorPos = null; drawOverlay(); updateStatus(); } });
viewport.addEventListener('dblclick', e => {
  const p = toDoc(e);
  if (tf) { if (tfHandleAt(p) === 'inside') commitTransform(); return; }
  if (state.tool === 'crop' && cropState) applyCrop();
  else if (state.tool === 'polyLasso' && polyPts) finishPoly();
  else if (state.tool === 'move') { const L = textLayerAt(p); if (L) { doc.active = doc.layers.indexOf(L); refreshLayers(); editTextLayer(L, false); } }
});
viewport.addEventListener('contextmenu', e => e.preventDefault());
viewport.addEventListener('wheel', e => {
  e.preventDefault(); if (!doc) return;
  const r = viewport.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  if (e.ctrlKey || e.altKey) zoomAt(doc.view.zoom * Math.exp(-e.deltaY * 0.0015), sx, sy);
  else { const dx = e.shiftKey ? e.deltaY : e.deltaX, dy = e.shiftKey ? 0 : e.deltaY; doc.view.x -= dx; doc.view.y -= dy; applyView(); }
}, { passive: false });

document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', async e => {
  e.preventDefault();
  const onTabs = !!e.target.closest('#tabbar');
  for (const f of [...e.dataTransfer.files]) await handleFile(f, onTabs || f.name.toLowerCase().endsWith('.pfp') ? 'open' : 'layer');
});

/* ================================================================ 键盘 */
document.addEventListener('keydown', e => {
  if (!$('#modal').hidden || !doc) return;
  const tg = e.target, typing = tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || (tg.tagName === 'INPUT' && !['range', 'checkbox', 'color', 'radio'].includes(tg.type));
  if (typing) { if (e.key === 'Escape') tg.blur(); return; }
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), code = e.code;
  const run = fn => { e.preventDefault(); closeMenus(); runCmd(fn); };
  if (code === 'Space') { e.preventDefault(); if (!spaceDown) { spaceDown = true; updateCursor(); drawOverlay(); } return; }
  if (e.key === 'F1') return run(showHelp);
  if (e.key === 'F5' && e.shiftKey) return run(fillDialog);
  if (e.key === 'F6' && e.shiftKey) return run(() => modifySel('feather'));
  if (e.key === 'Tab' && !ctrl) { e.preventDefault(); togglePanelsAll(); return; }
  if (ctrl && e.key === 'Tab') { e.preventDefault(); const i = docs.indexOf(doc); switchDoc(docs[(i + (e.shiftKey ? -1 : 1) + docs.length) % docs.length]); return; }

  if (ctrl) {
    const A = e.altKey, Sh = e.shiftKey;
    const map = {
      z: () => (Sh ? redo() : undo()), y: redo, n: () => (Sh ? (A ? LayerOps.newLayer() : LayerOps.newLayerDialog()) : newDocDialog()),
      o: () => openFiles(Sh ? 'layer' : 'open'), w: () => (Sh && A ? exportDialog(false) : A ? closeAllDocs() : closeDoc()),
      s: () => (Sh && A ? exportDialog(true) : Sh ? saveAsDialog() : saveDoc()),
      a: () => (A ? selectAllLayers() : selectAll()), d: () => (Sh ? reselect() : deselect()), t: startTransform, h: () => toggleState('showExtras'), r: () => toggleState('showRulers'),
      i: () => (A ? imageSizeDialog() : Sh ? invertSelection() : ADJUST.invert()), c: () => (A ? canvasSizeDialog() : copySel(false, Sh)), x: () => (Sh ? liquifyDialog() : copySel(true)),
      enter: () => pathToSelection(), p: printDialog, k: preferencesDialog,
      v: () => paste(Sh), j: () => LayerOps.viaCopy(Sh), e: () => (Sh && A ? LayerOps.stampVisible() : Sh ? LayerOps.mergeVisible() : LayerOps.mergeDown()),
      g: () => (A ? LayerOps.toggleClip() : Sh ? LayerOps.ungroup() : LayerOps.groupLayers()), l: () => (Sh && A ? ADJUST.autoContrast() : Sh ? ADJUST.autoTone() : ADJUST.levels()),
      m: ADJUST.curves, u: () => (Sh ? ADJUST.desaturate() : ADJUST.hueSat()), b: () => (Sh && A ? ADJUST.blackWhite() : Sh ? ADJUST.autoColor() : ADJUST.colorBalance()),
      f: () => (Sh ? fadeDialog() : A ? repeatLastFilter() : null), '0': () => fitView(), '1': () => zoomAt(1),
      '2': () => selectChannel('rgb'), '3': () => selectChannel('r'), '4': () => selectChannel('g'), '5': () => selectChannel('b'),
      '6': () => selectChannel('a0'), '7': () => selectChannel('a1'), '8': () => selectChannel('a2'), '9': () => selectChannel('a3'), '=': () => zoomStep(1), '+': () => zoomStep(1), '-': () => zoomStep(-1),
      "'": () => toggleState('showGrid'), ';': () => (Sh ? toggleState('snap', '对齐') : toggleState('showGuides')), '/': LayerOps.lockAll,
      ']': () => (Sh ? LayerOps.toFront() : LayerOps.layerUp()), '}': LayerOps.toFront, '[': () => (Sh ? LayerOps.toBack() : LayerOps.layerDown()), '{': LayerOps.toBack,
      backspace: () => quickFill(state.bg, '填充背景色'), delete: () => quickFill(state.bg, '填充背景色'),
    };
    let key = k; if (code.startsWith('Digit')) key = code.slice(5); if (code === 'Equal') key = '='; if (code === 'Minus') key = '-';
    if (code === 'BracketRight') key = ']'; if (code === 'BracketLeft') key = '['; if (code === 'Semicolon') key = ';'; if (code === 'Quote') key = "'";
    if (map[key]) return run(map[key]);
    return;
  }
  if (e.altKey && (e.key === 'Backspace' || e.key === 'Delete')) return run(() => quickFill(state.fg, '填充前景色'));
  if (e.altKey) { e.preventDefault(); return; }
  if (e.key === 'Enter') {
    if (tf) return run(commitTransform);
    if (polyPts) return run(finishPoly);
    if (cropState) return run(applyCrop);
    if (state.tool === 'pen') { e.preventDefault(); finishPathSub(); }
    return;
  }
  if (e.key === 'Escape') {
    if (tf) return run(cancelTransform);
    if (polyPts) { polyPts = null; drawOverlay(); return; }
    if (cropState) return run(cancelCrop);
    if (state.tool === 'pen') finishPathSub();
    if (state.tool === 'rotateView') setViewRotation(0);
    return;
  }
  if ((e.key === 'Backspace') && polyPts) { e.preventDefault(); polyPts.pts.pop(); if (!polyPts.pts.length) polyPts = null; drawOverlay(); return; }
  if ((e.key === 'Backspace' || e.key === 'Delete') && state.tool === 'pen' && deleteLastAnchor()) { e.preventDefault(); return; }
  if ((e.key === 'Backspace' || e.key === 'Delete') && (state.tool === 'pathSelect' || state.tool === 'directSelect') && deletePicked()) { e.preventDefault(); return; }
  if (e.key === 'Backspace' && e.shiftKey) return run(() => (doc.sel ? contentAwareFill() : fillDialog()));
  if (e.key === 'Delete' || e.key === 'Backspace') return run(() => clearPixels());
  if (e.key.startsWith('Arrow')) {
    const s = e.shiftKey ? 10 : 1;
    if (tf) { e.preventDefault(); const mx = { ArrowLeft: -s, ArrowRight: s }[e.key] || 0, my = { ArrowUp: -s, ArrowDown: s }[e.key] || 0; tf.cx += mx; tf.cy += my; if (tf.quad) tf.quad.forEach(o => { o.x += mx; o.y += my; }); applyTransformPreview(); syncTransformOptions(); return; }
    return run(() => nudge({ ArrowLeft: -s, ArrowRight: s }[e.key] || 0, { ArrowUp: -s, ArrowDown: s }[e.key] || 0));
  }
  if (code === 'BracketLeft') return run(() => (e.shiftKey ? (state.hardness = clamp(state.hardness - 25, 0, 100), renderOptions()) : setBrushSize(state.brushSize > 10 ? state.brushSize * 0.85 : state.brushSize - 1)));
  if (code === 'BracketRight') return run(() => (e.shiftKey ? (state.hardness = clamp(state.hardness + 25, 0, 100), renderOptions()) : setBrushSize(state.brushSize >= 10 ? state.brushSize * 1.18 : state.brushSize + 1)));
  if (k === '/') return run(LayerOps.lockAlpha);
  if (/^[0-9]$/.test(e.key) && (TOOLS[state.tool].paint || ['gradient', 'bucket', 'shape'].includes(state.tool))) {
    e.preventDefault(); state.opacity = e.key === '0' ? 100 : +e.key * 10; renderOptions(); toast(`不透明度 ${state.opacity}%`); return;
  }
  if (k === 'x') return run(swapColors);
  if (k === 'd') return run(resetColors);
  if (k === 'q') return run(toggleQuickMask);
  const matches = Object.keys(TOOLS).filter(id => TOOLS[id].key === k);
  if (matches.length) {
    e.preventDefault();
    const idx = matches.indexOf(state.tool);
    const gi = groupOf(matches[0]);
    setTool(idx >= 0 ? matches[(idx + 1) % matches.length] : (matches.includes(groupCurrent[gi]) ? groupCurrent[gi] : matches[0]));
  }
});
document.addEventListener('keyup', e => { if (e.code === 'Space') { spaceDown = false; updateCursor(); drawOverlay(); } });
window.addEventListener('blur', () => { spaceDown = false; updateCursor(); });
window.addEventListener('beforeunload', e => {
  savePrefs();
  if (!allowClose && docs.some(isDirty)) {
    e.preventDefault(); e.returnValue = false;
    setTimeout(async () => {
      const v = await showDialog({ title: '有未存储的更改，仍要退出吗？', buttons: [{ label: '取消', value: null }, { label: '退出', value: 'quit', primary: true }] });
      if (v) { allowClose = true; window.close(); }
    }, 0);
  }
});

/* ================================================================ 偏好设置 */
const PREF_KEYS = ['fg', 'bg', 'brushSize', 'hardness', 'opacity', 'flow', 'spacing', 'brushShape', 'brushAngle', 'brushRound', 'pressure', 'scatter', 'tolerance', 'contiguous',
  'sampleAll', 'feather', 'marqueeShape', 'shapeType', 'shapeFill', 'shapeStroke', 'strokeWidth', 'polySides', 'starInner', 'cornerRadius', 'arrowHead', 'shapeNewLayer',
  'gradientType', 'gradientPreset', 'gradientReverse', 'font', 'fontSize', 'bold', 'italic', 'align', 'strength', 'spongeMode', 'cloneAligned', 'cloneSampleAll', 'sampleSize',
  'eyeSampleAll', 'cropRatio', 'autoSelect', 'showRulers', 'showGrid', 'showGuides', 'snap', 'gridSize', 'pixelGrid', 'swatches', 'tool', 'autosaveMin', 'alignTo', 'units', 'historyMax', 'uiScale', 'redEyeDarken'];
function savePrefs() {
  try {
    const s = {}; for (const k of PREF_KEYS) s[k] = state[k];
    localStorage.setItem('pixelforge.prefs', JSON.stringify({ state: s }));   // 面板布局由 dock.js 单独保存
  } catch (e) { /* ignore */ }
}
let prefTimer; function savePrefsSoon() { clearTimeout(prefTimer); prefTimer = setTimeout(savePrefs, 600); }
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('pixelforge.prefs') || 'null'); if (!p) return;
    for (const k of PREF_KEYS) if (p.state && k in p.state && p.state[k] !== undefined) state[k] = p.state[k];
    if (!TOOLS[state.tool]) state.tool = 'brush';
    for (const [id, v] of Object.entries(p.panels || {})) { const el = $('#' + id); if (el) { el.hidden = v.hidden; el.classList.toggle('collapsed', !!v.collapsed); } }
  } catch (e) { /* ignore */ }
}

/* ================================================================ 启动 */
loadPrefs();
buildMenus(); buildToolbar(); buildPanels(); Dock.init(); buildColors();
new ResizeObserver(() => resizeOverlay()).observe(viewport);
resizeOverlay();
newDocument(1200, 800, '#ffffff');
setTool(state.tool);
initIO();
initMcp();
I18N.start();
if ((state.uiScale || 100) !== 100) applyUiScale();
