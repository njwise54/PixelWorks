// 提取界面里所有中文文字片段，生成 build/i18n/strings.json（供翻译）
// 用法：node build/i18n/extract.js
// 规则：跳过注释；字符串字面量整段取出；模板字符串按 ${...} 切开，取静态部分；HTML 取文本和 title/placeholder/aria-label
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const FILES = ['index.html', 'main.js', ...fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)]
  .filter(f => !/patchmatch|fill-worker|i18n/.test(f));
const CJK = /[㐀-鿿＀-￯　-〿]/;
const HAN = /[㐀-鿿]/;
const out = new Map();   // 片段 → 出现位置
const add = (s, where) => {
  for (const m of s.matchAll(/(?:title|placeholder|aria-label|alt)="([^"]*)"/g)) add(m[1], where);
  s = s.replace(/[\w-]+="[^"]*"?/g, '\n').replace(/[<>"]/g, '\n');
  for (let part of s.split(/\n/)) {
    part = part.replace(/<[^>]*>/g, '\u0000').split('\u0000').map(x => x.trim()).filter(Boolean).join('\u0000');
    for (const p of part.split('\u0000')) {
      const t = p.trim();
      if (!t || !HAN.test(t)) continue;
      if (!out.has(t)) out.set(t, where);
    }
  }
};
function scanJs(src, file) {
  let i = 0, line = 1, prev = '';      // prev：上一个有意义的字符/单词，用来判断 / 是除号还是正则
  const n = src.length;
  const regexAllowed = () => !prev || /[(,=:[!&|?{};+\-*%<>~^]$/.test(prev) || /^(return|typeof|case|in|of|delete|void|throw|new|else|do)$/.test(prev);
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\n') { line++; i++; continue; }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
    if (c === '/' && regexAllowed()) {               // 正则字面量：跳过（含字符类里的 /）
      let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false;
        else if (src[j] === '/' && !cls) break;
        j++;
      }
      j++; while (/[a-z]/i.test(src[j] || '')) j++;
      i = j; prev = ')'; continue;
    }
    if (/\s/.test(c)) { i++; continue; }
    if (/[A-Za-z_$]/.test(c)) { let j = i; while (j < n && /[\w$]/.test(src[j])) j++; prev = src.slice(i, j); i = j; continue; }
    if (c !== '"' && c !== "'" && c !== '`') { prev = c; i++; continue; }
    prev = ')';
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < n && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1] === 'n' ? '\n' : src[j + 1]; j += 2; continue; } s += src[j++]; }
      if (CJK.test(s)) add(s, `${file}:${line}`);
      i = j + 1; continue;
    }
    if (c === '`') {
      let j = i + 1, s = '';
      const flush = () => { if (CJK.test(s)) add(s, `${file}:${line}`); s = ''; };
      while (j < n && src[j] !== '`') {
        if (src[j] === '\\') { s += src[j + 1]; j += 2; continue; }
        if (src[j] === '$' && src[j + 1] === '{') {           // 跳过表达式（可能嵌套字符串）
          flush(); let depth = 1; j += 2;
          while (j < n && depth) {
            const ch = src[j];
            if (ch === '{') depth++; else if (ch === '}') depth--;
            else if (ch === '`' || ch === '"' || ch === "'") {    // 表达式里的字符串：递归扫描
              const q = ch; let k = j + 1, inner = '';
              while (k < n && src[k] !== q) { if (src[k] === '\\') { inner += src[k + 1]; k += 2; continue; } inner += src[k++]; }
              if (CJK.test(inner)) add(inner.replace(/\$\{[^}]*\}/g, '\u0000'), `${file}:${line}`);
              j = k;
            }
            j++;
          }
          continue;
        }
        if (src[j] === '\n') line++;
        s += src[j++];
      }
      flush(); i = j + 1; continue;
    }
    i++;
  }
}
for (const f of FILES) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (f.endsWith('.html')) {
    const body = src.replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
    for (const m of body.matchAll(/(?:title|placeholder|aria-label|alt)="([^"]*)"/g)) add(m[1], f);
    for (const m of body.matchAll(/>([^<>]+)</g)) add(m[1], f);
  } else scanJs(src, f);
}
// 模板里切出的片段用 \u0000 分隔过，这里再拆开
const list = [...new Set([...out.keys()].flatMap(k => k.split('\u0000')).map(s => s.trim()).filter(s => HAN.test(s)))].sort();
fs.writeFileSync(path.join(__dirname, 'strings.json'), JSON.stringify(list, null, 1));
const chars = list.reduce((a, s) => a + s.length, 0);
console.log(`files=${FILES.length} segments=${list.length} chars=${chars}`);
