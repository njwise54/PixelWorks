(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(500);
  newDocument(200, 100, '#ff0000'); render();
  const m = makeCanvas(200, 100); m.getContext('2d').fillRect(0, 0, 100, 100); doc.savedSels.push({ name: 'Alpha 1', mask: m });
  const out = { pages: ['channels', 'props'].every(p => Dock.PAGE_TITLES[p]) };
  loadChannelSel('r'); out.redSel = doc.sel && doc.sel.bounds;
  loadChannelSel('g'); out.greenSel = doc.sel && doc.sel.bounds;
  selectChannel('b'); out.filter = comp.style.filter.includes('chFilter'); selectChannel('rgb');
  const json = serializeProject(); await loadProject(json, 'ch-test.pfp'); out.reloaded = doc.savedSels.map(s => s.name);
  return out; })()
