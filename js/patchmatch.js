'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · patchmatch.js — 内容识别填充（多尺度 PatchMatch）
 * 纯计算、不碰页面：既由 fill-worker.js 在后台线程里调用，也可以在页面里直接调用（后台线程不可用时）
 * PatchMatch.fill(data, hole, W, H, onProgress) → true / false（周围没有足够的取样区域）
 *   data: RGBA 字节数组，结果直接写回；hole: 每像素 1=要填充；onProgress(0..1)
 * ===================================================================== */
const PatchMatch = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const seeded = (seed = 1) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  function fill(data, hole, W, H, onProgress) {
    // 构建金字塔
    const levels = [{ W, H, I: Float32Array.from(data), hole: Uint8Array.from(hole) }];
    while (Math.max(levels[0].W, levels[0].H) > 72) {
      const p = levels[0], w2 = Math.ceil(p.W / 2), h2 = Math.ceil(p.H / 2), I2 = new Float32Array(w2 * h2 * 4), h2m = new Uint8Array(w2 * h2);
      for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
        let n = 0, hc = 0; const acc = [0, 0, 0, 0];
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          const sx = Math.min(p.W - 1, x * 2 + dx), sy = Math.min(p.H - 1, y * 2 + dy), k = sy * p.W + sx;
          if (p.hole[k]) { hc++; continue; }
          for (let c = 0; c < 4; c++) acc[c] += p.I[k * 4 + c]; n++;
        }
        const k2 = y * w2 + x;
        if (hc >= 2 || !n) h2m[k2] = 1; else for (let c = 0; c < 4; c++) I2[k2 * 4 + c] = acc[c] / n;
      }
      levels.unshift({ W: w2, H: h2, I: I2, hole: h2m });
    }
    const work = levels.map(L => L.W * L.H), total = work.reduce((a, b) => a + b, 0);
    const doneWork = n => work.slice(0, n).reduce((a, b) => a + b, 0) / total;
    const rnd = seeded(1234);
    let prev = null;
    for (let li = 0; li < levels.length; li++) {
      const { W: w, H: h, I, hole: hm } = levels[li], N = w * h, r = li === 0 ? 2 : 3;
      // 有效源：补丁完全在图像内且不含孔洞像素
      const near = new Uint8Array(N);
      for (let k = 0; k < N; k++) if (hm[k]) { const x = k % w, y = (k / w) | 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) near[yy * w + xx] = 1; } }
      const valid = new Uint8Array(N), srcList = [];
      for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) { const k = y * w + x; if (!near[k]) { valid[k] = 1; srcList.push(k); } }
      if (!srcList.length) return false;
      const T = []; for (let k = 0; k < N; k++) if (near[k]) T.push(k);
      // 初始化孔洞像素
      if (!prev) {
        const unk = Uint8Array.from(hm); let left = unk.reduce((a, b) => a + b, 0);
        while (left > 0) {
          const upd = [];
          for (let k = 0; k < N; k++) {
            if (!unk[k]) continue; const x = k % w, y = (k / w) | 0; const acc = [0, 0, 0, 0]; let n = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy * w + xx; if (unk[q]) continue; for (let c = 0; c < 4; c++) acc[c] += I[q * 4 + c]; n++; }
            if (n) upd.push(k, acc[0] / n, acc[1] / n, acc[2] / n, acc[3] / n);
          }
          if (!upd.length) break;
          for (let i = 0; i < upd.length; i += 5) { const k = upd[i]; for (let c = 0; c < 4; c++) I[k * 4 + c] = upd[i + 1 + c]; unk[k] = 0; left--; }
        }
      } else {
        for (let k = 0; k < N; k++) if (hm[k]) { const x = k % w, y = (k / w) | 0, q = (Math.min(prev.H - 1, y >> 1) * prev.W + Math.min(prev.W - 1, x >> 1)) * 4; for (let c = 0; c < 4; c++) I[k * 4 + c] = prev.I[q + c]; }
      }
      // NNF
      const nnf = new Int32Array(N).fill(-1), nd = new Float32Array(N);
      const dist = (p, q, best) => {
        const px = p % w, py = (p / w) | 0, qx = q % w, qy = (q / w) | 0; let s = 0;
        for (let dy = -r; dy <= r; dy++) {
          const ty = py + dy; if (ty < 0 || ty >= h) continue;
          const rowT = ty * w, rowS = (qy + dy) * w;
          for (let dx = -r; dx <= r; dx++) {
            const tx = px + dx; if (tx < 0 || tx >= w) continue;
            const a = (rowT + tx) * 4, b = (rowS + qx + dx) * 4;
            const d0 = I[a] - I[b], d1 = I[a + 1] - I[b + 1], d2 = I[a + 2] - I[b + 2], d3 = I[a + 3] - I[b + 3];
            s += d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3 * 0.5;
          }
          if (s > best) return s;
        }
        return s;
      };
      for (const p of T) {
        let q = -1;
        if (prev && prev.nnf) {
          const x = p % w, y = (p / w) | 0, pc = Math.min(prev.H - 1, y >> 1) * prev.W + Math.min(prev.W - 1, x >> 1), qc = prev.nnf[pc];
          if (qc >= 0) { const qx = (qc % prev.W) * 2 + (x & 1), qy = ((qc / prev.W) | 0) * 2 + (y & 1), cand = qy * w + qx; if (qx < w && qy < h && valid[cand]) q = cand; }
        }
        if (q < 0) q = srcList[(rnd() * srcList.length) | 0];
        nnf[p] = q; nd[p] = dist(p, q, Infinity);
      }
      const tryQ = (p, q) => { if (q < 0 || q >= N || !valid[q]) return; const d = dist(p, q, nd[p]); if (d < nd[p]) { nd[p] = d; nnf[p] = q; } };
      const last = li === levels.length - 1, em = last ? 1 : 2, pmIters = li === 0 ? 5 : 2;
      for (let e = 0; e < em; e++) {
        for (let it = 0; it < pmIters; it++) {
          const fwd = it % 2 === 0;
          for (let ii = 0; ii < T.length; ii++) {
            const p = T[fwd ? ii : T.length - 1 - ii], x = p % w, y = (p / w) | 0, s = fwd ? -1 : 1;
            const nx = x + s, ny = y + s;
            if (nx >= 0 && nx < w) { const nq = nnf[y * w + nx]; if (nq >= 0) tryQ(p, nq - s); }
            if (ny >= 0 && ny < h) { const nq = nnf[ny * w + x]; if (nq >= 0) tryQ(p, nq - s * w); }
            let R = Math.max(w, h); const bx = nnf[p] % w, by = (nnf[p] / w) | 0;
            while (R >= 1) {
              const cx = clamp(Math.round(bx + (rnd() * 2 - 1) * R), r, w - r - 1), cy = clamp(Math.round(by + (rnd() * 2 - 1) * R), r, h - r - 1);
              tryQ(p, cy * w + cx); R >>= 1;
            }
          }
        }
        // 投票重建孔洞像素
        let mean = 0; for (const p of T) mean += nd[p]; mean = mean / T.length + 1;
        const acc = new Float32Array(N * 4), wsum = new Float32Array(N);
        for (const p of T) {
          const q = nnf[p], wgt = Math.exp(-nd[p] / mean), px = p % w, py = (p / w) | 0, qx = q % w, qy = (q / w) | 0;
          for (let dy = -r; dy <= r; dy++) {
            const ty = py + dy; if (ty < 0 || ty >= h) continue;
            for (let dx = -r; dx <= r; dx++) {
              const tx = px + dx; if (tx < 0 || tx >= w) continue;
              const t = ty * w + tx; if (!hm[t]) continue;
              const b = ((qy + dy) * w + qx + dx) * 4;
              for (let c = 0; c < 4; c++) acc[t * 4 + c] += I[b + c] * wgt; wsum[t] += wgt;
            }
          }
        }
        for (let k = 0; k < N; k++) if (hm[k] && wsum[k] > 0) for (let c = 0; c < 4; c++) I[k * 4 + c] = acc[k * 4 + c] / wsum[k];
        for (const p of T) nd[p] = dist(p, nnf[p], Infinity);
        if (onProgress) onProgress(doneWork(li) + (doneWork(li + 1) - doneWork(li)) * (e + 1) / em);
      }
      prev = { W: w, H: h, I, nnf };
      if (onProgress) onProgress(doneWork(li + 1));
    }
    const fin = levels[levels.length - 1].I;
    for (let k = 0; k < W * H; k++) if (hole[k]) for (let c = 0; c < 4; c++) data[k * 4 + c] = fin[k * 4 + c];
    return true;
  }
  return { fill };
})();