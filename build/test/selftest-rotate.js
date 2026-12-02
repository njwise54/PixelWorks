(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(500);
  newDocument(400, 300, '#ffffff');
  setViewRotation(30);
  const p = { x: 123, y: 45 }, s = docToScreen(p), q = screenToDoc(s.x, s.y);
  const out = { rot: viewRotDeg(), roundTripErr: +Math.hypot(q.x - p.x, q.y - p.y).toFixed(4), css: comp.style.transform, tool: !!(TOOLS.rotateView && toolHandlers.rotateView) };
  setViewRotation(0); out.reset = comp.style.transform === '';
  return out; })()
