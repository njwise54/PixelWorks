'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · panels2.js — v2.6 通道面板、属性面板（在 dock.js 之后、ui.js 之前加载）
 *
 * 通道面板：RGB / 红 / 绿 / 蓝 + Alpha 通道（就是「存储选区」存下的 doc.savedSels）
 *   · 只用于查看：单通道用 SVG 滤镜 #chFilter 把画布显示成灰度，不改像素；绘画仍作用于全部颜色
 *   · Alpha 通道和颜色一起看时显示成红色蒙版，单独看时是黑白图（drawChannelOverlay）
 *   · Ctrl+单击 = 载入为选区（Shift 加、Alt 减、Shift+Alt 交叉）；Ctrl+2~5 切换 RGB/红/绿/蓝，Ctrl+6~9 切换 Alpha
 *   · doc.chView = { r, g, b, alpha: [索引], sel }，不进历史记录
 * 属性面板：按当前图层显示变换（X/Y 可改）、文字/形状的常用参数、蒙版操作，以及画布信息
 * ===================================================================== */

/* ---------------------------------------------------------------- 通道 */
const CH_KEYS = ['r', 'g', 'b'];
function chView() { return doc.chView || (doc.chView = { r: true, g: true, b: true, alpha: [], sel: 'rgb' }); }
function applyChannelFilter() {
  if (!doc) return;
  const v = chView(), vis = CH_KEYS.filter(k => v[k]);
  v.alpha = v.alpha.filter(i => doc.savedSels[i]);
  if (vis.length === 3) { comp.style.filter = ''; return; }
  const row = k => vis.length === 1 ? CH_KEYS.map(c => (c === vis[0] ? 1 : 0)) : CH_KEYS.map(c => (c === k && v[k] ? 1 : 0));
  const vals = [...row('r'), 0, 0, ...row('g'), 0, 0, ...row('b'), 0, 0, 0, 0, 0, 1, 0];
  $('#chMatrix').setAttribute('values', vals.join(' '));
  comp.style.filter = 'none'; void comp.offsetWidth; comp.style.filter = 'url(#chFilter)';
}
const alphaViewCache = new WeakMap();
function alphaViewCanvas(mask, colors) {
  const hit = alphaViewCache.get(mask);
  if (hit && hit.colors === colors) return hit.canvas;
  const c = makeCanvas(mask.width, mask.height), x = c.getContext('2d');
  if (colors) {   // 和颜色一起看：没选中的地方盖 50% 红色
    x.fillStyle = 'rgba(255,0,0,0.5)'; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-out'; x.drawImage(mask, 0, 0);
  } else {        // 单独看：黑底白图
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0);
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  }
  alphaViewCache.set(mask, { colors, canvas: c });
  return c;
}
function drawChannelOverlay(c, z) {
  const v = doc.chView; if (!v || !v.alpha.length) return;
  const colors = v.r || v.g || v.b;
  c.imageSmoothingEnabled = z < 2;
  for (const i of v.alpha) { const s = doc.savedSels[i]; if (s) c.drawImage(alphaViewCanvas(s.mask, colors), 0, 0); }
  c.imageSmoothingEnabled = true;
}
function selectChannel(key) {
  if (!doc) return;
  const v = chView();
  if (key.startsWith('a') && !doc.savedSels[+key.slice(1)]) return;
  v.sel = key;
  if (key === 'rgb') { v.r = v.g = v.b = true; v.alpha = []; }
  else if (CH_KEYS.includes(key)) { CH_KEYS.forEach(k => { v[k] = k === key; }); v.alpha = []; }
  else { v.r = v.g = v.b = false; v.alpha = [+key.slice(1)]; }
  applyChannelFilter(); refreshChannels(); drawOverlay();
}
function toggleChannelEye(key) {
  const v = chView(), before = JSON.stringify(v);
  if (key === 'rgb') { const on = !(v.r && v.g && v.b); v.r = v.g = v.b = on; }
  else if (CH_KEYS.includes(key)) v[key] = !v[key];
  else { const i = +key.slice(1); v.alpha = v.alpha.includes(i) ? v.alpha.filter(x => x !== i) : [...v.alpha, i]; }
  if (!v.r && !v.g && !v.b && !v.alpha.length) Object.assign(v, JSON.parse(before));   // 至少留一个可见
  applyChannelFilter(); refreshChannels(); drawOverlay();
}
function loadChannelSel(key, mode = 'new') {
  if (!doc) return;
  let m;
  if (key.startsWith('a')) { const s = doc.savedSels[+key.slice(1)]; if (!s) return; m = makeCanvas(doc.w, doc.h); m.getContext('2d').drawImage(s.mask, 0, 0); }
  else {
    const src = compCtx.getImageData(0, 0, doc.w, doc.h).data; m = makeCanvas(doc.w, doc.h);
    const mx = m.getContext('2d'), img = mx.createImageData(doc.w, doc.h), d = img.data, ci = { r: 0, g: 1, b: 2 }[key];
    for (let i = 0; i < src.length; i += 4) {
      const val = ci === undefined ? 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2] : src[i + ci];
      d[i + 3] = val * src[i + 3] / 255;
    }
    mx.putImageData(img, 0, 0);
  }
  applySelMask(m, mode);
}
const chThumbSrc = { rev: -1, canvas: null };
function refreshChannels() {
  if (!doc || !Dock.pageVisible('channels')) return;
  const v = chView(), ul = $('#channelList'); ul.innerHTML = '';
  const TW = 40, TH = 30, s = Math.min(TW / doc.w, TH / doc.h), w = Math.max(1, Math.round(doc.w * s)), h = Math.max(1, Math.round(doc.h * s));
  const small = makeCanvas(w, h), sx = small.getContext('2d'); sx.drawImage(comp, 0, 0, w, h);
  const sd = sx.getImageData(0, 0, w, h);
  const rows = [['rgb', 'RGB', 'Ctrl+2'], ['r', '红', 'Ctrl+3'], ['g', '绿', 'Ctrl+4'], ['b', '蓝', 'Ctrl+5'],
    ...doc.savedSels.map((a, i) => ['a' + i, a.name, i < 4 ? `Ctrl+${6 + i}` : ''])];
  for (const [key, name, sc] of rows) {
    const visible = key === 'rgb' ? v.r && v.g && v.b : CH_KEYS.includes(key) ? v[key] : v.alpha.includes(+key.slice(1));
    const li = document.createElement('li'); li.className = 'pathrow chrow' + (v.sel === key ? ' active' : ''); li.dataset.ch = key;
    li.title = 'Ctrl+单击：载入为选区' + (key.startsWith('a') ? '　双击名称：重命名' : '');
    li.innerHTML = `<button class="eye ${visible ? '' : 'off'}" title="显示/隐藏"><svg viewBox="0 0 24 24">${ICONS.eye}</svg></button><canvas width="${w}" height="${h}"></canvas><span class="chname"></span><kbd class="chkey">${sc}</kbd>`;
    $('.chname', li).textContent = name;
    const tc = $('canvas', li).getContext('2d');
    if (key === 'rgb') tc.drawImage(small, 0, 0);
    else if (key.startsWith('a')) tc.drawImage(alphaViewCanvas(doc.savedSels[+key.slice(1)].mask, false), 0, 0, w, h);
    else {
      const o = tc.createImageData(w, h), ci = { r: 0, g: 1, b: 2 }[key];
      for (let i = 0; i < sd.data.length; i += 4) { const val = sd.data[i + ci] * sd.data[i + 3] / 255; o.data[i] = o.data[i + 1] = o.data[i + 2] = val; o.data[i + 3] = 255; }
      tc.putImageData(o, 0, 0);
    }
    ul.append(li);
  }
  const note = document.createElement('li'); note.className = 'empty chnote';
  note.textContent = v.sel === 'rgb' ? '' : '通道视图只用于查看，绘画和调整仍作用于全部颜色';
  if (note.textContent) ul.append(note);
}
function initChannelsPanel() {
  const ul = $('#channelList');
  ul.addEventListener('click', e => {
    const li = e.target.closest('.chrow'); if (!li || !doc) return;
    const key = li.dataset.ch;
    if (e.target.closest('.eye')) { toggleChannelEye(key); return; }
    if (e.ctrlKey || e.metaKey) { loadChannelSel(key, e.shiftKey && e.altKey ? 'int' : e.shiftKey ? 'add' : e.altKey ? 'sub' : 'new'); return; }
    selectChannel(key);
  });
  ul.addEventListener('dblclick', async e => {
    const li = e.target.closest('.chrow'); if (!li || !li.dataset.ch.startsWith('a') || !e.target.closest('.chname')) return;
    const a = doc.savedSels[+li.dataset.ch.slice(1)];
    const r = await showDialog({ title: '重命名通道', fields: [{ key: 'name', label: '名称', type: 'text', value: a.name }] });
    if (r && r.name) { doc.savedSels[+li.dataset.ch.slice(1)] = { name: r.name, mask: a.mask }; pushHistory('重命名通道'); refreshChannels(); }   // 换新对象，历史里的旧名字不受影响
  });
  $$('[data-cact]').forEach(b => b.addEventListener('click', () => {
    if (!doc) return;
    const v = chView(), act = b.dataset.cact;
    if (act === 'load') loadChannelSel(v.sel);
    else if (act === 'save') {
      if (!doc.sel) { toast('没有选区'); return; }
      doc.savedSels.push({ name: `Alpha ${doc.savedSels.length + 1}`, mask: cloneCanvas(doc.sel.mask) }); pushHistory('存储选区'); refreshChannels(); toast('选区已存储为通道');
    } else if (act === 'new') { doc.savedSels.push({ name: `Alpha ${doc.savedSels.length + 1}`, mask: makeCanvas(doc.w, doc.h) }); pushHistory('新建通道'); refreshChannels(); }
    else if (act === 'del') {
      if (!v.sel.startsWith('a')) { toast('只能删除 Alpha 通道'); return; }
      const i = +v.sel.slice(1); doc.savedSels.splice(i, 1);
      v.alpha = v.alpha.filter(x => x !== i).map(x => (x > i ? x - 1 : x));
      pushHistory('删除通道'); selectChannel('rgb');
    }
  }));
}

/* ---------------------------------------------------------------- 属性 */
const propBoundsCache = { key: '', b: null };
function layerBounds(L) {
  if (L.text && L.text.bbox) return L.text.bbox;
  const key = `${L.id}|${L.rev}`;
  if (propBoundsCache.key !== key) { propBoundsCache.key = key; propBoundsCache.b = contentBounds(L.canvas); }
  return propBoundsCache.b;
}
const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function refreshProps(force) {
  if (!doc || !Dock.pageVisible('props')) return;
  const box = $('#propsBody'); if (!force && box.contains(document.activeElement) && document.activeElement.tagName !== 'BUTTON') return;
  const L = activeLayer(), out = [];
  const num = (k, label, val) => `<label><span>${label}</span><input type="number" data-k="${k}" value="${Math.round(val)}"></label>`;
  const ro = (label, val) => `<label><span>${label}</span><output>${val}</output></label>`;
  const col = (k, label, val) => `<label><span>${label}</span><input type="color" data-k="${k}" value="${val}"></label>`;
  const chk = (k, label, val) => `<label class="pchk"><input type="checkbox" data-k="${k}" ${val ? 'checked' : ''}><span>${label}</span></label>`;
  const btn = (act, label) => `<button data-pa="${act}">${label}</button>`;
  const kind = L.type === 'group' ? '图层组' : L.type === 'adjust' ? '调整图层' : L.text ? '文字图层' : L.shape ? '形状图层' : '像素图层';
  out.push(`<div class="props-head"><b>${kind}</b><span class="pname"></span></div>`);
  if (L.type === 'layer') {
    const b = layerBounds(L);
    out.push('<h4>变换</h4>');
    if (b) out.push(`<div class="pgrid">${num('x', 'X', b.x)}${num('y', 'Y', b.y)}${ro('宽', Math.round(b.w) + ' px')}${ro('高', Math.round(b.h) + ' px')}</div>`);
    else out.push('<p class="pnote">图层是空的</p>');
  }
  if (L.text) {
    const t = L.text;
    out.push('<h4>字符</h4>', `<div class="pgrid">${num('tSize', '字号', t.size)}${col('tColor', '颜色', t.color)}</div>`,
      `<div class="prow">${chk('tUnderline', '下划线', t.underline)}${chk('tStrike', '删除线', t.strike)}${chk('tVertical', '竖排', t.vertical)}</div>`,
      `<div class="prow">${btn('editText', '编辑文字…')}</div>`);
  } else if (L.shape) {
    const s = L.shape;
    out.push('<h4>外观</h4>');
    if (s.type === 'line') out.push(`<div class="pgrid">${col('sStrokeColor', '颜色', s.strokeColor)}${num('sStrokeWidth', '线宽', s.strokeWidth)}</div>`);
    else out.push(`<div class="pgrid">${chk('sFill', '填充', s.fill)}${col('sFillColor', '', s.fillColor)}${chk('sStroke', '描边', s.stroke)}${col('sStrokeColor', '', s.strokeColor)}${num('sStrokeWidth', '线宽', s.strokeWidth)}</div>`);
    out.push(`<div class="prow">${btn('editShape', '编辑形状…')}</div>`);
  } else if (L.type === 'adjust') out.push(`<div class="prow">${btn('editAdjust', '编辑调整…')}</div>`);
  if (L.type !== 'group') {
    out.push('<h4>蒙版</h4>');
    if (L.mask) out.push(`<div class="prow">${btn('toggleMask', L.mask.enabled ? '停用' : '启用')}${btn('maskSel', '载入选区')}${btn('applyMask', '应用')}${btn('deleteMask', '删除')}</div>`);
    else out.push(`<div class="prow">${btn('addMask', doc.sel ? '按选区添加蒙版' : '添加蒙版')}</div>`);
  }
  out.push('<h4>画布</h4>', `<div class="pgrid">${ro('尺寸', `${doc.w} × ${doc.h} px`)}${ro('分辨率', `${doc.dpi || 72} ppi`)}</div>`,
    `<div class="prow">${btn('imageSize', '图像大小…')}${btn('canvasSize', '画布大小…')}</div>`);
  box.innerHTML = out.join('');
  $('.pname', box).textContent = L.name;
}
function initPropsPanel() {
  const box = $('#propsBody');
  box.addEventListener('change', e => {
    const k = e.target.dataset.k; if (!k || !doc) return;
    const L = activeLayer(), val = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? +e.target.value : e.target.value;
    if (k === 'x' || k === 'y') {
      if (L.lockPos || L.lockAll) { toast('图层位置已锁定'); refreshProps(true); return; }
      const b = layerBounds(L); if (!b || !isFinite(val)) return;
      const d = Math.round(val - (k === 'x' ? b.x : b.y)); if (!d) return;
      shiftLayerPixels(L, k === 'x' ? d : 0, k === 'y' ? d : 0); render(); pushHistory('移动'); refreshProps(true); return;
    }
    if (k[0] === 't' && L.text) {
      const map = { tSize: 'size', tColor: 'color', tUnderline: 'underline', tStrike: 'strike', tVertical: 'vertical' }[k];
      L.text[map] = map === 'size' ? clamp(val || 1, 1, 2000) : val; renderTextLayer(L); render(); pushHistory('编辑文字'); return;
    }
    if (k[0] === 's' && L.shape) {
      const map = { sFill: 'fill', sFillColor: 'fillColor', sStroke: 'stroke', sStrokeColor: 'strokeColor', sStrokeWidth: 'strokeWidth' }[k];
      L.shape[map] = map === 'strokeWidth' ? clamp(val || 1, 1, 500) : val; renderShapeLayer(L); render(); pushHistory('编辑形状');
    }
  });
  box.addEventListener('click', e => {
    const a = e.target.closest('[data-pa]'); if (!a || !doc) return;
    const L = activeLayer();
    ({
      editText: () => editTextLayer(L, false), editShape: () => editShapeLayer(L), editAdjust: () => editAdjustLayer(L, false),
      toggleMask: () => LayerOps.toggleMask(), maskSel: () => LayerOps.maskToSelection(), applyMask: () => LayerOps.applyMask(), deleteMask: () => LayerOps.deleteMask(),
      addMask: () => LayerOps.addMask(), imageSize: () => imageSizeDialog(), canvasSize: () => canvasSizeDialog(),
    })[a.dataset.pa]();
    setTimeout(() => refreshProps(true), 0);
  });
}
