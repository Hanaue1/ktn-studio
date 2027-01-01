/* KTN Studio 前端 v3 — 效果器板 (多行 / 脚踏开关 / 自定义下拉 / 悬停卡片) */
'use strict';
let DB = null, META = null, FXP = null;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg;
  t.style.borderColor = bad ? 'var(--danger)' : 'var(--acc)';
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}
async function api(path, body) {
  const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
  const r = await fetch(path, opt);
  return r.json();
}

/* ---------- 单块定义 ---------- */
const DEFAULT_ORDER8 = ['booster', 'fx1', 'dly', 'fx2', 'amp', 'ns', 'fv', 'rev'];
const PEDALS = {
  booster: { sec: 'booster', name: 'BOOSTER', color: '#b3763a', desc: '前级过载' },
  fx1:     { sec: 'fx1',     name: 'FX1',     color: '#3a7fb3', desc: 'MOD 效果' },
  fx2:     { sec: 'fx2',     name: 'FX2',     color: '#3aa3a3', desc: 'MOD 效果' },
  dly:     { sec: 'delay',   name: 'DLY',     color: '#7a5ab3', desc: '延迟' },
  amp:     { sec: 'amp',     name: 'AMP',     color: '#a34f4f', desc: '音箱面板' },
  ns:      { sec: 'ns',      name: 'NS',      color: '#5a8a5a', desc: '降噪' },
  fv:      { sec: null,      name: 'FV',      color: '#8a8a5a', desc: '音量踏板' },
  rev:     { sec: 'reverb',  name: 'REV',     color: '#4f7a9a', desc: '混响' },
};
const KNOBPICK = {
  TWAH: ['SENS', 'FREQ', 'PEAK', 'EFFECT LEVEL'], AWAH: ['RATE', 'DEPTH', 'PEAK', 'EFFECT LEVEL'],
  SUBWAH: ['PEDAL POS', 'PEDAL MIN', 'PEDAL MAX', 'EFFECT LEVEL'],
  ADCOMP: ['SUSTAIN', 'ATTACK', 'TONE', 'LEVEL'], LIMITER: ['THRESHOLD', 'RATIO', 'LEVEL'],
  GEQ: ['125Hz', '500Hz', '2kHz', '8kHz'], PEQ: ['LOW GAIN', 'LOW-MID GAIN', 'HIGH-MID GAIN', 'HIGH GAIN'],
  GTRSIM: ['LOW', 'HIGH', 'BODY', 'LEVEL'], SLOWGEAR: ['SENS', 'RISE TIME', 'LEVEL'],
  WAVESYN: ['CUTOFF', 'RESONANCE', 'FILTER DEPTH', 'SYNTH LEVEL'], OCTAVE: ['EFFECT LEVEL', 'DIRECT MIX'],
  PITCHSHIFT: ['PS1:PITCH', 'PS1:FINE', 'PS1:LEVEL', 'PS1:FEEDBACK'],
  HARMONIST: ['HR1:LEVEL', 'HR2:LEVEL', 'HR1:FEEDBACK', 'DIRECT MIX'],
  ACPROCESS: ['BASS', 'MIDDLE', 'TREBLE', 'LEVEL'],
  PHASER: ['RATE', 'DEPTH', 'RESONANCE', 'EFFECT LEVEL'], FLANGER: ['RATE', 'DEPTH', 'RESONANCE', 'EFFECT LEVEL'],
  TREMOLO: ['RATE', 'DEPTH', 'LEVEL', 'WAVE SHAPE'], ROTARY: ['RATE', 'DEPTH', 'LEVEL'],
  UNI: ['RATE', 'DEPTH', 'LEVEL'], SLICER: ['RATE', 'TRIGGER SENS', 'EFFECT LEVEL'],
  VIBRATO: ['RATE', 'DEPTH', 'LEVEL'], RINGMOD: ['FREQUENCY', 'EFFECT LEVEL', 'DIRECT MIX'],
  HUMANIZER: ['SENS', 'RATE', 'DEPTH', 'LEVEL'],
  '2x2CHORUS': ['LOW RATE', 'LOW DEPTH', 'HIGH RATE', 'HIGH DEPTH'], ACSIM: ['HIGH', 'BODY', 'LOW', 'LEVEL'],
  PH90E: ['SPEED'], FL117E: ['SPEED', 'MANUAL', 'WIDTH', 'REGEN.'],
};
const PEDAL_KNOBS = {
  booster: ['DRIVE', 'TONE', 'EFFECT LEVEL', 'BOTTOM'],
  delay: ['TIME', 'FEEDBACK', 'EFFECT LEVEL'],
  reverb: ['TIME', 'EFFECT LEVEL', 'DENSITY'],
  amp: ['GAIN', 'VOLUME', 'BASS', 'MIDDLE', 'TREBLE', 'PRESENCE'],
  ns: ['THRESHOLD', 'RELEASE'],
};

let state = { sections: {} };
function secState(sid) { return (state.sections || {})[sid] || {}; }
function getParam(sid, name, mn) {
  const v = secState(sid).p && secState(sid).p[name];
  return v === undefined ? mn : v;
}
/* ---- 板面 ↔ 高级面板 双向同步 ---- */
function updateParamUI(sid, name, val, fromBoard) {
  if (!state.sections[sid]) state.sections[sid] = { p: {} };
  if (!state.sections[sid].p) state.sections[sid].p = {};
  state.sections[sid].p[name] = val;
  if (!fromBoard) renderBoard();
  /* 同步高级面板滑杆 (label 带 (ms) 后缀) */
  const sec = document.querySelector('#sec-' + sid);
  if (sec) {
    [...sec.querySelectorAll('.prow')].forEach(r => {
      if ((r.querySelector('label') || {}).textContent.startsWith(name)) {
        const i = r.querySelector('input'), o = r.querySelector('output');
        if (o) o.textContent = val;
        if (i && document.activeElement !== i) i.value = val;
      }
    });
  }
}
function updateSwUI(sid, val) {
  if (state.sections[sid]) state.sections[sid].sw = val;
  renderBoard();
  const sec = document.querySelector('#sec-' + sid);
  if (sec) {
    const led = sec.querySelector('#led-' + sid);
    if (led) led.classList.toggle('on', val === 1);
    sec.classList.toggle('off', val !== 1);
  }
}
function updateTypeUI(sid, val) {
  if (state.sections[sid]) state.sections[sid].type = val;
  renderBoard();
  buildChains();
}
function typeNames(kind) { return DB[kind] ? DB[kind].names : []; }
function typeInfo(kind, idx) {
  const nm = typeNames(kind)[idx];
  return (DB[kind] && DB[kind].info && DB[kind].info[nm]) || null;
}
/* 归一化参数定义: 静态段用 META, FX 动态段用 FXP */
function normPd(sec, name) {
  if (sec === 'fx1' || sec === 'fx2') {
    const t = secState(sec).type;
    const tn = FXP && FXP.types[t];
    if (!tn) return null;
    const p = tn.params.find(x => x.n === name);
    return p ? { name: p.n, min: p.min, max: p.max, big: p.big } : null;
  }
  const meta = META.sections[sec];
  if (!meta) return null;
  const p = meta.params.find(x => x.name === name);
  return p ? { name: p.name, min: p.min, max: p.max, big: p.tag === 'two7', ro: !!p.ro } : null;
}

/* ---------- 旋钮 ---------- */
const K_CX = 24, K_CY = 22, K_R = 17.5;
function kpt(r, deg) { const a = deg * Math.PI / 180; return [K_CX + r * Math.sin(a), K_CY - r * Math.cos(a)]; }
function kArc(a0, a1) {
  if (a1 - a0 < 0.5) a1 = a0 + 0.5;
  const [x0, y0] = kpt(K_R, a0), [x1, y1] = kpt(K_R, a1);
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${K_R} ${K_R} 0 ${(a1 - a0) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}
function makeKnob(sid, pd) {
  const wrap = document.createElement('div');
  wrap.className = 'knob' + (pd.ro ? ' ro' : '');
  const min = pd.min, max = pd.max, unit = pd.big ? 'ms' : '';
  const [tx0, ty0] = kpt(K_R, -135);
  wrap.innerHTML = `
    <svg width="48" height="44" viewBox="0 0 48 44">
      <path class="kval" d="M ${tx0.toFixed(1)} ${ty0.toFixed(1)} A ${K_R} ${K_R} 0 0 1 ${tx0.toFixed(1)} ${ty0.toFixed(1)}" fill="none" stroke="#e8a33d" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="${K_CX}" cy="${K_CY}" r="12" fill="#1b1e24" stroke="rgba(255,255,255,.22)"/>
      <line class="kptr" x1="${K_CX}" y1="12.5" x2="${K_CX}" y2="18" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
    <span class="klab">${pd.name}</span><span class="kv"></span>`;
  let val = getParam(sid, pd.name, min);
  const kv = wrap.querySelector('.kv'), kp = wrap.querySelector('.kptr'), ka = wrap.querySelector('.kval');
  function paint() {
    const t = Math.max(0.002, Math.min(1, (val - min) / (max - min || 1)));
    const deg = -135 + 270 * t;
    ka.setAttribute('d', kArc(-135, deg));
    const [px0, py0] = kpt(4, deg), [px1, py1] = kpt(10, deg);
    kp.setAttribute('x1', px0.toFixed(1)); kp.setAttribute('y1', py0.toFixed(1));
    kp.setAttribute('x2', px1.toFixed(1)); kp.setAttribute('y2', py1.toFixed(1));
    kv.textContent = val + unit;
  }
  paint();
  let tmr = null;
  wrap.addEventListener('pointerdown', e => {
    if (pd.ro) return;
    e.stopPropagation(); e.preventDefault();
    wrap.setPointerCapture(e.pointerId);
    const y0 = e.clientY, v0 = val;
    const move = ev => {
      const dv = Math.round((y0 - ev.clientY) * (max - min) / 140);
      val = Math.max(min, Math.min(max, v0 + dv));
      paint();
      clearTimeout(tmr);
      tmr = setTimeout(async () => {
        await api('/api/param', { section: sid, param: pd.name, val });
        updateParamUI(sid, pd.name, val, true);
      }, 150);
    };
    const up = () => { wrap.removeEventListener('pointermove', move); wrap.removeEventListener('pointerup', up); };
    wrap.addEventListener('pointermove', move);
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', up, { once: true });
  });
  return wrap;
}

/* ---------- 自定义下拉 (圆润 + 悬停卡片) ---------- */
let ACTIVE_POP = null;
function closePop() { if (ACTIVE_POP) { ACTIVE_POP.remove(); ACTIVE_POP = null; } }
document.addEventListener('pointerdown', e => { if (ACTIVE_POP && !ACTIVE_POP.contains(e.target) && !e.target.closest('.psel')) closePop(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); });
addEventListener('resize', closePop);

function pselect(host, opts) {
  /* opts: {items:[{v,label,color,tag}], value, onPick(v), card(i)->html} */
  host.classList.add('psel');
  host.innerHTML = `<span class="psel-lab"></span>
    <svg width="10" height="7" viewBox="0 0 10 7"><path d="M1 1.5 L5 5.5 L9 1.5" fill="none" stroke="#cfd4db" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  const lab = host.querySelector('.psel-lab');
  const cur = () => opts.items.find(i => i.v === opts.value);
  lab.textContent = cur() ? cur().label : '—';
  host.onclick = e => {
    e.stopPropagation();
    const wasSelf = ACTIVE_POP && ACTIVE_POP._host === host;
    closePop();
    if (wasSelf) return;
    const pop = document.createElement('div');
    pop.className = 'ppop';
    pop._host = host;
    opts.items.forEach((it, idx) => {
      const d = document.createElement('div');
      d.className = 'pitem' + (it.v === opts.value ? ' cur' : '');
      d.innerHTML = `<span class="dot" style="background:${it.color || '#5a6068'}"></span><span class="nm">${it.label}</span>${it.tag ? `<span class="tagh">${it.tag}</span>` : ''}`;
      d.onclick = ev => {
        ev.stopPropagation();
        opts.value = it.v;
        lab.textContent = it.label;
        closePop();
        opts.onPick(it.v);
      };
      d.onmouseenter = () => showCard(it, idx);
      pop.appendChild(d);
    });
    document.body.appendChild(pop);
    const r = host.getBoundingClientRect();
    const ph = Math.min(244, pop.scrollHeight + 12), pw = 200;
    let x = Math.min(r.left, innerWidth - pw - 8), y = r.bottom + 6;
    if (y + ph > innerHeight - 8) y = Math.max(8, r.top - ph - 6);
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
    ACTIVE_POP = pop;
    /* 悬停卡片 */
    const card = document.createElement('div');
    card.className = 'pcard';
    function showCard(it, idx) {
      const html = opts.card ? opts.card(it, idx) : null;
      if (!html) { card.remove(); return; }
      card.innerHTML = html;
      document.body.appendChild(card);
      const cw = 238, ch = card.offsetHeight || 260;
      let cx = x + pw + 10;
      if (cx + cw > innerWidth - 8) cx = Math.max(8, x - cw - 10);
      card.style.left = cx + 'px';
      card.style.top = Math.max(8, Math.min(y, innerHeight - ch - 8)) + 'px';
    }
    pop._card = card;
    pop.remove = (() => { const orig = pop.remove.bind(pop); return () => { card.remove(); orig(); }; })();
  };
  return { set(v) { opts.value = v; lab.textContent = cur() ? cur().label : '—'; } };
}

/* 类型下拉的悬停卡片内容 */
function typeCardHTML(kind, v) {
  const nm = typeNames(kind)[v];
  if (!nm) return '';
  const info = typeInfo(kind, v);
  const art = artSVG(nm, 214, 162);
  let pr = '';
  if (kind === 'fx') {
    const tn = FXP.types[String(v)];
    if (tn && tn.token) {
      pr = (FXP.types[String(v)].params || []).slice(0, 8).map(p => p.n).join(' · ');
      if (FXP.types[String(v)].params.length > 8) pr += ' …';
    } else if (tn && tn.hidden) pr = '隐藏效果 · 参数地址未逆向（仅类型切换）';
  }
  return `<div class="art">${art}</div><h4>${nm}</h4>` +
    (info ? `<div class="cl">复刻：${info.clone}</div><div class="st">风格：${info.style}</div><div class="tp">${info.tip}</div>` : '') +
    (pr ? `<div class="pr">参数：${pr}</div>` : '');
}
/* 构造类型下拉 items */
function typeItems(kind, hiFrom) {
  return typeNames(kind).map((nm, i) => ({
    v: i, label: nm,
    color: (typeof PEDAL_ART !== 'undefined' && PEDAL_ART[nm]) ? PEDAL_ART[nm].c : '#5a6068',
    tag: i >= (hiFrom || 999) ? '隐藏' : '',
  }));
}

/* ---------- 效果器板 ---------- */
function connEl(cls) {
  const d = document.createElement('div');
  d.className = 'conn' + (cls ? ' ' + cls : '');
  return d;
}
function jackEl(label) {
  const d = document.createElement('div');
  d.className = 'jack';
  d.innerHTML = `<div class="ring"></div>${label}`;
  return d;
}
function pedalEl(id) {
  const P = PEDALS[id];
  const el = document.createElement('div');
  el.className = 'pedal draggable';
  el.style.setProperty('--pc', P.color);
  el.dataset.pid = id;

  const secMeta = P.sec ? META.sections[P.sec] : null;
  const ss = P.sec ? secState(P.sec) : {};

  let sub = P.desc, title = P.name + ' · ' + P.desc + '\n可拖动排序';
  if (P.sec && secMeta && secMeta.has_type) {
    const idx = ss.type;
    if (idx !== undefined && idx !== null && typeNames(secMeta.has_type)[idx]) {
      sub = typeNames(secMeta.has_type)[idx];
      const inf = typeInfo(secMeta.has_type, idx);
      if (inf) title = `${P.name} · ${sub}\n复刻: ${inf.clone}\n风格: ${inf.style}\n${inf.tip}`;
    }
  }
  if (id === 'amp') sub = '音箱面板·实验';
  if (id === 'fv') title = 'FV · 表情踏板（实时踏板，无远程参数）';

  el.innerHTML = `<span class="kbadge">☰</span><span class="led" style="display:none"></span>
    <span class="pname">${P.name}</span><span class="psub" title="${title.replace(/"/g, '&quot;')}">${sub}</span>`;
  el.title = title;

  /* 旋钮 */
  const knobs = document.createElement('div');
  knobs.className = 'knobs';
  let kdef = [];
  if (P.sec && (P.sec === 'fx1' || P.sec === 'fx2')) {
    const t = secState(P.sec).type, tn = FXP.types[String(t)];
    if (tn && tn.token && KNOBPICK[tn.token]) {
      kdef = KNOBPICK[tn.token].filter(n => tn.params.some(p => p.n === n)).slice(0, 6);
    }
  } else if (P.sec && PEDAL_KNOBS[P.sec]) {
    kdef = PEDAL_KNOBS[P.sec];
  }
  kdef.forEach(n => {
    const pd = P.sec && normPd(P.sec, n);
    if (pd) knobs.appendChild(makeKnob(P.sec, pd));
  });
  if (knobs.children.length) el.appendChild(knobs);

  /* 脚踏开关 / 常开 */
  if (P.sec && META.sections[P.sec] && state.sections[P.sec] && state.sections[P.sec].sw !== undefined) {
    const fs = document.createElement('div');
    const on = secState(P.sec).sw === 1;
    fs.className = 'footsw' + (on ? ' on' : '');
    fs.title = '开关 (单击切换)';
    if (!on) el.classList.add('off');
    fs.onclick = async e => {
      e.stopPropagation();
      const nv = fs.classList.contains('on') ? 0 : 1;
      await api('/api/section', { section: P.sec, key: 'sw', val: nv });
      updateSwUI(P.sec, nv);
      toast(nv ? `${P.name} 已开启` : `${P.name} 已关闭`);
    };
    el.appendChild(fs);
  } else {
    const t = document.createElement('div');
    t.className = 'alwayson';
    t.textContent = id === 'fv' ? '常开 · 实时' : '常开';
    el.appendChild(t);
  }

  /* 类型下拉 */
  if (P.sec && secMeta && secMeta.has_type) {
    const kind = secMeta.has_type;
    const sel = document.createElement('div');
    pselect(sel, {
      items: typeItems(kind, kind === 'fx' ? 33 : undefined),
      value: secState(P.sec).type,
      card: it => typeCardHTML(kind, it.v),
      onPick: async v => {
        await api('/api/section', { section: P.sec, key: 'type', val: v });
        updateTypeUI(P.sec, v);
        buildSections();
        toast(`${P.name} → ${typeNames(kind)[v]}`);
      },
    });
    el.appendChild(sel);
  }
  el.addEventListener('pointerdown', e => onPedDown(e, id, el));
  return el;
}

function renderBoard() {
  const board = $('#board');
  board.innerHTML = '';
  const order = (state.order && state.order.length === 8) ? state.order : DEFAULT_ORDER8.slice();
  $('#branchChk').checked = !!state.branch;

  /* 序列节点: [dp0] p1 [dp1] p2 ... p8 [dp8]  → 多行排放, 转行处画 SVG 跳线 */
  const wrapW = $('#boardWrap').clientWidth - 24;
  const perRow = Math.max(2, Math.floor((wrapW - 46) / (158 + 30)));
  const rows = [];
  let row = document.createElement('div');
  row.className = 'brow';
  let inRow = 0;
  function newRow() {
    board.appendChild(row);
    rows.push(row);
    row = document.createElement('div');
    row.className = 'brow';
    inRow = 0;
  }
  row.appendChild(jackEl('IN'));
  let firstInRow = true;
  order.forEach((pid, i) => {
    if (inRow >= perRow) newRow();
    const dp = connEl('droppoint' + (firstInRow && inRow === 0 ? ' rowhead' : ''));
    dp.dataset.ins = i;  /* 插入位置 = i (放在此块之前) */
    row.appendChild(dp);
    row.appendChild(pedalEl(pid));
    inRow++;
    firstInRow = false;
  });
  const dpEnd = connEl('droppoint');
  dpEnd.dataset.ins = order.length;
  row.appendChild(dpEnd);
  row.appendChild(jackEl('OUT'));
  board.appendChild(row);
  rows.push(row);
  drawWormlines(rows);

  const n = (state.verified_orders || []).length;
  $('#kbInfo').textContent = n ? `语法库: 已实机验证 ${n} 种排列 ✓` : '';
}

/* ---------- 转行跳线 (patch-cable 外环绕行: 右出 → 底部横穿 → 左入) ---------- */
function drawWormlines(rows) {
  const board = $('#board');
  const old = board.querySelector('svg.wormlayer');
  if (old) old.remove();
  if (!rows || rows.length < 2) return;
  const bb = board.getBoundingClientRect();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'wormlayer');
  svg.setAttribute('width', Math.max(board.scrollWidth, bb.width) + 28);
  svg.setAttribute('height', board.scrollHeight);
  const NS = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < rows.length - 1; i++) {
    const fromPed = rows[i].querySelectorAll('.pedal');
    const toFirst = rows[i + 1].querySelectorAll('.pedal, .jack');
    if (!fromPed.length || !toFirst.length) continue;
    const f = fromPed[fromPed.length - 1].getBoundingClientRect();
    const t = toFirst[0].getBoundingClientRect();
    const fx = f.right - bb.left + 2, fy = f.top + f.height / 2 - bb.top;      /* 末块右端中央 */
    const tx = t.left - bb.left - 5, ty = t.top + t.height / 2 - bb.top;       /* 首块左侧中央 */
    const prevBottom = f.bottom - bb.top;             /* 上一行末块底 */
    const lane = (prevBottom + (t.top - bb.top)) / 2;  /* 行间空隙正中, 不穿任何块 */
    const rightEdge = Math.max(bb.width, f.right - bb.left) + 20;  /* 面板右缘外 */
    const R = 14;                               /* 转角半径 */
    /* 路径: 末块右端 → 右外 → 下到 lane → 横穿到最左 → 下到 ty → 接入首块 */
    const x1 = rightEdge - R, x2 = R + 2;
    const d = `M ${fx} ${fy} L ${x1} ${fy} Q ${rightEdge} ${fy} ${rightEdge} ${fy + R} L ${rightEdge} ${lane - R} Q ${rightEdge} ${lane} ${rightEdge - R} ${lane} L ${x2 + R} ${lane} Q ${x2} ${lane} ${x2} ${lane + R} L ${x2} ${ty - R} Q ${x2} ${ty} ${x2 + R} ${ty} L ${tx} ${ty}`;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#8d95a1');
    path.setAttribute('stroke-width', '3.4');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('opacity', '0.92');
    svg.appendChild(path);
    /* 箭头 (终点朝右) */
    const ah = 9;
    const ar = document.createElementNS(NS, 'polygon');
    ar.setAttribute('points', `${tx + 1},${ty} ${tx - ah},${ty - ah * 0.62} ${tx - ah},${ty + ah * 0.62}`);
    ar.setAttribute('fill', '#b8c0cc');
    svg.appendChild(ar);
    /* 出发点焊点 */
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', fx); dot.setAttribute('cy', fy);
    dot.setAttribute('r', '4.2');
    dot.setAttribute('fill', '#8d95a1');
    svg.appendChild(dot);
  }
  board.appendChild(svg);
}

/* ---------- 拖拽排序 (8 块) ---------- */
let drag = null;
function clearHl() { $$('.conn.droppoint.highlight').forEach(c => c.classList.remove('highlight')); }
function onPedDown(e, id, pedEl) {
  if (e.button !== 0) return;
  if (e.target.closest('.knob, .psel, .footsw, input, button, select')) return;
  drag = { id, pedEl, x0: e.clientX, y0: e.clientY, moved: false, target: null };
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragUp, { once: true });
  window.addEventListener('pointercancel', onDragUp, { once: true });
}
function onDragMove(e) {
  if (!drag) return;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    drag.moved = true;
    drag.pedEl.classList.add('dragging');
    document.body.style.cursor = 'grabbing';
  }
  e.preventDefault();
  clearHl();
  const el = document.elementFromPoint(e.clientX, e.clientY);
  let dp = el && el.closest ? el.closest('.conn.droppoint') : null;
  if (!dp) {
    /* 悬停在某单块上 = 插到它前面 */
    const pd = el && el.closest ? el.closest('.pedal') : null;
    if (pd && pd.previousElementSibling && pd.previousElementSibling.classList.contains('droppoint')) dp = pd.previousElementSibling;
  }
  if (dp) { dp.classList.add('highlight'); drag.target = dp; }
  else drag.target = null;
}
async function onDragUp() {
  window.removeEventListener('pointermove', onDragMove);
  if (!drag) return;
  const { id, pedEl, moved, target } = drag;
  drag = null;
  pedEl.classList.remove('dragging');
  document.body.style.cursor = '';
  clearHl();
  if (!moved || !target) return;
  const order = (state.order && state.order.length === 8) ? state.order.slice() : DEFAULT_ORDER8.slice();
  const ri = order.indexOf(id);
  if (ri < 0) return;
  let ins = parseInt(target.dataset.ins);
  if (isNaN(ins)) return;
  if (ri < ins) ins--;
  order.splice(ri, 1);
  ins = Math.max(0, Math.min(order.length, ins));
  order.splice(ins, 0, id);
  if (order.join() === (state.order || DEFAULT_ORDER8).join()) { renderBoard(); return; }
  await applyOrder(order, state.branch);
}
async function applyOrder(order, branch) {
  toast('正在写入链序… (引擎验证)');
  const r = await api('/api/chain_order', { order, branch });
  if (r.ok) {
    state.order = r.order; state.branch = r.branch;
    state.chain_name = 'custom';
    try {
      const g = await api('/api/grammar');
      state.verified_orders = g.verified.map(v => v.order.join('|') + (v.branch ? '|div' : ''));
    } catch (e) {}
    renderBoard();
    buildChains();
    toast(r.first_verified ? '新排列被引擎接受 ✓ 已入语法库！' : '链序已更新 ✓');
  } else {
    renderBoard();
    toast('引擎未接受，已回弹', true);
    $('#chainAlert').textContent = '引擎拒绝该排列 (回读: ' + (r.back || r.err || '无') + ')';
  }
  return r.ok;
}
$('#branchChk').onchange = async e => {
  const nb = e.target.checked;
  const order = (state.order && state.order.length === 8) ? state.order : DEFAULT_ORDER8.slice();
  const ok = await applyOrder(order, nb);
  if (!ok) e.target.checked = !nb;
};

/* ---------- 预设: 音乐人 → 歌曲 ---------- */
let curArtist = null;
let artistSelRef = null;
function buildPresets() {
  const bar = $('#presets');
  bar.innerHTML = '';
  /* 音乐人选择行 */
  const top = document.createElement('div');
  top.style.cssText = 'display:flex;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap';
  const lab = document.createElement('span');
  lab.style.cssText = 'font-size:12.5px;color:var(--dim)';
  lab.textContent = '音乐人：';
  const host = document.createElement('div');
  host.style.cssText = 'width:230px';
  top.appendChild(lab);
  top.appendChild(host);
  if (!curArtist) curArtist = Object.keys(META.presets)[0];
  artistSelRef = pselect(host, {
    items: Object.keys(META.presets).map(a => ({ v: a, label: a, color: '#8a6d3a' })),
    value: curArtist,
    onPick: v => { curArtist = v; buildSongCards(); },
  });
  bar.appendChild(top);
  /* 歌曲卡片区 */
  const grid = document.createElement('div');
  grid.id = 'songGrid';
  grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px';
  bar.appendChild(grid);
  buildSongCards();
}
function buildSongCards() {
  const grid = $('#songGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const songs = (META.presets[curArtist] || {});
  for (const [song, desc] of Object.entries(songs)) {
    const d = document.createElement('div');
    d.className = 'pbtn';
    d.innerHTML = `<b>${song}</b><span>${desc || ''}</span>`;
    d.onclick = async () => {
      toast('正在写入预设: ' + curArtist + ' · ' + song);
      const r = await api('/api/preset', { artist: curArtist, song });
      if (r.ok) { toast('已写入: ' + song + ' ✓ 弹琴试听 (断电还原)'); refresh(); }
      else toast('预设失败: ' + (r.err || ''), true);
    };
    grid.appendChild(d);
  }
}

/* ---------- 高级面板 ---------- */
function chainTitle(n) {
  return { default: '① 默认链 (延迟染色)', late: '② 延迟后置 (Loop)', div: '③ 并行分支', q1: '④ Q1 变体' }[n] || n;
}
function buildChains() {
  const bar = $('#chainbar');
  bar.innerHTML = '';
  for (const [name, desc] of Object.entries(META.chains)) {
    const d = document.createElement('div');
    d.className = 'chainbtn' + (state.chain_name === name ? ' active' : '');
    d.innerHTML = `<b>${chainTitle(name)}</b><span>${desc}</span>`;
    d.onclick = async () => {
      const r = await api('/api/chain', { chain: name });
      if (r.ok) { toast('链型已切换: ' + chainTitle(name)); refresh(); }
      else { toast('写入未生效', true); $('#chainAlert').textContent = '引擎未接受该 blob (回读: ' + (r.back || '无') + ')'; }
    };
    bar.appendChild(d);
  }
}
function updTypeInfo(sid, kind, idx) {
  const info = typeInfo(kind, idx);
  const el = $('#info-' + sid), tp = $('#tip-' + sid);
  if (!el && !tp) return;
  if (!info) { if (el) el.textContent = ''; if (tp) tp.textContent = ''; return; }
  if (el) el.innerHTML = `复刻: <em>${info.clone}</em>　<span class="style">风格: ${info.style}</span>`;
  if (tp) tp.textContent = '💡 ' + info.tip;
}
function buildSections() {
  const root = $('#sections');
  root.innerHTML = '';
  for (const [sid, sec] of Object.entries(META.sections)) {
    const div = document.createElement('div');
    div.className = 'sec'; div.id = 'sec-' + sid;
    const ss = secState(sid);
    const hasSw = state.sections[sid] && state.sections[sid].sw !== undefined;
    const swOn = ss.sw === 1;
    let html = `<h3><span class="ledsw${swOn ? ' on' : ''}" id="led-${sid}" title="开关"></span>${sec.title}</h3>`;
    if (sec.has_type) {
      html += `<div id="tsel-${sid}" style="margin:2px 0 6px"></div><div class="secinfo" id="info-${sid}"></div><div class="tips" id="tip-${sid}"></div>`;
    }
    html += `<div class="params" id="prm-${sid}"></div>`;
    div.innerHTML = html;
    root.appendChild(div);

    if (sec.has_type) {
      const host = div.querySelector('#tsel-' + sid);
      pselect(host, {
        items: typeItems(sec.has_type, sec.has_type === 'fx' ? 33 : undefined),
        value: ss.type,
        card: it => typeCardHTML(sec.has_type, it.v),
        onPick: async v => {
          await api('/api/section', { section: sid, key: 'type', val: v });
          if (state.sections[sid]) state.sections[sid].type = v;
          updTypeInfo(sid, sec.has_type, v);
          buildSections(); renderBoard();
          toast('类型已切换');
        },
      });
      updTypeInfo(sid, sec.has_type, ss.type);
    }

    const led = div.querySelector('#led-' + sid);
    if (led && hasSw) {
      led.onclick = async () => {
        const nv = led.classList.contains('on') ? 0 : 1;
        await api('/api/section', { section: sid, key: 'sw', val: nv });
        updateSwUI(sid, nv);
        toast(nv ? '已开启' : '已关闭');
      };
      div.classList.toggle('off', !swOn);
    }

    /* 参数: 数值滑杆 + 枚举下拉 */
    const prm = div.querySelector('#prm-' + sid);
    let params = sec.params.map(p => ({ name: p.name, min: p.min, max: p.max, big: p.tag === 'two7', ro: !!p.ro }));
    if (sec.dynamic) {
      const tn = FXP.types[String(ss.type)];
      params = tn ? tn.params.map(p => ({ name: p.n, min: p.min, max: p.max, big: p.big })) : [];
    }
    const enumMap = {};
    if (sec.dynamic) {
      const tn = FXP.types[String(ss.type)];
      if (tn && tn.token && FXP.enums[tn.token]) Object.assign(enumMap, FXP.enums[tn.token]);
    }
    params.forEach(pd => {
      const cur = getParam(sid, pd.name, pd.min);
      if (enumMap[pd.name] && enumMap[pd.name].length > pd.max) { /* 枚举选项不足时退回滑杆 */ }
      if (enumMap[pd.name] && enumMap[pd.name].length >= pd.max + 1) {
        const row = document.createElement('div');
        row.className = 'esel';
        row.innerHTML = `<label style="font-size:11.5px;color:var(--dim);text-align:right">${pd.name}</label><div class="ehost" style="width:200px"></div>`;
        const host = row.querySelector('.ehost');
        pselect(host, {
          items: enumMap[pd.name].map((o, i) => ({ v: i, label: o, color: '#4a5160' })),
          value: cur,
          onPick: async v => {
            await api('/api/param', { section: sid, param: pd.name, val: v });
            if (state.sections[sid] && state.sections[sid].p) state.sections[sid].p[pd.name] = v;
            renderBoard();
          },
        });
        prm.appendChild(row);
        return;
      }
      const row = document.createElement('div');
      row.className = 'prow';
      row.innerHTML = `<label>${pd.name}${pd.big ? '(ms)' : ''}</label>
        <input type="range" ${pd.ro ? 'disabled' : ''} min="${pd.min}" max="${pd.max}" value="${cur}" step="${pd.big ? 10 : 1}">
        <output>${cur}</output>`;
      const rng = row.querySelector('input'), out = row.querySelector('output');
      let tmr = null;
      rng.oninput = () => {
        out.textContent = rng.value;
        clearTimeout(tmr);
        tmr = setTimeout(async () => {
          const v = parseInt(rng.value);
          await api('/api/param', { section: sid, param: pd.name, val: v });
          updateParamUI(sid, pd.name, v, false);
        }, 150);
      };
      prm.appendChild(row);
    });
  }
}

/* ---------- 刷新与轮询 ---------- */
async function pollStatus() {
  try {
    const s = await api('/api/status');
    const el = $('#status');
    el.textContent = s.status;
    el.className = s.connected ? 'ok' : (s.status.includes('失败') || s.status.includes('未找到') || s.status.includes('缺少') ? 'bad' : '');
    $('#btnConnect').textContent = s.connected ? '已连接' : '连接音箱';
  } catch (e) { $('#status').textContent = '服务未运行'; }
}
setInterval(pollStatus, 3000);

async function refresh() {
  if (!(await api('/api/status')).connected) return;
  try {
    const s = await api('/api/state');
    if (s && !s.error) {
      state = s;
      renderBoard();
      buildChains();
      buildSections();
      $('#rawBlob').value = s.chain || '';
    }
  } catch (e) { console.warn(e); }
}

/* ---------- 启动 ---------- */
(async function init() {
  META = await api('/api/meta');
  DB = await api('/api/db');
  FXP = await api('/api/fxparams');
  renderBoard();
  buildPresets();
  buildChains();
  buildSections();
  pollStatus();
  refresh();
  addEventListener('resize', () => renderBoard());
})();

$('#btnConnect').onclick = async () => {
  $('#btnConnect').textContent = '连接中…';
  const r = await api('/api/connect', {});
  toast(r.ok ? '已连接 KATANA-AIR ✓' : r.status, !r.ok);
  pollStatus();
  if (r.ok) refresh();
};
$('#btnRefresh').onclick = () => { refresh(); toast('状态已刷新'); };
$('#btnRaw').onclick = async () => {
  const raw = $('#rawBlob').value.replace(/\s+/g, '');
  if (raw.length !== 40) { toast('需要 40 位 hex (20 字节)', true); return; }
  const r = await api('/api/chain', { raw });
  toast(r.ok ? '原始 blob 写入成功 ✓' : '引擎未接受 (回读: ' + (r.back || '无') + ')', !r.ok);
  refresh();
};
