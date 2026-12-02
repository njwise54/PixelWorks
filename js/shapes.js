/* ================================================================ 形状图层（v2.3）
 * 形状图层就是普通像素图层，再带一份 L.shape 参数；像素随时由参数重新画出来（做法和文字图层的 L.text 一样）。
 * L.shape = {
 *   type,                                   // rect / rounded / ellipse / triangle / polygon / star / heart / arrow / line
 *   cx, cy, w, h, angle, flipX,             // 直线以外：中心、宽高、旋转角（弧度）、水平镜像
 *   x1, y1, x2, y2,                         // 直线：两个端点
 *   fill, fillColor, stroke, strokeColor, strokeWidth, cornerRadius, polySides, starInner, arrowHead }
 * 画笔、滤镜等像素操作会先把它栅格化（core.js 的 rasterizeText 同时处理文字和形状）。
 * 移动、对齐、自由变换（缩放/旋转/翻转）只改参数，形状保持可编辑。 */

function shapeFromState(type) {
  const line = type === 'line';
  return {
    type, cx: 0, cy: 0, w: 0, h: 0, angle: 0, flipX: false, x1: 0, y1: 0, x2: 0, y2: 0,
    fill: !line && state.shapeFill, fillColor: state.fg,
    stroke: line || state.shapeStroke || !state.shapeFill, strokeColor: !line && state.shapeFill ? state.bg : state.fg,
    strokeWidth: state.strokeWidth, cornerRadius: state.cornerRadius, polySides: state.polySides, starInner: state.starInner, arrowHead: state.arrowHead,
  };
}
/* 拖动时按起点、终点设置形状的位置大小（Shift 等比 / 45° 角，Alt 从中心画） */
function setShapeGeom(s, a, p, e) {
  if (s.type === 'line') {
    let b = p;
    if (e.shiftKey) { const an = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(p.x - a.x, p.y - a.y); b = { x: a.x + Math.cos(an) * L, y: a.y + Math.sin(an) * L }; }
    Object.assign(s, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  } else {
    const r = normRect(a, p, e.shiftKey, e.altKey);
    Object.assign(s, { cx: r.x + r.w / 2, cy: r.y + r.h / 2, w: r.w, h: r.h });
  }
}
function drawShape(c, s) {
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  if (s.type === 'line') {
    const an = Math.atan2(s.y2 - s.y1, s.x2 - s.x1), hl = s.strokeWidth * 4, k = s.arrowHead ? hl * 0.8 : 0;
    c.strokeStyle = c.fillStyle = s.strokeColor; c.lineWidth = s.strokeWidth;
    c.beginPath(); c.moveTo(s.x1, s.y1); c.lineTo(s.x2 - Math.cos(an) * k, s.y2 - Math.sin(an) * k); c.stroke();
    if (s.arrowHead) {
      c.beginPath(); c.moveTo(s.x2, s.y2);
      c.lineTo(s.x2 - Math.cos(an - 0.45) * hl, s.y2 - Math.sin(an - 0.45) * hl); c.lineTo(s.x2 - Math.cos(an + 0.45) * hl, s.y2 - Math.sin(an + 0.45) * hl); c.closePath(); c.fill();
    }
  } else {
    c.translate(s.cx, s.cy); c.rotate(s.angle || 0); if (s.flipX) c.scale(-1, 1);
    const path = shapePath(s.type, { x: -s.w / 2, y: -s.h / 2, w: s.w, h: s.h }, s);
    if (s.fill) { c.fillStyle = s.fillColor; c.fill(path); }
    if (s.stroke && s.strokeWidth > 0) { c.strokeStyle = s.strokeColor; c.lineWidth = s.strokeWidth; c.stroke(path); }
  }
  c.restore();
}
function renderShapeLayer(L) {
  const c = L.ctx;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.filter = 'none';
  c.clearRect(0, 0, L.canvas.width, L.canvas.height); drawShape(c, L.shape); c.restore();
  touch(L);
}
/* 形状的外框（文档坐标）：直线是两个端点，其余是旋转后的矩形四个角 */
function shapeOutline(s) {
  if (s.type === 'line') return [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }];
  const c = Math.cos(s.angle || 0), n = Math.sin(s.angle || 0), w = s.w / 2, h = s.h / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => ({ x: s.cx + x * c - y * n, y: s.cy + x * n + y * c }));
}
function shapeHit(s, p) {
  const pad = (s.stroke ? s.strokeWidth / 2 : 0) + 4;
  if (s.type === 'line') {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L2 = dx * dx + dy * dy || 1;
    const t = clamp(((p.x - s.x1) * dx + (p.y - s.y1) * dy) / L2, 0, 1);
    return Math.hypot(p.x - s.x1 - t * dx, p.y - s.y1 - t * dy) <= pad + 2;
  }
  const c = Math.cos(-(s.angle || 0)), n = Math.sin(-(s.angle || 0)), x = p.x - s.cx, y = p.y - s.cy;
  return Math.abs(x * c - y * n) <= s.w / 2 + pad && Math.abs(x * n + y * c) <= s.h / 2 + pad;
}
function shapeLayerAt(p) {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const L = doc.layers[i];
    if (L.visible && L.shape && !ancestorsHidden(L) && shapeHit(L.shape, p)) return L;
  }
  return null;
}
/* 平移：返回新参数（base 不变） */
function shapeShifted(base, dx, dy) {
  return { ...base, cx: base.cx + dx, cy: base.cy + dy, x1: base.x1 + dx, y1: base.y1 + dy, x2: base.x2 + dx, y2: base.y2 + dy };
}
function shiftShapeLayer(L, dx, dy) { L.shape = shapeShifted(L.shape, dx, dy); renderShapeLayer(L); }

/* ---------------------------------------------------------------- 编辑形状对话框 */
const DEG_ = 180 / Math.PI;
async function editShapeLayer(L) {
  if (tf) commitTransform();
  if (!L || !L.shape) return;
  if (L.lockAll) { toast('当前图层已锁定'); return; }
  const s = L.shape, before = structuredClone(s), line = s.type === 'line';
  const big = Math.max(doc.w, doc.h) * 3, r1 = v => Math.round(v * 10) / 10;
  const fields = [];
  if (line) {
    fields.push(C('strokeColor', '颜色', s.strokeColor), R('strokeWidth', '线宽', 1, 200, s.strokeWidth, 'px'), K('arrowHead', '箭头', !!s.arrowHead),
      { type: 'header', label: '位置' },
      R('x1', '起点 X', -big, big, r1(s.x1), 'px', 0.1), R('y1', '起点 Y', -big, big, r1(s.y1), 'px', 0.1),
      R('x2', '终点 X', -big, big, r1(s.x2), 'px', 0.1), R('y2', '终点 Y', -big, big, r1(s.y2), 'px', 0.1));
  } else {
    fields.push(S('type', '形状', s.type, Object.entries(SHAPE_NAMES).filter(([k]) => k !== 'line')),
      K('fill', '填充', !!s.fill), C('fillColor', '填充颜色', s.fillColor),
      K('stroke', '描边', !!s.stroke), C('strokeColor', '描边颜色', s.strokeColor), R('strokeWidth', '线宽', 1, 200, s.strokeWidth, 'px'));
    if (s.type === 'rounded') fields.push(R('cornerRadius', '圆角', 0, 500, s.cornerRadius, 'px'));
    if (s.type === 'polygon' || s.type === 'star') fields.push(R('polySides', s.type === 'star' ? '角数' : '边数', 3, 24, s.polySides));
    if (s.type === 'star') fields.push(R('starInner', '内径', 5, 95, s.starInner, '%'));
    fields.push({ type: 'header', label: '位置与大小' },
      R('w', '宽度', 1, big, r1(s.w), 'px', 0.1), R('h', '高度', 1, big, r1(s.h), 'px', 0.1),
      R('cx', '中心 X', -big, big, r1(s.cx), 'px', 0.1), R('cy', '中心 Y', -big, big, r1(s.cy), 'px', 0.1),
      R('angle', '旋转角度', -180, 180, r1((s.angle || 0) * DEG_), '°', 0.1));
  }
  const apply = vv => {
    const o = { ...vv };
    if ('angle' in o) o.angle = o.angle / DEG_;
    for (const k of ['w', 'h', 'strokeWidth']) if (k in o) o[k] = Math.max(1, +o[k] || 1);
    L.shape = { ...L.shape, ...o };
  };
  const v = await showDialog({ title: '编辑形状', fields, onChange: vv => { apply(vv); renderShapeLayer(L); requestRender(); } });
  if (v) { apply(v); renderShapeLayer(L); render(); pushHistory('编辑形状'); }
  else { L.shape = before; renderShapeLayer(L); render(); }
}

/* ---------------------------------------------------------------- 自由变换后更新参数
 * 变换 = 以原外框中心 B 为基准：先按 (sx, sy) 缩放，再旋转 angle，最后移到 (cx, cy)。
 * 能用「中心 + 宽高 + 旋转 + 镜像」表示时更新参数；不能（斜切、扭曲、透视，或对已旋转的形状做非等比缩放）就栅格化。 */
function shapeAfterTransform(T) {
  const L = T.t.L, s = structuredClone(T.shape0), B = T.B0;
  const mapPt = p => {
    if (T.quad) { const m = squareToQuad(T.quad); return m((p.x - (B.x - T.w / 2)) / T.w, (p.y - (B.y - T.h / 2)) / T.h); }
    const x = (p.x - B.x) * T.sx, y = (p.y - B.y) * T.sy, c = Math.cos(T.angle), n = Math.sin(T.angle);
    return { x: T.cx + x * c - y * n, y: T.cy + x * n + y * c };
  };
  if (s.type === 'line') {
    const a = mapPt({ x: s.x1, y: s.y1 }), b = mapPt({ x: s.x2, y: s.y2 });
    Object.assign(s, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  } else {
    if (T.quad) return false;
    const a0 = s.angle || 0, ax = Math.abs(T.sx), ay = Math.abs(T.sy), q = Math.round(a0 / (Math.PI / 2));
    let ex, ey, angle;
    const uniform = Math.abs(ax - ay) <= 1e-3 * Math.max(ax, ay), axis = Math.abs(a0 - q * Math.PI / 2) < 1e-4;
    if (uniform) {
      ex = T.sx; ey = T.sy;
      const p = ey < 0 ? Math.PI : 0, t = (ex < 0) !== (ey < 0);
      angle = T.angle + p + (t ? -a0 : a0); if (t) s.flipX = !s.flipX;
    } else if (axis) {
      [ex, ey] = q % 2 ? [T.sy, T.sx] : [T.sx, T.sy];
      const p = ey < 0 ? Math.PI : 0, t = (ex < 0) !== (ey < 0);
      angle = T.angle + a0 + p; if (t) s.flipX = !s.flipX;
    } else return false;
    // 外框包含描边：让「几何尺寸 + 描边」整体按比例缩放，提交时不会跳一下
    const pad = s.stroke ? s.strokeWidth : 0, c = mapPt({ x: s.cx, y: s.cy });
    s.w = Math.max(1, s.w * Math.abs(ex) + pad * (Math.abs(ex) - 1));
    s.h = Math.max(1, s.h * Math.abs(ey) + pad * (Math.abs(ey) - 1));
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (Math.abs(angle) < 1e-9) angle = 0;
    Object.assign(s, { cx: c.x, cy: c.y, angle });
  }
  L.shape = s; renderShapeLayer(L);
  return true;
}
