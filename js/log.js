'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · log.js — 出错记录与「复制问题报告」
 *  · 页面里未捕获的异常、未处理的 Promise 拒绝、console.error 都写进日志
 *    （桌面版写到 %APPDATA%\PixelWorks\logs\pixelworks.log，浏览器里只保存在内存）
 *  · 出错时提示一次（15 秒内不重复），告诉用户可以复制问题报告
 *  · 「帮助 > 复制问题报告」：版本、系统、当前文档概况 + 最近的日志，复制到剪贴板
 * 最先加载，这样后面的脚本出错也能记下来
 * ===================================================================== */
const ErrorLog = (() => {
  const N = window.pfNative || null;
  const recent = [];                        // 本次运行的最近 100 条，浏览器版的报告靠它
  const safe = x => { try { return JSON.stringify(x); } catch { return String(x); } };
  const fmt = args => args.map(x => x instanceof Error ? (x.stack || x.message) : (x && typeof x === 'object') ? safe(x) : String(x)).join(' ');
  function write(level, msg) {
    const line = `[${new Date().toISOString()}] [${level}] ${String(msg).slice(0, 8000)}`;
    recent.push(line); if (recent.length > 100) recent.shift();
    try { if (N && N.log) N.log(level, String(msg).slice(0, 8000)); } catch { /* ignore */ }
  }
  let lastNotice = 0;
  function notice() {
    const now = Date.now(); if (now - lastNotice < 15000) return; lastNotice = now;
    if (typeof toast === 'function') toast('程序出了点问题，已记录下来。可以用「帮助 > 复制问题报告」发给作者');
  }
  const origError = console.error.bind(console);
  console.error = (...a) => { origError(...a); write('error', fmt(a)); };
  addEventListener('error', e => {
    if (!e.error && !e.message) return;   // 图片等资源加载失败不算程序错误
    write('uncaught', (e.error && e.error.stack) || `${e.message} @ ${e.filename}:${e.lineno}:${e.colno}`); notice();
  });
  addEventListener('unhandledrejection', e => { const r = e.reason; write('rejection', (r && r.stack) || fmt([r])); notice(); });

  async function buildReport() {
    const lines = ['像素工坊 PixelWorks 问题报告', '生成时间：' + new Date().toLocaleString()];
    let sys = null, logTail = null;
    if (N && N.report) { try { ({ sys, logTail } = await N.report()); } catch (err) { lines.push('（读取日志失败：' + err.message + '）'); } }
    if (sys) lines.push(`版本：${sys.version}　Electron ${sys.electron} / Chromium ${sys.chrome}`, `系统：${sys.os}（${sys.arch}），内存 ${sys.memGB} GB，语言 ${sys.locale}`);
    else lines.push('运行环境：浏览器　' + navigator.userAgent);
    lines.push(`屏幕：${screen.width}×${screen.height} @${devicePixelRatio}x，窗口 ${innerWidth}×${innerHeight}`);
    try {
      if (typeof docs !== 'undefined' && typeof doc !== 'undefined' && doc) {
        lines.push(`打开的文档：${docs.length} 个；当前 ${doc.w}×${doc.h}，${doc.layers.length} 个图层，历史 ${doc.hist ? doc.hist.list.length : '?'} 步，工具：${state.tool}`);
      }
    } catch { /* ignore */ }
    lines.push('', '—— 最近的日志 ——', ...(logTail && logTail.length ? logTail : recent.length ? recent : ['（没有记录到错误）']));
    return lines.join('\n');
  }
  async function showReport() {
    const text = await buildReport();
    const btns = [{ label: '关闭', value: null }, { label: '复制到剪贴板', value: 'copy', primary: true }];
    if (N && N.openLogs) btns.unshift({ label: '打开日志文件夹', value: 'folder' });
    const v = await showDialog({
      title: '问题报告', wide: true, buttons: btns,
      html: `<p class="note">遇到问题时，把下面的内容复制后发给作者，并说明当时在做什么。报告里可能包含你电脑上的文件路径，不包含图片内容。</p>
             <textarea class="report-text" readonly spellcheck="false">${esc(text)}</textarea>`,
    });
    const btn = v && v._btn;     // showDialog 的自定义按钮返回 { _btn: 值 }
    if (btn === 'copy') navigator.clipboard.writeText(text).then(() => toast('问题报告已复制')).catch(() => toast('复制失败，请在对话框里手动选中复制'));
    if (btn === 'folder') N.openLogs();
  }
  return { write, showReport, buildReport };
})();
