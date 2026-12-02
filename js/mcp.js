'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · mcp.js — 执行来自 AI（MCP）的工具调用；「连接 AI」设置页
 * 每个调用都通过编辑器已有的功能完成，因此都会进入历史记录、可撤销。
 * ===================================================================== */

let mcpBusy = 0, mcpLastActivity = 0, mcpEnabledState = false;
const mcpLog = [];

/* ---------------------------------------------------------------- 参数工具 */
const _colorCtx = document.createElement('canvas').getContext('2d');
function mcpColor(c, dflt) {
  if (c === undefined || c === null || c === '') { if (dflt !== undefined) return dflt; throw new Error('缺少颜色'); }
  const s = String(c).trim();
  if (s.toLowerCase() === 'none' || s.toLowerCase() === 'transparent') return null;
  const hex = s.replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(hex)) return '#' + hex.toLowerCase();
  if (/^[0-9a-f]{3}$/i.test(hex)) return '#' + hex.split('').map(x => x + x).join('').toLowerCase();
  _colorCtx.fillStyle = '#010203'; _colorCtx.fillStyle = s;
  if (_colorCtx.fillStyle === '#010203') throw new Error(`无法识别的颜色：${c}（请用 #rrggbb）`);
  return _colorCtx.fillStyle;
}
const BLEND_ALIASES = { normal: 'source-over', 'linear-dodge': 'lighter' };
function mcpBlend(b) {
  if (!b) return 'source-over';
  const n = String(b).toLowerCase().replace(/[_ ]/g, '-');
  const v = BLEND_ALIASES[n] || n;
  if (v === 'lighter' || BLENDS.some(x => x[0] === v)) return v;
  throw new Error(`未知的混合模式：${b}`);
}
const blendOut = b => (b === 'source-over' ? 'normal' : b);
const pct = (v, d = 100) => clamp(v === undefined ? d : +v, 0, 100) / 100;
function findLayer(ref, required = true) {
  if (ref === undefined || ref === null || ref === '') { if (required) return activeLayer(); return null; }
  const s = String(ref).trim();
  let L = /^\d+$/.test(s) ? doc.layers.find(l => l.id === +s) : null;
  if (!L) L = doc.layers.find(l => l.name === s) || doc.layers.find(l => l.name.toLowerCase() === s.toLowerCase()) || doc.layers.find(l => l.name.toLowerCase().includes(s.toLowerCase()));
  if (!L) throw new Error(`找不到图层「${ref}」。现有图层：${doc.layers.map(l => `${l.id}=${l.name}`).join('，')}`);
  return L;
}
function findLayers(list) {
  if (!Array.isArray(list) || !list.length) return [activeLayer()];
  const out = []; for (const r of list) { const L = findLayer(r); if (!out.includes(L)) out.push(L); }
  return out;
}
function activate(L) { doc.active = doc.layers.indexOf(L); setSingleSelection(L); doc.editMask = false; }
function selectMany(list) { doc.selIds = new Set(list.map(l => l.id)); doc.active = doc.layers.indexOf(list[list.length - 1]); doc.editMask = false; refreshLayers(); }
function editLayer(L) {
  if (L.type === 'group') {
    const px = descendantsOf(L).filter(l => l.type === 'layer').map(l => `${l.id}=${l.name}`);
    throw new Error(`「${L.name}」是图层组，不能直接在上面绘制或修改像素。请用 layer 参数指定一个像素图层${px.length ? `（组内的图层：${px.join('，')}）` : ''}，或先用 add_layer 新建一个。`);
  }
  activate(L);
  const t = prepareEdit();
  if (!t) throw new Error(`无法编辑图层「${L.name}」：它可能是图层组、被隐藏或被锁定。`);
  return t;
}
function histLen() { return doc.hist.index + ':' + doc.hist.list.length + ':' + (doc.hist.list[doc.hist.index] || {}).label; }
function layerInfo(L) {
  const b = itemBounds(L);
  const o = { id: L.id, name: L.name, type: L.type === 'group' ? 'group' : L.type === 'adjust' ? 'adjustment' : L.text ? 'text' : L.shape ? 'shape' : 'pixel', visible: L.visible,
    opacity: Math.round(L.opacity * 100), blend_mode: blendOut(L.blend), bounds: b ? { x: b.x, y: b.y, width: b.w, height: b.h } : null };
  if (L.lockAll) o.locked = true; if (L.clip) o.clipping_mask = true; if (L.mask) o.has_mask = true;
  if (fxActive(L.fx)) o.styles = Object.keys(L.fx).filter(k => L.fx[k] && L.fx[k].on);
  if (L.text) o.text = { text: L.text.text, x: L.text.x, y: L.text.y, size: L.text.size, color: L.text.color, font: L.text.font, align: L.text.align, bold: L.text.bold,
    underline: !!L.text.underline, strikethrough: !!L.text.strike, vertical: !!L.text.vertical, box_width: L.text.boxW || 0, box_height: L.text.boxH || 0, warp: L.text.warp || 'none', warp_bend: L.text.warpBend || 0 };
  if (L.adj) o.adjustment = L.adj.type;
  if (L.type === 'group') o.children = childrenOf(doc.layers, L.id).slice().reverse().map(layerInfo);
  return o;
}
function selInfo() { return doc.sel ? { x: doc.sel.bounds.x, y: doc.sel.bounds.y, width: doc.sel.bounds.w, height: doc.sel.bounds.h } : null; }
function docSummary() {
  return { name: doc.name, width: doc.w, height: doc.h, file: doc.filePath || null, unsaved: isDirty(doc), index: docs.indexOf(doc) };
}

/* ---------------------------------------------------------------- 效果目录 */
const adjLayerKeys = () => ADJ_LAYER_TYPES.map(([k]) => k);   // ADJ_LAYER_TYPES 在 ui.js 中定义，运行时再取
function effectFields(d) { return (typeof d.fields === 'function' ? d.fields(comp) : d.fields) || []; }
function effectDefaults(d) { const v = {}; for (const f of effectFields(d)) if (f.key) v[f.key] = structuredClone(f.value); return v; }
function effectCatalog() {
  const out = [];
  const add = (obj, kind) => {
    for (const [key, fn] of Object.entries(obj)) {
      const d = captureEffect(fn); if (!d) continue;
      out.push({
        name: d.label.replace('…', ''), key, kind, adjustment_layer: kind === 'adjustment' && adjLayerKeys().includes(key),
        params: effectFields(d).filter(f => f.key).map(f => {
          const p = { key: f.key, label: f.label, type: f.type === 'range' ? 'number' : f.type === 'checkbox' ? 'boolean' : f.type === 'select' ? 'choice' : f.type };
          if (f.type === 'range') Object.assign(p, { min: f.min, max: f.max, default: f.value, unit: f.unit || undefined });
          else if (f.type === 'select') Object.assign(p, { options: f.options.map(o => o[0]), default: f.value });
          else if (f.type === 'curve') p.format = '{"rgb":[[0,0],[128,150],[255,255]],"r":[[0,0],[255,255]],"g":[[0,0],[255,255]],"b":[[0,0],[255,255]]} control points (input, output) 0-255';
          else p.default = f.value;
          return p;
        }),
      });
    }
  };
  add(ADJUST, 'adjustment'); add(FILTERS, 'filter');
  return out;
}
function findEffect(name) {
  const s = String(name || '').trim().replace('…', ''), low = s.toLowerCase();
  for (const [obj] of [[ADJUST], [FILTERS]]) {
    if (obj[s]) return captureEffect(obj[s]);
    const k = Object.keys(obj).find(k => k.toLowerCase() === low); if (k) return captureEffect(obj[k]);
  }
  const d = effectByLabel(s) || effectByLabel(s + '…');
  if (d) return d;
  const all = effectCatalog(), hit = all.find(e => e.name.toLowerCase().includes(low));
  if (hit) return captureEffect((ADJUST[hit.key] || FILTERS[hit.key]));
  throw new Error(`找不到效果「${name}」。请先用 list_effects 查看可用的名称。`);
}

/* ---------------------------------------------------------------- 工具实现 */
const SHAPE_MAP = { rect: 'rect', rounded_rect: 'rounded', ellipse: 'ellipse', triangle: 'triangle', polygon: 'polygon', star: 'star', heart: 'heart', arrow: 'arrow' };
const MCP_HANDLERS = {
  get_document_info() {
    return {
      document: docSummary(), documents: docs.map((d, i) => ({ index: i, name: d.name, width: d.w, height: d.h, active: d === doc })),
      layers_top_to_bottom: childrenOf(doc.layers, null).slice().reverse().map(layerInfo),
      active_layer: activeLayer().id, selected_layers: selectedLayers().map(l => l.id), selection: selInfo(),
      paths: doc.paths.map(p => p.name), history: { position: doc.hist.index, steps: doc.hist.list.length, last: (doc.hist.list[doc.hist.index] || {}).label },
      colors: { foreground: state.fg, background: state.bg },
    };
  },
  get_screenshot(a) {
    render();
    const fmt = a.format === 'png' ? 'png' : 'jpeg', max = clamp(+a.max_size || 1024, 64, 2048);
    let src;
    if (a.layer !== undefined && a.layer !== '') { const L = findLayer(a.layer); src = L.type === 'group' ? flattenCanvas(null, [L, ...descendantsOf(L)].map(x => Object.assign(Object.create(Object.getPrototypeOf(x)), x, { parent: x === L ? null : x.parent }))) : bakedLayerCanvas(L); }
    else src = flattenCanvas();
    const s = Math.min(1, max / doc.w, max / doc.h), w = Math.max(1, Math.round(doc.w * s)), h = Math.max(1, Math.round(doc.h * s));
    const out = makeCanvas(w, h), x = out.getContext('2d');
    if (fmt === 'jpeg') {
      const t = 8; for (let yy = 0; yy < h; yy += t) for (let xx = 0; xx < w; xx += t) { x.fillStyle = ((xx / t + yy / t) & 1) ? '#cccccc' : '#ffffff'; x.fillRect(xx, yy, t, t); }
    }
    x.imageSmoothingQuality = 'high'; x.drawImage(s < 0.5 ? resampleCanvas(src, w, h) : src, 0, 0, w, h);
    if (a.show_selection !== false && doc.sel) {
      x.save(); x.scale(s, s); x.lineWidth = 2 / s; x.strokeStyle = '#ff0000'; x.setLineDash([6 / s, 4 / s]); x.stroke(doc.sel.outline); x.restore();
    }
    const url = out.toDataURL(fmt === 'png' ? 'image/png' : 'image/jpeg', 0.85);
    return {
      image: { data: url.slice(url.indexOf(',') + 1), mimeType: fmt === 'png' ? 'image/png' : 'image/jpeg' },
      text: `截图 ${w}×${h}，文档 ${doc.w}×${doc.h} px（截图坐标 × ${(1 / s).toFixed(3)} = 文档坐标）${fmt === 'jpeg' ? '。灰白棋盘格表示透明区域' : ''}${doc.sel ? '。红色虚线是当前选区' : ''}`,
    };
  },
  new_document(a) {
    const w = clamp(Math.round(+a.width), 1, 16000), h = clamp(Math.round(+a.height), 1, 16000);
    const bg = String(a.background || 'white').toLowerCase();
    newDocument(w, h, bg === 'transparent' ? null : bg === 'white' ? '#ffffff' : mcpColor(bg), a.name || undefined);
    return { created: docSummary(), layers_top_to_bottom: doc.layers.map(layerInfo).reverse() };
  },
  async open_file(a) {
    const n0 = docs.length, h0 = histLen();
    const buf = await native.readFile(a.path), name = baseName(a.path), ext = extOf(name);
    await openBuffer(buf, name, ext, a.as === 'layer' ? 'layer' : 'open', a.path);
    if (tf) commitTransform();
    addRecent(a.path);
    if (docs.length === n0 && histLen() === h0) throw new Error('文件没有打开成功');
    return { opened: a.path, as: a.as === 'layer' ? 'layer' : 'document', document: docSummary(), active_layer: layerInfo(activeLayer()) };
  },
  switch_document(a) {
    const s = String(a.document);
    const d = /^\d+$/.test(s) ? docs[+s] : docs.find(x => x.name === s) || docs.find(x => x.name.includes(s));
    if (!d) throw new Error(`找不到文档「${a.document}」。打开的文档：${docs.map((x, i) => `${i}=${x.name}`).join('，')}`);
    switchDoc(d);
    return { active: docSummary() };
  },
  close_document(a) {
    if (isDirty(doc) && !a.discard_changes) throw new Error(`「${doc.name}」有未存储的修改。请先 save_document，或传 discard_changes: true 放弃修改。`);
    const closed = doc.name, i = docs.indexOf(doc);
    autosaveForget(doc); docs.splice(i, 1);
    if (!docs.length) { doc = null; newDocument(1200, 800, '#ffffff'); } else { doc = null; switchDoc(docs[Math.min(i, docs.length - 1)]); }
    refreshTabs();
    return { closed, active: docSummary() };
  },
  async save_document(a) {
    let p = a.path;
    if (!p) {
      if (!doc.filePath || !/\.(pfp|psd)$/i.test(doc.filePath)) throw new Error('这个文档还没有存储过。请提供 path（以 .pfp 或 .psd 结尾的完整路径）。');
      p = doc.filePath;
    }
    if (!(await writeDocTo(p, extOf(p)))) throw new Error('存储失败');
    return { saved: p, format: extOf(p) };
  },
  async export_image(a) {
    if (tf) commitTransform();
    const ext = extOf(a.path), fmt = ext === 'jpeg' ? 'jpg' : ext, q = clamp(+a.quality || 92, 1, 100);
    let flat = flattenCanvas(fmt === 'jpg' ? '#ffffff' : null);
    const sc = clamp(+a.scale || 100, 1, 400);
    if (sc !== 100) flat = resampleCanvas(flat, Math.max(1, Math.round(doc.w * sc / 100)), Math.max(1, Math.round(doc.h * sc / 100)));
    let data;
    if (['png', 'jpg', 'webp'].includes(fmt)) data = await canvasToBlob(flat, fmt, q / 100);
    else if (fmt === 'psd') data = await buildPsdBuffer();
    else if (fmt === 'pdf') data = await buildPdf([layoutPage(flat, { size: 'image', dpi: 72 })], { encoding: 'jpeg', quality: q / 100, title: doc.name });
    else if (fmt === 'ico') data = await buildIco(flat, [16, 32, 48, 256]);
    else if (fmt === 'svg') {
      const ps = doc.paths.filter(P => P.subs.some(s => s.pts.length > 1));
      if (!ps.length) throw new Error('SVG 只能导出钢笔路径，而这个文档没有路径。导出图片请用 png/jpg。');
      data = await buildSvg(ps, { fill: true, fillColor: state.fg, stroke: false });
    } else throw new Error('不支持的格式：' + ext);
    await writeTo(a.path, data);
    return { exported: a.path, format: fmt, width: flat.width, height: flat.height };
  },
  select_layers(a) {
    const list = findLayers(a.layers); selectMany(list);
    return { active_layer: activeLayer().id, selected: list.map(l => ({ id: l.id, name: l.name })) };
  },
  add_layer(a) {
    let L;
    if (a.type === 'group') { L = createLayer(a.name || nextLayerName('组')); L.type = 'group'; insertLayer(L); }
    else {
      L = addLayer(a.name || undefined);
      if (a.fill_color) { L.ctx.fillStyle = mcpColor(a.fill_color); L.ctx.fillRect(0, 0, doc.w, doc.h); }
    }
    if (a.opacity !== undefined) L.opacity = pct(a.opacity);
    if (a.blend_mode) L.blend = mcpBlend(a.blend_mode);
    touch(L); render(); pushHistory('AI：新建' + (a.type === 'group' ? '组' : '图层'));
    return layerInfo(L);
  },
  update_layer(a) {
    const L = findLayer(a.layer);
    if (a.name !== undefined) L.name = String(a.name);
    if (a.visible !== undefined) L.visible = !!a.visible;
    if (a.opacity !== undefined) L.opacity = pct(a.opacity);
    if (a.blend_mode) L.blend = mcpBlend(a.blend_mode);
    if (a.locked !== undefined) L.lockAll = !!a.locked;
    if (a.clipping_mask !== undefined) L.clip = !!a.clipping_mask;
    touch(L); render(); pushHistory('AI：修改图层');
    return layerInfo(L);
  },
  arrange_layer(a) {
    const L = findLayer(a.layer); activate(L);
    ({ up: LayerOps.layerUp, down: LayerOps.layerDown, top: LayerOps.toFront, bottom: LayerOps.toBack }[a.to] || (() => { throw new Error('to 必须是 up/down/top/bottom'); }))();
    return { layer: layerInfo(L), stack_top_to_bottom: childrenOf(doc.layers, L.parent ?? null).slice().reverse().map(l => l.name) };
  },
  organize_layers(a) {
    const list = findLayers(a.layers), h0 = histLen();
    selectMany(list);
    switch (a.action) {
      case 'group': {
        LayerOps.groupLayers(); const G = activeLayer();
        if (a.name) { G.name = String(a.name); pushHistory('AI：命名图层组'); }
        return { group: layerInfo(G) };
      }
      case 'ungroup': {
        const groups = list.filter(l => l.type === 'group'); if (!groups.length) throw new Error('所给的图层里没有图层组');
        for (const G of groups) { activate(G); LayerOps.ungroup(); }
        return { ungrouped: groups.map(g => g.name) };
      }
      case 'merge':
        if (list.length < 2) throw new Error('合并至少需要 2 个图层');
        LayerOps.mergeDown(); break;
      case 'duplicate': LayerOps.dupLayer(); break;
      case 'delete': LayerOps.delLayer(); break;
      default: throw new Error('未知的 action');
    }
    if (histLen() === h0) throw new Error('操作没有执行（可能是图层被锁定或类型不支持）');
    return { done: a.action, active_layer: layerInfo(activeLayer()), selected: selectedLayers().map(l => l.id) };
  },
  text(a) {
    const map = {};
    if (a.text !== undefined) map.text = String(a.text);
    if (a.x !== undefined) map.x = +a.x; if (a.y !== undefined) map.y = +a.y;
    if (a.size !== undefined) map.size = clamp(+a.size, 4, 2000);
    if (a.color !== undefined) map.color = mcpColor(a.color);
    if (a.font !== undefined) map.font = String(a.font);
    if (a.bold !== undefined) map.bold = !!a.bold; if (a.italic !== undefined) map.italic = !!a.italic;
    if (a.align !== undefined) map.align = a.align;
    if (a.line_height !== undefined) map.lineHeight = +a.line_height;
    if (a.letter_spacing !== undefined) map.letterSpacing = +a.letter_spacing;
    if (a.underline !== undefined) map.underline = !!a.underline; if (a.strikethrough !== undefined) map.strike = !!a.strikethrough;
    if (a.vertical !== undefined) map.vertical = !!a.vertical;
    if (a.box_width !== undefined) map.boxW = Math.max(0, +a.box_width || 0); if (a.box_height !== undefined) map.boxH = Math.max(0, +a.box_height || 0);
    if (a.warp !== undefined) map.warp = TEXT_WARPS.some(w => w[0] === a.warp) ? a.warp : 'none';
    if (a.warp_bend !== undefined) map.warpBend = clamp(+a.warp_bend || 0, -100, 100); else if (a.warp && map.warp !== 'none') map.warpBend = 50;
    let L;
    if (a.layer !== undefined && a.layer !== '') {
      L = findLayer(a.layer);
      if (!L.text) throw new Error(`图层「${L.name}」不是文字图层（可能已经栅格化）`);
      Object.assign(L.text, map); if (a.name) L.name = a.name;
      renderTextLayer(L); render(); pushHistory('AI：编辑文字');
    } else {
      if (!map.text) throw new Error('缺少 text');
      L = createLayer('文字');
      L.text = { text: '', x: 0, y: 0, size: 48, font: 'Microsoft YaHei', color: '#000000', bold: false, italic: false, align: 'left', lineHeight: 1.25, letterSpacing: 0, ...map };
      insertLayer(L); renderTextLayer(L);
      L.name = a.name || L.text.text.split('\n')[0].slice(0, 24);
      render(); pushHistory('AI：文字');
    }
    return layerInfo(L);
  },
  draw_shape(a) {
    const shape = a.shape;
    if (shape !== 'line' && !SHAPE_MAP[shape]) throw new Error('未知的形状：' + shape);
    let t, L;
    if (a.layer !== undefined && a.layer !== '') { L = findLayer(a.layer); t = editLayer(L); }
    else { L = createLayer(a.name || `${SHAPE_NAMES[SHAPE_MAP[shape] || 'line']} ${++doc.layerCounter}`); insertLayer(L); t = editTarget(); }
    const fill = a.fill === undefined && a.stroke === undefined ? '#000000' : (a.fill !== undefined ? mcpColor(a.fill) : null);
    const strokeC = a.stroke !== undefined ? mcpColor(a.stroke) : null, sw = +a.stroke_width || 4;
    const c = scratch('mcp-shape'), x = c.getContext('2d');
    x.lineJoin = 'round'; x.lineCap = 'round';
    if (shape === 'line') {
      if (a.x2 === undefined || a.y2 === undefined) throw new Error('line 需要 x2 和 y2');
      x.strokeStyle = strokeC || fill || '#000000'; x.lineWidth = sw;
      x.beginPath(); x.moveTo(+a.x, +a.y); x.lineTo(+a.x2, +a.y2); x.stroke();
    } else {
      if (a.width === undefined || a.height === undefined) throw new Error('需要 width 和 height');
      let r = { x: +a.x, y: +a.y, w: +a.width, h: +a.height };
      if (r.w < 0) { r.x += r.w; r.w = -r.w; } if (r.h < 0) { r.y += r.h; r.h = -r.h; }
      const keep = { cornerRadius: state.cornerRadius, polySides: state.polySides, starInner: state.starInner };
      Object.assign(state, { cornerRadius: +a.corner_radius || 24, polySides: clamp(+a.sides || 5, 3, 24), starInner: clamp(+a.inner_ratio || 50, 5, 95) });
      const path = shapePath(SHAPE_MAP[shape], r); Object.assign(state, keep);
      if (fill) { x.fillStyle = fill; x.fill(path); }
      if (strokeC) { x.strokeStyle = strokeC; x.lineWidth = sw; x.stroke(path); }
    }
    t.ctx.save(); t.ctx.globalAlpha = pct(a.opacity); t.ctx.globalCompositeOperation = t.kind === 'layer' && t.L.lockAlpha ? 'source-atop' : 'source-over';
    t.ctx.drawImage(c, 0, 0); t.ctx.restore();
    touchTarget(t); render(); pushHistory('AI：' + (SHAPE_NAMES[SHAPE_MAP[shape] || 'line']));
    return layerInfo(L);
  },
  brush_stroke(a) {
    const L = findLayer(a.layer), t = editLayer(L);
    const pts = (a.points || []).map(p => [+p[0], +p[1]]).filter(p => p.every(Number.isFinite));
    if (!pts.length) throw new Error('points 不能为空');
    const size = clamp(+a.size || 20, 1, 2000), hard = clamp(a.hardness === undefined ? 80 : +a.hardness, 0, 100), colorV = mcpColor(a.color, '#000000') || '#000000';
    const c = scratch('mcp-brush'), x = c.getContext('2d');
    x.strokeStyle = x.fillStyle = t.kind === 'layer' ? colorV : '#ffffff';
    x.lineWidth = size; x.lineCap = 'round'; x.lineJoin = 'round';
    if (hard < 95) x.filter = `blur(${(1 - hard / 100) * size * 0.22}px)`;
    if (pts.length === 1) { x.beginPath(); x.arc(pts[0][0], pts[0][1], size / 2, 0, Math.PI * 2); x.fill(); }
    else { x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) x.lineTo(p[0], p[1]); x.stroke(); }
    maskBySel(c);
    let erase = !!a.erase, alpha = pct(a.opacity);
    if (t.kind !== 'layer' && !erase) { const v = luminance(/^#/.test(colorV) ? colorV : '#000000'); if (v < 0.5) { erase = true; alpha *= 1 - v; } else alpha *= v; }
    t.ctx.save(); t.ctx.globalAlpha = alpha;
    t.ctx.globalCompositeOperation = erase ? 'destination-out' : t.kind === 'layer' && t.L.lockAlpha ? 'source-atop' : 'source-over';
    t.ctx.drawImage(c, 0, 0); t.ctx.restore();
    touchTarget(t); render(); pushHistory(erase ? 'AI：擦除' : 'AI：画笔');
    return { layer: layerInfo(activeLayer()), points: pts.length };
  },
  fill(a) {
    const L = findLayer(a.layer), t = editLayer(L), op = pct(a.opacity), mode = mcpBlend(a.blend_mode);
    if (a.gradient) {
      const g = a.gradient, c = scratch('mcp-fill'), x = c.getContext('2d');
      const len = Math.max(1, Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y));
      const gr = g.type === 'radial' ? x.createRadialGradient(g.from.x, g.from.y, 0, g.from.x, g.from.y, len) : x.createLinearGradient(g.from.x, g.from.y, g.to.x, g.to.y);
      const cols = g.colors.map(cc => mcpColor(cc)); cols.forEach((cc, i) => gr.addColorStop(i / (cols.length - 1), cc || 'rgba(0,0,0,0)'));
      x.fillStyle = gr; x.fillRect(0, 0, doc.w, doc.h); maskBySel(c);
      t.ctx.save(); t.ctx.globalAlpha = op; t.ctx.globalCompositeOperation = t.kind === 'layer' && t.L.lockAlpha ? 'source-atop' : mode; t.ctx.drawImage(c, 0, 0); t.ctx.restore();
      touchTarget(t); render(); pushHistory('AI：渐变填充');
    } else {
      const colorV = mcpColor(a.color);
      if (!colorV) throw new Error('需要 color 或 gradient');
      fillTarget(t, colorV, { alpha: op, mode, label: 'AI：填充' });
    }
    return { layer: layerInfo(activeLayer()), within_selection: !!doc.sel };
  },
  async place_image(a) {
    const img = await loadImageFile(new Blob([await native.readFile(a.path)]));
    const iw = img.naturalWidth, ih = img.naturalHeight;
    let w = a.width !== undefined ? +a.width : undefined, h = a.height !== undefined ? +a.height : undefined;
    if (w && !h) h = ih * w / iw; else if (h && !w) w = iw * h / ih;
    if (!w) { const s = Math.min(1, doc.w / iw, doc.h / ih); w = iw * s; h = ih * s; }
    const x = a.x !== undefined ? +a.x : (doc.w - w) / 2, y = a.y !== undefined ? +a.y : (doc.h - h) / 2;
    const L = addLayer(a.name || stripExt(baseName(a.path)));
    L.ctx.imageSmoothingQuality = 'high'; L.ctx.drawImage(img, x, y, w, h); touch(L);
    render(); pushHistory('AI：置入图像');
    return layerInfo(L);
  },
  select_region(a) {
    const mode = { new: 'new', add: 'add', subtract: 'sub', intersect: 'int' }[a.mode || 'new'] || 'new', feather = +a.feather || 0;
    const r = () => { if ([a.x, a.y, a.width, a.height].some(v => v === undefined)) throw new Error('需要 x、y、width、height'); return { x: Math.round(+a.x), y: Math.round(+a.y), w: Math.round(+a.width), h: Math.round(+a.height) }; };
    switch (a.shape) {
      case 'all': selectAll(); break;
      case 'none': deselect(); break;
      case 'invert': if (!doc.sel) throw new Error('当前没有选区，无法反选'); invertSelection(); break;
      case 'rect': applySelMask(rectMask(r()), mode, feather); break;
      case 'ellipse': { const q = r(); applySelMask(pathMask(ellipsePath(q.x, q.y, q.w, q.h)), mode, feather); break; }
      case 'polygon': {
        const pts = a.points || []; if (pts.length < 3) throw new Error('polygon 至少需要 3 个点');
        const p = new Path2D(); p.moveTo(+pts[0][0], +pts[0][1]); for (const q of pts.slice(1)) p.lineTo(+q[0], +q[1]); p.closePath();
        applySelMask(pathMask(p), mode, feather); break;
      }
      case 'magic_wand': {
        if (a.x === undefined || a.y === undefined) throw new Error('magic_wand 需要 x、y');
        const L = findLayer(a.layer), all = a.sample_all_layers !== false && (a.layer === undefined || a.layer === '');
        const img = (all ? flattenCanvas() : L.canvas).getContext('2d').getImageData(0, 0, doc.w, doc.h);
        const m = floodMask(img, +a.x, +a.y, clamp(a.tolerance === undefined ? 32 : +a.tolerance, 0, 255), a.contiguous !== false);
        if (!m) throw new Error('坐标在画布之外');
        applySelMask(maskArrayToCanvas(m), mode, feather); break;
      }
      case 'color_range': {
        const [cr, cg, cb] = hexToRgb(mcpColor(a.color)), tol = clamp(a.tolerance === undefined ? 40 : +a.tolerance, 0, 255);
        const src = (a.layer !== undefined && a.layer !== '' ? findLayer(a.layer).canvas : flattenCanvas()).getContext('2d').getImageData(0, 0, doc.w, doc.h).data;
        const out = new ImageData(doc.w, doc.h), od = out.data, fz = Math.max(1, tol);
        for (let i = 0; i < src.length; i += 4) {
          if (!src[i + 3]) continue;
          const dd = Math.hypot(src[i] - cr, src[i + 1] - cg, src[i + 2] - cb), al = dd <= fz * 0.5 ? 1 : dd >= fz * 1.5 ? 0 : 1 - (dd - fz * 0.5) / fz;
          od[i] = od[i + 1] = od[i + 2] = 255; od[i + 3] = al * 255;
        }
        const c = makeCanvas(doc.w, doc.h); c.getContext('2d').putImageData(out, 0, 0); applySelMask(c, mode, feather); break;
      }
      case 'layer_alpha': applySelMask(layerAlphaMask(findLayer(a.layer)), mode, feather); break;
      default: throw new Error('未知的 shape：' + a.shape);
    }
    return { selection: selInfo() };
  },
  delete_selected_pixels(a) {
    if (!doc.sel) throw new Error('没有选区。请先用 select_region 选出要删除的区域。');
    editLayer(findLayer(a.layer)); clearPixels('AI：删除像素');
    return { layer: layerInfo(activeLayer()) };
  },
  async content_aware_fill(a) {
    if (!doc.sel) throw new Error('没有选区。请先用 select_region 框住要移除的东西（稍微框大一点）。');
    const L = findLayer(a.layer); activate(L);
    const h0 = histLen(); await contentAwareFill();
    if (histLen() === h0) throw new Error('内容识别填充没有完成：图层可能不是像素图层，或选区周围没有足够的取样区域');
    return { layer: layerInfo(L), filled: selInfo() };
  },
  list_effects() { return { effects: effectCatalog(), note: 'apply_effect 的 effect 可以用 name 或 key；params 用 key。没有给的参数使用 default。' }; },
  async apply_effect(a) {
    const d = findEffect(a.effect), L = findLayer(a.layer);
    if (L.type !== 'layer') throw new Error(`效果只能用在像素图层上，「${L.name}」是${L.type === 'group' ? '图层组' : '调整图层'}`);
    activate(L);
    const vals = { ...effectDefaults(d), ...(a.params || {}) }, h0 = histLen();
    await runEffect(d.label, d.fields, d.makeEffect, { ...d.opts, reuse: vals });
    if (histLen() === h0) throw new Error(`没能应用「${d.label}」：图层可能被隐藏或锁定`);
    return { applied: d.label.replace('…', ''), params: vals, layer: L.id, within_selection: !!doc.sel };
  },
  add_adjustment_layer(a) {
    if (!adjLayerKeys().includes(a.type)) throw new Error(`不支持的调整图层类型。可用：${adjLayerKeys().join(', ')}`);
    const d = adjDef(a.type);
    const L = createLayer(a.name || `${d.label.replace('…', '')} ${++doc.layerCounter}`);
    L.type = 'adjust'; L.adj = { type: a.type, vals: { ...effectDefaults(d), ...(a.params || {}) } }; L.mask = createMask(doc.w, doc.h, true);
    if (doc.sel) { L.mask.ctx.clearRect(0, 0, doc.w, doc.h); L.mask.ctx.drawImage(doc.sel.mask, 0, 0); }
    insertLayer(L); render(); pushHistory('AI：调整图层');
    return layerInfo(L);
  },
  transform_layer(a) {
    const L = findLayer(a.layer);
    const sx = (a.scale_x !== undefined ? +a.scale_x : a.scale !== undefined ? +a.scale : 100) / 100 * (a.flip_horizontal ? -1 : 1);
    const sy = (a.scale_y !== undefined ? +a.scale_y : a.scale !== undefined ? +a.scale : 100) / 100 * (a.flip_vertical ? -1 : 1);
    const rot = +a.rotate || 0, mx = Math.round(+a.move_x || 0), my = Math.round(+a.move_y || 0);
    if (sx === 1 && sy === 1 && !rot && !doc.sel) {
      if (!mx && !my) throw new Error('没有给出任何变换');
      if (L.lockAll) throw new Error('图层已锁定');
      shiftLayerPixels(L, mx, my); render(); pushHistory('AI：移动');
      return layerInfo(L);
    }
    if (L.type !== 'layer') throw new Error('缩放、旋转、翻转只能用于像素或文字图层；移动可以用于任何图层');
    activate(L); startTransform();
    if (!tf) throw new Error('无法变换：图层可能为空、被隐藏或被锁定');
    tf.cx += mx; tf.cy += my; tf.sx *= sx; tf.sy *= sy; tf.angle += rot * DEG;
    applyTransformPreview(); commitTransform();
    doc.hist.list[doc.hist.index].label = 'AI：变换'; historyChanged();
    return layerInfo(L);
  },
  align_layers(a) {
    const list = findLayers(a.layers); selectMany(list);
    const rel = a.relative_to || 'auto', savedSel = doc.sel, savedTo = state.alignTo;
    if (rel === 'selection' && !doc.sel) throw new Error('relative_to 为 selection，但当前没有选区');
    if ((rel === 'canvas' || rel === 'layers') && doc.sel) doc.sel = null;
    if (rel === 'canvas') state.alignTo = 'canvas'; else if (rel === 'layers') { if (list.length < 2) throw new Error('relative_to 为 layers 时至少需要 2 个图层'); state.alignTo = 'layers'; }
    const h0 = histLen();
    try { alignLayers(a.align); } finally { doc.sel = savedSel; state.alignTo = savedTo; }
    return { aligned: a.align, changed: histLen() !== h0, layers: list.map(layerInfo) };
  },
  distribute_layers(a) {
    const list = findLayers(a.layers); if (list.length < 3) throw new Error('分布至少需要 3 个图层');
    selectMany(list); const h0 = histLen(); distributeLayers(a.mode);
    if (histLen() === h0) throw new Error('没有执行分布（图层可能为空或被锁定）');
    return { distributed: a.mode, layers: list.map(layerInfo) };
  },
  set_layer_style(a) {
    const L = findLayer(a.layer);
    const MAP = { drop_shadow: 'shadow', outer_glow: 'outerGlow', inner_shadow: 'innerShadow', inner_glow: 'innerGlow', stroke: 'stroke', color_overlay: 'colorOverlay', gradient_overlay: 'gradientOverlay' };
    const fx = {}; for (const k of Object.keys(FX_DEFAULTS)) fx[k] = { ...FX_DEFAULTS[k], ...(!a.clear_all && L.fx && L.fx[k] ? L.fx[k] : {}), ...(a.clear_all ? { on: false } : {}) };
    for (const [arg, k] of Object.entries(MAP)) {
      const v = a[arg]; if (v === undefined) continue;
      if (v === false || (v && v.enabled === false)) { fx[k].on = false; continue; }
      const e = fx[k]; e.on = true;
      for (const [pk, pv] of Object.entries(v || {})) {
        if (pk === 'enabled') continue;
        if (/color/.test(pk)) e[pk] = mcpColor(pv); else if (pk === 'position') e[pk] = pv; else e[pk] = +pv;
      }
    }
    L.fx = fxActive(fx) ? fx : null; touch(L); render(); pushHistory('AI：图层样式');
    return layerInfo(L);
  },
  image_operation(a) {
    const op = a.operation, w0 = doc.w, h0 = doc.h;
    if (op === 'resize') {
      let w = a.width !== undefined ? +a.width : 0, h = a.height !== undefined ? +a.height : 0;
      if (!w && !h) throw new Error('resize 需要 width 或 height');
      if (!w) w = Math.round(w0 * h / h0); if (!h) h = Math.round(h0 * w / w0);
      transformDoc(w, h, (c, s) => { c.imageSmoothingQuality = 'high'; c.drawImage(s, 0, 0, w, h); }, 'AI：图像大小');
    } else if (op === 'canvas_size') {
      const w = +a.width || w0, h = +a.height || h0, an = a.anchor || 'center';
      const ax = /left/.test(an) ? 0 : /right/.test(an) ? 1 : 0.5, ay = /top/.test(an) ? 0 : /bottom/.test(an) ? 1 : 0.5;
      const dx = Math.round((w - w0) * ax), dy = Math.round((h - h0) * ay);
      transformDoc(w, h, (c, s) => c.drawImage(s, dx, dy), 'AI：画布大小');
    } else if (op === 'crop') {
      if ([a.x, a.y, a.width, a.height].some(v => v === undefined)) throw new Error('crop 需要 x、y、width、height');
      transformDoc(+a.width, +a.height, (c, s) => c.drawImage(s, -a.x, -a.y), 'AI：裁剪');
    } else if (op === 'trim') {
      const b = contentBounds(flattenCanvas()); if (!b) throw new Error('图像是空的');
      transformDoc(b.w, b.h, (c, s) => c.drawImage(s, -b.x, -b.y), 'AI：裁切');
    } else if (op === 'rotate') { if (!+a.degrees) throw new Error('rotate 需要 degrees'); rotateCanvas(+a.degrees, 'AI：旋转画布'); }
    else if (op === 'flip_horizontal') flipCanvasH();
    else if (op === 'flip_vertical') flipCanvasV();
    else throw new Error('未知的 operation');
    fitView(1);
    return { document: docSummary(), note: op === 'flip_horizontal' || op === 'flip_vertical' ? undefined : '文字图层在改变画布尺寸后会转为像素' };
  },
  history(a) {
    const n = clamp(+a.steps || 1, 1, 100);
    if (a.action === 'undo') for (let i = 0; i < n; i++) undo();
    else if (a.action === 'redo') for (let i = 0; i < n; i++) redo();
    else if (a.action === 'jump') { if (!(a.index >= 0 && a.index < doc.hist.list.length)) throw new Error('index 超出范围'); restoreHistory(+a.index); }
    return { position: doc.hist.index, entries: doc.hist.list.map((s, i) => ({ index: i, label: s.label, current: i === doc.hist.index })).slice(-30) };
  },
  async actions(a) {
    if (a.action === 'list') return { actions: actions.map(x => ({ name: x.name, steps: x.steps.map(s => s.label) })) };
    const A = actions.find(x => x.name === a.name) || actions.find(x => x.name.includes(a.name || ''));
    if (!A) throw new Error(`找不到动作「${a.name}」。可用：${actions.map(x => x.name).join('，')}`);
    await playAction(A);
    return { played: A.name, steps: A.steps.length };
  },
};

async function mcpDispatch(name, args) {
  if (!doc) throw new Error('像素工坊还没有准备好');
  if (!$('#modal').hidden) throw new Error('像素工坊里有一个对话框正在打开，请让用户先关闭它，然后重试。');
  if (drag) throw new Error('用户正在画布上操作，请稍后重试。');
  const h = MCP_HANDLERS[name];
  if (!h) throw new Error('未知工具：' + name);
  if (tf) commitTransform();
  if (polyPts) { polyPts = null; drawOverlay(); }
  closeMenus();
  mcpBusy++; updateAiIndicator();
  try {
    const r = await h(args || {});
    if (r && r.image) return { image: r.image, text: r.text || '' };
    return { text: typeof r === 'string' ? r : JSON.stringify(r, null, 1) };
  } finally { mcpBusy--; mcpLastActivity = Date.now(); updateAiIndicator(); }
}

/* ---------------------------------------------------------------- 状态指示与设置页 */
function updateAiIndicator() {
  const el = $('#stAI'); if (!el) return;
  if (mcpBusy) { el.textContent = '● AI 正在操作'; el.className = 'busy'; }
  else if (mcpEnabledState && Date.now() - mcpLastActivity < 120000) { el.textContent = '● AI 已连接'; el.className = 'on'; }
  else if (mcpEnabledState) { el.textContent = '○ AI 待连接'; el.className = 'idle'; }
  else { el.textContent = ''; el.className = ''; }
}
const fmtTime = t => new Date(t).toLocaleTimeString('zh-CN', { hour12: false });
function copyText(text, btn) {
  const done = () => { if (btn) { const o = btn.textContent; btn.textContent = '已复制'; setTimeout(() => { btn.textContent = o; }, 1500); } };
  navigator.clipboard.writeText(text).then(done).catch(() => toast('复制失败，请手动选中复制'));
}
async function mcpSettingsDialog() {
  if (!native || !native.mcp) {
    showDialog({ title: '连接 AI', buttons: [{ label: '关闭', value: true, primary: true }], html: '<p class="note">只有桌面版像素工坊可以连接 AI。</p>' });
    return;
  }
  const buildUI = () => {
    const wrap = document.createElement('div'); wrap.className = 'aiset';
    const draw = async () => {
      const st = await native.mcp.status();
      mcpEnabledState = st.enabled; updateAiIndicator();
      const rows = st.clients.map(c => {
        const s = !c.detected ? '<span class="muted">未检测到</span>' : c.installed ? (c.outdated ? '<span class="warn">需要更新</span>' : '<span class="ok">已连接</span>') : '<span class="muted">未连接</span>';
        const btns = c.detected ? (c.installed ? `<button data-inst="${c.id}">${c.outdated ? '更新' : '重新连接'}</button><button data-uninst="${c.id}">移除</button>` : `<button class="primary" data-inst="${c.id}">一键连接</button>`) : '';
        return `<tr><td>${esc(c.name)}</td><td>${s}</td><td class="acts">${btns}</td></tr>`;
      }).join('');
      const recent = st.recent.slice(-8).reverse().map(r => `<li><span>${fmtTime(r.time)}</span><b>${esc(r.tool)}</b><span class="${r.ok ? 'ok' : 'warn'}">${r.ok ? '成功' : '失败'}</span><span class="muted">${r.ms} ms</span></li>`).join('');
      wrap.innerHTML = `
        <label class="ai-toggle"><input type="checkbox" id="aiOn" ${st.enabled ? 'checked' : ''}> 允许 AI 操作像素工坊</label>
        <p class="note">${st.running ? `已开启。只接受本机的连接，并且需要随机密钥，局域网内的其他电脑无法访问。` : '已关闭。开启后，已连接的 AI 软件就可以调用像素工坊的功能；AI 的每一步操作都可以撤销。'}</p>
        <h4>第 1 步：连接你常用的 AI 软件</h4>
        <table class="ai-clients"><tbody>${rows}</tbody></table>
        <p class="note">连接后需要重启那个 AI 软件。没有列出的软件（Cherry Studio、Trae、Claude Code 等）请用下面的配置手动添加。</p>
        <details><summary>手动配置</summary>
          <p class="note">大多数软件可以直接粘贴这段 JSON（Cherry Studio：设置 → MCP 服务器 → 添加 → 从 JSON 导入）：</p>
          <textarea readonly id="aiJson">${esc(st.snippets.json)}</textarea><button id="copyJson">复制 JSON</button>
          <p class="note">Claude Code：在终端运行</p>
          <textarea readonly id="aiCC" class="one">${esc(st.snippets.claudeCode)}</textarea><button id="copyCC">复制命令</button>
          <p class="note">逐项填写的软件：命令 <code>${esc(st.snippets.command)}</code>，参数 <code>${esc(st.snippets.args[0])}</code>，环境变量 <code>${esc(st.snippets.env)}</code></p>
        </details>
        <h4>第 2 步：用中文告诉 AI 要做什么</h4>
        <ul class="ai-examples">
          <li>「看一下像素工坊里当前的图，把整体调暖一点，再加一个暗角」</li>
          <li>「新建一张 1080×1080 的图，深蓝色渐变背景，中间写白色大标题"周末市集"」</li>
          <li>「把 D:\\照片 里的所有图片统一调亮，缩到 1080 宽，导出成 JPG 到 D:\\照片\\输出」</li>
        </ul>
        <p class="note">需要模型支持工具调用；要让 AI 看到画面，还需要能识别图片的模型。</p>
        <h4>最近的 AI 操作</h4>
        ${recent ? `<ul class="ai-recent">${recent}</ul>` : '<p class="note">还没有。</p>'}`;
      wrap.querySelector('#aiOn').onchange = async e => { await native.mcp.setEnabled(e.target.checked); toast(e.target.checked ? 'AI 连接已开启' : 'AI 连接已关闭'); draw(); };
      wrap.querySelectorAll('[data-inst]').forEach(b => b.onclick = async () => {
        try {
          if (!st.enabled) await native.mcp.setEnabled(true);
          const r = await native.mcp.install(b.dataset.inst);
          toast(`已写入配置。请${r.restart}`);
        } catch (err) { toast('连接失败：' + (err.message || err)); }
        draw();
      });
      wrap.querySelectorAll('[data-uninst]').forEach(b => b.onclick = async () => { try { await native.mcp.uninstall(b.dataset.uninst); toast('已移除'); } catch (err) { toast('移除失败：' + (err.message || err)); } draw(); });
      wrap.querySelector('#copyJson').onclick = e => copyText(st.snippets.json, e.target);
      wrap.querySelector('#copyCC').onclick = e => copyText(st.snippets.claudeCode, e.target);
    };
    draw();
    return wrap;
  };
  await showDialog({ title: '连接 AI（MCP）', wide: true, buttons: [{ label: '完成', value: true, primary: true }], fields: [{ type: 'custom', render: buildUI }] });
}
async function mcpLogDialog() {
  const st = native && native.mcp ? await native.mcp.status() : { recent: [] };
  const rows = st.recent.slice().reverse().map(r => `<li><span>${fmtTime(r.time)}</span><b>${esc(r.tool)}</b><span class="${r.ok ? 'ok' : 'warn'}">${r.ok ? '成功' : '失败'}</span><span class="muted">${r.ms} ms</span>${r.error ? `<div class="err">${esc(r.error)}</div>` : ''}</li>`).join('');
  showDialog({ title: 'AI 操作记录', wide: true, buttons: [{ label: '关闭', value: true, primary: true }], html: rows ? `<ul class="ai-recent long">${rows}</ul>` : '<p class="note">这次启动后还没有 AI 操作。</p>' });
}
function initMcp() {
  if (!native || !native.mcp) return;
  native.mcp.onCall(mcpDispatch);
  native.mcp.onActivity(item => { mcpLog.push(item); mcpLastActivity = item.time; updateAiIndicator(); });
  native.mcp.status().then(st => { mcpEnabledState = st.enabled; updateAiIndicator(); }).catch(() => {});
  setInterval(updateAiIndicator, 15000);
  const el = $('#stAI'); if (el) el.onclick = () => mcpSettingsDialog();
}
