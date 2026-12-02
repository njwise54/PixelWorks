// 预加载脚本：只暴露受限的文件接口给页面（页面本身无法直接访问 Node / ipcRenderer）
const { contextBridge, ipcRenderer, webUtils, webFrame } = require('electron');

contextBridge.exposeInMainWorld('pfNative', {
  saveDialog: opts => ipcRenderer.invoke('pf:saveDialog', opts),
  openDialog: opts => ipcRenderer.invoke('pf:openDialog', opts),
  folderDialog: () => ipcRenderer.invoke('pf:folderDialog'),
  readFile: p => ipcRenderer.invoke('pf:readFile', p),
  writeFile: (p, data) => ipcRenderer.invoke('pf:writeFile', p, data),
  recentGet: () => ipcRenderer.invoke('pf:recentGet'),
  recentAdd: p => ipcRenderer.invoke('pf:recentAdd', p),
  recentClear: () => ipcRenderer.invoke('pf:recentClear'),
  showInFolder: p => ipcRenderer.invoke('pf:showInFolder', p),
  launchFiles: () => ipcRenderer.invoke('pf:launchFiles'),
  autosaveInit: id => ipcRenderer.invoke('pf:autosaveInit', id),
  autosaveWrite: (key, text) => ipcRenderer.invoke('pf:autosaveWrite', key, text),
  autosaveDelete: key => ipcRenderer.invoke('pf:autosaveDelete', key),
  autosaveRemove: p => ipcRenderer.invoke('pf:autosaveRemove', p),
  onOpenFiles: cb => ipcRenderer.on('pf:openFiles', (e, paths) => cb(paths)),
  // 出错日志与问题报告
  log: (level, msg) => ipcRenderer.send('pf:log', String(level), String(msg)),
  report: () => ipcRenderer.invoke('pf:report'),
  openLogs: () => ipcRenderer.invoke('pf:openLogs'),
  setZoom: f => webFrame.setZoomFactor(Math.max(0.5, Math.min(3, +f || 1))),
  // AI 接入（MCP）
  mcp: {
    status: () => ipcRenderer.invoke('mcp:status'),
    setEnabled: on => ipcRenderer.invoke('mcp:setEnabled', on),
    install: id => ipcRenderer.invoke('mcp:install', id),
    uninstall: id => ipcRenderer.invoke('mcp:uninstall', id),
    onActivity: cb => ipcRenderer.on('mcp:activity', (e, item) => cb(item)),
    onCall: handler => {
      ipcRenderer.on('mcp:call', async (e, { id, name, args }) => {
        let result;
        try { result = await handler(name, args); } catch (err) { result = { error: String((err && err.message) || err) }; }
        ipcRenderer.send('mcp:result', { id, result });
      });
      ipcRenderer.send('mcp:ready');
    },
  },
  // 拖放进来的文件：取得真实路径并授权读取
  pathForFile: async file => {
    let p = null;
    try { p = webUtils.getPathForFile(file); } catch { p = null; }
    if (p) await ipcRenderer.invoke('pf:allow', p);
    return p || null;
  },
});
