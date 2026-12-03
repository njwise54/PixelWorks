// 极简 GIF 编码器：全局 255 色调色板（中位切分）+ 帧差分（没变的像素透明、只编码变化区域）+ LZW
const TRANS = 255, DITHER = +(process.env.GIF_DITHER || 14);

function medianCut(hist, n) {
  // hist: Map key(15bit) -> count
  // 权重取平方根：大片的界面灰色不要独占调色板，渐变里的少量颜色也能分到位置
  let entries = []; for (const [k, c] of hist) entries.push([(k >> 10) & 31, (k >> 5) & 31, k & 31, Math.sqrt(c)]);
  let boxes = [entries];
  const range = (b, ch) => { let lo = 99, hi = -1; for (const e of b) { if (e[ch] < lo) lo = e[ch]; if (e[ch] > hi) hi = e[ch]; } return hi - lo; };
  const weight = b => b.reduce((s, e) => s + e[3], 0);
  while (boxes.length < n) {
    let bi = -1, best = -1;
    boxes.forEach((b, i) => { if (b.length < 2) return; const r = Math.max(range(b, 0), range(b, 1), range(b, 2)); const sc = r * Math.sqrt(weight(b)); if (sc > best) { best = sc; bi = i; } });
    if (bi < 0) break;
    const b = boxes[bi], rs = [range(b, 0), range(b, 1), range(b, 2)], ch = rs.indexOf(Math.max(...rs));
    b.sort((p, q) => p[ch] - q[ch]);
    const half = weight(b) / 2; let acc = 0, cut = 1;
    for (let i = 0; i < b.length - 1; i++) { acc += b[i][3]; if (acc >= half) { cut = i + 1; break; } }
    boxes.splice(bi, 1, b.slice(0, cut), b.slice(cut));
  }
  return boxes.map(b => { let r = 0, g = 0, bl = 0, w = 0; for (const e of b) { r += e[0] * e[3]; g += e[1] * e[3]; bl += e[2] * e[3]; w += e[3]; } return [Math.round(r / w * 255 / 31), Math.round(g / w * 255 / 31), Math.round(bl / w * 255 / 31)]; });
}

function lzw(ix, minCode, out) {
  const clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, next = eoi + 1, cur = 0, shift = 0;
  const tab = new Int32Array(4096 * 256).fill(-1);
  const bytes = [];
  const emit = c => { cur |= c << shift; shift += size; while (shift >= 8) { bytes.push(cur & 255); cur >>>= 8; shift -= 8; } };
  emit(clear);
  let prefix = ix[0];
  for (let i = 1; i < ix.length; i++) {
    const k = ix[i], key = (prefix << 8) | k, e = tab[key];
    if (e >= 0) { prefix = e; continue; }
    emit(prefix);
    if (next === 4096) { emit(clear); tab.fill(-1); size = minCode + 1; next = eoi + 1; }
    else { if (next >= (1 << size)) size++; tab[key] = next++; }
    prefix = k;
  }
  emit(prefix); emit(eoi);
  if (shift > 0) bytes.push(cur & 255);
  out.push(minCode);
  for (let i = 0; i < bytes.length; i += 255) { const n = Math.min(255, bytes.length - i); out.push(n); for (let j = 0; j < n; j++) out.push(bytes[i + j]); }
  out.push(0);
}

function encodeGif(frames) {
  const W = frames[0].w, H = frames[0].h;
  const hist = new Map();
  for (const f of frames) { const d = f.bgra; for (let i = 0; i < d.length; i += 4) { const k = ((d[i + 2] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i] >> 3); hist.set(k, (hist.get(k) || 0) + 1); } }
  const pal = medianCut(hist, 255); while (pal.length < 256) pal.push([0, 0, 0]);
  const cache = new Int16Array(32768).fill(-1);
  const near = k => {
    if (cache[k] >= 0) return cache[k];
    const r = ((k >> 10) & 31) * 255 / 31, g = ((k >> 5) & 31) * 255 / 31, b = (k & 31) * 255 / 31;
    let bi = 0, bd = 1e9; for (let i = 0; i < 255; i++) { const p = pal[i], d = (p[0] - r) ** 2 * 3 + (p[1] - g) ** 2 * 4 + (p[2] - b) ** 2 * 2; if (d < bd) { bd = d; bi = i; } }
    return (cache[k] = bi);
  };
  const out = [];
  const u16 = v => out.push(v & 255, (v >> 8) & 255);
  for (const c of 'GIF89a') out.push(c.charCodeAt(0));
  u16(W); u16(H); out.push(0xF7, 0, 0);
  for (const p of pal) out.push(p[0], p[1], p[2]);
  out.push(0x21, 0xFF, 11); for (const c of 'NETSCAPE2.0') out.push(c.charCodeAt(0)); out.push(3, 1, 0, 0, 0);
  let prev = null;
  for (const f of frames) {
    const d = f.bgra, idx = new Uint8Array(W * H);
    // 4×4 有序抖动：按位置固定，不同帧里没变的地方抖动也一样，不影响帧差分
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let p = 0, i = 0; p < W * H; p++, i += 4) {
      const o = (B[((p / W | 0) & 3) * 4 + (p % W & 3)] / 16 - 0.47) * DITHER, q = v => Math.max(0, Math.min(255, v + o)) >> 3;
      idx[p] = near((q(d[i + 2]) << 10) | (q(d[i + 1]) << 5) | q(d[i]));
    }
    let x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1;
    if (prev) {
      x0 = W; y0 = H; x1 = -1; y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = y * W + x; if (idx[p] !== prev[p]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      if (x1 < 0) { x0 = y0 = x1 = y1 = 0; }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, sub = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * W + x + x0; sub[y * w + x] = prev && idx[p] === prev[p] ? TRANS : idx[p]; }
    const cs = Math.round(f.delay / 10);
    out.push(0x21, 0xF9, 4, (1 << 2) | (prev ? 1 : 0)); u16(cs); out.push(TRANS, 0);
    out.push(0x2C); u16(x0); u16(y0); u16(w); u16(h); out.push(0);
    lzw(sub, 8, out);
    prev = idx;
  }
  out.push(0x3B);
  return Buffer.from(out);
}
module.exports = { encodeGif };
