'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · basics.js — 补齐的基础功能
 *  · 选择：扩大选取 / 选取相似；快速选择工具
 *  · 文件：恢复到上次存储
 *  · 文字：系统字体
 *  · 分辨率与单位：图像大小对话框、标尺单位
 *  · 首选项：单位、历史记录步数、界面缩放、自动存储、语言
 * 在 tools.js 之后、ui.js 之前加载（这里只定义函数，运行时才调用）
 * ===================================================================== */

/* ---------------------------------------------------------------- 单位 */
const UNITS = [['px', '像素'], ['cm', '厘米'], ['mm', '毫米'], ['in', '英寸']];
const docDpi = (d = doc) => d.dpi || 72;
function toPx(v, unit, dpi) { return unit === 'in' ? v * dpi : unit === 'cm' ? v / 2.54 * dpi : unit === 'mm' ? v / 25.4 * dpi : v; }
function fromPx(px, unit, dpi) { return unit === 'in' ? px / dpi : unit === 'cm' ? px / dpi * 2.54 : unit === 'mm' ? px / dpi * 25.4 : px; }
const roundUnit = (v, unit) => (unit === 'px' ? Math.round(v) : Math.round(v * 100) / 100);
const unitLabel = u => ({ px: 'px', cm: 'cm', mm: 'mm', in: 'in' })[u] || 'px';

/* ---------------------------------------------------------------- 扩大选取 / 选取相似
 * 取选区内像素的颜色范围（每个通道的最小、最大值），再向外放宽「容差」：
 * 扩大选取只吸收与选区相连的、颜色在范围内的像素；选取相似则吸收整张图里所有颜色在范围内的像素。 */
function growSelection(similar) {
  if (!doc.sel) { toast('当前没有选区'); return; }
  const t = editTarget(), w = doc.w, h = doc.h;
  const d = sourceImage(state.sampleAll || t.kind !== 'layer', t.kind === 'layer' ? t : { canvas: activeLayer().canvas }).data;
  const sel = doc.sel.data, tol = state.tolerance;
  const lo = [255, 255, 255, 255], hi = [0, 0, 0, 0]; let n = 0;
  for (let k = 0; k < w * h; k++) {
    if (sel[k] < 128) continue; n++;
    for (let c = 0, i = k * 4; c < 4; c++) { const v = d[i + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
  }
  if (!n) { toast('没有像素被选中'); return; }
  for (let c = 0; c < 4; c++) { lo[c] -= tol; hi[c] += tol; }
  const ok = k => { const i = k * 4; return d[i] >= lo[0] && d[i] <= hi[0] && d[i + 1] >= lo[1] && d[i + 1] <= hi[1] && d[i + 2] >= lo[2] && d[i + 2] <= hi[2] && d[i + 3] >= lo[3] && d[i + 3] <= hi[3]; };
  const out = new Uint8Array(w * h);
  if (similar) { for (let k = 0; k < w * h; k++) if (sel[k] >= 128 || ok(k)) out[k] = 1; }
  else {
    const q = new Int32Array(w * h); let head = 0, tail = 0;
    for (let k = 0; k < w * h; k++) if (sel[k] >= 128) { out[k] = 1; q[tail++] = k; }
    while (head < tail) {
      const k = q[head++], x = k % w;
      if (x > 0 && !out[k - 1] && ok(k - 1)) { out[k - 1] = 1; q[tail++] = k - 1; }
      if (x < w - 1 && !out[k + 1] && ok(k + 1)) { out[k + 1] = 1; q[tail++] = k + 1; }
      if (k >= w && !out[k - w] && ok(k - w)) { out[k - w] = 1; q[tail++] = k - w; }
      if (k < w * (h - 1) && !out[k + w] && ok(k + w)) { out[k + w] = 1; q[tail++] = k + w; }
    }
  }
  const m = maskArrayToCanvas(out); m.getContext('2d').drawImage(doc.sel.mask, 0, 0);   // 保留原选区的羽化边缘
  setSel(m, true, similar ? '选取相似' : '扩大选取');
}

/* ---------------------------------------------------------------- 快速选择工具
 * 像画画一样在要选的东西上涂抹：从笔刷下的像素出发向外生长，颜色接近笔刷下取样颜色的像素被吸收，
 * 遇到明显的颜色边缘就停下。生长范围限制在笔刷附近，避免漏到远处。
 * 已有选区时默认「添加到选区」，按住 Alt 从选区减去。 */
const quickSelectTool = {
  down(p, e) {
    const t = editTarget();
    const img = sourceImage(state.sampleAll || t.kind !== 'layer', t.kind === 'layer' ? t : { canvas: activeLayer().canvas });
    const mode = e.altKey ? 'sub' : (doc.sel && state.selMode === 'new' ? 'add' : (doc.sel ? state.selMode : 'new'));
    Object.assign(drag, { qs: { img, mode, region: new Uint8Array(doc.w * doc.h), mark: new Uint32Array(doc.w * doc.h), stampId: 0, sum: [0, 0, 0], sum2: [0, 0, 0], n: 0, last: null, timer: 0 } });
    this.stamp(p);
  },
  move(p) {
    const Q = drag.qs, last = Q.last, r = Math.max(2, state.brushSize / 2);
    if (last) {                                   // 两次事件之间按笔刷半径插值，涂得快也不漏
      const L = Math.hypot(p.x - last.x, p.y - last.y), n = Math.floor(L / r);
      for (let i = 1; i <= n; i++) this.stamp({ x: last.x + (p.x - last.x) * i / (n + 1), y: last.y + (p.y - last.y) * i / (n + 1) }, true);
    }
    this.stamp(p);
  },
  stamp(p, noPreview) {
    const Q = drag.qs, w = doc.w, h = doc.h, d = Q.img.data, r = Math.max(2, state.brushSize / 2);
    Q.last = { x: p.x, y: p.y };
    const cx = Math.round(p.x), cy = Math.round(p.y);
    // 1) 笔刷下的像素：取样颜色并直接加入区域
    const seeds = [];
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
        if ((x - p.x) ** 2 + (y - p.y) ** 2 > r * r) continue;
        const k = y * w + x, i = k * 4;
        for (let c = 0; c < 3; c++) { Q.sum[c] += d[i + c]; Q.sum2[c] += d[i + c] * d[i + c]; }
        Q.n++;
        if (!Q.region[k]) { Q.region[k] = 1; seeds.push(k); }
      }
    if (!Q.n) return;
    // 2) 颜色阈值：取样颜色的离散程度 + 容差，限定在合理范围
    const mean = Q.sum.map(s => s / Q.n), sd = Math.sqrt(Q.sum2.reduce((a, s2, c) => a + Math.max(0, s2 / Q.n - mean[c] * mean[c]), 0) / 3);
    const thr = clamp(sd * 2.2 + 18 + state.tolerance * 0.25, 22, 110), thr2 = thr * thr, edge2 = Math.max(30, thr * 0.75) ** 2;
    const dist2 = i => { const a = d[i] - mean[0], b = d[i + 1] - mean[1], c = d[i + 2] - mean[2]; return a * a + b * b + c * c; };
    const step2 = (i, j) => { const a = d[i] - d[j], b = d[i + 1] - d[j + 1], c = d[i + 2] - d[j + 2]; return a * a + b * b + c * c; };
    // 3) 从笔刷下的所有像素出发，按步数向外生长（最多 D 步，所以边缘是圆滑的，不会出现方块台阶）；
    //    已经选中的像素可以穿过，让后面的笔画能把整个物体连起来填满
    const D = Math.max(160, r * 8), id = ++Q.stampId, mark = Q.mark;
    let cur = [];
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++)
        if ((x - p.x) ** 2 + (y - p.y) ** 2 <= r * r) { const k = y * w + x; mark[k] = id; cur.push(k); }
    for (let depth = 0; depth < D && cur.length; depth++) {
      const next = [];
      for (const k of cur) {
        const x = k % w, i = k * 4;
        const visit = nk => {
          if (mark[nk] === id) return;
          const ni = nk * 4;
          if (Q.region[nk]) { mark[nk] = id; next.push(nk); return; }
          if (dist2(ni) > thr2 || step2(i, ni) > edge2) return;
          mark[nk] = id; Q.region[nk] = 1; next.push(nk);
        };
        if (x > 0) visit(k - 1); if (x < w - 1) visit(k + 1);
        if (k >= w) visit(k - w); if (k < w * (h - 1)) visit(k + w);
      }
      cur = next;
    }    if (!noPreview) this.preview();
  },
  preview() {                                  // 拖动中显示轮廓：节流，避免大图上卡顿
    const Q = drag.qs, now = performance.now();
    if (now - Q.timer < 90) return; Q.timer = now;
    const sel = computeSel(maskArrayToCanvas(Q.region));
    tempSelPath = sel ? sel.outline : null; drawOverlay();
  },
  up() {
    const Q = drag.qs; tempSelPath = null;
    applySelMask(maskArrayToCanvas(Q.region), Q.mode, state.feather);
    drawOverlay();
  },
};

/* ---------------------------------------------------------------- 恢复到上次存储 */
async function revertDoc() {
  const d = doc;
  if (!d.filePath || typeof native === 'undefined' || !native) { toast('这个文档还没有存储为工程或 PSD，无法恢复'); return; }
  let buf;
  try { buf = await native.readFile(d.filePath); } catch (err) { console.error(err); toast('无法读取文件：' + (err.message || err)); return; }
  const before = docs.length;
  try { await openBuffer(buf, baseName(d.filePath), extOf(d.filePath), 'open', d.filePath); }
  catch (err) { console.error(err); toast('恢复失败：' + (err.message || err)); return; }
  const tmp = doc;
  if (tmp === d || !docs.includes(tmp)) { toast('恢复失败'); return; }
  docs.splice(docs.indexOf(tmp), 1);                          // 读出来的临时文档：只取内容，不保留标签页
  const sizeChanged = tmp.w !== d.w || tmp.h !== d.h;
  Object.assign(d, {
    w: tmp.w, h: tmp.h, dpi: tmp.dpi, layers: tmp.layers, active: tmp.active, layerCounter: tmp.layerCounter,
    guides: tmp.guides, paths: tmp.paths, activePath: tmp.activePath, sel: null, lastSel: null, editMask: false, quickMask: null,
  });
  switchDoc(d);
  if (sizeChanged) { onDocResized(); fitView(); }
  render(); pushHistory('恢复');
  d.savedState = d.hist.list[d.hist.index];
  refreshTabs(); updateTitle(); refreshLayers(); if (typeof refreshPaths === 'function') refreshPaths();
  toast('已恢复到上次存储的版本（可以撤销）');
}

/* ---------------------------------------------------------------- 系统字体
 * 桌面版用 queryLocalFonts() 读取电脑里安装的字体；读不到时只提供常用字体。 */
const SystemFonts = (() => {
  const BASE = [['Microsoft YaHei', '微软雅黑'], ['SimHei', '黑体'], ['SimSun', '宋体'], ['KaiTi', '楷体'], ['FangSong', '仿宋'], ['DengXian', '等线'],
    ['Segoe UI', 'Segoe UI'], ['Arial', 'Arial'], ['Georgia', 'Georgia'], ['Times New Roman', 'Times New Roman'], ['Impact', 'Impact'], ['Consolas', 'Consolas']];
  let families = null, loading = null;
  function load() {
    if (families || loading || typeof window.queryLocalFonts !== 'function') return loading;
    loading = window.queryLocalFonts().then(list => {
      const set = new Set(list.map(f => f.family).filter(Boolean));
      for (const [v] of BASE) set.delete(v);
      families = [...set].sort((a, b) => a.localeCompare(b));
      document.querySelectorAll('select[data-fonts]').forEach(fill);
      if (typeof state !== 'undefined' && state.tool === 'text' && typeof renderOptions === 'function') renderOptions();
    }).catch(err => { console.warn('读取系统字体失败', err); }).finally(() => { loading = null; });
    return loading;
  }
  const options = cur => {
    const all = [...BASE, ...(families || []).map(f => [f, f])];
    if (cur && !all.some(([v]) => v === cur)) all.push([cur, cur]);
    return all;
  };
  function fill(sel) {
    const cur = sel.value;
    sel.innerHTML = '';
    for (const [v, l] of options(cur)) { const o = new Option(l, v); o.style.fontFamily = `"${v}"`; sel.append(o); }
    sel.value = cur;
  }
  /* 字体下拉框：第一次点开时去读系统字体（这一步需要用户操作触发） */
  function attach(sel) {
    sel.dataset.fonts = '1';
    if (!families) sel.addEventListener('pointerdown', () => load(), { once: true });
  }
  return { options, load, attach, get count() { return families ? families.length : 0; } };
})();

/* ---------------------------------------------------------------- 图像大小（像素 / 厘米 / 毫米 / 英寸 / 百分比 + 分辨率） */
async function imageSizeDialog() {
  const W0 = doc.w, H0 = doc.h, dpi0 = docDpi(), ratio = W0 / H0;
  let pxW = W0, pxH = H0, unit = state.units || 'px';
  const show = (px, u, dpi, orig) => (u === 'pct' ? Math.round(px / orig * 1000) / 10 : roundUnit(fromPx(px, u, dpi), u));
  const v = await showDialog({
    title: '图像大小', fields: [
      { type: 'header', label: `原始尺寸：${W0} × ${H0} px，${dpi0} ppi` },
      S('unit', '单位', unit, [...UNITS, ['pct', '百分比']]),
      { key: 'w', label: '宽度', type: 'number', min: 0.01, max: 100000, step: 'any', value: show(W0, unit, dpi0, W0) },
      { key: 'h', label: '高度', type: 'number', min: 0.01, max: 100000, step: 'any', value: show(H0, unit, dpi0, H0) },
      { key: 'dpi', label: '分辨率 (ppi)', type: 'number', min: 1, max: 9600, step: 'any', value: dpi0 },
      K('keep', '约束比例', true), K('resample', '重新采样', true),
      S('q', '插值方法', 'high', [['high', '两次立方（平滑）'], ['low', '两次线性'], ['none', '邻近（硬边缘）']]),
    ],
    onField(key, vals, set) {
      const u = vals.unit, dpi = +vals.dpi || dpi0;
      const sync = () => { set('w', show(pxW, u, dpi, W0)); set('h', show(pxH, u, dpi, H0)); };
      if (key === 'unit') { sync(); return; }
      if (key === 'resample' && !vals.resample) { pxW = W0; pxH = H0; set('keep', true); sync(); return; }
      if (key === 'w' || key === 'h') {
        const val = +vals[key] || 0;
        if (!vals.resample) {                  // 不重新采样：像素不变，改的是分辨率
          if (u === 'px' || u === 'pct') { sync(); return; }
          const inches = fromPx(toPx(val, u, 1), 'in', 1), px = key === 'w' ? W0 : H0;
          if (inches > 0) { set('dpi', Math.round(px / inches * 100) / 100); const nd = px / inches; set(key === 'w' ? 'h' : 'w', show(key === 'w' ? H0 : W0, u, nd, key === 'w' ? H0 : W0)); }
          return;
        }
        const px = u === 'pct' ? val / 100 * (key === 'w' ? W0 : H0) : toPx(val, u, dpi);
        if (key === 'w') { pxW = px; if (vals.keep) { pxH = px / ratio; set('h', show(pxH, u, dpi, H0)); } }
        else { pxH = px; if (vals.keep) { pxW = px * ratio; set('w', show(pxW, u, dpi, W0)); } }
        return;
      }
      if (key === 'dpi') {
        if (vals.resample && u !== 'px' && u !== 'pct') {    // 物理尺寸不变，像素随分辨率变化
          pxW = toPx(+vals.w, u, dpi); pxH = toPx(+vals.h, u, dpi);
        } else sync();
      }
    },
  });
  if (!v) return;
  const dpi = clamp(+v.dpi || dpi0, 1, 9600);
  state.units = v.unit === 'pct' ? state.units : v.unit; savePrefs();
  if (!v.resample) { doc.dpi = dpi; drawOverlay(); updateStatus(); toast(`分辨率已改为 ${dpi} ppi（像素不变）`); return; }
  const w = clamp(Math.round(pxW), 1, 16000), h = clamp(Math.round(pxH), 1, 16000);
  doc.dpi = dpi;
  if (w === doc.w && h === doc.h) { drawOverlay(); toast(`分辨率已改为 ${dpi} ppi`); return; }
  transformDoc(w, h, (c, s) => { if (v.q === 'none') c.imageSmoothingEnabled = false; else c.imageSmoothingQuality = v.q; c.drawImage(s, 0, 0, w, h); }, '图像大小');
}

/* ---------------------------------------------------------------- 首选项 */
function applyUiScale() {
  const f = clamp(+state.uiScale || 100, 70, 200) / 100;
  if (window.pfNative && pfNative.setZoom) pfNative.setZoom(f);
  setTimeout(() => { if (typeof resizeOverlay === 'function') resizeOverlay(); }, 60);
}
async function preferencesDialog() {
  const v = await showDialog({
    title: '首选项', fields: [
      { type: 'header', label: '常规' },
      S('units', '标尺和尺寸单位', state.units || 'px', UNITS),
      { key: 'historyMax', label: '历史记录步数', type: 'number', min: 10, max: 300, value: state.historyMax || 60 },
      S('autosaveMin', '自动存储', String(state.autosaveMin ?? 2), [['0', '关闭'], ['1', '每 1 分钟'], ['2', '每 2 分钟'], ['5', '每 5 分钟'], ['10', '每 10 分钟']]),
      { type: 'header', label: '界面' },
      S('uiScale', '界面缩放', String(state.uiScale || 100), [['80', '80%'], ['90', '90%'], ['100', '100%'], ['110', '110%'], ['125', '125%'], ['150', '150%']]),
      S('lang', '语言 / Language', I18N.lang, I18N.LANGS),
    ],
  });
  if (!v) return;
  state.units = v.units;
  state.historyMax = clamp(v.historyMax | 0, 10, 300);
  state.autosaveMin = +v.autosaveMin;
  const scaleChanged = String(state.uiScale || 100) !== v.uiScale;
  state.uiScale = +v.uiScale;
  savePrefs(); drawOverlay();
  if (scaleChanged) applyUiScale();
  if (v.lang !== I18N.lang) I18N.set(v.lang); else toast('首选项已保存');
}

/* ---------------------------------------------------------------- 注册快速选择工具（和魔棒同一组，快捷键 W） */
TOOLS.quickSelect = { name: '快速选择工具', key: 'w', cursor: 'crosshair', paint: true };
ICONS.quickSelect = '<path d="M5 19c2-1 3-3 3-5"/><circle cx="12" cy="9" r="5" stroke-dasharray="2.5 2"/><path d="m7 21 3-5"/>';
toolHandlers.quickSelect = quickSelectTool;
TOOL_GROUPS[TOOL_GROUPS.findIndex(g => g.includes('wand'))].unshift('quickSelect');
