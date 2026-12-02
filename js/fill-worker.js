'use strict';
/* 像素工坊 PixelWorks · fill-worker.js — 在后台线程里跑内容识别填充，界面不会卡住 */
importScripts('patchmatch.js');
onmessage = e => {
  const { data, hole, W, H } = e.data;
  let last = 0;
  const ok = PatchMatch.fill(data, hole, W, H, p => { const now = Date.now(); if (now - last > 80 || p >= 1) { last = now; postMessage({ progress: p }); } });
  postMessage({ done: true, ok, data }, [data.buffer]);
};