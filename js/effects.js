'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · effects.js
 * 蒙版形态学 / 图层样式 / 图像调整 / 滤镜
 * ===================================================================== */

/* ---------------------------------------------------------------- 形态学 */
function dilate(src, r) {
  const c = makeCanvas(src.width, src.height), x = c.getContext('2d');
  x.drawImage(src, 0, 0);
  if (r <= 0) return c;
  const rings = r <= 2 ? [r] : [r, r * 2 / 3, r / 3];
  for (const rr of rings) {
    const n = clamp(Math.ceil(rr * 2.4), 8, 72);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; x.drawImage(src, Math.cos(a) * rr, Math.sin(a) * rr); }
  }
  return c;
}
function invertAlpha(src) {
  const c = makeCanvas(src.width, src.height), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-out'; x.drawImage(src, 0, 0);
  return c;
}
function erode(src, r) {
  if (r <= 0) return cloneCanvas(src);
  const d = dilate(invertAlpha(src), r), c = cloneCanvas(src), x = c.getContext('2d');
  x.globalCompositeOperation = 'destination-out'; x.drawImage(d, 0, 0);
  return c;
}
function featherMask(src, r) {
  const c = makeCanvas(src.width, src.height), x = c.getContext('2d');
  x.filter = `blur(${Math.max(0.1, r / 2)}px)`; x.drawImage(src, 0, 0);
  return c;
}
function thresholdAlpha(src, t = 128) {
  const c = cloneCanvas(src), x = c.getContext('2d'), img = x.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 3; i < d.length; i += 4) { const v = d[i] >= t ? 255 : 0; d[i] = v; d[i - 1] = d[i - 2] = d[i - 3] = 255; }
  x.putImageData(img, 0, 0);
  return c;
}
function colorize(src, color, name = 'colorize') {
  const c = scratch(name, src.width, src.height), x = c.getContext('2d');
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}
/* 生成描边环（alpha 源 → 颜色环） */
function strokeRing(src, size, position, color) {
  let ring;
  if (position === 'outside') { ring = dilate(src, size); subtract(ring, src); }
  else if (position === 'inside') { ring = cloneCanvas(src); subtract(ring, erode(src, size)); }
  else { ring = dilate(src, size / 2); subtract(ring, erode(src, size / 2)); }
  const x = ring.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, ring.width, ring.height);
  return ring;
}
function subtract(c, m) { const x = c.getContext('2d'); x.save(); x.globalCompositeOperation = 'destination-out'; x.drawImage(m, 0, 0); x.restore(); }

/* ---------------------------------------------------------------- 图层样式 */
const FX_DEFAULTS = {
  shadow: { on: false, color: '#000000', opacity: 75, angle: 120, distance: 8, size: 12 },
  outerGlow: { on: false, color: '#ffffbe', opacity: 75, size: 18 },
  innerShadow: { on: false, color: '#000000', opacity: 75, angle: 120, distance: 5, size: 8 },
  innerGlow: { on: false, color: '#ffffbe', opacity: 75, size: 12 },
  colorOverlay: { on: false, color: '#ff0000', opacity: 100 },
  gradientOverlay: { on: false, color1: '#000000', color2: '#ffffff', angle: 90, opacity: 100 },
  stroke: { on: false, color: '#000000', size: 3, position: 'outside', opacity: 100 },
};
const fxActive = fx => !!fx && Object.values(fx).some(e => e && e.on);
function renderFx(ctx, src, fx) {
  const w = src.width, h = src.height;
  const draw = (img, alpha, dx = 0, dy = 0, blur = 0, op = 'source-over', c = ctx) => {
    c.save(); c.globalAlpha = alpha; c.globalCompositeOperation = op; if (blur > 0) c.filter = `blur(${blur}px)`;
    c.drawImage(img, dx, dy); c.restore();
  };
  if (fx.shadow && fx.shadow.on) {
    const s = fx.shadow, a = s.angle * DEG;
    draw(colorize(src, s.color, 'fx-a'), s.opacity / 100, -Math.cos(a) * s.distance, Math.sin(a) * s.distance, s.size / 2);
  }
  if (fx.outerGlow && fx.outerGlow.on) {
    const g = fx.outerGlow, col = colorize(src, g.color, 'fx-a');
    draw(col, g.opacity / 100, 0, 0, g.size / 2); draw(col, g.opacity / 200, 0, 0, g.size / 4);
  }
  const inner = ['innerShadow', 'innerGlow', 'colorOverlay', 'gradientOverlay'].some(k => fx[k] && fx[k].on);
  if (!inner) ctx.drawImage(src, 0, 0);
  else {
    const t = scratch('fx-body', w, h), tx = t.getContext('2d');
    tx.drawImage(src, 0, 0);
    if (fx.colorOverlay && fx.colorOverlay.on) {
      tx.save(); tx.globalAlpha = fx.colorOverlay.opacity / 100; tx.globalCompositeOperation = 'source-atop';
      tx.fillStyle = fx.colorOverlay.color; tx.fillRect(0, 0, w, h); tx.restore();
    }
    if (fx.gradientOverlay && fx.gradientOverlay.on) {
      const g = fx.gradientOverlay, a = g.angle * DEG, cx = w / 2, cy = h / 2, L = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) / 2;
      const gr = tx.createLinearGradient(cx - Math.cos(a) * L, cy + Math.sin(a) * L, cx + Math.cos(a) * L, cy - Math.sin(a) * L);
      gr.addColorStop(0, g.color1); gr.addColorStop(1, g.color2);
      tx.save(); tx.globalAlpha = g.opacity / 100; tx.globalCompositeOperation = 'source-atop'; tx.fillStyle = gr; tx.fillRect(0, 0, w, h); tx.restore();
    }
    if (fx.innerGlow && fx.innerGlow.on) {
      const g = fx.innerGlow, inv = invertAlpha(src); colorize(inv, g.color, 'fx-b');
      draw(_scratch.get('fx-b'), g.opacity / 100, 0, 0, g.size / 2, 'source-atop', tx);
    }
    if (fx.innerShadow && fx.innerShadow.on) {
      const s = fx.innerShadow, a = s.angle * DEG, inv = invertAlpha(src); colorize(inv, s.color, 'fx-b');
      draw(_scratch.get('fx-b'), s.opacity / 100, -Math.cos(a) * s.distance, Math.sin(a) * s.distance, s.size / 2, 'source-atop', tx);
    }
    ctx.drawImage(t, 0, 0);
  }
  if (fx.stroke && fx.stroke.on) {
    const s = fx.stroke;
    draw(strokeRing(src, s.size, s.position, s.color), s.opacity / 100, 0, 0, 0, s.position === 'outside' ? 'destination-over' : 'source-over');
  }
}

/* ---------------------------------------------------------------- 处理中提示
 * Busy.show(label, {cancellable}) → { progress(0..1), onCancel(fn), close() }
 * Busy.run(label, fn)：先把提示画出来再执行同步的耗时运算；运算很快时提示不会闪现（延迟 0.3 秒才显示） */
const Busy = {
  show(label, { cancellable = false } = {}) {
    const el = document.createElement('div'); el.className = 'busy';
    el.innerHTML = '<div class="busy-box"><div class="busy-spin"></div><div class="busy-text"></div><div class="busy-bar" hidden><i></i></div><button class="busy-cancel" hidden>取消 (Esc)</button></div>';
    el.querySelector('.busy-text').textContent = `正在处理：${label}…`;
    document.body.append(el);
    let cancelCb = null;
    const btn = el.querySelector('.busy-cancel');
    const cancel = () => { if (btn.disabled) return; btn.disabled = true; btn.textContent = '正在取消…'; if (cancelCb) cancelCb(); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } };
    if (cancellable) { btn.hidden = false; btn.onclick = cancel; addEventListener('keydown', onKey, true); }
    return {
      progress(p) { const bar = el.querySelector('.busy-bar'); bar.hidden = false; bar.firstChild.style.width = Math.round(clamp(p, 0, 1) * 100) + '%'; },
      onCancel(fn) { cancelCb = fn; },
      close() { removeEventListener('keydown', onKey, true); el.remove(); },
    };
  },
  async run(label, fn) {
    const b = Busy.show(label);
    // 让提示先画到屏幕上；窗口最小化或被隐藏时浏览器不画帧，所以最多只等 60 毫秒，不能一直等
    await new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });
    try { return fn(); } finally { b.close(); }
  },
};

/* ---------------------------------------------------------------- 效果基础 */const cssFilterEffect = str => src => { const c = makeCanvas(src.width, src.height), x = c.getContext('2d'); x.filter = str; x.drawImage(src, 0, 0); return c; };
function pixelEffect(fn) {
  return src => {
    const c = cloneCanvas(src), x = c.getContext('2d');
    const img = x.getImageData(0, 0, c.width, c.height); fn(img.data, c.width, c.height); x.putImageData(img, 0, 0);
    return c;
  };
}
function lutEffect(makeLuts) {
  return pixelEffect(d => {
    const [lr, lg, lb] = makeLuts(d);
    for (let i = 0; i < d.length; i += 4) { d[i] = lr[d[i]]; d[i + 1] = lg[d[i + 1]]; d[i + 2] = lb[d[i + 2]]; }
  });
}
function convolve(d, w, h, k) {
  const s = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let ky = -1; ky <= 1; ky++) {
      const sy = y + ky < 0 ? 0 : y + ky >= h ? h - 1 : y + ky;
      for (let kx = -1; kx <= 1; kx++) {
        const sx = x + kx < 0 ? 0 : x + kx >= w ? w - 1 : x + kx;
        const i = (sy * w + sx) * 4, wt = k[(ky + 1) * 3 + kx + 1];
        r += s[i] * wt; g += s[i + 1] * wt; b += s[i + 2] * wt;
      }
    }
    const o = (y * w + x) * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b;
  }
}
function histogramOf(canvas, maxPixels = 300000) {
  const step = Math.max(1, Math.floor(Math.sqrt(canvas.width * canvas.height / maxPixels)));
  const w = Math.ceil(canvas.width / step), h = Math.ceil(canvas.height / step);
  const c = makeCanvas(w, h), x = c.getContext('2d'); x.drawImage(canvas, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, H = { r: new Uint32Array(256), g: new Uint32Array(256), b: new Uint32Array(256), l: new Uint32Array(256), n: 0 };
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    H.r[d[i]]++; H.g[d[i + 1]]++; H.b[d[i + 2]]++; H.l[(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0]++; H.n++;
  }
  H.rgb = H.l;
  return H;
}
function curveLUT(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, lut = new Uint8ClampedArray(256);
  if (n < 2) { for (let i = 0; i < 256; i++) lut[i] = i; return lut; }
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / ((xs[i + 1] - xs[i]) || 1);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  for (let x = 0; x < 256; x++) {
    if (x <= xs[0]) { lut[x] = ys[0]; continue; }
    if (x >= xs[n - 1]) { lut[x] = ys[n - 1]; continue; }
    let i = 0; while (x > xs[i + 1]) i++;
    const hh = xs[i + 1] - xs[i], t = (x - xs[i]) / hh, t2 = t * t, t3 = t2 * t;
    lut[x] = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * hh * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * hh * m[i + 1];
  }
  return lut;
}
function gradientLUT(stops) {
  const c = makeCanvas(256, 1), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 256, 0);
  for (const [t, col] of stops) g.addColorStop(t, col);
  x.fillStyle = g; x.fillRect(0, 0, 256, 1);
  return x.getImageData(0, 0, 256, 1).data;
}
function stretchLUT(hist, n, clip = 0.001) {
  let lo = 0, hi = 255, acc = 0;
  while (lo < 255 && (acc += hist[lo]) <= n * clip) lo++;
  acc = 0; while (hi > 0 && (acc += hist[hi]) <= n * clip) hi--;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) lut[i] = hi > lo ? (i - lo) * 255 / (hi - lo) : i;
  return lut;
}
/* 扭曲：mapFn(x,y,ctx) → [sx,sy]，双线性采样 */
function distortEffect(mapFn) {
  return src => {
    const w = src.width, h = src.height, sd = src.getContext('2d').getImageData(0, 0, w, h).data;
    const out = new ImageData(w, h), od = out.data, b = selBounds();
    const info = { cx: b.x + b.w / 2, cy: b.y + b.h / 2, R: Math.min(b.w, b.h) / 2, b, w, h };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [sx, sy] = mapFn(x + 0.5, y + 0.5, info);
      const fx = clamp(sx - 0.5, 0, w - 1.001), fy = clamp(sy - 0.5, 0, h - 1.001);
      const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0;
      const i00 = (y0 * w + x0) * 4, i10 = i00 + 4, i01 = i00 + w * 4, i11 = i01 + 4, o = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) {
        od[o + k] = (sd[i00 + k] * (1 - ax) + sd[i10 + k] * ax) * (1 - ay) + (sd[i01 + k] * (1 - ax) + sd[i11 + k] * ax) * ay;
      }
    }
    const c = makeCanvas(w, h); c.getContext('2d').putImageData(out, 0, 0); return c;
  };
}
function median3(d, w, h) {
  const s = new Uint8ClampedArray(d), v = new Int32Array(9);
  // 9 元素中值排序网络
  const NET = [1, 2, 4, 5, 7, 8, 0, 1, 3, 4, 6, 7, 1, 2, 4, 5, 7, 8, 0, 3, 5, 8, 4, 7, 3, 6, 1, 4, 2, 5, 4, 7, 4, 2, 6, 4, 4, 2];
  for (let y = 0; y < h; y++) {
    const y0 = (y > 0 ? y - 1 : 0) * w, y1 = y * w, y2 = (y < h - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      const x0 = x > 0 ? x - 1 : 0, x2 = x < w - 1 ? x + 1 : x, o = (y1 + x) * 4;
      const idx = [y0 + x0, y0 + x, y0 + x2, y1 + x0, y1 + x, y1 + x2, y2 + x0, y2 + x, y2 + x2];
      for (let ch = 0; ch < 3; ch++) {
        for (let k = 0; k < 9; k++) v[k] = s[idx[k] * 4 + ch];
        for (let k = 0; k < NET.length; k += 2) { const a = NET[k], b = NET[k + 1]; if (v[a] > v[b]) { const t = v[a]; v[a] = v[b]; v[b] = t; } }
        d[o + ch] = v[4];
      }
    }
  }
}
function minMax3(d, w, h, useMax) {
  const s = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    for (let ch = 0; ch < 3; ch++) {
      let m = useMax ? 0 : 255;
      for (let ky = -1; ky <= 1; ky++) { const sy = clamp(y + ky, 0, h - 1); for (let kx = -1; kx <= 1; kx++) { const v = s[(sy * w + clamp(x + kx, 0, w - 1)) * 4 + ch]; m = useMax ? Math.max(m, v) : Math.min(m, v); } }
      d[o + ch] = m;
    }
  }
}
function seededRandom(seed = 1) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

/* ---------------------------------------------------------------- 运行效果（带实时预览） */
let effectCapture = null;
/* 取得某个调整/滤镜的定义（标签、字段、效果构造器），供调整图层与动作回放使用 */
function captureEffect(fn) { effectCapture = []; try { fn(); } finally { var d = effectCapture[0]; effectCapture = null; } return d || null; }
const _adjDefs = {};
function adjDef(type) { if (!(type in _adjDefs)) _adjDefs[type] = ADJUST[type] ? captureEffect(ADJUST[type]) : null; return _adjDefs[type]; }
let _effectsByLabel = null;
function effectByLabel(label) {
  if (!_effectsByLabel) {
    _effectsByLabel = {};
    for (const fn of [...Object.values(ADJUST), ...Object.values(FILTERS)]) { const d = captureEffect(fn); if (d) _effectsByLabel[d.label] = d; }
  }
  return _effectsByLabel[label] || null;
}
async function runEffect(label, fields, makeEffect, opts = {}) {
  if (effectCapture) { effectCapture.push({ label, fields, makeEffect, opts }); return; }
  const t = prepareEdit(); if (!t) return;
  if (t.kind === 'qm') { toast('快速蒙版模式下不可用'); return; }
  const original = cloneCanvas(t.canvas);
  const apply = v => { replaceInSel(t.ctx, original, makeEffect(v)(original)); touchTarget(t); };
  // 记住最后一次应用的参数和耗时：参数没变就不重算；慢的效果（>120ms）拖滑块时等停下来再预览
  let lastKey = null, slowMs = 0, timer = null;
  const applyTimed = v => { const t0 = performance.now(); apply(v); slowMs = performance.now() - t0; lastKey = JSON.stringify(v); };
  const preview = vv => {
    clearTimeout(timer);
    if (JSON.stringify(vv) === lastKey) return;
    if (slowMs > 120) timer = setTimeout(() => { applyTimed(vv); requestRender(); }, 250);
    else { applyTimed(vv); requestRender(); }
  };
  let vals = {};
  if (fields && !opts.reuse) {
    const v = await showDialog({ title: label, fields: typeof fields === 'function' ? fields(original) : fields, onChange: preview, wide: opts.wide });
    clearTimeout(timer);
    if (!v) {
      t.ctx.clearRect(0, 0, doc.w, doc.h); t.ctx.drawImage(original, 0, 0); touchTarget(t); render();
      if (typeof recordEffectCancel === 'function') recordEffectCancel();
      return;
    }
    vals = v;
  } else if (opts.reuse) vals = opts.reuse;
  if (JSON.stringify(vals) !== lastKey) await Busy.run(label.replace('…', ''), () => applyTimed(vals));
  render(); pushHistory(label);
  if (opts.isFilter) lastFilter = { label, fields, makeEffect, vals };
  if (typeof recordEffectStep === 'function') recordEffectStep(label, vals);
}
const R = (key, label, min, max, value, unit = '', step = 1) => ({ key, label, type: 'range', min, max, value, unit, step });
const C = (key, label, value) => ({ key, label, type: 'color', value });
const K = (key, label, value) => ({ key, label, type: 'checkbox', value });
const S = (key, label, value, options) => ({ key, label, type: 'select', value, options });

/* ---------------------------------------------------------------- 调整 */
const ADJUST = {
  brightness: () => runEffect('亮度/对比度', [R('b', '亮度', -150, 150, 0), R('c', '对比度', -100, 100, 0)],
    v => lutEffect(() => { const l = new Uint8ClampedArray(256), cf = (100 + v.c) / 100; for (let i = 0; i < 256; i++) l[i] = ((i + v.b * 0.6) - 128) * cf * cf + 128; return [l, l, l]; })),
  levels: () => runEffect('色阶', src => [{ type: 'histogram', hist: histogramOf(src) },
    R('lo', '输入黑场', 0, 253, 0), R('gamma', '中间调 (×100)', 10, 999, 100), R('hi', '输入白场', 2, 255, 255),
    R('olo', '输出黑场', 0, 255, 0), R('ohi', '输出白场', 0, 255, 255)],
    v => lutEffect(() => {
      const lo = Math.min(v.lo, v.hi - 1), span = v.hi - lo, g = 100 / v.gamma, l = new Uint8ClampedArray(256);
      for (let i = 0; i < 256; i++) l[i] = v.olo + (v.ohi - v.olo) * Math.pow(clamp((i - lo) / span, 0, 1), g);
      return [l, l, l];
    })),
  curves: () => runEffect('曲线', src => [{ key: 'curve', type: 'curve', hist: histogramOf(src), value: { rgb: [[0, 0], [255, 255]], r: [[0, 0], [255, 255]], g: [[0, 0], [255, 255]], b: [[0, 0], [255, 255]] } }],
    v => lutEffect(() => {
      const m = curveLUT(v.curve.rgb), r = curveLUT(v.curve.r), g = curveLUT(v.curve.g), b = curveLUT(v.curve.b);
      const lr = new Uint8ClampedArray(256), lg = new Uint8ClampedArray(256), lb = new Uint8ClampedArray(256);
      for (let i = 0; i < 256; i++) { lr[i] = m[r[i]]; lg[i] = m[g[i]]; lb[i] = m[b[i]]; }
      return [lr, lg, lb];
    }), { wide: true }),
  exposure: () => runEffect('曝光度', [R('e', '曝光度 (×0.01)', -500, 500, 0), R('o', '位移 (×0.001)', -500, 500, 0), R('g', '灰度系数 (×0.01)', 1, 999, 100)],
    v => lutEffect(() => { const l = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) l[i] = 255 * Math.pow(Math.max(0, i / 255 * Math.pow(2, v.e / 100) + v.o / 1000), 100 / v.g); return [l, l, l]; })),
  vibrance: () => runEffect('自然饱和度', [R('v', '自然饱和度', -100, 100, 0), R('s', '饱和度', -100, 100, 0)],
    v => pixelEffect(d => {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
        const f = (1 + v.s / 100) * (1 + v.v / 100 * (1 - sat) * (v.v > 0 ? 1.5 : 1)), l = 0.299 * r + 0.587 * g + 0.114 * b;
        d[i] = l + (r - l) * f; d[i + 1] = l + (g - l) * f; d[i + 2] = l + (b - l) * f;
      }
    })),
  hueSat: () => runEffect('色相/饱和度', [R('h', '色相', -180, 180, 0, '°'), R('s', '饱和度', -100, 100, 0), R('l', '明度', -100, 100, 0), K('colorize', '着色', false)],
    v => pixelEffect(d => {
      for (let i = 0; i < d.length; i += 4) {
        let [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
        if (v.colorize) { h = (v.h + 360) % 360; s = clamp(0.25 + v.s / 100 * 0.75, 0, 1); }
        else { h += v.h; s = clamp(s * (1 + v.s / 100), 0, 1); }
        l = v.l >= 0 ? l + (1 - l) * v.l / 100 : l * (1 + v.l / 100);
        const [r, g, b] = hslToRgb(h, s, l); d[i] = r; d[i + 1] = g; d[i + 2] = b;
      }
    })),
  colorBalance: () => runEffect('色彩平衡', [R('r', '青色 ↔ 红色', -100, 100, 0), R('g', '洋红 ↔ 绿色', -100, 100, 0), R('b', '黄色 ↔ 蓝色', -100, 100, 0),
    S('range', '色调', 'mid', [['shadow', '阴影'], ['mid', '中间调'], ['high', '高光']]), K('keep', '保持明度', true)],
    v => pixelEffect(d => {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2], l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const wgt = v.range === 'shadow' ? Math.pow(1 - l, 2) * 1.6 : v.range === 'high' ? l * l * 1.6 : 1 - Math.pow(2 * l - 1, 2);
        let nr = r + v.r * wgt, ng = g + v.g * wgt, nb = b + v.b * wgt;
        if (v.keep) { const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb, dl = l * 255 - nl; nr += dl; ng += dl; nb += dl; }
        d[i] = nr; d[i + 1] = ng; d[i + 2] = nb;
      }
    })),
  blackWhite: () => runEffect('黑白', [R('r', '红色', -200, 300, 40, '%'), R('g', '绿色', -200, 300, 40, '%'), R('b', '蓝色', -200, 300, 20, '%'), K('tint', '色调', false), C('tc', '色调颜色', '#e1c48f')],
    v => pixelEffect(d => {
      const [tr, tg, tb] = hexToRgb(v.tc);
      for (let i = 0; i < d.length; i += 4) {
        const y = clamp((d[i] * v.r + d[i + 1] * v.g + d[i + 2] * v.b) / 100, 0, 255);
        if (v.tint) { d[i] = y * tr / 255 * 0.6 + y * 0.4; d[i + 1] = y * tg / 255 * 0.6 + y * 0.4; d[i + 2] = y * tb / 255 * 0.6 + y * 0.4; }
        else d[i] = d[i + 1] = d[i + 2] = y;
      }
    })),
  photoFilter: () => runEffect('照片滤镜', [S('preset', '滤镜', '#ec8a00', [['#ec8a00', '加温滤镜 (85)'], ['#006dff', '冷却滤镜 (80)'], ['#ea1a1a', '红'], ['#19c919', '绿'], ['#1d1dff', '蓝'], ['#ac7a33', '深褐']]),
    R('dens', '浓度', 1, 100, 25, '%'), K('keep', '保留明度', true)],
    v => pixelEffect(d => {
      const [fr, fg, fb] = hexToRgb(v.preset), k = v.dens / 100;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2], l = 0.299 * r + 0.587 * g + 0.114 * b;
        let nr = r * (1 - k) + (r * fr / 255) * k * 1.6, ng = g * (1 - k) + (g * fg / 255) * k * 1.6, nb = b * (1 - k) + (b * fb / 255) * k * 1.6;
        if (v.keep) { const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb || 1, f = l / nl; nr *= f; ng *= f; nb *= f; }
        d[i] = nr; d[i + 1] = ng; d[i + 2] = nb;
      }
    })),
  gradientMap: () => runEffect('渐变映射', [S('preset', '渐变', 'fgbg', [['fgbg', '前景色 → 背景色'], ['bw', '黑 → 白'], ['sepia', '复古褐色'], ['duo', '紫 → 橙 双色调'], ['heat', '热成像']]), K('rev', '反向', false)],
    v => pixelEffect(d => {
      const stops = { fgbg: [[0, state.fg], [1, state.bg]], bw: [[0, '#000'], [1, '#fff']], sepia: [[0, '#1b0f05'], [0.5, '#8a5a2b'], [1, '#f6e7c8']],
        duo: [[0, '#2b0a5c'], [1, '#ffa630']], heat: [[0, '#000'], [0.3, '#5000a0'], [0.55, '#ff2000'], [0.8, '#ffd000'], [1, '#fff']] }[v.preset];
      const lut = gradientLUT(v.rev ? stops.map(([t, c]) => [1 - t, c]) : stops);
      for (let i = 0; i < d.length; i += 4) { const y = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0; d[i] = lut[y * 4]; d[i + 1] = lut[y * 4 + 1]; d[i + 2] = lut[y * 4 + 2]; }
    })),
  shadowsHighlights: () => runEffect('阴影/高光', [R('s', '阴影数量', 0, 100, 35, '%'), R('h', '高光数量', 0, 100, 0, '%'), R('r', '半径', 1, 100, 30, 'px')],
    v => src => {
      const blur = makeCanvas(src.width, src.height), bx = blur.getContext('2d');
      bx.filter = `grayscale(1) blur(${v.r / 2}px)`; bx.drawImage(src, 0, 0);
      const bd = bx.getImageData(0, 0, src.width, src.height).data;
      return pixelEffect(d => {
        for (let i = 0; i < d.length; i += 4) {
          const L = bd[i] / 255, f = 1 + v.s / 100 * Math.pow(1 - L, 2) * 1.8 - v.h / 100 * L * L * 0.7;
          d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
        }
      })(src);
    }),
  desaturate: () => runEffect('去色', null, () => cssFilterEffect('grayscale(1)')),
  invert: () => runEffect('反相', null, () => cssFilterEffect('invert(1)')),
  sepia: () => runEffect('怀旧', null, () => cssFilterEffect('sepia(1)')),
  equalize: () => runEffect('色调均化', null, () => lutEffect(d => {
    const hst = new Uint32Array(256); let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { hst[d[i]]++; hst[d[i + 1]]++; hst[d[i + 2]]++; n += 3; }
    const l = new Uint8ClampedArray(256); let acc = 0;
    for (let i = 0; i < 256; i++) { acc += hst[i]; l[i] = acc / (n || 1) * 255; }
    return [l, l, l];
  })),
  threshold: () => runEffect('阈值', [R('t', '阈值色阶', 1, 255, 128)],
    v => pixelEffect(d => { for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = d[i + 1] = d[i + 2] = y >= v.t ? 255 : 0; } })),
  posterize: () => runEffect('色调分离', [R('n', '色阶', 2, 32, 4)],
    v => lutEffect(() => { const s = 255 / (v.n - 1), l = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) l[i] = Math.round(Math.round(i / s) * s); return [l, l, l]; })),
  autoTone: () => runEffect('自动色调', null, () => lutEffect(d => {
    const H = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { H[0][d[i]]++; H[1][d[i + 1]]++; H[2][d[i + 2]]++; n++; }
    return H.map(h => stretchLUT(h, n));
  })),
  autoContrast: () => runEffect('自动对比度', null, () => lutEffect(d => {
    const h = new Uint32Array(256); let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { h[(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0]++; n++; }
    const l = stretchLUT(h, n, 0.005); return [l, l, l];
  })),
  autoColor: () => runEffect('自动颜色', null, () => pixelEffect(d => {
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; }
    const avg = (sr + sg + sb) / 3 / (n || 1), kr = avg / (sr / (n || 1) || 1), kg = avg / (sg / (n || 1) || 1), kb = avg / (sb / (n || 1) || 1);
    for (let i = 0; i < d.length; i += 4) { d[i] *= kr; d[i + 1] *= kg; d[i + 2] *= kb; }
  })),
};

/* ---------------------------------------------------------------- 滤镜 */
function runFilter(label, fields, makeEffect, opts = {}) { return runEffect(label, fields, makeEffect, { ...opts, isFilter: true }); }
function repeatLastFilter() {
  if (!lastFilter) { toast('还没有使用过滤镜'); return; }
  runEffect(lastFilter.label, lastFilter.fields, lastFilter.makeEffect, { reuse: lastFilter.vals, isFilter: true });
}
const FILTERS = {
  blur: () => runFilter('高斯模糊', [R('r', '半径', 0, 100, 4, 'px', 0.5)], v => cssFilterEffect(`blur(${v.r}px)`)),
  motionBlur: () => runFilter('动感模糊', [R('a', '角度', -180, 180, 0, '°'), R('d', '距离', 1, 300, 30, 'px')], v => src => {
    const c = makeCanvas(src.width, src.height), x = c.getContext('2d'), n = clamp(Math.round(v.d / 2), 2, 64);
    for (let i = 0; i < n; i++) { const t = (i / (n - 1) - 0.5) * v.d; x.globalAlpha = 1 / (i + 1); x.drawImage(src, Math.cos(v.a * DEG) * t, -Math.sin(v.a * DEG) * t); }
    return c;
  }),
  radialBlur: () => runFilter('径向模糊（缩放）', [R('amt', '数量', 1, 100, 20), R('cx', '中心 X', 0, 100, 50, '%'), R('cy', '中心 Y', 0, 100, 50, '%')], v => src => {
    const c = makeCanvas(src.width, src.height), x = c.getContext('2d'), n = 32, cx = src.width * v.cx / 100, cy = src.height * v.cy / 100;
    for (let i = 0; i < n; i++) {
      const s = 1 + v.amt / 100 * 0.4 * i / (n - 1);
      x.globalAlpha = 1 / (i + 1); x.setTransform(s, 0, 0, s, cx - cx * s, cy - cy * s); x.drawImage(src, 0, 0);
    }
    return c;
  }),
  spinBlur: () => runFilter('旋转模糊', [R('a', '角度', 1, 90, 10, '°')], v => src => {
    const c = makeCanvas(src.width, src.height), x = c.getContext('2d'), b = selBounds(), cx = b.x + b.w / 2, cy = b.y + b.h / 2, n = 24;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * v.a * DEG;
      x.globalAlpha = 1 / (i + 1); x.setTransform(1, 0, 0, 1, 0, 0); x.translate(cx, cy); x.rotate(a); x.translate(-cx, -cy); x.drawImage(src, 0, 0);
    }
    return c;
  }),
  sharpen: () => runFilter('锐化', [R('a', '数量', 0, 300, 60, '%')],
    v => pixelEffect((d, w, h) => { const a = v.a / 100; convolve(d, w, h, [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0]); })),
  unsharp: () => runFilter('USM 锐化', [R('a', '数量', 1, 500, 120, '%'), R('r', '半径', 0.5, 50, 2, 'px', 0.5), R('t', '阈值', 0, 255, 2)], v => src => {
    const bl = makeCanvas(src.width, src.height), bx = bl.getContext('2d'); bx.filter = `blur(${v.r}px)`; bx.drawImage(src, 0, 0);
    const bd = bx.getImageData(0, 0, src.width, src.height).data, k = v.a / 100;
    return pixelEffect(d => {
      for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) { const df = d[i + j] - bd[i + j]; if (Math.abs(df) >= v.t) d[i + j] += df * k; }
    })(src);
  }),
  highPass: () => runFilter('高反差保留', [R('r', '半径', 0.5, 100, 6, 'px', 0.5)], v => src => {
    const bl = makeCanvas(src.width, src.height), bx = bl.getContext('2d'); bx.filter = `blur(${v.r}px)`; bx.drawImage(src, 0, 0);
    const bd = bx.getImageData(0, 0, src.width, src.height).data;
    return pixelEffect(d => { for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = 128 + d[i + j] - bd[i + j]; })(src);
  }),
  noise: () => runFilter('添加杂色', [R('a', '数量', 0, 100, 15, '%'), K('mono', '单色', true), K('gauss', '高斯分布', true)],
    v => pixelEffect(d => {
      const rnd = seededRandom(9876), amt = v.a * 2.55;
      const n = () => v.gauss ? (rnd() + rnd() + rnd() - 1.5) * 1.15 : rnd() - 0.5;
      for (let i = 0; i < d.length; i += 4) {
        if (v.mono) { const q = n() * amt; d[i] += q; d[i + 1] += q; d[i + 2] += q; }
        else { d[i] += n() * amt; d[i + 1] += n() * amt; d[i + 2] += n() * amt; }
      }
    })),
  median: () => runFilter('中间值（减少杂色）', [R('r', '强度', 1, 5, 1)], v => pixelEffect((d, w, h) => { for (let k = 0; k < v.r; k++) median3(d, w, h); })),
  minimum: () => runFilter('最小值', [R('r', '半径', 1, 10, 1, 'px')], v => pixelEffect((d, w, h) => { for (let k = 0; k < v.r; k++) minMax3(d, w, h, false); })),
  maximum: () => runFilter('最大值', [R('r', '半径', 1, 10, 1, 'px')], v => pixelEffect((d, w, h) => { for (let k = 0; k < v.r; k++) minMax3(d, w, h, true); })),
  twirl: () => runFilter('旋转扭曲', [R('a', '角度', -999, 999, 180, '°')], v => distortEffect((x, y, I) => {
    const dx = x - I.cx, dy = y - I.cy, r = Math.hypot(dx, dy);
    if (r >= I.R) return [x, y];
    const a = Math.atan2(dy, dx) + v.a * DEG * Math.pow((I.R - r) / I.R, 2);
    return [I.cx + Math.cos(a) * r, I.cy + Math.sin(a) * r];
  })),
  pinch: () => runFilter('挤压', [R('a', '数量', -100, 100, 50, '%')], v => distortEffect((x, y, I) => {
    const dx = x - I.cx, dy = y - I.cy, r = Math.hypot(dx, dy) / I.R;
    if (r >= 1 || r === 0) return [x, y];
    const s = Math.pow(r, Math.pow(2, -v.a / 100)) / r;
    return [I.cx + dx * s, I.cy + dy * s];
  })),
  spherize: () => runFilter('球面化', [R('a', '数量', -100, 100, 100, '%')], v => distortEffect((x, y, I) => {
    const dx = x - I.cx, dy = y - I.cy, r = Math.hypot(dx, dy) / I.R;
    if (r >= 1 || r === 0) return [x, y];
    const t = v.a / 100, target = t >= 0 ? Math.asin(r) / (Math.PI / 2) : Math.sin(r * Math.PI / 2);
    const s = (r + (target - r) * Math.abs(t)) / r;
    return [I.cx + dx * s, I.cy + dy * s];
  })),
  wave: () => runFilter('波浪', [R('amp', '波幅', 1, 100, 10, 'px'), R('len', '波长', 4, 500, 60, 'px'), S('dir', '方向', 'both', [['both', '双向'], ['h', '水平'], ['v', '垂直']])],
    v => distortEffect((x, y) => [x + (v.dir !== 'v' ? v.amp * Math.sin(2 * Math.PI * y / v.len) : 0), y + (v.dir !== 'h' ? v.amp * Math.sin(2 * Math.PI * x / v.len) : 0)])),
  ripple: () => runFilter('水波', [R('amp', '数量', 1, 60, 8, 'px'), R('len', '波长', 4, 200, 24, 'px')], v => distortEffect((x, y, I) => {
    const dx = x - I.cx, dy = y - I.cy, r = Math.hypot(dx, dy) || 1, off = v.amp * Math.sin(2 * Math.PI * r / v.len) * Math.max(0, 1 - r / (I.R * 1.6));
    return [x + dx / r * off, y + dy / r * off];
  })),
  polar: () => runFilter('极坐标', [S('mode', '模式', 'toPolar', [['toPolar', '平面坐标 → 极坐标'], ['toRect', '极坐标 → 平面坐标']])], v => distortEffect((x, y, I) => {
    const { w, h } = I, cx = w / 2, cy = h / 2, maxR = Math.min(w, h) / 2;
    if (v.mode === 'toPolar') {
      const dx = x - cx, dy = y - cy, a = (Math.atan2(dx, -dy) + Math.PI) / (2 * Math.PI);
      return [((a + 0.5) % 1) * w, Math.hypot(dx, dy) / maxR * h];
    }
    const a = x / w * 2 * Math.PI - Math.PI, r = y / h * maxR;
    return [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  })),
  pixelate: () => runFilter('马赛克', [R('s', '单元格大小', 2, 200, 12, 'px')], v => src => {
    const s = v.s, sw = Math.max(1, Math.ceil(src.width / s)), sh = Math.max(1, Math.ceil(src.height / s));
    const small = makeCanvas(sw, sh); small.getContext('2d').drawImage(src, 0, 0, sw, sh);
    const c = makeCanvas(src.width, src.height), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(small, 0, 0, sw * s, sh * s);
    return c;
  }),
  crystallize: () => runFilter('晶格化', [R('s', '单元格大小', 3, 200, 20, 'px')], v => src => {
    const w = src.width, h = src.height, s = v.s, gw = Math.ceil(w / s) + 1, gh = Math.ceil(h / s) + 1, rnd = seededRandom(42);
    const sd = src.getContext('2d').getImageData(0, 0, w, h).data, px = new Float32Array(gw * gh * 2);
    for (let i = 0; i < gw * gh; i++) { px[i * 2] = ((i % gw) + rnd()) * s; px[i * 2 + 1] = (((i / gw) | 0) + rnd()) * s; }
    const out = new ImageData(w, h), od = out.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = (x / s) | 0, gy = (y / s) | 0; let best = 1e18, bi = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const cx = gx + i, cy = gy + j; if (cx < 0 || cy < 0 || cx >= gw || cy >= gh) continue;
        const k = cy * gw + cx, ddx = px[k * 2] - x, ddy = px[k * 2 + 1] - y, dd = ddx * ddx + ddy * ddy;
        if (dd < best) { best = dd; bi = k; }
      }
      const sx = clamp(px[bi * 2] | 0, 0, w - 1), sy = clamp(px[bi * 2 + 1] | 0, 0, h - 1), si = (sy * w + sx) * 4, o = (y * w + x) * 4;
      od[o] = sd[si]; od[o + 1] = sd[si + 1]; od[o + 2] = sd[si + 2]; od[o + 3] = sd[o + 3];
    }
    const c = makeCanvas(w, h); c.getContext('2d').putImageData(out, 0, 0); return c;
  }),
  halftone: () => runFilter('彩色半调', [R('s', '最大半径', 2, 40, 6, 'px')], v => src => {
    const w = src.width, h = src.height, s = v.s * 2, sd = src.getContext('2d').getImageData(0, 0, w, h).data;
    const c = makeCanvas(w, h), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
    ['#ff0000', '#00ff00', '#0000ff'].forEach((col, ch) => {
      x.fillStyle = col; const off = ch * s / 3;
      for (let y = -s + off; y < h + s; y += s) for (let xx = -s + off; xx < w + s; xx += s) {
        const sx = clamp(xx | 0, 0, w - 1), sy = clamp(y | 0, 0, h - 1), val = sd[(sy * w + sx) * 4 + ch] / 255;
        if (val > 0.02) { x.beginPath(); x.arc(xx, y, s * 0.72 * Math.sqrt(val), 0, Math.PI * 2); x.fill(); }
      }
    });
    x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0);
    return c;
  }),
  oilPaint: () => runFilter('油画', [R('r', '笔触半径', 1, 8, 3, 'px')], v => src => {
    const w = src.width, h = src.height, r = v.r, d = src.getContext('2d').getImageData(0, 0, w, h).data;
    const W = w + 1, sum = [new Float64Array(W * (h + 1)), new Float64Array(W * (h + 1)), new Float64Array(W * (h + 1)), new Float64Array(W * (h + 1)), new Float64Array(W * (h + 1))];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2], vals = [d[i], d[i + 1], d[i + 2], l, l * l], k = (y + 1) * W + x + 1;
      for (let c = 0; c < 5; c++) sum[c][k] = vals[c] + sum[c][k - 1] + sum[c][k - W] - sum[c][k - W - 1];
    }
    const box = (c, x1, y1, x2, y2) => sum[c][(y2 + 1) * W + x2 + 1] - sum[c][y1 * W + x2 + 1] - sum[c][(y2 + 1) * W + x1] + sum[c][y1 * W + x1];
    const out = new ImageData(w, h), od = out.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let best = 1e18, br = 0, bg = 0, bb = 0;
      for (const [qx, qy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const x1 = clamp(x + qx * r, 0, w - 1), y1 = clamp(y + qy * r, 0, h - 1), x2 = clamp(x1 + r, 0, w - 1), y2 = clamp(y1 + r, 0, h - 1);
        const n = (x2 - x1 + 1) * (y2 - y1 + 1), m = box(3, x1, y1, x2, y2) / n, vr = box(4, x1, y1, x2, y2) / n - m * m;
        if (vr < best) { best = vr; br = box(0, x1, y1, x2, y2) / n; bg = box(1, x1, y1, x2, y2) / n; bb = box(2, x1, y1, x2, y2) / n; }
      }
      const o = (y * w + x) * 4; od[o] = br; od[o + 1] = bg; od[o + 2] = bb; od[o + 3] = d[o + 3];
    }
    const c = makeCanvas(w, h); c.getContext('2d').putImageData(out, 0, 0); return c;
  }),
  emboss: () => runFilter('浮雕效果', [R('a', '数量', 10, 300, 100, '%')], v => pixelEffect((d, w, h) => {
    const a = v.a / 100, s = new Uint8ClampedArray(d), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (xx, yy) => { const i = (clamp(yy, 0, h - 1) * w + clamp(xx, 0, w - 1)) * 4; return (s[i] + s[i + 1] + s[i + 2]) / 3; };
      out[y * w + x] = 128 + a * (p(x + 1, y + 1) * 2 + p(x + 1, y) + p(x, y + 1) - p(x - 1, y - 1) * 2 - p(x - 1, y) - p(x, y - 1));
    }
    for (let k = 0; k < w * h; k++) d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = out[k];
  })),
  edges: () => runFilter('查找边缘', null, () => pixelEffect((d, w, h) => {
    convolve(d, w, h, [-1, -1, -1, -1, 8, -1, -1, -1, -1]);
    for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
  })),
  solarize: () => runFilter('曝光过度', null, () => lutEffect(() => { const l = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) l[i] = i > 127 ? 255 - i : i; return [l, l, l]; })),
  vignette: () => runFilter('暗角', [R('a', '强度', 0, 100, 60, '%'), R('r', '中心大小', 0, 100, 50, '%')], v => src => {
    const c = cloneCanvas(src), x = c.getContext('2d'), w = c.width, h = c.height, Rr = Math.hypot(w, h) / 2;
    const g = x.createRadialGradient(w / 2, h / 2, Rr * v.r / 100 * 0.9, w / 2, h / 2, Rr);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${v.a / 100})`);
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, w, h); return c;
  }),
  offset: () => runFilter('位移', [R('dx', '水平', -2000, 2000, 100, 'px'), R('dy', '垂直', -2000, 2000, 0, 'px'), K('wrap', '折回', true)], v => src => {
    const c = makeCanvas(src.width, src.height), x = c.getContext('2d'), w = src.width, h = src.height;
    const ox = ((v.dx % w) + w) % w, oy = ((v.dy % h) + h) % h;
    if (!v.wrap) { x.drawImage(src, v.dx, v.dy); return c; }
    for (const ix of [ox - w, ox]) for (const iy of [oy - h, oy]) x.drawImage(src, ix, iy);
    return c;
  }),
  clouds: () => runFilter('云彩', [R('seed', '随机种子', 1, 999, 7), R('scale', '尺度', 1, 8, 3)], v => src => {
    const w = src.width, h = src.height, c = makeCanvas(w, h), x = c.getContext('2d'), rnd = seededRandom(v.seed);
    x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
    for (let o = 0; o < 7; o++) {
      const n = Math.pow(2, o + 9 - v.scale) | 0 || 1, gw = Math.max(2, Math.ceil(w / Math.max(w, h) * n) + 1), gh = Math.max(2, Math.ceil(h / Math.max(w, h) * n) + 1);
      const g = makeCanvas(gw, gh), gx = g.getContext('2d'), img = gx.createImageData(gw, gh);
      for (let i = 0; i < img.data.length; i += 4) { const q = rnd() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = q; img.data[i + 3] = 255; }
      gx.putImageData(img, 0, 0);
      x.globalAlpha = 1 / (o + 1.6); x.imageSmoothingQuality = 'high'; x.drawImage(g, 0, 0, gw - 1, gh - 1, 0, 0, w, h);
    }
    const lut = gradientLUT([[0, state.fg], [1, state.bg]]), img = x.getImageData(0, 0, w, h), d = img.data;
    const H = new Uint32Array(256); for (let i = 0; i < d.length; i += 4) H[d[i]]++;
    const st = stretchLUT(H, w * h, 0.01);
    for (let i = 0; i < d.length; i += 4) { const k = st[d[i]] * 4; d[i] = lut[k]; d[i + 1] = lut[k + 1]; d[i + 2] = lut[k + 2]; d[i + 3] = 255; }
    x.putImageData(img, 0, 0); return c;
  }),
  lensFlare: () => runFilter('镜头光晕', [R('x', '位置 X', 0, 100, 30, '%'), R('y', '位置 Y', 0, 100, 30, '%'), R('b', '亮度', 10, 300, 100, '%')], v => src => {
    const w = src.width, h = src.height, f = makeCanvas(w, h), x = f.getContext('2d'), px = w * v.x / 100, py = h * v.y / 100, k = v.b / 100, Rr = Math.min(w, h);
    const glow = (cx, cy, r, stops) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([t, c]) => g.addColorStop(t, c)); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
    x.globalCompositeOperation = 'lighter';
    glow(px, py, Rr * 0.35 * k, [[0, `rgba(255,255,240,${Math.min(1, k)})`], [0.1, `rgba(255,240,200,${0.6 * k})`], [1, 'rgba(255,180,80,0)']]);
    glow(px, py, Rr * 0.12, [[0.8, 'rgba(255,255,255,0)'], [0.9, `rgba(160,200,255,${0.25 * k})`], [1, 'rgba(255,255,255,0)']]);
    const cx = w / 2, cy = h / 2;
    [[0.5, 0.04, '120,255,140'], [0.8, 0.07, '255,160,80'], [1.2, 0.03, '140,160,255'], [1.5, 0.1, '255,120,200'], [1.8, 0.05, '200,255,255']].forEach(([t, r, col]) => {
      glow(px + (cx - px) * t * 1.2, py + (cy - py) * t * 1.2, Rr * r, [[0, `rgba(${col},${0.35 * k})`], [0.7, `rgba(${col},${0.15 * k})`], [1, `rgba(${col},0)`]]);
    });
    x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0);
    const c = cloneCanvas(src), cx2 = c.getContext('2d'); cx2.globalCompositeOperation = 'lighter'; cx2.drawImage(f, 0, 0);
    return c;
  }),
};

/* ---------------------------------------------------------------- 液化 */
async function liquifyDialog() {
  const t = prepareEdit(); if (!t) return;
  if (t.kind === 'qm') { toast('快速蒙版模式下不可用'); return; }
  const src = cloneCanvas(t.canvas), W = src.width, H = src.height;
  const s = Math.min(1, 760 / W, 470 / H), pw = Math.max(1, Math.round(W * s)), ph = Math.max(1, Math.round(H * s));
  const small = makeCanvas(pw, ph); small.getContext('2d').drawImage(src, 0, 0, pw, ph);
  const sd = small.getContext('2d').getImageData(0, 0, pw, ph).data;
  const DX = new Float32Array(pw * ph), DY = new Float32Array(pw * ph);
  const st = { tool: 'warp', size: 120, pressure: 50 };
  const sampleField = (F, x, y) => {
    x = clamp(x, 0, pw - 1.001); y = clamp(y, 0, ph - 1.001);
    const x0 = x | 0, y0 = y | 0, ax = x - x0, ay = y - y0, i = y0 * pw + x0;
    return (F[i] * (1 - ax) + F[i + 1] * ax) * (1 - ay) + (F[i + pw] * (1 - ax) + F[i + pw + 1] * ax) * ay;
  };
  let cv, ox;
  const draw = () => {
    const img = ox.createImageData(pw, ph), d = img.data;
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const k = y * pw + x, sx = clamp(x + DX[k], 0, pw - 1.001), sy = clamp(y + DY[k], 0, ph - 1.001);
      const x0 = sx | 0, y0 = sy | 0, ax = sx - x0, ay = sy - y0, i00 = (y0 * pw + x0) * 4, i01 = i00 + pw * 4, o = k * 4;
      for (let c = 0; c < 4; c++) d[o + c] = (sd[i00 + c] * (1 - ax) + sd[i00 + 4 + c] * ax) * (1 - ay) + (sd[i01 + c] * (1 - ax) + sd[i01 + 4 + c] * ax) * ay;
    }
    ox.putImageData(img, 0, 0);
  };
  const brush = (cx, cy, mx, my) => {
    const R = Math.max(2, st.size * s / 2), k = st.pressure / 100;
    const x1 = Math.max(0, Math.floor(cx - R)), x2 = Math.min(pw - 1, Math.ceil(cx + R)), y1 = Math.max(0, Math.floor(cy - R)), y2 = Math.min(ph - 1, Math.ceil(cy + R));
    const ODX = st.tool === 'warp' ? DX.slice() : null, ODY = st.tool === 'warp' ? DY.slice() : null;
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) {
      const dx = x - cx, dy = y - cy, d2 = (dx * dx + dy * dy) / (R * R); if (d2 >= 1) continue;
      const w = (1 - d2) * (1 - d2), i = y * pw + x;
      if (st.tool === 'warp') { const ux = mx * w * k * 1.6, uy = my * w * k * 1.6; DX[i] = sampleField(ODX, x - ux, y - uy) - ux; DY[i] = sampleField(ODY, x - ux, y - uy) - uy; }
      else if (st.tool === 'bloat') { DX[i] -= dx * w * k * 0.06; DY[i] -= dy * w * k * 0.06; }
      else if (st.tool === 'pucker') { DX[i] += dx * w * k * 0.06; DY[i] += dy * w * k * 0.06; }
      else if (st.tool === 'twirl') { DX[i] += dy * w * k * 0.05; DY[i] -= dx * w * k * 0.05; }
      else if (st.tool === 'twirlccw') { DX[i] -= dy * w * k * 0.05; DY[i] += dx * w * k * 0.05; }
      else if (st.tool === 'reconstruct') { DX[i] *= 1 - w * k * 0.3; DY[i] *= 1 - w * k * 0.3; }
    }
  };
  const buildUI = () => {
    const wrap = document.createElement('div'); wrap.className = 'liquify';
    const TOOLS_L = [['warp', '向前变形'], ['reconstruct', '重建'], ['twirl', '顺时针旋转扭曲'], ['twirlccw', '逆时针旋转扭曲'], ['pucker', '褶皱'], ['bloat', '膨胀']];
    const bar = document.createElement('div'); bar.className = 'liq-bar';
    bar.innerHTML = TOOLS_L.map(([k, n]) => `<button data-t="${k}" class="${k === st.tool ? 'on' : ''}">${n}</button>`).join('') +
      `<label>大小<input type="range" min="10" max="800" value="${st.size}" data-k="size"></label><label>压力<input type="range" min="1" max="100" value="${st.pressure}" data-k="pressure"></label><button data-act="reset">全部恢复</button>`;
    bar.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.tool = b.dataset.t; bar.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); });
    bar.querySelectorAll('[data-k]').forEach(el => el.oninput = () => { st[el.dataset.k] = +el.value; });
    bar.querySelector('[data-act=reset]').onclick = () => { DX.fill(0); DY.fill(0); draw(); };
    cv = makeCanvas(pw, ph); cv.className = 'liq-canvas'; ox = cv.getContext('2d');
    const ring = makeCanvas(pw, ph); ring.className = 'liq-ring';
    const stage = document.createElement('div'); stage.className = 'liq-stage'; stage.style.width = pw + 'px'; stage.style.height = ph + 'px'; stage.append(cv, ring);
    let down = false, last = null, timer = null, queued = false;
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * pw / r.width, y: (e.clientY - r.top) * ph / r.height }; };
    const showRing = p => { const rx = ring.getContext('2d'); rx.clearRect(0, 0, pw, ph); if (!p) return; rx.beginPath(); rx.arc(p.x, p.y, Math.max(2, st.size * s / 2), 0, Math.PI * 2); rx.strokeStyle = 'rgba(255,255,255,.9)'; rx.stroke(); rx.beginPath(); rx.arc(p.x, p.y, Math.max(2, st.size * s / 2) + 1, 0, Math.PI * 2); rx.strokeStyle = 'rgba(0,0,0,.7)'; rx.stroke(); };
    const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; draw(); }); };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); down = true; last = pos(e);
      if (st.tool !== 'warp') { timer = setInterval(() => { if (last) { brush(last.x, last.y, 0, 0); redraw(); } }, 40); brush(last.x, last.y, 0, 0); redraw(); }
    });
    cv.addEventListener('pointermove', e => {
      const p = pos(e); showRing(p);
      if (!down) return;
      if (st.tool === 'warp') {
        const dx = p.x - last.x, dy = p.y - last.y, dist = Math.hypot(dx, dy), step = Math.max(1, st.size * s / 8), n = Math.max(1, Math.ceil(dist / step));
        for (let i = 0; i < n; i++) brush(last.x + dx * (i + 1) / n, last.y + dy * (i + 1) / n, dx / n, dy / n);
      } else brush(p.x, p.y, 0, 0);
      last = p; redraw();
    });
    const up = () => { down = false; clearInterval(timer); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => showRing(null));
    wrap.append(bar, stage);
    draw();
    return wrap;
  };
  const v = await showDialog({ title: '液化', wide: 'xl', fields: [{ type: 'custom', render: buildUI }] });
  if (!v) return;
  const sdFull = src.getContext('2d').getImageData(0, 0, W, H).data, out = new ImageData(W, H), od = out.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = x * s, fy = y * s;
    const sx = clamp(x + sampleField(DX, fx, fy) / s, 0, W - 1.001), sy = clamp(y + sampleField(DY, fx, fy) / s, 0, H - 1.001);
    const x0 = sx | 0, y0 = sy | 0, ax = sx - x0, ay = sy - y0, i00 = (y0 * W + x0) * 4, i01 = i00 + W * 4, o = (y * W + x) * 4;
    for (let c = 0; c < 4; c++) od[o + c] = (sdFull[i00 + c] * (1 - ax) + sdFull[i00 + 4 + c] * ax) * (1 - ay) + (sdFull[i01 + c] * (1 - ax) + sdFull[i01 + 4 + c] * ax) * ay;
  }
  const res = makeCanvas(W, H); res.getContext('2d').putImageData(out, 0, 0);
  replaceInSel(t.ctx, src, res); touchTarget(t); render(); pushHistory('液化');
}

/* ---------------------------------------------------------------- 内容识别填充（多尺度 PatchMatch） */
/* 算法在 patchmatch.js；这里优先交给后台线程 fill-worker.js，界面保持可响应，并能显示进度、随时取消 */
function startFillJob(data, hole, W, H, onProgress) {
  let worker = null, finish;
  const backup = data.slice();          // 数据会转交给后台线程；万一线程出错，用这份在页面里重算
  const promise = new Promise((resolve, reject) => {
    finish = resolve;
    const inPage = why => {               // 后台线程不可用：在页面里直接算（会卡住界面，但结果一样）
      if (why) console.error('后台线程不可用，改在页面中计算：', why);
      setTimeout(() => { try { resolve({ ok: PatchMatch.fill(backup, hole, W, H, onProgress), data: backup }); } catch (err) { reject(err); } }, 30);
    };
    try { worker = new Worker('js/fill-worker.js'); } catch (err) { worker = null; inPage(err.message); return; }
    worker.onmessage = e => {
      if (e.data.progress != null) { onProgress(e.data.progress); return; }
      if (e.data.done) { worker.terminate(); resolve({ ok: e.data.ok, data: e.data.data }); }
    };
    worker.onerror = e => { e.preventDefault(); worker.terminate(); worker = null; inPage(e.message || 'worker error'); };
    worker.postMessage({ data, hole, W, H }, [data.buffer]);
  });
  return { promise, cancel() { if (worker) { worker.terminate(); finish({ cancelled: true }); } } };
}
async function contentAwareFill() {
  if (!doc.sel) { toast('请先用选区框住要移除的内容'); return; }
  const t = prepareEdit(); if (!t) return;
  if (t.kind !== 'layer') { toast('内容识别填充只能用于图层像素'); return; }
  const d = doc, b = selBounds(), m = Math.max(24, Math.round(Math.max(b.w, b.h) * 0.7));
  const x0 = clamp(b.x - m, 0, doc.w), y0 = clamp(b.y - m, 0, doc.h), x1 = clamp(b.x + b.w + m, 0, doc.w), y1 = clamp(b.y + b.h + m, 0, doc.h);
  const W = x1 - x0, H = y1 - y0;
  if (W < 8 || H < 8) return;
  const img = t.ctx.getImageData(x0, y0, W, H), hole = new Uint8Array(W * H), sd = doc.sel.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) hole[y * W + x] = sd[(y0 + y) * doc.w + x0 + x] > 16 ? 1 : 0;
  const t0 = performance.now();
  const busy = Busy.show('内容识别填充', { cancellable: true });
  const job = startFillJob(img.data, hole, W, H, p => busy.progress(p));
  busy.onCancel(() => job.cancel());
  let res;
  try { res = await job.promise; }
  catch (err) { console.error('内容识别填充失败', err); toast('内容识别填充失败：' + err.message); return; }
  finally { busy.close(); }
  if (res.cancelled) { toast('已取消内容识别填充'); return; }
  if (!res.ok) { toast('选区太大，周围没有足够的取样区域'); return; }
  if (doc !== d) { toast('文档已切换，内容识别填充的结果没有应用'); return; }
  const orig = cloneCanvas(t.canvas), out = cloneCanvas(t.canvas);
  out.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(res.data.buffer, res.data.byteOffset, res.data.length), W, H), x0, y0);
  replaceInSel(t.ctx, orig, out); touchTarget(t); render(); pushHistory('内容识别填充');
  toast(`内容识别填充完成（${((performance.now() - t0) / 1000).toFixed(1)} 秒）`);
}
