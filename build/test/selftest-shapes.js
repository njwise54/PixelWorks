(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(500);
  newDocument(400, 300, '#ffffff');
  state.shapeType = 'star'; state.shapeNewLayer = true; drag = {};
  shapeTool.down({ x: 100, y: 50 }); shapeTool.move({ x: 300, y: 250 }, { shiftKey: false, altKey: false }); shapeTool.up(); drag = null;
  const L = activeLayer(), out = { created: !!L.shape, type: L.shape && L.shape.type };
  startTransform(); tf.sx = tf.sy = 0.5; tf.angle = Math.PI / 4; applyTransformPreview(); commitTransform();
  out.afterTransform = { shape: !!L.shape, deg: Math.round(L.shape.angle * 180 / Math.PI) };
  const json = serializeProject(); await loadProject(json, 'shape-test.pfp');
  out.reloaded = doc.layers.filter(l => l.shape).length;
  out.hist = doc.hist.list.map(h => h.label);
  return out; })()
