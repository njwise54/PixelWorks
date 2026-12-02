(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(500);
  newDocument(300, 200, '#ffffff'); const x = doc.layers[0].ctx; x.fillStyle = '#d02020'; x.fillRect(0, 0, 300, 200); touch(doc.layers[0]); render(); pushHistory('t');
  const d = effectByLabel('表面模糊'); await runEffect(d.label, d.fields, d.makeEffect, { ...d.opts, reuse: effectDefaults(d) });
  const out = { filter: doc.hist.list[doc.hist.index].label, tools: ['healBrush', 'patch', 'redEye', 'bgEraser', 'quickSelect'].every(t => TOOLS[t] && toolHandlers[t]) };
  takeSnapshot(); out.snapshots = doc.snapshots.length; LayerOps.lockPos(); out.lockPos = activeLayer().lockPos;
  return out; })()
