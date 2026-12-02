const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');

/* 改名迁移：旧版 PixelForge 的设置、最近文件、自动保存、AI 开关都在 %APPDATA%\PixelForge 里，首次启动时搬到新目录 */
(function migrateLegacyUserData() {
  try {
    const dir = app.getPath('userData');
    const legacy = path.join(app.getPath('appData'), 'PixelForge');
    if (fs.existsSync(dir) || !fs.existsSync(legacy)) return;
    try { fs.renameSync(legacy, dir); } catch { fs.cpSync(legacy, dir, { recursive: true }); }
  } catch (err) { console.error('迁移旧数据失败', err); }
})();

let win = null;
let sessionId = null;
const allowed = new Set();          // 渲染进程可读写的路径：来自对话框、最近文件、拖放、命令行、AI 调用
const allowedDirs = new Set();      // 批量导出时用户选定的文件夹
const userDir = () => app.getPath('userData');
const recentFile = () => path.join(userDir(), 'recent.json');
const autosaveDir = () => path.join(userDir(), 'autosave');
const norm = p => path.resolve(String(p));
const allow = p => { allowed.add(norm(p)); return p; };
const isAllowed = p => {
  const n = norm(p);
  if (allowed.has(n)) return true;
  for (const d of allowedDirs) if (path.dirname(n) === d) return true;
  return false;
};
const SELFTEST = process.argv.some(a => a.startsWith('--selftest='));

/* ---------------------------------------------------------------- 单实例 */
const PRIMARY = !(app.isPackaged && !SELFTEST && !app.requestSingleInstanceLock());
if (!PRIMARY) app.quit();
else {
  app.on('second-instance', (e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const files = fileArgs(argv.slice(1));
    if (files.length) win.webContents.send('pf:openFiles', files.map(allow));
  });
}
function fileArgs(list) {
  return list.filter(a => !a.startsWith('-') && /\.(pfp|psd|png|jpe?g|webp|gif|bmp|avif)$/i.test(a) && fs.existsSync(a)).map(a => path.resolve(a));
}

/* ---------------------------------------------------------------- 出错日志 */
const logDir = () => path.join(userDir(), 'logs');
const logFile = () => path.join(logDir(), 'pixelworks.log');
function writeLog(level, msg) {
  try {
    fs.mkdirSync(logDir(), { recursive: true });
    const f = logFile();
    try { if (fs.statSync(f).size > 1024 * 1024) fs.renameSync(f, f + '.old'); } catch { /* 还没有日志 */ }
    fs.appendFileSync(f, `[${new Date().toISOString()}] [${level}] ${String(msg).slice(0, 8000)}\n`);
  } catch { /* 日志写不进去也不能影响程序 */ }
}
process.on('uncaughtException', err => writeLog('main', (err && err.stack) || err));
process.on('unhandledRejection', err => writeLog('main', (err && err.stack) || err));
ipcMain.on('pf:log', (e, level, msg) => writeLog(String(level).slice(0, 20), msg));
ipcMain.handle('pf:report', () => {
  let logTail = [];
  try { logTail = fs.readFileSync(logFile(), 'utf8').trimEnd().split('\n').slice(-150); } catch { /* 没有日志 */ }
  return {
    logTail,
    sys: {
      version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome,
      os: `${os.type()} ${os.release()}`, arch: process.arch, memGB: Math.round(os.totalmem() / 1073741824), locale: app.getLocale(),
    },
  };
});
ipcMain.handle('pf:openLogs', () => { fs.mkdirSync(logDir(), { recursive: true }); return shell.openPath(logDir()); });
app.on('child-process-gone', (e, d) => { if (d.reason !== 'clean-exit') writeLog('crash', `子进程退出：${d.type} ${d.reason} (${d.exitCode})`); });

/* ---------------------------------------------------------------- 文件 */
function readRecent() {
  try { return JSON.parse(fs.readFileSync(recentFile(), 'utf8')).filter(p => typeof p === 'string' && fs.existsSync(p)); }
  catch { return []; }
}
function writeRecent(list) {
  fs.mkdirSync(userDir(), { recursive: true });
  fs.writeFileSync(recentFile(), JSON.stringify(list.slice(0, 12)));
}
async function atomicWrite(p, data) {
  const tmp = p + '.pf-tmp';
  await fs.promises.writeFile(tmp, typeof data === 'string' ? data : Buffer.from(data));
  await fs.promises.rename(tmp, p);
}
const autosavePath = key => path.join(autosaveDir(), `${sessionId}-${String(key).replace(/[^\w-]/g, '')}.pfp`);
function cleanupSessionAutosaves() {
  if (!sessionId) return;
  try { for (const f of fs.readdirSync(autosaveDir())) if (f.startsWith(sessionId + '-')) fs.unlinkSync(path.join(autosaveDir(), f)); } catch { /* ignore */ }
}

ipcMain.handle('pf:saveDialog', async (e, { defaultPath, filters } = {}) => {
  const r = await dialog.showSaveDialog(win, { defaultPath, filters });
  return r.canceled || !r.filePath ? null : allow(r.filePath);
});
ipcMain.handle('pf:openDialog', async (e, { filters, multi } = {}) => {
  const r = await dialog.showOpenDialog(win, { filters, properties: ['openFile', ...(multi ? ['multiSelections'] : [])] });
  return r.canceled ? [] : r.filePaths.map(allow);
});
ipcMain.handle('pf:folderDialog', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  allowedDirs.add(norm(r.filePaths[0]));
  return r.filePaths[0];
});
ipcMain.handle('pf:readFile', async (e, p) => {
  if (!isAllowed(p)) throw new Error('路径未授权');
  const buf = await fs.promises.readFile(p);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
});
ipcMain.handle('pf:writeFile', async (e, p, data) => {
  if (!isAllowed(p)) throw new Error('路径未授权');
  await atomicWrite(p, data);
  return true;
});
ipcMain.handle('pf:allow', (e, p) => (p && fs.existsSync(p) ? allow(p) : null));
ipcMain.handle('pf:recentGet', () => readRecent().map(allow));
ipcMain.handle('pf:recentAdd', (e, p) => {
  if (!isAllowed(p)) return readRecent();
  const list = [p, ...readRecent().filter(x => norm(x) !== norm(p))];
  writeRecent(list);
  return list.slice(0, 12);
});
ipcMain.handle('pf:recentClear', () => { writeRecent([]); return []; });
ipcMain.handle('pf:showInFolder', (e, p) => { if (isAllowed(p) || allowedDirs.has(norm(p))) shell.showItemInFolder(p); });
ipcMain.handle('pf:launchFiles', () => fileArgs(process.argv.slice(app.isPackaged ? 1 : 2)).map(allow));

ipcMain.handle('pf:autosaveInit', (e, id) => {
  sessionId = String(id).replace(/[^\w]/g, '');
  fs.mkdirSync(autosaveDir(), { recursive: true });
  return fs.readdirSync(autosaveDir()).filter(f => f.endsWith('.pfp') && !f.startsWith(sessionId + '-')).map(f => allow(path.join(autosaveDir(), f)));
});
ipcMain.handle('pf:autosaveWrite', async (e, key, text) => { if (!sessionId) return false; await atomicWrite(autosavePath(key), text); return true; });
ipcMain.handle('pf:autosaveDelete', async (e, key) => { try { await fs.promises.unlink(autosavePath(key)); } catch { /* ignore */ } return true; });
ipcMain.handle('pf:autosaveRemove', async (e, p) => {
  if (path.dirname(norm(p)) !== norm(autosaveDir())) return false;
  try { await fs.promises.unlink(p); } catch { /* ignore */ }
  return true;
});

/* =====================================================================
 * MCP：让 AI 通过本机通道操作像素工坊
 * ===================================================================== */
const MCP_KEY = 'pixelworks', LEGACY_MCP_KEY = 'pixelforge';
const mcpCfgFile = () => path.join(userDir(), 'mcp.json');
const endpointFile = () => path.join(userDir(), 'mcp-endpoint.json');
const bridgeDir = () => path.join(userDir(), 'mcp');
const bridgePath = () => path.join(bridgeDir(), 'bridge.js');
let mcpServer = null, mcpPort = 0, mcpToken = '', callSeq = 0;
const pending = new Map();
const mcpRecent = [];

function readMcpCfg() { try { return { enabled: false, ...JSON.parse(fs.readFileSync(mcpCfgFile(), 'utf8').replace(/^﻿/, '')) }; } catch { return { enabled: false }; } }
function launchSpec() { return { command: process.execPath, args: app.isPackaged ? [] : [app.getAppPath()] }; }
function writeMcpCfg(cfg) {
  fs.mkdirSync(userDir(), { recursive: true });
  fs.writeFileSync(mcpCfgFile(), JSON.stringify({ ...cfg, launch: launchSpec() }, null, 2));
}
function installBridgeFiles() {
  fs.mkdirSync(bridgeDir(), { recursive: true });
  for (const f of ['bridge.js', 'tools.js']) fs.writeFileSync(path.join(bridgeDir(), f), fs.readFileSync(path.join(__dirname, 'mcp', f)));
}

const READ_EXT = /\.(pfp|psd|png|jpe?g|webp|gif|bmp|avif)$/i;
const WRITE_EXT = /\.(pfp|psd|png|jpe?g|webp|pdf|ico|svg)$/i;
function checkPath(p, mode, overwrite) {
  if (typeof p !== 'string' || !p.trim()) throw new Error('缺少文件路径');
  if (!path.isAbsolute(p)) throw new Error(`路径必须是完整的绝对路径，例如 C:\\Users\\${os.userInfo().username}\\Pictures\\a.png。收到的是：${p}`);
  const n = norm(p);
  if (mode === 'read') {
    if (!READ_EXT.test(n)) throw new Error('只能打开 png、jpg、webp、gif、bmp、avif、psd、pfp 文件');
    if (!fs.existsSync(n)) throw new Error('文件不存在：' + n);
  } else {
    if (!WRITE_EXT.test(n)) throw new Error('只能存储为 pfp、psd、png、jpg、webp、pdf、ico、svg 文件');
    if (!fs.existsSync(path.dirname(n))) throw new Error('文件夹不存在：' + path.dirname(n));
    if (fs.existsSync(n) && !overwrite) throw new Error(`文件已存在：${n}。如果确定要覆盖，请传 overwrite: true。`);
  }
  allow(n);
  return n;
}
function listImageFiles(folder) {
  if (typeof folder !== 'string' || !path.isAbsolute(folder)) throw new Error('folder 必须是完整的绝对路径');
  const dir = norm(folder);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error('文件夹不存在：' + dir);
  const files = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isFile() && READ_EXT.test(d.name)).slice(0, 1000)
    .map(d => { const p = path.join(dir, d.name); return { name: d.name, path: p, size_kb: Math.round(fs.statSync(p).size / 1024) }; });
  return { text: JSON.stringify({ folder: dir, count: files.length, files }, null, 1) };
}
function prepareArgs(name, args) {
  const a = { ...(args || {}) };
  if (name === 'open_file' || name === 'place_image') a.path = checkPath(a.path, 'read');
  if (name === 'export_image') a.path = checkPath(a.path, 'write', !!a.overwrite);
  if (name === 'save_document' && a.path) {
    if (!/\.(pfp|psd)$/i.test(a.path)) throw new Error('save_document 只能存为 .pfp 或 .psd；导出图片请用 export_image');
    a.path = checkPath(a.path, 'write', !!a.overwrite);
  }
  return a;
}
/* 页面加载完成并注册好处理函数后才转发调用，否则消息会丢失 */
let rendererReady = false;
const readyWaiters = [];
ipcMain.on('mcp:ready', () => { rendererReady = true; while (readyWaiters.length) readyWaiters.shift()(); });
function waitRendererReady(ms = 30000) {
  if (rendererReady) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('像素工坊还在启动中，请稍后重试')), ms);
    readyWaiters.push(() => { clearTimeout(t); resolve(); });
  });
}
async function callRenderer(name, args) {
  await waitRendererReady();
  return new Promise((resolve, reject) => {
    if (!win || win.isDestroyed()) return reject(new Error('像素工坊窗口没有打开'));
    const id = ++callSeq;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('操作超时（超过 5 分钟）')); }, 300000);
    pending.set(id, { resolve, reject, timer });
    win.webContents.send('mcp:call', { id, name, args });
  });
}
ipcMain.on('mcp:result', (e, { id, result }) => {
  const p = pending.get(id); if (!p) return;
  pending.delete(id); clearTimeout(p.timer); p.resolve(result);
});
async function handleCall(name, args) {
  const t0 = Date.now();
  let result;
  try {
    if (name === 'list_image_files') result = listImageFiles((args || {}).folder);
    else result = await callRenderer(name, prepareArgs(name, args));
  } catch (err) { result = { error: String(err && err.message || err) }; }
  mcpRecent.push({ time: Date.now(), tool: name, ok: !result.error, ms: Date.now() - t0, error: result.error || null });
  if (mcpRecent.length > 100) mcpRecent.shift();
  if (win && !win.isDestroyed()) win.webContents.send('mcp:activity', mcpRecent[mcpRecent.length - 1]);
  return result;
}
function readBody(req, limit = 50 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('请求过大')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function startMcpServer() {
  if (mcpServer) return Promise.resolve();
  installBridgeFiles();
  mcpToken = crypto.randomBytes(24).toString('hex');
  mcpServer = http.createServer(async (req, res) => {
    const json = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
    const host = String(req.headers.host || '');
    const auth = Buffer.from(String(req.headers.authorization || ''));
    const want = Buffer.from('Bearer ' + mcpToken);
    const remote = req.socket.remoteAddress || '';
    if (!/^(::ffff:)?127\.0\.0\.1$|^::1$/.test(remote)) return json(403, { error: 'forbidden' });
    if (host !== `127.0.0.1:${mcpPort}` && host !== `localhost:${mcpPort}`) return json(403, { error: 'bad host' });
    if (auth.length !== want.length || !crypto.timingSafeEqual(auth, want)) return json(401, { error: 'unauthorized' });
    try {
      if (req.method === 'GET' && req.url === '/status') return json(200, { ok: true, app: 'PixelWorks', version: app.getVersion(), window: !!win && !win.isDestroyed() });
      if (req.method === 'POST' && req.url === '/call') {
        const { name, args } = JSON.parse(await readBody(req) || '{}');
        return json(200, await handleCall(String(name || ''), args));
      }
      json(404, { error: 'not found' });
    } catch (err) { json(500, { error: String(err && err.message || err) }); }
  });
  return new Promise(resolve => {
    mcpServer.listen(0, '127.0.0.1', () => {
      mcpPort = mcpServer.address().port;
      fs.writeFileSync(endpointFile(), JSON.stringify({ port: mcpPort, token: mcpToken, pid: process.pid, version: app.getVersion() }), { mode: 0o600 });
      resolve();
    });
  });
}
function stopMcpServer() {
  if (mcpServer) { mcpServer.close(); mcpServer = null; mcpPort = 0; }
  try {
    const ep = JSON.parse(fs.readFileSync(endpointFile(), 'utf8'));
    if (ep.pid === process.pid) fs.unlinkSync(endpointFile());
  } catch { /* ignore */ }
}

/* AI 客户端配置（PF_TEST_* 仅供开发自测，打包后忽略） */
const testEnv = k => (!app.isPackaged && process.env['PF_TEST_' + k]) || null;
const ENV = {
  get appdata() { return testEnv('APPDATA') || process.env.APPDATA || ''; },
  get local() { return testEnv('LOCALAPPDATA') || process.env.LOCALAPPDATA || ''; },
  get home() { return testEnv('HOME') || os.homedir(); },
};
function serverEntry(style) {
  const e = { command: process.execPath, args: [bridgePath()], env: { ELECTRON_RUN_AS_NODE: '1' } };
  return style === 'vscode' ? { type: 'stdio', ...e } : e;
}
function claudeDirs() {
  const out = [], appdata = ENV.appdata, local = ENV.local;
  if (appdata) out.push(path.join(appdata, 'Claude'));
  try {
    const pk = path.join(local, 'Packages');
    for (const d of fs.readdirSync(pk)) if (/^(AnthropicPBC\.)?Claude_/i.test(d)) out.push(path.join(pk, d, 'LocalCache', 'Roaming', 'Claude'));
  } catch { /* ignore */ }
  return out;
}
const CLIENTS = [
  { id: 'claude', name: 'Claude 桌面版', key: 'mcpServers', files: () => claudeDirs().filter(d => fs.existsSync(d)).map(d => path.join(d, 'claude_desktop_config.json')), detect: () => claudeDirs().some(d => fs.existsSync(d)), restart: '完全退出 Claude（托盘图标右键退出）后重新打开' },
  { id: 'cursor', name: 'Cursor', key: 'mcpServers', files: () => [path.join(ENV.home, '.cursor', 'mcp.json')], detect: () => fs.existsSync(path.join(ENV.home, '.cursor')), restart: '在 Cursor 设置的 MCP 页面中启用 pixelworks，或重启 Cursor' },
  { id: 'windsurf', name: 'Windsurf', key: 'mcpServers', files: () => [path.join(ENV.home, '.codeium', 'windsurf', 'mcp_config.json')], detect: () => fs.existsSync(path.join(ENV.home, '.codeium', 'windsurf')), restart: '在 Windsurf 的 MCP 设置中刷新，或重启 Windsurf' },
  { id: 'vscode', name: 'VS Code（Copilot）', key: 'servers', style: 'vscode', files: () => [path.join(ENV.appdata, 'Code', 'User', 'mcp.json')], detect: () => fs.existsSync(path.join(ENV.appdata, 'Code', 'User')), restart: '在 VS Code 的 Copilot 智能体模式中刷新工具列表，或重启 VS Code' },
];
function readJsonFile(f) {
  if (!fs.existsSync(f)) return {};
  const raw = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
  if (!raw.trim()) return {};
  return JSON.parse(raw);
}
function clientStatus(c) {
  const files = c.files();
  let installed = false, outdated = false;
  for (const f of files) {
    try {
      const servers = readJsonFile(f)[c.key] || {};
      const entry = servers[MCP_KEY];
      if (entry) { installed = true; if (entry.command !== process.execPath || !(entry.args || []).includes(bridgePath())) outdated = true; }
      if (servers[LEGACY_MCP_KEY]) { installed = true; outdated = true; }   // 旧名称 pixelforge 的配置，重新一键连接即可更新
    } catch { /* ignore */ }
  }
  return { id: c.id, name: c.name, detected: c.detect(), installed, outdated, files, restart: c.restart };
}
function installClient(id, remove = false) {
  const c = CLIENTS.find(x => x.id === id);
  if (!c) throw new Error('未知的客户端');
  if (!remove && !c.detect()) throw new Error(`没有检测到 ${c.name}，请先安装并打开一次`);
  const files = c.files();
  if (!files.length) throw new Error(`没有找到 ${c.name} 的配置文件夹，请确认已安装并至少打开过一次`);
  installBridgeFiles();
  for (const f of files) {
    let obj;
    try { obj = readJsonFile(f); } catch (err) { throw new Error(`${f} 不是有效的 JSON，为避免损坏没有修改它：${err.message}`); }
    if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak-pixelworks');
    obj[c.key] = obj[c.key] || {};
    delete obj[c.key][LEGACY_MCP_KEY];
    if (remove) delete obj[c.key][MCP_KEY]; else obj[c.key][MCP_KEY] = serverEntry(c.style);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(obj, null, 2));
  }
  return { ok: true, files, restart: c.restart };
}
function snippets() {
  const exe = process.execPath, br = bridgePath();
  return {
    json: JSON.stringify({ mcpServers: { [MCP_KEY]: serverEntry() } }, null, 2),
    claudeCode: `claude mcp add ${MCP_KEY} --scope user -e ELECTRON_RUN_AS_NODE=1 -- "${exe}" "${br}"`,
    command: exe, args: [br], env: 'ELECTRON_RUN_AS_NODE=1',
  };
}
ipcMain.handle('mcp:status', () => {
  const cfg = readMcpCfg();
  return { enabled: !!cfg.enabled, running: !!mcpServer, port: mcpPort, clients: CLIENTS.map(clientStatus), snippets: snippets(), recent: mcpRecent.slice(-30) };
});
ipcMain.handle('mcp:setEnabled', async (e, on) => {
  writeMcpCfg({ ...readMcpCfg(), enabled: !!on });
  if (on) await startMcpServer(); else stopMcpServer();
  return { enabled: !!on, running: !!mcpServer, port: mcpPort };
});
ipcMain.handle('mcp:install', (e, id) => installClient(id, false));
ipcMain.handle('mcp:uninstall', (e, id) => installClient(id, true));

/* ---------------------------------------------------------------- 窗口 */
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, backgroundColor: '#1e1e1e', title: '像素工坊',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
    if (input.type === 'keyDown' && input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  });
  win.on('closed', () => { win = null; rendererReady = false; });
  win.webContents.on('render-process-gone', (e, d) => writeLog('crash', `页面进程退出：${d.reason} (${d.exitCode})`));
  win.on('unresponsive', () => writeLog('hang', '窗口无响应'));
  win.on('responsive', () => writeLog('hang', '窗口恢复响应'));
  win.webContents.on('did-start-loading', () => { rendererReady = false; });
  // 开发自测：electron . --selftest=<脚本>，在页面中执行脚本并打印结果（仅未打包时可用）
  const st = process.argv.find(a => a.startsWith('--selftest='));
  if (st && !app.isPackaged) {
    win.webContents.once('did-finish-load', async () => {
      try {
        const code = fs.readFileSync(st.slice(11), 'utf8');
        const res = await win.webContents.executeJavaScript(code, true);
        console.log('SELFTEST_RESULT ' + JSON.stringify(res));
        const pp = process.argv.find(a => a.startsWith('--selftest-print='));
        if (pp) fs.writeFileSync(pp.slice(17), await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true }));
      } catch (err) { console.log('SELFTEST_ERROR ' + (err && err.stack || err)); }
      cleanupSessionAutosaves();
      app.exit(0);
    });
  }
}

app.whenReady().then(async () => {
  if (!PRIMARY) return;
  writeLog('info', `启动 v${app.getVersion()}`);
  createWindow();
  const cfg = readMcpCfg();
  if (cfg.enabled && !SELFTEST) {
    try { writeMcpCfg(cfg); await startMcpServer(); } catch (err) { console.error('MCP 启动失败', err); }
  }
});
app.on('window-all-closed', () => { cleanupSessionAutosaves(); stopMcpServer(); app.quit(); });
app.on('will-quit', stopMcpServer);
