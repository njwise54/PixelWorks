'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · arrange.js — 图层多选 · 对齐 · 分布 · 多图层操作
 * doc.selIds：多选的图层 id 集合；只有包含当前图层时才有效，否则视为只选中当前图层
 * ===================================================================== */

/* ---------------------------------------------------------------- 多选 */
function selectedLayers() {
  const A = activeLayer();
  if (!A) return [];
  if (!doc.selIds || !doc.selIds.has(A.id)) return [A];
  const list = doc.layers.filter(l => doc.selIds.has(l.id));
  return list.length ? list : [A];
}
const multiSelected = () => selectedLayers().length > 1;
function isLayerSelected(L) { return selectedLayers().includes(L); }
/* 去掉祖先也被选中的项，避免组和组内图层被处理两次 */
function selectedRoots() {
  const sel = selectedLayers(), ids = new Set(sel.map(l => l.id));
  return sel.filter(L => {
    let p = L.parent;
    while (p != null) { if (ids.has(p)) return false; const G = doc.layers.find(l => l.id === p); p = G ? G.parent : null; }
    return true;
  });
}
function setSingleSelection(L) { doc.selIds = new Set([L.id]); doc.selAnchor = L.id; }
function clickSelect(L, e) {
  const A = activeLayer();
  if (!doc.selIds || !doc.selIds.has(A.id)) doc.selIds = new Set([A.id]);
  const s = doc.selIds;
  if (e.ctrlKey || e.metaKey) {
    if (s.has(L.id) && s.size > 1) {
      s.delete(L.id);
      if (L === A) doc.active = doc.layers.findIndex(l => s.has(l.id));
    } else { s.add(L.id); doc.active = doc.layers.indexOf(L); }
    doc.selAnchor = L.id;
  } else if (e.shiftKey) {
    const order = [...document.querySelectorAll('#layerList .layer')].map(li => doc.layers[+li.dataset.i]).filter(Boolean).map(l => l.id);
    const a = order.indexOf(doc.selAnchor ?? A.id), b = order.indexOf(L.id);
    if (a < 0 || b < 0) setSingleSelection(L);
    else { s.clear(); const [lo, hi] = a < b ? [a, b] : [b, a]; order.slice(lo, hi + 1).forEach(id => s.add(id)); }
    doc.active = doc.layers.indexOf(L);
  } else { setSingleSelection(L); doc.active = doc.layers.indexOf(L); }
  doc.editMask = L.type === 'adjust' && !!L.mask && !multiSelected();
}
function selectAllLayers() {
  if (tf) commitTransform();
  doc.selIds = new Set(doc.layers.map(l => l.id)); doc.selAnchor = activeLayer().id;
  refreshLayers(); updateStatus();
}
function deselectLayers() { setSingleSelection(activeLayer()); refreshLayers(); updateStatus(); }

/* ---------------------------------------------------------------- 边界与位移 */
function unionRect(a, b) {
  if (!a) return b ? { ...b } : null; if (!b) return a;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}
function itemBounds(L) {
  if (L.type === 'adjust') return null;
  if (L.type === 'group') {
    let u = null;
    for (const c of descendantsOf(L)) if (c.type === 'layer' && c.visible) u = unionRect(u, contentBounds(c.canvas));
    return u;
  }
  return contentBounds(L.canvas);
}
/* 平移图层内容：文字图层只改坐标（保持可编辑），图层组平移其全部内容，蒙版跟着走 */
function shiftLayerPixels(L, dx, dy) {
  if (!dx && !dy) return;
  if (L.type === 'group') { for (const c of descendantsOf(L)) if (c.type !== 'group') shiftLayerPixels(c, dx, dy); }
  else if (L.text) { L.text.x += dx; L.text.y += dy; renderTextLayer(L); }
  else if (L.shape) shiftShapeLayer(L, dx, dy);
  else if (L.type === 'layer') { const s = cloneCanvas(L.canvas); L.ctx.clearRect(0, 0, doc.w, doc.h); L.ctx.drawImage(s, dx, dy); }
  if (L.mask) { const m = cloneCanvas(L.mask.canvas); L.mask.ctx.clearRect(0, 0, doc.w, doc.h); L.mask.ctx.drawImage(m, dx, dy); }
  touch(L);
}

/* ---------------------------------------------------------------- 对齐与分布 */
const ALIGN_NAMES = { left: '左对齐', hcenter: '水平居中', right: '右对齐', top: '顶对齐', vcenter: '垂直居中', bottom: '底对齐' };
const DIST_NAMES = { left: '按左边分布', hcenter: '水平居中分布', right: '按右边分布', top: '按顶边分布', vcenter: '垂直居中分布', bottom: '按底边分布', hspace: '水平间距相等', vspace: '垂直间距相等' };
function alignTargets() {
  const roots = selectedRoots().filter(l => l.type !== 'adjust');
  const locked = roots.filter(l => l.lockAll || l.lockPos).length;
  return { items: roots.filter(l => !l.lockAll && !l.lockPos).map(L => ({ L, b: itemBounds(L) })).filter(o => o.b), locked };
}
function alignRef(items) {
  if (doc.sel) return { r: selBounds(), label: '选区' };
  if (items.length > 1 && state.alignTo !== 'canvas') return { r: items.reduce((u, o) => unionRect(u, o.b), null), label: '所选图层' };
  return { r: { x: 0, y: 0, w: doc.w, h: doc.h }, label: '画布' };
}
function alignLayers(kind) {
  if (tf) commitTransform();
  const { items, locked } = alignTargets();
  if (!items.length) { toast(locked ? '所选图层已锁定，无法对齐' : '所选图层没有内容，无法对齐'); return; }
  const { r, label } = alignRef(items);
  let moved = 0;
  for (const { L, b } of items) {
    let dx = 0, dy = 0;
    if (kind === 'left') dx = r.x - b.x;
    else if (kind === 'hcenter') dx = Math.round(r.x + r.w / 2 - (b.x + b.w / 2));
    else if (kind === 'right') dx = r.x + r.w - (b.x + b.w);
    else if (kind === 'top') dy = r.y - b.y;
    else if (kind === 'vcenter') dy = Math.round(r.y + r.h / 2 - (b.y + b.h / 2));
    else if (kind === 'bottom') dy = r.y + r.h - (b.y + b.h);
    if (dx || dy) { shiftLayerPixels(L, dx, dy); moved++; }
  }
  render();
  if (moved) pushHistory(ALIGN_NAMES[kind]);
  toast(`${ALIGN_NAMES[kind]}（相对${label}）${moved ? '' : '：位置已经对齐'}${locked ? `；${locked} 个锁定的图层未移动` : ''}`);
}
function distributeLayers(kind) {
  if (tf) commitTransform();
  const { items } = alignTargets();
  if (items.length < 3) { toast('分布至少需要 3 个图层：在图层面板中按住 Ctrl 或 Shift 单击来多选'); return; }
  const horiz = ['left', 'hcenter', 'right', 'hspace'].includes(kind);
  const key = o => {
    const b = o.b;
    switch (kind) {
      case 'left': return b.x; case 'right': return b.x + b.w; case 'top': return b.y; case 'bottom': return b.y + b.h;
      case 'vcenter': case 'vspace': return b.y + b.h / 2;
      default: return b.x + b.w / 2;
    }
  };
  const sorted = items.slice().sort((a, b) => key(a) - key(b)), n = sorted.length;
  const shift = (o, d) => { d = Math.round(d); if (d) shiftLayerPixels(o.L, horiz ? d : 0, horiz ? 0 : d); };
  if (kind === 'hspace' || kind === 'vspace') {
    const pos = o => (horiz ? o.b.x : o.b.y), size = o => (horiz ? o.b.w : o.b.h);
    const span = pos(sorted[n - 1]) + size(sorted[n - 1]) - pos(sorted[0]), total = sorted.reduce((s, o) => s + size(o), 0), gap = (span - total) / (n - 1);
    let cur = pos(sorted[0]) + size(sorted[0]) + gap;
    for (let i = 1; i < n - 1; i++) { shift(sorted[i], cur - pos(sorted[i])); cur += size(sorted[i]) + gap; }
  } else {
    const k0 = key(sorted[0]), step = (key(sorted[n - 1]) - k0) / (n - 1);
    for (let i = 1; i < n - 1; i++) shift(sorted[i], k0 + step * i - key(sorted[i]));
  }
  render(); pushHistory(DIST_NAMES[kind]);
  toast(`${DIST_NAMES[kind]}（${n} 个图层，首尾两个保持不动）`);
}

/* ---------------------------------------------------------------- 多图层操作 */
const byIndex = (a, b) => doc.layers.indexOf(a) - doc.layers.indexOf(b);
function deleteSelectedLayers() {
  if (tf) cancelTransform();
  const roots = selectedRoots(), gone = new Set();
  for (const r of roots) { gone.add(r); if (r.type === 'group') descendantsOf(r).forEach(d => gone.add(d)); }
  if (!doc.layers.some(l => !gone.has(l))) { toast('至少需要保留一个图层'); return; }
  const lowest = Math.min(...roots.map(r => doc.layers.indexOf(r)));
  const keep = doc.layers.slice(0, lowest).filter(l => !gone.has(l)).pop();
  doc.layers = doc.layers.filter(l => !gone.has(l));
  doc.active = keep ? doc.layers.indexOf(keep) : 0; doc.editMask = false; setSingleSelection(activeLayer());
  render(); pushHistory(`删除 ${roots.length} 个图层`);
}
function duplicateSelectedLayers() {
  if (tf) commitTransform();
  const roots = selectedRoots().sort(byIndex), newIds = [];
  for (const s of roots) {
    const items = [s, ...(s.type === 'group' ? descendantsOf(s) : [])].sort(byIndex);
    const map = {}, clones = items.map(o => { const c = cloneLayer(o, o === s ? o.name + ' 拷贝' : o.name); map[o.id] = c.id; return c; });
    clones.forEach((c, k) => { if (items[k] !== s && c.parent != null && map[c.parent] != null) c.parent = map[c.parent]; });
    const at = Math.max(...items.map(o => doc.layers.indexOf(o))) + 1;
    doc.layers.splice(at, 0, ...clones); newIds.push(clones[items.indexOf(s)].id);
  }
  doc.selIds = new Set(newIds); doc.active = doc.layers.findIndex(l => l.id === newIds[newIds.length - 1]); doc.editMask = false;
  render(); pushHistory(`复制 ${roots.length} 个图层`);
}
function groupSelectedLayers() {
  if (tf) commitTransform();
  const roots = selectedRoots().sort(byIndex), top = roots[roots.length - 1];
  const G = createLayer(nextLayerName('组')); G.type = 'group'; G.parent = top.parent ?? null;
  doc.layers.splice(doc.layers.indexOf(top) + 1, 0, G);
  for (const r of roots) r.parent = G.id;
  doc.active = doc.layers.indexOf(G); setSingleSelection(G); doc.editMask = false;
  render(); pushHistory(`将 ${roots.length} 个图层编组`);
}
function mergeSelectedLayers() {
  if (tf) commitTransform();
  const roots = selectedRoots().sort(byIndex), rootIds = new Set(roots.map(r => r.id));
  const subset = [];
  for (const r of roots) { subset.push(r); if (r.type === 'group') subset.push(...descendantsOf(r)); }
  subset.sort(byIndex);
  if (!subset.some(l => l.type === 'layer')) { toast('所选图层中没有可合并的像素'); return; }
  const copies = subset.map(L => Object.assign(Object.create(Object.getPrototypeOf(L)), L, { parent: rootIds.has(L.id) ? null : L.parent }));
  const merged = flattenCanvas(null, copies), top = roots[roots.length - 1];
  const L = createLayer(top.name); L.ctx.drawImage(merged, 0, 0); L.parent = top.parent ?? null;
  const gone = new Set(subset);
  doc.layers.splice(doc.layers.indexOf(top) + 1, 0, L);
  doc.layers = doc.layers.filter(l => !gone.has(l));
  doc.active = doc.layers.indexOf(L); setSingleSelection(L); doc.editMask = false;
  render(); pushHistory(`合并 ${roots.length} 个图层`);
}

/* ---------------------------------------------------------------- 对齐按钮图标 */
const ALIGN_ICONS = {
  left: '<path d="M4 3v18"/><rect x="7" y="6" width="12" height="4"/><rect x="7" y="14" width="7" height="4"/>',
  hcenter: '<path d="M12 3v18"/><rect x="5" y="6" width="14" height="4"/><rect x="8" y="14" width="8" height="4"/>',
  right: '<path d="M20 3v18"/><rect x="5" y="6" width="12" height="4"/><rect x="10" y="14" width="7" height="4"/>',
  top: '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="12"/><rect x="14" y="7" width="4" height="7"/>',
  vcenter: '<path d="M3 12h18"/><rect x="6" y="5" width="4" height="14"/><rect x="14" y="8" width="4" height="8"/>',
  bottom: '<path d="M3 20h18"/><rect x="6" y="5" width="4" height="12"/><rect x="14" y="10" width="4" height="7"/>',
  'd-hcenter': '<path d="M5 3v18M12 3v18M19 3v18" stroke-dasharray="2 2"/><rect x="3" y="8" width="4" height="8"/><rect x="10" y="6" width="4" height="12"/><rect x="17" y="9" width="4" height="6"/>',
  'd-vcenter': '<path d="M3 5h18M3 12h18M3 19h18" stroke-dasharray="2 2"/><rect x="8" y="3" width="8" height="4"/><rect x="6" y="10" width="12" height="4"/><rect x="9" y="17" width="6" height="4"/>',
  'd-hspace': '<rect x="2" y="7" width="5" height="10"/><rect x="10" y="7" width="4" height="10"/><rect x="17" y="7" width="5" height="10"/><path d="M7.5 12h2M14.5 12h2"/>',
  'd-vspace': '<rect x="7" y="2" width="10" height="5"/><rect x="7" y="10" width="10" height="4"/><rect x="7" y="17" width="10" height="5"/><path d="M12 7.5v2M12 14.5v2"/>',
};
function alignButtonsHTML(extraClass = '') {
  const a = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'].map(k => `<button class="ibtn" data-align="${k}" title="${ALIGN_NAMES[k]}"><svg viewBox="0 0 24 24">${ALIGN_ICONS[k]}</svg></button>`).join('');
  const d = ['hcenter', 'vcenter', 'hspace', 'vspace'].map(k => `<button class="ibtn" data-dist="${k}" title="${DIST_NAMES[k]}（至少 3 个图层）"><svg viewBox="0 0 24 24">${ALIGN_ICONS['d-' + k]}</svg></button>`).join('');
  return `<span class="aligns ${extraClass}">${a}<i class="sep"></i>${d}</span>`;
}
function bindAlignButtons(root) {
  root.querySelectorAll('[data-align]').forEach(b => b.onclick = () => runCmd(() => alignLayers(b.dataset.align)));
  root.querySelectorAll('[data-dist]').forEach(b => b.onclick = () => runCmd(() => distributeLayers(b.dataset.dist)));
}
/* 图层面板中多选时出现的对齐条 */
function refreshAlignStrip() {
  const strip = $('#alignStrip'); if (!strip || !doc) return;
  const n = selectedRoots().length;
  strip.hidden = n < 2;
  if (n < 2) return;
  strip.innerHTML = `<span class="astrip-label">已选 ${n} 个</span>${alignButtonsHTML()}`;
  bindAlignButtons(strip);
}
