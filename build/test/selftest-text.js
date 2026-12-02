(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(500);
  newDocument(800, 600, '#ffffff');
  const mk = o => { const L = createLayer('t'); L.text = { text: '像素工坊段落文字会自动换行 wraps inside', x: 50, y: 50, size: 40, font: 'Microsoft YaHei', color: '#000000', bold: false, italic: false, align: 'left', lineHeight: 1.25, letterSpacing: 0, ...o }; insertLayer(L); renderTextLayer(L); return L; };
  const P = mk({ boxW: 200, boxH: 300, underline: true });
  const V = mk({ text: '竖排\n两列', vertical: true, x: 700, strike: true });
  const W = mk({ text: 'Warp 文字', y: 400, warp: 'arc', warpBend: 50 });
  const out = { paraLines: Math.round(contentBounds(P.canvas).h / 50), vertical: contentBounds(V.canvas), warp: contentBounds(W.canvas) };
  pushHistory('test'); const json = serializeProject(); await loadProject(json, 'text-test.pfp');
  out.reloaded = doc.layers.filter(l => l.text).map(l => [!!l.text.boxW, !!l.text.vertical, l.text.warp || 'none']);
  return out; })()
