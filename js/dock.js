'use strict';
/* =====================================================================
 * 像素工坊 PixelWorks · dock.js — 右侧面板的停靠布局
 *  · 面板组之间的分隔条：上下拖动调整高度
 *  · 拖动页签：把单个面板拖出成浮动窗口、拖进别的面板组、拖回右侧停靠区
 *  · 拖动页签栏空白处：移动整个面板组（浮动窗口就是移动窗口）
 *  · 浮动窗口可拖右下角改大小，双击页签栏空白处停靠回右侧，× 关闭
 *  · 布局保存在 localStorage，下次启动恢复；「窗口 > 复位工作区」还原
 * 在 ui.js 之前加载，由 ui.js 启动时调用 Dock.init()
 * ===================================================================== */
const Dock = (() => {
  const KEY = 'pixelforge.dock';            // 存储键沿用旧名，保证老用户的数据不丢
  const PAGE_TITLES = { navigator: '导航器', histogram: '直方图', info: '信息', props: '属性', color: '颜色', swatches: '色板', layers: '图层', channels: '通道', paths: '路径', history: '历史记录', actions: '动作' };
  const MIN_H = 64, MIN_FILL = 90, TEAR = 6;
  let model = null, defaults = null, pages = {}, dockEl, floatEl, indicator, ghost;
  let suppressClick = false;

  /* ---------------------------------------------------------------- 模型 */
  function readDom() {
    return $$('#panels > .pgroup').map(g => ({
      id: g.id, pages: $$('.ppage', g).map(p => p.dataset.page),
      active: ($('.ptabs button', g) || {}).dataset?.page || null,
      collapsed: g.classList.contains('collapsed'), hidden: !!g.hidden, h: null, float: null,
    }));
  }
  function valid(m) {
    if (!m || !Array.isArray(m.groups)) return false;
    const seen = new Set();
    for (const g of m.groups) for (const p of g.pages || []) { if (!pages[p] || seen.has(p)) return false; seen.add(p); }
    return seen.size === Object.keys(pages).length;
  }
  const uid = () => 'pg' + Math.random().toString(36).slice(2, 8);
  const groupOf = page => model.groups.find(g => g.pages.includes(page));
  const docked = () => model.groups.filter(g => !g.float);
  function tidy() {
    model.groups = model.groups.filter(g => g.pages.length);
    for (const g of model.groups) if (!g.pages.includes(g.active)) g.active = g.pages[0];
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, groups: model.groups })); } catch (e) { /* ignore */ } }
  let saveTimer; const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); };

  /* ---------------------------------------------------------------- 渲染 */
  function groupEl(g) {
    let el = document.getElementById(g.id);
    if (!el) { el = document.createElement('div'); el.id = g.id; el.className = 'pgroup'; }
    el.className = 'pgroup';
    el.hidden = !!g.hidden;
    el.classList.toggle('collapsed', !!g.collapsed);
    el.style.cssText = '';
    // 页签栏
    const tabs = document.createElement('div'); tabs.className = 'ptabs';
    for (const p of g.pages) {
      const b = document.createElement('button'); b.dataset.page = p; b.textContent = PAGE_TITLES[p];
      b.classList.toggle('on', p === g.active);
      tabs.append(b);
    }
    const fill = document.createElement('span'); fill.className = 'ptabs-fill'; tabs.append(fill);
    if (g.float) {
      const dockBtn = document.createElement('button'); dockBtn.className = 'ptabs-act'; dockBtn.title = '停靠到右侧'; dockBtn.textContent = '⇥'; dockBtn.dataset.act = 'dock';
      const close = document.createElement('button'); close.className = 'ptabs-act'; close.title = '关闭（可在「窗口」菜单里重新打开）'; close.textContent = '×'; close.dataset.act = 'close';
      tabs.append(dockBtn, close);
    }
    el.replaceChildren(tabs, ...g.pages.map(p => pages[p]));
    for (const p of g.pages) pages[p].hidden = p !== g.active;
    return el;
  }
  function render() {
    tidy();
    // 停靠区：组 + 分隔条
    const ds = docked().filter(g => !g.hidden);
    const open = ds.filter(g => !g.collapsed);
    const filler = open.find(g => g.pages.includes('layers') && g.active) || open[open.length - 1] || null;
    const kids = [];
    for (const g of docked()) {
      const el = groupEl(g);
      if (!g.hidden && !g.collapsed) {
        if (g === filler) el.classList.add('grow');
        else if (g.h) { el.classList.add('sized'); el.style.height = g.h + 'px'; }
      }
      if (!g.hidden && kids.some(k => k.classList.contains('pgroup') && !k.hidden)) {
        const sp = document.createElement('div'); sp.className = 'psplit'; sp.title = '上下拖动调整面板高度'; kids.push(sp);
      }
      kids.push(el);
    }
    dockEl.replaceChildren(...kids);
    // 浮动窗口
    const fl = [];
    for (const g of model.groups.filter(x => x.float)) {
      const el = groupEl(g), f = g.float;
      f.w = clamp(f.w, 200, Math.max(200, innerWidth - 20));
      f.x = clamp(f.x, 0, Math.max(0, innerWidth - 80)); f.y = clamp(f.y, 28, Math.max(28, innerHeight - 40));
      el.classList.add('floating');
      Object.assign(el.style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: g.collapsed ? '' : f.h + 'px' });
      fl.push(el);
    }
    floatEl.replaceChildren(...fl);
    if (typeof scheduleAux === 'function') scheduleAux();
  }

  /* ---------------------------------------------------------------- 页签点击 */
  function onTabClick(e) {
    if (suppressClick) { suppressClick = false; return; }
    const b = e.target.closest('.ptabs button'); if (!b) return;
    const el = b.closest('.pgroup'), g = model.groups.find(x => x.id === el.id); if (!g) return;
    if (b.dataset.act === 'close') { g.hidden = true; render(); save(); return; }
    if (b.dataset.act === 'dock') { dockGroup(g, docked().length); return; }
    const p = b.dataset.page;
    if (g.active === p) g.collapsed = !g.collapsed; else { g.active = p; g.collapsed = false; }
    render(); save();
  }
  function dockGroup(g, index) {
    model.groups.splice(model.groups.indexOf(g), 1);
    g.float = null; g.hidden = false; g.h = g.h || null;
    insertDocked(g, index);
    render(); save();
  }
  /* 把组插到停靠区的第 index 个位置（按停靠组计数） */
  function insertDocked(g, index) {
    const ds = docked();
    const at = index >= ds.length ? model.groups.length : model.groups.indexOf(ds[index]);
    model.groups.splice(at < 0 ? model.groups.length : at, 0, g);
  }

  /* ---------------------------------------------------------------- 分隔条 */
  function startSplit(e, sp) {
    const above = sp.previousElementSibling, below = sp.nextElementSibling;
    const gA = model.groups.find(g => g.id === above.id), gB = model.groups.find(g => g.id === below.id);
    if (!gA || !gB || gA.collapsed || gB.collapsed) return;
    e.preventDefault();
    const hA = above.offsetHeight, hB = below.offsetHeight, y0 = e.clientY;
    const fillA = above.classList.contains('grow'), fillB = below.classList.contains('grow');
    sp.classList.add('on'); document.body.classList.add('resizing-ns');
    const move = ev => {
      let d = ev.clientY - y0;
      d = clamp(d, (fillA ? MIN_FILL : MIN_H) - hA, hB - (fillB ? MIN_FILL : MIN_H));
      if (!fillA) gA.h = Math.round(hA + d);
      if (!fillB) gB.h = Math.round(hB - d);
      if (fillA && fillB) return;
      render();
    };
    const up = () => { sp.classList.remove('on'); document.body.classList.remove('resizing-ns'); removeEventListener('pointermove', move); removeEventListener('pointerup', up); save(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }

  /* ---------------------------------------------------------------- 拖动页签 / 窗口 */
  function dropTarget(x, y, excludeEl) {
    const els = document.elementsFromPoint(x, y).filter(el => !excludeEl || !excludeEl.contains(el));
    const tabs = els.map(el => el.closest('.ptabs')).find(Boolean);
    if (tabs) return { kind: 'tabs', group: model.groups.find(g => g.id === tabs.parentElement.id), rect: tabs.getBoundingClientRect() };
    const dr = dockEl.getBoundingClientRect();
    if (!$('#app').classList.contains('hide-panels') && x >= dr.left - 30 && x <= dr.right && y >= dr.top && y <= dr.bottom) {
      const vis = docked().filter(g => !g.hidden).map(g => ({ g, r: document.getElementById(g.id).getBoundingClientRect() }));
      let idx = vis.length, lineY = vis.length ? vis[vis.length - 1].r.bottom : dr.top;
      for (let i = 0; i < vis.length; i++) { if (y < vis[i].r.top + vis[i].r.height / 2) { idx = i; lineY = vis[i].r.top; break; } }
      const index = idx < vis.length ? docked().indexOf(vis[idx].g) : docked().length;
      return { kind: 'dock', index, rect: { left: dr.left, width: dr.width, top: lineY - 2, height: 4 } };
    }
    return { kind: 'float' };
  }
  function showIndicator(t) {
    if (!t || t.kind === 'float') { indicator.hidden = true; return; }
    const r = t.rect; indicator.hidden = false; indicator.className = 'dock-indicator ' + t.kind;
    Object.assign(indicator.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  }
  function onTabsDown(e) {
    if (e.button !== 0) return;
    const tabs = e.target.closest('.ptabs'); if (!tabs) return;
    const btn = e.target.closest('button');
    if (btn && btn.classList.contains('ptabs-act')) return;
    const el = tabs.parentElement, g = model.groups.find(x => x.id === el.id); if (!g) return;
    const page = btn ? btn.dataset.page : null;
    // 拖单个页签时：如果组里只有它，等同于拖整个组
    const wholeGroup = !page || g.pages.length === 1;
    const x0 = e.clientX, y0 = e.clientY, r0 = el.getBoundingClientRect();
    let started = false, target = null, offX = x0 - r0.left, offY = y0 - r0.top;
    const begin = () => {
      started = true; suppressClick = true; document.body.classList.add('dragging-panel');
      if (wholeGroup) {
        if (!g.float) {           // 从停靠区撕下来，变成浮动窗口跟着鼠标走
          const w = Math.max(240, Math.round(r0.width)), h = Math.min(Math.max(160, Math.round(r0.height)), 420);
          g.float = { x: x0 - Math.min(offX, w - 40), y: y0 - 12, w, h };
          offX = x0 - g.float.x; offY = y0 - g.float.y;
          render();
        }
      } else {
        ghost.textContent = PAGE_TITLES[page]; ghost.hidden = false;
      }
    };
    const move = ev => {
      if (!started) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < TEAR) return; begin(); }
      const gel = document.getElementById(g.id);
      if (wholeGroup) {
        g.float.x = ev.clientX - offX; g.float.y = ev.clientY - offY;
        gel.style.left = g.float.x + 'px'; gel.style.top = g.float.y + 'px';
        target = dropTarget(ev.clientX, ev.clientY, gel);
      } else {
        Object.assign(ghost.style, { left: ev.clientX + 10 + 'px', top: ev.clientY + 8 + 'px' });
        target = dropTarget(ev.clientX, ev.clientY, null);
        if (target.kind === 'tabs' && target.group === g) target = { kind: 'none' };
      }
      showIndicator(target);
    };
    const up = ev => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      if (!started) return;              // 普通点击，交给 click 处理
      document.body.classList.remove('dragging-panel');
      ghost.hidden = true; indicator.hidden = true;
      setTimeout(() => { suppressClick = false; }, 0);
      drop(g, wholeGroup ? null : page, target || { kind: 'float' }, ev);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
  function drop(g, page, t, ev) {
    if (t.kind === 'none') return;
    if (!page) {                           // 整组
      if (t.kind === 'tabs' && t.group && t.group !== g) {
        t.group.pages.push(...g.pages); t.group.active = g.active; t.group.collapsed = false; t.group.hidden = false;
        g.pages = [];
      } else if (t.kind === 'dock') {
        const before = docked()[t.index];
        model.groups.splice(model.groups.indexOf(g), 1);
        g.float = null;
        insertDocked(g, before ? docked().indexOf(before) : docked().length);
      }
      // 'float'：已经在跟着鼠标移动，位置就是落点
    } else {                               // 单个页签
      g.pages = g.pages.filter(p => p !== page);
      if (t.kind === 'tabs' && t.group) {
        t.group.pages.push(page); t.group.active = page; t.group.collapsed = false; t.group.hidden = false;
      } else if (t.kind === 'dock') {
        const before = docked()[t.index];
        const ng = { id: uid(), pages: [page], active: page, collapsed: false, hidden: false, h: null, float: null };
        insertDocked(ng, before ? docked().indexOf(before) : docked().length);
      } else {
        const ng = { id: uid(), pages: [page], active: page, collapsed: false, hidden: false, h: null,
          float: { x: ev.clientX - 40, y: ev.clientY - 12, w: 290, h: page === 'layers' || page === 'history' ? 360 : 300 } };
        model.groups.push(ng);
      }
    }
    render(); save();
  }

  /* ---------------------------------------------------------------- 对外 */
  function init() {
    dockEl = $('#panels');
    for (const p of $$('.ppage')) pages[p.dataset.page] = p;
    defaults = readDom().map(g => ({ ...g, collapsed: false, hidden: false }));
    let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ }
    if (saved && Array.isArray(saved.groups)) {   // 新版本加了面板（v2.6 通道、属性）：放进它默认所在组的位置，不打乱用户已有的布局
      const have = new Set(saved.groups.flatMap(g => g.pages || []));
      for (const p of Object.keys(pages)) {
        if (have.has(p)) continue;
        const dg = defaults.find(g => g.pages.includes(p)), sib = dg && dg.pages.find(x => have.has(x)), tg = sib && saved.groups.find(g => (g.pages || []).includes(sib));
        if (tg) tg.pages.splice(Math.min(tg.pages.length, dg.pages.indexOf(p)), 0, p);
        else saved.groups.push({ ...structuredClone(dg), id: uid(), pages: [p], active: p, h: null, float: null });
        have.add(p);
      }
    }
    model = valid(saved) ? { groups: saved.groups } : { groups: readDom() };   // 没有新布局时沿用旧版保存的显示/折叠状态
    floatEl = document.createElement('div'); floatEl.id = 'floatLayer'; $('#app').append(floatEl);
    indicator = document.createElement('div'); indicator.className = 'dock-indicator'; indicator.hidden = true; document.body.append(indicator);
    ghost = document.createElement('div'); ghost.className = 'dock-ghost'; ghost.hidden = true; document.body.append(ghost);
    for (const host of [dockEl, floatEl]) {
      host.addEventListener('click', onTabClick);
      host.addEventListener('pointerdown', onTabsDown);
      host.addEventListener('dblclick', e => {
        if (!e.target.classList.contains('ptabs-fill') && !e.target.classList.contains('ptabs')) return;
        const g = model.groups.find(x => x.id === e.target.closest('.pgroup').id);
        if (g && g.float) dockGroup(g, docked().length);
      });
    }
    dockEl.addEventListener('pointerdown', e => { const sp = e.target.closest('.psplit'); if (sp) startSplit(e, sp); });
    // 浮动窗口用右下角拖动改大小，记住新尺寸
    new MutationObserver(() => { for (const el of floatEl.children) floatRO.observe(el); }).observe(floatEl, { childList: true });
    addEventListener('resize', () => { if (model.groups.some(g => g.float)) render(); });
    render();
  }
  const floatRO = new ResizeObserver(entries => {
    let changed = false;
    for (const en of entries) {
      const g = model && model.groups.find(x => x.id === en.target.id);
      if (!g || !g.float || g.collapsed || document.body.classList.contains('dragging-panel')) continue;
      const w = Math.round(en.target.offsetWidth), h = Math.round(en.target.offsetHeight);
      if (w && h && (w !== g.float.w || h !== g.float.h)) { g.float.w = w; g.float.h = h; changed = true; }
    }
    if (changed) { saveSoon(); if (typeof scheduleAux === 'function') scheduleAux(); }
  });
  function reset() {
    model = { groups: structuredClone(defaults) };
    render(); save();
  }
  /* 面板是否正在显示（导航器、直方图只在显示时才重绘） */
  function pageVisible(page) {
    if (!model) return true;
    const g = groupOf(page);
    return !!g && !g.hidden && !g.collapsed && g.active === page && !$('#app').classList.contains('hide-panels');
  }
  /* 「窗口」菜单：显示并切到该面板；已经显示时关闭它所在的组 */
  function togglePage(page) {
    const g = groupOf(page); if (!g) return;
    if (pageVisible(page)) g.hidden = true; else { g.hidden = false; g.collapsed = false; g.active = page; $('#app').classList.remove('hide-panels'); }
    render(); save();
  }
  return { init, reset, render, pageVisible, togglePage, PAGE_TITLES };
})();
