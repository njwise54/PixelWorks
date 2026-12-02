(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 40 && !(doc && doc.filePath); i++) await wait(100);
  const out = { opened: !!doc.filePath, name: doc.name, dpi: doc.dpi };
  const x = doc.layers[0].ctx; x.fillStyle = '#2244cc'; x.fillRect(0, 0, 300, 200); touch(doc.layers[0]); render(); pushHistory('涂蓝');
  out.dirtyBefore = isDirty(doc); out.pixelBefore = [...x.getImageData(10, 10, 1, 1).data].slice(0, 3).join();
  await revertDoc();
  const y = doc.layers[0].ctx;
  out.afterRevert = { pixel: [...y.getImageData(10, 10, 1, 1).data].slice(0, 3).join(), label: doc.hist.list[doc.hist.index].label, dirty: isDirty(doc), dpi: doc.dpi, docs: docs.length };
  undo(); out.undoRestoresBlue = [...doc.layers[0].ctx.getImageData(10, 10, 1, 1).data].slice(0, 3).join();
  // 系统字体
  await SystemFonts.load(); out.systemFonts = SystemFonts.count; out.fontSample = SystemFonts.options().slice(12, 17).map(o => o[0]);
  // 界面缩放
  const w0 = innerWidth; pfNative.setZoom(1.25); await wait(300); out.zoom = { before: w0, after: innerWidth }; pfNative.setZoom(1); await wait(200);
  return out;
})()
