// README 截图与演示动图生成器（不改程序本身）
// 用法（在项目根目录）：node_modules\electron\dist\electron.exe build\screenshots\main.js
//   可选 --script=<演示脚本>（默认 demo.js）  --out=<输出目录>（默认 docs/images）
// 原理：用全新的临时用户数据启动像素工坊（简体中文、固定面板布局），执行演示脚本；
//       脚本通过改页面标题发指令：SHOT 截图、FRAME 录一帧、GIF 合成动图、DRAG 模拟真实鼠标拖动
const { app, BrowserWindow, screen } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const PROJ = path.resolve(__dirname, '..', '..');
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const SCRIPT = arg('script') || path.join(__dirname, 'demo.js'), OUT = arg('out') || path.join(PROJ, 'docs', 'images');
fs.mkdirSync(OUT, { recursive: true });
const PROFILE = path.join(os.tmpdir(), 'pixelworks-screenshots-profile');
fs.rmSync(PROFILE, { recursive: true, force: true });
app.setPath('userData', PROFILE);
const { encodeGif } = require('./gif.js');
const log = (...a) => console.log(...a);

let frames = [];
app.on('browser-window-created', (e, win) => {
  const wc = win.webContents;
  wc.on('console-message', ev => { if (ev.level === 'error') log('console', ev.message); });
  wc.on('page-title-updated', async (ev, title) => {
    const m = /^@@(\w+)\|([^|]*)\|([^|]*)\|\d+$/.exec(title); if (!m) return;
    const [, cmd, a1, a2] = m;
    try {
      if (cmd === 'DRAG') {   // 真实鼠标：a1 = 起点 "x,y"，a2 = 终点 "x,y"（逻辑像素）
        const [x0, y0] = a1.split(',').map(Number), [x1, y1] = (a2 || a1).split(',').map(Number);
        wc.sendInputEvent({ type: 'mouseMove', x: x0, y: y0 });
        wc.sendInputEvent({ type: 'mouseDown', x: x0, y: y0, button: 'left', clickCount: 1 });
        for (let i = 1; i <= 8; i++) { await new Promise(r => setTimeout(r, 16)); wc.sendInputEvent({ type: 'mouseMove', x: Math.round(x0 + (x1 - x0) * i / 8), y: Math.round(y0 + (y1 - y0) * i / 8), button: 'left' }); }
        wc.sendInputEvent({ type: 'mouseUp', x: x1, y: y1, button: 'left', clickCount: 1 });
      } else if (cmd === 'SHOT' || cmd === 'FRAME') {
        const opt = a2 ? JSON.parse(a2) : {};
        let img = await wc.capturePage(opt.rect);
        if (cmd === 'SHOT') fs.writeFileSync(path.join(OUT, a1 + '.png'), img.toPNG());
        else {
          const { width } = img.getSize(), want = opt.w || width;
          if (width !== want) img = img.resize({ width: want, quality: 'best' });
          const s = img.getSize(); frames.push({ w: s.width, h: s.height, bgra: Buffer.from(img.toBitmap()), delay: +a1 });
        }
      } else if (cmd === 'GIF') {
        fs.writeFileSync(path.join(OUT, a1 + '.gif'), encodeGif(frames)); log('gif', a1, frames.length, 'frames'); frames = [];
      } else if (cmd === 'INFO') log('info', a1);
    } catch (err) { log('ERR', cmd, err.stack || err); }
    wc.executeJavaScript('window.__shotDone && window.__shotDone()');
  });
  let ran = false;
  wc.on('did-finish-load', async () => {
    const lang = await wc.executeJavaScript('localStorage.getItem("pixelworks.lang")');
    if (lang !== 'zh-CN') {
      await wc.executeJavaScript(`localStorage.setItem("pixelworks.lang","zh-CN");
        (()=>{const all=[...document.querySelectorAll('.ppage')].map(p=>p.dataset.page);
        const A=['layers','channels','paths'], B=['history','actions'], C=['props','navigator','info'], D=all.filter(p=>![...A,...B,...C].includes(p));
        const g=(id,pages,active,h,hidden)=>({id,pages:pages.filter(p=>all.includes(p)),active,collapsed:false,hidden:!!hidden,h,float:null});
        localStorage.setItem('pixelforge.dock',JSON.stringify({v:1,groups:[g('pgA',C,'props',192),g('pgB',A,'layers',null),g('pgC',B,'history',150),g('pgD',D,D[0],null,true)]}));
        return all.join(',');})()`).then(x => log('pages', x));
      wc.reload(); return;
    }
    if (ran) return; ran = true;
    win.setBounds({ x: 0, y: 0, width: 1296, height: 760 }); win.setContentSize(1280, 720);
    win.setIgnoreMouseEvents(true);   // 真实鼠标穿透窗口，不干扰演示；脚本里的 sendInputEvent 不受影响
    await new Promise(r => setTimeout(r, 600));
    log('scale', screen.getPrimaryDisplay().scaleFactor, JSON.stringify(win.getContentBounds()));
    try {
      const helper = `window.__n=0;window.__cmd=(c,a1='',a2='')=>new Promise(r=>{window.__shotDone=r;requestAnimationFrame(()=>requestAnimationFrame(()=>{document.title='@@'+c+'|'+a1+'|'+a2+'|'+(++window.__n);}));});0;`;
      await wc.executeJavaScript(helper);
      const res = await wc.executeJavaScript(fs.readFileSync(SCRIPT, 'utf8'), true);
      log('RESULT', JSON.stringify(res));
    } catch (err) { log('SCRIPT_ERROR', err.stack || err); }
    app.exit(0);
  });
});
require(PROJ + '/main.js');
