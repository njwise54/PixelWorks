'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · i18n.js — 界面多语言（简体中文 / 繁體中文 / English）
 *
 * 代码里的中文保持不变：菜单、动作录制、滤镜查找都用中文名称做标识。
 * 这里只在「显示到屏幕上」的那一层替换文字：
 *   · 监听整个页面，文字节点和 title / placeholder / aria-label / alt 属性一出现就翻译
 *   · 先整句查表；查不到就按片段替换（最长的片段优先），处理拼接出来的句子
 *   · 繁体再按单字转换兜底；英文把全角标点换成半角
 * 用户自己起的名字（图层名、文档标签、最近文件）不翻译；新建时的默认名字用 I18N.name() 按当前语言生成。
 * 翻译表由 build/i18n/build.js 从 build/i18n/*.tsv 生成到 js/i18n-data.js。
 * ===================================================================== */
const I18N = (() => {
  const KEY = 'pixelworks.lang';
  const LANGS = [['zh-CN', '简体中文'], ['zh-TW', '繁體中文'], ['en', 'English']];
  const DATA = window.I18N_DATA || {};
  const HAN = /[㐀-鿿]/;
  const NAMES = {      // 新建图层、文档、路径时的默认名字
    图层: { 'zh-TW': '圖層', en: 'Layer' }, 组: { 'zh-TW': '群組', en: 'Group' }, 背景: { 'zh-TW': '背景', en: 'Background' },
    未命名: { 'zh-TW': '未命名', en: 'Untitled' }, 路径: { 'zh-TW': '路徑', en: 'Path' }, 形状: { 'zh-TW': '形狀', en: 'Shape' },
    矩形: { 'zh-TW': '矩形', en: 'Rectangle' }, 圆角矩形: { 'zh-TW': '圓角矩形', en: 'Rounded Rectangle' }, 椭圆: { 'zh-TW': '橢圓', en: 'Ellipse' },
    三角形: { 'zh-TW': '三角形', en: 'Triangle' }, 多边形: { 'zh-TW': '多邊形', en: 'Polygon' }, 星形: { 'zh-TW': '星形', en: 'Star' },
    心形: { 'zh-TW': '心形', en: 'Heart' }, 箭头: { 'zh-TW': '箭頭', en: 'Arrow' }, 直线: { 'zh-TW': '直線', en: 'Line' },
  };
  function detect() {
    let saved = null; try { saved = localStorage.getItem(KEY); } catch { /* ignore */ }
    if (LANGS.some(([c]) => c === saved)) return saved;
    // 升级上来的老用户（以前用过、界面一直是简体）保持简体，免得更新后界面突然变了；新装的才跟随系统语言
    try { if (localStorage.getItem('pixelforge.prefs')) return 'zh-CN'; } catch { /* ignore */ }
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'zh-CN';
    if (/^zh[-_](tw|hk|mo|hant)/i.test(nav)) return 'zh-TW';
    if (/^zh/i.test(nav)) return 'zh-CN';
    return 'en';
  }
  const lang = detect();
  const dict = lang === 'zh-CN' ? null : (DATA[lang] || null);
  const chars = lang === 'zh-TW' ? (DATA.twChars || {}) : null;
  let re = null;
  function pieceRegex() {
    if (!re) {
      // 英文里单字词条（上、中、红…）只整句匹配，避免把没翻译到的句子拆得七零八落
      const UNITS = new Set(['步', '个', '页', '秒']);   // 跟在数字后面的量词，英文里也要替换
      const keys = Object.keys(dict).filter(k => k.length > 1 || lang !== 'en' || UNITS.has(k)).sort((a, b) => b.length - a.length);
      re = new RegExp(keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    }
    return re;
  }
  const PUNCT = [[/：/g, ': '], [/，/g, ', '], [/；/g, '; '], [/。/g, '. '], [/、/g, ', '], [/（/g, ' ('], [/）/g, ') '], [/[「“]/g, '"'], [/[」”]/g, '"'], [/！/g, '! '], [/？/g, '? ']];
  const cache = new Map();
  function tr(s) {
    if (!dict || typeof s !== 'string' || !HAN.test(s)) return s;
    const hit = cache.get(s); if (hit !== undefined) return hit;
    const t = s.trim();
    let r;
    if (Object.prototype.hasOwnProperty.call(dict, t)) r = s.replace(t, '\u0001' + dict[t] + '\u0001');
    else {
      r = s.replace(pieceRegex(), m => '\u0001' + dict[m] + '\u0001');
      if (lang === 'en') {
        // 片段的两侧做了记号：两个英文片段直接挨着时补一个空格，其余记号去掉
        r = r.replace(/([A-Za-z0-9)\]…%])\u0001+([A-Za-z0-9(])/g, '$1 $2').replace(/\u0001/g, '');
        for (const [a, b] of PUNCT) r = r.replace(a, b);
        r = r.replace(/([A-Za-z]):(?=[^\s\\/\d])/g, '$1: ');   // "Saved:a.png" → "Saved: a.png"（C:\ 这样的路径不动）
        r = r.replace(/ {2,}/g, ' ').replace(/ ([,.;:!?)])/g, '$1').replace(/\( /g, '(').trim();
        if (/\s$/.test(s)) r += ' '; if (/^\s/.test(s)) r = ' ' + r;
      }
    }
    // 繁体兜底：只转换翻译表没覆盖到的部分（记号 \u0001 包住的是已翻译的片段）
    if (chars) r = r.split('\u0001').map((part, i) => (i % 2 ? part : part.replace(/[㐀-鿿]/g, c => chars[c] || c))).join('');
    r = r.replace(/\u0001/g, '');
    if (cache.size > 5000) cache.clear();
    cache.set(s, r);
    return r;
  }
  const name = zh => (NAMES[zh] && NAMES[zh][lang]) || zh;

  /* ---------------------------------------------------------------- 页面翻译 */
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const SKIP = '.lname, .tname, [data-i18n-skip], textarea, script, style, title';
  const mine = new WeakMap();      // 节点 → 我们最后写入的值，避免自己触发自己
  const NATIVE = new Set(LANGS.map(l => l[1]));
  function skipped(el) { return !el || !!el.closest(SKIP); }
  function trText(node) {
    const v = node.nodeValue;
    if (!v || !HAN.test(v) || mine.get(node) === v || skipped(node.parentElement)) return;
    if (/^\d+\. /.test(v) || NATIVE.has(v.trim())) return;   // 「最近打开的文件」里的文件名；语言菜单里的语言名
    const r = tr(v);
    if (r !== v) { mine.set(node, r); node.nodeValue = r; }
  }
  const mineAttr = new WeakMap();  // 元素 → { 属性: 我们写入的值 }
  function trAttrs(el) {
    if (skipped(el)) return;
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v || !HAN.test(v)) continue;
      const done = mineAttr.get(el);
      if (done && done[a] === v) continue;
      const r = tr(v);
      if (r !== v) { mineAttr.set(el, { ...(done || {}), [a]: r }); el.setAttribute(a, r); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) { trText(root); return; }
    if (root.nodeType !== 1) return;
    trAttrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) trText(n); else trAttrs(n); }
  }
  function start() {
    if (!dict) return;
    document.documentElement.lang = lang === 'en' ? 'en' : lang;
    walk(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'childList') m.addedNodes.forEach(walk);
        else if (m.type === 'characterData') trText(m.target);
        else if (m.type === 'attributes') trAttrs(m.target);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  /* ---------------------------------------------------------------- 切换语言 */
  async function set(code) {
    if (code === lang) return;
    try { localStorage.setItem(KEY, code); } catch { /* ignore */ }
    const dirty = typeof docs !== 'undefined' && docs.some(d => isDirty(d));
    const target = { 'zh-CN': '界面语言已切换为简体中文。', 'zh-TW': '介面語言已切換為繁體中文。', en: 'The interface language has been set to English.' }[code];
    const v = await showDialog({
      title: '语言 / Language',
      buttons: dirty ? [{ label: '确定', value: null, primary: true }] : [{ label: '稍后', value: null }, { label: '立即重新载入界面', value: 'reload', primary: true }],
      html: `<p class="note" data-i18n-skip>${target}</p><p class="note">${dirty ? '有未存储的文档，请先存储，然后重新启动程序，新语言就会生效。' : '重新载入后生效，当前打开的文档会被关闭。'}</p>`,
    });
    if (v && v._btn === 'reload') location.reload();
  }
  const menuItems = () => LANGS.map(([code, label]) => [label, '', () => set(code), { check: () => lang === code }]);

  return { lang, tr, name, start, set, menuItems, LANGS };
})();
const tr = I18N.tr;
