/* KTN Studio · 原块矢量肖像库
 * 每个效果类型对应其复刻原型单块：外形 + 标志性配色 + 铭牌
 * s: boss(BOSSTcompact) mxr(小型盒) wah(踏板) fuzz(圆形脸) rack(机架) hidden(隐藏效果)
 */
'use strict';
const PEDAL_ART = {
  /* ---- FX 36+1 ---- */
  'T.WAH':        { s: 'boss',  c: '#c8963c', t: 'BOSS',   m: 'TW-1' },
  'AUTO WAH':     { s: 'boss',  c: '#cda434', t: 'BOSS',   m: 'AW-3' },
  'PEDAL WAH':    { s: 'wah',   c: '#9aa2a8', t: 'WAH',    m: 'SHELL' },
  'COMP':         { s: 'boss',  c: '#4a7fb5', t: 'BOSS',   m: 'CS-3' },
  'LIMITER':      { s: 'rack',  c: '#a8adb3', t: 'RACK',   m: '160D' },
  'GRAPHIC EQ':   { s: 'boss',  c: '#9aa0a6', t: 'BOSS',   m: 'GE-7' },
  'PARAMETRIC EQ':{ s: 'rack',  c: '#98a3ad', t: 'RACK',   m: 'PEQ' },
  'GUITAR SIM':   { s: 'boss',  c: '#8a6d4a', t: 'BOSS',   m: 'AC-3' },
  'SLOW GEAR':    { s: 'boss',  c: '#d8d0b8', t: 'BOSS',   m: 'SG-1' },
  'WAVE SYNTH':   { s: 'boss',  c: '#3d5a80', t: 'BOSS',   m: 'SY-300' },
  'OCTAVE':       { s: 'boss',  c: '#d9b23a', t: 'BOSS',   m: 'OC-2' },
  'PITCH SHIFTER':{ s: 'boss',  c: '#6a5aa8', t: 'BOSS',   m: 'PS-6' },
  'HARMONIST':    { s: 'boss',  c: '#7d5fb0', t: 'BOSS',   m: 'HARMONIST' },
  'AC.PROCESSOR': { s: 'boss',  c: '#9c7a52', t: 'BOSS',   m: 'AD-8' },
  'PHASER':       { s: 'boss',  c: '#d97e2a', t: 'BOSS',   m: 'PH-3' },
  'FLANGER':      { s: 'boss',  c: '#c94f3d', t: 'BOSS',   m: 'BF-3' },
  'TREMOLO':      { s: 'boss',  c: '#4aa39a', t: 'BOSS',   m: 'TR-2' },
  'ROTARY':       { s: 'boss',  c: '#8a5fc9', t: 'BOSS',   m: 'RT-20' },
  'UNI-V':        { s: 'boss',  c: '#7a5a3a', t: 'VIBE',   m: 'UNI-VIBE' },
  'SLICER':       { s: 'boss',  c: '#7d94a8', t: 'BOSS',   m: 'SL-20' },
  'VIBRATO':      { s: 'boss',  c: '#b8c4a0', t: 'BOSS',   m: 'VB-2' },
  'RING MOD':     { s: 'rack',  c: '#8d949c', t: 'RACK',   m: 'RING MOD' },
  'HUMANIZER':    { s: 'boss',  c: '#cf8f4a', t: 'BOSS',   m: 'HR-2' },
  'CHORUS':       { s: 'boss',  c: '#79b8a4', t: 'BOSS',   m: 'CE-2W' },
  'AC.GUITAR SIM':{ s: 'boss',  c: '#a8845c', t: 'BOSS',   m: 'AG SIM' },
  'PHASER 90E':   { s: 'mxr',   c: '#e2862d', t: 'MXR',    m: 'PHASE 90', script: true },
  'FLANGER 117E': { s: 'mxr',   c: '#9fb6c9', t: 'MXR',    m: 'FLANGER', script: true },
  'CRY WAH':      { s: 'wah',   c: '#c8ccd2', t: 'DUNLOP', m: 'CRY BABY' },
  'VO WAH':       { s: 'wah',   c: '#d4d8dc', t: 'VOX',    m: 'V847' },
  'FAT WAH':      { s: 'wah',   c: '#b04a3a', t: 'WAH',    m: 'FAT' },
  'LIGHT WAH':    { s: 'wah',   c: '#d8d5cc', t: 'WAH',    m: 'LIGHT' },
  '7STRING WAH':  { s: 'wah',   c: '#3a3f46', t: 'WAH',    m: '7-STRING' },
  'RESO WAH':     { s: 'wah',   c: '#7a4aa8', t: 'WAH',    m: 'RESO' },
  'TONE MODIFY':  { s: 'hidden',c: '#2f7a4f', t: 'HIDDEN', m: 'TONE MOD' },
  'SUB DELAY':    { s: 'hidden',c: '#2f6f95', t: 'HIDDEN', m: 'SUB DLY' },
  'OVERTONE':     { s: 'hidden',c: '#8a4f82', t: 'HIDDEN', m: 'OVERTONE' },
  'FEEDBACKER':   { s: 'hidden',c: '#954040', t: 'HIDDEN', m: 'FEEDBACK' },
  /* ---- BOOSTER ---- */
  'MID BOOST':    { s: 'boss',  c: '#b8a04e', t: 'BOOST',  m: 'MID' },
  'CLEAN BOOST':  { s: 'boss',  c: '#9ab8c9', t: 'BOOST',  m: 'CLEAN' },
  'TREBLE BOOST': { s: 'mxr',   c: '#b0703a', t: 'DALLAS', m: 'RANGE' },
  'CRUNCH OD':    { s: 'boss',  c: '#a35c2e', t: 'OD',     m: 'CRUNCH' },
  'NATURAL OD':   { s: 'boss',  c: '#7d9a4f', t: 'OD',     m: 'NATURAL' },
  'WARM OD':      { s: 'boss',  c: '#c98f5a', t: 'OD',     m: 'WARM' },
  'FAT DS':       { s: 'boss',  c: '#6d5aa8', t: 'DS',     m: 'FAT' },
  'METAL DS':     { s: 'boss',  c: '#555a60', t: 'DS',     m: 'METAL' },
  'OCT FUZZ':     { s: 'fuzz',  c: '#c0c8cc', t: 'OCTAVIA',m: '' },
  'BLUES DRIVE':  { s: 'boss',  c: '#3a6ea5', t: 'BOSS',   m: 'BD-2' },
  'OVERDRIVE':    { s: 'boss',  c: '#cc8833', t: 'BOSS',   m: 'OD-1' },
  'T-SCREAM':     { s: 'boss',  c: '#3a9a5f', t: 'IBANEZ', m: 'TS9' },
  'TURBO OD':     { s: 'boss',  c: '#a8552f', t: 'BOSS',   m: 'OD-2' },
  'DISTORTION':   { s: 'boss',  c: '#d95d39', t: 'BOSS',   m: 'DS-1' },
  'RAT':          { s: 'mxr',   c: '#e8e6e0', t: 'PROCO',  m: 'RAT' },
  'GUV DS':       { s: 'mxr',   c: '#2e3238', t: 'MARSHALL', m: "GUV'NOR" },
  'DST+':         { s: 'mxr',   c: '#7d9ec4', t: 'MXR',    m: 'DIST+' },
  'METAL ZONE':   { s: 'boss',  c: '#274a7d', t: 'BOSS',   m: 'MT-2' },
  "'60s FUZZ":    { s: 'fuzz',  c: '#d94f2a', t: 'FUZZ',   m: 'FACE' },
  'MUFF FUZZ':    { s: 'boss',  c: '#8ea86b', t: 'EHX',    m: 'BIG MUFF' },
  'HM-2':         { s: 'boss',  c: '#7a2222', t: 'BOSS',   m: 'HM-2' },
  'METAL CORE':   { s: 'boss',  c: '#23272c', t: 'BOSS',   m: 'ML-2' },
  'CENTA OD':     { s: 'mxr',   c: '#d4b25a', t: 'KLON',   m: 'CENTAUR' },
  /* ---- DELAY / DELAY2 / REVERB ---- */
  'DIGITAL':      { s: 'boss',  c: '#3f6d8a', t: 'BOSS',   m: 'DD-8' },
  'ANALOG':       { s: 'boss',  c: '#2f4a7d', t: 'BOSS',   m: 'DM-2W' },
  'TAPE ECHO':    { s: 'rack',  c: '#7a5a3a', t: 'BOSS',   m: 'RE-201' },
  'REVERSE':      { s: 'boss',  c: '#4a3a6d', t: 'DLY',    m: 'REVERSE' },
  'MODULATE':     { s: 'boss',  c: '#4f8a6d', t: 'DLY',    m: 'MODULATE' },
  'SDE-3000':     { s: 'rack',  c: '#a8adb3', t: 'ROLAND', m: 'SDE-3000' },
  'PAN':          { s: 'boss',  c: '#3a7d8a', t: 'DLY',    m: 'PAN' },
  'ROOM':         { s: 'rack',  c: '#98a3ad', t: 'REVERB', m: 'ROOM' },
  'HALL':         { s: 'rack',  c: '#8898ab', t: 'REVERB', m: 'HALL' },
  'PLATE':        { s: 'rack',  c: '#adab98', t: 'REVERB', m: 'PLATE' },
  'SPRING':       { s: 'rack',  c: '#6d7a4a', t: 'REVERB', m: 'SPRING' },
};

/* 生成单块肖像 SVG (默认 132x100 viewBox) */
function artSVG(name, w, h) {
  const a = PEDAL_ART[name] || { s: 'boss', c: '#5a6068', t: '', m: name };
  w = w || 132; h = h || 100;
  const dark = shade(a.c, -0.35), lite = shade(a.c, 0.25);
  let inner = '';
  if (a.s === 'boss') {
    inner = `
    <rect x="10" y="12" width="112" height="80" rx="7" fill="${a.c}" stroke="${dark}" stroke-width="2"/>
    <path d="M10 26 h112 v-7 a7 7 0 0 0 -7 -7 h-98 a7 7 0 0 0 -7 7 z" fill="#f2efe6"/>
    <text x="66" y="24" text-anchor="middle" font-family="Arial Black,Arial" font-weight="900" font-size="10" fill="#1a1c20" letter-spacing="1.5">${a.t}</text>
    ${Array.from({length: 22}, (_, i) => `<rect x="${14 + i * 5}" y="28" width="4" height="4" fill="${i % 2 ? '#1a1c20' : '#f2efe6'}"/>`).join('')}
    <text x="66" y="46" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="12" fill="#fff">${a.m}</text>
    <circle cx="38" cy="60" r="6.5" fill="#1c1e24" stroke="${lite}" stroke-width="1.5"/><line x1="38" y1="60" x2="38" y2="55" stroke="#fff" stroke-width="1.6"/>
    <circle cx="66" cy="60" r="6.5" fill="#1c1e24" stroke="${lite}" stroke-width="1.5"/><line x1="66" y1="60" x2="70" y2="57" stroke="#fff" stroke-width="1.6"/>
    <circle cx="94" cy="60" r="6.5" fill="#1c1e24" stroke="${lite}" stroke-width="1.5"/><line x1="94" y1="60" x2="94" y2="55" stroke="#fff" stroke-width="1.6"/>
    <circle cx="66" cy="82" r="8.5" fill="#2c2f36" stroke="#9aa2ac" stroke-width="2"/><circle cx="66" cy="82" r="3" fill="#777f89"/>
    <circle cx="14" cy="78" r="2.5" fill="#1c1e24"/><circle cx="118" cy="78" r="2.5" fill="#1c1e24"/>`;
  } else if (a.s === 'mxr') {
    inner = `
    <rect x="24" y="24" width="84" height="58" rx="6" fill="${a.c}" stroke="${dark}" stroke-width="2"/>
    <rect x="24" y="24" width="84" height="16" rx="6" fill="${shade(a.c, -0.18)}"/>
    <text x="66" y="36" text-anchor="middle" font-family="Georgia,serif" font-style="${a.script ? 'italic' : 'normal'}" font-weight="bold" font-size="9.5" fill="${a.script ? '#f2efe6' : '#1a1c20'}" letter-spacing="1">${a.t}</text>
    <text x="66" y="55" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-weight="bold" font-size="10" fill="#f2efe6">${a.m}</text>
    <circle cx="44" cy="70" r="6" fill="#1c1e24" stroke="${lite}" stroke-width="1.5"/><line x1="44" y1="70" x2="48" y2="67" stroke="#fff" stroke-width="1.5"/>
    <circle cx="88" cy="70" r="6" fill="#1c1e24" stroke="${lite}" stroke-width="1.5"/><line x1="88" y1="70" x2="88" y2="65" stroke="#fff" stroke-width="1.5"/>`;
  } else if (a.s === 'wah') {
    inner = `
    <path d="M16 88 L34 22 Q38 14 46 12 L96 8 L96 34 L60 40 L44 88 Z" fill="${a.c}" stroke="${dark}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M46 20 L104 6 Q112 5 114 12 L120 52 Q121 58 114 59 L58 52 Q52 51 51 45 Z" fill="${shade(a.c, 0.35)}" stroke="${dark}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="46" cy="16" r="3" fill="${dark}"/>
    <rect x="60" y="58" width="26" height="10" rx="3" fill="#22262c" transform="rotate(-8 73 63)"/>
    <text x="70" y="80" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="8.5" fill="${shade(a.c, -0.5)}" transform="rotate(-6 70 78)">${a.m}</text>
    <text x="103" y="30" text-anchor="middle" font-family="Arial Black,Arial" font-weight="900" font-size="8" fill="${dark}" transform="rotate(-7 100 28)">${a.t}</text>`;
  } else if (a.s === 'fuzz') {
    inner = `
    <circle cx="66" cy="50" r="38" fill="${a.c}" stroke="${dark}" stroke-width="3"/>
    <circle cx="66" cy="50" r="30" fill="none" stroke="${dark}" stroke-width="1.5"/>
    <text x="66" y="34" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-weight="bold" font-size="9" fill="${dark === '#000' ? '#333' : shade(a.c, -0.55)}">${a.t}</text>
    <circle cx="50" cy="46" r="5" fill="#1c1e24" stroke="${lite}"/><line x1="50" y1="46" x2="53" y2="43" stroke="#fff" stroke-width="1.4"/>
    <circle cx="82" cy="46" r="5" fill="#1c1e24" stroke="${lite}"/><line x1="82" y1="46" x2="82" y2="42" stroke="#fff" stroke-width="1.4"/>
    <circle cx="66" cy="66" r="5" fill="#1c1e24" stroke="${lite}"/><line x1="66" y1="66" x2="69" y2="64" stroke="#fff" stroke-width="1.4"/>
    <text x="66" y="86" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="8" fill="${shade(a.c, -0.5)}">${a.m}</text>`;
  } else if (a.s === 'rack') {
    inner = `
    <rect x="6" y="30" width="120" height="44" rx="4" fill="${a.c}" stroke="${dark}" stroke-width="2"/>
    <rect x="6" y="30" width="120" height="10" rx="4" fill="${dark}"/>
    <circle cx="13" cy="35" r="2.5" fill="#666"/><circle cx="119" cy="35" r="2.5" fill="#666"/>
    <circle cx="13" cy="76" r="2.5" fill="#666"/><circle cx="119" cy="76" r="2.5" fill="#666"/>
    <text x="66" y="52" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="9.5" fill="#f2efe6" letter-spacing="1">${a.m}</text>
    <text x="66" y="62" text-anchor="middle" font-family="Arial" font-size="6.5" fill="${shade(a.c, 0.4)}" letter-spacing="1.5">${a.t}</text>
    ${Array.from({length: 6}, (_, i) => `<circle cx="${30 + i * 14}" cy="68" r="3.5" fill="#1c1e24" stroke="${lite}"/>`).join('')}
    <circle cx="112" cy="50" r="2.5" fill="#7ee08a"/>`;
  } else { /* hidden */
    inner = `
    <rect x="12" y="18" width="108" height="68" rx="7" fill="#14161a" stroke="${a.c}" stroke-width="2"/>
    ${Array.from({length: 24}, (_, i) => `<rect x="${20 + (i % 8) * 12}" y="${28 + Math.floor(i / 8) * 9}" width="${i % 3 ? 6 : 9}" height="4" fill="${a.c}" opacity="${0.25 + (i % 4) * 0.22}"/>`).join('')}
    <text x="66" y="76" text-anchor="middle" font-family="Consolas,monospace" font-weight="bold" font-size="11" fill="${a.c}">${a.m}</text>
    <text x="66" y="30" text-anchor="middle" font-family="Consolas,monospace" font-size="6.5" fill="rgba(255,255,255,.4)" letter-spacing="2">▲${a.t}▲</text>`;
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 132 100" xmlns="http://www.w3.org/2000/svg"><rect width="132" height="100" rx="8" fill="#111318"/>${inner}</svg>`;
}

/* 简易调色 */
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.round(k > 0 ? r + (255 - r) * k : r * (1 + k));
  g = Math.round(k > 0 ? g + (255 - g) * k : g * (1 + k));
  b = Math.round(k > 0 ? b + (255 - b) * k : b * (1 + k));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
