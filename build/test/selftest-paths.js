(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(500);
  newDocument(400, 300, '#ffffff');
  const A = (x, y) => ({ x, y, i: { x, y }, o: { x, y } });
  doc.paths.push({ name: '工作路径', work: true, subs: [{ pts: [A(50, 250), A(200, 50), A(350, 250)], closed: true, done: true }] }); doc.activePath = 0;
  const P = doc.paths[0], s = P.subs[0];
  const h = segmentHit(P, { x: 125, y: 150 }); insertAnchorAt(h);
  const out = { afterInsert: s.pts.length, t: h && +h.t.toFixed(2) };
  deleteAnchor(P, s.pts[0]); out.afterDelete = s.pts.length;
  out.tools = ['pathSelect', 'directSelect', 'addAnchor', 'deleteAnchor', 'convertAnchor'].every(k => TOOLS[k] && toolHandlers[k]);
  return out; })()
