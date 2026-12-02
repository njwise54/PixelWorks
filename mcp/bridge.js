'use strict';
/* =====================================================================
 * 像素工坊 MCP 桥接程序（stdio）
 * AI 客户端启动本程序，本程序通过本机加密钥的通道把工具调用转给正在运行的像素工坊。
 * 运行方式：PixelWorks.exe（设置 ELECTRON_RUN_AS_NODE=1）+ 本文件路径；也可以用任意 Node.js 运行。
 * 不依赖任何第三方库。
 * ===================================================================== */
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');
const TOOLS = require('./tools.js');

const VERSION = '2.7.1';
// 桥接程序装在 <用户数据目录>\mcp\ 下，优先用它所在的目录；否则用默认的 %APPDATA%\PixelWorks
const USER_DIR = process.env.PIXELWORKS_USER_DIR || process.env.PIXELFORGE_USER_DIR
  || (fs.existsSync(path.join(__dirname, '..', 'mcp.json')) ? path.resolve(__dirname, '..') : null)
  || path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'PixelWorks');
const ENDPOINT_FILE = path.join(USER_DIR, 'mcp-endpoint.json');
const CONFIG_FILE = path.join(USER_DIR, 'mcp.json');
const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];
const INSTRUCTIONS = [
  'PixelWorks (像素工坊, formerly PixelForge) is a Photoshop-like image editor running on the user\'s computer; these tools operate it directly and the user watches the result live.',
  'Coordinates are document pixels with the origin at the top-left.',
  'Start with get_document_info to learn the document size and layer ids. After visual changes, call get_screenshot to check your work before continuing.',
  'Every tool call is recorded in the undo history, so mistakes can be undone with the history tool.',
  'File paths must be absolute Windows paths. Files are never overwritten unless overwrite is true.',
].join(' ');

const log = (...a) => process.stderr.write('[pixelworks-mcp] ' + a.join(' ') + '\n');
const send = msg => process.stdout.write(JSON.stringify(msg) + '\n');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };

function request(ep, method, urlPath, body, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request({
      host: '127.0.0.1', port: ep.port, path: urlPath, method, timeout,
      headers: { authorization: 'Bearer ' + ep.token, 'content-type': 'application/json', ...(data ? { 'content-length': data.length } : {}) },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode !== 200) return reject(new Error(`像素工坊返回 ${res.statusCode}: ${text.slice(0, 300)}`));
        try { resolve(JSON.parse(text)); } catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('请求超时')));
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}
async function liveEndpoint() {
  const ep = readJson(ENDPOINT_FILE);
  if (!ep || !ep.port || !ep.token) return null;
  try { await request(ep, 'GET', '/status', null, 2500); return ep; } catch { return null; }
}
let launching = null;
async function ensureApp() {
  let ep = await liveEndpoint();
  if (ep) return ep;
  const cfg = readJson(CONFIG_FILE);
  if (!cfg || !cfg.enabled) throw new Error('像素工坊的「连接 AI」功能没有开启。请让用户打开像素工坊，在菜单「AI > 连接 AI」中打开开关，然后重试。');
  if (!launching) {
    launching = (async () => {
      const l = cfg.launch;
      if (l && l.command && fs.existsSync(l.command)) {
        const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
        log('正在启动像素工坊:', l.command);
        spawn(l.command, l.args || [], { detached: true, stdio: 'ignore', env, windowsHide: false }).unref();
      }
      for (let i = 0; i < 60; i++) { await sleep(500); const e = await liveEndpoint(); if (e) return e; }
      return null;
    })().finally(() => { setTimeout(() => { launching = null; }, 1000); });
  }
  ep = await launching;
  if (!ep) throw new Error('无法连接到像素工坊。请确认像素工坊已经打开，并且「AI > 连接 AI」开关已开启。');
  return ep;
}

async function callTool(name, args) {
  if (!TOOLS.some(t => t.name === name)) return { content: [{ type: 'text', text: `未知工具：${name}` }], isError: true };
  try {
    const ep = await ensureApp();
    const r = await request(ep, 'POST', '/call', { name, args: args || {} }, 300000);
    if (r.error) return { content: [{ type: 'text', text: r.error }], isError: true };
    const content = [];
    if (r.image) content.push({ type: 'image', data: r.image.data, mimeType: r.image.mimeType });
    content.push({ type: 'text', text: typeof r.text === 'string' ? r.text : JSON.stringify(r.text ?? r, null, 1) });
    return { content };
  } catch (err) {
    return { content: [{ type: 'text', text: String(err && err.message || err) }], isError: true };
  }
}

async function handle(msg) {
  const { id, method, params } = msg;
  const reply = result => { if (id !== undefined) send({ jsonrpc: '2.0', id, result }); };
  const fail = (code, message) => { if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code, message } }); };
  switch (method) {
    case 'initialize': {
      const want = params && params.protocolVersion;
      reply({ protocolVersion: SUPPORTED.includes(want) ? want : SUPPORTED[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'pixelworks', title: '像素工坊 PixelWorks', version: VERSION }, instructions: INSTRUCTIONS });
      return;
    }
    case 'notifications/initialized': case 'notifications/cancelled': return;
    case 'ping': reply({}); return;
    case 'tools/list': reply({ tools: TOOLS }); return;
    case 'tools/call': reply(await callTool(params && params.name, params && params.arguments)); return;
    case 'resources/list': reply({ resources: [] }); return;
    case 'prompts/list': reply({ prompts: [] }); return;
    default: if (id !== undefined) fail(-32601, `Method not found: ${method}`);
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
    (Array.isArray(msg) ? msg : [msg]).forEach(m => handle(m).catch(err => { log('error', err && err.stack || err); if (m.id !== undefined) send({ jsonrpc: '2.0', id: m.id, error: { code: -32603, message: String(err && err.message || err) } }); }));
  }
});
process.stdin.on('end', () => process.exit(0));
log(`PixelWorks MCP bridge ${VERSION} ready`);
