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
  delay2:  { sec: 'delay2',  name: 'DLY2',    color: '#6a4a93', desc: '第二延迟' },
  eq:      { sec: 'eq',      name: 'EQ',      color: '#3a6b8a', desc: '均衡' },
  amp:     { sec: 'amp',     name: 'AMP',     color: '#a34f4f', desc: '音箱面板' },
  ns:      { sec: 'ns',      name: 'NS',      color: '#5a8a5a', desc: '降噪' },
  fv:      { sec: null,      name: 'FV',      color: '#8a8a5a', desc: '音量踏板' },
  rev:     { sec: 'reverb',  name: 'REV',     color: '#4f7a9a', desc: '混响' },
  tuner:   { sec: null,      name: 'TUNER',   color: '#233020', desc: '流光调音' },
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
  booster: ['DRIVE', 'BOTTOM', 'TONE', 'SOLO', 'SOLO LEVEL', 'EFFECT LEVEL', 'DIRECT MIX'],  /* = 面板全 7 参数 */
  delay: ['TIME', 'FEEDBACK', 'HIGH CUT', 'EFFECT LEVEL', 'DIRECT MIX'],
  reverb: ['TIME', 'DENSITY', 'EFFECT LEVEL', 'DIRECT MIX'],
  amp: ['GAIN', 'VOLUME', 'BASS', 'MIDDLE', 'TREBLE', 'PRESENCE'],
  ns: ['THRESHOLD', 'RELEASE'],
  delay2: ['TIME', 'FEEDBACK', 'EFFECT LEVEL', 'DIRECT MIX'],
  eq: ['LOW GAIN', 'LOW-MID GAIN', 'HIGH-MID GAIN', 'HIGH GAIN', 'LEVEL'],
};

/* 旋钮参数用途说明 (悬停卡片展示) */
const PARAM_TIPS = {
  'DRIVE': '过载量：往右拧失真更重、颗粒感更强；清音转向左。',
  'TONE': '音色明暗：往右更亮、往左更暗，影响整体亮度。',
  'BOTTOM': '低频补偿：往右拧低频更厚实，低音弦更饱满。',
  'SOLO': '独奏开关：开启后切换到独奏音色。',
  'SOLO LEVEL': '独奏音量：SOLO 开启时补偿的音量。',
  'EFFECT LEVEL': '效果电平：该效果混入的音量，越大越“湿”，0 即听不到效果。',
  'DIRECT MIX': '干信号直通：原始吉他声与效果声的混合比例。',
  'TIME': '延迟时间：两次回声之间的间隔（毫秒）。',
  'FEEDBACK': '反馈：回声重复次数，越大余音越长，过大易啸叫。',
  'HIGH CUT': '回声高频切：切掉回声中的高频，让回声更暗、更复古自然。',
  'DENSITY': '混响密度：空间感的厚实度，越大越像小而紧的房间。',
  'GAIN': '增益：从清音到破音的总驱动量，音箱音色的核心。',
  'VOLUME': '总音量：音箱输出大小，调大声而不改变音色。',
  'BASS': '低频：低音弦的厚度与人声音段的下盘。',
  'MIDDLE': '中频：中音厚度，演出穿透力与领奏存在感的关键。',
  'TREBLE': '高频：明亮度，单线圈言听上的“清甜感”。',
  'PRESENCE': '通透度：超高频，控制声音的通透与颗粒边界。',
  'THRESHOLD': '阈值：只有超过该值的信号才被放行/压缩；降噪中越大越不灵敏。',
  'RELEASE': '释放：信号停止后效果关闭的快慢；越快收尾越干净。',
  'RATE': '速率：调制波动的快慢，合唱/骤音的摆动速度。',
  'RANGE': '八度范围：上下八度合成的覆盖区间，决定音色加厚的宽度。',
  'SOLO': '独奏开关：开启后切换到独奏音色档位。',
  'POLAR': '极性：滤波器响应方向。',
  'WAVE': '波形：合成音的振荡波形选择。',
  'TYPE': '子类型档位：该效果的内部模式选择，点击循环切换。',
  'LOW-MID Q': '中低频 Q 值：EQ 峰的宽窄，值越大峰越窄（点击循环切换）。',
  'HIGH-MID Q': '中高频 Q 值：EQ 峰的宽窄，值越大峰越窄（点击循环切换）。',
  'PS1:MODE': '移调声 1 模式：移调/固定音阶等工作方式档位。',
  'PS2:MODE': '移调声 2 模式：第二移调声的工作方式档位。',
  'VOWEL1': '元音 1：人声模拟的第一元音档位（A/E/I/O/U）。',
  'VOWEL2': '元音 2：人声模拟的第二元音档位（A/E/I/O/U）。',
  'SCRIPT': '脚本：复古单块的两个经典版本档位。',
  'DEPTH': '深度：调制波动的幅度，越大效果越明显。',
  'LEVEL': '电平：该效果输出音量。',
  'SENS': '灵敏度：触弦后效果的触发难易，越小越容易被触发。',
  'RISE TIME': '起音时间：从静音到响起的渐入速度（慢起音效果核心参数）。',
  'SUSTAIN': '延音：压缩后音符持续的长短，越大越长。',
  'ATTACK': '起音：压缩对拨弦瞬态的反应，高值保留指弹颗粒。',
  'PEAK': '峰值：滤波扫频的共鸣强度，越大“鸡叫”越尖。',
  'FREQ': '滤波频率：扫频的中心频点。',
  'FREQUENCY': '频率：环调制的载波频率，决定金属感的音高。',
  'PEDAL POS': '踏板位置：当前踏板所在位置。',
  'PEDAL MIN': '踏板最小位：踏板踩到底对应的最小值。',
  'PEDAL MAX': '踏板最大位：踏板抬起到顶对应的最大值。',
  'RATIO': '压缩比：压缩强度，越大动态越平。',
  'RESONANCE': '共鸣：滤波器的尖峰锐度，越大越“啸叫感”。',
  'CUTOFF': '截止频率：滤波开始衰减的频点。',
  'FILTER DEPTH': '滤波深度：滤波器随输入摆动的幅度。',
  'SYNTH LEVEL': '合成音电平：合成音色的音量。',
  'BODY': '琴体感：模拟木吉他的共鸣厚度。',
  'LOW': '低频：低频段增益。', 'HIGH': '高频：高频段增益。',
  'WAVE SHAPE': '波形：骤音的波形形状。',
  'TRIGGER SENS': '触发灵敏度：节奏切分效果的触发难度。',
  'SPEED': '速度：相位/骤音扫动速度。',
  'MANUAL': '手动相位：扫频的中心位置。',
  'WIDTH': '宽度：扫频覆盖的频宽。',
  'REGEN.': '再生反馈：效果反馈回输入的量。',
  'LOW RATE': '低频段速率：双段合唱中低频段的摆动速度。',
  'LOW DEPTH': '低频段深度：双段合唱中低频段的摆动幅度。',
  'HIGH RATE': '高频段速率：双段合唱中高频段的摆动速度。',
  'HIGH DEPTH': '高频段深度：双段合唱中高频段的摆动幅度。',
  'HIGH LEVEL': '高频段电平：双段合唱中高频段的音量。',
  'PS1:PITCH': '移调音程：升/降的半音数。',
  'PS1:FINE': '移调微调：音程的微调，用于非标准音。',
  'PS1:LEVEL': '移调声电平：移调后的声音音量。',
  'PS1:FEEDBACK': '移调反馈：移调声循环的量。',
  'HR1:LEVEL': '和声 1 音量：第一和声音阶的音量。',
  'HR2:LEVEL': '和声 2 音量：第二和声音阶的音量。',
  'HR1:FEEDBACK': '和声 1 反馈：第一和声循环的量。',
  'HR2:FEEDBACK': '和声 2 反馈：第二和声循环的量。',
  'LOW GAIN': '低频段增益：EQ 低频频段提升/衰减。',
  'LOW-MID GAIN': '中低频段增益：EQ 中低频提升/衰减。',
  'HIGH-MID GAIN': '中高频段增益：EQ 中高频提升/衰减。',
  'HIGH CUT (EQ)': 'EQ 高频切：切掉指定频率以上部分。',
  'LOW CUT': '低频切：切掉指定频率以下部分，让音色更干净。',
  'LEVEL (EQ)': 'EQ 总电平：均衡后的音量补偿。',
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
  if (!state.sections[sid]) state.sections[sid] = {};   /* 初始化未加载设备状态时也要记住, 否则重绘弹回旧值 */
  state.sections[sid].sw = val;
  renderBoard();
  const sec = document.querySelector('#sec-' + sid);
  if (sec) {
    const led = sec.querySelector('#led-' + sid);
    if (led) led.classList.toggle('on', val === 1);
    sec.classList.toggle('off', val !== 1);
  }
}
function updateTypeUI(sid, val) {
  if (!state.sections[sid]) state.sections[sid] = {};   /* 同上: 首次切类型不丢状态 */
  state.sections[sid].type = val;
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
const K_CX = 29, K_CY = 25, K_R = 20.5;
function kpt(r, deg) { const a = deg * Math.PI / 180; return [K_CX + r * Math.sin(a), K_CY - r * Math.cos(a)]; }
function kArc(a0, a1) {
  if (a1 - a0 < 0.5) a1 = a0 + 0.5;
  const [x0, y0] = kpt(K_R, a0), [x1, y1] = kpt(K_R, a1);
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${K_R} ${K_R} 0 ${(a1 - a0) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}
/* ---------- 旋钮悬停说明卡 (与类型下拉卡片同风格) ---------- */
/* 单块用途介绍 (悬停头部显示) */
const BLOCK_TIPS = {
  booster: '过载/失真单块：决定音色的“脏”与力度。放在链首（吉他后）最自然，模拟真实效果器板上“单块过载推音箱”的经典接法。轻 DRIVE 当 Boost 提升音量与颗粒，重 DRIVE 就是主失真。',
  fx1: 'MOD 调制效果槽①：合唱、相位、颤音、压缩等 37 种效果，为音色加“运动感”。经典位置在过载后、混响前——合唱让音色变宽，相位适合复古扫频，压缩适合清音律动。',
  fx2: 'MOD 调制效果槽②：与 FX1 同表 37 种效果，可叠 FX1 组出复杂声场（如 2x2CHORUS 双段合唱）。拖到延迟前/后会改变它听起来的性格。',
  dly: '延迟：回声与空间感的骨架。TIME 定间隔，FEEDBACK 定重复次数，EFFECT LEVEL 定湿度。放在 AMP 后（Loop 位置）回声干净无染色，放 AMP 前则回声跟着一起过载，更复古。',
  amp: '音箱面板：音色的心脏，但 AIR 的 AMP 段是物理旋钮直控（区别于 KATANA-50/100）——板上 6 个旋钮为实时位置回显（只读），请在音箱上转动；调法：先 GAIN 定清音→破音量，再 BASS/MIDDLE/TREBLE/PRESENCE 塑形，VOLUME 定总音量。并行分支 (div) 模式下本段与干声并行汇合，更通透。',
  ns: '降噪：无演奏时把信号“门”住。放链尾 (AMP 后) 拦音箱底噪是出厂默认；拖到链头可拦拾音器哼声（单线圈有意义）。THRESHOLD 定门限——太大误伤尾音，RELEASE 定关门快慢。',
  fv: '音量踏板：实时踏板控制总音量（无远程参数，不上板）。',
  rev: '混响：空间感的最后润色，通常放链尾。TIME 定空间大小，DENSITY 定密度（小板→大厅），EFFECT LEVEL 定湿度。日系轻音色建议低湿度短板混响。',
  delay2: '第二延迟：引擎内的独立备联延迟单元（固定链位、不参与拖拽排序）。常用来与主延迟组成双延迟声场：主延迟短反馈、它长间隔，后摇音海的另一半。',
  eq: '均衡：全局音色手术台（固定链位、不参与拖拽排序）。四段增益 + 总电平，用于弥补耳机/场地频响；小幅调整（±5）比大起大落更musical。',
  tuner: '链头调音单块：踩圆形开关开启，弹响任意弦，LED 流光居中变绿即为音准。音箱实时回传音高（BTS 调音协议逆向）；显示层支持移调与 A= 参考换算，音箱仍按标准音检测。真实效果器板上调音器习惯放链首，取干净原始信号调音。',
};

let KNOB_CARD = null;
function hideKnobCard() { if (KNOB_CARD) { KNOB_CARD.remove(); KNOB_CARD = null; } }
function showKnobCard(wrap, sid, pd, getVal) {
  hideKnobCard();
  const tip = PARAM_TIPS[pd.name] ||
    (pd.name.endsWith('GAIN') ? 'EQ 频段增益：提升/衰减该频段。' : '该效果的参数，作用取决于所在效果类型。');
  const unit = pd.big ? 'ms' : '';
  let extra;
  if (pd.ro && sid === 'amp') extra = '只读：AMP 面板为物理旋钮直控音色（实测 BLE 写入不驱动 DSP，官方 BTS 同样不支持）；此处实时回显旋钮位置，请在音箱上调整。';
  else if (pd.ro) extra = '该参数地址受引擎保护，只读。';
  else extra = '在旋钮上按住并上下拖动即可调整。';
  const card = document.createElement('div');
  card.className = 'kcard';
  card.innerHTML = `<h4>${pd.name}${pd.ro ? '<span class="kro">只读</span>' : ''}</h4>` +
    `<div class="cl">${tip}</div>` +
    `<div class="st">范围 ${pd.min} ~ ${pd.max}${unit} · 当前 ${getVal()}${unit}</div>` +
    `<div class="tp">${extra}</div>`;
  document.body.appendChild(card);
  const r = wrap.getBoundingClientRect();
  const cw = 226, ch = card.offsetHeight || 100;
  let x = Math.max(8, Math.min(r.left + r.width / 2 - cw / 2, innerWidth - cw - 8));
  let y = r.bottom + 8;
  if (y + ch > innerHeight - 8) y = Math.max(8, r.top - ch - 8);
  card.style.left = x + 'px'; card.style.top = y + 'px';
  KNOB_CARD = card;
}

function showPedalCard(el, id, sub, typeInf) {  hideKnobCard();
  const P = PEDALS[id];
  const tip = BLOCK_TIPS[id] || '';
  let html = `<h4>${P.name}${sub && sub !== P.desc ? ` <span class="ksub">${sub}</span>` : ''}</h4>`;
  if (typeInf) html += `<div class="ktyp">复刻 ${typeInf.clone} · ${typeInf.style}</div>`;
  html += `<div class="cl">${tip}</div><div class="tp">拖住单块空白处可改变链序 · 底部胶囊切换效果类型 · 旋钮悬停有参数讲解</div>`;
  const card = document.createElement('div');
  card.className = 'kcard';
  card.innerHTML = html;
  document.body.appendChild(card);
  const r = el.getBoundingClientRect();
  const cw = 250, ch = card.offsetHeight || 120;
  let x = Math.max(8, Math.min(r.left + r.width / 2 - cw / 2, innerWidth - cw - 8));
  let y = r.bottom + 8;
  if (y + ch > innerHeight - 8) y = Math.max(8, r.top - ch - 8);
  card.style.left = x + 'px'; card.style.top = y + 'px';
  KNOB_CARD = card;
}

/* 离散档位参数 (值域跨度 1~8): GE-7 式垂直滑杆 — 点击循环切下一档 (最高档→第一档) */
function makeSteps(sid, pd) {
  const wrap = document.createElement('div');
  wrap.className = 'knob steps';
  const min = pd.min, max = pd.max, N = max - min + 1;
  let val = getParam(sid, pd.name, min);
  const labels = N === 2 ? ['OFF', 'ON'] : Array.from({ length: N }, (_, i) => String(i + 1));
  /* 槽高按档数拉伸 (每档 ≥10px) 但封顶 56: 滑杆单元格高度与普通旋钮行持平, 两排布局不越过底部开关线 */
  const slotH = Math.min(56, Math.max(34, N * 10 + 8));
  const yOf = i => 3 + (slotH - 10) * (N === 1 ? 0 : i / (N - 1));
  const showNum = N >= 2 && N <= 3;
  wrap.innerHTML = `<div class="fader" style="height:${slotH + 2}px">
      <div class="fader-scale">${labels.map((lb, i) => `<i class="ftk" style="top:${(yOf(i) + 4.5).toFixed(1)}px"><b></b>${showNum ? lb : ''}</i>`).join('')}</div>
      <div class="fader-slot" style="height:${slotH}px"><span class="fthumb" style="top:${yOf(val - min).toFixed(1)}px"></span></div>
    </div><span class="klab nowrap">${pd.name}</span><span class="kv"></span>`;
  const kv = wrap.querySelector('.kv'), thumb = wrap.querySelector('.fthumb');
  function paint(v) {
    thumb.style.top = yOf(v - min).toFixed(1) + 'px';
    kv.textContent = labels[v - min];
  }
  paint(val);
  /* 点击整个控件 → 循环切下一档 (最高→第一) */
  wrap.addEventListener('pointerdown', async e => {
    e.stopPropagation(); e.preventDefault();
    if (pd.ro) return;
    const nv = val >= max ? min : val + 1;
    paint(nv);
    const r = await api('/api/param', { section: sid, param: pd.name, val: nv });
    if (!r.ok) { paint(val); toast('写入失败: ' + (r.err || '未知'), true); return; }
    val = nv;
    updateParamUI(sid, pd.name, val, true);
  });
  wrap.addEventListener('mouseenter', () => showKnobCard(wrap, sid, pd, () => labels[val - min] + ' (点击切换下一档)'));
  wrap.addEventListener('mouseleave', hideKnobCard);
  return wrap;
}

function makeKnob(sid, pd) {
  /* 离散小值域参数 (跨度 1~8, 如 TYPE/MODE/RANGE/SOLO/Q) 一律滑杆 */
  if (!pd.ro && !pd.big && (pd.max - pd.min) >= 1 && (pd.max - pd.min) <= 8) return makeSteps(sid, pd);
  const wrap = document.createElement('div');
  wrap.className = 'knob' + (pd.ro ? ' ro' : '');
  const min = pd.min, max = pd.max, unit = pd.big ? 'ms' : '';
  const [tx0, ty0] = kpt(K_R, -135);
  wrap.innerHTML = `
    <svg width="58" height="48" viewBox="0 0 58 48">
      <path class="kval" d="M ${tx0.toFixed(1)} ${ty0.toFixed(1)} A ${K_R} ${K_R} 0 0 1 ${tx0.toFixed(1)} ${ty0.toFixed(1)}" fill="none" stroke="#e8a33d" stroke-width="4" stroke-linecap="round"/>
      <circle cx="${K_CX}" cy="${K_CY}" r="13.5" fill="#1b1e24" stroke="rgba(255,255,255,.22)"/>
      <line class="kptr" x1="${K_CX}" y1="14" x2="${K_CX}" y2="20.5" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
    <span class="klab${(() => { const n = pd.name;
        if (!n.includes(' ') && n.length <= 11) return n.length >= 9 ? ' nowrap sm' : ' nowrap';
        if (n.includes(' ') && n.length <= 15) return ' sm';   /* 长名缩字号保 2 行内, 杜绝 3 行把排高顶过底部开关线 */
        return ''; })()}">${pd.name}</span><span class="kv"></span>`;
  let val = getParam(sid, pd.name, min);
  const kv = wrap.querySelector('.kv'), kp = wrap.querySelector('.kptr'), ka = wrap.querySelector('.kval');
  function paint() {
    const t = Math.max(0.002, Math.min(1, (val - min) / (max - min || 1)));
    const deg = -135 + 270 * t;
    ka.setAttribute('d', kArc(-135, deg));
    const [px0, py0] = kpt(4.5, deg), [px1, py1] = kpt(11, deg);
    kp.setAttribute('x1', px0.toFixed(1)); kp.setAttribute('y1', py0.toFixed(1));
    kp.setAttribute('x2', px1.toFixed(1)); kp.setAttribute('y2', py1.toFixed(1));
    kv.textContent = val + unit;
  }
  paint();
  wrap.addEventListener('mouseenter', () => showKnobCard(wrap, sid, pd, () => val));
  wrap.addEventListener('mouseleave', hideKnobCard);
  let tmr = null;
  wrap.addEventListener('pointerdown', e => {
    if (pd.ro) return;
    e.stopPropagation(); e.preventDefault();
    wrap.setPointerCapture(e.pointerId);
    const y0 = e.clientY, v0 = val;
    const move = ev => {
      const dv = Math.round((y0 - ev.clientY) * (max - min) / 170);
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
  const art = artSVG(nm, 238, 180);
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
/* 单块旋钮列表: 与高级面板参数一致; 普通旋钮先排, 滑杆集中排尾部 (不交错) */
function knobListFor(id) {
  const P = PEDALS[id];
  if (!P.sec) return [];
  let all = [];
  if (P.sec === 'fx1' || P.sec === 'fx2') {
    const t = secState(P.sec).type, tn = FXP && FXP.types[String(t)];
    all = (tn && tn.params) ? tn.params.map(p => p.n) : [];
  } else {
    all = PEDAL_KNOBS[P.sec] || [];
  }
  const isStep = n => {
    const pd = normPd(P.sec, n);
    return pd && !pd.ro && !pd.big && (pd.max - pd.min) >= 1 && (pd.max - pd.min) <= 8;
  };
  return [...all.filter(n => !isStep(n)), ...all.filter(isStep)];
}
/* 大方块列数: >6 参数加宽; 分档让全尺寸旋钮不超过 2 排 (360 高内不侵占底部开关/下拉固定区) */
function bigboxCols(n) {
  if (n <= 6) return 3;
  if (n <= 8) return 4;
  if (n <= 10) return 5;
  if (n <= 12) return 6;
  return 8;
}
function pedalUnitW(id) {
  const n = knobListFor(id).length;
  if (n <= 6) return 238;                      /* 标准块 200 + 连接 38 */
  const w = { 3: 200, 4: 285, 5: 320, 6: 381, 8: 531 }[bigboxCols(n)] || 285;
  return w + 38;
}

function pedalEl(id, opts) {
  opts = opts || {};
  const P = PEDALS[id];
  const el = document.createElement('div');
  el.className = 'pedal' + (opts.static ? ' static' : ' draggable');
  el.style.setProperty('--pc', P.color);
  el.dataset.pid = id;

  const secMeta = P.sec ? META.sections[P.sec] : null;
  const ss = P.sec ? secState(P.sec) : {};

  let sub = P.desc;
  let typeInf = null;
  if (P.sec && secMeta && secMeta.has_type) {
    const idx = ss.type;
    if (idx !== undefined && idx !== null && typeNames(secMeta.has_type)[idx]) {
      sub = typeNames(secMeta.has_type)[idx];
      typeInf = typeInfo(secMeta.has_type, idx);
    }
  }
  if (id === 'amp') sub = '音箱面板·只读回显';

  el.innerHTML = `<span class="kbadge">${opts.static ? '◆' : '☰'}</span><span class="led" style="display:none"></span>
    <span class="pname">${P.name}</span><span class="psub">${sub}</span>`;

  /* 单块悬停介绍: 头部区域 (☰/名称/副标) */
  el.querySelectorAll('.kbadge, .pname, .psub').forEach(x => {
    x.addEventListener('mouseenter', () => showPedalCard(el, id, sub, typeInf));
    x.addEventListener('mouseleave', hideKnobCard);
  });

  /* 旋钮+滑杆同一网格: 滑杆排最前 (最上最左), 旋钮随后 — 同行混排不额外占高, 参数多时以列数适配 */
  const kdef = knobListFor(id);
  const isStepName = n => { const pd = P.sec && normPd(P.sec, n); return pd && !pd.ro && !pd.big && (pd.max - pd.min) >= 1 && (pd.max - pd.min) <= 8; };
  const stepNames = kdef.filter(isStepName);
  const knobNames = kdef.filter(n => !isStepName(n));
  const total = kdef.length;
  /* 列数自适应: 全尺寸旋钮排 2 排; 更多则密排 mini 旋钮 (5 排再压一档)。
     脚踏开关/类型下拉绝对定位在块底固定水平线, 任何参数量都不会被遮挡 (v3.18 实测 7 参数 b3 溢出 47px) */
  const cols = bigboxCols(total);
  const rows = Math.ceil(total / cols);
  if (rows > 2) el.classList.add('dense');
  if (rows > 4) el.classList.add('r5');
  if (total > 6) el.classList.add('bigbox', 'b' + cols);
  const knobs = document.createElement('div');
  knobs.className = 'knobs' + (total === 2 ? ' knobs2' : '');   /* 双控件单块 (如 NS): 左右对称拉开 */
  stepNames.forEach(n => { const pd = P.sec && normPd(P.sec, n); if (pd) knobs.appendChild(makeKnob(P.sec, pd)); });   /* 滑杆最左 */
  knobNames.forEach(n => { const pd = P.sec && normPd(P.sec, n); if (pd) knobs.appendChild(makeKnob(P.sec, pd)); });
  if (knobs.children.length) el.appendChild(knobs);

  /* 脚踏开关 / 常开 (由 META.has_sw 驱动, 与设备连接状态解耦) */
  if (P.sec && META.sections[P.sec] && META.sections[P.sec].has_sw) {
    const fs = document.createElement('div');
    const on = secState(P.sec).sw === 1;
    fs.className = 'footsw' + (on ? ' on' : '');
    fs.title = '开关 (单击切换)';
    if (!on) el.classList.add('off');
    fs.onclick = async e => {
      e.stopPropagation();
      const nv = fs.classList.contains('on') ? 0 : 1;
      const r = await api('/api/section', { section: P.sec, key: 'sw', val: nv });
      if (!r.ok) { toast('写入失败: ' + (r.err || '未知'), true); return; }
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
        const r = await api('/api/section', { section: P.sec, key: 'type', val: v });
        if (!r.ok) { toast('写入失败: ' + (r.err || '未知'), true); renderBoard(); return; }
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
  const order8 = (state.order && state.order.length === 8) ? state.order : DEFAULT_ORDER8.slice();
  const order = order8.filter(p => p !== 'fv');   /* FV 音量踏板无远程参数, 固定链位不再上板 */
  $('#branchChk').checked = !!state.branch;

  /* 序列节点: [dp0] p1 [dp1] p2 ... p7 [dp7]  → 多行排放, 转行处画 SVG 跳线 */
  /* 按实际宽度累计换行: pedalUnitW 按各块参数量分档 (200/285/320/381/531 + 连接 38); DLY2/EQ 立架在板外 */
  const avail = $('#boardWrap').clientWidth - 84;
  const rows = [];
  let row = document.createElement('div');
  row.className = 'brow';
  let inRow = 0, wUsed = 0, hideHead = false;
  function newRow() {
    board.appendChild(row);
    rows.push(row);
    row = document.createElement('div');
    row.className = 'brow';
    inRow = 0; wUsed = 0;
    hideHead = true;   /* 新行首进线交给跳线, dp 只留拖拽占位 */
  }
  const inj = jackEl('IN');
  inj.classList.add('jack-in');   /* 出流悬挂行首外侧, 两行单块 x 起点因此完全对齐 */
  row.appendChild(inj);
  /* 链头 TUNER 调音单块: 固定第一链位 IN → TUNER → 音色链, 不参与拖拽; 占宽计入行预算 */
  wUsed = 238;   /* TUNER(200) + 进线连线(38); 出线由首个 droppoint 自带 */
  inRow = 1;     /* TUNER 本身占一格: 不设 1 的话下一块会命中"每行至少一块"的例外而硬挤进本行 (窄窗溢出) */
  row.appendChild(connEl());
  row.appendChild(getTunerPedal());
  order.forEach((pid, i) => {
    const unit = pedalUnitW(pid);
    if (inRow > 0 && wUsed + unit > avail) newRow();   /* 放不下即转行 (每行至少 1 块) */
    const dp = connEl('droppoint' + (hideHead ? ' rowhead' : ''));
    hideHead = false;
    dp.dataset.ins = i;  /* 插入位置 = i (放在此块之前) */
    row.appendChild(dp);
    row.appendChild(pedalEl(pid));
    inRow++; wUsed += unit;
  });
  if (inRow > 0 && wUsed + 92 > avail) newRow();   /* 末尾 dp+OUT 放不下则提前转行 */
  const dpEnd = connEl('droppoint');
  dpEnd.dataset.ins = order.length;
  row.appendChild(dpEnd);
  row.appendChild(jackEl('OUT'));
  board.appendChild(row);
  rows.push(row);

  /* 右侧立架: EQ / DLY2 (引擎链 blob 无此二块, 固定链位, 不参与拖拽) */
  const rack = $('#sideRack');
  rack.innerHTML = '';
  const tag = document.createElement('div');
  tag.className = 'fixed-tag';
  tag.textContent = '固定串联单元 · 不可拖拽';
  rack.appendChild(tag);
  ['delay2', 'eq'].forEach(pid => rack.appendChild(pedalEl(pid, { static: true })));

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
  svg.setAttribute('width', bb.width);   /* 路径全部限制在面板可视区内, 杜绝右溢截断 */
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
    const STUB = 48;                            /* 出线/入线横向长度保持一致 */
    const rightEdge = Math.min(fx + STUB, bb.width - 6);  /* 末块右侧外环绕, 不超出面板可视区 */
    const R = 14;                               /* 转角半径 */
    /* 路径: 末块右端 → 右外 → 下到 lane → 横穿到最左 → 下到 ty → 接入首块 */
    const x1 = rightEdge - R, x2 = Math.max(tx - STUB, 6);
    const d = `M ${fx} ${fy} L ${x1} ${fy} Q ${rightEdge} ${fy} ${rightEdge} ${fy + R} L ${rightEdge} ${lane - R} Q ${rightEdge} ${lane} ${rightEdge - R} ${lane} L ${x2 + R} ${lane} Q ${x2} ${lane} ${x2} ${lane + R} L ${x2} ${ty - R} Q ${x2} ${ty} ${x2 + R} ${ty} L ${tx} ${ty}`;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#8d95a1');
    path.setAttribute('stroke-width', '4.2');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('opacity', '0.92');
    svg.appendChild(path);
    /* 箭头 (终点朝右) */
    const ah = 11;
    const ar = document.createElementNS(NS, 'polygon');
    ar.setAttribute('points', `${tx + 1},${ty} ${tx - ah},${ty - ah * 0.62} ${tx - ah},${ty + ah * 0.62}`);
    ar.setAttribute('fill', '#b8c0cc');
    svg.appendChild(ar);
    /* 出发点焊点 */
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', fx); dot.setAttribute('cy', fy);
    dot.setAttribute('r', '5');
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
  const full = (state.order && state.order.length === 8) ? state.order.slice() : DEFAULT_ORDER8.slice();
  const vis = full.filter(x => x !== 'fv');   /* 板面可见 7 块 */
  const ri = vis.indexOf(id);
  if (ri < 0) return;
  /* 记住 FV 在全链中的相邻块, 拖拽后放回原链位 (FV 不上板) */
  const fi = full.indexOf('fv');
  let fvPrev = null, fvNext = null;
  for (let k = fi - 1; k >= 0; k--) if (full[k] !== id) { fvPrev = full[k]; break; }
  for (let k = fi + 1; k < full.length; k++) if (full[k] !== id) { fvNext = full[k]; break; }
  let ins = parseInt(target.dataset.ins);
  if (isNaN(ins)) return;
  if (ri < ins) ins--;
  vis.splice(ri, 1);
  ins = Math.max(0, Math.min(vis.length, ins));
  vis.splice(ins, 0, id);
  const order = [];
  let placed = false;
  for (const x of vis) {
    if (x === fvPrev) { order.push(x, 'fv'); placed = true; }
    else order.push(x);
  }
  if (!placed) {
    const ni = fvNext ? order.indexOf(fvNext) : order.length;
    order.splice(ni < 0 ? order.length : ni, 0, 'fv');
  }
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

/* ---------- 预设: 音色菜单(音乐人/我的) → 歌曲, 支持保存与更新 ---------- */
let curArtist = null;
let artistSelRef = null;
let UP = { menus: {}, overrides: {} };   /* 用户自建菜单 + 内建覆盖 (/api/user_presets) */
let activeP = null;                      /* 当前使用中的预设 {menu, song} */
let saveMenuVal = null, saveFormOpen = false;

function menuItems() {
  const items = Object.keys(META.presets).map(a => ({ v: a, label: a, color: '#8a6d3a' }));
  for (const m of Object.keys(UP.menus || {})) items.push({ v: m, label: m + ' (我的)', color: '#3a7a5a' });
  return items;
}
function buildPresets() {
  const bar = $('#presets');
  bar.innerHTML = '';
  const top = document.createElement('div');
  top.style.cssText = 'display:flex;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap';
  const lab = document.createElement('span');
  lab.style.cssText = 'font-size:12.5px;color:var(--dim)';
  lab.textContent = '音色菜单：';
  const host = document.createElement('div');
  host.style.cssText = 'width:230px';
  top.appendChild(lab);
  top.appendChild(host);
  if (!curArtist || !menuItems().some(m => m.v === curArtist)) curArtist = Object.keys(META.presets)[0];
  artistSelRef = pselect(host, {
    items: menuItems(),
    value: curArtist,
    onPick: v => { curArtist = v; buildSongCards(); },
  });
  bar.appendChild(top);
  const grid = document.createElement('div');
  grid.id = 'songGrid';
  grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px';
  bar.appendChild(grid);
  buildSongCards();
  buildSaveRow();
}
function buildSongCards() {
  const grid = $('#songGrid');
  if (!grid) return;
  grid.innerHTML = '';
  let songs = {};
  if (META.presets[curArtist]) songs = { ...songs, ...META.presets[curArtist] };
  const ovs = (UP.overrides || {})[curArtist] || {};
  songs = { ...songs, ...ovs };
  const mine = (UP.menus || {})[curArtist] || {};
  songs = { ...songs, ...mine };
  for (const [song, desc] of Object.entries(songs)) {
    const isMine = song in mine, isOv = song in ovs;
    const d = document.createElement('div');
    d.className = 'pbtn' + (activeP && activeP.menu === curArtist && activeP.song === song ? ' active' : '');
    d.innerHTML = `<b>${song}</b><span>${desc || ''}</span>`;
    if (isMine) d.title = '我的自定义预设';
    else if (isOv) d.title = '内建预设 · 已保存过自定义修改（应用时用你的版本）';
    d.onclick = async () => {
      toast('正在写入预设: ' + curArtist + ' · ' + song);
      const r = await api('/api/preset', { artist: curArtist, song });
      if (r.ok) {
        activeP = { menu: curArtist, song };
        buildSongCards(); buildSaveRow();
        toast('已写入: ' + song + ' ✓ 弹琴试听 (断电还原)');
        refresh();
      } else toast('预设失败: ' + (r.err || ''), true);
    };
    grid.appendChild(d);
  }
}
function buildSaveRow() {
  let row = $('#saveRow');
  if (row) row.remove();
  const bar = $('#presets');
  row = document.createElement('div');
  row.id = 'saveRow';
  row.style.cssText = 'display:flex;align-items:center;gap:10px;margin-top:14px;flex-wrap:wrap';
  if (activeP) {
    const upd = document.createElement('button');
    upd.className = 'primary';
    upd.textContent = '⟳ 更新预设「' + activeP.song + '」';
    upd.onclick = () => savePreset('update');
    row.appendChild(upd);
  }
  const saveAs = document.createElement('button');
  saveAs.textContent = saveFormOpen ? '× 收起' : '＋ 另存为预设…';
  saveAs.onclick = () => { saveFormOpen = !saveFormOpen; buildSaveRow(); };
  row.appendChild(saveAs);
  bar.appendChild(row);

  let form = $('#saveForm');
  if (form) form.remove();
  if (!saveFormOpen) return;
  form = document.createElement('div');
  form.id = 'saveForm';
  form.style.cssText = 'display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap';
  const mk = t => { const s = document.createElement('span'); s.style.cssText = 'font-size:12.5px;color:var(--dim)'; s.textContent = t; return s; };
  form.appendChild(mk('保存到菜单：'));
  const mhost = document.createElement('div');
  mhost.style.cssText = 'width:200px';
  const items = menuItems();
  items.push({ v: '__new__', label: '＋ 新建菜单…', color: '#4fb3a9' });
  if (!saveMenuVal || (saveMenuVal !== '__new__' && !items.some(i => i.v === saveMenuVal))) saveMenuVal = (activeP && activeP.menu) || items[0].v;
  pselect(mhost, { items, value: saveMenuVal, onPick: v => { saveMenuVal = v; buildSaveRow(); } });
  form.appendChild(mhost);
  if (saveMenuVal === '__new__') {
    form.appendChild(mk('新菜单名：'));
    const mi = document.createElement('input');
    mi.type = 'text'; mi.id = 'saveMenuName'; mi.placeholder = '例如: 我的音色';
    form.appendChild(mi);
  }
  form.appendChild(mk('预设名：'));
  const si = document.createElement('input');
  si.type = 'text'; si.id = 'saveName'; si.placeholder = '例如: 主音色 / 曲名';
  if (activeP && saveMenuVal === activeP.menu) si.value = activeP.song;
  form.appendChild(si);
  const go = document.createElement('button');
  go.className = 'primary';
  go.textContent = '保存当前单块参数';
  go.onclick = () => savePreset('new');
  form.appendChild(go);
  bar.appendChild(form);
}
async function savePreset(mode) {
  let menu, name;
  if (mode === 'update') {
    if (!activeP) return;
    menu = activeP.menu; name = activeP.song;
  } else {
    menu = saveMenuVal;
    if (menu === '__new__') {
      const mi = $('#saveMenuName');
      menu = mi ? mi.value.trim() : '';
    }
    const si = $('#saveName');
    name = si ? si.value.trim() : '';
    if (!menu || !name) { toast('请填写菜单与预设名', true); return; }
  }
  toast('正在读取当前音色并保存…');
  const r = await api('/api/preset_save', { mode, menu, name });
  if (r.exists) {
    if (!confirm('「' + menu + ' · ' + name + '」已存在，是否覆盖保存?')) return;
    const r2 = await api('/api/preset_save', { mode: 'overwrite', menu, name });
    if (!r2.ok) { toast('保存失败: ' + (r2.err || ''), true); return; }
    return afterSave(r2);
  }
  if (!r.ok) { toast('保存失败: ' + (r.err || ''), true); return; }
  afterSave(r);
}
async function afterSave(r) {
  UP = await api('/api/user_presets');
  activeP = { menu: r.menu, song: r.name };
  saveFormOpen = false; saveMenuVal = r.menu;
  if (curArtist !== r.menu) { curArtist = r.menu; buildPresets(); }
  else { buildSongCards(); buildSaveRow(); }
  toast('预设已保存: ' + r.menu + ' · ' + r.name + ' ✓');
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
    const hasSw = !!sec.has_sw || (state.sections[sid] && state.sections[sid].sw !== undefined);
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
          const r = await api('/api/section', { section: sid, key: 'type', val: v });
          if (!r.ok) { toast('写入失败: ' + (r.err || '未知'), true); return; }
          if (!state.sections[sid]) state.sections[sid] = {};
          state.sections[sid].type = v;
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
/* 并行分支 (div) 勾选框的悬停介绍 */
(function () {
  const bb = document.querySelector('.branchbox');
  if (!bb) return;
  bb.addEventListener('mouseenter', () => {
    hideKnobCard();
    const card = document.createElement('div');
    card.className = 'kcard';
    card.innerHTML = `<h4>AMP段并行分支 (div)</h4>` +
      `<div class="ktyp">串联：全部单块一条线串到底，信号全程被音箱染色</div>` +
      `<div class="cl"><strong>div</strong>：FV 之前的段落（含 AMP）单独走支路，与未过音箱的干声并行混合后再进后面的延迟/混响——相当于「分线盒里过载声+原声一起送回来」。</div>` +
      `<div class="cl"><strong>听感</strong>：保留了原声的清音颗粒，厚度与透明感更好；轻过载/清音日系音色尤其合适。高增益下会显得不像传统金属链那样"密"。</div>` +
      `<div class="tp">实验性：该 blob 变体已在引擎数据层验证，实际路由请用耳朵确认 · 勾选/取消会重写链序</div>`;
    document.body.appendChild(card);
    const r = bb.getBoundingClientRect();
    const cw = 270, ch = card.offsetHeight || 150;
    let x = Math.max(8, Math.min(r.left + r.width / 2 - cw / 2, innerWidth - cw - 8));
    let y = r.bottom + 8;
    if (y + ch > innerHeight - 8) y = Math.max(8, r.top - ch - 8);
    card.style.left = x + 'px'; card.style.top = y + 'px';
    KNOB_CARD = card;
  });
  bb.addEventListener('mouseleave', hideKnobCard);
})();

let wasConnected = false;
async function pollStatus() {
  try {
    const s = await api('/api/status');
    const el = $('#status');
    el.textContent = s.status;
    el.title = (s.scan_seen && s.scan_seen.length && !s.connected)
      ? '周边可见蓝牙设备: ' + s.scan_seen.join(', ') : '';
    el.className = s.connected ? 'ok' : (s.status.includes('失败') || s.status.includes('未找到') || s.status.includes('缺少') || s.status.includes('未开启') ? 'bad' : '');
    $('#btnConnect').textContent = s.connected ? '已连接' : '连接音箱';
    if (s.connected && !wasConnected) refresh();   /* 连接成功瞬间同步设备真值, 板面不再停留在默认值 */
    wasConnected = s.connected;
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

/* ---------- 分享音色 (分享码) ---------- */
function initShareUI() {
  const ta = $('#taShare');
  $('#btnToneExport').onclick = async () => {
    const r = await api('/api/tone_export', {});
    if (!r.ok) { toast('导出失败: ' + (r.err || ''), true); return; }
    const code = 'KTN1.' + btoa(unescape(encodeURIComponent(JSON.stringify(r.tone))));
    ta.value = code;
    ta.select();
    try { document.execCommand('copy'); toast('分享码已生成并复制 ✓ 发给琴友即可'); }
    catch (e) { toast('分享码已生成, 请手动全选复制'); }
  };
  $('#btnToneImport').onclick = async () => {
    const code = ta.value.trim();
    if (!code.startsWith('KTN1.')) { toast('分享码应以 KTN1. 开头', true); return; }
    let tone;
    try { tone = JSON.parse(decodeURIComponent(escape(atob(code.slice(5))))); }
    catch (e) { toast('分享码解析失败', true); return; }
    const r = await api('/api/tone_apply', { tone });
    if (r.ok) { toast('音色已写入音箱 ✓ (满意可「另存为预设」留档)'); refresh(); }
    else toast('写入失败: ' + (r.err || ''), true);
  };
}

/* ---------- 链头 TUNER 调音单块 (LED 流光, 固定链头, 不参与拖拽) + 节拍器 ---------- */
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
let TUNER_EL = null;
function getTunerPedal() {
  if (TUNER_EL) return TUNER_EL;   /* 单例: renderBoard 重建板面只量挂节点, 下拉/监听/轮询不丢 */
  const el = document.createElement('div');
  el.className = 'pedal static tunerpedal';
  el.dataset.pid = 'tuner';
  el.style.setProperty('--pc', '#233020');
  el.innerHTML = `<span class="kbadge">◆</span><span class="led" id="tunerLed" style="display:none"></span>
    <span class="pname">TUNER</span><span class="psub">LED 流光调音</span>
    <div class="tdisp off" id="tunerDisp">
      <div class="t-note2"><b id="tunerNote">--</b><span id="tunerOct"></span></div>
      <div class="t-stream" id="tunerStream"></div>
      <div class="td-cents" id="tunerCents">踩圆形开关开启</div>
    </div>
    <div class="tctrls">
      <div id="tunerTransSel" style="width:152px"></div>
      <label class="tref">A=<input type="range" id="tunerRef" min="430" max="450" step="1" value="440"><output id="tunerRefVal">440</output></label>
    </div>`;
  for (let i = 0; i < 15; i++) el.querySelector('#tunerStream').appendChild(document.createElement('i'));
  const sw = document.createElement('div');
  sw.className = 'footsw';
  sw.id = 'tunerSw';
  sw.title = '调音开关 (单击启停)';
  sw.onclick = e => { e.stopPropagation(); setTuner(!tunerOn); };
  el.appendChild(sw);
  el.querySelectorAll('.kbadge, .pname, .psub').forEach(x => {
    x.addEventListener('mouseenter', () => showPedalCard(el, 'tuner', 'LED 流光调音', null));
    x.addEventListener('mouseleave', hideKnobCard);
  });
  TUNER_EL = el;
  return el;
}
/* LED 流光显示: 全绿 = IN TUNE; 偏离时从中点向偏离方向点亮 (±10 cents 内绿、以外琥珀) */
function paintStream(cents, just, clear) {
  const segs = [...document.querySelectorAll('#tunerStream i')];
  if (clear) { segs.forEach(s => { s.className = ''; }); return; }
  if (just || Math.abs(cents) < 5) { segs.forEach(s => { s.className = 'g on'; }); return; }
  const dev = Math.max(-50, Math.min(50, cents));
  const c = 7, count = Math.min(7, Math.ceil(Math.abs(dev) / 50 * 7)), dir = dev > 0 ? 1 : -1;
  const near = Math.abs(dev) < 10;
  segs.forEach((s, i) => {
    const d = i - c;
    s.className = (d === 0 || (Math.sign(d) === dir && Math.abs(d) <= count)) ? (near ? 'g on' : 'on') : '';
  });
}
let tunerOn = false, tunerTimer = null, tunerTransVal = 0;
async function setTuner(on) {
  const r = await api('/api/tuner', { on: on ? 1 : 0 });
  if (!r.ok) { toast('调音器: ' + (r.err || '失败'), true); return false; }
  tunerOn = on;
  const sw = $('#tunerSw'); if (sw) sw.classList.toggle('on', on);
  const led = $('#tunerLed'); if (led) { led.style.display = ''; led.classList.toggle('lit', on); }
  $('#tunerDisp').classList.toggle('off', !on);
  if (on) {
    tunerTimer = setInterval(pollTuner, 150);
  } else {
    clearInterval(tunerTimer); tunerTimer = null;
    $('#tunerNote').textContent = '--'; $('#tunerOct').textContent = '';
    $('#tunerCents').textContent = '踩圆形开关开启';
    paintStream(0, false, true);
  }
  return true;
}
async function pollTuner() {
  try {
    const t = await api('/api/tuner_state');
    const fresh = t && t.ts && (Date.now() / 1000 - t.ts) < 1.2;
    if (!tunerOn) return;
    if (!fresh || !t.note) {
      $('#tunerNote').textContent = '--'; $('#tunerOct').textContent = '';
      /* 静音时设备不推送帧 (实测固有行为): 有过帧但静默=正常待弹; 从未收到=待机/未开启 */
      $('#tunerCents').textContent = !fresh && t.ts ? '静音 · 弹响任意弦' : (fresh ? '弹响任意弦' : '等待数据… (音箱未应答, 可能在待机)');
      paintStream(0, false, true);
      return;
    }
    /* note: 音名编号 (BTS getNoteName 约定: num%12 → 音名, 0=C, 4=E; num=0 保留为无法判定);
       pitch: 0~10000, 5000=准; just: 准音 (BTS tuner_controller 协议)
       移调: 显示层偏移半音数 (降弦吉他选中对应档, 弦音比标准低, 显示名加回偏移量); A=参考: 440 之外的显示补偿
       v3.21.2 修复: 旧代码 (note-1)%12 整体低半音 (note=64 显示 D# 而非 E), 与手机调音 App 不一致即此故 */
    const trans = tunerTransVal || 0;
    const ref = parseInt($('#tunerRef').value) || 440;
    const cents = (t.pitch - 5000) / 100 + Math.round(1200 * Math.log2(ref / 440));
    const nn = t.note + trans;
    $('#tunerNote').textContent = NOTE_NAMES[nn % 12];
    $('#tunerOct').textContent = trans ? `移调${trans > 0 ? '+' + trans : trans}` : 'oct' + (Math.floor(nn / 12) - 1);
    $('#tunerCents').textContent = t.just ? '● IN TUNE' : ((cents > 0 ? '+' : '') + Math.round(cents) + ' cents ' + (cents > 0 ? '(偏高)' : '(偏低)'));
    paintStream(cents, t.just);
  } catch (e) { /* 断连时静默 */ }
}

/* 调音器移调/A= 控件绑定 (均在 TUNER 单块内) */
function initTunerUI() {
  const host = document.querySelector('#tunerTransSel');
  const opts = [
    { v: 0, label: '标准 E', color: '#5a6068' },
    { v: 1, label: 'Eb (全琴降半音)', color: '#8a6d3a' },
    { v: 2, label: 'D (全琴降全音)', color: '#8a6d3a' },
    { v: 4, label: 'C (全琴降大三度)', color: '#8a6d3a' },
    { v: 6, label: 'Bb (全琴降三全音)', color: '#8a6d3a' },
    { v: -3, label: 'G (全琴升小三度)', color: '#8a6d3a' },
    { v: -1, label: 'F (全琴升半音)', color: '#8a6d3a' },
  ];
  pselect(host, { items: opts, value: 0, onPick: v => { tunerTransVal = v; } });
  const ref = $('#tunerRef');
  ref.oninput = () => { $('#tunerRefVal').textContent = ref.value; };
}

/* 节拍器 (参照常用网页节拍器): BPM 滑杆/±/测速, 拍号±, 重音, 定时, 细分, 圆点拍位 */
let metro = null;
const TEMPO_TERMS = [[40, ' Grave'], [60, ' Largo'], [76, ' Adagio'], [108, ' Andante 行板'], [120, ' Moderato'], [156, ' Allegro'], [176, ' Vivace'], [200, ' Presto'], [999, ' Prestissimo']];
function tempoTerm(bpm) { for (const [lo, nm] of TEMPO_TERMS) if (bpm < lo) return nm.trim(); return ''; }
function metroBeats() { return metro ? metro.beats : parseInt($('#beatNum').textContent) || 4; }
/* 细分模式: steps = 每拍内击响时刻 (拍内比例位置), 支持均分组 + 附点(3:1) + 摇摆(2:1) 非均分 */
const evenSteps = n => Array.from({ length: n }, (_, k) => k / n);
const SUBDEFS = {
  '1':  { sym: '♩',   nm: '四分',     steps: evenSteps(1), tip: '四分音符：每拍一响，标准节拍。' },
  '2':  { sym: '♪',   nm: '八分',     steps: evenSteps(2), tip: '八分音符：每拍均分两响，训练半拍稳定度。' },
  '3':  { sym: '♪³',  nm: '三连音',   steps: evenSteps(3), tip: '三连音：每拍均分三响，布鲁斯/融合律动的基础。' },
  '4':  { sym: '♬',   nm: '十六分',   steps: evenSteps(4), tip: '十六分音符：每拍均分四响，颗粒感与拨弦稳定度训练。' },
  '6':  { sym: '♪⁶',  nm: '六连音',   steps: evenSteps(6), tip: '六连音（十六分音符三连音）：每拍均分六响，速弹精准度训练。' },
  '12': { sym: '♪¹²', nm: '十二连音', steps: evenSteps(12), tip: '十二连音（三十二分三连音）：每拍均分十二响，极限颗粒精度训练，建议慢速使用。' },
  'd3': { sym: '♩.',  nm: '附点',     steps: [0, 0.75],  tip: '附点节奏：每拍 长-短 两响（3:1，0% 与 75% 处），附点八分+十六分组合训练。' },
  'sw': { sym: '∿',   nm: '摇摆',     steps: [0, 2 / 3], tip: '摇摆 Swing：每拍 长-短 两响（2:1，0% 与 66.7% 处），布鲁斯/爵士摇曳律动；相当于三连音前两音相连。' },
};
function initMetro() {
  const $id = s => $(s);
  const bpmInput = $('#metroBpm'), num = $('#metroNum'), term = $('#metroTerm');
  const dotsWrap = $('#metroDots');
  let beats = 4, subKey = '1';
  function paintDots() {
    dotsWrap.innerHTML = '';
    for (let i = 0; i < beats; i++) dotsWrap.appendChild(document.createElement('i'));
  }
  function setBpm(v) {
    v = Math.max(30, Math.min(280, v || 90));
    bpmInput.value = v; num.textContent = v; term.textContent = tempoTerm(v);
    if (metro) restartMetro();
  }
  bpmInput.oninput = () => setBpm(parseInt(bpmInput.value));
  $id('#bpmDown').onclick = () => setBpm(parseInt(bpmInput.value) - (bpmInput.value > 100 ? 5 : 1));
  $id('#bpmUp').onclick = () => setBpm(parseInt(bpmInput.value) + (bpmInput.value >= 100 ? 5 : 1));
  $id('#beatDown').onclick = () => { beats = Math.max(2, beats - 1); $id('#beatNum').textContent = beats; paintDots(); };
  $id('#beatUp').onclick = () => { beats = Math.min(6, beats + 1); $id('#beatNum').textContent = beats; paintDots(); };
  [...$id('#metroSub').querySelectorAll('button')].forEach(b => {
    b.onclick = () => {
      $id('#metroSub').querySelectorAll('button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      subKey = b.dataset.v;
      if (metro) restartMetro();
    };
    /* 细分悬停说明卡 (与应用卡片同风格) */
    const d0 = SUBDEFS[b.dataset.v] || SUBDEFS['1'];
    b.addEventListener('mouseenter', () => {
      hideKnobCard();
      const card = document.createElement('div');
      card.className = 'kcard';
      card.innerHTML = `<h4>细分 · ${d0.sym} ${d0.nm}</h4><div class="cl">${d0.tip}</div><div class="tp">点击切换细分模式，节拍运行时即时生效</div>`;
      document.body.appendChild(card);
      const r = b.getBoundingClientRect();
      const cw = 220, ch = card.offsetHeight || 90;
      let x = Math.max(8, Math.min(r.left + r.width / 2 - cw / 2, innerWidth - cw - 8));
      let y = r.top - ch - 8;
      if (y < 8) y = r.bottom + 8;
      card.style.left = x + 'px'; card.style.top = y + 'px';
      KNOB_CARD = card;
    });
    b.addEventListener('mouseleave', hideKnobCard);
  });
  $id('#metroTimer').onchange = e => { $id('#metroMinSlider').disabled = !e.target.checked; };
  $id('#metroMinSlider').oninput = e => {
    const v = parseInt(e.target.value) || 5;
    $id('#metroMinVal').textContent = v + ' 分钟';
  };
  /* 点击测速 */
  let taps = [];
  $id('#btnTap').onclick = () => {
    const now = performance.now();
    taps = taps.filter(t => now - t < 2500); taps.push(now);
    if (taps.length >= 2) {
      const iv = [];
      for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i-1]);
      const avg = iv.reduce((a, b) => a + b, 0) / iv.length;
      setBpm(Math.round(60000 / avg));
    }
  };
  function stopMetro(silent) {
    if (!metro) return;
    metro.stopped = true;   /* 让已排出去的圆点高亮回调失效 */
    metro.timer && clearInterval(metro.timer);
    metro.endTimer && clearTimeout(metro.endTimer);
    try { metro.ctx.close(); } catch (e) {}
    metro = null;
    $id('#btnMetro').textContent = '▶ 开始';
    [...dotsWrap.querySelectorAll('i')].forEach(d => d.classList.remove('on'));
  }
  function restartMetro() { const b = bpmInput.value; stopMetro(); startMetroAt(b); }
  function startMetroAt(bpm) {
    let ctx;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { toast('此浏览器不支持 WebAudio', true); return; }
    const accentOn = $('#metroAccent').checked;
    if (ctx.state === 'suspended') ctx.resume();   /* 浏览器自动播放策略: 点击手势内恢复 */
    const beatsN = beats, def = SUBDEFS[subKey] || SUBDEFS['1'];
    const beatDur = 60 / bpm;
    const m = { ctx, timer: null, endTimer: null, stopped: false, beats: beatsN, beat: 0, next: ctx.currentTime + 0.06 };
    const play = (t, f, g0) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(g0, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.1);
    };
    /* 预排程: 每 25ms 看前 0.12s, 按 AudioContext 时钟精确落点 —
       拍点重响、细分轻响, 附点/摇摆等非均分切分同样按时值发声 (v3.18 旧版只加快计数器, 细分档实际不响) */
    const schedule = () => {
      while (m.next < ctx.currentTime + 0.12) {
        const tBeat = m.next, idx = m.beat;
        const acc = idx % beatsN === 0 && accentOn;
        def.steps.forEach((st, k) =>
          play(tBeat + st * beatDur, k === 0 ? (acc ? 1568 : 1046) : 784, k === 0 ? (acc ? 0.5 : 0.3) : 0.11));
        const dly = Math.max(0, (tBeat - ctx.currentTime) * 1000);
        setTimeout(() => {
          if (m.stopped) return;
          const dots = [...dotsWrap.querySelectorAll('i')];
          dots.forEach((d, kk) => d.classList.toggle('on', kk === idx % beatsN));
        }, dly);
        m.beat++; m.next += beatDur;
      }
    };
    schedule();
    m.timer = setInterval(schedule, 25);
    /* 定时停止 (滑杆分钟数) */
    if ($('#metroTimer').checked) {
      const mins = parseInt($('#metroMinSlider').value) || 5;
      m.endTimer = setTimeout(() => stopMetro(), mins * 60000);
    }
    metro = m;
    $id('#btnMetro').textContent = '■ 停止';
  }
  $id('#btnMetro').onclick = () => { metro ? stopMetro() : startMetroAt(parseInt(bpmInput.value) || 90); };
  paintDots();
  setBpm(90);
}

/* ---------- 启动 ---------- */
(async function init() {
  META = await api('/api/meta');
  DB = await api('/api/db');
  FXP = await api('/api/fxparams');
  UP = await api('/api/user_presets');
  renderBoard();
  buildPresets();
  initShareUI();
  initMetro();
  initTunerUI();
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
