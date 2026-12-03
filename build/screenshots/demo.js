(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(800);
  const out = {};
  const ai = async (name, args) => JSON.parse((await mcpDispatch(name, args)).text || '{}');
  const GIFW = { w: 1120 };
  const frame = d => __cmd('FRAME', String(d), JSON.stringify(GIFW));

  /* ------------------------------------------------ 一、AI 逐步做海报（动图） */
  // 关掉启动时的空白文档，新建海报
  await ai('new_document', { width: 1200, height: 800, background: 'white', name: '音乐节海报' });
  docs.splice(0, docs.length - 1); refreshTabs();
  await frame(900);
  const bg = doc.layers[0].id;
  await ai('fill', { layer: String(bg), gradient: { type: 'linear', from: { x: 0, y: 0 }, to: { x: 400, y: 800 }, colors: ['#2a1758', '#7b2c83', '#ff7a59'] } });
  await frame(900);
  const sun = await ai('draw_shape', { shape: 'ellipse', x: 700, y: 120, width: 360, height: 360, fill: '#ffcf6e', name: '太阳' });
  await ai('set_layer_style', { layer: String(sun.id), outer_glow: { color: '#ffb347', size: 60, opacity: 80 } });
  await frame(900);
  // 远山与近山
  const hill = await ai('add_layer', { name: '山' });
  for (const [x, y, w, h, col] of [[-150, 430, 600, 400, '#4b2a6e'], [300, 400, 640, 430, '#4b2a6e'], [780, 460, 600, 370, '#4b2a6e'],
    [-200, 590, 560, 240, '#24143f'], [260, 560, 640, 270, '#24143f'], [760, 600, 620, 230, '#24143f']])
    await ai('draw_shape', { layer: String(hill.id), shape: 'triangle', x, y, width: w, height: h, fill: col });
  await frame(900);
  const title = await ai('text', { text: '夏夜音乐节', x: 120, y: 150, size: 128, color: '#ffffff', bold: true, name: '标题' });
  await frame(800);
  await ai('text', { layer: String(title.id), warp: 'arc', warp_bend: 30 });
  await frame(800);
  await ai('set_layer_style', { layer: String(title.id), drop_shadow: { color: '#1a0b33', distance: 10, size: 18, opacity: 70 }, stroke: { color: '#ff7a59', size: 4 } });
  await frame(900);
  await ai('text', { text: '8 月 16 日 · 海边草坪 · 免费入场', x: 128, y: 400, size: 40, color: '#ffe3c2', name: '副标题' });
  await frame(900);
  await ai('draw_shape', { shape: 'rounded_rect', x: 128, y: 480, width: 300, height: 80, corner_radius: 40, fill: '#ffcf6e', name: '按钮' });
  await ai('text', { text: '立即报名', x: 278, y: 498, size: 38, color: '#2a1758', bold: true, align: 'center', name: '按钮文字' });
  await frame(900);
  await ai('add_adjustment_layer', { type: 'hueSat', params: { h: 0, s: 18, l: 0 }, name: '整体饱和度' });
  await frame(2600);
  await __cmd('GIF', 'demo-ai');

  // 成品截图：选中标题，属性面板显示文字参数
  activate(doc.layers.find(l => l.id === title.id)); refreshLayers(); if (typeof setTool === 'function') setTool('move');
  await wait(300); await __cmd('SHOT', 'main');

  /* ------------------------------------------------ 二、照片调色：曲线对话框 */
  const W = 1200, H = 800;
  newDocument(W, H, '#000000', '湖边黄昏'); fitView();
  const P = doc.layers[0], x = P.ctx;
  let g = x.createLinearGradient(0, 0, 0, H * 0.58); g.addColorStop(0, '#24406e'); g.addColorStop(0.55, '#c77d74'); g.addColorStop(1, '#f6c27a');
  x.fillStyle = g; x.fillRect(0, 0, W, H * 0.58);
  g = x.createRadialGradient(820, 440, 10, 820, 440, 260); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.15, 'rgba(255,210,140,0.9)'); g.addColorStop(1, 'rgba(255,180,120,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.save(); x.filter = 'blur(14px)'; x.fillStyle = 'rgba(255,225,215,0.35)';
  for (const [cx, cy, rx, ry] of [[220, 150, 200, 34], [430, 110, 160, 26], [980, 200, 230, 30], [700, 260, 180, 22]]) { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.fill(); }
  x.restore();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ridge = (base, amp, col, f) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 6) x.lineTo(i, base - amp * (0.6 * Math.sin(i * f + 1) + 0.3 * Math.sin(i * f * 2.7) + 0.1 * Math.sin(i * f * 7.3)) - rnd() * 4); x.lineTo(W, H); x.fill(); };
  ridge(420, 70, '#6d5a86', 0.006); ridge(450, 50, '#4a3b63', 0.009); ridge(470, 30, '#2c2440', 0.013);
  // 水面：倒影 + 波纹
  const sky = cloneCanvas(P.canvas);
  x.save(); x.translate(0, H * 0.58 * 2 + 4); x.scale(1, -1); x.globalAlpha = 0.75; x.drawImage(sky, 0, 0, W, H * 0.58, 0, 0, W, H * 0.58); x.restore();
  x.fillStyle = 'rgba(20,24,48,0.35)'; x.fillRect(0, H * 0.58, W, H);
  for (let i = 0; i < 260; i++) { const yy = H * 0.6 + rnd() * H * 0.4, ww = 20 + rnd() * 120; x.fillStyle = `rgba(255,220,180,${0.05 + rnd() * 0.12})`; x.fillRect(rnd() * W, yy, ww, 1.5); }
  const id = x.getImageData(0, 0, W, H), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(id, 0, 0);
  // 压低对比度，好让曲线的效果明显
  x.fillStyle = 'rgba(128,128,128,0.28)'; x.fillRect(0, 0, W, H);
  touch(P); render(); resetHistory('打开');
  ADJUST.curves();
  await wait(500);
  const cv = document.querySelector('.curve-canvas'), r = cv.getBoundingClientRect();
  const at = (ix, iy) => `${Math.round(r.left + ix / 256 * r.width)},${Math.round(r.top + (1 - iy / 256) * r.height)}`;
  await __cmd('DRAG', at(64, 64), at(64, 40)); await wait(100);
  await __cmd('DRAG', at(192, 192), at(192, 222)); await wait(400);
  out.curvePts = JSON.stringify(document.querySelector('.curve-canvas') && 'ok');
  await __cmd('SHOT', 'curves');
  const cancel = [...document.querySelectorAll('#modal button')].find(b => /取消/.test(b.textContent)); if (cancel) cancel.click();
  await wait(300);

  /* ------------------------------------------------ 三、文字与形状 */
  await ai('new_document', { width: 1200, height: 800, background: '#f4efe6', name: '文字与形状' });
  await ai('text', { text: '山水之间', x: 1060, y: 90, size: 110, color: '#2b2b2b', font: 'KaiTi', vertical: true, name: '竖排标题' });
  await ai('text', { text: 'PIXELWORKS', x: 120, y: 90, size: 96, color: '#c0392b', bold: true, warp: 'flag', warp_bend: 40, name: '旗帜变形' });
  await ai('text', { text: '段落文本框自动换行，中文和 English 混排也没问题。还支持竖排、下划线、删除线和 10 种文字变形，参数随时可以再改。', x: 120, y: 300, size: 34, color: '#444444', box_width: 560, box_height: 260, line_height: 1.5, name: '段落' });
  await ai('draw_shape', { shape: 'star', x: 140, y: 590, width: 150, height: 150, fill: '#f1c40f', name: '星形' });
  await ai('draw_shape', { shape: 'heart', x: 340, y: 595, width: 150, height: 140, fill: '#e74c3c', name: '心形' });
  await ai('draw_shape', { shape: 'polygon', x: 540, y: 590, width: 150, height: 150, sides: 6, fill: '#16a085', name: '六边形' });
  await ai('draw_shape', { shape: 'arrow', x: 740, y: 610, width: 180, height: 110, fill: '#2c3e50', name: '箭头' });
  const ln = doc.layers.find(l => l.name === '旗帜变形'); activate(ln); refreshLayers();
  if (typeof setTool === 'function') setTool('text');
  await wait(400); await __cmd('SHOT', 'text-shapes');
  out.docs = docs.map(d => d.name);
  return out;
})()
