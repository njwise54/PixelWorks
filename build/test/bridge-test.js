const { spawn } = require('child_process');
const [exe, br] = process.argv.slice(2);
const p = spawn(exe, [br], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
let buf = '';
p.stdout.on('data', d => { buf += d; const lines = buf.split('\n'); buf = lines.pop();
  for (const l of lines) { if (!l.trim()) continue; const o = JSON.parse(l);
    if (o.id === 1) { console.log('init', o.result.serverInfo.name, o.result.serverInfo.title, o.result.serverInfo.version);
      p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n'); }
    if (o.id === 2) { console.log('tools', o.result.tools.length); p.kill(); } } });
p.stderr.on('data', d => process.stderr.write(d));
p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }) + '\n');
setTimeout(() => { console.log('timeout'); p.kill(); }, 15000);
