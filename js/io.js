'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · io.js
 * 文件读写（Electron 原生 / 浏览器回退）· 存储与另存为 · 最近打开 · PSD 读写
 * 自动保存与崩溃恢复 · 批量导出（图层 / 选区 / 多倍尺寸）
 * ===================================================================== */

const native = window.pfNative || null;
const baseName = p => String(p).split(/[\\/]/).pop();
const dirName = p => { const s = String(p), i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/')); return i >= 0 ? s.slice(0, i) : ''; };
const extOf = n => ((String(n).match(/\.([^.\\/]+)$/) || [])[1] || '').toLowerCase();
const stripExt = n => String(n).replace(/\.[^.\\/]+$/, '');
const joinPath = (dir, name) => (dir ? dir.replace(/[\\/]+$/, '') + '\\' + name : name);
const safeName = s => String(s).replace(/[\\/:*?"<>|\r\n]/g, '_').trim() || '未命名';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon' };
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'];
let lastDir = '';
let recentList = [];

function canvasToBlob(c, fmt = 'png', q = 0.92) {
  const type = MIME[fmt] || 'image/png';
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('编码失败'))), type, q));
}
async function writeTo(path, data) {
  if (data instanceof Blob) data = await data.arrayBuffer();
  await native.writeFile(path, data);
  lastDir = dirName(path);
}

/* ---------------------------------------------------------------- 工程序列化 */
function serializeProject(d = doc) {
  return JSON.stringify({
    app: 'PixelWorks', version: 3, w: d.w, h: d.h, dpi: d.dpi || 72, active: d.active, guides: d.guides, paths: d.paths, name: d.name, filePath: d.filePath || null,
    channels: (d.savedSels || []).map(s => ({ name: s.name, data: s.mask.toDataURL('image/png') })),
    layers: d.layers.map(L => ({
      id: L.id, type: L.type, parent: L.parent, collapsed: L.collapsed, adj: L.adj,
      name: L.name, visible: L.visible, opacity: L.opacity, blend: L.blend, clip: L.clip, lockAlpha: L.lockAlpha, lockAll: L.lockAll, lockPos: !!L.lockPos,
      fx: L.fx, text: L.text, shape: L.shape || undefined, data: L.type === 'layer' ? L.canvas.toDataURL('image/png') : null,
      mask: L.mask ? { enabled: L.mask.enabled, data: L.mask.canvas.toDataURL('image/png') } : null,
    })),
  });
}
function markSaved(d, path) {
  if (path !== undefined) { d.filePath = native ? path : null; d.name = stripExt(baseName(path)); }
  d.savedState = d.hist.list[d.hist.index];
  autosaveForget(d);
  if (d === doc) { refreshTabs(); updateTitle(); }
}

/* ---------------------------------------------------------------- 存储 / 另存为 */
const SAVE_FORMATS = [['pfp', '像素工坊工程 (*.pfp)'], ['psd', 'Photoshop (*.psd)'], ['png', 'PNG (*.png)'], ['jpg', 'JPEG (*.jpg)'], ['webp', 'WebP (*.webp)']];
async function encodeDoc(fmt, q = 0.92) {
  if (fmt === 'pfp') return serializeProject();
  if (fmt === 'psd') return buildPsdBuffer();
  return canvasToBlob(flattenCanvas(fmt === 'jpg' || fmt === 'jpeg' ? '#ffffff' : null), fmt, q);
}
async function writeDocTo(path, fmt) {
  if (tf) commitTransform();
  try {
    const data = await encodeDoc(fmt);
    if (native) await writeTo(path, data);
    else download(data instanceof Blob ? data : new Blob([data], { type: 'application/octet-stream' }), baseName(path));
  } catch (err) { console.error(err); toast('存储失败：' + (err.message || err)); return false; }
  if (fmt === 'pfp' || fmt === 'psd') { markSaved(doc, path); if (native) addRecent(path); }
  toast(`已存储：${baseName(path)}`);
  return true;
}
async function saveDoc() {
  const p = doc.filePath, fmt = p ? extOf(p) : null;
  if (native && p && (fmt === 'pfp' || fmt === 'psd')) return writeDocTo(p, fmt);
  return saveAsDialog();
}
async function saveAsDialog() {
  if (tf) commitTransform();
  if (native) {
    const def = joinPath(lastDir || (doc.filePath ? dirName(doc.filePath) : ''), safeName(doc.name) + '.' + (doc.filePath && extOf(doc.filePath) === 'psd' ? 'psd' : 'pfp'));
    const p = await native.saveDialog({ defaultPath: def, filters: SAVE_FORMATS.map(([e, n]) => ({ name: tr(n), extensions: e === 'jpg' ? ['jpg', 'jpeg'] : [e] })) });
    if (!p) return false;
    let fmt = extOf(p); if (!SAVE_FORMATS.some(([e]) => e === fmt) && fmt !== 'jpeg') fmt = 'pfp';
    return writeDocTo(p, fmt);
  }
  const v = await showDialog({ title: '存储为', fields: [{ key: 'name', label: '文件名', type: 'text', value: doc.name }, S('fmt', '格式', 'pfp', SAVE_FORMATS)] });
  if (!v) return false;
  return writeDocTo(`${safeName(v.name || doc.name)}.${v.fmt}`, v.fmt);
}
// 兼容旧调用
function saveProject() { return saveDoc(); }

/* ---------------------------------------------------------------- 打开 */
const OPEN_FILTERS = [{ name: '所有支持的文件', extensions: ['pfp', 'psd', ...IMAGE_EXTS] }, { name: '像素工坊工程', extensions: ['pfp'] },
  { name: 'Photoshop', extensions: ['psd'] }, { name: '图像', extensions: IMAGE_EXTS }];
async function openFiles(mode = 'open') {
  if (!native) return openFile(mode);
  const paths = await native.openDialog({ filters: (mode === 'open' ? OPEN_FILTERS : [OPEN_FILTERS[0]]).map(f => ({ ...f, name: tr(f.name) })), multi: mode === 'open' });
  for (const p of paths) await openPath(p, mode);
}
async function openPath(p, mode = 'open') {
  try {
    const buf = await native.readFile(p), name = baseName(p), ext = extOf(name);
    lastDir = dirName(p);
    await openBuffer(buf, name, ext, mode, p);
    addRecent(p);
  } catch (err) { console.error(err); toast('无法打开：' + baseName(p) + '（' + (err.message || err) + '）'); recentList = await native.recentGet(); }
}
async function openBuffer(buf, name, ext, mode, path = null) {
  if (ext === 'pfp') {
    if (mode === 'layer') { toast('工程文件只能作为文档打开'); mode = 'open'; }
    await loadProject(new TextDecoder().decode(buf), name, path);
  } else if (ext === 'psd') await openPsd(buf, name, mode, path);
  else {
    const img = await loadImageFile(new Blob([buf], { type: MIME[ext] || '' }));
    if (mode === 'open') openImageAsDoc(img, name); else importAsLayer(img, stripExt(name), undefined, undefined, true);
  }
  closePristineStartDoc();
}
/* 启动时的空白文档在打开其他文件后自动关闭 */
function closePristineStartDoc() {
  const d = docs[0];
  if (docs.length > 1 && d && d._startDoc && d.hist.list.length === 1 && !isDirty(d)) {
    docs.splice(0, 1); refreshTabs();
  }
}
async function handleFile(f, mode) {
  try {
    if (native) { const p = await native.pathForFile(f); if (p) return openPath(p, mode); }
    await openBuffer(await f.arrayBuffer(), f.name, extOf(f.name), mode);
  } catch (err) { console.error(err); toast('无法打开文件：' + f.name); }
}

/* ---------------------------------------------------------------- 最近打开 */
async function addRecent(p) { if (native && p) recentList = await native.recentAdd(p); }
function recentMenuItems() {
  if (!native) return [['（仅桌面版可用）', '', () => {}, { enabled: () => false }]];
  if (!recentList.length) return [['（无）', '', () => {}, { enabled: () => false }]];
  return [...recentList.slice(0, 10).map((p, i) => [`${i + 1}. ${baseName(p)}`, '', () => openPath(p)]), '-',
    ['清除最近打开的文件', '', async () => { recentList = await native.recentClear(); }]];
}

/* ---------------------------------------------------------------- PSD */
const PSD_BLEND = { 'source-over': 'normal', multiply: 'multiply', 'color-burn': 'color burn', darken: 'darken', screen: 'screen', 'color-dodge': 'color dodge',
  lighten: 'lighten', overlay: 'overlay', 'soft-light': 'soft light', 'hard-light': 'hard light', difference: 'difference', exclusion: 'exclusion',
  hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity' };
const PSD_BLEND_REV = Object.fromEntries(Object.entries(PSD_BLEND).map(([a, b]) => [b, a]));
Object.assign(PSD_BLEND_REV, { 'linear dodge': 'lighter', 'linear burn': 'multiply', 'pass through': 'source-over', 'darker color': 'darken', 'lighter color': 'lighten' });
function maskToGray(mc) {
  const c = makeCanvas(mc.width, mc.height), x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(mc, 0, 0);
  return c;
}
function grayToMask(gc, left, top, defaultColor, w, h) {
  const m = createMask(w, h, defaultColor >= 128), x = m.ctx;
  const g = makeCanvas(gc.width, gc.height), gx = g.getContext('2d'); gx.drawImage(gc, 0, 0);
  const img = gx.getImageData(0, 0, g.width, g.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = v; }
  gx.putImageData(img, 0, 0);
  x.clearRect(left, top, g.width, g.height); x.drawImage(g, left, top);
  return m;
}
function buildPsd() {
  const skipped = [], baked = [];
  const node = L => {
    const base = { name: L.name, hidden: !L.visible, opacity: L.opacity, blendMode: PSD_BLEND[L.blend] || 'normal', clipping: !!L.clip, transparencyProtected: !!L.lockAlpha };
    if (L.mask) base.mask = { canvas: maskToGray(L.mask.canvas), left: 0, top: 0, right: doc.w, bottom: doc.h, defaultColor: 0, disabled: !L.mask.enabled };
    if (L.type === 'group') { const ch = childrenOf(doc.layers, L.id).map(node).filter(Boolean); return { ...base, opened: !L.collapsed, children: ch }; }
    if (L.type === 'adjust') { skipped.push(L.name); return null; }
    let src = L.canvas;
    if (fxActive(L.fx)) { src = makeCanvas(doc.w, doc.h); renderFx(src.getContext('2d'), L.canvas, L.fx); baked.push(L.name); }
    else if (L.text || L.shape) baked.push(L.name);
    const b = contentBounds(src);
    if (b) {
      const c = makeCanvas(b.w, b.h); c.getContext('2d').drawImage(src, -b.x, -b.y);
      Object.assign(base, { canvas: c, left: b.x, top: b.y, right: b.x + b.w, bottom: b.y + b.h });
    }
    return base;
  };
  const r = doc.dpi || 72;
  const psd = { width: doc.w, height: doc.h, imageResources: { resolutionInfo: { horizontalResolution: r, horizontalResolutionUnit: 'PPI', widthUnit: 'Inches', verticalResolution: r, verticalResolutionUnit: 'PPI', heightUnit: 'Inches' } }, canvas: flattenCanvas(), children: childrenOf(doc.layers, null).map(node).filter(Boolean) };
  return { psd, skipped, baked };
}
async function buildPsdBuffer() {
  if (typeof agPsd === 'undefined') throw new Error('PSD 模块未加载');
  const { psd, skipped, baked } = buildPsd();
  const buf = agPsd.writePsd(psd, { generateThumbnail: true });
  const notes = [];
  if (skipped.length) notes.push(`${skipped.length} 个调整图层未写入图层（合成图已包含其效果）`);
  if (baked.length) notes.push(`${baked.length} 个文字/形状/样式图层已栅格化`);
  if (notes.length) setTimeout(() => toast('PSD：' + notes.join('；')), 1800);
  return buf;
}
async function openPsd(buf, name, mode, path) {
  if (typeof agPsd === 'undefined') throw new Error('PSD 模块未加载');
  const psd = agPsd.readPsd(new Uint8Array(buf), { skipThumbnail: true });
  if (mode === 'layer') { if (psd.canvas) importAsLayer(psd.canvas, stripExt(name), undefined, undefined, true); return; }
  const W = psd.width, H = psd.height, d = createDoc(W, H, stripExt(name));
  const ri = psd.imageResources && psd.imageResources.resolutionInfo;
  if (ri && ri.horizontalResolution) d.dpi = Math.round((ri.horizontalResolutionUnit === 'PPCM' ? ri.horizontalResolution * 2.54 : ri.horizontalResolution) * 100) / 100;
  const layers = []; let skipped = 0;
  const add = (nodeP, parentId) => {
    for (const ch of nodeP.children || []) {
      if (!ch.children && !ch.canvas && (ch.adjustment || ch.vectorFill)) { skipped++; continue; }
      const L = createLayer(ch.name || '图层', W, H);
      Object.assign(L, { visible: !ch.hidden, opacity: ch.opacity ?? 1, blend: PSD_BLEND_REV[ch.blendMode] || 'source-over', clip: !!ch.clipping, lockAlpha: !!ch.transparencyProtected, parent: parentId });
      if (ch.children) { L.type = 'group'; L.collapsed = !ch.opened; layers.push(L); add(ch, L.id); }
      else { if (ch.canvas) L.ctx.drawImage(ch.canvas, ch.left || 0, ch.top || 0); layers.push(L); }
      if (ch.mask && ch.mask.canvas) { L.mask = grayToMask(ch.mask.canvas, ch.mask.left || 0, ch.mask.top || 0, ch.mask.defaultColor || 0, W, H); L.mask.enabled = !ch.mask.disabled; }
      touch(L);
    }
  };
  add(psd, null);
  if (!layers.some(l => l.type === 'layer')) {
    const L = createLayer(I18N.name('背景'), W, H); if (psd.canvas) L.ctx.drawImage(psd.canvas, 0, 0); layers.unshift(L);
  }
  d.layers = layers; d.active = layers.length - 1; d.layerCounter = layers.length; d.filePath = path;
  addDoc(d); resetHistory('打开 PSD');
  if (skipped) toast(`有 ${skipped} 个调整/形状图层暂不支持，已跳过`);
}

/* ---------------------------------------------------------------- 自动保存与崩溃恢复 */
const SESSION_ID = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const idbStore = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('pixelforge', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('autosave', { keyPath: 'key' });
      r.onsuccess = () => res(this.db = r.result); r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction('autosave', mode), s = t.objectStore('autosave'), out = fn(s); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); },
};
const autosaveStore = native ? {
  init: () => native.autosaveInit(SESSION_ID),
  write: (k, t) => native.autosaveWrite(k, t),
  del: k => native.autosaveDelete(k),
  readOld: async p => new TextDecoder().decode(await native.readFile(p)),
  removeOld: p => native.autosaveRemove(p),
} : {
  init: async () => (await idbStore.tx('readonly', s => s.getAll())).filter(e => e.session !== SESSION_ID).map(e => e.key),
  write: (k, t) => idbStore.tx('readwrite', s => s.put({ key: `${SESSION_ID}-${k}`, session: SESSION_ID, text: t, time: Date.now() })),
  del: k => idbStore.tx('readwrite', s => s.delete(`${SESSION_ID}-${k}`)),
  readOld: async key => (await idbStore.tx('readonly', s => s.get(key))).text,
  removeOld: key => idbStore.tx('readwrite', s => s.delete(key)),
};
function autosaveForget(d) { if (d._autoSaved) { d._autoSaved = false; d._autoState = null; autosaveStore.del(d.id).catch(() => {}); } }
let autosaveBusy = false;
async function autosaveTick(force = false) {
  if (autosaveBusy || !state.autosaveMin) return;
  autosaveBusy = true;
  try {
    for (const d of [...docs]) {
      if (!isDirty(d)) { autosaveForget(d); continue; }
      const cur = d.hist.list[d.hist.index];
      if (d._autoState === cur) continue;
      if (!force && d._autoTime && Date.now() - d._autoTime < state.autosaveMin * 60000) continue;
      await autosaveStore.write(d.id, serializeProject(d));
      Object.assign(d, { _autoState: cur, _autoTime: Date.now(), _autoSaved: true });
      await sleep(0);
    }
  } catch (err) { console.error('自动保存失败', err); }
  finally { autosaveBusy = false; }
}
async function checkRecovery() {
  let found = [];
  try { found = await autosaveStore.init(); } catch (err) { console.error(err); return; }
  if (!found.length) return;
  const v = await showDialog({
    title: '恢复未存储的文档', buttons: [{ label: '丢弃', value: 'discard' }, { label: '全部恢复', value: 'restore', primary: true }],
    html: `<p class="note">像素工坊上次没有正常关闭，发现 <b>${found.length}</b> 个未存储的文档。是否恢复？</p>`,
  });
  if (v && v._btn === 'restore') {
    for (const h of found) {
      try {
        const text = await autosaveStore.readOld(h), meta = JSON.parse(text);
        await loadProject(text, (meta.name || '恢复的文档') + '.pfp', meta.filePath || null);
        doc.name = (meta.name || '恢复的文档') + '（已恢复）'; doc.savedState = null;
        refreshTabs(); updateTitle();
      } catch (err) { console.error(err); }
    }
    closePristineStartDoc();
    toast(`已恢复 ${found.length} 个文档，请记得存储`);
  }
  for (const h of found) await autosaveStore.removeOld(h).catch(() => {});
}
async function autosaveSettingsDialog() {
  const v = await showDialog({ title: '自动存储', fields: [S('m', '存储恢复信息的间隔', String(state.autosaveMin), [['0', '关闭'], ['1', '每 1 分钟'], ['2', '每 2 分钟'], ['5', '每 5 分钟'], ['10', '每 10 分钟']])],
    html: '<p class="note">自动存储会在后台保存未存储文档的恢复副本。程序意外关闭后，下次启动时可以恢复。正常存储或关闭文档后，恢复副本会被自动删除。</p>' });
  if (v) { state.autosaveMin = +v.m; savePrefs(); toast(state.autosaveMin ? `自动存储：每 ${state.autosaveMin} 分钟` : '自动存储已关闭'); }
}

/* ---------------------------------------------------------------- 批量导出 */
async function pickExportFolder() {
  if (!native) return '__download__';
  const p = await native.folderDialog();
  if (p) lastDir = p;
  return p;
}
async function writeExport(folder, name, blob) {
  if (folder === '__download__') { download(blob, name); await sleep(250); return; }
  await writeTo(joinPath(folder, name), blob);
}
const FMT_OPTS = [['png', 'PNG'], ['jpg', 'JPEG'], ['webp', 'WebP']];
async function encodeCanvas(c, fmt, q) {
  if (fmt === 'jpg') { const o = makeCanvas(c.width, c.height), x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0); c = o; }
  return canvasToBlob(c, fmt, q / 100);
}
function cropCanvas(c, b) { const o = makeCanvas(b.w, b.h); o.getContext('2d').drawImage(c, -b.x, -b.y); return o; }
async function exportLayersDialog() {
  if (tf) commitTransform();
  const v = await showDialog({
    title: '将图层导出到文件', fields: [
      { key: 'prefix', label: '文件名前缀', type: 'text', value: safeName(doc.name) + '_' }, S('fmt', '格式', 'png', FMT_OPTS), R('q', '品质', 1, 100, 92, '%'),
      K('visible', '仅导出可见图层', true), K('trim', '裁切掉透明区域', true), K('fx', '包含图层样式和蒙版', true)],
    html: native ? '<p class="note">确定后选择保存的文件夹。</p>' : '<p class="note">浏览器模式下会逐个下载。</p>',
  });
  if (!v) return;
  const list = doc.layers.filter(l => l.type === 'layer' && (!v.visible || (l.visible && !ancestorsHidden(l))));
  if (!list.length) { toast('没有可导出的图层'); return; }
  const folder = await pickExportFolder(); if (!folder) return;
  toast('正在导出…'); await sleep(30);
  let n = 0;
  for (const [k, L] of list.slice().reverse().entries()) {
    let c = makeCanvas(doc.w, doc.h); const x = c.getContext('2d');
    x.globalAlpha = L.opacity; x.drawImage(v.fx ? bakedLayerCanvas(L) : L.canvas, 0, 0);
    if (v.trim) { const b = contentBounds(c); if (!b) continue; c = cropCanvas(c, b); }
    await writeExport(folder, `${v.prefix}${String(k + 1).padStart(2, '0')}_${safeName(L.name)}.${v.fmt}`, await encodeCanvas(c, v.fmt, v.q));
    n++;
  }
  toast(`已导出 ${n} 个图层`);
  if (native && n) native.showInFolder(folder);
}
async function exportSelectionDialog() {
  if (!doc.sel) { toast('请先建立选区'); return; }
  const v = await showDialog({
    title: '导出选区', fields: [S('src', '内容', 'merged', [['merged', '所有可见图层（合并）'], ['layer', '仅当前图层']]), S('fmt', '格式', 'png', FMT_OPTS), R('q', '品质', 1, 100, 92, '%'),
      R('scale', '缩放', 10, 400, 100, '%')],
  });
  if (!v) return;
  const src = v.src === 'merged' ? flattenCanvas() : cloneCanvas(editTarget().canvas), b = selBounds();
  let c = cropCanvas(maskBySel(src), b);
  if (v.scale !== 100) c = resampleCanvas(c, Math.max(1, Math.round(b.w * v.scale / 100)), Math.max(1, Math.round(b.h * v.scale / 100)));
  const blob = await encodeCanvas(c, v.fmt, v.q), name = `${safeName(doc.name)}_选区.${v.fmt}`;
  if (native) {
    const p = await native.saveDialog({ defaultPath: joinPath(lastDir, name), filters: [{ name: v.fmt.toUpperCase(), extensions: [v.fmt] }] });
    if (!p) return; await writeTo(p, blob);
  } else download(blob, name);
  toast(`已导出选区 ${c.width} × ${c.height}`);
}
function resampleCanvas(src, w, h) {
  let cur = src;
  while (cur.width / 2 >= w && cur.height / 2 >= h) {          // 大幅缩小时逐级减半，画质更好
    const half = makeCanvas(Math.round(cur.width / 2), Math.round(cur.height / 2)), x = half.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, half.width, half.height); cur = half;
  }
  const o = makeCanvas(w, h), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, w, h);
  return o;
}
const SCALES = [['s05', 0.5, '@0.5x'], ['s1', 1, ''], ['s15', 1.5, '@1.5x'], ['s2', 2, '@2x'], ['s3', 3, '@3x'], ['s4', 4, '@4x']];
async function exportMultiSizeDialog() {
  if (tf) commitTransform();
  const v = await showDialog({
    title: '多倍尺寸导出', fields: [
      { key: 'name', label: '文件名', type: 'text', value: safeName(doc.name) }, S('fmt', '格式', 'png', FMT_OPTS), R('q', '品质', 1, 100, 92, '%'),
      { type: 'header', label: `以当前尺寸 ${doc.w} × ${doc.h} 为 1x` },
      ...SCALES.map(([k, s, suf]) => K(k, `${s}x${suf ? '（' + suf + '）' : ''} → ${Math.round(doc.w * s)} × ${Math.round(doc.h * s)}`, k === 's1' || k === 's2' || k === 's3'))],
  });
  if (!v) return;
  const chosen = SCALES.filter(([k]) => v[k]); if (!chosen.length) { toast('请至少选择一个尺寸'); return; }
  const folder = await pickExportFolder(); if (!folder) return;
  toast('正在导出…'); await sleep(30);
  const flat = flattenCanvas();
  for (const [, s, suf] of chosen) {
    const c = s === 1 ? flat : resampleCanvas(flat, Math.max(1, Math.round(doc.w * s)), Math.max(1, Math.round(doc.h * s)));
    await writeExport(folder, `${safeName(v.name)}${suf}.${v.fmt}`, await encodeCanvas(c, v.fmt, v.q));
  }
  toast(`已导出 ${chosen.length} 个尺寸`);
  if (native) native.showInFolder(folder);
}
async function exportPsdOnly() {
  if (native) {
    const p = await native.saveDialog({ defaultPath: joinPath(lastDir, safeName(doc.name) + '.psd'), filters: [{ name: 'Photoshop (*.psd)', extensions: ['psd'] }] });
    if (!p) return; await writeTo(p, await buildPsdBuffer());
  } else download(new Blob([await buildPsdBuffer()]), safeName(doc.name) + '.psd');
  toast('已导出 PSD');
}

/* ---------------------------------------------------------------- 启动 */
async function initIO() {
  if (native) {
    try { recentList = await native.recentGet(); } catch { recentList = []; }
    if (native.onOpenFiles) native.onOpenFiles(paths => paths.forEach(p => openPath(p)));
  }
  if (docs[0]) docs[0]._startDoc = true;
  await checkRecovery();
  if (native) { for (const p of await native.launchFiles()) await openPath(p); }
  setInterval(() => autosaveTick(), 20000);
}

/* =====================================================================
 * v1.4：PDF 导出 · ICO 图标导出 · 路径导出为 SVG · 打印
 * ===================================================================== */
async function saveOutput(blob, defName, ext, label) {
  if (native) {
    const p = await native.saveDialog({ defaultPath: joinPath(lastDir, defName), filters: [{ name: tr(label), extensions: [ext] }] });
    if (!p) return null;
    await writeTo(p, blob); return p;
  }
  download(blob, defName); return defName;
}

/* ---------------------------------------------------------------- PDF */
const PAGE_SIZES = { a4: [595.28, 841.89], a3: [841.89, 1190.55], a5: [419.53, 595.28], letter: [612, 792], legal: [612, 1008] };
function pdfText(s) {           // PDF 文本字符串：中文用 UTF-16BE 十六进制
  const hex = ['FEFF']; for (const ch of String(s)) { const c = ch.codePointAt(0); if (c > 0xffff) { const v = c - 0x10000; hex.push(((0xd800 + (v >> 10)).toString(16)).padStart(4, '0'), ((0xdc00 + (v & 0x3ff)).toString(16)).padStart(4, '0')); } else hex.push(c.toString(16).padStart(4, '0')); }
  return '<' + hex.join('').toUpperCase() + '>';
}
async function deflate(bytes) {
  const cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(bytes); w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
/* pages: [{ canvas, wPt, hPt, x, y, dw, dh }]，图像以 JPEG 或无损（Flate）嵌入 */
async function buildPdf(pages, { encoding = 'jpeg', quality = 0.92, title = '' } = {}) {
  const enc = new TextEncoder(), parts = [], offsets = [];
  let pos = 0;
  const push = b => { if (typeof b === 'string') b = enc.encode(b); parts.push(b); pos += b.length; };
  const obj = (n, body) => { offsets[n] = pos; push(`${n} 0 obj\n`); if (Array.isArray(body)) body.forEach(push); else push(body); push('\nendobj\n'); };
  push('%PDF-1.4\n'); push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));   // 二进制标记行
  const nPages = pages.length, pageIds = pages.map((_, i) => 5 + i * 3);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${pageIds.map(i => i + ' 0 R').join(' ')}] /Count ${nPages} >>`);
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  obj(3, `<< /Title ${pdfText(title)} /Producer ${pdfText('PixelWorks')} /CreationDate (D:${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}) >>`);
  offsets[4] = pos; push('4 0 obj\n<< >>\nendobj\n');
  for (let i = 0; i < nPages; i++) {
    const P = pages[i], [pid, iid, cid] = [pageIds[i], pageIds[i] + 1, pageIds[i] + 2];
    const flat = makeCanvas(P.canvas.width, P.canvas.height), fx = flat.getContext('2d');
    fx.fillStyle = '#ffffff'; fx.fillRect(0, 0, flat.width, flat.height); fx.drawImage(P.canvas, 0, 0);
    let data, filter;
    if (encoding === 'jpeg') { data = new Uint8Array(await (await canvasToBlob(flat, 'jpg', quality)).arrayBuffer()); filter = '/DCTDecode'; }
    else {
      const px = fx.getImageData(0, 0, flat.width, flat.height).data, rgb = new Uint8Array(flat.width * flat.height * 3);
      for (let k = 0, j = 0; k < px.length; k += 4) { rgb[j++] = px[k]; rgb[j++] = px[k + 1]; rgb[j++] = px[k + 2]; }
      data = await deflate(rgb); filter = '/FlateDecode';
    }
    const n = v => (Math.round(v * 1000) / 1000).toString();
    obj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(P.wPt)} ${n(P.hPt)}] /Resources << /XObject << /Im0 ${iid} 0 R >> >> /Contents ${cid} 0 R >>`);
    obj(iid, [`<< /Type /XObject /Subtype /Image /Width ${flat.width} /Height ${flat.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter ${filter} /Length ${data.length} >>\nstream\n`, data, '\nendstream']);
    const content = `q\n${n(P.dw)} 0 0 ${n(P.dh)} ${n(P.x)} ${n(P.y)} cm\n/Im0 Do\nQ\n`;
    obj(cid, `<< /Length ${enc.encode(content).length} >>\nstream\n${content}endstream`);
  }
  const total = 5 + nPages * 3, xrefPos = pos;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) xref += `${String(offsets[k] || 0).padStart(10, '0')} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
function layoutPage(canvas, v) {
  const pxW = canvas.width, pxH = canvas.height, natW = pxW * 72 / v.dpi, natH = pxH * 72 / v.dpi;
  if (v.size === 'image') return { canvas, wPt: natW, hPt: natH, x: 0, y: 0, dw: natW, dh: natH };
  let [pw, ph] = PAGE_SIZES[v.size];
  const land = v.orient === 'landscape' || (v.orient === 'auto' && pxW > pxH);
  if (land) [pw, ph] = [ph, pw];
  const m = v.margin * 72 / 25.4, aw = pw - m * 2, ah = ph - m * 2;
  let dw = natW, dh = natH;
  if (v.fit === 'fit' || dw > aw || dh > ah) { const s = Math.min(aw / natW, ah / natH); dw = natW * s; dh = natH * s; }
  return { canvas, wPt: pw, hPt: ph, x: (pw - dw) / 2, y: (ph - dh) / 2, dw, dh };
}
async function exportPdfDialog() {
  if (tf) commitTransform();
  const v = await showDialog({
    title: '导出为 PDF', fields: [
      S('size', '页面大小', 'image', [['image', '与图像相同'], ['a4', 'A4'], ['a3', 'A3'], ['a5', 'A5'], ['letter', 'Letter'], ['legal', 'Legal']]),
      S('orient', '方向', 'auto', [['auto', '自动'], ['portrait', '纵向'], ['landscape', '横向']]),
      S('fit', '图像放置', 'fit', [['fit', '缩放以适合页面'], ['actual', '按分辨率的实际尺寸（过大时缩小）']]),
      R('dpi', '分辨率', 72, 600, 300, 'ppi'), R('margin', '页边距', 0, 50, 10, 'mm'),
      S('enc', '图像压缩', 'jpeg', [['jpeg', 'JPEG（文件小）'], ['lossless', '无损（文件大）']]), R('q', 'JPEG 品质', 10, 100, 92, '%'),
      K('all', `所有打开的文档各占一页（共 ${docs.length} 页）`, false)],
  });
  if (!v) return;
  toast('正在生成 PDF…'); await sleep(30);
  const cur = doc, list = v.all ? docs : [doc], pages = [];
  for (const d of list) { doc = d; pages.push(layoutPage(flattenCanvas(), v)); }
  doc = cur;
  const blob = await buildPdf(pages, { encoding: v.enc, quality: v.q / 100, title: doc.name });
  const p = await saveOutput(blob, safeName(doc.name) + '.pdf', 'pdf', 'PDF');
  if (p) toast(`已导出 PDF（${pages.length} 页，${Math.round(blob.size / 1024)} KB）`);
}

/* ---------------------------------------------------------------- ICO */
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
async function buildIco(src, sizes, { fit = 'contain', smoothSmall = true } = {}) {
  const images = [];
  for (const s of sizes) {
    const c = makeCanvas(s, s), x = c.getContext('2d');
    const k = fit === 'cover' ? Math.max(s / src.width, s / src.height) : Math.min(s / src.width, s / src.height);
    const w = src.width * k, h = src.height * k;
    const step = resampleCanvas(src, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    x.imageSmoothingEnabled = smoothSmall; x.drawImage(step, Math.round((s - step.width) / 2), Math.round((s - step.height) / 2));
    images.push({ s, data: new Uint8Array(await (await canvasToBlob(c, 'png')).arrayBuffer()) });
  }
  const head = new DataView(new ArrayBuffer(6 + 16 * images.length));
  head.setUint16(0, 0, true); head.setUint16(2, 1, true); head.setUint16(4, images.length, true);
  let off = 6 + 16 * images.length;
  images.forEach((im, i) => {
    const b = 6 + i * 16;
    head.setUint8(b, im.s >= 256 ? 0 : im.s); head.setUint8(b + 1, im.s >= 256 ? 0 : im.s); head.setUint8(b + 2, 0); head.setUint8(b + 3, 0);
    head.setUint16(b + 4, 1, true); head.setUint16(b + 6, 32, true); head.setUint32(b + 8, im.data.length, true); head.setUint32(b + 12, off, true);
    off += im.data.length;
  });
  return new Blob([head.buffer, ...images.map(i => i.data)], { type: 'image/x-icon' });
}
async function exportIcoDialog() {
  if (tf) commitTransform();
  const v = await showDialog({
    title: '导出图标 (ICO)', fields: [
      S('src', '内容', doc.sel ? 'sel' : 'all', [['all', '整个图像'], ['sel', '选区'], ['layer', '当前图层（裁掉透明边）']]),
      S('fit', '非正方形时', 'contain', [['contain', '完整放入，留透明边'], ['cover', '填满，裁掉多余部分']]),
      { type: 'header', label: '包含的尺寸（px）' }, ...ICO_SIZES.map(s => K('s' + s, `${s} × ${s}`, [16, 32, 48, 256].includes(s)))],
  });
  if (!v) return;
  const sizes = ICO_SIZES.filter(s => v['s' + s]); if (!sizes.length) { toast('请至少选择一个尺寸'); return; }
  let src = flattenCanvas();
  if (v.src === 'sel' && doc.sel) src = cropCanvas(maskBySel(src), selBounds());
  if (v.src === 'layer') { const L = activeLayer(), b = contentBounds(L.canvas); if (!b) { toast('当前图层为空'); return; } src = cropCanvas(bakedLayerCanvas(L), b); }
  const blob = await buildIco(src, sizes, { fit: v.fit });
  const p = await saveOutput(blob, safeName(doc.name) + '.ico', 'ico', '图标');
  if (p) toast(`已导出图标（${sizes.join('、')} px）`);
}

/* ---------------------------------------------------------------- SVG（路径） */
function pathToSvgD(P) {
  const f = v => (Math.round(v * 100) / 100).toString(), parts = [];
  for (const s of P.subs) {
    if (!s.pts.length) continue;
    parts.push(`M${f(s.pts[0].x)} ${f(s.pts[0].y)}`);
    const seg = (a, b) => (a.o.x === a.x && a.o.y === a.y && b.i.x === b.x && b.i.y === b.y ? `L${f(b.x)} ${f(b.y)}` : `C${f(a.o.x)} ${f(a.o.y)} ${f(b.i.x)} ${f(b.i.y)} ${f(b.x)} ${f(b.y)}`);
    for (let k = 1; k < s.pts.length; k++) parts.push(seg(s.pts[k - 1], s.pts[k]));
    if (s.closed) { parts.push(seg(s.pts[s.pts.length - 1], s.pts[0])); parts.push('Z'); }
  }
  return parts.join(' ');
}
const xmlEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function buildSvg(paths, v) {
  const body = [];
  if (v.bg) body.push(`  <image width="${doc.w}" height="${doc.h}" href="${flattenCanvas().toDataURL('image/png')}"/>`);
  for (const P of paths) {
    const d = pathToSvgD(P); if (!d) continue;
    body.push(`  <path id="${xmlEsc(P.name)}" d="${d}" fill="${v.fill ? v.fillColor : 'none'}" fill-rule="evenodd"${v.stroke ? ` stroke="${v.strokeColor}" stroke-width="${v.sw}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`);
  }
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${doc.w}" height="${doc.h}" viewBox="0 0 ${doc.w} ${doc.h}">\n  <title>${xmlEsc(doc.name)}</title>\n${body.join('\n')}\n</svg>\n`;
  return new Blob([svg], { type: 'image/svg+xml' });
}
async function exportSvgDialog() {
  const usable = doc.paths.filter(P => P.subs.some(s => s.pts.length > 1));
  if (!usable.length) { toast('没有路径可导出，请先用钢笔工具 (P) 绘制，或「选择 > 从选区建立工作路径」'); return; }
  const v = await showDialog({
    title: '路径导出为 SVG', fields: [
      S('which', '路径', doc.activePath >= 0 ? 'active' : 'all', [['all', `全部路径（${usable.length}）`], ['active', '当前选中的路径']]),
      K('fill', '填充', true), C('fillColor', '填充颜色', state.fg), K('stroke', '描边', false), C('strokeColor', '描边颜色', '#000000'), R('sw', '描边宽度', 0.5, 50, 2, 'px', 0.5),
      K('bg', '嵌入当前图像作为底图', false)],
  });
  if (!v) return;
  const list = v.which === 'active' && doc.activePath >= 0 ? [doc.paths[doc.activePath]] : usable;
  const blob = await buildSvg(list, v);
  const p = await saveOutput(blob, safeName(doc.name) + '.svg', 'svg', 'SVG');
  if (p) toast(`已导出 SVG（${list.length} 条路径）`);
}

/* ---------------------------------------------------------------- 打印 */
function preparePrint(v) {
  let area = document.getElementById('printArea'), style = document.getElementById('printStyle');
  if (!area) { area = document.createElement('div'); area.id = 'printArea'; document.body.append(area); }
  if (!style) { style = document.createElement('style'); style.id = 'printStyle'; document.head.append(style); }
  const c = flattenCanvas(v.bg ? '#ffffff' : null), land = v.orient === 'landscape' || (v.orient === 'auto' && c.width > c.height);
  const size = v.size === 'auto' ? (land ? 'landscape' : 'portrait') : `${v.size} ${land ? 'landscape' : 'portrait'}`;
  const actualW = (c.width / v.dpi * 25.4).toFixed(2) + 'mm', actualH = (c.height / v.dpi * 25.4).toFixed(2) + 'mm';
  style.textContent = `
    #printArea { display: none; }
    @media print {
      @page { size: ${size}; margin: ${v.margin}mm; }
      html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
      body > *:not(#printArea) { display: none !important; }
      #printArea { display: flex !important; align-items: center; justify-content: center; width: 100%; height: calc(100vh - 1px); break-inside: avoid; }
      #printArea img { ${v.scale === 'fit' ? 'max-width: 100%; max-height: 100%; object-fit: contain;' : `width: ${actualW}; height: ${actualH}; max-width: 100%; max-height: 100%; object-fit: contain;`} }
    }`;
  return new Promise(res => c.toBlob(b => {
    if (area._url) URL.revokeObjectURL(area._url);
    area._url = URL.createObjectURL(b);
    area.innerHTML = `<img alt="">`;
    const img = area.querySelector('img'); img.onload = () => res(area); img.src = area._url;
  }, 'image/png'));
}
async function printDialog() {
  if (tf) commitTransform();
  const v = await showDialog({
    title: '打印', okText: '打印…', fields: [
      S('size', '纸张', 'A4', [['auto', '打印机默认'], ['A4', 'A4'], ['A3', 'A3'], ['A5', 'A5'], ['letter', 'Letter'], ['legal', 'Legal']]),
      S('orient', '方向', 'auto', [['auto', '自动'], ['portrait', '纵向'], ['landscape', '横向']]),
      S('scale', '缩放', 'fit', [['fit', '缩放以适合纸张'], ['actual', '按分辨率打印实际尺寸']]), R('dpi', '分辨率', 72, 600, 300, 'ppi'),
      R('margin', '页边距', 0, 30, 10, 'mm'), K('bg', '透明区域打印为白色', true)],
    html: '<p class="note">接下来会打开系统打印对话框，可在其中选择打印机或"另存为 PDF"。</p>',
  });
  if (!v) return;
  await preparePrint(v);
  await sleep(50);
  window.print();
}
