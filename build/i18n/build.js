// 把 build/i18n/tr-*.tsv（简体 / 繁體 / English 三列）生成为 js/i18n-data.js
// 并报告：哪些界面文字还没有翻译（strings.json 里有、表里没有）
// 用法：node build/i18n/extract.js && node build/i18n/build.js
const fs = require('fs');
const path = require('path');
const DIR = __dirname, ROOT = path.resolve(DIR, '..', '..');
const tw = {}, en = {}, charCount = {};
let rows = 0;
for (const f of fs.readdirSync(DIR).filter(f => /^tr-.*\.tsv$/.test(f)).sort()) {
  for (const line of fs.readFileSync(path.join(DIR, f), 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    let [zh, t, e] = line.split('\t');
    if (t !== undefined && e === undefined) e = '';     // 英文为空（比如量词「个」）时行尾的制表符可能被编辑器去掉
    if (zh === undefined || t === undefined || e === undefined) { console.warn(`${f}: 列数不对：${line}`); continue; }
    tw[zh] = t; en[zh] = e; rows++;
    // 长度相同的句子逐字对照，统计简→繁的单字对应，用来兜底转换没在表里的文字
    if ([...zh].length === [...t].length) {
      const a = [...zh], b = [...t];
      // 「字没变」也要计数：像「文件→檔案」这种词语替换会产生「文→檔」，但「文字」「文档」里的「文」都不变，多数票会把它否决
      a.forEach((c, i) => { if (/[㐀-鿿]/.test(c) && /[㐀-鿿]/.test(b[i])) { const k = charCount[c] = charCount[c] || {}; k[b[i]] = (k[b[i]] || 0) + 1; } });
    }
  }
}
// 只保留明确的单字对应（出现次数最多的那个，且占多数），并且只转换「繁体译文里从没出现过的字」，也就是真正的简体字。
// 像「建」「案」「窗」在繁体里本来就存在，词语替换（新建→新增）学出来的「建→增」就会被排除。
const twUsed = new Set([...Object.values(tw).join('')]);
const zhUsed = new Set([...Object.keys(tw).join('')]);   // 转换结果也必须是简体里不用的字（防止「存储→儲存」这种词序颠倒造成错位）
const twChars = {};
for (const [c, m] of Object.entries(charCount)) {
  if (twUsed.has(c)) continue;
  const [best, n] = Object.entries(m).sort((x, y) => y[1] - x[1])[0];
  const total = Object.values(m).reduce((s, v) => s + v, 0);
  if (best !== c && !zhUsed.has(best) && n / total >= 0.75) twChars[c] = best;
}
// 人工核对过：下面这些是由台湾用语替换（吸管→滴管、当前→目前、钢笔→筆型…）学来的，不是简繁字形对应，剔除或纠正
for (const c of '块志提当栅丢否恢信息菜史吸基粘添号航撤帮投视描退检映适褶皱运默坐') delete twChars[c];
Object.assign(twChars, { 钢: '鋼', 恢: '恢', 当: '當', 信: '信', 息: '息', 粘: '黏', 号: '號', 帮: '幫', 视: '視', 检: '檢', 适: '適', 运: '運', 默: '默', 栅: '柵', 块: '塊', 皱: '皺', 丢: '丟', 航: '航' });
for (const [k, v] of Object.entries(twChars)) if (k === v) delete twChars[k];
const out = `// 由 build/i18n/build.js 生成，请勿手动修改；改翻译请编辑 build/i18n/tr-*.tsv 后重新生成
window.I18N_DATA = ${JSON.stringify({ 'zh-TW': tw, en, twChars })};
`;
fs.writeFileSync(path.join(ROOT, 'js', 'i18n-data.js'), out);
let missing = [];
try { missing = JSON.parse(fs.readFileSync(path.join(DIR, 'strings.json'), 'utf8')).filter(s => !(s in tw)); } catch { /* 没跑提取 */ }
fs.writeFileSync(path.join(DIR, 'missing.txt'), missing.join('\n'));
console.log(`entries=${rows} twChars=${Object.keys(twChars).length} untranslated=${missing.length} (见 build/i18n/missing.txt)`);
