/* v2.5 路径编辑工具：路径选择、直接选择、添加锚点、删除锚点、转换点；钢笔自动添加/删除锚点
 * 路径结构见 tools.js：doc.paths = [{ name, work, subs: [{ pts: [{x,y,i,o}], closed, done }] }]
 * pathPick 记住选中的子路径 / 锚点（对象引用）。撤销会换掉整个 doc.paths，所以每次用前 livePick() 过滤掉失效的引用。 */
let pathPick = { subs: [], pts: [] };
function livePick() {
  const P = activePathObj(false);
  if (!P) { pathPick = { subs: [], pts: [] }; return pathPick; }
  const all = new Set(P.subs.flatMap(s => s.pts));
  pathPick.subs = pathPick.subs.filter(s => P.subs.includes(s));
  pathPick.pts = pathPick.pts.filter(a => all.has(a));
  return pathPick;
}
const bezPt = (p0, p1, p2, p3, t) => { const u = 1 - t; return { x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y }; };
function eachSeg(s, fn) {
  const n = s.pts.length;
  for (let k = 1; k < n; k++) fn(s.pts[k - 1], s.pts[k], k);
  if (s.closed && n > 1) fn(s.pts[n - 1], s.pts[0], n);
}
/* 点到线段（贝塞尔）的命中：返回 { s, k（插入位置）, t, a, b } */
function segmentHit(P, p) {
  const tol = 6 / doc.view.zoom; let best = null;
  for (const s of P.subs) eachSeg(s, (a, b, k) => {
    const dist = t => { const q = bezPt(a, a.o, b.i, b, t); return Math.hypot(q.x - p.x, q.y - p.y); };
    let bt = 0, bd = Infinity;
    for (let j = 0; j <= 40; j++) { const d = dist(j / 40); if (d < bd) { bd = d; bt = j / 40; } }
    let lo = Math.max(0, bt - 1 / 40), hi = Math.min(1, bt + 1 / 40);
    for (let it = 0; it < 20; it++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (dist(m1) < dist(m2)) hi = m2; else lo = m1; }
    bt = (lo + hi) / 2; bd = dist(bt);
    if (bd < tol && (!best || bd < best.d)) best = { s, k, t: bt, a, b, d: bd };
  });
  return best;
}
/* 在线段 t 处插入锚点（德卡斯特里奥分割，曲线形状不变） */
function insertAnchorAt(h) {
  const { s, k, t, a, b } = h, L = (p, q) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const p01 = L(a, a.o), p12 = L(a.o, b.i), p23 = L(b.i, b), p012 = L(p01, p12), p123 = L(p12, p23), m = L(p012, p123);
  a.o = p01; b.i = p23;
  const n = { x: m.x, y: m.y, i: p012, o: p123 };
  s.pts.splice(k, 0, n);
  return n;
}
function deleteAnchor(P, a) {
  const s = P.subs.find(s => s.pts.includes(a)); if (!s) return;
  s.pts.splice(s.pts.indexOf(a), 1);
  if (s.pts.length < 2) P.subs.splice(P.subs.indexOf(s), 1);
  else if (s.closed && s.pts.length < 3) s.closed = false;
}
let pickCtx = null;
function subAt(P, p) {   // 路径选择：点在子路径线上、锚点上或闭合区域内
  pickCtx = pickCtx || makeCanvas(1, 1).getContext('2d');
  const seg = segmentHit(P, p); if (seg) return seg.s;
  const ah = pathHit(P, p); if (ah) return ah.s;
  for (let i = P.subs.length - 1; i >= 0; i--) { const s = P.subs[i]; if (s.closed && pickCtx.isPointInPath(pathToPath2D({ subs: [s] }), p.x, p.y)) return s; }
  return null;
}
const ptSnap = a => structuredClone({ x: a.x, y: a.y, i: a.i, o: a.o });
function shiftAnchor(a, o, dx, dy) { a.x = o.x + dx; a.y = o.y + dy; a.i = { x: o.i.x + dx, y: o.i.y + dy }; a.o = { x: o.o.x + dx, y: o.o.y + dy }; }
function dragHandle(a, part, o, p, independent) {   // 拖手柄：默认保持平滑（另一侧同方向），Alt 或转换点工具单独移动
  a[part] = { x: p.x, y: p.y };
  if (independent) return;
  const other = part === 'i' ? 'o' : 'i', L = Math.hypot(o[other].x - o.x, o[other].y - o.y), ang = Math.atan2(a.y - p.y, a.x - p.x);
  if (L > 0.01) a[other] = { x: a.x + Math.cos(ang) * L, y: a.y + Math.sin(ang) * L };
}
function startPtMove(list, p) { drag.ptMove = { start: p, list, orig: list.map(ptSnap) }; }
function movePts(p) {
  const D = drag.ptMove, dx = p.x - D.start.x, dy = p.y - D.start.y;
  D.moved = D.moved || Math.hypot(dx, dy) * doc.view.zoom > 1;
  D.list.forEach((a, i) => shiftAnchor(a, D.orig[i], dx, dy)); drawOverlay();
}

const pathSelectTool = {
  down(p, e) {
    let P = activePathObj(false), s = P && subAt(P, p);
    if (!s) {   // 当前路径没点中，就在其它路径里找
      for (let i = doc.paths.length - 1; i >= 0 && !s; i--) { if (doc.paths[i] === P) continue; const hit = subAt(doc.paths[i], p); if (hit) { doc.activePath = i; P = doc.paths[i]; s = hit; pathPick = { subs: [], pts: [] }; refreshPaths(); } }
    }
    const pick = livePick();
    if (!s) { if (!e.shiftKey) pick.subs = []; drawOverlay(); return false; }
    if (e.shiftKey) { if (pick.subs.includes(s)) { pick.subs = pick.subs.filter(x => x !== s); drawOverlay(); return false; } pick.subs.push(s); }
    else if (!pick.subs.includes(s)) pick.subs = [s];
    if (e.altKey) { const dup = pick.subs.map(x => structuredClone(x)); P.subs.push(...dup); pick.subs = dup; drag.dup = true; }
    startPtMove(pick.subs.flatMap(x => x.pts), p); drawOverlay();
  },
  move(p) { if (drag.ptMove) movePts(p); },
  up() { if (drag.ptMove && drag.ptMove.moved || drag.dup) pathsChanged(drag.dup ? '复制路径' : '移动路径'); else drawOverlay(); },
};
const directSelectTool = {
  down(p, e) {
    const P = activePathObj(false); if (!P) return false;
    const pick = livePick(); pick.subs = [];
    const h = pathHit(P, p);
    if (h && h.part !== 'a') { drag.handle = { a: h.a, part: h.part, o: ptSnap(h.a) }; return; }
    if (h) {
      if (e.shiftKey) { if (pick.pts.includes(h.a)) { pick.pts = pick.pts.filter(x => x !== h.a); drawOverlay(); return false; } pick.pts.push(h.a); }
      else if (!pick.pts.includes(h.a)) pick.pts = [h.a];
      startPtMove(pick.pts.slice(), p); drawOverlay(); return;
    }
    const seg = segmentHit(P, p);
    if (seg) { pick.pts = [seg.a, seg.b]; startPtMove(pick.pts.slice(), p); drawOverlay(); return; }
    if (!e.shiftKey) pick.pts = [];
    drag.box = { a: p, b: p }; drawOverlay();
  },
  move(p, e) {
    if (drag.handle) { const H = drag.handle; dragHandle(H.a, H.part, H.o, p, e.altKey); H.moved = true; drawOverlay(); }
    else if (drag.ptMove) movePts(p);
    else if (drag.box) { drag.box.b = p; drawOverlay(); }
  },
  up() {
    if (drag.box) {
      const P = activePathObj(false), { a, b } = drag.box, x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
      const pick = livePick();
      for (const s of P.subs) for (const q of s.pts) if (q.x >= x1 && q.x <= x2 && q.y >= y1 && q.y <= y2 && !pick.pts.includes(q)) pick.pts.push(q);
      drag.box = null; drawOverlay(); return;
    }
    if ((drag.handle && drag.handle.moved) || (drag.ptMove && drag.ptMove.moved)) pathsChanged('编辑锚点'); else drawOverlay();
  },
};
const addAnchorTool = {
  down(p) {
    const P = activePathObj(false), h = P && segmentHit(P, p); if (!h) return false;
    const n = insertAnchorAt(h); livePick().pts = [n]; startPtMove([n], p); drag.added = true; drawOverlay();
  },
  move(p) { if (drag.ptMove) movePts(p); },
  up() { pathsChanged('添加锚点'); },
};
const deleteAnchorTool = {
  down(p) {
    const P = activePathObj(false), h = P && pathHit(P, p); if (!h || h.part !== 'a') return false;
    deleteAnchor(P, h.a); pathsChanged('删除锚点'); return false;
  },
};
const convertAnchorTool = {
  down(p) {
    const P = activePathObj(false), h = P && pathHit(P, p); if (!h) return false;
    if (h.part !== 'a') { drag.handle = { a: h.a, part: h.part, o: ptSnap(h.a) }; return; }
    drag.convert = { a: h.a, start: p };
  },
  move(p, e) {
    if (drag.handle) { const H = drag.handle; dragHandle(H.a, H.part, H.o, p, true); H.moved = true; drawOverlay(); return; }
    const C = drag.convert; if (!C) return;
    if (!C.moved && Math.hypot(p.x - C.start.x, p.y - C.start.y) * doc.view.zoom < 3) return;
    C.moved = true; const a = C.a; a.o = { x: p.x, y: p.y }; a.i = { x: 2 * a.x - p.x, y: 2 * a.y - p.y }; drawOverlay();
  },
  up() {
    const C = drag.convert;
    if (C && !C.moved) { C.a.i = { x: C.a.x, y: C.a.y }; C.a.o = { x: C.a.x, y: C.a.y }; }   // 单击：平滑点 → 角点
    if (C || (drag.handle && drag.handle.moved)) pathsChanged('转换点');
  },
};
/* 钢笔工具：没有正在画的子路径时，单击线段 = 添加锚点，单击锚点 = 删除锚点（Photoshop 的「自动添加/删除」） */
function penAutoAddDelete(P, p, e) {
  if (e.shiftKey || openSub(P)) return false;
  const h = pathHit(P, p);
  if (h && h.part === 'a') { deleteAnchor(P, h.a); pathsChanged('删除锚点'); return 'stop'; }
  const seg = segmentHit(P, p);
  if (seg) { const n = insertAnchorAt(seg); livePick().pts = [n]; startPtMove([n], p); drag.added = true; drawOverlay(); return 'drag'; }
  return false;
}
function deletePicked() {   // Delete 键
  const P = activePathObj(false); if (!P) return false;
  const pick = livePick();
  if (state.tool === 'pathSelect' && pick.subs.length) { P.subs = P.subs.filter(s => !pick.subs.includes(s)); pick.subs = []; pathsChanged('删除路径'); return true; }
  if (state.tool === 'directSelect' && pick.pts.length) { pick.pts.forEach(a => deleteAnchor(P, a)); pick.pts = []; pathsChanged('删除锚点'); return true; }
  return false;
}

Object.assign(TOOLS, {
  pathSelect: { name: '路径选择工具', key: 'a', cursor: 'default' },
  directSelect: { name: '直接选择工具', key: 'a', cursor: 'default' },
  addAnchor: { name: '添加锚点工具', key: 'p', cursor: 'crosshair' },
  deleteAnchor: { name: '删除锚点工具', key: 'p', cursor: 'crosshair' },
  convertAnchor: { name: '转换点工具', key: 'p', cursor: 'crosshair' },
});
Object.assign(ICONS, {
  pathSelect: '<path d="M6 3v17l4.5-4.5 3 6.5 2.5-1.2-3-6.3H19Z" fill="currentColor"/>',
  directSelect: '<path d="M6 3v17l4.5-4.5 3 6.5 2.5-1.2-3-6.3H19Z"/>',
  addAnchor: '<path d="M10 3 5 12l2.5 5h5L15 12 10 3Z"/><path d="M10 3v7M18 15v6M15 18h6"/>',
  deleteAnchor: '<path d="M10 3 5 12l2.5 5h5L15 12 10 3Z"/><path d="M10 3v7M15 18h6"/>',
  convertAnchor: '<path d="M4 20 12 4l8 16"/><rect x="10" y="2" width="4" height="4"/>',
});
Object.assign(toolHandlers, { pathSelect: pathSelectTool, directSelect: directSelectTool, addAnchor: addAnchorTool, deleteAnchor: deleteAnchorTool, convertAnchor: convertAnchorTool });
TOOL_GROUPS[TOOL_GROUPS.findIndex(g => g.includes('pen'))].push('addAnchor', 'deleteAnchor', 'convertAnchor');
TOOL_GROUPS.splice(TOOL_GROUPS.findIndex(g => g.includes('pen')) + 1, 0, ['pathSelect', 'directSelect']);
/* v2.7 旋转视图工具（和抓手同组，H 键切换）。只转显示，不改像素，不进历史记录；视图换算见 ui.js 的 screenToDoc */
const rotateViewTool = {
  down(p, e) {
    const r = viewport.getBoundingClientRect(), c = viewCenter();
    drag.rot = { c, a0: Math.atan2(e.clientY - r.top - c.y, e.clientX - r.left - c.x), d0: viewRotDeg() };
  },
  move(p, e) {
    const R = drag.rot; if (!R) return;
    const r = viewport.getBoundingClientRect(), a = Math.atan2(e.clientY - r.top - R.c.y, e.clientX - r.left - R.c.x);
    let deg = R.d0 + (a - R.a0) * 180 / Math.PI;
    if (e.shiftKey) deg = Math.round(deg / 15) * 15;
    setViewRotation(deg);
  },
  up() {},
};
TOOLS.rotateView = { name: '旋转视图工具', key: 'h', cursor: 'grab' };
ICONS.rotateView = '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 3v4h4"/><rect x="9" y="9" width="6" height="6" transform="rotate(20 12 12)"/>';
toolHandlers.rotateView = rotateViewTool;
TOOL_GROUPS[TOOL_GROUPS.findIndex(g => g.includes('hand'))].push('rotateView');
const PATH_EDIT_TOOLS =new Set(['pen', 'pathSelect', 'directSelect', 'addAnchor', 'deleteAnchor', 'convertAnchor']);
