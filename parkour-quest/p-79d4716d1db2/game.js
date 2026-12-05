'use strict';
// =====================================================================
//  PARKOUR HERO — painted-style platformer prototype
//  Pure HTML5 canvas, no libraries. All art is painted in code for now;
//  drop the real character art into assets/ (see README.md).
// =====================================================================
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720, TS = 48, STEP = 1 / 60;
const GRAV = 2600, JUMP_V = 960, RUN_MAX = 420;
const OUT = '#211915';

// ---------------------------------------------------------------- helpers
let _s = 1;
function srand(s) { _s = (s >>> 0) || 1; }
function rnd() { _s ^= _s << 13; _s >>>= 0; _s ^= _s >>> 17; _s ^= _s << 5; _s >>>= 0; return _s / 4294967296; }
function rr(a, b) { return a + (b - a) * rnd(); }
function R(a, b) { return a + (b - a) * Math.random(); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function approach(v, t, d) { return v < t ? Math.min(v + d, t) : Math.max(v - d, t); }
function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function dab(g, x, y, r, col, a) {
  g.globalAlpha = a; g.fillStyle = col; g.beginPath();
  g.ellipse(x, y, r, r * rr(0.55, 1), rr(0, Math.PI), 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
}
function brush(g, x1, y1, x2, y2, w, col, a) {
  g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x1, y1);
  g.quadraticCurveTo((x1 + x2) / 2 + rr(-3, 3), (y1 + y2) / 2 + rr(-3, 3), x2, y2);
  g.stroke(); g.globalAlpha = 1;
}
function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
// Hit flash: bright flash where the browser supports canvas filters (Chrome/Android),
// a quick blink where it doesn't (Safari/iPhone)
const FILTER_OK = (() => { try { const c = mk(1, 1).getContext('2d'); c.filter = 'brightness(2)'; return c.filter === 'brightness(2)'; } catch (e) { return false; } })();
function hitFlash(g) {
  if (FILTER_OK) g.filter = 'brightness(2.2)';
  else g.globalAlpha *= (Math.floor(performance.now() / 45) % 2) ? 0.3 : 1;
}
function inked(g, fill, lw = 3.5) { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = OUT; g.stroke(); }
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }
function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }

// ---------------------------------------------------------------- input
const keys = {}, pressed = {};
// T_* are the on-screen touch buttons (they behave exactly like keys)
const BIND = {
  left: ['ArrowLeft', 'KeyA', 'T_left'], right: ['ArrowRight', 'KeyD', 'T_right'], down: ['ArrowDown', 'KeyS', 'T_down'],
  jump: ['Space', 'KeyZ', 'ArrowUp', 'KeyW', 'T_jump'], attack: ['KeyX', 'KeyJ', 'T_attack'], shoot: ['KeyF', 'KeyL', 'T_shoot'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyC', 'KeyK', 'T_dash'], start: ['Enter'], pause: ['KeyP', 'Escape', 'T_pause'], home: ['KeyH', 'Backspace'], talk: ['KeyT', 'T_talk'],
};
addEventListener('keydown', e => {
  if (typeof chatOpen === 'function' && chatOpen()) { if (e.code === 'Escape') closeChat(); return; } // typing in the chat box is not game input
  if (!keys[e.code]) pressed[e.code] = true;
  keys[e.code] = true; initAudio();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
// ---------------------------------------------------------------- touch controls (phones & tablets)
const TOUCH_BTNS = [
  { id: 'T_left', x: 108, y: 608, r: 66, label: '◀' },
  { id: 'T_right', x: 262, y: 608, r: 66, label: '▶' },
  { id: 'T_down', x: 185, y: 468, r: 46, label: '▼', sub: 'SLIDE' },
  { id: 'T_jump', x: 1168, y: 600, r: 76, label: 'JUMP', col: '255,212,59' },
  { id: 'T_shoot', x: 1024, y: 646, r: 52, label: 'SHOOT', col: '143,227,255' },
  { id: 'T_attack', x: 1036, y: 502, r: 48, label: 'PUNCH', col: '255,140,120' },
  { id: 'T_dash', x: 1176, y: 436, r: 48, label: 'DASH', col: '200,170,255' },
  { id: 'T_pause', x: 640, y: 44, r: 30, label: 'II' },
  { id: 'T_talk', x: 880, y: 470, r: 50, label: 'TALK', col: '143,216,255', show: () => !!nearFriend() }, // only when you stand by a friend
];
const touchPtrs = new Map(); // pointerId -> touch button id
const inGameplay = () => ['play', 'dying', 'pause'].includes(G.state);
function canvasPt(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; }
function btnAt(pt) {
  let best = null, bd = 1e9;
  for (const b of TOUCH_BTNS) { if (b.show && !b.show()) continue; const d = Math.hypot(pt.x - b.x, pt.y - b.y); if (d < b.r * 1.3 && d < bd) { bd = d; best = b; } }
  return best;
}
function syncTouchKeys() {
  const down = new Set(touchPtrs.values());
  for (const b of TOUCH_BTNS) { const on = down.has(b.id); if (on && !keys[b.id]) pressed[b.id] = true; keys[b.id] = on; }
}
let fsTried = false;
function goFullscreen() { // Android browsers: full screen + landscape lock (inside the app this is handled natively)
  if (fsTried) return; fsTried = true;
  const el = document.documentElement;
  try { const p = el.requestFullscreen && el.requestFullscreen({ navigationUI: 'hide' }); if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {}); } catch (e) {}
}
cv.addEventListener('pointerdown', e => {
  initAudio();
  if (e.pointerType === 'touch') { G.touchUI = true; goFullscreen(); }
  const pt = canvasPt(e);
  if (G.touchUI && inGameplay()) {
    const b = btnAt(pt);
    if (b) { touchPtrs.set(e.pointerId, b.id); syncTouchKeys(); e.preventDefault(); return; }
  }
  G.click = pt;
  if (G.state !== 'select') pressed.Enter = true;
});
addEventListener('pointermove', e => {
  if (!touchPtrs.has(e.pointerId)) return;
  const b = btnAt(canvasPt(e));
  if (b) touchPtrs.set(e.pointerId, b.id); else touchPtrs.delete(e.pointerId); // slide between ◀ and ▶
  syncTouchKeys();
});
const releasePtr = e => { if (touchPtrs.delete(e.pointerId)) syncTouchKeys(); };
addEventListener('pointerup', releasePtr); addEventListener('pointercancel', releasePtr);
// controls described for the device in use (signs, title, prompts)
function forDevice(s) {
  if (!G.touchUI) return s;
  return s.replace(/Arrows \/ A-D/g, '◀ ▶').replace(/SPACE \/ Z/g, 'JUMP').replace(/DOWN \/ S/g, '▼')
    .replace(/SHIFT \/ C/g, 'DASH').replace(/X \/ J/g, 'PUNCH').replace(/F \/ L/g, 'SHOOT');
}
const promptKey = (keyText, touchText) => G.touchUI ? touchText : keyText;
const pad = { now: {}, prev: {} };
function pollPad() {
  pad.prev = pad.now; pad.now = {};
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g) : null;
  if (!gp) return;
  const b = i => gp.buttons[i] && gp.buttons[i].pressed;
  const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  pad.now = {
    left: ax < -0.4 || b(14), right: ax > 0.4 || b(15), down: ay > 0.5 || b(13),
    jump: b(0), attack: b(2), shoot: b(3) || b(6), dash: b(1) || b(5) || b(7), start: b(9) || b(0), pause: b(9), home: b(8),
  };
}
const held = a => BIND[a].some(c => keys[c]) || !!pad.now[a];
const tap = a => BIND[a].some(c => pressed[c]) || (!!pad.now[a] && !pad.prev[a]);

// ---------------------------------------------------------------- audio
let AC = null;
function initAudio() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      // iPhone: sound only starts after a tap, so play a silent blip during that first tap
      const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start(0);
    } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended' && !document.hidden) AC.resume();
}
function tone(f1, f2, dur, type = 'square', vol = 0.08, delay = 0) {
  if (!AC) return;
  const t0 = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
const SFX = {
  jump: () => tone(280, 560, 0.12, 'square', 0.04),
  wall: () => tone(330, 720, 0.1, 'square', 0.04),
  gem: () => { tone(988, 988, 0.07, 'sine', 0.08); tone(1319, 1319, 0.18, 'sine', 0.08, 0.07); },
  stomp: () => tone(320, 80, 0.15, 'triangle', 0.16),
  hit: () => tone(220, 60, 0.12, 'sawtooth', 0.07),
  hurt: () => tone(520, 90, 0.35, 'sawtooth', 0.07),
  dash: () => tone(150, 620, 0.14, 'sawtooth', 0.035),
  slide: () => tone(130, 60, 0.22, 'triangle', 0.08),
  swing: () => tone(620, 200, 0.08, 'triangle', 0.05),
  growl: () => tone(140, 90, 0.4, 'sawtooth', 0.06),
  roar: () => { tone(110, 50, 0.9, 'sawtooth', 0.11); tone(85, 40, 0.9, 'square', 0.05); },
  crash: () => tone(90, 30, 0.4, 'square', 0.13),
  bosshit: () => tone(240, 70, 0.25, 'square', 0.11),
  check: () => { tone(660, 660, 0.1, 'square', 0.05); tone(880, 880, 0.2, 'square', 0.05, 0.1); },
  clear: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.3, 'square', 0.05, i * 0.13)),
};

// ---------------------------------------------------------------- playable characters
// Each hero is painted in code from its plan sheet. When a real sprite sheet exists
// (64x64 frames, facing RIGHT, transparent PNG) save it at the `sheet` path and the
// game uses it automatically. `rows` = animation name -> [row, frameCount].
// All heroes share the same moves (user's choice): same speed, jump, double jump and dash.
// Only the looks differ. Change HERO_STATS to tune everyone at once.
const HERO_STATS = { run: 420, jump: 950, airJumps: 1, dashes: 1, dashTime: 0.17, ability: 'Double jump · Dash · Shoot' };
// Shot weapon — same for everyone; only the look changes (CHARS[].shot)
const SHOT = { speed: 720, life: 1.25, cooldown: 0.22, maxOnScreen: 3, bossDamage: 0.25, bossDazedDamage: 0.5, homing: 5, cone: 1.0, range: 600 };
const CHARS = [
  { id: 'deer', name: 'DEERBRUSH67', tag: 'Curious, friendly, determined',
    color: '#FFD43B', sheet: 'assets/deerbrush_sheet.png', confetti: ['#FFD43B', '#FFF2C2', '#FFA726', '#ffffff'],
    rows: { idle: [0, 4], walk: [1, 6], run: [2, 8], jump: [3, 4], attack: [4, 6], hurt: [5, 4], defeat: [6, 4] } },
  { id: 'mama', name: 'MAMA', tag: 'Cheerful, caring, supportive',
    color: '#2E9B49', sheet: 'assets/mama_sheet.png', confetti: ['#EF4C3C', '#F79A00', '#FFD200', '#34C759', '#ffffff'],
    rows: { idle: [0, 4], walk: [1, 6], run: [2, 8], jump: [3, 4], wave: [4, 4], cheer: [5, 6] } },
  { id: 'bottle', name: 'BOTTLEGUY', tag: 'Energetic, helpful, refreshed',
    color: '#55C7FF', sheet: 'assets/bottleguy_sheet.png', confetti: ['#E6FAFF', '#8EE3FF', '#55C7FF', '#ffffff'],
    rows: { idle: [0, 4], walk: [1, 6], run: [2, 8], jump: [3, 4], drink: [4, 6], cheer: [5, 6] } },
];
for (const c of CHARS) Object.assign(c, HERO_STATS);
for (const c of CHARS) if (c.sheet) { c.img = new Image(); c.ok = false; c.img.onload = () => { c.ok = true; }; c.img.src = c.sheet; }
const PH = 52, PSH = 30; // player height standing / sliding (fits under 1-tile gaps only when sliding)

// ---------------------------------------------------------------- level
let tiles = [], LW = 0;
const LH = 15;
const G = { clock: 0, stageIdx: 0, crumbles: {} };
// ---------------------------------------------------------------- save progress (stays on the device)
const SAVE_KEY = 'parkourQuest.save.v1';
const SAVE = Object.assign({ cleared: [], mushrooms: [], hero: 0, stage: 0 },
  (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } })());
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { /* storage off: play on without saving */ } }
// a stage unlocks when the one before it is cleared
function maxUnlockedStage() { return STAGES.length - 1; } // every stage can be picked from the start (cleared ones get a ✓)
function getT(tx, ty) { if (ty < 0 || ty >= LH || tx < 0 || tx >= LW) return '.'; return tiles[ty][tx]; }
function isSolid(tx, ty) {
  if (tx < 0 || tx >= LW) return true;
  if (ty < 0 || ty >= LH) return false;
  const c = tiles[ty][tx];
  if (c === 'K') { const k = G.crumbles[tx + ',' + ty]; return !k || k.state !== 'gone'; }
  if (c === 'D') return !!G.phaseA;   // moon-stones: the two groups take turns
  if (c === 'E') return !G.phaseA;
  return c === '#' || c === '=' || c === '<' || c === '>' || c === 'I' || (c === 'L' && G.gateClosed) || (c === 'X' && !G.gateOpen);
}
// crusher head position: 0 = pulled up at the top, 1 = slammed down on the floor
function crusherK(z) {
  const ph = (z.t + z.phase) % z.period, down = z.period * z.onFrac;
  return ph < down ? Math.min(1, ph / 0.1) : Math.max(0, 1 - (ph - down) / 0.55);
}
function isSolidStatic(tx, ty) { const c = getT(tx, ty); return c === '#' || c === '=' || c === '<' || c === '>' || c === 'I'; }
function touchSolid(x, y, w, h) {
  const x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 0.01) / TS);
  const y0 = Math.floor(y / TS), y1 = Math.floor((y + h - 0.01) / TS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isSolid(tx, ty)) return true;
  return false;
}
function moveBody(b, dx, dy, oneWay = true) {
  let hitX = 0, hitY = 0;
  b.x += dx;
  if (dx !== 0) {
    const y0 = Math.floor(b.y / TS), y1 = Math.floor((b.y + b.h - 0.01) / TS);
    if (dx > 0) { const tx = Math.floor((b.x + b.w) / TS); for (let ty = y0; ty <= y1; ty++) if (isSolid(tx, ty)) { b.x = tx * TS - b.w; hitX = 1; break; } }
    else { const tx = Math.floor(b.x / TS); for (let ty = y0; ty <= y1; ty++) if (isSolid(tx, ty)) { b.x = (tx + 1) * TS; hitX = -1; break; } }
  }
  const prevBottom = b.y + b.h;
  b.y += dy;
  if (dy !== 0) {
    const x0 = Math.floor(b.x / TS), x1 = Math.floor((b.x + b.w - 0.01) / TS);
    if (dy > 0) {
      const ty = Math.floor((b.y + b.h) / TS);
      for (let tx = x0; tx <= x1; tx++) {
        if (isSolid(tx, ty) || (oneWay && getT(tx, ty) === '-' && prevBottom <= ty * TS + 0.5)) { b.y = ty * TS - b.h; hitY = 1; break; }
      }
    } else {
      const ty = Math.floor(b.y / TS);
      for (let tx = x0; tx <= x1; tx++) if (isSolid(tx, ty)) { b.y = (ty + 1) * TS; hitY = -1; break; }
    }
  }
  return { hitX, hitY };
}

// The user's villains (plan sheets in Parkour_Game/). Level letters:
//   g EYEHOP (runner)  f VAMPIE (flyer)  v ROOTSHADE (tree)  w STARO (trickster)  m MOUSELLE (sorcerer)
//   h HOPLORD (crowned rabbit trickster)  x CROSSBLADE (twin blades)  n GRINDER (enforcer)  a ARCLIGHT (light manipulator)
//   b BURGER (chomper)  k CROWNED KICKER (soccer-ball kicker)  q BLUE FISH (flying fish)   — the user's 2026-12-03 sheets
//   p POPCORN (dasher with eyeless snake hands)  e HEDGEHOG (curls up and rolls)   — the user's Stage 8 villains
//   r BERRY MIMIC (looks like a magic berry, turns into a monster up close — the user's idea)
//   c COTTON CANDY CLOUD (flyer, Claude's design — not placed in any stage right now)
const FLOATERS = ['vampie', 'staro', 'crossblade', 'arclight', 'bluefish', 'candycloud'];
function makeEnemy(type, cx, by) {
  const base = { type, vx: 0, vy: 0, dir: -1, t: Math.random() * 5, flash: 0, hurtT: 0, dead: false, onGround: false, active: false, rot: 0,
    mode: 'idle', modeT: 0, cd: R(0.8, 2), hopT: R(0.3, 0.8), hopVx: 0 };
  if (type === 'hoplord') return Object.assign(base, { x: cx - 22, y: by - 84, w: 44, h: 84, hp: 3 });
  if (type === 'grinder') return Object.assign(base, { x: cx - 32, y: by - 86, w: 64, h: 86, hp: 4 });
  if (type === 'crossblade') return Object.assign(base, { x: cx - 30, y: by - 30, w: 60, h: 60, x0: cx - 30, y0: by - 30, hp: 3 });
  if (type === 'arclight') return Object.assign(base, { x: cx - 26, y: by - 44, w: 52, h: 88, x0: cx - 26, y0: by - 44, hp: 3 });
  if (type === 'eyehop') return Object.assign(base, { x: cx - 18, y: by - 52, w: 36, h: 52, hp: 1 });
  if (type === 'burger') return Object.assign(base, { x: cx - 26, y: by - 62, w: 52, h: 62, hp: 2, open: 0 });
  if (type === 'babysnake') return Object.assign(base, { x: cx - 18, y: by - 34, w: 36, h: 34, hp: 1 });
  if (type === 'axolotl') return Object.assign(base, { x: cx - 24, y: by - 36, w: 48, h: 36, hp: 2 });
  if (type === 'mimic') return Object.assign(base, { x: cx - 18, y: by - 40, w: 36, h: 40, x0: cx - 18, y0: by - 40, hp: 2, mode: 'hide' });
  if (type === 'craggle') return Object.assign(base, { x: cx - 26, y: by - 58, w: 52, h: 58, hp: 3 });
  if (type === 'hedgehog') return Object.assign(base, { x: cx - 20, y: by - 40, w: 40, h: 40, hp: 2 });
  if (type === 'popcorn') return Object.assign(base, { x: cx - 22, y: by - 70, w: 44, h: 70, hp: 2 });
  if (type === 'candycloud') return Object.assign(base, { x: cx - 30, y: by - 22, w: 60, h: 44, x0: cx - 30, y0: by - 22, hp: 2 });
  if (type === 'crownkick') return Object.assign(base, { x: cx - 23, y: by - 74, w: 46, h: 74, hp: 2 });
  if (type === 'bluefish') return Object.assign(base, { x: cx - 20, y: by - 64, w: 40, h: 64, x0: cx - 20, y0: by - 64, hp: 2 });
  if (type === 'rootshade') return Object.assign(base, { x: cx - 30, y: by - 72, w: 60, h: 72, hp: 3 });
  if (type === 'mouselle') return Object.assign(base, { x: cx - 20, y: by - 56, w: 40, h: 56, hp: 2 });
  if (type === 'staro') return Object.assign(base, { x: cx - 20, y: by - 21, w: 40, h: 42, x0: cx - 20, y0: by - 21, hp: 2 });
  return Object.assign(base, { x: cx - 20, y: by - 20, w: 40, h: 40, x0: cx - 20, y0: by - 20, hp: 1 }); // vampie
}
function makeBoss() {
  const s = G.bossSpawn;
  if (STAGES[G.stageIdx].boss === 'flareshade') return {
    kind: 'flareshade', name: 'THE FLARESHADE', title: 'Embodiment of Chaotic Flames',
    enrageText: 'THE FLARESHADE BLAZES!', enrageSub: 'Double Inferno Waves — bigger bursts!',
    x: s.x - 55, y: -240, w: 110, h: 120, vx: 0, vy: 0, hp: 10, maxHp: 10, state: 'sleep', t: 0, facing: -1,
    inv: 0, flash: 0, last: '', anim: 0, enraged: false, hoverY: 170, tx: s.x - 55, second: 0 };
  if (STAGES[G.stageIdx].boss === 'zigvolt') return {
    kind: 'zigvolt', name: 'ZIGVOLT', title: 'Lord of the Storm',
    enrageText: 'ZIGVOLT OVERLOADS!', enrageSub: 'Faster dashes — STORM OVERLOAD!',
    x: s.x - 60, y: -220, w: 120, h: 110, vx: 0, vy: 0, hp: 9, maxHp: 9, state: 'sleep', t: 0, facing: -1,
    inv: 0, flash: 0, last: '', anim: 0, enraged: false, hoverY: 190, tx: s.x - 60 };
  if (STAGES[G.stageIdx].boss === 'gatekeeper') return { // first boss: kept a bit weaker on purpose
    kind: 'gatekeeper', name: 'THE GATEKEEPER', title: 'Guardian of the First Gate',
    enrageText: 'THE GATEKEEPER ENFORCES ORDER!', enrageSub: 'Faster slams — more void pillars!',
    x: s.x - 100, y: 13 * TS - 172, w: 200, h: 172, vx: 0, vy: 0, hp: 6, maxHp: 6, state: 'sleep', t: 0, facing: -1,
    inv: 0, flash: 0, last: '', anim: 0, enraged: false, crouch: 0, stepT: 0, stepSide: false, tilt: 0 };
  if (STAGES[G.stageIdx].boss === 'overlord') return {
    kind: 'overlord', name: 'THE OVERLORD', title: 'Mastermind of the Shadows',
    enrageText: 'THE OVERLORD UNLEASHES HIS POWER!', enrageSub: 'He summons Vampies — bigger Dark Surges!',
    x: s.x - 50, y: 13 * TS - 144, w: 100, h: 144, vx: 0, vy: 0, hp: 10, maxHp: 10, state: 'sleep', t: 0, facing: -1,
    inv: 0, flash: 0, last: '', anim: 0, enraged: false, reach: 0, surges: 0 };
  if (STAGES[G.stageIdx].boss === 'voltcrow') return {
    kind: 'voltcrow', name: 'BARON VOLTCROW', title: 'Storm-lord of the Moonlit Woods',
    enrageText: 'VOLTCROW IS SUPERCHARGED!', enrageSub: 'Faster dives and feather storms!',
    x: s.x - 50, y: -180, w: 100, h: 80, vx: 0, vy: 0, hp: 10, maxHp: 10, state: 'sleep', t: 0, facing: -1, // final boss (Stage 5)
    inv: 0, flash: 0, last: '', anim: 0, enraged: false, hoverY: 150, tx: s.x - 50, bombT: 1, n: 0, target: null };
  if (STAGES[G.stageIdx].boss === 'cryoshell') return { // Stage 7 final boss (Claude's design)
    kind: 'cryoshell', name: 'KING CRYOSHELL', title: 'Frozen Monarch of the Summit',
    enrageText: 'KING CRYOSHELL IS FURIOUS!', enrageSub: 'Faster spins — more icicles!',
    x: s.x - 75, y: s.y - 110, w: 150, h: 110, vx: 0, vy: 0, hp: 12, maxHp: 12, state: 'sleep', t: 0, facing: -1, tough: true,
    inv: 0, flash: 0, last: '', anim: 0, enraged: false, bounces: 0, n: 0, spinA: 0 };
  if (STAGES[G.stageIdx].boss === 'vevemorea') return { // Stage 8 boss (the user's idea): a two-headed cobra
    kind: 'vevemorea', name: 'SNAKE VEVEMOREA', title: 'Two-Headed Cobra of the Carnival',
    enrageText: 'SNAKE VEVEMOREA IS FURIOUS!', enrageSub: 'Faster dashes — longer strikes — more venom!',
    x: s.x - 80, y: s.y - 220, w: 160, h: 220, vx: 0, vy: 0, hp: 12, maxHp: 12, state: 'sleep', t: 0, facing: -1, tough: true,
    inv: 0, flash: 0, last: '', anim: 0, enraged: false, bounces: 0, lowR: 0, highR: 0 };
  // Grimhowl is the Stage 6 final boss now: tougher and faster ("tough")
  return { kind: 'grimhowl', name: 'WARLORD GRIMHOWL', title: 'Tyrant of the Rust Works',
    enrageText: 'GRIMHOWL IS ENRAGED!', enrageSub: 'Faster attacks — watch the ceiling!',
    x: s.x - 55, y: s.y - 130, w: 110, h: 130, vx: 0, vy: 0, hp: 12, maxHp: 12, state: 'sleep', t: 0, facing: -1, tough: true,
    inv: 0, flash: 0, last: '', throwN: 0, anim: 0, enraged: false };
}
function makePlayer(x, y) {
  const C = CHARS[G.charIdx || 0];
  return { x, y, w: 34, h: PH, vx: 0, vy: 0, facing: 1, onGround: false, coyote: 0, jumpBuf: 0, wallDir: 0, wallSlide: false,
    wallLock: 0, dashing: 0, dashDir: 1, dashAvail: C.dashes || 1, dashes: C.dashes || 1, dashTime: C.dashTime || 0.17, sliding: 0, attackT: 0, attackCD: 0, hitList: new Set(),
    inv: 0, hp: 3, maxHp: 3, anim: 0, sx: 1, sy: 1, plat: null,
    ch: G.charIdx || 0, run: C.run, jumpV: C.jump, airJumps: C.airJumps, airLeft: C.airJumps, flip: 0 };
}

function loadLevel() {
  const rows = Array.from({ length: LH }, () => '');
  const STG = STAGES[G.stageIdx];
  for (const sec of STG.sections) {
    const w = Math.max(...sec.map(r => r.length));
    for (let i = 0; i < LH; i++) rows[i] += (sec[i] || '').padEnd(w, '.');
  }
  LW = rows[0].length; tiles = rows.map(r => r.split(''));
  G.phaseTiles = []; G.phaseT = 0; G.phaseA = true;
  G.enemies = []; G.enemySpawns = []; G.gems = []; G.plats = []; G.checks = []; G.signs = []; G.goal = null; G.gates = [];
  G.springs = []; G.crumbles = {}; G.zaps = []; G.lava = []; G.belts = []; G.icicles = []; G.cannons = []; G.berries = [];
  let pi = 0, gateL = null, gateR = null, zi = 0;
  for (let ty = 0; ty < LH; ty++) for (let tx = 0; tx < LW; tx++) {
    const c = tiles[ty][tx], cx = tx * TS + TS / 2, by = (ty + 1) * TS;
    let clear = true;
    switch (c) {
      case 'P': G.start = { x: cx - 17, y: by - PH }; break;
      case 'o': G.gems.push({ x: cx, y: ty * TS + TS / 2, t: Math.random() * 6, got: false }); break;
      case 'g': spawnEnemy(makeEnemy('eyehop', cx, by)); break;
      case 'f': spawnEnemy(makeEnemy('vampie', cx, ty * TS + TS / 2 + 20)); break;
      case 'v': spawnEnemy(makeEnemy('rootshade', cx, by)); break;
      case 'w': spawnEnemy(makeEnemy('staro', cx, ty * TS + TS / 2 + 21)); break;
      case 'm': spawnEnemy(makeEnemy('mouselle', cx, by)); break;
      case 'h': spawnEnemy(makeEnemy('hoplord', cx, by)); break;
      case 'n': spawnEnemy(makeEnemy('grinder', cx, by)); break;
      case 'x': spawnEnemy(makeEnemy('crossblade', cx, ty * TS + TS / 2 + 30)); break;
      case 'a': spawnEnemy(makeEnemy('arclight', cx, ty * TS + TS / 2 + 44)); break;
      case 'b': spawnEnemy(makeEnemy('burger', cx, by)); break;
      case 'k': spawnEnemy(makeEnemy('crownkick', cx, by)); break;
      case 'r': spawnEnemy(makeEnemy('mimic', cx, ty * TS + TS / 2 + 20)); break;
      case 'e': spawnEnemy(makeEnemy('hedgehog', cx, by)); break;
      case 'u': spawnEnemy(makeEnemy('craggle', cx, by)); break; // Stage 9 rock villain
      case 'p': spawnEnemy(makeEnemy('popcorn', cx, by)); break;
      case 'c': spawnEnemy(makeEnemy('candycloud', cx, ty * TS + TS / 2 + 22)); break;
      case 'q': spawnEnemy(makeEnemy('bluefish', cx, ty * TS + TS / 2 + 32)); break;
      case 'S': G.springs.push({ x: cx, y: by, squash: 0, turtle: true }); break; // every trampoline is the turtle trampoline now
      case 'K': G.crumbles[tx + ',' + ty] = { tx, ty, state: 'ok', t: 0 }; clear = false; break;
      case 'M': { const sp = [1.0, 0.8, 1.2][pi % 3];
        G.plats.push({ x: tx * TS, y: ty * TS + 10, w: TS * 3, h: 20, x0: tx * TS, y0: ty * TS + 10, range: TS * 6, t: pi * 1.7, sp, dx: 0, dy: 0, axis: 'x' }); pi++; break; }
      case 'V': { // rising platform: goes UP 5 tiles and back
        G.plats.push({ x: tx * TS, y: ty * TS + 10, w: TS * 3, h: 20, x0: tx * TS, y0: ty * TS + 10, range: TS * 5, t: pi * 1.3, sp: 0.75, dx: 0, dy: 0, axis: 'y', rock: true }); pi++; break; }
      case 'Z': { // zap barrier: emitter on the floor, beam up to 4 tiles (stops at rock)
        let top = ty; while (top > ty - 3 && !isSolidStatic(tx, top - 1)) top--;
        G.zaps.push({ x: cx, tx, top: top * TS, bottom: by, period: 2.8, phase: (zi++ * 0.7) % 2.8, t: 0, on: false, warn: false }); break; }
      case 'J': { // flame geyser: same timing idea as a zap barrier, painted as fire
        let top = ty; while (top > ty - 3 && !isSolidStatic(tx, top - 1)) top--;
        G.zaps.push({ x: cx, tx, top: top * TS, bottom: by, period: 3.0, phase: (zi++ * 0.9) % 3.0, t: 0, on: false, warn: false, fire: true }); break; }
      case '~': G.lava.push({ tx, ty, surface: getT(tx, ty - 1) !== '~' }); clear = false; break;
      case 'C': G.checks.push({ x: cx, y: by, on: false, t: 0 }); break;
      case 'T': G.signs.push({ x: cx, y: by, near: false }); break;
      case 'B': G.bossSpawn = { x: cx, y: by }; break;
      case 'G': G.goal = { x: cx, y: by, t: 0, open: false, near: false }; break;
      case 'L': if (gateL === null) gateL = tx; G.gates.push({ tx, ty, k: 'L' }); clear = false; break;
      case 'D': case 'E': G.phaseTiles.push({ tx, ty, group: c }); clear = false; break;
      case 'I': clear = false; break; // ice: solid and slippery
      case 'A': G.cannons.push({ x: tx * TS, y: by, timer: 0, cool: 0, kick: 0, t: Math.random() * 5 }); break; // snake cannon (3 tiles wide)
      case 'R': G.springs.push({ x: cx, y: by, squash: 0, turtle: true }); break; // turtle trampoline
      case 'F': G.berries.push({ x: cx, y: ty * TS + TS / 2, t: Math.random() * 6, got: false }); break; // magic berry
      case 'U': G.icicles.push({ x: cx, y0: ty * TS + 2, y: ty * TS + 2, vy: 0, state: 'hang', t: 0 }); break;
      case '<': case '>': G.belts.push({ tx, ty, dir: c === '>' ? 1 : -1 }); clear = false; break;
      case 'Y': { // crusher: hangs here, slams down to the first floor below
        let b = ty; while (b < LH - 1 && !isSolidStatic(tx, b + 1)) b++;
        G.zaps.push({ x: cx, tx, top: ty * TS, bottom: (b + 1) * TS, period: 3.0, phase: (zi++ * 0.8) % 3.0, onFrac: 0.28,
          t: 0, on: false, warn: false, crusher: true }); break; }
      case 'X': if (gateR === null) gateR = tx; G.gates.push({ tx, ty, k: 'X' }); clear = false; break;
      default: clear = false;
    }
    if (clear) tiles[ty][tx] = '.';
  }
  G.signs.sort((a, b) => a.x - b.x);
  G.signs.forEach((s, i) => { s.text = STG.signs[i] || ''; });
  G.arena = { l: gateL * TS, r: (gateR + 1) * TS };
  G.gemTotal = G.gems.length;
  placeBerry(STG);
  placeFriends(); // Ishoya and Noodle, the friends you can chat to (friends.js)
}
// the magic berry turns up in a different spot every time you play a stage — never in the part just before the boss
function placeBerry(STG) {
  const secW = STG.sections.map(sec => Math.max(...sec.map(r => r.length)));
  const keep = 2 + (STG.sections.helpers || 0); // boss arena + goal + the helper sections in front of the arena
  const endTx = secW.slice(0, -keep).reduce((a, b) => a + b, 0) - 4;
  const startTx = Math.floor(G.start.x / TS) + 14;
  const free = (tx, ty) => getT(tx, ty) === '.';
  const near = (x, list, d) => list.some(o => Math.abs(o.x - x) < d);
  const spots = [];
  for (let tx = startTx; tx < endTx; tx++) for (let ty = 3; ty < LH - 1; ty++) {
    if (!isSolidStatic(tx, ty + 1) || !isSolidStatic(tx - 1, ty + 1) || !isSolidStatic(tx + 1, ty + 1)) continue; // on solid floor
    if (!free(tx, ty) || !free(tx, ty - 1) || !free(tx, ty - 2) || !free(tx - 1, ty) || !free(tx + 1, ty)) continue; // room to grab it
    const x = tx * TS + TS / 2;
    if (near(x, G.zaps, TS * 3) || near(x, G.springs, TS * 2) || near(x, G.cannons, TS * 4) || near(x, G.checks, TS * 2) ||
        near(x, G.signs, TS * 2) || near(x, G.lava.map(l => ({ x: l.tx * TS })), TS * 3) || near(x, G.icicles, TS * 2) ||
        near(x, G.enemySpawns.map(e => ({ x: e.x + e.w / 2 })), TS * 3)) continue;
    spots.push({ x, y: ty * TS + TS / 2 });
  }
  if (!spots.length) return;
  const s = spots[Math.floor(Math.random() * spots.length)];
  G.berries.push({ x: s.x, y: s.y, t: Math.random() * 6, got: false });
}

function newGame() {
  loadLevel();
  Object.assign(G, { gateClosed: false, gateOpen: false, bossActive: false, bossDefeated: false, bossGone: false,
    projs: [], shots: [], parts: [], texts: [], ghosts: [], gemsGot: 0, kills: 0, time: 0, shake: 0, hitstop: 0, banner: null,
    key: null, hasKey: false, rescueT: 0 });
  if (!G.saved) G.saved = [];
  G.boss = makeBoss();
  G.respawn = { x: G.start.x, y: G.start.y };
  G.player = makePlayer(G.start.x, G.start.y);
  G.cam = { x: 0, look: 0 };
  stageVisuals();
}
// painted backgrounds + tiles are made once per stage and cached
const VIS = {};
let LAY = null, TILECV = null;
function stageVisuals() {
  const i = G.stageIdx;
  for (const k in VIS) if (+k !== i) { // phones have little canvas memory: free the other stage's art
    const v = VIS[k]; for (const c of [v.tiles, ...Object.values(v.lay)]) { c.width = 0; c.height = 0; }
    delete VIS[k];
  }
  if (!VIS[i]) VIS[i] = { lay: makeLayers(STAGES[i].theme), tiles: buildTileCanvas(STAGES[i].theme) };
  LAY = VIS[i].lay; TILECV = VIS[i].tiles;
}
function startStage(i) {
  G.stageIdx = i; newGame();
  G.banner = { text: `STAGE ${i + 1}`, sub: STAGES[i].name, t: 2.4, max: 2.4 };
}
function respawn(full) {
  const hp = full ? 3 : G.player.hp, maxHp = full ? 3 : G.player.maxHp; // extra hearts from coins stay until game over
  G.player = makePlayer(G.respawn.x, G.respawn.y);
  G.player.hp = hp; G.player.maxHp = maxHp; G.player.inv = 1.0;
  G.projs = []; G.shots = [];
  for (const k in G.crumbles) { G.crumbles[k].state = 'ok'; G.crumbles[k].t = 0; }
  for (const ic of G.icicles) { ic.state = 'hang'; ic.y = ic.y0; ic.vy = 0; ic.t = 0; }
  for (const bb of G.berries) bb.got = false; // magic berries grow back
  for (const c of G.cannons) { c.timer = 0; c.cool = 0; }
  if (G.bossActive && !G.bossDefeated) { G.bossActive = false; G.gateClosed = false; G.boss = makeBoss(); }
  // every villain comes back at its starting spot (gems and checkpoints you already got stay yours)
  G.enemies = G.enemySpawns.map(s => Object.assign({}, s, { t: Math.random() * 5, cd: R(0.8, 2), hopT: R(0.3, 0.8) }));
  G.cam.x = clamp(G.player.x - W / 2, 0, LW * TS - W);
}
function spawnEnemy(e) { G.enemies.push(e); G.enemySpawns.push(Object.assign({}, e)); } // remember its starting state

// ---------------------------------------------------------------- effects
function dust(x, y, n) {
  for (let i = 0; i < n; i++) G.parts.push({ x: x + R(-8, 8), y: y - R(0, 4), vx: R(-90, 90), vy: R(-80, -10),
    life: R(0.3, 0.5), max: 0.5, r: R(4, 8), col: '#efe3cb', grav: 0, grow: 14 });
}
function burst(x, y, n, col) {
  for (let i = 0; i < n; i++) { const a = R(0, 6.283), s = R(120, 380);
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: R(0.25, 0.5), max: 0.5, r: R(3, 6), col, grav: 700, grow: -4 }); }
}
const POW = ['POW!', 'BAM!', 'WHAM!', 'BONK!'];
function addText(x, y, text, col = '#ffe14d') { G.texts.push({ x, y, text, col, life: 0.7 }); }

// ---------------------------------------------------------------- player
function attackBox(p) { return { x: p.facing > 0 ? p.x + p.w - 6 : p.x - 52, y: p.y + 6, w: 58, h: 40 }; }
function startSlide(p) {
  p.sliding = 0.5; p.vx = Math.sign(p.vx) * Math.max(Math.abs(p.vx) + 180, 600); p.facing = Math.sign(p.vx);
  p.y += PH - PSH; p.h = PSH; p.hitList = new Set(); SFX.slide();
}
function tryStand(p) {
  const d = PH - PSH;
  if (!touchSolid(p.x + 1, p.y - d, p.w - 2, d)) { p.y -= d; p.h = PH; p.sliding = 0; return true; }
  p.sliding = Math.max(p.sliding, 0.05);
  if (Math.abs(p.vx) < 160) p.vx = p.facing * 160;
  return false;
}
function hurtPlayer(n, fromX, flyer) {
  const p = G.player;
  if (p.inv > 0 || G.state !== 'play') return false;
  if (p.big) { // big from the magic berry: ANY hit just shrinks you back to normal, no heart lost
    p.big = false; p.inv = 1.4; p.launch = false; G.shake = Math.max(G.shake, 8); G.hitstop = 0.08;
    [880, 660, 440].forEach((f, i) => tone(f, f * 0.8, 0.1, 'square', 0.05, i * 0.07));
    burst(p.x + p.w / 2, p.y + p.h / 2, 16, '#FF4FA0'); addText(p.x + p.w / 2, p.y - 20, 'SAVED!', '#FF8AC4');
    if (p.sliding) tryStand(p);
    p.dashing = 0; if (fromX !== undefined) p.vx = Math.sign((p.x + p.w / 2 - fromX) || 1) * 380; p.vy = -520;
    return true;
  }
  p.hp -= n; p.inv = 1.4; SFX.hurt(); G.shake = Math.max(G.shake, 10); G.hitstop = 0.08;
  burst(p.x + p.w / 2, p.y + p.h / 2, 12, '#ff5a3c');
  if (p.sliding) tryStand(p);
  p.dashing = 0;
  if (fromX !== undefined) p.vx = Math.sign((p.x + p.w / 2 - fromX) || 1) * 380;
  p.vy = -520;
  if (p.hp <= 0) { G.state = 'dying'; G.dieT = 1.6; p.vy = -850; p.vx = 0; }
  return true;
}
const MAX_HEARTS = 9; // room on screen for 9 hearts
function coinHeart(p) {
  if (p.hp >= p.maxHp && p.maxHp < MAX_HEARTS) p.maxHp++; // hearts full: you get an extra heart slot
  if (p.hp < p.maxHp) p.hp++;
  [784, 1047, 1319].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.06, i * 0.07));
  burst(p.x + p.w / 2, p.y, 14, '#ff5a6a'); addText(p.x + p.w / 2, p.y - (p.big ? 270 : 40), '+1 HEART!', '#ff8a8a');
}
function fellInPit() { // falling costs a heart, even with the magic berry
  const p = G.player; p.hp--; SFX.hurt();
  if (p.hp <= 0) { G.state = 'over'; } else respawn(false);
}

function onIce(b) { // standing on ice?
  const ty = Math.floor((b.y + b.h + 2) / TS);
  return getT(Math.floor((b.x + 4) / TS), ty) === 'I' || getT(Math.floor((b.x + b.w - 4) / TS), ty) === 'I';
}
function icePuff(p) {
  G.parts.push({ x: p.x + p.w / 2 + R(-10, 10), y: p.y + p.h - 2, vx: R(-40, 40), vy: R(-60, -10),
    life: R(0.3, 0.5), max: 0.5, r: R(2, 4), col: Math.random() < 0.5 ? '#ffffff' : '#bfe8ff', grav: 0, grow: 6 });
}
// icicles: shake when you run underneath, drop, shatter, then grow back
function updateIcicles(dt) {
  const p = G.player, pc = p.x + p.w / 2;
  for (const ic of G.icicles) {
    ic.t -= dt;
    if (ic.state === 'hang') {
      if (G.state === 'play' && Math.abs(pc - ic.x) < 70 && p.y > ic.y0) { ic.state = 'shake'; ic.t = 0.45; tone(1500, 1300, 0.1, 'triangle', 0.03); }
    } else if (ic.state === 'shake') {
      if (ic.t <= 0) { ic.state = 'fall'; ic.vy = 0; }
    } else if (ic.state === 'fall') {
      ic.vy = Math.min(ic.vy + 2200 * dt, 1300); ic.y += ic.vy * dt;
      const hit = { x: ic.x - 12, y: ic.y, w: 24, h: 52 };
      if (G.state === 'play' && overlap(p, hit)) { if (hurtPlayer(1, ic.x)) addText(ic.x, ic.y - 10, 'CRACK!', '#bfe8ff'); shatterIcicle(ic); }
      else if (touchSolid(ic.x - 4, ic.y + 48, 8, 6) || ic.y > LH * TS) shatterIcicle(ic);
    } else if (ic.state === 'gone' && ic.t <= 0) { ic.state = 'grow'; ic.t = 0.8; ic.y = ic.y0; }
    else if (ic.state === 'grow' && ic.t <= 0) ic.state = 'hang';
  }
}
function shatterIcicle(ic) {
  ic.state = 'gone'; ic.t = 3.5;
  for (let i = 0; i < 8; i++) G.parts.push({ x: ic.x + R(-6, 6), y: ic.y + 34, vx: R(-160, 160), vy: R(-260, -60),
    life: R(0.4, 0.7), max: 0.7, r: R(2, 4.5), col: Math.random() < 0.5 ? '#e8f8ff' : '#9fd8ff', grav: 1300, grow: 0 });
  if (Math.abs(ic.x - (G.cam.x + W / 2)) < W) tone(2000, 900, 0.12, 'square', 0.03);
}

function updatePlayer(dt) {
  const p = G.player;
  if (p.cannon) { // inside the snake cannon: wait, then BOOM
    const c = p.cannon, m = cannonMuzzle(c);
    p.x = m.x - p.w / 2 - 30; p.y = m.y - p.h / 2 + 20; p.vx = 0; p.vy = 0;
    c.timer -= dt;
    if (c.timer <= 0) {
      p.cannon = null; c.cool = 1.0; c.kick = 1;
      p.x = m.x - p.w / 2; p.y = m.y - p.h / 2;
      p.vx = 1000; p.vy = -1500; p.facing = 1; p.bounce = true; p.launch = true; p.onGround = false; p.coyote = 0;
      p.airLeft = p.airJumps; p.dashAvail = p.dashes; p.flip = 0.6;
      G.shake = Math.max(G.shake, 10); tone(90, 40, 0.35, 'square', 0.1); tone(400, 1200, 0.3, 'sawtooth', 0.04);
      for (let i = 0; i < 14; i++) G.parts.push({ x: m.x, y: m.y, vx: R(-60, 160), vy: R(-160, 40), life: R(0.4, 0.8), max: 0.8, r: R(6, 12), col: Math.random() < 0.5 ? '#e8e0d0' : '#a09890', grav: -40, grow: 14 });
      burst(m.x, m.y, 10, '#FFC23A');
    }
    return;
  }
  if (p.plat) moveBody(p, p.plat.dx, p.plat.dy); // ride moving / rising platforms
  const move = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
  p.jumpBuf = tap('jump') ? 0.13 : p.jumpBuf - dt;
  p.coyote = p.onGround ? 0.1 : p.coyote - dt;
  p.attackCD -= dt; p.attackT -= dt; p.wallLock -= dt; p.inv -= dt;
  p.anim += dt * (p.onGround ? Math.max(5, Math.abs(p.vx) / 28) : 6);
  if (p.onGround || p.wallSlide) { p.dashAvail = p.dashes; p.airLeft = p.airJumps; }
  p.flip = Math.max(0, p.flip - dt);

  if (tap('dash') && p.dashAvail && !p.dashing && !p.sliding) {
    p.dashing = p.dashTime; p.dashAvail--; p.dashDir = move || p.facing; p.facing = p.dashDir; p.hitList = new Set(); SFX.dash();
  }
  if (held('down') && p.onGround && !p.sliding && !p.dashing && Math.abs(p.vx) > 120) startSlide(p);
  if (tap('attack') && p.attackCD <= 0 && !p.sliding) { p.attackT = 0.22; p.attackCD = 0.3; p.hitList = new Set(); SFX.swing(); }
  p.shootT = (p.shootT || 0) - dt; p.shootCD = (p.shootCD || 0) - dt;
  if (tap('shoot') && p.shootCD <= 0 && !p.sliding && G.shots.length < SHOT.maxOnScreen) fireShot(p);

  if (p.dashing > 0) {
    p.dashing -= dt; p.vx = p.dashDir * 950; p.vy = 0;
    G.ghosts.push(Object.assign({}, p, { life: 0.22 }));
    if (CHARS[p.ch].id === 'bottle') for (let i = 0; i < 2; i++) // fizz bubbles
      G.parts.push({ x: p.x + p.w / 2 + R(-10, 10), y: p.y + R(8, p.h - 6), vx: -p.dashDir * R(20, 80), vy: R(-90, -30),
        life: R(0.3, 0.6), max: 0.6, r: R(2, 4.5), col: Math.random() < 0.5 ? '#E6FAFF' : '#8EE3FF', grav: -60, grow: 2 });
    if (p.dashing <= 0) { p.dashing = 0; p.vx = p.dashDir * p.run; }
  } else if (p.sliding > 0) {
    p.sliding -= dt; p.vx = approach(p.vx, 0, 650 * dt);
    if (Math.random() < 0.5) dust(p.x + p.w / 2, p.y + p.h, 1);
    if (p.sliding <= 0 || Math.abs(p.vx) < 90 || !p.onGround) tryStand(p);
  } else {
    const ctrl = p.wallLock > 0 || p.launch ? 0 : move; // a cannon launch flies straight and true
    const ice = p.onGround && onIce(p); // ice: slow to speed up, very slow to stop
    if (ctrl) {
      const over = Math.sign(p.vx) === ctrl && Math.abs(p.vx) > p.run;
      p.vx = approach(p.vx, ctrl * p.run, (over ? 900 : (ice ? 1100 : p.onGround ? 3400 : 2200)) * dt); p.facing = ctrl;
      if (ice && Math.sign(p.vx) !== ctrl && Math.abs(p.vx) > 120 && Math.random() < 0.4) icePuff(p);
    } else if (p.wallLock <= 0 && !p.launch) {
      p.vx = approach(p.vx, 0, (ice ? 330 : p.onGround ? 3200 : 800) * dt);
      if (ice && Math.abs(p.vx) > 120 && Math.random() < 0.3) icePuff(p);
    }
  }

  if (!p.dashing) {
    let g = GRAV;
    if (p.vy >= 0) p.bounce = false; // spring bounces always go full height
    if (p.vy < 0 && !held('jump') && !p.bounce) g *= 2.3; else if (p.vy > 0) g *= 1.2;
    p.vy = Math.min(p.vy + g * dt, 1150);
    if (p.wallSlide && p.vy > 170) p.vy = 170;
  }

  if (p.jumpBuf > 0) {
    if (p.coyote > 0) {
      const slid = p.sliding > 0;
      if (!slid || tryStand(p)) {
        p.vy = -p.jumpV;
        if (slid) p.vx = p.facing * Math.max(Math.abs(p.vx), 620); // slide-jump = long jump
        p.coyote = 0; p.jumpBuf = 0; p.onGround = false; p.sx = 0.75; p.sy = 1.28; p.dashing = 0;
        SFX.jump(); dust(p.x + p.w / 2, p.y + p.h, 6);
      }
    } else if (p.wallDir) {
      p.vy = -880; p.vx = -p.wallDir * 480; p.facing = -p.wallDir; p.wallLock = 0.16; p.jumpBuf = 0; p.dashAvail = p.dashes;
      p.sx = 0.8; p.sy = 1.2; SFX.wall(); dust(p.wallDir > 0 ? p.x + p.w : p.x, p.y + p.h / 2, 6);
    } else if (p.airLeft > 0 && !p.sliding) { // double jump (all heroes)
      p.airLeft--; p.vy = -p.jumpV * 0.88; p.jumpBuf = 0; p.dashing = 0; p.flip = 0.4; p.sx = 0.8; p.sy = 1.2;
      tone(520, 1040, 0.14, 'square', 0.045);
      const cols = CHARS[p.ch].confetti;
      for (let i = 0; i < 14; i++) G.parts.push({ x: p.x + p.w / 2, y: p.y + p.h, vx: R(-160, 160), vy: R(-40, 160), life: R(0.4, 0.7), max: 0.7,
        r: R(2.5, 4.5), col: cols[i % cols.length], grav: 500, grow: 0 });
    }
  }

  if (p.onGround && Math.abs(p.vx) > 300 && Math.random() < 0.12) dust(p.x + p.w / 2, p.y + p.h, 1);
  const prevBottom = p.y + p.h, wasGround = p.onGround;
  const r = moveBody(p, p.vx * dt, p.vy * dt);
  if (r.hitX) { p.vx = 0; p.launch = false; if (p.dashing) p.dashing = 0.001; }
  if (p.launch && (p.dashing || (p.onGround && p.vy >= 0))) p.launch = false;
  p.onGround = false; p.plat = null;
  if (r.hitY === 1) { p.vy = 0; p.onGround = true; }
  else if (r.hitY === -1 && p.vy < 0) p.vy = 0;
  if (p.vy >= 0) for (const m of G.plats) {
    if (p.x + p.w > m.x + 2 && p.x < m.x + m.w - 2 && prevBottom <= m.y + 1 && p.y + p.h >= m.y) {
      p.y = m.y - p.h; p.vy = 0; p.onGround = true; p.plat = m;
    }
  }
  if (p.onGround && !wasGround) { p.sx = 1.25; p.sy = 0.78; dust(p.x + p.w / 2, p.y + p.h, 5); p.launch = false; }
  if (p.onGround && G.belts.length) { // conveyor belts carry you along
    const c = getT(Math.floor((p.x + p.w / 2) / TS), Math.floor((p.y + p.h + 2) / TS));
    if (c === '>' || c === '<') moveBody(p, (c === '>' ? 1 : -1) * 150 * dt, 0);
  }
  p.sx = approach(p.sx, 1, dt * 4); p.sy = approach(p.sy, 1, dt * 4);

  p.wallDir = 0;
  if (!p.onGround && !p.sliding) {
    if (touchSolid(p.x - 3, p.y + 10, 3, p.h - 20)) p.wallDir = -1;
    else if (touchSolid(p.x + p.w, p.y + 10, 3, p.h - 20)) p.wallDir = 1;
  }
  p.wallSlide = p.wallDir !== 0 && p.vy > 0 && move === p.wallDir;
  if (p.wallSlide && Math.random() < 0.3) dust(p.wallDir > 0 ? p.x + p.w : p.x, p.y + 12, 1);

  // spikes
  const x0 = Math.floor(p.x / TS), x1 = Math.floor((p.x + p.w - 1) / TS), y0 = Math.floor(p.y / TS), y1 = Math.floor((p.y + p.h - 1) / TS);
  spike: for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (getT(tx, ty) === '^') {
      const sx = tx * TS + 6, sy = ty * TS + 22;
      if (p.x < sx + TS - 12 && p.x + p.w > sx && p.y + p.h > sy) { hurtPlayer(1, tx * TS + TS / 2); p.vy = -750; break spike; }
    }
  }
  // lava: burns and bounces you back up (always bounces, even while flashing after a hit)
  if (G.lava.length) {
    const lx0 = Math.floor(p.x / TS), lx1 = Math.floor((p.x + p.w - 1) / TS), ly = Math.floor((p.y + p.h - 6) / TS);
    for (let tx = lx0; tx <= lx1; tx++) if (getT(tx, ly) === '~') {
      if (p.sliding) tryStand(p);
      hurtPlayer(1, tx * TS + TS / 2); p.vy = -1000; p.dashing = 0; p.airLeft = p.airJumps;
      burst(p.x + p.w / 2, ly * TS, 14, '#FF8A1E'); tone(300, 80, 0.25, 'sawtooth', 0.06); break;
    }
  }
  if (p.y > LH * TS + 80) { fellInPit(); return; }
  playerVsWorld(prevBottom);
}

function damageEnemy(e, n, dir) {
  e.hp -= n; e.flash = 0.25; e.hurtT = 0.4;
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  burst(cx, cy, 8, '#fff2b0');
  addText(cx, e.y - 10, POW[Math.floor(Math.random() * POW.length)]);
  if (e.hp <= 0) { e.dead = true; e.vy = -520; e.vx = dir * 160; G.kills++; SFX.stomp(); }
  else {
    SFX.hit(); moveBody(e, dir * 18, 0);
    if (!FLOATERS.includes(e.type)) e.vy = -250;
    if (e.type === 'staro') { // Staro's Warp trick: vanish in a swirl and reappear nearby
      burst(cx, cy, 12, '#8A59C4');
      e.x0 = clamp(e.x0 + R(-160, 160), G.cam.x + 40, G.cam.x + W - 80); e.x = e.x0; e.y0 = e.y0 + R(-40, 20); e.y = e.y0;
      burst(e.x + e.w / 2, e.y + e.h / 2, 12, '#FFD44D'); tone(1200, 300, 0.2, 'sine', 0.05);
    }
    if (e.type === 'eyehop' || e.type === 'vampie' || e.type === 'bluefish') { e.mode = e.type === 'bluefish' ? 'return' : 'idle'; e.cd = 1.2; }
    if (e.type === 'burger' || e.type === 'crownkick' || e.type === 'popcorn' || e.type === 'candycloud' || e.type === 'hedgehog' || e.type === 'mimic' || e.type === 'craggle') { if (e.type === 'mimic') e.awake = true; e.mode = e.type === 'hedgehog' ? 'dizzy' : 'idle'; e.modeT = 0.8; e.cd = Math.max(e.cd, 0.8); }
  }
}
// villain projectiles
function enemyShot(e, style, speed) {
  const p = G.player, x = e.x + e.w / 2, y = e.y + e.h * 0.45;
  const a = Math.atan2(p.y + p.h / 2 - y, p.x + p.w / 2 - x);
  G.projs.push({ type: 'eshot', style, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 11, life: 3, t: 0 });
}

function playerVsWorld(prevBottom) {
  const p = G.player, pc = p.x + p.w / 2;
  const ab = p.attackT > 0.06 ? attackBox(p) : null;
  for (const e of G.enemies) {
    if (e.dead || !e.active) continue;
    if (ab && !p.hitList.has(e) && overlap(ab, e)) { p.hitList.add(e); damageEnemy(e, 1, p.facing); continue; }
    if (!overlap(p, e)) continue;
    if (p.vy > 0 && prevBottom <= e.y + 16 && !hedgehogSpiky(e)) { // (a curled-up hedgehog's spikes hurt instead)
      damageEnemy(e, 1, p.facing); p.vy = held('jump') ? -860 : -580; p.dashAvail = p.dashes; G.hitstop = 0.05; continue;
    }
    if ((p.dashing || p.sliding) && !hedgehogSpiky(e)) { if (!p.hitList.has(e)) { p.hitList.add(e); damageEnemy(e, 1, Math.sign(p.vx) || p.facing); } continue; }
    if (e.hurtT > 0) continue;
    hurtPlayer(1, e.x + e.w / 2, FLOATERS.includes(e.type));
  }
  // boss
  const b = G.boss;
  if (b && !G.bossGone && b.state !== 'sleep' && b.state !== 'dead') {
    const boxes = bossBoxes(b), top = boxes[0]; // boxes[0] is the part you can stomp on
    if (ab && !p.hitList.has(b) && boxes.some(bx => overlap(ab, bx))) { p.hitList.add(b); hitBoss(b); }
    if (boxes.some(bx => overlap(p, bx))) {
      if (p.vy > 0 && prevBottom <= top.y + 26 && overlap(p, top)) {
        hitBoss(b); p.vy = held('jump') ? -900 : -700; p.vx += (pc < b.x + b.w / 2 ? -1 : 1) * 220; p.dashAvail = p.dashes;
      } else if (p.dashing || p.sliding) { if (!p.hitList.has(b)) { p.hitList.add(b); hitBoss(b); } }
      else if (b.state !== 'stunned') hurtPlayer(1, b.x + b.w / 2);
    }
  }
  // gems
  for (const gm of G.gems) {
    if (gm.got) continue;
    if (Math.abs(gm.x - pc) < 30 && Math.abs(gm.y - (p.y + p.h / 2)) < p.h / 2 + 14) {
      gm.got = true; G.gemsGot++; SFX.gem(); burst(gm.x, gm.y, 6, '#ffe58a');
      if (G.gemsGot % 5 === 0) coinHeart(p); // every 5 coins = a new heart
    }
  }
  // springs: land on one to bounce way up
  for (const s of G.springs) {
    const hw = s.turtle ? 62 : 22, top = s.turtle ? 46 : 18; // the turtle's trampoline is wider, taller and bouncier
    if (p.vy > 0 && pc > s.x - hw && pc < s.x + hw && p.y + p.h >= s.y - top && prevBottom <= s.y - top + 12) {
      p.y = s.y - top - p.h; p.vy = s.turtle ? (held('jump') ? -1650 : -1540) : (held('jump') ? -1450 : -1320); p.onGround = false; p.coyote = 0; p.bounce = true;
      p.airLeft = p.airJumps; p.dashAvail = p.dashes; p.sx = 0.75; p.sy = 1.3; s.squash = 1;
      tone(220, 880, 0.22, 'triangle', 0.09); dust(s.x, s.y - 10, 6);
    }
  }
  // snake cannon: walk into it to climb inside
  for (const c of G.cannons) {
    if (!p.cannon && c.cool <= 0 && overlap(p, { x: c.x + 20, y: c.y - 84, w: 100, h: 84 })) {
      p.cannon = c; c.timer = 0.6; p.dashing = 0; p.sliding = 0; tone(300, 150, 0.15, 'triangle', 0.06); addText(c.x + 72, c.y - 110, 'LOAD UP!', '#FFC23A');
    }
  }
  // magic berry: grow big — it saves you from one hit
  for (const bb of G.berries) {
    if (!bb.got && Math.abs(bb.x - pc) < 32 && Math.abs(bb.y - (p.y + p.h / 2)) < p.h / 2 + 22) {
      bb.got = true; p.big = true; p.sy = 1.4; p.sx = 0.7;
      [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.1, 'triangle', 0.06, i * 0.06));
      burst(bb.x, bb.y, 18, '#FF4FA0'); burst(bb.x, bb.y, 10, '#E8FF7A'); addText(bb.x, bb.y - 40, 'POWER UP!', '#FF8AC4');
    }
  }
  // crumbling tiles start shaking when stood on
  if (p.onGround) {
    const ty = Math.floor((p.y + p.h + 2) / TS);
    for (let tx = Math.floor(p.x / TS); tx <= Math.floor((p.x + p.w - 1) / TS); tx++) {
      const k = G.crumbles[tx + ',' + ty];
      if (k && k.state === 'ok') { k.state = 'shake'; k.t = 0.45; tone(160, 120, 0.12, 'triangle', 0.05); }
    }
  }
  // checkpoints
  for (const c of G.checks) {
    if (!c.on && Math.abs(c.x - pc) < 30 && p.y + p.h > c.y - 90 && p.y < c.y) {
      c.on = true; G.respawn = { x: c.x - 17, y: c.y - PH }; SFX.check(); burst(c.x, c.y - 70, 14, '#ffb347');
      addText(c.x, c.y - 110, 'CHECKPOINT!', '#ffd27a');
      if (p.hp < p.maxHp) p.hp++;
    }
  }
  for (const s of G.signs) s.near = Math.abs(s.x - pc) < 80 && Math.abs(p.y + p.h - s.y) < 120;
  // the key the boss dropped
  const k = G.key;
  if (k && !k.got && Math.abs(k.x - pc) < 34 && Math.abs(k.y - (p.y + p.h / 2)) < p.h / 2 + 20) {
    k.got = true; G.hasKey = true; burst(k.x, k.y, 16, '#FFE14D');
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.12, 'square', 0.05, i * 0.08));
    G.banner = { text: 'GOT THE KEY!', sub: `Free ${MUSHROOMS[G.stageIdx % MUSHROOMS.length].name} from the cage ahead!`, t: 2.4, max: 2.4 };
  }
  // goal: the caged mushroom friend — the key opens it
  const gl = G.goal;
  gl.near = Math.abs(gl.x - pc) < 70 && p.y + p.h > gl.y - 120;
  if (!gl.open && gl.near && G.hasKey) {
    gl.open = true; gl.t = 0; G.hasKey = false; G.rescueT = 1.8;
    burst(gl.x, gl.y - 60, 24, '#FFE14D'); tone(523, 1047, 0.4, 'triangle', 0.08);
    addText(gl.x, gl.y - 140, 'FREED!', MUSHROOMS[G.stageIdx % MUSHROOMS.length].cap);
  }
}
// mushroom friends locked up at the end of each stage (placeholder designs until the user sends theirs)
const MUSHROOMS = [
  { name: 'PIP', cap: '#F28C38', capS: '#C8601C', spot: '#FFE3B0' },
  { name: 'LUMA', cap: '#3FB8AF', capS: '#1F8A84', spot: '#E8FFF8' },
  { name: 'ZIPPY', cap: '#8B3DFF', capS: '#5A23B8', spot: '#FFE84D' },
  { name: 'SUNNY', cap: '#FFC300', capS: '#D88A00', spot: '#FFF2B0' },
  { name: 'BERRY', cap: '#E05FA0', capS: '#A8336E', spot: '#FFE6F2' },
  { name: 'SKYE', cap: '#5AA9FF', capS: '#2E6FC0', spot: '#EAF6FF' },
  { name: 'MINT', cap: '#3CCB8A', capS: '#1F8A5C', spot: '#E8FFF4' },
  { name: 'TAFFY', cap: '#FF8A3D', capS: '#C8561A', spot: '#FFF1DC' },
];
function stageClear() {
  const gl = G.goal;
  G.state = 'clear'; G.clearT = 0; SFX.clear();
  if (!G.saved.includes(G.stageIdx)) G.saved.push(G.stageIdx);
  if (!SAVE.cleared.includes(G.stageIdx)) SAVE.cleared.push(G.stageIdx);
  if (!SAVE.mushrooms.includes(G.stageIdx)) SAVE.mushrooms.push(G.stageIdx);
  writeSave();
  for (let i = 0; i < 60; i++) G.parts.push({ x: gl.x + R(-200, 200), y: R(-40, 200), vx: R(-60, 60), vy: R(40, 200),
    life: R(1.5, 3), max: 3, r: R(3, 6), col: ['#ffd45a', '#f08a24', '#5fc3d0', '#ff6f91', '#ffffff'][i % 5], grav: 60, grow: 0 });
}

// ---------------------------------------------------------------- enemies
function edgeAhead(e) { return edgeAheadDir(e, e.dir); }
function groundMove(e, vx, dt, edgeStop) { // gravity + tiles for the heavier villains
  if (edgeStop && e.onGround && vx !== 0 && edgeAheadDir(e, Math.sign(vx))) vx = 0;
  e.vx = e.hurtT > 0.2 ? 0 : vx;
  e.vy = Math.min(e.vy + GRAV * dt, 1100);
  const r = moveBody(e, e.vx * dt, e.vy * dt);
  e.onGround = r.hitY === 1; if (r.hitY) e.vy = 0;
  if (e.y > LH * TS + 100) e.remove = true;
  return r;
}
function edgeAheadDir(e, d) {
  const fx = d > 0 ? e.x + e.w + 2 : e.x - 2;
  const tx = Math.floor(fx / TS), ty = Math.floor((e.y + e.h + 4) / TS);
  return !isSolid(tx, ty) && getT(tx, ty) !== '-';
}
function updateEnemy(e, dt) {
  if (e.dead) {
    e.vy += GRAV * dt; e.y += e.vy * dt; e.x += e.vx * dt; e.rot += dt * 9;
    if (e.y > LH * TS + 200) e.remove = true;
    return;
  }
  if (!e.active) { if (e.x < G.cam.x + W + 120 && e.x > G.cam.x - 400) e.active = true; else return; }
  e.t += dt; e.flash -= dt; e.hurtT -= dt; e.cd -= dt; e.modeT -= dt;
  const p = G.player, pc = p.x + p.w / 2, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const dxP = pc - cx, dyP = (p.y + p.h / 2) - cy, playing = G.state === 'play';
  const onScreen = e.x + e.w > G.cam.x && e.x < G.cam.x + W;

  // ---- floaters ----
  if (e.type === 'vampie') { // floats; winds up, then a punching dash at you, then drifts home
    if (e.mode === 'idle') {
      e.x = approach(e.x, e.x0 + Math.sin(e.t * 0.9) * 110, 160 * dt); e.y = approach(e.y, e.y0 + Math.sin(e.t * 2.6) * 26, 160 * dt);
      e.dir = Math.sign(dxP) || e.dir;
      if (playing && onScreen && e.cd <= 0 && Math.hypot(dxP, dyP) < 330) { e.mode = 'windup'; e.modeT = 0.45; }
    } else if (e.mode === 'windup') {
      e.x += R(-1.5, 1.5);
      if (e.modeT <= 0) { const d = Math.hypot(dxP, dyP) || 1; e.vx = dxP / d * 460; e.vy = dyP / d * 460; e.mode = 'dash'; e.modeT = 0.5; tone(300, 900, 0.15, 'sawtooth', 0.035); }
    } else if (e.mode === 'dash') {
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (Math.random() < 0.6) G.parts.push({ x: cx, y: cy, vx: -e.vx * 0.1, vy: R(-20, 20), life: 0.25, max: 0.25, r: R(3, 6), col: '#D92677', grav: 0, grow: -8 });
      if (e.modeT <= 0 || touchSolid(e.x, e.y, e.w, e.h)) { e.mode = 'return'; }
    } else { // return
      e.x = approach(e.x, e.x0, 140 * dt); e.y = approach(e.y, e.y0, 140 * dt);
      if (Math.abs(e.x - e.x0) < 3 && Math.abs(e.y - e.y0) < 3) { e.mode = 'idle'; e.cd = R(1.6, 2.4); }
    }
    return;
  }
  if (e.type === 'staro') { // hovers, keeps its distance, casts Star Shots
    const want = e.x0 + (Math.abs(dxP) < 220 && playing && onScreen ? -Math.sign(dxP) * 90 : 0);
    e.x = approach(e.x, want, 70 * dt); e.y = e.y0 + Math.sin(e.t * 2.2) * 16;
    e.dir = Math.sign(dxP) || e.dir;
    if (playing && onScreen && e.cd <= 0 && Math.hypot(dxP, dyP) < 560) {
      e.mode = 'cast'; e.modeT = 0.4; e.cd = R(2.0, 2.8);
    }
    if (e.mode === 'cast' && e.modeT <= 0) { e.mode = 'idle'; enemyShot(e, 'star', 260); tone(1400, 700, 0.12, 'triangle', 0.035); }
    return;
  }

  if (e.type === 'crossblade') { // twin blades: hover, SPIN ATTACK dash, CROSS CUT (X-shaped slash)
    if (e.mode === 'idle') {
      e.rot = approach(e.rot % (Math.PI * 2), 0, 3 * dt);
      e.x = approach(e.x, e.x0 + (playing && onScreen && Math.abs(dxP) < 500 ? clamp(dxP * 0.3, -90, 90) : 0), 60 * dt);
      e.y = e.y0 + Math.sin(e.t * 2.4) * 12; e.dir = Math.sign(dxP) || e.dir;
      if (playing && onScreen && e.cd <= 0 && Math.hypot(dxP, dyP) < 480) {
        if (Math.random() < 0.5 && Math.hypot(dxP, dyP) < 320) { e.mode = 'spinPrep'; e.modeT = 0.5; } else { e.mode = 'cut'; e.modeT = 0.45; }
      }
    } else if (e.mode === 'spinPrep') { e.rot += dt * 14;
      if (e.modeT <= 0) { const d = Math.hypot(dxP, dyP) || 1; e.vx = dxP / d * 430; e.vy = dyP / d * 430; e.mode = 'spin'; e.modeT = 0.6; tone(400, 1200, 0.2, 'sawtooth', 0.04); }
    } else if (e.mode === 'spin') { e.rot += dt * 26; e.x += e.vx * dt; e.y += e.vy * dt;
      if (Math.random() < 0.6) G.parts.push({ x: cx, y: cy, vx: 0, vy: 0, life: 0.25, max: 0.25, r: R(4, 8), col: '#8A4DFF', grav: 0, grow: -10 });
      if (e.modeT <= 0 || touchSolid(e.x + 6, e.y + 6, e.w - 12, e.h - 12)) e.mode = 'return';
    } else if (e.mode === 'cut') {
      if (e.modeT <= 0) { e.mode = 'idle'; e.cd = R(2, 2.8); enemyShot(e, 'xcut', 300); tone(900, 300, 0.15, 'sawtooth', 0.04); }
    } else { e.rot += dt * 8; e.x = approach(e.x, e.x0, 160 * dt); e.y = approach(e.y, e.y0, 160 * dt);
      if (Math.abs(e.x - e.x0) < 3 && Math.abs(e.y - e.y0) < 3) { e.mode = 'idle'; e.cd = R(1.8, 2.6); } }
    return;
  }
  if (e.type === 'arclight') { // floats, keeps distance; LIGHT SLASH crescents and ARC COLLAPSE light rings
    const want = e.x0 + (playing && onScreen && Math.abs(dxP) < 260 ? -Math.sign(dxP) * 110 : 0);
    e.x = approach(e.x, want, 80 * dt); e.y = e.y0 + Math.sin(e.t * 1.8) * 14; e.dir = Math.sign(dxP) || e.dir;
    if (playing && onScreen && e.cd <= 0 && Math.hypot(dxP, dyP) < 600 && e.mode === 'idle') {
      e.mode = Math.random() < 0.35 ? 'collapse' : 'slash'; e.modeT = e.mode === 'collapse' ? 0.9 : 0.45; e.cd = R(2.4, 3.2);
    }
    if (e.mode === 'slash' && e.modeT <= 0) { e.mode = 'idle'; enemyShot(e, 'crescent', 330); tone(1500, 600, 0.15, 'triangle', 0.04); }
    if (e.mode === 'collapse' && e.modeT <= 0) {
      e.mode = 'idle';
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2;
        G.projs.push({ type: 'eshot', style: 'light', x: cx, y: cy, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, r: 10, life: 2.2, t: 0 }); }
      burst(cx, cy, 16, '#FFE84D'); tone(800, 1600, 0.4, 'sine', 0.05);
    }
    return;
  }
  if (e.type === 'bluefish') { // flying fish: swims through the air, then a wiggling LUNGE at you; spits bubbles from afar
    if (e.mode === 'idle') {
      e.x = approach(e.x, e.x0 + Math.sin(e.t * 0.8) * 90, 120 * dt); e.y = approach(e.y, e.y0 + Math.sin(e.t * 2.1) * 22, 140 * dt);
      e.dir = Math.sign(dxP) || e.dir;
      const d = Math.hypot(dxP, dyP);
      if (playing && onScreen && e.cd <= 0 && d < 520) {
        if (d < 300) { e.mode = 'aim'; e.modeT = 0.5; } else { e.mode = 'spit'; e.modeT = 0.4; }
      }
    } else if (e.mode === 'aim') {
      e.x += R(-1.5, 1.5);
      if (e.modeT <= 0) { const d = Math.hypot(dxP, dyP) || 1; e.vx = dxP / d * 440; e.vy = dyP / d * 440; e.mode = 'lunge'; e.modeT = 0.55; tone(700, 300, 0.15, 'sine', 0.04); }
    } else if (e.mode === 'lunge') {
      const wig = Math.sin(e.t * 28) * 90;
      e.x += e.vx * dt + (-e.vy / 440) * wig * dt; e.y += e.vy * dt + (e.vx / 440) * wig * dt;
      if (Math.random() < 0.5) G.parts.push({ x: cx, y: cy, vx: -e.vx * 0.1, vy: R(-30, 10), life: 0.35, max: 0.35, r: R(2, 4), col: '#BFE3FF', grav: -40, grow: 2 });
      if (e.modeT <= 0 || touchSolid(e.x, e.y, e.w, e.h)) e.mode = 'return';
    } else if (e.mode === 'spit') {
      if (e.modeT <= 0) { e.mode = 'idle'; e.cd = R(2.0, 2.8); enemyShot(e, 'bubble', 230); tone(500, 900, 0.12, 'sine', 0.035); }
    } else { // return
      e.x = approach(e.x, e.x0, 150 * dt); e.y = approach(e.y, e.y0, 150 * dt);
      if (Math.abs(e.x - e.x0) < 3 && Math.abs(e.y - e.y0) < 3) { e.mode = 'idle'; e.cd = R(1.6, 2.4); }
    }
    return;
  }
  if (e.type === 'axolotl') { updateAxolotl(e, dt, dxP, dyP, playing, onScreen, cx); return; }
  if (e.type === 'mimic') { updateMimic(e, dt, dxP, dyP, playing, onScreen, cx); return; }
  if (e.type === 'hedgehog') { updateHedgehog(e, dt, dxP, dyP, playing, onScreen, cx); return; }
  if (e.type === 'craggle') { updateCraggle(e, dt, dxP, dyP, playing, onScreen, cx); return; }
  if (e.type === 'babysnake') { updateBabySnake(e, dt, dxP, playing, onScreen); return; }
  if (e.type === 'candycloud') { // drifts over you, shakes, then drops a blob of sticky goo
    if (e.mode === 'idle') {
      const want = playing && onScreen && Math.abs(dxP) < 520 ? clamp(pc - e.w / 2, e.x0 - 260, e.x0 + 260) : e.x0 + Math.sin(e.t * 0.7) * 80;
      e.x = approach(e.x, want, 95 * dt); e.y = e.y0 + Math.sin(e.t * 2) * 12;
      e.dir = Math.sign(dxP) || e.dir;
      if (playing && onScreen && e.cd <= 0 && Math.abs(dxP) < 60 && dyP > 0) { e.mode = 'shake'; e.modeT = 0.45; }
    } else if (e.mode === 'shake') {
      if (e.modeT <= 0) {
        e.mode = 'idle'; e.cd = R(1.6, 2.3);
        G.projs.push({ type: 'eshot', style: 'goo', x: cx, y: e.y + e.h, vx: 0, vy: 300, r: 11, life: 3, t: 0 });
        tone(300, 150, 0.15, 'sine', 0.05);
      }
    } else e.mode = 'idle';
    return;
  }
  if (e.type === 'popcorn') { // patrols; crouches, then a fast DASH; up close its eyeless snake hands LASH out
    let vx = 0; const near = playing && onScreen && Math.abs(dyP) < 110;
    if (e.mode === 'idle') {
      if (near && Math.abs(dxP) < 420) e.dir = Math.sign(dxP) || e.dir;
      else if (e.onGround && edgeAheadDir(e, e.dir)) e.dir *= -1;
      vx = e.dir * 70;
      if (near && e.cd <= 0 && e.onGround) {
        if (Math.abs(dxP) < 110) { e.mode = 'lashPrep'; e.modeT = 0.35; }
        else if (Math.abs(dxP) < 380) { e.mode = 'crouch'; e.modeT = 0.4; }
      }
    } else if (e.mode === 'crouch') { if (e.modeT <= 0) { e.mode = 'dash'; e.modeT = 0.55; tone(400, 1200, 0.14, 'sawtooth', 0.035); } }
    else if (e.mode === 'dash') {
      vx = e.dir * 620;
      if (Math.random() < 0.7) G.parts.push({ x: cx - e.dir * 16, y: e.y + R(14, e.h - 10), vx: -e.dir * 60, vy: R(-40, 0), life: 0.3, max: 0.3, r: R(3, 6), col: Math.random() < 0.5 ? '#FFF8E8' : '#FFD23F', grav: 200, grow: -6 });
      if (e.modeT <= 0) { e.mode = 'idle'; e.cd = R(1.4, 2.2); }
    } else if (e.mode === 'lashPrep') { if (e.modeT <= 0) { e.mode = 'lash'; e.modeT = 0.35; e.lashHit = false; tone(900, 300, 0.12, 'sawtooth', 0.04); } }
    else if (e.mode === 'lash') {
      const box = { x: e.dir > 0 ? e.x + e.w : e.x - 72, y: e.y + 8, w: 72, h: 36 };
      if (!e.lashHit && playing && overlap(box, p)) { if (hurtPlayer(1, cx)) e.lashHit = true; }
      if (e.modeT <= 0) { e.mode = 'idle'; e.cd = R(1.2, 1.8); }
    } else e.mode = 'idle';
    const r = groundMove(e, vx, dt, true);
    if (r.hitX) { if (e.mode === 'idle') e.dir *= -1; else if (e.mode === 'dash') { e.mode = 'idle'; e.cd = R(1.4, 2.2); } }
    if (e.mode === 'dash' && vx !== 0 && e.vx === 0 && e.hurtT <= 0.2) { e.mode = 'idle'; e.cd = R(1.4, 2.2); } // stopped at a ledge
    return;
  }
  if (e.type === 'burger') { // patrols; opens its bun wide and does a CHOMP LUNGE; spits sesame seeds from further away
    let vx = 0; e.open = approach(e.open, e.mode === 'open' || e.mode === 'chomp' ? 1 : 0.12 + 0.1 * Math.sin(e.t * 9), 5 * dt);
    const near = playing && onScreen && Math.abs(dyP) < 120;
    if (e.mode === 'idle') {
      vx = e.dir * 60;
      if (near && Math.abs(dxP) < 520) e.dir = Math.sign(dxP) || e.dir;
      if (near && e.cd <= 0 && e.onGround) {
        if (Math.abs(dxP) < 260) { e.mode = 'open'; e.modeT = 0.4; }
        else if (Math.abs(dxP) < 480) { e.mode = 'spit'; e.modeT = 0.45; }
      }
    } else if (e.mode === 'open') { if (e.modeT <= 0) { e.mode = 'chomp'; e.vy = -430; e.hopVx = e.dir * 360; e.onGround = false; tone(200, 500, 0.12, 'square', 0.04); } }
    else if (e.mode === 'chomp') { vx = e.hopVx; if (e.onGround && e.vy >= 0) { e.mode = 'idle'; e.cd = R(1.8, 2.6); tone(140, 70, 0.12, 'square', 0.05); dust(cx, e.y + e.h, 4); } }
    else if (e.mode === 'spit') {
      if (e.modeT <= 0) {
        e.mode = 'idle'; e.cd = R(2.2, 3.0);
        const x = cx + e.dir * 22, y = e.y + 14, base = Math.atan2(p.y + p.h / 2 - y, pc - x);
        for (const a of [-0.18, 0, 0.18]) G.projs.push({ type: 'eshot', style: 'seed', x, y, vx: Math.cos(base + a) * 280, vy: Math.sin(base + a) * 280, r: 8, life: 2.2, t: 0 });
        tone(900, 500, 0.1, 'triangle', 0.04);
      }
    }
    const r = groundMove(e, vx, dt, e.mode === 'idle');
    if (r.hitX && e.mode === 'idle') e.dir *= -1;
    return;
  }
  if (e.type === 'crownkick') { // keeps its distance and KICKS a bouncing soccer ball at you
    let vx = 0;
    const d = Math.abs(dxP), near = playing && onScreen && d < 600 && Math.abs(dyP) < 160;
    if (e.mode === 'idle') {
      if (near) { e.dir = Math.sign(dxP) || e.dir; vx = d < 200 ? -e.dir * 70 : d > 340 ? e.dir * 60 : 0; } else vx = e.dir * 45;
      if (near && e.cd <= 0 && e.onGround) { e.mode = 'windup'; e.modeT = 0.5; }
    } else if (e.mode === 'windup') {
      if (e.modeT <= 0) {
        e.mode = 'kick'; e.modeT = 0.35; e.cd = R(2.3, 3.1);
        G.projs.push({ type: 'ball', x: cx + e.dir * 26, y: e.y + e.h - 14, vx: e.dir * 400, vy: -360, g: 1500, r: 12, rot: 0, bounces: 3, life: 4 });
        tone(260, 120, 0.1, 'square', 0.06); addText(cx + e.dir * 30, e.y + e.h - 40, 'KICK!', '#FF6FA8');
      }
    } else if (e.mode === 'kick') { if (e.modeT <= 0) e.mode = 'idle'; }
    const r = groundMove(e, vx, dt, true);
    if (r.hitX && e.mode === 'idle' && !near) e.dir *= -1;
    return;
  }
  if (e.type === 'hoplord') { // bouncy hops toward you; TRICK DASH with afterimages
    if (playing && onScreen && Math.abs(dxP) < 520 && e.mode === 'idle') e.dir = Math.sign(dxP) || e.dir;
    let vx = 0;
    if (e.mode === 'idle') {
      e.hopT -= dt;
      if (e.onGround && e.hopT <= 0) { // hop forward unless a pit is ahead
        e.vy = -R(560, 760); e.hopVx = edgeAheadDir(e, e.dir) ? 0 : e.dir * 170; e.hopT = R(0.45, 0.85); e.onGround = false;
      }
      vx = e.onGround ? 0 : e.hopVx;
      if (playing && onScreen && e.cd <= 0 && e.onGround && Math.abs(dyP) < 100 && Math.abs(dxP) < 380) { e.mode = 'crouch'; e.modeT = 0.45; }
    } else if (e.mode === 'crouch') { if (e.modeT <= 0) { e.mode = 'dash'; e.modeT = 0.5; tone(500, 1300, 0.14, 'sawtooth', 0.035); } }
    else if (e.mode === 'dash') {
      vx = e.dir * 600;
      if (Math.random() < 0.8) G.parts.push({ x: cx - e.dir * 10, y: e.y + R(10, e.h - 10), vx: -e.dir * 40, vy: 0, life: 0.3, max: 0.3, r: R(4, 7), col: Math.random() < 0.5 ? '#6A3DFF' : '#B784FF', grav: 0, grow: -8 });
      if (e.modeT <= 0) { e.mode = 'idle'; e.cd = R(1.8, 2.6); }
    }
    const r = groundMove(e, vx, dt, true);
    if (r.hitX && e.mode === 'dash') e.mode = 'idle';
    return;
  }
  if (e.type === 'grinder') { // heavy enforcer: STOMP SLAM shockwaves, CRUSH BITE up close
    let vx = 0;
    if (e.mode === 'idle') {
      const near = playing && onScreen && Math.abs(dxP) < 520 && Math.abs(dyP) < 140;
      if (near) { e.dir = Math.sign(dxP) || e.dir; vx = Math.abs(dxP) > 60 ? e.dir * 42 : 0; } else vx = e.dir * 30;
      if (near && e.cd <= 0 && e.onGround) {
        if (Math.abs(dxP) < 90) { e.mode = 'bite'; e.modeT = 0.5; } else if (Math.abs(dxP) < 330) { e.mode = 'stompPrep'; e.modeT = 0.7; }
      }
    } else if (e.mode === 'stompPrep') {
      if (e.modeT <= 0) {
        e.mode = 'stomp'; e.modeT = 0.4; e.cd = R(2.4, 3.2); G.shake = Math.max(G.shake, 7); SFX.crash(); dust(cx, e.y + e.h, 8);
        for (const d of [-1, 1]) G.projs.push({ type: 'wave', style: 'grind', x: cx + d * 36 - 14, y: e.y + e.h - 30, w: 28, h: 30, vx: d * 300, life: 1.2, t: 0 });
      }
    } else if (e.mode === 'stomp') { if (e.modeT <= 0) e.mode = 'idle'; }
    else if (e.mode === 'bite') { if (e.modeT <= 0) { e.mode = 'idle'; e.cd = R(1.2, 1.8); tone(160, 80, 0.15, 'square', 0.06); } }
    const r = groundMove(e, vx, dt, true);
    if (r.hitX && e.mode === 'idle') e.dir *= -1;
    return;
  }

  // ---- walkers (gravity + tiles) ----
  let sp = 0;
  if (e.type === 'eyehop') { // patrols; crouches, then a fast Dash Bite
    if (e.mode === 'idle') {
      sp = 85;
      if (playing && onScreen && e.cd <= 0 && Math.abs(dxP) < 320 && Math.abs(dyP) < 90) { e.mode = 'crouch'; e.modeT = 0.35; e.dir = Math.sign(dxP) || e.dir; }
    } else if (e.mode === 'crouch') { sp = 0; if (e.modeT <= 0) { e.mode = 'dash'; e.modeT = 0.45; tone(500, 1100, 0.12, 'sawtooth', 0.03); } }
    else if (e.mode === 'dash') {
      sp = 540;
      if (Math.random() < 0.7) G.parts.push({ x: cx - e.dir * 14, y: e.y + R(10, 44), vx: -e.dir * 60, vy: 0, life: 0.25, max: 0.25, r: R(3, 6), col: '#A48BFF', grav: 0, grow: -6 });
      if (e.modeT <= 0) { e.mode = 'idle'; e.cd = R(1.6, 2.4); }
    }
  } else if (e.type === 'rootshade') { // slow, tough; sends Root Strikes along the ground
    sp = e.mode === 'cast' ? 0 : 32;
    if (playing && onScreen && e.cd <= 0 && Math.abs(dxP) < 460 && Math.abs(dyP) < 140 && e.onGround) {
      e.mode = 'cast'; e.modeT = 0.6; e.cd = R(2.4, 3.2); e.dir = Math.sign(dxP) || e.dir;
    }
    if (e.mode === 'cast' && e.modeT <= 0) {
      e.mode = 'idle'; const gy = e.y + e.h;
      G.projs.push({ type: 'wave', style: 'root', x: cx + e.dir * 34 - 15, y: gy - 34, w: 30, h: 34, vx: e.dir * 280, life: 1.5, t: 0 });
      G.shake = Math.max(G.shake, 3); tone(120, 60, 0.25, 'square', 0.06);
    }
  } else if (e.type === 'mouselle') { // keeps her distance and casts Shadow Slash crescents
    const d = Math.abs(dxP), near = playing && onScreen && d < 520 && Math.abs(dyP) < 160;
    if (near) { e.dir = Math.sign(dxP) || e.dir; sp = d < 170 ? -70 : d > 300 ? 60 : 0; } else sp = 45;
    if (near && e.cd <= 0 && e.mode !== 'cast') { e.mode = 'cast'; e.modeT = 0.5; e.cd = R(2.2, 3.0); }
    if (e.mode === 'cast') { sp = 0; if (e.modeT <= 0) { e.mode = 'idle';
      G.projs.push({ type: 'eshot', style: 'slash', x: cx + e.dir * 20, y: e.y + 24, vx: e.dir * 360, vy: 0, r: 13, life: 2.2, t: 0 });
      tone(700, 200, 0.18, 'sawtooth', 0.04); } }
  }
  // edges: patrollers turn around; dashers, back-steppers and casters just stop at the ledge
  let spd = Math.abs(sp);
  if (e.onGround && spd > 0 && edgeAheadDir(e, sp < 0 ? -e.dir : e.dir)) {
    if (e.mode === 'dash' || sp < 0 || e.type === 'mouselle') { spd = 0; if (e.mode === 'dash') e.mode = 'idle'; }
    else e.dir = -e.dir;
  }
  e.vx = e.hurtT > 0.2 ? 0 : (sp < 0 ? -e.dir : e.dir) * spd;
  e.vy = Math.min(e.vy + GRAV * dt, 1100);
  const r = moveBody(e, e.vx * dt, e.vy * dt);
  e.onGround = r.hitY === 1;
  if (r.hitY) e.vy = 0;
  if (r.hitX && e.mode !== 'cast') { if (sp > 0) e.dir *= -1; if (e.mode === 'dash') e.mode = 'idle'; }
  if (e.y > LH * TS + 100) e.remove = true;
}

// ---------------------------------------------------------------- boss: WARLORD GRIMHOWL
function bossIdle(b) { b.state = 'idle'; b.t = (b.enraged ? 0.7 : 1.15) * (b.tough ? 0.75 : 1); }
function bossPick(b) {
  const opts = ['charge', 'leap', 'throw'].filter(o => o !== b.last);
  const o = opts[Math.floor(Math.random() * opts.length)]; b.last = o;
  if (o === 'charge') { b.state = 'windup'; b.t = b.enraged ? 0.6 : 0.8; SFX.growl(); }
  if (o === 'leap') { b.state = 'leapPrep'; b.t = 0.35; }
  if (o === 'throw') { b.state = 'throw'; b.throwN = b.enraged ? 4 : 2; b.t = 0.35; }
}
function bossThrow(b) {
  const p = G.player, x = b.x + b.w / 2 + b.facing * 30, y = b.y + 10;
  const T = R(0.8, 1.0), tx = p.x + p.w / 2 + p.vx * 0.3, ty = p.y + p.h / 2, g = 1400;
  G.projs.push({ type: 'rock', x, y, vx: (tx - x) / T, vy: (ty - y - 0.5 * g * T * T) / T, g, r: 15, rot: 0 });
  SFX.swing();
}
function bossLand(b) {
  G.shake = Math.max(G.shake, 12); SFX.crash();
  const gy = b.y + b.h;
  dust(b.x + 20, gy, 8); dust(b.x + b.w - 20, gy, 8);
  for (const d of [-1, 1]) G.projs.push({ type: 'wave', x: b.x + b.w / 2 + d * 50 - 17, y: gy - 38, w: 34, h: 38, vx: d * (b.enraged ? 620 : 500), life: 2.2, t: 0 });
  addText(b.x + b.w / 2, gy - 150, 'KRAKOOM!', '#ffb347');
  bossIdle(b);
}
function bossCrash(b) {
  b.state = 'stunned'; b.t = b.enraged ? 1.8 : 2.3; b.vx = -b.facing * 220; b.vy = -380;
  G.shake = 16; SFX.crash(); burst(b.facing > 0 ? b.x + b.w : b.x, b.y + 50, 16, '#c9b79a');
  addText(b.x + b.w / 2, b.y - 20, 'CRASH!', '#ffe14d');
  if (b.enraged) for (let i = 0; i < 4; i++)
    G.projs.push({ type: 'rock', x: R(G.arena.l + 120, G.arena.r - 120), y: -30 - i * 120, vx: 0, vy: 0, g: 1500, r: 15, rot: 0 });
}
function hitBoss(b, dmg = 1) {
  if (b.inv > 0 || ['dead', 'sleep', 'intro'].includes(b.state)) return false;
  if (b.kind === 'cryoshell' && (b.state === 'spin' || b.state === 'spinPrep')) { // the spinning shell is rock-hard
    b.inv = 0.2; tone(1800, 1200, 0.08, 'square', 0.04); addText(b.x + b.w / 2, b.y - 10, 'CLANK!', '#bfe8ff'); return false;
  }
  b.hp = Math.max(0, b.hp - dmg); b.inv = dmg < 1 ? 0.25 : 0.6; b.flash = 0.25; G.shake = Math.max(G.shake, 7); G.hitstop = 0.07; SFX.bosshit();
  burst(b.x + b.w / 2, b.y + 40, 14, '#fff2b0');
  addText(b.x + b.w / 2, b.y - 20, POW[Math.floor(Math.random() * POW.length)]);
  if (b.hp <= 0) { b.state = 'dead'; b.t = 2.4; G.bossDefeated = true; G.projs = []; SFX.roar(); G.kills++; }
  else if (!b.enraged && b.hp <= b.maxHp / 2) {
    b.enraged = true; SFX.roar(); G.shake = 14;
    G.banner = { text: b.enrageText, sub: b.enrageSub, t: 2.2, max: 2.2 };
  }
  return true;
}
function bossVanish(b) {
  G.bossGone = true; G.gateOpen = true; SFX.check();
  for (const e of G.enemies) if (e.summoned && !e.dead) { e.dead = true; e.vy = -400; e.vx = R(-100, 100); burst(e.x + e.w / 2, e.y + e.h / 2, 8, '#D92677'); }
  G.banner = { text: 'VICTORY!', sub: 'The gate is open — run for the flag!', t: 3, max: 3 };
  for (const gt of G.gates) if (gt.k === 'X') burst(gt.tx * TS + TS / 2, gt.ty * TS + TS / 2, 4, '#c9b79a');
  for (let i = 0; i < 8; i++) {
    G.gems.push({ x: b.x + b.w / 2, y: b.y + 40, t: Math.random() * 6, got: false, phys: true, vx: R(-260, 260), vy: R(-900, -500) });
    G.gemTotal++;
  }
  // every boss drops the KEY to the mushroom cage
  G.key = { x: clamp(b.x + b.w / 2, G.arena.l + TS * 2, G.arena.r - TS * 2), y: Math.min(b.y + 40, 11 * TS), vx: 0, vy: -820, got: false, phys: true, t: 0 };
  G.banner = { text: 'VICTORY!', sub: 'The boss dropped a KEY — grab it!', t: 3, max: 3 };
}
function updateBoss(dt) {
  const b = G.boss;
  if (!b || G.bossGone) return;
  b.anim += dt; b.inv -= dt; b.flash -= dt;
  if (b.state === 'sleep') return;
  if (b.kind === 'voltcrow') { updateCrow(b, dt); return; }
  if (b.kind === 'overlord') { updateOverlord(b, dt); return; }
  if (b.kind === 'gatekeeper') { updateGatekeeper(b, dt); return; }
  if (b.kind === 'zigvolt') { updateZigvolt(b, dt); return; }
  if (b.kind === 'flareshade') { updateFlareshade(b, dt); return; }
  if (b.kind === 'cryoshell') { updateCryoshell(b, dt); return; }
  if (b.kind === 'vevemorea') { updateVevemorea(b, dt); return; }
  const p = G.player, pc = p.x + p.w / 2, bc = b.x + b.w / 2, p2 = b.enraged;
  b.t -= dt;
  switch (b.state) {
    case 'intro': if (b.t <= 0) bossIdle(b); break;
    case 'idle': b.vx = approach(b.vx, 0, 2400 * dt); b.facing = Math.sign(pc - bc) || b.facing; if (b.t <= 0) bossPick(b); break;
    case 'windup': b.vx = 0; if (b.t <= 0) { b.state = 'charge'; b.vx = b.facing * (p2 ? 680 : 520) * (b.tough ? 1.2 : 1); } break;
    case 'charge': if (Math.random() < 0.5) dust(bc - b.facing * 40, b.y + b.h, 1); break;
    case 'stunned': b.vx = approach(b.vx, 0, 1200 * dt); if (b.t <= 0) bossIdle(b); break;
    case 'leapPrep': b.vx = 0; if (b.t <= 0) {
      b.state = 'leap'; b.vy = -1150; b.facing = Math.sign(pc - bc) || b.facing;
      b.vx = clamp((pc - bc) / (2 * 1150 / GRAV), -700, 700);
    } break;
    case 'throw': b.vx = 0; b.facing = Math.sign(pc - bc) || b.facing;
      if (b.t <= 0) { if (b.throwN > 0) { bossThrow(b); b.throwN--; b.t = p2 ? 0.3 : 0.45; } else bossIdle(b); } break;
    case 'dead': b.vx = 0;
      if (Math.random() < 0.35) { burst(b.x + R(0, b.w), b.y + R(0, b.h), 10, Math.random() < 0.5 ? '#ffb347' : '#fff1c4'); G.shake = Math.max(G.shake, 4); }
      if (b.t <= 0) bossVanish(b); break;
  }
  b.vy = Math.min(b.vy + GRAV * dt, 1400);
  const r = moveBody(b, b.vx * dt, b.vy * dt, false);
  if (r.hitY === 1) { b.vy = 0; if (b.state === 'leap') bossLand(b); }
  if (r.hitY === -1) b.vy = 0;
  if (r.hitX && b.state === 'charge') bossCrash(b);
}

// ---------------------------------------------------------------- boss: THE FLARESHADE (user's design, Stage 4)
// Floats with a flickering flame. FLAME BURST: a spread of fireballs. DASH: fiery streak across the arena (warning line).
// INFERNO WAVE: a huge flame wave sweeps the floor (double-jump it or stand on a platform) — then it's EXHAUSTED:
// it sinks to the floor, flame low, and you can hit it. Enraged: a second wave from the other side, bigger bursts.
function fsHover(b) { b.state = 'hover'; b.t = b.enraged ? 1.4 : 2.1; b.tx = R(G.arena.l + TS * 2, G.arena.r - TS * 2 - b.w); }
function fsPick(b) {
  const opts = ['burst', 'dash', 'inferno'].filter(o => o !== b.last);
  const o = opts[Math.floor(Math.random() * opts.length)]; b.last = o;
  if (o === 'burst') { b.state = 'burstPrep'; b.t = 0.5; b.n = b.enraged ? 3 : 2; }
  if (o === 'dash') { b.state = 'dashPrep'; b.t = b.enraged ? 0.75 : 0.95; SFX.growl(); }
  if (o === 'inferno') {
    b.state = 'infernoPrep'; b.t = 1.0;
    b.side = (b.x + b.w / 2 < (G.arena.l + G.arena.r) / 2) ? -1 : 1; // the wave starts from the side it's on
    G.banner = { text: 'INFERNO WAVE!', sub: 'Jump high or get up on a platform!', t: 1.2, max: 1.2 };
    tone(60, 220, 1.0, 'sawtooth', 0.06);
  }
}
function fsWave(b, side) {
  const floor = 13 * TS, x = side < 0 ? G.arena.l + TS + 4 : G.arena.r - TS - 64;
  G.projs.push({ type: 'wave', style: 'inferno', x, y: floor - 96, w: 60, h: 96, vx: -side * (b.enraged ? 440 : 370), life: 4, t: 0 });
  G.shake = Math.max(G.shake, 10); tone(200, 40, 0.8, 'sawtooth', 0.09);
}
function updateFlareshade(b, dt) {
  const p = G.player, pc = p.x + p.w / 2, bc = b.x + b.w / 2, p2 = b.enraged, floor = 13 * TS;
  const L = G.arena.l + TS, Rgt = G.arena.r - TS - b.w;
  b.t -= dt;
  const bob = () => { b.y = approach(b.y, b.hoverY + Math.sin(b.anim * 2.4) * 18, 230 * dt); };
  if (b.second > 0) { b.second -= dt; if (b.second <= 0) fsWave(b, -b.side); }
  if (!['stunned', 'dead'].includes(b.state) && Math.random() < 0.4) // trailing flame
    G.parts.push({ x: bc - b.facing * R(10, 40), y: b.y + R(40, b.h), vx: -b.facing * R(20, 60), vy: R(-60, -10), life: 0.4, max: 0.4, r: R(4, 8), col: Math.random() < 0.5 ? '#FF2E8C' : '#FF6AD5', grav: 0, grow: -8 });
  switch (b.state) {
    case 'intro': b.y = approach(b.y, b.hoverY, 320 * dt); if (b.t <= 0 && b.y === b.hoverY) fsHover(b); break;
    case 'hover':
      bob(); b.x = approach(b.x, b.tx, (p2 ? 250 : 170) * dt); if (Math.abs(b.x - b.tx) < 4) b.tx = R(L, Rgt);
      b.facing = Math.sign(pc - bc) || b.facing;
      if (b.t <= 0) fsPick(b);
      break;
    case 'burstPrep': bob(); b.facing = Math.sign(pc - bc) || b.facing;
      if (b.t <= 0) {
        if (b.n > 0) {
          const x = bc + b.facing * 30, y = b.y + 50, base = Math.atan2(p.y + p.h / 2 - y, pc - x);
          for (const a of (p2 ? [-0.32, -0.16, 0, 0.16, 0.32] : [-0.22, 0, 0.22])) G.projs.push({ type: 'eshot', style: 'fire', x, y, vx: Math.cos(base + a) * 320, vy: Math.sin(base + a) * 320, r: 12, life: 3, t: 0 });
          tone(400, 120, 0.25, 'sawtooth', 0.06); b.n--; b.t = 0.55;
        } else { b.state = 'cast'; b.t = 0.5; }
      } break;
    case 'dashPrep': { const ty = clamp(p.y + p.h / 2 - b.h / 2, b.hoverY, floor - b.h - 4);
      b.y = approach(b.y, ty, 520 * dt); b.facing = Math.sign(pc - bc) || b.facing;
      if (b.t <= 0) { b.state = 'dash'; b.vx = b.facing * (p2 ? 980 : 800); tone(150, 900, 0.3, 'sawtooth', 0.06); }
      break; }
    case 'dash':
      b.x += b.vx * dt;
      for (let i = 0; i < 2; i++) G.parts.push({ x: bc - b.facing * 30, y: b.y + R(20, b.h - 10), vx: -b.facing * 80, vy: R(-40, 0), life: 0.45, max: 0.45, r: R(5, 10), col: Math.random() < 0.5 ? '#FF2E8C' : '#FFB347', grav: 0, grow: -10 });
      if (b.x <= L || b.x >= Rgt) { b.x = clamp(b.x, L, Rgt); b.vx = 0; b.state = 'cast'; b.t = 0.6; burst(bc, b.y + b.h / 2, 12, '#FF2E8C'); }
      break;
    case 'infernoPrep': // flies to its side of the arena, flames rising
      b.x = approach(b.x, b.side < 0 ? L : Rgt, 420 * dt); b.y = approach(b.y, floor - b.h - 30, 300 * dt);
      if (Math.random() < 0.8) G.parts.push({ x: b.x + R(0, b.w), y: floor - R(0, 20), vx: R(-20, 20), vy: R(-200, -80), life: 0.5, max: 0.5, r: R(4, 8), col: '#FF2E8C', grav: 0, grow: -6 });
      if (b.t <= 0) {
        fsWave(b, b.side); if (p2) b.second = 0.9;
        b.state = 'stunned'; b.t = p2 ? 2.0 : 2.5; b.vy = 0; // exhausted: sinks down, flame low
        addText(bc, b.y - 20, 'WHOOOSH!', '#FF6AD5');
      } break;
    case 'stunned':
      b.vy = Math.min(b.vy + GRAV * 0.4 * dt, 500); b.y = Math.min(b.y + b.vy * dt, floor - b.h);
      if (b.t <= 0) b.state = 'rise';
      break;
    case 'rise': b.y = approach(b.y, b.hoverY, 360 * dt); if (b.y === b.hoverY) fsHover(b); break;
    case 'cast': bob(); if (b.t <= 0) fsHover(b); break;
    case 'dead':
      b.vy = Math.min(b.vy + GRAV * 0.4 * dt, 600); b.y = Math.min(b.y + b.vy * dt, floor - b.h);
      if (Math.random() < 0.4) { burst(b.x + R(0, b.w), b.y + R(0, b.h), 10, Math.random() < 0.5 ? '#FF2E8C' : '#FFE74D'); G.shake = Math.max(G.shake, 4); }
      if (b.t <= 0) bossVanish(b); break;
  }
  if (b.state !== 'dash') b.x = clamp(b.x, L, Rgt);
}

// ---------------------------------------------------------------- boss: KING CRYOSHELL (Claude's design, Stage 7)
// A giant ice-shelled tortoise king. Lumbers toward you, then picks:
//   SHELL SPIN  tucks in and spins wall-to-wall (jump over it!) — then flips on his back, DIZZY: stomp his belly!
//   FROST BREATH a spread of ice shards + a frost wave rolling along the floor
//   ICICLE RAIN  rears up and slams the ice — icicles drop where the shadows are
// Enraged: faster spins with an extra bounce, more shards and more icicles.
function csWalk(b) { b.state = 'walk'; b.t = b.enraged ? 1.3 : 1.9; }
function csPick(b) {
  const opts = ['spin', 'breath', 'rain'].filter(o => o !== b.last);
  const o = opts[Math.floor(Math.random() * opts.length)]; b.last = o;
  if (o === 'spin') { b.state = 'spinPrep'; b.t = 0.8; b.vx = 0; SFX.growl(); addText(b.x + b.w / 2, b.y - 20, 'SHELL SPIN!', '#bfe8ff'); }
  if (o === 'breath') { b.state = 'breathPrep'; b.t = 0.7; b.vx = 0; tone(200, 600, 0.6, 'sine', 0.04); }
  if (o === 'rain') { b.state = 'rainPrep'; b.t = 0.8; b.vx = 0; G.banner = { text: 'ICICLE RAIN!', sub: 'Watch for the shadows!', t: 1.2, max: 1.2 }; }
}
function updateCryoshell(b, dt) {
  const p = G.player, pc = p.x + p.w / 2, bc = b.x + b.w / 2, p2 = b.enraged, floor = 13 * TS;
  b.t -= dt;
  switch (b.state) {
    case 'intro': if (b.t <= 0) csWalk(b); break;
    case 'walk':
      b.facing = Math.sign(pc - bc) || b.facing;
      b.vx = Math.abs(pc - bc) > 60 ? b.facing * (p2 ? 110 : 80) : 0;
      if (Math.floor(b.anim * 3) !== Math.floor((b.anim - dt) * 3)) { G.shake = Math.max(G.shake, 2); dust(bc + b.facing * 50, floor, 2); }
      if (b.t <= 0) csPick(b);
      break;
    case 'spinPrep': b.vx = 0; b.spinA += dt * 8 * (1 - b.t);
      if (b.t <= 0) { b.state = 'spin'; b.bounces = p2 ? 3 : 2; b.vx = b.facing * (p2 ? 760 : 620); tone(300, 900, 0.3, 'sawtooth', 0.05); }
      break;
    case 'spin':
      b.spinA += dt * 22 * Math.sign(b.vx);
      if (Math.random() < 0.8) G.parts.push({ x: bc - Math.sign(b.vx) * 50, y: floor - R(0, 20), vx: -b.vx * 0.2, vy: R(-120, -30), life: 0.4, max: 0.4, r: R(3, 6), col: Math.random() < 0.5 ? '#ffffff' : '#bfe8ff', grav: 300, grow: -4 });
      break;
    case 'stunned': b.vx = approach(b.vx, 0, 1400 * dt); if (b.t <= 0) { b.state = 'recover'; b.t = 0.5; G.shake = 6; dust(bc, floor, 8); } break;
    case 'recover': b.vx = 0; if (b.t <= 0) csWalk(b); break;
    case 'breathPrep': b.vx = 0; b.facing = Math.sign(pc - bc) || b.facing;
      if (Math.random() < 0.6) G.parts.push({ x: bc + b.facing * 90 + R(-40, 40), y: b.y + R(10, 60), vx: -b.facing * 120, vy: R(-20, 20), life: 0.35, max: 0.35, r: R(2, 4), col: '#e8f8ff', grav: 0, grow: -3 });
      if (b.t <= 0) {
        const x = bc + b.facing * 92, y = b.y + 52, base = Math.atan2(p.y + p.h / 2 - y, pc - x);
        for (const a of (p2 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.24, 0, 0.24])) G.projs.push({ type: 'eshot', style: 'frost', x, y, vx: Math.cos(base + a) * 340, vy: Math.sin(base + a) * 340, r: 11, life: 3, t: 0 });
        G.projs.push({ type: 'wave', style: 'frost', x: x - 17, y: floor - 40, w: 34, h: 40, vx: b.facing * (p2 ? 470 : 390), life: 2.4, t: 0 });
        tone(900, 200, 0.5, 'sawtooth', 0.04); burst(x, y, 12, '#bfe8ff');
        b.state = 'cast'; b.t = 0.8;
      } break;
    case 'rainPrep': b.vx = 0; // rears up...
      if (b.t <= 0) { // ...and SLAMS the ice
        G.shake = 14; SFX.crash(); dust(bc - 50, floor, 8); dust(bc + 50, floor, 8);
        const n = p2 ? 6 : 4, xs = [clamp(pc, G.arena.l + TS * 1.5, G.arena.r - TS * 1.5)];
        while (xs.length < n) { const x = R(G.arena.l + TS * 1.5, G.arena.r - TS * 1.5); if (xs.every(o => Math.abs(o - x) > 70)) xs.push(x); }
        xs.forEach((x, i) => G.projs.push({ type: 'icefall', x, y: -50, vy: 0, r: 12, warn: 0.75 + i * 0.12, t: 0 }));
        addText(bc, b.y - 30, 'SLAM!', '#bfe8ff');
        b.state = 'cast'; b.t = 1.4;
      } break;
    case 'cast': b.vx = 0; if (b.t <= 0) csWalk(b); break;
    case 'dead': b.vx = 0;
      if (Math.random() < 0.35) { burst(b.x + R(0, b.w), b.y + R(0, b.h), 10, Math.random() < 0.5 ? '#bfe8ff' : '#FFC83D'); G.shake = Math.max(G.shake, 4); }
      if (b.t <= 0) bossVanish(b); break;
  }
  b.vy = Math.min(b.vy + GRAV * dt, 1400);
  const r = moveBody(b, b.vx * dt, b.vy * dt, false);
  if (r.hitY) b.vy = 0;
  if (b.state === 'spin' && r.hitX) { // bounced off the arena wall
    G.shake = Math.max(G.shake, 8); SFX.crash(); burst(b.vx > 0 ? b.x + b.w : b.x, b.y + b.h - 36, 14, '#bfe8ff');
    b.bounces--;
    if (b.bounces > 0) { b.vx = -b.vx; b.facing = Math.sign(b.vx); }
    else { b.vx = -Math.sign(b.vx) * 160; b.state = 'stunned'; b.t = p2 ? 1.8 : 2.3; addText(bc, b.y - 20, 'DIZZY!', '#ffe14d'); }
  } else if (b.state === 'spin') b.vx = Math.sign(b.vx) * (p2 ? 760 : 620);
}

// ---------------------------------------------------------------- boss: ZIGVOLT (user's design, Stage 3)
// Hovers high. LIGHTNING DASH: lines up at your height (warning line), streaks across — crashes into the wall
// and drops to the floor DAZED (hit him!). LIGHTNING ATTACK: bolts strike glowing spots.
// Enraged: STORM OVERLOAD — ring of sparks + floor shockwaves.
function zvHover(b) { b.state = 'hover'; b.t = b.enraged ? 1.5 : 2.3; b.tx = R(G.arena.l + TS * 2, G.arena.r - TS * 2 - b.w); }
function zvPick(b) {
  const opts = ['dash', 'bolts'];
  if (b.enraged || Math.random() < 0.25) opts.push('overload');
  const o = opts.filter(x => x !== b.last)[Math.floor(Math.random() * opts.filter(x => x !== b.last).length)] || 'dash';
  b.last = o;
  if (o === 'dash') { b.state = 'dashPrep'; b.t = b.enraged ? 0.75 : 1.0; SFX.growl(); }
  if (o === 'bolts') { b.state = 'boltPrep'; b.t = 0.45; addText(b.x + b.w / 2, b.y - 20, 'LIGHTNING!', '#8ff3ff'); }
  if (o === 'overload') { b.state = 'overloadPrep'; b.t = 1.0; G.banner = { text: 'STORM OVERLOAD!', sub: '', t: 1.1, max: 1.1 }; tone(80, 400, 1.0, 'sawtooth', 0.05); }
}
function updateZigvolt(b, dt) {
  const p = G.player, pc = p.x + p.w / 2, bc = b.x + b.w / 2, p2 = b.enraged, floor = 13 * TS;
  const L = G.arena.l + TS, Rgt = G.arena.r - TS - b.w;
  b.t -= dt;
  const bob = () => { b.y = approach(b.y, b.hoverY + Math.sin(b.anim * 2) * 16, 220 * dt); };
  switch (b.state) {
    case 'intro': b.y = approach(b.y, b.hoverY, 320 * dt); if (b.t <= 0 && b.y === b.hoverY) zvHover(b); break;
    case 'hover':
      bob(); b.x = approach(b.x, b.tx, (p2 ? 260 : 180) * dt); if (Math.abs(b.x - b.tx) < 4) b.tx = R(L, Rgt);
      b.facing = Math.sign(pc - bc) || b.facing;
      if (b.t <= 0) zvPick(b);
      break;
    case 'dashPrep': { // line up at the player's height, crackling
      const ty = clamp(p.y + p.h / 2 - b.h / 2, b.hoverY, floor - b.h - 6);
      b.y = approach(b.y, ty, 520 * dt); b.facing = Math.sign(pc - bc) || b.facing;
      if (Math.random() < 0.6) G.parts.push({ x: b.x + R(0, b.w), y: b.y + R(0, b.h), vx: R(-60, 60), vy: R(-60, 60), life: 0.2, max: 0.2, r: R(2, 4), col: Math.random() < 0.5 ? '#8ff3ff' : '#FF2ED6', grav: 0, grow: -6 });
      if (b.t <= 0) { b.state = 'dash'; b.vx = b.facing * (p2 ? 1050 : 860); tone(200, 1600, 0.3, 'sawtooth', 0.06); }
      break; }
    case 'dash':
      b.x += b.vx * dt;
      G.parts.push({ x: bc - b.facing * 40, y: b.y + R(20, b.h - 10), vx: -b.facing * 60, vy: 0, life: 0.3, max: 0.3, r: R(4, 8), col: Math.random() < 0.5 ? '#C28AFF' : '#8ff3ff', grav: 0, grow: -10 });
      if (b.x <= L || b.x >= Rgt) {
        b.x = clamp(b.x, L, Rgt); b.vx = 0; b.vy = 0; b.state = 'stunned'; b.t = p2 ? 1.6 : 2.1;
        G.shake = 14; SFX.crash(); burst(b.facing > 0 ? b.x + b.w : b.x, b.y + b.h / 2, 18, '#8ff3ff');
        addText(bc, b.y - 10, 'KRZZT!', '#8ff3ff');
      }
      break;
    case 'stunned': // crashed: drops to the floor, dazed
      b.vy = Math.min(b.vy + GRAV * dt, 900); b.y = Math.min(b.y + b.vy * dt, floor - b.h);
      if (b.t <= 0) b.state = 'rise';
      break;
    case 'rise': b.y = approach(b.y, b.hoverY, 380 * dt); if (b.y === b.hoverY) zvHover(b); break;
    case 'boltPrep': bob(); if (b.t <= 0) {
      const n = p2 ? 5 : 3, xs = [clamp(pc, G.arena.l + TS * 1.5, G.arena.r - TS * 1.5)];
      while (xs.length < n) xs.push(R(G.arena.l + TS * 1.5, G.arena.r - TS * 1.5));
      for (const x of xs) G.projs.push({ type: 'pillar', style: 'bolt', x, warn: 0.85, life: 0.85 + 0.55, t: 0 });
      b.state = 'cast'; b.t = 1.3;
    } break;
    case 'overloadPrep': bob(); b.x = approach(b.x, (G.arena.l + G.arena.r) / 2 - b.w / 2, 240 * dt);
      if (Math.random() < 0.9) { const a = R(0, 6.283), r = R(60, 110);
        G.parts.push({ x: bc + Math.cos(a) * r, y: b.y + b.h / 2 + Math.sin(a) * r, vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 3, life: 0.3, max: 0.3, r: R(2, 4), col: '#FF2ED6', grav: 0, grow: -4 }); }
      if (b.t <= 0) {
        const cy = b.y + b.h / 2;
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; G.projs.push({ type: 'eshot', style: 'spark', x: bc, y: cy, vx: Math.cos(a) * 250, vy: Math.sin(a) * 250, r: 10, life: 3, t: 0 }); }
        for (const d of [-1, 1]) G.projs.push({ type: 'wave', x: bc + d * 40 - 17, y: floor - 38, w: 34, h: 38, vx: d * 480, life: 2, t: 0, volt: true });
        G.shake = 12; burst(bc, cy, 26, '#FF2ED6'); tone(500, 60, 0.6, 'sawtooth', 0.09);
        b.state = 'cast'; b.t = 1.0;
      } break;
    case 'cast': bob(); if (b.t <= 0) zvHover(b); break;
    case 'dead':
      b.vy = Math.min(b.vy + GRAV * 0.5 * dt, 900); b.y = Math.min(b.y + b.vy * dt, floor - b.h);
      if (Math.random() < 0.35) { burst(b.x + R(0, b.w), b.y + R(0, b.h), 10, Math.random() < 0.5 ? '#8ff3ff' : '#C28AFF'); G.shake = Math.max(G.shake, 4); }
      if (b.t <= 0) bossVanish(b); break;
  }
  if (b.state !== 'dash') b.x = clamp(b.x, L, Rgt);
}

// ---------------------------------------------------------------- boss: THE GATEKEEPER (user's design, Stage 1)
// A giant walking arch. You can run UNDER it, between the legs. Weak spots: stomp its top screen, or hit its void core.
// Moves: slow seismic steps -> PILLAR SLAM (leg slam, shockwaves both ways, then it KNEELS dazed)
//        VOID BURST (big void orb from the core)   ARENA LOCK (energy pillars erupt from the floor — watch the glow)
const GK_CORE_Y = 80; // core centre height above the floor: high enough to walk under, low enough to punch/shoot
function bossBoxes(b) {
  if (b.kind === 'cryoshell' && (b.state === 'spin' || b.state === 'spinPrep')) return [{ x: b.x + 15, y: b.y + b.h - 72, w: b.w - 30, h: 72 }]; // tucked into its shell: low enough to jump
  if (b.kind === 'vevemorea' && b.state === 'dash') return [{ x: b.x + 10, y: b.y + b.h - 120, w: b.w - 20, h: 120 }]; // coiled low: jump over her
  if (b.kind === 'cryoshell' && b.state === 'stunned') return [{ x: b.x + 10, y: b.y + b.h - 140, w: b.w - 20, h: 140 }];
  if (b.kind !== 'gatekeeper') return [b];
  const k = 1 - 0.2 * b.crouch, H = b.h * k, top = b.y + b.h - H, cx = b.x + b.w / 2;
  return [
    { x: b.x + 6, y: top, w: b.w - 12, h: H * 0.42 },               // arch top + screen face (stomp here)
    { x: b.x, y: top, w: 50, h: H },                                  // left pillar leg
    { x: b.x + b.w - 50, y: top, w: 50, h: H },                       // right pillar leg
    { x: cx - 20, y: b.y + b.h - GK_CORE_Y - 20, w: 40, h: 40 },      // void core floating under the arch (above head height)
  ];
}
function gkIdle(b) { b.state = 'walk'; b.t = b.enraged ? 1.3 : 2.0; }
function gkPick(b) {
  const p = G.player, d = Math.abs(p.x + p.w / 2 - (b.x + b.w / 2));
  const opts = ['slam', 'burst', 'lock'].filter(o => o !== b.last);
  let o = opts[Math.floor(Math.random() * opts.length)];
  if (d < 240 && b.last !== 'slam' && Math.random() < 0.6) o = 'slam';
  b.last = o;
  if (o === 'slam') { b.state = 'slamPrep'; b.t = b.enraged ? 0.6 : 0.85; b.slamSide = Math.sign(p.x + p.w / 2 - (b.x + b.w / 2)) || 1; SFX.growl(); }
  if (o === 'burst') { b.state = 'burstPrep'; b.t = b.enraged ? 0.7 : 0.95; tone(60, 260, 0.9, 'sawtooth', 0.05); }
  if (o === 'lock') {
    b.state = 'lockPrep'; b.t = 0.5;
    G.banner = { text: 'ARENA LOCK!', sub: 'Watch the floor glow!', t: 1.2, max: 1.2 };
  }
}
function updateGatekeeper(b, dt) {
  const p = G.player, pc = p.x + p.w / 2, bc = b.x + b.w / 2, p2 = b.enraged, floor = b.y + b.h;
  b.t -= dt;
  b.crouch = approach(b.crouch, b.state === 'stunned' ? 1 : 0, dt * 4);
  b.tilt = approach(b.tilt, b.state === 'slamPrep' ? b.slamSide * 0.1 : 0, dt * 1.5);
  b.vx = 0;
  switch (b.state) {
    case 'intro': if (b.t <= 0) gkIdle(b); break;
    case 'walk':
      if (Math.abs(pc - bc) > 30) b.vx = Math.sign(pc - bc) * (p2 ? 80 : 58);
      b.stepT -= dt;
      if (b.stepT <= 0) { // heavy seismic steps
        b.stepT = 0.6; b.stepSide = !b.stepSide; G.shake = Math.max(G.shake, 2.5); tone(70, 40, 0.12, 'square', 0.05);
        dust(b.stepSide ? b.x + b.w - 25 : b.x + 25, floor, 3);
      }
      if (b.t <= 0) gkPick(b);
      break;
    case 'slamPrep': if (b.t <= 0) {
      const footX = b.slamSide > 0 ? b.x + b.w - 25 : b.x + 25;
      G.shake = 14; SFX.crash(); dust(footX, floor, 12); burst(footX, floor - 10, 14, '#C66BFF');
      for (const d of [-1, 1]) G.projs.push({ type: 'wave', style: 'void', x: footX + d * 30 - 17, y: floor - 38, w: 34, h: 38, vx: d * (p2 ? 470 : 380), life: 2.2, t: 0 });
      addText(footX, floor - 120, 'SLAM!', '#C66BFF');
      b.state = 'stunned'; b.t = p2 ? 1.6 : 2.1; // kneels: stomp the screen or hit the core!
    } break;
    case 'stunned': if (b.t <= 0) gkIdle(b); break;
    case 'burstPrep':
      if (Math.random() < 0.8) { const a = R(0, 6.283), r = R(30, 60), ox = bc, oy = floor - GK_CORE_Y;
        G.parts.push({ x: ox + Math.cos(a) * r, y: oy + Math.sin(a) * r, vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 3, life: 0.3, max: 0.3, r: R(2, 4), col: '#8E00FF', grav: 0, grow: -4 }); }
      if (b.t <= 0) {
        const dir = Math.sign(pc - bc) || 1;
        // fired low along the floor so you jump over it (the core is above head height)
        G.projs.push({ type: 'eshot', style: 'void', x: bc, y: floor - 26, vx: dir * 280, vy: 0, r: 20, life: 4, t: 0 });
        if (p2) G.projs.push({ type: 'eshot', style: 'void', x: bc, y: floor - 26, vx: -dir * 280, vy: 0, r: 20, life: 4, t: 0 });
        G.shake = Math.max(G.shake, 6); tone(300, 50, 0.5, 'sawtooth', 0.08); addText(bc, floor - 130, 'VOID BURST!', '#C66BFF');
        b.state = 'recover'; b.t = 0.7;
      } break;
    case 'lockPrep': if (b.t <= 0) {
      const n = p2 ? 5 : 3, xs = [clamp(pc, G.arena.l + TS * 1.5, G.arena.r - TS * 1.5)];
      while (xs.length < n) xs.push(R(G.arena.l + TS * 1.5, G.arena.r - TS * 1.5));
      for (const x of xs) G.projs.push({ type: 'pillar', x, warn: 0.9, life: 0.9 + 1.0, t: 0 });
      b.state = 'recover'; b.t = 1.8;
    } break;
    case 'recover': if (b.t <= 0) gkIdle(b); break;
    case 'dead':
      if (Math.random() < 0.35) { burst(b.x + R(0, b.w), b.y + R(0, b.h), 10, Math.random() < 0.5 ? '#8E00FF' : '#FFB300'); G.shake = Math.max(G.shake, 4); }
      if (b.t <= 0) bossVanish(b); break;
  }
  b.x = clamp(b.x + b.vx * dt, G.arena.l + TS, G.arena.r - TS - b.w);
}

// ---------------------------------------------------------------- boss: THE OVERLORD (user's design, final boss)
// Walks toward you -> TENTACLE STRIKE (a low sweep along the floor: jump it!) -> tentacle sticks, he's stunned: hit him!
// -> DARK SURGE (ring of dark orbs + pink ground waves). Enraged: faster, bigger surges, summons Vampies.
function ovIdle(b) { b.state = 'walk'; b.t = b.enraged ? 1.1 : 1.7; }
function ovPick(b) {
  const p = G.player, d = Math.abs(p.x + p.w / 2 - (b.x + b.w / 2));
  const minions = G.enemies.filter(e => e.summoned && !e.dead).length;
  if (b.enraged && b.last !== 'summon' && minions === 0 && Math.random() < 0.35) {
    b.state = 'summon'; b.t = 0.9; b.last = 'summon'; SFX.growl();
    G.banner = { text: 'RISE, MY MINIONS!', sub: '', t: 1.2, max: 1.2 }; return;
  }
  if (d < 320 || b.last === 'surge') { b.state = 'strikePrep'; b.t = b.enraged ? 0.5 : 0.7; b.last = 'strike'; b.facing = Math.sign(p.x + p.w / 2 - (b.x + b.w / 2)) || b.facing; SFX.growl(); }
  else { b.state = 'surgePrep'; b.t = b.enraged ? 0.7 : 0.95; b.last = 'surge'; tone(80, 300, 0.9, 'sawtooth', 0.05); }
}
function ovStrikeBox(b) {
  const bc = b.x + b.w / 2, x0 = bc + b.facing * 34, x1 = bc + b.facing * (44 + b.reach);
  return { x: Math.min(x0, x1), y: b.y + b.h - 50, w: Math.abs(x1 - x0), h: 42 };
}
function ovSurge(b) {
  const x = b.x + b.w / 2 + b.facing * 26, y = b.y + 56, n = b.enraged ? 12 : 8;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + (b.surges % 2) * Math.PI / n;
    G.projs.push({ type: 'eshot', style: 'surge', x, y, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, r: 12, life: 3.2, t: 0 }); }
  const gy = b.y + b.h;
  for (const d of [-1, 1]) G.projs.push({ type: 'wave', style: 'dark', x: b.x + b.w / 2 + d * 50 - 17, y: gy - 38, w: 34, h: 38, vx: d * (b.enraged ? 520 : 420), life: 2, t: 0 });
  b.surges++; G.shake = Math.max(G.shake, 10); burst(x, y, 20, '#FF1E63'); tone(400, 60, 0.6, 'sawtooth', 0.09);
  addText(x, y - 50, 'DARK SURGE!', '#FF7AC8');
}
function updateOverlord(b, dt) {
  const p = G.player, pc = p.x + p.w / 2, bc = b.x + b.w / 2, p2 = b.enraged;
  b.t -= dt;
  switch (b.state) {
    case 'intro': if (b.t <= 0) ovIdle(b); break;
    case 'walk': {
      b.facing = Math.sign(pc - bc) || b.facing;
      b.vx = Math.abs(pc - bc) > 150 ? b.facing * (p2 ? 135 : 90) : 0;
      if (b.t <= 0) ovPick(b);
      break; }
    case 'strikePrep': b.vx = 0; if (b.t <= 0) { b.state = 'strike'; b.t = 0.35; b.reach = 0; tone(200, 900, 0.2, 'sawtooth', 0.06); } break;
    case 'strike':
      b.reach = Math.min(p2 ? 230 : 190, b.reach + 1100 * dt);
      if (G.state === 'play' && overlap(ovStrikeBox(b), p)) hurtPlayer(1, bc);
      if (b.t <= 0) {
        b.state = 'stunned'; b.t = p2 ? 1.2 : 1.6; G.shake = Math.max(G.shake, 9); SFX.crash();
        const tipX = bc + b.facing * (44 + b.reach);
        burst(tipX, b.y + b.h - 10, 14, '#FF7AC8'); dust(tipX, b.y + b.h, 8); addText(tipX, b.y + b.h - 70, 'WHAM!', '#FF7AC8');
      }
      break;
    case 'stunned': if (b.t <= 0) { b.reach = 0; ovIdle(b); } break;
    case 'surgePrep': b.vx = 0;
      if (Math.random() < 0.8) { const a = R(0, 6.283), r = R(40, 80), ox = bc + b.facing * 26, oy = b.y + 56;
        G.parts.push({ x: ox + Math.cos(a) * r, y: oy + Math.sin(a) * r, vx: -Math.cos(a) * r * 3, vy: -Math.sin(a) * r * 3, life: 0.3, max: 0.3, r: R(2, 4), col: '#FF1E63', grav: 0, grow: -4 }); }
      if (b.t <= 0) { ovSurge(b); b.state = 'surge'; b.t = 0.6; } break;
    case 'surge': if (b.t <= 0) ovIdle(b); break;
    case 'summon': b.vx = 0;
      if (b.t <= 0) {
        for (const ox of [-220, 220]) {
          const x = clamp(bc + ox, G.arena.l + TS * 2, G.arena.r - TS * 2), y = 5 * TS;
          const v = makeEnemy('vampie', x, y); v.active = true; v.summoned = true; v.cd = 1.5; G.enemies.push(v);
          burst(x, y - 20, 16, '#D92677');
        }
        ovIdle(b);
      } break;
    case 'dead': b.vx = 0;
      if (Math.random() < 0.35) { burst(b.x + R(0, b.w), b.y + R(0, b.h), 10, Math.random() < 0.5 ? '#FF1E63' : '#9A77FF'); G.shake = Math.max(G.shake, 4); }
      if (b.t <= 0) bossVanish(b); break;
  }
  if (p2 && b.state !== 'dead' && Math.random() < 0.25) G.parts.push({ x: b.x + R(0, b.w), y: b.y + R(20, b.h), vx: R(-20, 20), vy: R(-80, -30), life: 0.5, max: 0.5, r: R(2, 4), col: '#FF7AC8', grav: 0, grow: -3 });
  b.vy = Math.min(b.vy + GRAV * dt, 1400);
  const r = moveBody(b, b.vx * dt, b.vy * dt, false);
  if (r.hitY) b.vy = 0;
}

// ---------------------------------------------------------------- boss: BARON VOLTCROW (spare — not used by a stage right now)
// Hovers and drops bombs -> fires feather volleys -> marks a spot and DIVES at it.
// The dive slams him into the roof: he's dazed (harmless to touch) — hit him then!
function crowHover(b) { b.state = 'hover'; b.t = b.enraged ? 2.0 : 2.8; b.bombT = 0.7; b.tx = R(G.arena.l + TS * 2, G.arena.r - TS * 2 - b.w); }
function crowFloor() { return 13 * TS; }
function dropBomb(b) {
  G.projs.push({ type: 'bomb', x: b.x + b.w / 2, y: b.y + b.h - 6, vx: R(-60, 60), vy: 60, g: 1300, r: 13, rot: 0 });
  tone(700, 300, 0.12, 'triangle', 0.04);
}
function shootFeathers(b, ring) {
  const p = G.player, x = b.x + b.w / 2, y = b.y + b.h / 2;
  const base = Math.atan2(p.y + p.h / 2 - y, p.x + p.w / 2 - x);
  const angs = ring ? Array.from({ length: 10 }, (_, i) => i / 10 * Math.PI * 2)
    : (b.enraged ? [-0.3, -0.15, 0, 0.15, 0.3] : [-0.2, 0, 0.2]).map(a => base + a);
  const sp = ring ? 330 : 430;
  for (const a of angs) G.projs.push({ type: 'feather', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ang: a, life: 3 });
  tone(1200, 500, 0.15, 'sawtooth', 0.04);
}
function updateCrow(b, dt) {
  const p = G.player, pc = p.x + p.w / 2, bc = b.x + b.w / 2, p2 = b.enraged, floor = crowFloor();
  b.t -= dt;
  const bob = () => { b.y = approach(b.y, b.hoverY + Math.sin(b.anim * 2.2) * 14, 240 * dt); };
  switch (b.state) {
    case 'intro': b.y = approach(b.y, b.hoverY, 260 * dt); if (b.t <= 0 && b.y === b.hoverY) crowHover(b); break;
    case 'hover':
      bob(); b.x = approach(b.x, b.tx, (p2 ? 300 : 210) * dt);
      if (Math.abs(b.x - b.tx) < 4) b.tx = R(G.arena.l + TS * 2, G.arena.r - TS * 2 - b.w);
      b.facing = Math.sign(pc - bc) || b.facing;
      b.bombT -= dt; if (b.bombT <= 0) { dropBomb(b); b.bombT = p2 ? 0.75 : 1.15; }
      if (b.t <= 0) {
        if (b.last !== 'feathers' && Math.random() < 0.45) { b.state = 'feathers'; b.n = p2 ? 3 : 2; b.t = 0.35; b.last = 'feathers'; }
        else { b.state = 'swoopPrep'; b.t = p2 ? 0.6 : 0.85; b.last = 'swoop';
          b.target = { x: clamp(pc, G.arena.l + TS * 2, G.arena.r - TS * 2), y: floor }; SFX.growl(); }
      }
      break;
    case 'feathers': bob(); b.facing = Math.sign(pc - bc) || b.facing;
      if (b.t <= 0) { if (b.n > 0) { shootFeathers(b, false); b.n--; b.t = 0.55; } else crowHover(b); } break;
    case 'swoopPrep': b.y = approach(b.y, b.hoverY - 40, 200 * dt); b.facing = Math.sign(b.target.x - bc) || b.facing;
      if (b.t <= 0) {
        b.state = 'swoop';
        const dx = b.target.x - bc, dy = (b.target.y - b.h) - b.y, d = Math.hypot(dx, dy) || 1, sp = p2 ? 980 : 800;
        b.vx = dx / d * sp; b.vy = dy / d * sp; tone(900, 200, 0.35, 'sawtooth', 0.06);
      } break;
    case 'swoop':
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (Math.random() < 0.6) G.parts.push({ x: bc, y: b.y + b.h / 2, vx: R(-40, 40), vy: R(-40, 40), life: 0.3, max: 0.3, r: R(3, 6), col: '#8ff3ff', grav: 0, grow: -6 });
      if (b.y + b.h >= floor) {
        b.y = floor - b.h; b.vx = 0; b.vy = 0; b.state = 'stunned'; b.t = p2 ? 1.6 : 2.2; b.target = null;
        G.shake = 14; SFX.crash(); dust(b.x + 10, floor, 8); dust(b.x + b.w - 10, floor, 8); burst(bc, floor - 10, 14, '#8ff3ff');
        addText(bc, b.y - 20, 'THUD!', '#8ff3ff');
        if (p2) for (const d of [-1, 1]) G.projs.push({ type: 'wave', x: bc + d * 40 - 17, y: floor - 38, w: 34, h: 38, vx: d * 480, life: 1.6, t: 0, volt: true });
      }
      break;
    case 'stunned': if (b.t <= 0) { b.state = 'takeoff'; tone(300, 700, 0.3, 'square', 0.04); } break;
    case 'takeoff': b.y = approach(b.y, b.hoverY, 420 * dt); if (b.y === b.hoverY) { if (p2) shootFeathers(b, true); crowHover(b); } break;
    case 'dead':
      b.vy = Math.min(b.vy + GRAV * 0.5 * dt, 900); b.y = Math.min(b.y + b.vy * dt, floor - b.h);
      if (Math.random() < 0.35) { burst(b.x + R(0, b.w), b.y + R(0, b.h), 10, Math.random() < 0.5 ? '#8ff3ff' : '#fff1c4'); G.shake = Math.max(G.shake, 4); }
      if (b.t <= 0) bossVanish(b); break;
  }
  b.x = clamp(b.x, G.arena.l + TS, G.arena.r - TS - b.w);
}

// ---------------------------------------------------------------- hero shots
function fireShot(p) {
  p.shootCD = SHOT.cooldown; p.shootT = 0.14;
  const dir = p.facing, y = p.y + (p.h >= PH ? 24 : 14);
  G.shots.push({ x: p.x + p.w / 2 + dir * 24, y, vx: dir * SHOT.speed, vy: 0, life: SHOT.life, ch: p.ch, t: 0, r: 10 });
  const cols = CHARS[p.ch].confetti;
  for (let i = 0; i < 5; i++) G.parts.push({ x: p.x + p.w / 2 + dir * 26, y, vx: dir * R(60, 200), vy: R(-80, 80), life: 0.2, max: 0.2, r: R(2, 4), col: cols[i % cols.length], grav: 0, grow: -6 });
  tone(880, 1400, 0.07, 'square', 0.035);
}
function shotTargets() {
  const list = [], onScreen = o => o.x + o.w > G.cam.x && o.x < G.cam.x + W;
  for (const e of G.enemies) if (!e.dead && e.active && onScreen(e)) list.push(e);
  const b = G.boss;
  if (b && G.bossActive && !G.bossGone && !['dead', 'sleep', 'intro'].includes(b.state)) list.push(b);
  return list;
}
function updateShots(dt) {
  const targets = shotTargets();
  for (const s of G.shots) {
    s.t += dt; s.life -= dt;
    // gentle homing toward the nearest foe ahead (within ~57 degrees up or down)
    let best = null, bd = SHOT.range;
    for (const tg of targets) {
      const dx = tg.x + tg.w / 2 - s.x, dy = tg.y + tg.h / 2 - s.y;
      if (Math.sign(dx) !== Math.sign(s.vx) || Math.abs(dx) < 8) continue;
      if (Math.abs(Math.atan2(dy, Math.abs(dx))) > SHOT.cone) continue;
      const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = [dx, dy]; }
    }
    if (best) {
      const sp = Math.hypot(s.vx, s.vy), cur = Math.atan2(s.vy, s.vx), want = Math.atan2(best[1], best[0]);
      let diff = want - cur; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
      const a = cur + clamp(diff, -SHOT.homing * dt, SHOT.homing * dt);
      s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (Math.random() < 0.7) { const cols = CHARS[s.ch].confetti;
      G.parts.push({ x: s.x, y: s.y, vx: -s.vx * 0.1 + R(-20, 20), vy: R(-20, 20), life: 0.25, max: 0.25, r: R(2, 4), col: cols[Math.floor(Math.random() * cols.length)], grav: 0, grow: -6 }); }
    const box = { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 };
    const pop = col => { s.dead = true; burst(s.x, s.y, 7, col || CHARS[s.ch].confetti[0]); };
    if (s.life <= 0 || touchSolid(s.x - 4, s.y - 4, 8, 8)) { pop(); continue; }
    for (const e of G.enemies) {
      if (e.dead || !e.active || !overlap(box, e)) continue;
      damageEnemy(e, 1, Math.sign(s.vx) || 1); pop(); break;
    }
    if (s.dead) continue;
    const b = G.boss;
    if (b && G.bossActive && !G.bossGone && !['dead', 'sleep'].includes(b.state) && bossBoxes(b).some(bx => overlap(box, bx))) { hitBoss(b, b.state === 'stunned' ? SHOT.bossDazedDamage : SHOT.bossDamage); pop(); continue; }
    for (const o of G.projs) { // shots pierce through rocks, bombs and feathers, destroying them
      if (o.dead || o.type === 'wave' || o.type === 'pillar') continue;
      const ob = o.type === 'feather' ? { x: o.x - 8, y: o.y - 5, w: 16, h: 10 } : { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
      if (overlap(box, ob)) { o.dead = true; burst(o.x, o.y, 8, '#ffffff'); tone(500, 200, 0.08, 'triangle', 0.04); }
    }
  }
  G.shots = G.shots.filter(s => !s.dead);
}

function updateProjs(dt) {
  const p = G.player, ab = p.attackT > 0.06 ? attackBox(p) : null;
  for (const o of G.projs) {
    if (o.dead) continue;
    if (o.type === 'pillar') { // Gatekeeper's Arena Lock: floor glows (warning), then an energy pillar erupts
      o.t += dt; o.warn -= dt; o.life -= dt;
      if (o.warn <= 0) {
        if (!o.fired) { o.fired = true; G.shake = Math.max(G.shake, 5); tone(120, 500, 0.3, 'sawtooth', 0.05); burst(o.x, 13 * TS - 6, 10, '#C66BFF'); }
        if (G.state === 'play' && overlap({ x: o.x - 18, y: 0, w: 36, h: 13 * TS }, p)) hurtPlayer(1, o.x, o.fly);
      }
      if (o.life <= 0) o.dead = true;
      continue;
    }
    if (o.type === 'icefall') { // shadow on the floor first, then the icicle drops
      o.t += dt; o.warn -= dt;
      if (o.warn > 0) continue;
      o.vy = Math.min(o.vy + 2600 * dt, 1500); o.y += o.vy * dt;
      const box = { x: o.x - 11, y: o.y - 30, w: 22, h: 44 };
      if (G.state === 'play' && overlap(box, p)) { hurtPlayer(1, o.x, o.fly); o.dead = true; burst(o.x, o.y, 10, '#bfe8ff'); continue; }
      if (o.y + 14 >= 13 * TS) { o.dead = true; burst(o.x, 13 * TS - 6, 10, '#e8f8ff'); tone(2000, 800, 0.1, 'square', 0.03); }
      continue;
    }
    if (o.type === 'kernel') { updateKernel(o, dt, p); continue; }
    if (o.type === 'ball') { // Crowned Kicker's soccer ball: bounces along the floor
      o.life -= dt; o.vy = Math.min(o.vy + o.g * dt, 1100); o.rot += o.vx * dt / 12;
      const box = { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
      if (ab && overlap(ab, box)) { o.dead = true; burst(o.x, o.y, 8, '#ffffff'); SFX.hit(); addText(o.x, o.y - 20, 'BLOCK!'); continue; }
      if (G.state === 'play' && overlap(box, p)) { hurtPlayer(1, o.x, o.fly); o.dead = true; burst(o.x, o.y, 8, '#ffffff'); continue; }
      o.x += o.vx * dt;
      if (touchSolid(o.x - o.r, o.y - o.r + 3, o.r * 2, o.r * 2 - 6)) { o.dead = true; burst(o.x, o.y, 6, '#ffffff'); continue; }
      o.y += o.vy * dt;
      if (o.vy > 0 && touchSolid(o.x - o.r + 3, o.y + o.r - 2, o.r * 2 - 6, 4)) {
        o.y = Math.floor((o.y + o.r) / TS) * TS - o.r; o.vy = -Math.max(380, o.vy * 0.7); o.bounces--;
        if (Math.abs(o.x - (G.cam.x + W / 2)) < W) tone(300, 200, 0.05, 'square', 0.03);
        if (o.bounces < 0) { o.dead = true; burst(o.x, o.y, 6, '#ffffff'); }
      }
      if (o.life <= 0 || o.y > LH * TS + 50) o.dead = true;
      continue;
    }
    if (o.type === 'rock') {
      o.vy += o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += dt * 8;
      const box = { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
      if (ab && overlap(ab, box)) { o.dead = true; burst(o.x, o.y, 10, '#b08a5a'); SFX.hit(); addText(o.x, o.y - 20, 'SMASH!'); continue; }
      if (G.state === 'play' && overlap(box, p)) { hurtPlayer(1, o.x, o.fly); o.dead = true; burst(o.x, o.y, 8, '#9c7a52'); continue; }
      if (touchSolid(box.x + 4, box.y + 4, box.w - 8, box.h - 8) || o.y > LH * TS + 100) { o.dead = true; burst(o.x, o.y, 8, '#9c7a52'); }
    } else if (o.type === 'bomb') {
      o.vy += o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += dt * 5;
      const box = { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
      if (ab && overlap(ab, box)) { o.dead = true; burst(o.x, o.y, 10, '#8ff3ff'); SFX.hit(); addText(o.x, o.y - 20, 'BONK!'); continue; }
      const hitP = G.state === 'play' && overlap(box, p);
      if (hitP || touchSolid(box.x + 3, box.y + 3, box.w - 6, box.h - 6) || o.y > LH * TS + 100) {
        o.dead = true; burst(o.x, o.y, 14, '#ffb347'); burst(o.x, o.y, 8, '#8ff3ff'); G.shake = Math.max(G.shake, 5);
        tone(160, 40, 0.3, 'sawtooth', 0.08);
        if (hitP) hurtPlayer(1, o.x, o.fly);
        else for (const d of [-1, 1]) G.projs.push({ type: 'wave', x: o.x + d * 10 - 12, y: Math.floor((o.y + o.r) / TS) * TS - 26, w: 24, h: 26, vx: d * 320, life: 0.45, t: 0, volt: true });
      }
    } else if (o.type === 'eshot') { // Staro's star shot / Mouselle's shadow slash
      if (o.grav) o.vy += o.grav * dt; // lobbed shots (Craggle's pebbles) fall in an arc
      o.x += o.vx * dt; o.y += o.vy * dt; o.life -= dt; o.t += dt;
      const box = { x: o.x - o.r * 0.8, y: o.y - o.r * 0.8, w: o.r * 1.6, h: o.r * 1.6 };
      if (Math.random() < 0.5) G.parts.push({ x: o.x, y: o.y, vx: -o.vx * 0.1, vy: R(-20, 20), life: 0.3, max: 0.3, r: R(2, 4),
        col: { star: '#FFD44D', surge: '#FF1E63', crescent: '#FFE84D', light: '#FFF4B0', xcut: '#E02B8C', void: '#8E00FF', spark: '#8ff3ff', fire: '#FF6AD5', frost: '#e8f8ff', seed: '#FFF1C8', bubble: '#BFE3FF', goo: '#FF9ACB', pebble: '#8fa8c4' }[o.style] || '#B06AE8', grav: 0, grow: -5 });
      if (ab && overlap(ab, box)) { o.dead = true; burst(o.x, o.y, 8, '#ffffff'); continue; }
      if (G.state === 'play' && overlap(box, p)) { hurtPlayer(1, o.x, o.fly); o.dead = true; continue; }
      if (o.life <= 0 || touchSolid(o.x - 3, o.y - 3, 6, 6)) { o.dead = true; burst(o.x, o.y, 5, o.style === 'star' ? '#FFD44D' : '#B06AE8'); }
    } else if (o.type === 'feather') {
      o.x += o.vx * dt; o.y += o.vy * dt; o.life -= dt;
      const box = { x: o.x - 8, y: o.y - 5, w: 16, h: 10 };
      if (ab && overlap(ab, box)) { o.dead = true; burst(o.x, o.y, 6, '#c9b8ff'); continue; }
      if (G.state === 'play' && overlap(box, p)) { hurtPlayer(1, o.x, o.fly); o.dead = true; continue; }
      if (o.life <= 0 || touchSolid(o.x - 2, o.y - 2, 4, 4)) { o.dead = true; burst(o.x, o.y, 4, '#c9b8ff'); }
    } else {
      o.x += o.vx * dt; o.life -= dt; o.t += dt;
      if (Math.random() < 0.7) G.parts.push({ x: o.x + R(0, o.w), y: o.y + o.h - R(0, 10), vx: R(-30, 30), vy: R(-160, -60),
        life: R(0.2, 0.4), max: 0.4, r: R(4, 8), col: o.style === 'root' ? (Math.random() < 0.5 ? '#6B4A34' : '#7BC043') : o.style === 'grind' ? (Math.random() < 0.5 ? '#9A3FCD' : '#B5B5B5')
          : o.style === 'void' ? (Math.random() < 0.5 ? '#8E00FF' : '#C66BFF')
          : o.style === 'inferno' ? (Math.random() < 0.5 ? '#FF2E8C' : '#FFE74D') : o.style === 'frost' ? (Math.random() < 0.5 ? '#ffffff' : '#8fd3f5') : o.style === 'dark' ? (Math.random() < 0.5 ? '#FF1E63' : '#6D2C8F') : o.volt ? (Math.random() < 0.5 ? '#8ff3ff' : '#ffffff') : (Math.random() < 0.5 ? '#ffb347' : '#ff7a2f'), grav: 0, grow: -8 });
      if (G.state === 'play' && overlap(o, p)) hurtPlayer(1, o.x + o.w / 2, o.fly);
      const fx = o.vx > 0 ? o.x + o.w : o.x - 1;
      if (o.life <= 0 || touchSolid(fx, o.y + 4, 1, o.h - 8)) o.dead = true;
    }
  }
  G.projs = G.projs.filter(o => !o.dead);
}

// ================================================================ STAGE 8 — NIGHT CARNIVAL
// ---- snake hands (the popcorn's arms): a green snake with NO eyes, a fanged mouth and a forked tongue ----
const SN = { body: '#6BCB3C', belly: '#E8F27A', dark: '#3E8A22', mouth: '#B0153A', fang: '#FFF8E6', tongue: '#FF3B6B', ink: '#14200E' };
function drawSnakeArm(g, x0, y0, cx, cy, x1, y1, w, open, t) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.strokeStyle = SN.ink; g.lineWidth = w + 5; g.stroke();
  g.strokeStyle = SN.body; g.lineWidth = w; g.stroke();
  g.setLineDash([w * 0.5, w * 0.7]); g.strokeStyle = SN.dark; g.lineWidth = w * 0.45; g.stroke(); g.setLineDash([]); // stripes
  // head, pointing along the end of the curve
  const a = Math.atan2(y1 - cy, x1 - cx), hs = w / 9;
  g.save(); g.translate(x1, y1); g.rotate(a); g.scale(hs, hs);
  const o = 0.25 + open * 0.75;
  // lower jaw
  g.save(); g.rotate(o * 0.5);
  g.beginPath(); g.moveTo(-4, 0); g.quadraticCurveTo(6, 7, 18, 2); g.lineTo(-2, -1); g.closePath(); g.fillStyle = SN.belly; g.fill(); g.strokeStyle = SN.ink; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.moveTo(13, 1); g.lineTo(15, -4); g.lineTo(16.5, 1.5); g.closePath(); g.fillStyle = SN.fang; g.fill();
  g.restore();
  // mouth inside + forked tongue
  if (open > 0.15) {
    g.beginPath(); g.moveTo(-2, 0); g.lineTo(18, -o * 6); g.lineTo(18, o * 6); g.closePath(); g.fillStyle = SN.mouth; g.fill();
    const tw = Math.sin(t * 30) * 2;
    g.strokeStyle = SN.tongue; g.lineWidth = 1.8; g.beginPath(); g.moveTo(4, 0); g.lineTo(20 + open * 6, tw); g.moveTo(20 + open * 6, tw); g.lineTo(25 + open * 6, tw - 3); g.moveTo(20 + open * 6, tw); g.lineTo(25 + open * 6, tw + 3); g.stroke();
  }
  // upper jaw / skull: smooth, no eyes at all
  g.save(); g.rotate(-o * 0.5);
  g.beginPath(); g.moveTo(-6, 4); g.quadraticCurveTo(-6, -9, 6, -9); g.quadraticCurveTo(18, -8, 20, -1); g.lineTo(-2, 1); g.closePath();
  g.fillStyle = SN.body; g.fill(); g.strokeStyle = SN.ink; g.lineWidth = 2.2; g.stroke();
  ell(g, 3, -5, 5, 1.6, -0.1); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill(); // shine where eyes would be — there are none
  for (const fx of [12, 16]) { g.beginPath(); g.moveTo(fx - 1.5, -1); g.lineTo(fx, 4); g.lineTo(fx + 1.5, -1); g.closePath(); g.fillStyle = SN.fang; g.fill(); g.strokeStyle = SN.ink; g.lineWidth = 0.8; g.stroke(); }
  g.restore();
  g.restore();
}

// ---- POPCORN (user's idea): a fluffy popcorn villain that DASHES at you; its hands are eyeless snakes that LASH out up close ----
const PC = { puff: '#FFF8E8', shade: '#F5D98A', butter: '#FFD23F', hull: '#C9832E', ink: '#2A1A10', shoe: '#E5463A', leg: '#F2E2B8' };
function popPuffs(g, list) { // a cluster of popcorn puffs
  for (const [x, y, r] of list) { circle(g, x, y, r); g.fillStyle = PC.puff; g.fill(); g.strokeStyle = PC.ink; g.lineWidth = 2.4; g.stroke(); }
  for (const [x, y, r] of list) { ell(g, x + r * 0.25, y + r * 0.35, r * 0.55, r * 0.35); g.fillStyle = PC.shade; g.fill(); }
  for (const [x, y, r] of list) { circle(g, x - r * 0.3, y - r * 0.35, r * 0.22); g.fillStyle = '#ffffff'; g.fill(); }
}
function drawPopcorn(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 34);
  const dash = e.mode === 'dash', crouch = e.mode === 'crouch', lash = e.mode === 'lash', lashPrep = e.mode === 'lashPrep';
  const step = Math.sin(e.t * (dash ? 26 : 10));
  // little legs + red shoes
  for (const [x, k] of [[-9, step], [9, -step]]) {
    const f = vLimb(g, x, -14, k * (dash ? 0.9 : 0.35), 7, k * 0.3, 6, 4.5, PC.leg, PC.ink);
    ell(g, f.fx + 4, f.fy - 1, 8, 4.2); vInk(g, PC.shoe, PC.ink, 2.2);
  }
  const sq = crouch ? 0.86 : 1, lean = dash ? 0.22 : crouch ? -0.1 : 0;
  g.save(); g.translate(0, -14); g.rotate(lean); g.scale(1 / sq * 0.98, sq);
  // back snake arm
  const reach = lash ? 70 : lashPrep ? -6 : dash ? 30 : 10, open = lash || dash ? 1 : 0.2 + 0.2 * Math.sin(e.t * 5);
  const wig = Math.sin(e.t * 8) * 6;
  drawSnakeArm(g, -14, -30, -30, -54 + wig, -8 + reach * 0.6, -58 + wig - (lash ? -26 : 0), 8, open, e.t + 1);
  // body: a heap of puffs
  popPuffs(g, [[-14, -18, 13], [12, -18, 13], [0, -12, 14], [-16, -36, 13], [14, -36, 13], [0, -30, 16], [-8, -50, 12], [9, -49, 12]]);
  for (const [x, y, a] of [[-20, -26, 0.4], [18, -44, -0.6], [-4, -6, 0.1]]) { ell(g, x, y, 4.5, 2.6, a); vInk(g, PC.hull, PC.ink, 1.4); } // golden hulls
  brush(g, -14, -50, -2, -54, 3, PC.butter, 0.7); brush(g, 10, -14, 18, -10, 3, PC.butter, 0.6); // butter drips
  // angry face: big white eyes, dark pupils, heavy brows
  for (const [x, d] of [[-6, 1], [9, -1]]) {
    ell(g, x, -33, 5.5, 6.5); vInk(g, "#ffffff", PC.ink, 1.8);
    circle(g, x + 1.5, -31.5, 2.8); g.fillStyle = PC.ink; g.fill();
    g.strokeStyle = PC.ink; g.lineWidth = 3.2; g.lineCap = "round"; g.beginPath(); g.moveTo(x - 6, -42 - d * 3); g.lineTo(x + 6, -42 + d * 3); g.stroke();
  }
  g.beginPath(); g.moveTo(-8, -22); g.quadraticCurveTo(2, dash || lash ? -12 : -17, 13, -23); g.quadraticCurveTo(2, -20, -8, -22); g.closePath(); vInk(g, '#7A1F3A', PC.ink, 1.8);
  for (const tx of [-3, 3, 9]) { g.beginPath(); g.moveTo(tx - 1.6, -21.5); g.lineTo(tx, -18); g.lineTo(tx + 1.6, -21.5); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); }
  // front snake arm
  drawSnakeArm(g, 16, -28, 32, -40 - wig, 24 + reach, -30 + wig + (lash ? 12 : 0), 9, open, e.t);
  g.restore();
  if (dash) for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(255,210,63,0.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-30 - i * 8, -50 + i * 16); g.lineTo(-52 - i * 10, -50 + i * 16); g.stroke(); }
  g.restore();
}

// ---- COTTON CANDY CLOUD (Claude's design): a grumpy pink-and-blue cotton-candy puff on a paper cone; drops sticky goo ----
const CC = { pink: '#FF9ACB', pinkD: '#E0609E', blue: '#9AD8FF', blueD: '#5AA6E0', cone: '#FFF1D6', coneS: '#E05F7A', ink: '#3A1B3A' };
function drawCandyCloud(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h / 2);
  if (e.dead) g.rotate(e.rot);
  if (e.flash > 0) hitFlash(g);
  g.scale(e.dir, 1);
  const shake = e.mode === 'shake' ? Math.sin(e.t * 60) * 2.5 : 0;
  g.translate(shake, 0);
  // paper cone sticking out of the top, tilted
  g.save(); g.translate(8, -18); g.rotate(0.35 + Math.sin(e.t * 2) * 0.05);
  g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.lineTo(0, -30); g.closePath(); vInk(g, CC.cone, CC.ink, 2.2);
  g.save(); g.clip(); g.strokeStyle = CC.coneS; g.lineWidth = 3; for (let k = -30; k < 0; k += 8) { g.beginPath(); g.moveTo(-10, k); g.lineTo(10, k + 8); g.stroke(); } g.restore();
  g.restore();
  // fluffy body: pink and blue puffs
  const bob = Math.sin(e.t * 3);
  const puffs = [[-22, 4, 13, 0], [-8, -6, 16, 1], [10, -8, 15, 0], [24, 2, 13, 1], [10, 10, 14, 0], [-10, 10, 14, 1], [0, 0, 16, 0]];
  for (const [x, y, r, b] of puffs) { circle(g, x, y + (b ? bob : -bob) * 1.5, r + 2); g.fillStyle = CC.ink; g.fill(); }
  for (const [x, y, r, b] of puffs) {
    const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.4, 1, x, y, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, b ? CC.blue : CC.pink); gr.addColorStop(1, b ? CC.blueD : CC.pinkD);
    circle(g, x, y + (b ? bob : -bob) * 1.5, r); g.fillStyle = gr; g.fill();
  }
  for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(-14 + i * 6, -2 + (i % 2) * 6, 5, 0.4, 2.2); g.stroke(); } // wispy strands
  // grumpy face
  for (const [x, d] of [[-8, 1], [8, -1]]) {
    g.beginPath(); g.moveTo(x - 5, -4 - d * 2); g.lineTo(x + 5, -4 + d * 2); g.lineTo(x + d, 2); g.closePath(); g.fillStyle = CC.ink; g.fill();
  }
  ell(g, 0, 9, e.mode === 'shake' ? 5 : 4, e.mode === 'shake' ? 4 : 1.6); g.fillStyle = CC.ink; g.fill();
  ell(g, -15, 5, 4, 2.2); ell(g, 15, 5, 4, 2.2); g.fillStyle = 'rgba(255,80,140,0.55)'; g.fill();
  if (e.mode === 'shake') { circle(g, 0, 20, 5 + (0.45 - e.modeT) * 10); g.fillStyle = '#FF6FB5'; g.fill(); g.strokeStyle = CC.ink; g.lineWidth = 2; g.stroke(); } // goo forming
  g.restore();
}

// ---- SNAKE VEVEMOREA (the user's boss for Stage 8): a giant TWO-HEADED COBRA coiled in the big top ----
// Moves:  COIL DASH    coils low and slithers across the floor — jump over! She slams the wall and is DIZZY (strike!)
//         TWIN STRIKE  the LOW head strikes along the floor (jump it), then the HIGH head strikes above (stay down!)
//         VENOM RAIN   both heads spit venom up into the air; it rains down across the arena
// Enraged: faster dash with an extra bounce, longer strikes, more venom.
const VV = { body: '#2FA05A', bodyD: '#1B6B3A', band: '#F2C230', belly: '#F4E7A0', hood: '#3BB86A', hoodIn: '#F4E7A0', mark: '#14341F', eye: '#FFE14D', ink: '#0E1F14', mouth: '#B0153A' };
function vvWalk(b) { b.state = 'walk'; b.t = b.enraged ? 1.2 : 1.8; }
function vvPick(b) {
  const babies = G.enemies.filter(e => e.type === 'babysnake' && !e.dead).length;
  const opts = ['dash', 'strike', 'rain', ...(babies < 3 ? ['nest', 'nest'] : [])].filter(o => o !== b.last);
  const o = opts[Math.floor(Math.random() * opts.length)]; b.last = o;
  if (o === 'dash') { b.state = 'dashPrep'; b.t = b.enraged ? 0.65 : 0.85; b.vx = 0; SFX.growl(); addText(b.x + b.w / 2, b.y - 20, 'COIL DASH!', '#6BCB3C'); }
  if (o === 'strike') { b.state = 'strikePrep'; b.t = 0.7; b.vx = 0; b.lowR = 0; b.highR = 0; b.lowHit = false; b.highHit = false; tone(300, 700, 0.5, 'sawtooth', 0.04); addText(b.x + b.w / 2, b.y - 20, 'TWIN STRIKE!', '#FFE14D'); }
  if (o === 'nest') { b.state = 'nestPrep'; b.t = 0.8; b.vx = 0; addText(b.x + b.w / 2, b.y - 20, 'SNAKE NEST!', '#9AFF6A'); tone(200, 400, 0.6, 'triangle', 0.04); }
  if (o === 'rain') { b.state = 'rainPrep'; b.t = 0.7; b.vx = 0; G.banner = { text: 'VENOM RAIN!', sub: 'Watch the sky!', t: 1.1, max: 1.1 }; }
}
function vvStrikeBoxes(b) { // [low head, high head] — they strike the way she faces
  const floor = 13 * TS, f = b.facing || 1, edge = b.x + b.w / 2 + f * (b.w / 2 - 20);
  const box = (r, y, h) => ({ x: f > 0 ? edge : edge - r, y, w: r, h });
  return [box(b.lowR, floor - 46, 40), box(b.highR, floor - 178, 54)];
}
function updateVevemorea(b, dt) {
  const p = G.player, pc = p.x + p.w / 2, bc = b.x + b.w / 2, p2 = b.enraged, floor = 13 * TS;
  b.t -= dt;
  if (b.enraged && !b.axo2 && b.state !== 'dead') { b.axo2 = true; vvAxolotl(b); } // a second axolotl when she's enraged
  switch (b.state) {
    case 'intro': if (b.t <= 0) { vvWalk(b); vvAxolotl(b); } break; // an axolotl helper leaps in
    case 'walk':
      b.facing = Math.sign(pc - bc) || b.facing;
      b.vx = Math.abs(pc - bc) > 200 ? b.facing * (p2 ? 130 : 95) : Math.abs(pc - bc) < 120 ? -b.facing * 60 : 0;
      if (b.t <= 0) vvPick(b);
      break;
    case 'dashPrep': b.vx = 0; b.facing = Math.sign(pc - bc) || b.facing;
      if (b.t <= 0) { b.state = 'dash'; b.bounces = p2 ? 2 : 1; b.vx = b.facing * (p2 ? 760 : 640); tone(200, 800, 0.3, 'sawtooth', 0.05); }
      break;
    case 'dash':
      if (Math.random() < 0.7) dust(bc - Math.sign(b.vx) * 70, floor, 1);
      break;
    case 'stunned': b.vx = approach(b.vx, 0, 1400 * dt); if (b.t <= 0) { b.state = 'recover'; b.t = 0.5; } break;
    case 'recover': b.vx = 0; if (b.t <= 0) vvWalk(b); break;
    case 'strikePrep': b.vx = 0; b.facing = Math.sign(pc - bc) || b.facing; if (b.t <= 0) { b.state = 'strike'; b.t = 0; } break;
    case 'strike': { // low head 0–0.5 s, high head 0.95–1.45 s
      b.vx = 0; b.t += 2 * dt; const s = b.t, max = p2 ? 360 : 290;
      b.lowR = s < 0.3 ? approach(b.lowR, max, 1800 * dt) : approach(b.lowR, 0, 1400 * dt);
      b.highR = s > 0.95 && s < 1.25 ? approach(b.highR, max, 1800 * dt) : approach(b.highR, 0, 1400 * dt);
      if (Math.abs(s - 0.02) < dt) { tone(900, 200, 0.25, 'sawtooth', 0.05); G.shake = Math.max(G.shake, 4); }
      if (s > 0.95 && s - dt <= 0.95) { tone(1200, 300, 0.25, 'sawtooth', 0.05); addText(bc, b.y - 30, 'HIGH!', '#FFE14D'); }
      const [lo, hi] = vvStrikeBoxes(b);
      if (G.state === 'play' && !b.lowHit && b.lowR > 20 && overlap(lo, p)) { if (hurtPlayer(1, bc)) b.lowHit = true; }
      if (G.state === 'play' && !b.highHit && b.highR > 20 && overlap(hi, p)) { if (hurtPlayer(1, bc)) b.highHit = true; }
      if (s > 1.6) { b.lowR = 0; b.highR = 0; vvWalk(b); }
      break; }
    case 'rainPrep': b.vx = 0;
      if (b.t <= 0) {
        const n = p2 ? 9 : 6;
        for (let i = 0; i < n; i++) {
          const tx = i === 0 ? clamp(pc, G.arena.l + TS * 1.5, G.arena.r - TS * 1.5) : R(G.arena.l + TS * 1.5, G.arena.r - TS * 1.5);
          const y0 = b.y + 20, vy = -R(900, 1150), tUp = -vy / 1400, tDown = Math.sqrt(2 * Math.max(10, floor - y0 + vy * vy / 2800) / 1400);
          G.projs.push({ type: 'kernel', venom: true, x: bc + (i % 2 ? 30 : -30), y: y0, vx: (tx - bc) / (tUp + tDown), vy, g: 1400, r: 12, rot: 0, t: 0 });
        }
        G.shake = Math.max(G.shake, 6); tone(400, 1200, 0.25, 'square', 0.05); burst(bc, b.y + 20, 14, '#9AFF6A'); addText(bc, b.y - 30, 'HSSSSS!', '#9AFF6A');
        b.state = 'cast'; b.t = 1.4;
      } break;
    case 'nestPrep': b.vx = 0; if (b.t <= 0) { vvRelease(b); b.state = 'cast'; b.t = 1.0; } break;
    case 'cast': b.vx = 0; if (b.t <= 0) vvWalk(b); break;
    case 'dead': b.vx = 0;
      if (Math.random() < 0.35) { burst(b.x + R(0, b.w), b.y + R(0, b.h), 10, Math.random() < 0.5 ? '#6BCB3C' : '#F2C230'); G.shake = Math.max(G.shake, 4); }
      if (b.t <= 0) bossVanish(b); break;
  }
  b.vy = Math.min(b.vy + GRAV * dt, 1400);
  const r = moveBody(b, b.vx * dt, b.vy * dt, false);
  if (r.hitY) b.vy = 0;
  if (b.state === 'dash' && r.hitX) { // slammed into the arena wall
    G.shake = Math.max(G.shake, 12); SFX.crash(); burst(b.vx > 0 ? b.x + b.w : b.x, b.y + b.h - 40, 16, '#9AFF6A');
    b.bounces--;
    if (b.bounces > 0) { b.vx = -b.vx; b.facing = Math.sign(b.vx); }
    else { b.vx = -Math.sign(b.vx) * 200; b.vy = -300; b.state = 'stunned'; b.t = p2 ? 1.8 : 2.3; addText(bc, b.y - 20, 'DIZZY!', '#ffe14d'); }
  } else if (b.state === 'dash') b.vx = Math.sign(b.vx) * (p2 ? 760 : 640);
}
function cobraHead(g, x, y, ang, open, t, dizzy, hood = 1, size = 1) { // a cobra head with its hood, facing +x
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(size, size);
  // hood: a wide leaf shape behind the head, with the spectacle mark
  g.save(); g.scale(hood, 1);
  g.beginPath(); g.moveTo(-10, 38); g.bezierCurveTo(-50, 20, -44, -44, -6, -40); g.bezierCurveTo(14, -36, 14, 20, 4, 38); g.closePath();
  const hg = g.createLinearGradient(-40, 0, 10, 0); hg.addColorStop(0, VV.bodyD); hg.addColorStop(1, VV.hood); vInk(g, hg, VV.ink, 3);
  g.beginPath(); g.moveTo(-8, 30); g.bezierCurveTo(-32, 16, -30, -26, -8, -28); g.bezierCurveTo(2, -24, 4, 14, 0, 30); g.closePath(); g.fillStyle = VV.hoodIn; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1;
  g.restore();
  // jaw + mouth
  const o = dizzy ? 0.2 : 0.2 + open * 0.8;
  g.save(); g.rotate(o * 0.45);
  g.beginPath(); g.moveTo(-4, 4); g.quadraticCurveTo(14, 14, 30, 6); g.lineTo(-2, 2); g.closePath(); vInk(g, VV.belly, VV.ink, 2.2);
  g.restore();
  if (open > 0.2 && !dizzy) {
    g.beginPath(); g.moveTo(-2, 2); g.lineTo(30, -o * 10); g.lineTo(30, o * 10); g.closePath(); g.fillStyle = VV.mouth; g.fill();
    const tw = Math.sin(t * 30) * 3;
    g.strokeStyle = '#FF3B6B'; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(6, 0); g.lineTo(36 + open * 8, tw); g.moveTo(36 + open * 8, tw); g.lineTo(43 + open * 8, tw - 5); g.moveTo(36 + open * 8, tw); g.lineTo(43 + open * 8, tw + 5); g.stroke();
  }
  // head top
  g.save(); g.rotate(-o * 0.4);
  g.beginPath(); g.moveTo(-10, 8); g.quadraticCurveTo(-12, -16, 8, -16); g.quadraticCurveTo(28, -14, 32, 0); g.lineTo(-2, 4); g.closePath();
  const sg = g.createLinearGradient(0, -16, 0, 6); sg.addColorStop(0, VV.hood); sg.addColorStop(1, VV.bodyD); vInk(g, sg, VV.ink, 2.8);
  for (const fx of [22, 27]) { g.beginPath(); g.moveTo(fx - 2, 0); g.lineTo(fx, 8); g.lineTo(fx + 2, 0); g.closePath(); g.fillStyle = '#FFF8E6'; g.fill(); g.strokeStyle = VV.ink; g.lineWidth = 1; g.stroke(); }
  if (dizzy) { g.strokeStyle = VV.ink; g.lineWidth = 2.6; g.beginPath(); g.moveTo(6, -12); g.lineTo(14, -4); g.moveTo(14, -12); g.lineTo(6, -4); g.stroke(); }
  else {
    ell(g, 10, -8, 6, 4.5, -0.2); vInk(g, VV.eye, VV.ink, 1.8);
    ell(g, 11, -8, 1.4, 4, 0); g.fillStyle = VV.ink; g.fill(); // slit pupil
    g.strokeStyle = VV.ink; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(2, -16); g.lineTo(18, -11); g.stroke(); // angry brow
  }
  circle(g, 27, -6, 1.3); g.fillStyle = VV.ink; g.fill(); // nostril
  g.restore();
  g.restore();
}
function cobraNeck(g, x0, y0, cx, cy, x1, y1, w) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1);
  g.strokeStyle = VV.ink; g.lineWidth = w + 6; g.stroke();
  g.strokeStyle = VV.body; g.lineWidth = w; g.stroke();
  g.lineCap = 'butt'; g.setLineDash([5, 17]); g.strokeStyle = VV.band; g.lineWidth = w; g.stroke(); g.setLineDash([]); g.lineCap = 'round';
  g.strokeStyle = VV.hood; g.globalAlpha = 0.6; g.lineWidth = w * 0.3; g.stroke(); g.globalAlpha = 1;
}
function drawVevemorea(g, b) {
  const st = b.state, t = b.anim, dizzy = st === 'stunned';
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h);
  if (b.flash > 0) hitFlash(g);
  if (st === 'dead') { g.translate(R(-4, 4), 0); g.globalAlpha = 0.4 + 0.6 * clamp(b.t / 2.4, 0, 1); }
  g.scale(b.facing || 1, 1);
  const shakeX = st === 'dashPrep' || st === 'rainPrep' ? Math.sin(t * 50) * 3 : 0;
  g.translate(shakeX, 0);
  if (st === 'dash') g.scale(1.15, 0.55); // coiled low and slithering (her hitbox is only 120 tall then)
  // coils: three stacked rings of body
  for (const [y, rx, ry] of [[-22, 84, 24], [-52, 70, 22], [-78, 54, 18]]) {
    ell(g, 0, y, rx, ry); const cg = g.createLinearGradient(0, y - ry, 0, y + ry); cg.addColorStop(0, VV.hood); cg.addColorStop(1, VV.bodyD); vInk(g, cg, VV.ink, 3.2);
    g.save(); ell(g, 0, y, rx, ry); g.clip(); g.strokeStyle = VV.band; g.lineWidth = 6;
    for (let k = -4; k <= 4; k++) { g.beginPath(); g.moveTo(k * rx / 4.2 + Math.sin(t * 2) * 4, y - ry); g.lineTo(k * rx / 4.2 + 8 + Math.sin(t * 2) * 4, y + ry); g.stroke(); }
    ell(g, 0, y + ry * 0.55, rx * 0.8, ry * 0.35); g.fillStyle = 'rgba(244,231,160,0.5)'; g.fill();
    g.restore();
  }
  // tail tip with a rattle-like carnival bell
  cobraNeck(g, -80, -16, -120, -10, -128, -40, 12);
  circle(g, -128, -46, 7); vInk(g, VV.band, VV.ink, 2);
  // the two necks split from the top coil
  const sw = Math.sin(t * 2.4) * 8, sw2 = Math.sin(t * 2.4 + 1.6) * 8;
  const strikeT = st === 'strike' ? 1 : 0;
  // LOW head (back): during a strike it shoots out along the floor
  let lx, ly, la, lopen = 0.4 + 0.3 * Math.sin(t * 5);
  if (dizzy) { lx = 70; ly = -16; la = 0.5; }
  else if (st === 'strike' && b.lowR > 4) { lx = b.w / 2 - 20 + b.lowR - 30; ly = -26; la = 0; lopen = 1; }
  else if (st === 'strikePrep') { lx = -64; ly = -140; la = -0.5; lopen = 1; }
  else if (st === 'dash') { lx = 90; ly = -60; la = 0.1; lopen = 1; }
  else { lx = -40 + sw2 * 0.5; ly = -132 + sw2; la = 0.15; }
  cobraNeck(g, -14, -88, lx * 0.2 - 30, (ly - 88) / 2 + (st === 'strike' ? 40 : -10), lx - 10, ly + 6, 28);
  cobraHead(g, lx, ly, la, lopen, t + 1, dizzy, st === 'strikePrep' ? 1.25 : 1, 1.6);
  // HIGH head (front)
  let hx, hy, ha, hopen = 0.4 + 0.3 * Math.sin(t * 5 + 1);
  if (dizzy) { hx = 30; hy = -14; ha = 0.9; }
  else if (st === 'strike' && b.highR > 4) { hx = b.w / 2 - 20 + b.highR - 30; hy = -150; ha = 0; hopen = 1; }
  else if (st === 'strikePrep' || (st === 'strike' && strikeT)) { hx = 30; hy = -226; ha = -0.3; hopen = 0.9; }
  else if (st === 'rainPrep') { hx = 40; hy = -210; ha = -1.0; hopen = 1; }
  else if (st === 'dash') { hx = 110; hy = -90; ha = 0.1; hopen = 1; }
  else { hx = 62 + sw * 0.6; hy = -204 + sw; ha = 0.05; }
  cobraNeck(g, 8, -88, hx * 0.3 + 10, (hy - 88) / 2 - 10, hx - 10, hy + 6, 30);
  cobraHead(g, hx, hy, ha, hopen, t, dizzy, st === 'strikePrep' || st === 'rainPrep' ? 1.25 : 1, 1.6);
  if (st === 'nestPrep') for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.09; circle(g, Math.cos(a) * 50, -60 + Math.sin(a) * 12, 5); g.fillStyle = '#9AFF6A'; g.fill(); } // the nest stirs
  if (st === 'rainPrep') { // the low head also looks up to spit
    g.save(); g.globalAlpha = 0.85; for (let i = 0; i < 3; i++) { circle(g, 60 + i * 6, -240 - i * 10 - (t * 60 % 20), 4); g.fillStyle = '#9AFF6A'; g.fill(); } g.restore();
  }
  if (dizzy) for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; star(g, 40 + Math.cos(a) * 40, -70 + Math.sin(a) * 10, 8); inked(g, '#ffe14d', 2.5); }
  g.restore();
}
// ---- LITTLE VEVEMOREA: baby two-headed cobras the boss releases. They slither after you and hop-bite; one stomp beats them ----
function vvRelease(b) { // called when her SNAKE NEST move fires
  const alive = G.enemies.filter(e => e.type === 'babysnake' && !e.dead).length, n = Math.min(b.enraged ? 3 : 2, 4 - alive);
  for (let i = 0; i < n; i++) {
    const e = makeEnemy('babysnake', b.x + b.w / 2 + (i - (n - 1) / 2) * 50, b.y + b.h - 60);
    e.active = true; e.summoned = true; e.vy = -R(500, 700); e.hopVx = R(-160, 160); e.mode = 'pop'; e.dir = Math.sign(G.player.x - b.x) || 1;
    G.enemies.push(e);
  }
  burst(b.x + b.w / 2, b.y + b.h - 80, 16, '#6BCB3C'); tone(500, 900, 0.3, 'triangle', 0.05);
}
function updateBabySnake(e, dt, dxP, playing, onScreen) {
  let vx = 0;
  if (e.mode === 'pop') { vx = e.hopVx; if (e.onGround && e.vy >= 0) e.mode = 'idle'; }
  else if (e.mode === 'idle') {
    e.dir = Math.sign(dxP) || e.dir; vx = e.dir * 115;
    if (playing && onScreen && e.cd <= 0 && e.onGround && Math.abs(dxP) < 170) { e.mode = 'hop'; e.vy = -460; e.hopVx = e.dir * 280; e.onGround = false; tone(700, 1100, 0.08, 'sine', 0.03); }
  } else if (e.mode === 'hop') { vx = e.hopVx; if (e.onGround && e.vy >= 0) { e.mode = 'idle'; e.cd = R(1.0, 1.6); } }
  else e.mode = 'idle';
  const r = groundMove(e, vx, dt, false);
  if (r.hitX && e.mode === 'idle') e.dir *= -1;
}
function drawBabySnake(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 16);
  const t = e.t, sl = Math.sin(t * 12);
  // little coil
  ell(g, -4, -8, 18, 8); vInk(g, VV.body, VV.ink, 2.2);
  g.save(); ell(g, -4, -8, 18, 8); g.clip(); g.strokeStyle = VV.band; g.lineWidth = 3; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(k * 6 + sl * 2, -16); g.lineTo(k * 6 + 3 + sl * 2, 0); g.stroke(); } g.restore();
  cobraNeck(g, -18, -8, -28, -6 + sl * 3, -30, -16, 5);
  // two little necks and heads
  const hop = e.mode === 'hop';
  cobraNeck(g, -4, -12, -6, -22, 0 + sl * 2, -30, 7);
  cobraNeck(g, 4, -12, 10, -22, 12 - sl * 2, -24, 7);
  g.save(); g.translate(0 + sl * 2, -32); g.scale(0.36, 0.36); cobraHead(g, 0, 0, hop ? 0.3 : -0.1, hop ? 1 : 0.4 + 0.3 * sl, t, false); g.restore();
  g.save(); g.translate(13 - sl * 2, -26); g.scale(0.36, 0.36); cobraHead(g, 0, 0, hop ? 0.4 : 0.05, hop ? 1 : 0.4 - 0.3 * sl, t + 1, false); g.restore();
  g.restore();
}

function updateKernel(o, dt, p) { // a hot kernel flies up, falls, and pops on the floor
  o.t += dt; o.vy = Math.min(o.vy + o.g * dt, 1300); o.x += o.vx * dt; o.y += o.vy * dt; o.rot += dt * 8;
  const box = { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
  if (G.state === 'play' && overlap(box, p)) { hurtPlayer(1, o.x, o.fly); o.dead = true; burst(o.x, o.y, 8, '#FFF8E8'); return; }
  if (o.vy > 0 && (touchSolid(box.x + 3, box.y + 3, box.w - 6, box.h - 6) || o.y > LH * TS + 50)) {
    o.dead = true; burst(o.x, o.y, 10, '#FFF8E8'); burst(o.x, o.y, 4, '#FFD23F');
    if (Math.abs(o.x - (G.cam.x + W / 2)) < W) tone(1200, 1800, 0.05, 'square', 0.025);
  }
}
function drawKernel(g, o) {
  g.save(); g.translate(o.x, o.y);
  if (o.venom) { // Snake Vevemorea's venom glob
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 20); gl.addColorStop(0, 'rgba(154,255,106,0.6)'); gl.addColorStop(1, 'rgba(60,200,80,0)');
    g.fillStyle = gl; circle(g, 0, 0, 20); g.fill(); g.rotate(Math.atan2(o.vy, o.vx) - Math.PI / 2);
    g.beginPath(); g.moveTo(0, -16); g.quadraticCurveTo(10, -2, 9, 4); g.quadraticCurveTo(6, 12, 0, 12); g.quadraticCurveTo(-6, 12, -9, 4); g.quadraticCurveTo(-10, -2, 0, -16); g.closePath();
    vInk(g, '#7BE04A', '#0E1F14', 2.2); ell(g, -3, 2, 2.5, 4, 0.3); g.fillStyle = '#E8FFD0'; g.fill(); g.restore(); return;
  }
  const gl = g.createRadialGradient(0, 0, 1, 0, 0, 22); gl.addColorStop(0, 'rgba(255,210,63,0.55)'); gl.addColorStop(1, 'rgba(255,160,40,0)');
  g.fillStyle = gl; circle(g, 0, 0, 22); g.fill();
  g.rotate(o.rot);
  for (const [x, y, r] of [[-5, -2, 7], [5, -3, 6.5], [0, 5, 7]]) { circle(g, x, y, r); g.fillStyle = PC.puff; g.fill(); g.strokeStyle = PC.ink; g.lineWidth = 2; g.stroke(); }
  ell(g, 1, 1, 4, 2.2, 0.4); g.fillStyle = PC.hull; g.fill();
  g.restore();
}
// ---- HEDGEHOG (the user's idea): a little carnival hedgehog with a red bow tie. It curls into a spiky ball and DASHES (rolls) at you.
//      While it's curled, its spikes hurt if you stomp it — hit it after it stops and uncurls (it's dizzy for a moment).
const HH = { spike: '#6B4A2E', spikeL: '#9A7048', spikeD: '#3E2A18', face: '#F2DDB8', belly: '#FFF1D6', nose: '#1E120A', bow: '#E5463A', ink: '#1E120A' };
function updateHedgehog(e, dt, dxP, dyP, playing, onScreen, cx) {
  let vx = 0; const near = playing && onScreen && Math.abs(dyP) < 110;
  if (e.mode === 'idle') {
    if (near && Math.abs(dxP) < 460) e.dir = Math.sign(dxP) || e.dir;
    else if (e.onGround && edgeAheadDir(e, e.dir)) e.dir *= -1;
    vx = e.dir * 55;
    if (near && e.cd <= 0 && e.onGround && Math.abs(dxP) < 420) { e.mode = 'curl'; e.modeT = 0.45; tone(300, 600, 0.12, 'triangle', 0.035); }
  } else if (e.mode === 'curl') { e.rot += dt * 10 * e.dir; if (e.modeT <= 0) { e.mode = 'roll'; e.modeT = 1.0; tone(500, 1300, 0.15, 'sawtooth', 0.035); } }
  else if (e.mode === 'roll') {
    vx = e.dir * 560; e.rot += dt * 22 * e.dir;
    if (Math.random() < 0.6) dust(cx - e.dir * 14, e.y + e.h, 1);
    if (e.modeT <= 0) { e.mode = 'dizzy'; e.modeT = 0.8; }
  } else if (e.mode === 'dizzy') { e.rot = approach(e.rot % (Math.PI * 2), 0, 8 * dt); if (e.modeT <= 0) { e.mode = 'idle'; e.cd = R(1.2, 1.9); e.rot = 0; } }
  else e.mode = 'idle';
  const r = groundMove(e, vx, dt, e.mode !== 'roll');
  if (r.hitX) { if (e.mode === 'roll') { e.dir *= -1; tone(200, 120, 0.06, 'square', 0.04); } else if (e.mode === 'idle') e.dir *= -1; }
  if (e.mode === 'roll' && e.onGround && edgeAheadDir(e, e.dir)) e.dir *= -1; // rolls back from ledges instead of falling
}
// ---- CRAGGLE (Stage 9, the user's idea of a rock villain; Claude's original design): a walking blue boulder
//      with crystals on its back and two big rock fists. Up close it SLAMS the ground (crystal shockwaves both ways);
//      further away it LOBS pebbles at you in an arc. Stomp it or dash into it when its fists are down.
const CR = { rock: '#5d7896', rockL: '#8fa8c4', rockD: '#33475f', crys: '#7fe8ff', crysD: '#2a7ee8', eye: '#BFF4FF', ink: '#0e1726' };
function updateCraggle(e, dt, dxP, dyP, playing, onScreen, cx) {
  let vx = 0; const near = playing && onScreen && Math.abs(dyP) < 170 && Math.abs(dxP) < 480;
  if (e.mode === 'idle') {
    if (near) e.dir = Math.sign(dxP) || e.dir; else if (e.onGround && edgeAheadDir(e, e.dir)) e.dir *= -1;
    vx = e.dir * (near ? 34 : 40);
    if (near && e.cd <= 0 && e.onGround) {
      if (Math.abs(dxP) < 210) { e.mode = 'slamPrep'; e.modeT = 0.6; tone(140, 260, 0.2, 'triangle', 0.04); }
      else { e.mode = 'throwPrep'; e.modeT = 0.5; }
    }
  } else if (e.mode === 'slamPrep') { if (e.modeT <= 0) {
      e.mode = 'slam'; e.modeT = 0.45; e.cd = R(2.2, 3.0); G.shake = Math.max(G.shake, 7); SFX.crash(); dust(cx, e.y + e.h, 10);
      for (const d of [-1, 1]) G.projs.push({ type: 'wave', style: 'frost', x: cx + d * 34 - 15, y: e.y + e.h - 34, w: 30, h: 34, vx: d * 290, life: 1.2, t: 0 });
    } }
  else if (e.mode === 'throwPrep') { if (e.modeT <= 0) {
      e.mode = 'throw'; e.modeT = 0.35; e.cd = R(1.8, 2.6); tone(300, 160, 0.12, 'square', 0.04);
      const tt = clamp(Math.abs(dxP) / 380, 0.7, 1.3); // time in the air, so the pebble lands near you
      G.projs.push({ type: 'eshot', style: 'pebble', x: cx + e.dir * 22, y: e.y + 6, vx: dxP / tt, vy: dyP / tt - 0.5 * 900 * tt, grav: 900, r: 10, life: 3, t: 0 });
    } }
  else if (e.mode === 'slam' || e.mode === 'throw') { if (e.modeT <= 0) e.mode = 'idle'; }
  else e.mode = 'idle';
  const r = groundMove(e, vx, dt, true);
  if (r.hitX && e.mode === 'idle') e.dir *= -1;
}
function drawCraggle(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 24);
  const m = e.mode, step = m === 'idle' ? Math.sin(e.t * 9) : 0;
  const up = m === 'slamPrep' ? Math.min(1, (0.6 - e.modeT) / 0.4) : m === 'throwPrep' ? 0.6 : 0, down = m === 'slam' ? 1 : 0;
  const bob = Math.abs(step) * -2 + (down ? 5 : 0) + (m === 'slamPrep' ? -4 * up : 0);
  for (const [x, k] of [[-12, step], [12, -step]]) { rrect(g, x - 8 + k * 2, -12, 16, 12, 4); vInk(g, CR.rockD, CR.ink, 2.2); } // stubby legs
  g.translate(0, bob);
  // crystals on the back
  for (const [x, h, a] of [[-14, 26, -0.45], [-4, 34, -0.15], [8, 24, 0.25], [17, 16, 0.55]]) {
    g.save(); g.translate(x, -48); g.rotate(a);
    g.beginPath(); g.moveTo(-6, 4); g.lineTo(-5, -h * 0.75); g.lineTo(0, -h); g.lineTo(5, -h * 0.75); g.lineTo(6, 4); g.closePath();
    const cg = g.createLinearGradient(-6, 0, 6, 0); cg.addColorStop(0, CR.crysD); cg.addColorStop(0.5, CR.crys); cg.addColorStop(1, CR.crysD); vInk(g, cg, CR.ink, 2);
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-2, -2); g.lineTo(-1.5, -h * 0.6); g.stroke(); g.restore();
  }
  // boulder body: lumpy, chipped rock
  g.beginPath(); g.moveTo(-26, -14); g.lineTo(-30, -32); g.lineTo(-22, -50); g.lineTo(-6, -58); g.lineTo(12, -56); g.lineTo(26, -46); g.lineTo(30, -28); g.lineTo(24, -12); g.lineTo(6, -8); g.lineTo(-14, -9); g.closePath();
  const bg = g.createRadialGradient(-8, -44, 4, 0, -32, 36); bg.addColorStop(0, CR.rockL); bg.addColorStop(0.6, CR.rock); bg.addColorStop(1, CR.rockD); vInk(g, bg, CR.ink, 3);
  g.strokeStyle = 'rgba(14,23,38,0.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-18, -20); g.lineTo(-10, -26); g.lineTo(-12, -34); g.moveTo(16, -18); g.lineTo(10, -24); g.stroke(); // cracks
  for (const [x, y] of [[-20, -40], [18, -36], [4, -16]]) { circle(g, x, y, 2.5); g.fillStyle = 'rgba(14,23,38,0.35)'; g.fill(); }
  // face: one heavy stony brow over two glowing eyes, a square mouth
  const f = e.dir;
  g.save(); g.scale(f, 1);
  rrect(g, -4, -44, 26, 7, 3); vInk(g, CR.rockD, CR.ink, 2);
  for (const x of [3, 15]) { ell(g, x, -34, 4.2, 4.8); g.fillStyle = CR.eye; g.fill(); g.strokeStyle = CR.ink; g.lineWidth = 2; g.stroke(); circle(g, x + 1.2, -33.5, 1.8); g.fillStyle = CR.ink; g.fill(); }
  const open = m === 'slamPrep' || m === 'throwPrep' ? 5 : 2.5;
  rrect(g, 2, -24, 16, open + 2, 2); g.fillStyle = CR.ink; g.fill();
  if (open > 3) { g.fillStyle = '#e8f4ff'; g.fillRect(4, -24, 4, 3); g.fillRect(12, -24, 4, 3); }
  g.restore();
  // fists: raised over its head before a slam, smashed to the floor during it, cocked back before a throw
  for (const side of [-1, 1]) {
    let fx = side * 34, fy = -26;
    if (m === 'slamPrep') { fx = side * (28 - 10 * up); fy = -26 - 44 * up; }
    if (m === 'slam') { fx = side * 36; fy = -6 - bob; }
    if (m === 'throwPrep' && side === -f) { fx = side * 30; fy = -54; }
    if (m === 'throw' && side === f) { fx = side * 44; fy = -40; }
    g.strokeStyle = CR.rockD; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(side * 22, -30); g.lineTo(fx, fy); g.stroke();
    g.strokeStyle = CR.ink; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.moveTo(fx - 11, fy - 7); g.lineTo(fx - 4, fy - 12); g.lineTo(fx + 9, fy - 9); g.lineTo(fx + 12, fy + 3); g.lineTo(fx + 4, fy + 11); g.lineTo(fx - 9, fy + 9); g.closePath();
    const fg = g.createRadialGradient(fx - 3, fy - 4, 1, fx, fy, 13); fg.addColorStop(0, CR.rockL); fg.addColorStop(1, CR.rock); vInk(g, fg, CR.ink, 2.6);
    g.strokeStyle = CR.ink; g.lineWidth = 1.6; g.beginPath(); for (const k of [-3, 2]) { g.moveTo(fx + k, fy - 8); g.lineTo(fx + k + 1, fy - 2); } g.stroke(); // knuckles
  }
  g.restore();
}
function hedgehogSpiky(e) { return e.type === 'hedgehog' && (e.mode === 'roll' || e.mode === 'curl'); }
function drawHedgehog(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 20);
  const ball = e.mode === 'roll' || e.mode === 'curl';
  if (ball) { // a spiky ball, spinning
    g.translate(0, -20); g.rotate(e.rot * e.dir);
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; g.save(); g.rotate(a);
      g.beginPath(); g.moveTo(-6, -14); g.lineTo(0, -28); g.lineTo(6, -14); g.closePath(); vInk(g, k % 2 ? HH.spike : HH.spikeL, HH.ink, 1.8); g.restore(); }
    circle(g, 0, 0, 17); const bg = g.createRadialGradient(-5, -5, 2, 0, 0, 17); bg.addColorStop(0, HH.spikeL); bg.addColorStop(1, HH.spikeD); vInk(g, bg, HH.ink, 2.4);
    g.strokeStyle = HH.ink; g.lineWidth = 2; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, 0, 6 + k * 4, k, k + 1.6); g.stroke(); }
    ell(g, 9, 4, 4, 3); g.fillStyle = HH.face; g.fill(); circle(g, 12, 4, 1.8); g.fillStyle = HH.nose; g.fill(); // a bit of nose peeks out
    g.restore(); return;
  }
  const step = Math.sin(e.t * 12), dizzy = e.mode === 'dizzy';
  for (const [x, k] of [[-10, step], [8, -step]]) { ell(g, x + k * 2, -3, 6, 3.5); vInk(g, HH.face, HH.ink, 1.8); } // little feet
  // spiky back
  for (let k = 0; k < 9; k++) {
    const a = -2.6 + k * 0.28, x0 = Math.cos(a) * 18 - 4, y0 = -20 + Math.sin(a) * 16;
    g.beginPath(); g.moveTo(x0 - 5 * Math.sin(a), y0 + 5 * Math.cos(a)); g.lineTo(Math.cos(a) * 34 - 6, -20 + Math.sin(a) * 30); g.lineTo(x0 + 5 * Math.sin(a), y0 - 5 * Math.cos(a)); g.closePath();
    vInk(g, k % 2 ? HH.spike : HH.spikeL, HH.ink, 1.8);
  }
  ell(g, -4, -18, 20, 15); vInk(g, HH.spike, HH.ink, 2.4);
  // face + belly
  g.beginPath(); g.moveTo(4, -30); g.quadraticCurveTo(26, -26, 28, -14); g.quadraticCurveTo(22, -4, 6, -5); g.quadraticCurveTo(0, -18, 4, -30); g.closePath(); vInk(g, HH.face, HH.ink, 2.2);
  ell(g, -2, -9, 10, 6); g.fillStyle = HH.belly; g.fill();
  circle(g, 28, -15, 3.2); g.fillStyle = HH.nose; g.fill();
  if (dizzy) { g.strokeStyle = HH.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(11, -24); g.lineTo(17, -18); g.moveTo(17, -24); g.lineTo(11, -18); g.stroke();
    for (let i = 0; i < 2; i++) { const a = e.t * 6 + i * 3.14; star(g, 6 + Math.cos(a) * 14, -44 + Math.sin(a) * 4, 5); inked(g, '#ffe14d', 1.8); } }
  else { ell(g, 14, -21, 3, 3.6); vInk(g, '#ffffff', HH.ink, 1.4); circle(g, 15, -20.5, 1.7); g.fillStyle = HH.ink; g.fill();
    g.strokeStyle = HH.ink; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(9, -27); g.lineTo(18, -24); g.stroke(); } // angry brow
  g.beginPath(); g.moveTo(17, -10); g.quadraticCurveTo(21, -8, 24, -11); g.strokeStyle = HH.ink; g.lineWidth = 1.6; g.stroke();
  // red bow tie
  g.beginPath(); g.moveTo(8, -6); g.lineTo(1, -10); g.lineTo(1, -2); g.closePath(); g.moveTo(8, -6); g.lineTo(15, -10); g.lineTo(15, -2); g.closePath(); vInk(g, HH.bow, HH.ink, 1.4);
  circle(g, 8, -6, 2); g.fillStyle = HH.bow; g.fill();
  g.restore();
}

// ---- BERRY MIMIC (the user's idea): hides as a MAGIC BERRY. Come too close and it bursts open into a monster and hops after you!
//      Tell: now and then the "berry" blinks one eye open (a real berry never does). Real berries also sparkle; the mimic doesn't.
function updateMimic(e, dt, dxP, dyP, playing, onScreen, cx) {
  if (e.mode === 'hide' || e.mode === 'idle' && !e.awake) {
    e.mode = 'hide'; e.x = e.x0; e.y = e.y0 + Math.sin(e.t * 3) * 5;
    if (playing && onScreen && Math.hypot(dxP, dyP) < 135) {
      e.mode = 'reveal'; e.modeT = 0.5; e.awake = true; e.vy = -380; e.dir = Math.sign(dxP) || 1;
      addText(cx, e.y - 20, 'SURPRISE!', '#FF5AA8'); tone(200, 900, 0.25, 'sawtooth', 0.05); burst(cx, e.y + e.h / 2, 12, '#FF7AB8'); G.shake = Math.max(G.shake, 4);
    }
    return;
  }
  let vx = 0;
  if (e.mode === 'reveal') { if (e.modeT <= 0) { e.mode = 'idle'; e.hopT = 0.2; } }
  else if (e.mode === 'idle') { // hop after you, then a big chomp lunge when close
    e.dir = Math.sign(dxP) || e.dir; e.hopT -= dt;
    if (e.onGround && e.hopT <= 0) {
      const lunge = playing && e.cd <= 0 && Math.abs(dxP) < 170 && Math.abs(dyP) < 90;
      e.vy = lunge ? -420 : -R(480, 600); e.hopVx = e.dir * (lunge ? 360 : 190); e.onGround = false; e.hopT = R(0.35, 0.6);
      if (lunge) { e.mode = 'chomp'; e.cd = R(1.4, 2.0); tone(300, 120, 0.12, 'square', 0.05); }
    }
    vx = e.onGround ? 0 : e.hopVx;
  } else if (e.mode === 'chomp') { vx = e.hopVx; if (e.onGround && e.vy >= 0) { e.mode = 'idle'; e.hopT = 0.4; dust(cx, e.y + e.h, 3); } }
  else e.mode = 'idle';
  const r = groundMove(e, vx, dt, false);
  if (r.hitX && e.mode === 'idle') e.hopVx = -e.hopVx;
}
function drawMimic(g, e) {
  if (e.mode === 'hide') { // looks just like a magic berry...
    drawBerry(g, { x: e.x + e.w / 2, y: e.y0 + e.h / 2, t: e.t, mimic: true });
    const blink = (e.t % 3.2) < 0.28; // ...except it blinks
    if (blink) { g.save(); g.translate(e.x + e.w / 2, e.y0 + e.h / 2 + Math.sin(e.t * 3) * 5); g.rotate(-0.25);
      ell(g, 2, -2, 5, 4); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#2a0a18'; g.lineWidth = 1.5; g.stroke();
      circle(g, 3, -1.5, 2.2); g.fillStyle = '#2a0a18'; g.fill(); g.restore(); }
    return;
  }
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 24);
  const pop = e.mode === 'reveal' ? 0.6 + 0.4 * clamp(1 - e.modeT / 0.5, 0, 1) : 1;
  const air = !e.onGround, chomp = e.mode === 'chomp', open = chomp ? 1 : 0.45 + 0.25 * Math.sin(e.t * 9);
  g.scale(pop * (air ? 0.92 : 1.06), pop * (air ? 1.08 : 0.94));
  // root legs
  for (const s of [-1, 1]) { g.strokeStyle = '#3E7A1E'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 8, -10); g.quadraticCurveTo(s * 14, -4, s * 16 + (air ? s * 4 : 0), 0); g.stroke(); }
  const body = g.createRadialGradient(-6, -26, 2, 0, -20, 26); body.addColorStop(0, '#FF7AB8'); body.addColorStop(1, '#B0104A');
  // lower jaw
  g.beginPath(); g.moveTo(-22, -20); g.quadraticCurveTo(-20, 0, 0, -2); g.quadraticCurveTo(20, 0, 22, -20); g.closePath(); inked(g, body, 2.6);
  g.beginPath(); g.moveTo(-18, -20); g.quadraticCurveTo(0, -10 + open * 6, 18, -20); g.closePath(); g.fillStyle = '#5A0A2E'; g.fill(); // mouth inside
  ell(g, 2, -14, 8, 3); g.fillStyle = '#A0307A'; g.fill(); // tongue
  for (let k = 0; k < 5; k++) { const x = -14 + k * 7; g.beginPath(); g.moveTo(x - 3, -20); g.lineTo(x, -26 + 0); g.lineTo(x + 3, -20); g.closePath(); g.fillStyle = '#FFF6E0'; g.fill(); } // bottom teeth
  // upper jaw (the top of the "berry"), lifted open
  g.save(); g.translate(-20, -20); g.rotate(-open * 0.55);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-4, -30, 20, -32); g.quadraticCurveTo(44, -30, 42, 0); g.closePath(); inked(g, body, 2.6);
  for (let k = 0; k < 5; k++) { const x = 6 + k * 7.5; g.beginPath(); g.moveTo(x - 3, 0); g.lineTo(x, 7); g.lineTo(x + 3, 0); g.closePath(); g.fillStyle = '#FFF6E0'; g.fill(); } // top fangs
  g.beginPath(); g.moveTo(26, -24); g.bezierCurveTo(22, -28, 14, -24, 17, -19); g.strokeStyle = '#FFE8A8'; g.lineWidth = 2.4; g.lineCap = 'round'; g.stroke(); // the berry swirl
  for (const [x, d] of [[12, 1], [28, -1]]) { ell(g, x, -16, 5, 5.5); g.fillStyle = '#FFE14D'; g.fill(); g.strokeStyle = '#2a0a18'; g.lineWidth = 1.6; g.stroke();
    circle(g, x + 1.5, -15, 2.4); g.fillStyle = '#2a0a18'; g.fill();
    g.lineWidth = 2.6; g.beginPath(); g.moveTo(x - 6, -24 - d * 3); g.lineTo(x + 6, -24 + d * 3); g.stroke(); } // angry eyes
  for (const [lx, a] of [[10, -0.7], [20, -0.1], [30, 0.6]]) { g.save(); g.translate(lx, -30); g.rotate(a); // spiky leaves
    g.beginPath(); g.moveTo(-4, 0); g.lineTo(0, -16); g.lineTo(4, 0); g.closePath(); inked(g, '#6CC23A', 2); g.restore(); }
  g.restore();
  g.restore();
}

// ---- AXOLOTL (the user's idea): Snake Vevemorea's helper. Pink, frilly gills, a big smile gone grumpy.
//      It scurries toward you and DOUBLE JUMPS (a second jump at the top, with a bubble puff) to land on you. Stomp it twice!
//      One leaps into the arena when the fight starts, another when she's enraged. They vanish when she's beaten.
const AX = { body: '#FF9EC4', bodyD: '#E0709A', belly: '#FFD6E6', gill: '#E0507A', gillL: '#FF7AA8', ink: '#3A1424', eye: '#1E0A14' };
function vvAxolotl(b) {
  const fromLeft = b.x + b.w / 2 > (G.arena.l + G.arena.r) / 2;
  const e = makeEnemy('axolotl', fromLeft ? G.arena.l + TS * 2 : G.arena.r - TS * 2, 6 * TS);
  e.active = true; e.summoned = true; e.vy = 0; e.dir = fromLeft ? 1 : -1; e.mode = 'idle'; e.cd = 0.8;
  G.enemies.push(e); burst(e.x + e.w / 2, e.y + e.h / 2, 12, '#FF9EC4');
  addText(e.x + e.w / 2, e.y - 20, 'AXOLOTL!', '#FF9EC4'); tone(700, 1400, 0.2, 'triangle', 0.05);
}
function updateAxolotl(e, dt, dxP, dyP, playing, onScreen, cx) {
  let vx = 0;
  if (e.mode === 'idle') {
    e.dir = Math.sign(dxP) || e.dir; vx = e.onGround ? e.dir * 95 : e.hopVx;
    if (playing && e.cd <= 0 && e.onGround && Math.abs(dxP) < 330) {
      e.mode = 'jump'; e.vy = -640; e.hopVx = e.dir * clamp(Math.abs(dxP) * 0.9, 120, 300); e.onGround = false; e.second = false;
      tone(600, 1000, 0.1, 'sine', 0.04);
    }
  } else if (e.mode === 'jump') {
    vx = e.hopVx;
    if (!e.second && e.vy > -60) { // top of the first jump: jump AGAIN
      e.second = true; e.vy = -580; e.hopVx = (Math.sign(dxP) || e.dir) * clamp(Math.abs(dxP) * 1.1, 100, 320); e.dir = Math.sign(e.hopVx) || e.dir;
      tone(900, 1500, 0.1, 'sine', 0.04);
      for (let i = 0; i < 6; i++) G.parts.push({ x: cx + R(-12, 12), y: e.y + e.h, vx: R(-60, 60), vy: R(20, 90), life: 0.4, max: 0.4, r: R(3, 6), col: '#BFE3FF', grav: -60, grow: 2 });
    }
    if (e.onGround && e.vy >= 0) { e.mode = 'idle'; e.cd = R(1.0, 1.6); dust(cx, e.y + e.h, 3); }
  } else e.mode = 'idle';
  const r = groundMove(e, vx, dt, false);
  if (r.hitX && e.mode === 'idle') e.dir *= -1;
}
function drawAxolotl(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 18);
  const air = !e.onGround, step = Math.sin(e.t * 14), wag = Math.sin(e.t * 6);
  // tail with a fin
  g.beginPath(); g.moveTo(-14, -14); g.quadraticCurveTo(-32, -18 + wag * 4, -44, -22 + wag * 8); g.quadraticCurveTo(-30, -6, -12, -6); g.closePath(); vInk(g, AX.body, AX.ink, 2.2);
  g.beginPath(); g.moveTo(-18, -16); g.quadraticCurveTo(-32, -28 + wag * 4, -44, -22 + wag * 8); g.strokeStyle = AX.gillL; g.lineWidth = 3; g.stroke(); // fin edge
  // legs
  for (const [x, k] of [[-8, step], [10, -step]]) { const ly = air ? -8 : -4; g.beginPath(); g.moveTo(x, -8); g.lineTo(x + (air ? -4 : k * 3), ly + 6); g.strokeStyle = AX.bodyD; g.lineWidth = 5; g.lineCap = 'round'; g.stroke(); }
  // body
  ell(g, 0, -14, 18, 11); const bg = g.createLinearGradient(0, -25, 0, -3); bg.addColorStop(0, AX.body); bg.addColorStop(1, AX.bodyD); vInk(g, bg, AX.ink, 2.4);
  ell(g, 2, -8, 12, 4); g.fillStyle = AX.belly; g.fill();
  for (const x of [-8, 0, 8]) { circle(g, x, -19, 1.6); g.fillStyle = AX.bodyD; g.fill(); } // spots
  // head (big and round)
  g.save(); g.translate(14, -22);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { // frilly gills, three each side
    const a = s * (0.55 + k * 0.42), len = 15 - k * 2, sw = Math.sin(e.t * 5 + k) * 0.1;
    g.save(); g.rotate(a + sw); g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(4, -12 - len * 0.5, 0, -12 - len); g.quadraticCurveTo(-4, -12 - len * 0.5, 0, -12);
    g.strokeStyle = AX.ink; g.lineWidth = 5.5; g.stroke(); g.strokeStyle = k % 2 ? AX.gillL : AX.gill; g.lineWidth = 3.5; g.stroke();
    for (let j = 1; j <= 3; j++) { circle(g, (j % 2 ? 2.5 : -2.5), -12 - len * j / 4, 1.6); g.fillStyle = AX.gillL; g.fill(); } g.restore();
  }
  ell(g, 2, 0, 15, 13); vInk(g, AX.body, AX.ink, 2.4);
  for (const x of [-4, 8]) { circle(g, x, -3, 2.6); g.fillStyle = AX.eye; g.fill(); circle(g, x + 0.8, -4, 0.9); g.fillStyle = '#ffffff'; g.fill(); }
  g.strokeStyle = AX.ink; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(-8, -9); g.lineTo(-1, -7); g.moveTo(12, -9); g.lineTo(5, -7); g.stroke(); // grumpy brows
  g.beginPath(); g.moveTo(-6, 5); g.quadraticCurveTo(2, air ? 10 : 2, 10, 5); g.stroke(); // mouth
  ell(g, -8, 3, 2.8, 1.6); ell(g, 13, 3, 2.8, 1.6); g.fillStyle = 'rgba(255,80,130,0.5)'; g.fill();
  g.restore();
  g.restore();
}

// ---- carnival theme (Stage 8 Night Carnival) ----
function makeSkyCarnival() { // a SCARY night: blood-red moon, torn clouds, bats
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#040208'); gr.addColorStop(0.55, '#1c0612'); gr.addColorStop(1, '#5a0e1c');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  srand(29);
  for (let i = 0; i < 90; i++) { g.globalAlpha = rr(0.15, 0.6) * (1 - i / 120); g.fillStyle = '#ffd8d0'; circle(g, rr(0, W), rr(0, H * 0.5), rr(0.5, 1.3)); g.fill(); }
  g.globalAlpha = 1;
  const mx = 900, my = 170;
  const mg = g.createRadialGradient(mx, my, 40, mx, my, 260); mg.addColorStop(0, 'rgba(255,60,50,0.45)'); mg.addColorStop(1, 'rgba(120,0,20,0)');
  g.fillStyle = mg; g.fillRect(0, 0, W, H);
  circle(g, mx, my, 92); const mm = g.createRadialGradient(mx - 25, my - 25, 10, mx, my, 95); mm.addColorStop(0, '#ff9a7a'); mm.addColorStop(0.6, '#d8303a'); mm.addColorStop(1, '#7a0a1a'); g.fillStyle = mm; g.fill();
  for (const [cx, cy, r] of [[870, 150, 16], [930, 200, 11], [945, 135, 8], [880, 205, 9], [915, 175, 6]]) { circle(g, cx, cy, r); g.fillStyle = 'rgba(90,0,20,0.35)'; g.fill(); }
  for (const [y, x0, len] of [[150, 760, 300], [195, 820, 260], [120, 980, 180]]) { // thin torn clouds across the moon
    g.fillStyle = 'rgba(10,2,8,0.75)'; g.beginPath(); g.moveTo(x0, y); for (let x = 0; x <= len; x += 20) g.lineTo(x0 + x, y + Math.sin(x / 23) * 5 - (x % 40 ? 4 : 0)); for (let x = len; x >= 0; x -= 20) g.lineTo(x0 + x, y + 10 + Math.cos(x / 19) * 4); g.fill();
  }
  const bat = (x, y, k) => { g.fillStyle = '#060206'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 10 * k, y - 10 * k, x - 22 * k, y - 4 * k); g.quadraticCurveTo(x - 16 * k, y, x - 18 * k, y + 4 * k); g.quadraticCurveTo(x - 8 * k, y, x, y + 5 * k);
    g.quadraticCurveTo(x + 8 * k, y, x + 18 * k, y + 4 * k); g.quadraticCurveTo(x + 16 * k, y, x + 22 * k, y - 4 * k); g.quadraticCurveTo(x + 10 * k, y - 10 * k, x, y); g.fill(); };
  for (const [x, y, k] of [[820, 120, 1.1], [985, 225, 0.8], [300, 90, 0.7], [420, 140, 0.55], [1150, 80, 0.6], [660, 60, 0.5]]) bat(x, y, k);
  for (let i = 0; i < 320; i++) { const bx = rr(-80, W), by = rr(0, H * 0.85); brush(g, bx, by, bx + rr(60, 220), by + rr(-5, 5), rr(4, 14), rnd() < 0.5 ? '#6a1a2a' : '#000000', 0.035); }
  return c;
}
function makeCarnivalFar(w, baseY, col, seed, s) { // ferris wheels and big-top tents in silhouette, with twinkling bulbs
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const items = []; let x = 60;
  while (x < w) { const kind = items.length % 3 === 0 ? 'wheel' : rnd() < 0.6 ? 'tent' : 'tower'; items.push({ x, kind, sz: rr(0.85, 1.2) * s }); x += rr(260, 420) * s; }
  g.fillStyle = col; g.fillRect(0, baseY, w, H - baseY);
  for (const off of [0, -w, w]) for (const it of items) {
    const ix = it.x + off, k = it.sz;
    g.fillStyle = col; g.strokeStyle = col;
    if (it.kind === 'wheel') {
      const R2 = 130 * k, cy = baseY - R2 - 30 * k;
      g.lineWidth = 9 * k; g.beginPath(); g.arc(ix, cy, R2, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 3 * k; for (let a = 0; a < 12; a++) { const an = a / 12 * Math.PI * 2; g.beginPath(); g.moveTo(ix, cy); g.lineTo(ix + Math.cos(an) * R2, cy + Math.sin(an) * R2); g.stroke(); }
      g.lineWidth = 10 * k; g.beginPath(); g.moveTo(ix - 70 * k, baseY); g.lineTo(ix, cy); g.lineTo(ix + 70 * k, baseY); g.stroke();
      for (let a = 0; a < 12; a++) { if (rnd() < 0.35) continue; const an = a / 12 * Math.PI * 2; g.save(); g.translate(ix + Math.cos(an) * R2, cy + Math.sin(an) * R2); g.rotate(rr(-0.5, 0.5)); rrect(g, -11 * k, 0, 22 * k, 18 * k, 4 * k); g.fill(); g.restore(); } // some cars fell off, the rest hang crooked
      for (let a = 0; a < 36; a++) { if (rnd() < 0.6) continue; const an = a / 36 * Math.PI * 2; g.globalAlpha = rr(0.3, 0.8); g.fillStyle = ['#ff3040', '#9aff6a', '#ff3040'][a % 3]; circle(g, ix + Math.cos(an) * R2, cy + Math.sin(an) * R2, 2.6 * k); g.fill(); }
      g.globalAlpha = 1;
    } else if (it.kind === 'tent') {
      const tw = 220 * k, th = 150 * k, top = baseY - th;
      g.beginPath(); g.moveTo(ix - tw / 2, baseY); g.lineTo(ix - tw / 2, top + th * 0.45); g.quadraticCurveTo(ix - tw * 0.2, top + th * 0.3, ix, top); g.quadraticCurveTo(ix + tw * 0.2, top + th * 0.3, ix + tw / 2, top + th * 0.45); g.lineTo(ix + tw / 2, baseY); g.closePath(); g.fill();
      g.fillRect(ix - 2 * k, top - 30 * k, 4 * k, 30 * k); g.beginPath(); g.moveTo(ix + 2 * k, top - 30 * k); g.lineTo(ix + 22 * k, top - 24 * k); g.lineTo(ix + 2 * k, top - 18 * k); g.fill();
      g.globalAlpha = 0.12; g.fillStyle = '#a04050'; for (let sx = -3; sx <= 3; sx += 2) { g.beginPath(); g.moveTo(ix, top); g.lineTo(ix + sx * tw / 7, baseY); g.lineTo(ix + (sx + 1) * tw / 7, baseY); g.closePath(); g.fill(); } g.globalAlpha = 1;
      for (let i = 0; i < 9; i++) { if (rnd() < 0.55) continue; g.fillStyle = '#ff3040'; g.globalAlpha = rr(0.3, 0.8); circle(g, ix - tw / 2 + i * tw / 8, top + th * 0.45 + Math.sin(i / 8 * Math.PI) * -6, 2.4 * k); g.fill(); } g.globalAlpha = 1;
    } else { // helter-skelter tower
      const tw = 46 * k, th = 230 * k;
      g.beginPath(); g.moveTo(ix - tw, baseY); g.lineTo(ix - tw * 0.7, baseY - th); g.lineTo(ix + tw * 0.7, baseY - th); g.lineTo(ix + tw, baseY); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(ix - tw * 0.9, baseY - th); g.lineTo(ix, baseY - th - 60 * k); g.lineTo(ix + tw * 0.9, baseY - th); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(140,30,50,0.4)'; g.lineWidth = 5 * k; g.beginPath(); for (let y = 0; y < th; y += 8) { const p2 = y / th; g.lineTo(ix + Math.sin(y / 30) * tw * (1 - p2 * 0.3) * 1.15, baseY - y); } g.stroke();
    }
  }
  const mg = g.createLinearGradient(0, baseY - 60, 0, H); mg.addColorStop(0, 'rgba(120,20,40,0)'); mg.addColorStop(1, 'rgba(150,30,50,0.4)'); // red fog at the bottom
  g.fillStyle = mg; g.fillRect(0, 0, w, H);
  return c;
}
function makeCarnivalTents(w, baseY, seed, s) { // striped booth tents up close, joined by strings of party lights
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const tents = []; let x = 40;
  while (x < w) { tents.push({ x, tw: rr(150, 230) * s, th: rr(110, 170) * s, col: ['#5a1422', '#2a2a3a', '#3e1a3e', '#4a3020'][tents.length % 4] }); x += rr(220, 340) * s; }
  g.fillStyle = '#12060e'; g.fillRect(0, baseY, w, H - baseY);
  for (const off of [0, -w, w]) {
    for (const t of tents) {
      const tx = t.x + off, top = baseY - t.th, eave = top + t.th * 0.42;
      g.fillStyle = '#1c0c16'; g.fillRect(tx - t.tw / 2, eave, t.tw, baseY - eave); // booth walls
      g.fillStyle = 'rgba(140,255,120,0.18)'; g.fillRect(tx - t.tw * 0.3, eave + 18 * s, t.tw * 0.6, (baseY - eave) * 0.45); // sickly green glow in the window
      for (const ex of [-0.12, 0.12]) { g.fillStyle = 'rgba(255,230,80,0.85)'; ell(g, tx + ex * t.tw, eave + 34 * s, 3.5 * s, 2.2 * s); g.fill(); } // something is watching from inside...
      g.beginPath(); g.moveTo(tx - t.tw / 2 - 8, eave); g.lineTo(tx, top); g.lineTo(tx + t.tw / 2 + 8, eave); g.closePath();
      g.save(); g.clip();
      for (let k = -6; k <= 6; k++) { g.fillStyle = k % 2 ? t.col : '#6a5e52'; g.beginPath(); g.moveTo(tx, top); g.lineTo(tx + k * t.tw / 10, eave); g.lineTo(tx + (k + 1) * t.tw / 10, eave); g.closePath(); g.fill(); }
      g.fillStyle = 'rgba(10,2,8,0.45)'; g.fillRect(tx - t.tw, top, t.tw * 2, eave - top);
      for (let k = 0; k < 3; k++) { const hx = tx + rr(-0.35, 0.35) * t.tw, hy = top + rr(0.35, 0.8) * (eave - top); g.fillStyle = '#060206'; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + rr(6, 14) * s, hy + rr(8, 18) * s); g.lineTo(hx - rr(4, 10) * s, hy + rr(10, 20) * s); g.closePath(); g.fill(); } // rips in the cloth
      g.restore();
      for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(tx - t.tw / 2 - 8 + (k + 0.5) * (t.tw + 16) / 8, eave, (t.tw + 16) / 16, 0, Math.PI); g.fillStyle = k % 2 ? t.col : '#6a5e52'; g.fill(); }
      g.fillStyle = '#4a3a30'; g.fillRect(tx - 2, top - 26 * s, 4, 26 * s);
      g.fillStyle = ['#5a1422', '#2a2a3a', '#3e1a3e'][Math.floor(rr(0, 3))]; g.beginPath(); g.moveTo(tx + 2, top - 26 * s); g.lineTo(tx + 20 * s, top - 20 * s); g.lineTo(tx + 2, top - 14 * s); g.fill();
    }
    for (let i = 0; i < tents.length; i++) { // party lights from peak to peak
      const a = tents[i], b2 = tents[(i + 1) % tents.length]; if (b2.x < a.x) continue;
      const x0 = a.x + off, y0 = baseY - a.th, x1 = b2.x + off, y1 = baseY - b2.th, sag = 60 * s;
      g.strokeStyle = '#140820'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + sag, x1, y1); g.stroke();
      for (let k = 1; k < 12; k++) {
        const u = k / 12, bx = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * (x0 + x1) / 2 + u * u * x1, by = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * (Math.max(y0, y1) + sag) + u * u * y1;
        if (rnd() < 0.5) { g.fillStyle = '#1a0a10'; circle(g, bx, by + 4, 3); g.fill(); continue; } // a dead bulb
        const lc = ['#ff3040', '#9aff6a', '#ff3040', '#ffb040'][k % 4];
        const gl = g.createRadialGradient(bx, by + 4, 0, bx, by + 4, 12); gl.addColorStop(0, lc); gl.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = 0.5; g.fillStyle = gl; circle(g, bx, by + 4, 12); g.fill(); g.globalAlpha = 1;
        g.fillStyle = lc; circle(g, bx, by + 4, 3.2); g.fill();
      }
    }
  }
  return c;
}
function makeCoaster(w, baseY, col, seed) { // roller-coaster track and its lattice supports, in the foreground dark
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const n = []; for (let i = 0; i < 4; i++) n.push({ f: (i + 1) * 2, p: rr(0, 6.283), a: 70 / (i + 1) });
  const hy = x => baseY - 60 - n.reduce((s, o) => s + o.a * Math.sin(o.f * 6.283 * x / w + o.p), 0);
  g.strokeStyle = col; g.fillStyle = col;
  for (let x = 0; x < w; x += 70) { // supports
    const y = hy(x); g.lineWidth = 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 18, H); g.moveTo(x, y); g.lineTo(x + 18, H); g.stroke();
    g.lineWidth = 2.5; g.beginPath(); for (let yy = y + 30; yy < H; yy += 40) { g.moveTo(x - 6 - (yy - y) * 0.06, yy); g.lineTo(x + 6 + (yy - y) * 0.06, yy + 30); } g.stroke();
  }
  const broken = x => (Math.floor(x / 360) % 3 === 1) && (x % 360) > 150 && (x % 360) < 230; // gaps where the track has fallen apart
  for (const [lw, dy] of [[9, 0], [4, 14]]) { g.lineWidth = lw; g.beginPath(); let pen = false;
    for (let x = 0; x <= w; x += 8) { if (broken(x)) { pen = false; continue; } if (pen) g.lineTo(x, hy(x) + dy); else { g.moveTo(x, hy(x) + dy); pen = true; } } g.stroke(); }
  g.lineWidth = 3; for (let x = 0; x <= w; x += 22) { g.beginPath(); g.moveTo(x, hy(x)); g.lineTo(x, hy(x) + 14); g.stroke(); }
  g.fillRect(0, baseY + 50, w, H - baseY - 50);
  return c;
}
// tiles: painted wooden boardwalk boards under red-and-cream striped awnings with light bulbs
function paintBoardwalk(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  let depth = 0; for (let k = 1; k <= 4; k++) { if (S(tx, ty - k)) depth++; else break; }
  const l = 34 - depth * 4;
  for (let r = 0; r < 3; r++) { // three boards per tile
    g.fillStyle = `hsl(${330 + rr(-10, 10)},${rr(14, 24)}%,${l - 8 + rr(-3, 3)}%)`; g.fillRect(x, y + r * 16, TS, 16);
    for (let i = 0; i < 3; i++) brush(g, x + rr(0, 20), y + r * 16 + rr(4, 12), x + rr(28, 48), y + r * 16 + rr(4, 12), 1.5, '#1a0a26', 0.25); // wood grain
    g.fillStyle = '#1a0a26'; g.fillRect(x, y + r * 16 + 15, TS, 1.5);
  }
  if (rnd() < 0.5) { g.fillStyle = '#e8c070'; circle(g, x + 6, y + 8, 1.6); g.fill(); circle(g, x + TS - 6, y + 8, 1.6); g.fill(); } // nails
  g.strokeStyle = '#140820'; g.lineWidth = 5; g.lineCap = 'round';
  if (!S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2, y + TS); g.stroke(); }
  if (!S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2, y + TS); g.stroke(); }
  if (!S(tx, ty + 1) && ty < LH - 1) { g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke(); }
}
function paintAwningTop(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS, L = !S(tx - 1, ty), Rr = !S(tx + 1, ty);
  const x0 = x - (L ? 5 : 0), x1 = x + TS + (Rr ? 5 : 0);
  for (let k = 0; k < 4; k++) { // stripes
    g.fillStyle = (tx * 4 + k) % 2 ? '#8A1A26' : '#B8A890';
    g.fillRect(x0 + (x1 - x0) * k / 4, y - 6, (x1 - x0) / 4 + 0.5, 14);
    g.beginPath(); g.arc(x0 + (x1 - x0) * (k + 0.5) / 4, y + 8, (x1 - x0) / 8, 0, Math.PI); g.fill(); // scalloped edge
  }
  g.strokeStyle = '#140820'; g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(x0, y + 8); g.lineTo(x0, y - 6); g.lineTo(x1, y - 6); g.lineTo(x1, y + 8); g.stroke();
  g.lineWidth = 2; g.beginPath(); for (let k = 0; k < 4; k++) g.arc(x0 + (x1 - x0) * (k + 0.5) / 4, y + 8, (x1 - x0) / 8, Math.PI, 0, true); g.stroke();
  for (let i = 0; i < 4; i++) dab(g, rr(x0, x1), rr(y - 5, y + 10), rr(3, 7), '#1a0a10', 0.35); // grime
  for (const bx of [x + 12, x + 36]) { // light bulbs along the top — most are dead
    if (rnd() < 0.65) { g.fillStyle = '#2a1418'; circle(g, bx, y - 9, 3); g.fill(); g.strokeStyle = '#140820'; g.lineWidth = 1.2; g.stroke(); continue; }
    const lc = rnd() < 0.6 ? '#ff3040' : '#9aff6a';
    const gl = g.createRadialGradient(bx, y - 9, 0, bx, y - 9, 10); gl.addColorStop(0, lc); gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.6; g.fillStyle = gl; circle(g, bx, y - 9, 10); g.fill(); g.globalAlpha = 1;
    g.fillStyle = lc; circle(g, bx, y - 9, 3); g.fill(); g.strokeStyle = '#140820'; g.lineWidth = 1.2; g.stroke();
  }
}
function drawConfetti() { // (Stage 8 air) creeping red fog and flapping bats — spooky, not cheerful
  ctx.save(); const t = G.clock;
  for (let i = 0; i < 6; i++) { // fog banks drifting low
    const fx = ((i * 330 + t * (14 + i * 4) - G.cam.x * 0.6) % (W + 600) + W + 600) % (W + 600) - 300, fy = H - 120 - (i % 3) * 50;
    const fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, 260); fg.addColorStop(0, 'rgba(120,30,50,0.22)'); fg.addColorStop(1, 'rgba(120,30,50,0)');
    ctx.fillStyle = fg; ctx.fillRect(fx - 260, fy - 260, 520, 520);
  }
  for (let i = 0; i < 7; i++) { // bats
    const bx = ((i * 211 + t * (60 + i * 12) - G.cam.x * 0.3) % (W + 100) + W + 100) % (W + 100) - 50, by = 80 + (i * 97) % 260 + Math.sin(t * 2 + i) * 20, f = Math.sin(t * 14 + i * 2), k = 0.7 + (i % 3) * 0.2;
    ctx.fillStyle = '#050205'; ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - 9 * k, by - 10 * k * f, bx - 20 * k, by - 6 * k * f); ctx.quadraticCurveTo(bx - 12 * k, by + 2 * k, bx, by + 5 * k);
    ctx.quadraticCurveTo(bx + 12 * k, by + 2 * k, bx + 20 * k, by - 6 * k * f); ctx.quadraticCurveTo(bx + 9 * k, by - 10 * k * f, bx, by); ctx.fill();
    ctx.fillStyle = '#ff3040'; circle(ctx, bx - 2 * k, by, 0.9 * k); circle(ctx, bx + 2 * k, by, 0.9 * k); ctx.fill();
  }
  ctx.restore();
}

// ---- cave theme (Stage 9 Blue Crystal Cave, Claude's design; the user asked for a BLUE cave) ----
const CAVE = { void: '#020814', deep: '#06142e', rock: '#0c2246', rockL: '#1a3a6a', ink: '#020a1a', glow: '120,210,255', cyan: '#7fe8ff', ice: '#c8f4ff', blue: '#3a8cff' };
function caveCrystal(g, x, y, h, w, ang, a = 1) { // one glowing crystal spike, base at (x, y)
  g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha = a;
  const gl = g.createRadialGradient(0, -h * 0.5, 0, 0, -h * 0.5, h * 0.9); gl.addColorStop(0, `rgba(${CAVE.glow},0.35)`); gl.addColorStop(1, `rgba(${CAVE.glow},0)`);
  g.fillStyle = gl; g.fillRect(-h, -h * 1.4, h * 2, h * 1.8);
  const cg = g.createLinearGradient(-w, 0, w, 0); cg.addColorStop(0, '#1d6fd8'); cg.addColorStop(0.45, CAVE.cyan); cg.addColorStop(0.55, CAVE.ice); cg.addColorStop(1, '#2a7ee8');
  g.fillStyle = cg; g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w * 0.8, -h * 0.78); g.lineTo(0, -h); g.lineTo(w * 0.8, -h * 0.78); g.lineTo(w, 0); g.closePath(); g.fill();
  g.strokeStyle = CAVE.ink; g.lineWidth = Math.max(1.5, w * 0.18); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = Math.max(1, w * 0.14); g.beginPath(); g.moveTo(-w * 0.25, -h * 0.1); g.lineTo(-w * 0.15, -h * 0.75); g.stroke();
  g.restore();
}
function caveCluster(g, x, y, s) { // a fan of crystals growing from one spot
  const n = 3 + Math.floor(rr(0, 3));
  for (let i = 0; i < n; i++) caveCrystal(g, x + rr(-14, 14) * s, y, rr(40, 110) * s, rr(8, 15) * s, rr(-0.55, 0.55));
}
function caveMushroom(g, x, y, s) { // little glowing blue mushroom
  const gl = g.createRadialGradient(x, y - 14 * s, 0, x, y - 14 * s, 30 * s); gl.addColorStop(0, 'rgba(110,200,255,0.4)'); gl.addColorStop(1, 'rgba(110,200,255,0)');
  g.fillStyle = gl; g.fillRect(x - 30 * s, y - 44 * s, 60 * s, 60 * s);
  g.fillStyle = '#bfe0ff'; g.fillRect(x - 2 * s, y - 12 * s, 4 * s, 12 * s);
  g.beginPath(); g.ellipse(x, y - 12 * s, 11 * s, 7 * s, 0, Math.PI, 0); g.fillStyle = '#4aa8ff'; g.fill();
  g.fillStyle = CAVE.ice; for (const dx of [-5, 1, 6]) { circle(g, x + dx * s, y - 15 * s + Math.abs(dx) * 0.3 * s, 1.4 * s); g.fill(); }
}
function makeSkyCave() { // the deep cave: dark blue void, a ceiling hole letting in pale light, glints far away
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, CAVE.void); gr.addColorStop(0.5, CAVE.deep); gr.addColorStop(1, '#0d2c5c');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  srand(41);
  for (let i = 0; i < 70; i++) { g.globalAlpha = rr(0.2, 0.8); g.fillStyle = rnd() < 0.5 ? CAVE.cyan : '#9cc4ff'; circle(g, rr(0, W), rr(80, H * 0.75), rr(0.6, 1.6)); g.fill(); } // far-off crystal glints
  g.globalAlpha = 1;
  const hx = 820; // a hole high in the ceiling: shafts of pale blue light
  for (const [dx, wd, a] of [[-40, 90, 0.10], [10, 140, 0.08], [70, 70, 0.12]]) {
    const sg = g.createLinearGradient(0, 0, 0, H * 0.9); sg.addColorStop(0, `rgba(190,230,255,${a})`); sg.addColorStop(1, 'rgba(190,230,255,0)');
    g.fillStyle = sg; g.beginPath(); g.moveTo(hx + dx, 0); g.lineTo(hx + dx + wd * 0.5, 0); g.lineTo(hx + dx + wd * 1.6 + 120, H * 0.9); g.lineTo(hx + dx + 60, H * 0.9); g.closePath(); g.fill();
  }
  for (let i = 0; i < 300; i++) { const bx = rr(-80, W), by = rr(0, H); brush(g, bx, by, bx + rr(60, 200), by + rr(-6, 6), rr(4, 14), rnd() < 0.5 ? '#123a72' : '#000000', 0.04); }
  return c;
}
function makeCaveMist() { // slow drifting blue mist (stands in for the clouds)
  const w = 2560, c = mk(w, 420), g = c.getContext('2d'); srand(43);
  for (let k = 0; k < 9; k++) { const cx = rr(0, w), cy = rr(120, 380), s = rr(0.7, 1.5);
    for (let i = 0; i < 30; i++) dabW(g, w, cx + rr(-220, 220) * s, cy + rr(-14, 14) * s, rr(40, 70) * s, '#3a7ac8', 0.03); }
  return c;
}
function makeCaveFar(w, baseY, seed) { // far cave wall: columns, stalactites from the ceiling, big glowing crystal clusters
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  g.fillStyle = '#081a38';
  for (const off of [0, -w, w]) {
    srand(seed);
    for (let x = 0; x < w; x += rr(180, 320)) { // stalactites hanging from the top
      const sw = rr(30, 80), sh = rr(90, 240); g.beginPath(); g.moveTo(x + off - sw, 0); g.quadraticCurveTo(x + off - sw * 0.3, sh * 0.6, x + off, sh); g.quadraticCurveTo(x + off + sw * 0.3, sh * 0.6, x + off + sw, 0); g.fill(); }
    for (let x = 100; x < w; x += rr(500, 800)) { const cw = rr(50, 90); g.fillRect(x + off - cw / 2, 0, cw, H); g.beginPath(); g.ellipse(x + off, baseY - 10, cw, 30, 0, 0, Math.PI * 2); g.fill(); } // columns
    g.beginPath(); g.moveTo(off, H); for (let x = 0; x <= w; x += 40) g.lineTo(x + off, baseY - Math.sin(x / 210 + seed) * 30 - Math.sin(x / 77) * 12); g.lineTo(w + off, H); g.closePath(); g.fill(); // floor
  }
  srand(seed + 1);
  g.save(); g.globalAlpha = 0.7; for (let x = 120; x < w - 60; x += rr(300, 480)) caveCluster(g, x, baseY - rr(0, 30), rr(0.8, 1.3)); g.restore();
  const mg = g.createLinearGradient(0, baseY - 80, 0, H); mg.addColorStop(0, 'rgba(60,140,230,0)'); mg.addColorStop(1, 'rgba(60,140,230,0.28)');
  g.fillStyle = mg; g.fillRect(0, 0, w, H);
  return c;
}
function makeCaveLake(w, baseY, seed) { // middle: an underground lake with crystal islands and their reflections
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const lake = g.createLinearGradient(0, baseY, 0, H); lake.addColorStop(0, '#1a5aa8'); lake.addColorStop(0.15, '#0e3a7a'); lake.addColorStop(1, '#061a3a');
  g.fillStyle = lake; g.fillRect(0, baseY, w, H - baseY);
  for (let i = 0; i < 90; i++) { const y = baseY + rr(6, H - baseY), x = rr(0, w); g.strokeStyle = `rgba(160,220,255,${rr(0.08, 0.25)})`; g.lineWidth = rr(1, 2.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr(20, 90), y); g.stroke(); } // ripples
  for (const off of [0, -w, w]) {
    srand(seed + 2);
    for (let x = 80; x < w; x += rr(320, 520)) { // rocky islands with stalagmites, crystals and mushrooms
      const iw = rr(120, 220), ih = rr(40, 90), ix = x + off;
      g.fillStyle = '#0a1e40'; g.beginPath(); g.moveTo(ix - iw / 2, baseY + 6); g.quadraticCurveTo(ix - iw * 0.3, baseY - ih, ix, baseY - ih * 0.8); g.quadraticCurveTo(ix + iw * 0.35, baseY - ih * 1.1, ix + iw / 2, baseY + 6); g.closePath(); g.fill();
      for (let k = 0; k < 3; k++) { const sx = ix + rr(-iw * 0.35, iw * 0.35), sh = rr(50, 130), sw = rr(10, 22); g.beginPath(); g.moveTo(sx - sw, baseY - ih * 0.5); g.quadraticCurveTo(sx - sw * 0.2, baseY - ih * 0.5 - sh * 0.6, sx, baseY - ih * 0.5 - sh); g.quadraticCurveTo(sx + sw * 0.2, baseY - ih * 0.5 - sh * 0.6, sx + sw, baseY - ih * 0.5); g.fill(); }
      caveCluster(g, ix + rr(-30, 30), baseY - ih * 0.7, rr(0.6, 0.9));
      for (let k = 0; k < 3; k++) caveMushroom(g, ix + rr(-iw * 0.4, iw * 0.4), baseY - ih * 0.15, rr(0.7, 1.1));
      g.save(); g.globalAlpha = 0.25; g.translate(0, baseY * 2 + 10); g.scale(1, -1); caveCluster(g, ix, baseY - ih * 0.7, 0.7); g.restore(); // reflection
    }
  }
  return c;
}
function makeCaveNear(w, baseY, seed) { // foreground: dark stalactites at the top edge and rock humps at the bottom
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  g.fillStyle = '#030c1e';
  for (let x = 0; x < w; x += rr(120, 260)) { const sw = rr(24, 60), sh = rr(50, 150); g.beginPath(); g.moveTo(x - sw, 0); g.quadraticCurveTo(x - sw * 0.25, sh * 0.6, x, sh); g.quadraticCurveTo(x + sw * 0.25, sh * 0.6, x + sw, 0); g.fill();
    g.fillStyle = 'rgba(130,220,255,0.7)'; circle(g, x, sh + 6, 2.2); g.fill(); g.fillStyle = '#030c1e'; } // a drop of water on the tip
  g.fillRect(0, 0, w, 26);
  g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= w; x += 30) g.lineTo(x, baseY + 60 - Math.abs(Math.sin(x / 140 + seed)) * 50); g.lineTo(w, H); g.closePath(); g.fill();
  return c;
}
// tiles: dark blue cave rock with crystal flecks, a glowing crystal crust on top
function paintCaveRock(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  let depth = 0; for (let k = 1; k <= 4; k++) { if (S(tx, ty - k)) depth++; else break; }
  g.fillStyle = `hsl(${216 + rr(-6, 6)},${rr(42, 55)}%,${22 - depth * 3 + rr(-2, 2)}%)`; g.fillRect(x, y, TS, TS);
  for (let i = 0; i < 5; i++) dab(g, x + rr(4, TS - 4), y + rr(4, TS - 4), rr(5, 12), rnd() < 0.5 ? '#04112a' : '#2a5a9a', 0.35);
  for (let i = 0; i < 2; i++) { g.strokeStyle = 'rgba(2,10,26,0.6)'; g.lineWidth = 1.5; g.beginPath(); const cx = x + rr(8, 40), cy = y + rr(8, 40); g.moveTo(cx, cy); g.lineTo(cx + rr(-12, 12), cy + rr(-12, 12)); g.stroke(); } // cracks
  if (rnd() < 0.3) { g.fillStyle = CAVE.cyan; g.globalAlpha = 0.85; const fx = x + rr(8, 40), fy = y + rr(10, 40); g.beginPath(); g.moveTo(fx, fy - 5); g.lineTo(fx + 3, fy); g.lineTo(fx, fy + 4); g.lineTo(fx - 3, fy); g.closePath(); g.fill(); g.globalAlpha = 1; } // crystal fleck
  g.strokeStyle = CAVE.ink; g.lineWidth = 5; g.lineCap = 'round';
  if (!S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2, y + TS); g.stroke(); }
  if (!S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2, y + TS); g.stroke(); }
  if (!S(tx, ty + 1) && ty < LH - 1) { g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke();
    if (rnd() < 0.5) { g.fillStyle = '#081a38'; const sx = x + rr(10, 38); g.beginPath(); g.moveTo(sx - 6, y + TS - 2); g.lineTo(sx, y + TS + rr(10, 22)); g.lineTo(sx + 6, y + TS - 2); g.fill(); } } // little stalactites under ledges
}
function paintCaveTop(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS, L = !S(tx - 1, ty), Rr = !S(tx + 1, ty);
  const x0 = x - (L ? 4 : 0), x1 = x + TS + (Rr ? 4 : 0);
  const tg = g.createLinearGradient(0, y - 4, 0, y + 12); tg.addColorStop(0, '#9ae6ff'); tg.addColorStop(1, '#2a6ac0');
  g.fillStyle = tg; g.beginPath(); g.moveTo(x0, y + 12); g.lineTo(x0, y); for (let k = 0; k <= 6; k++) g.lineTo(x0 + (x1 - x0) * k / 6, y - (k % 2 ? 4 : 0)); g.lineTo(x1, y + 12); g.closePath(); g.fill();
  g.strokeStyle = CAVE.ink; g.lineWidth = 3.5; g.stroke();
  brush(g, x0 + 4, y + 3, x1 - 4, y + 3, 2, '#e8fbff', 0.8);
  if (rnd() < 0.35) caveCrystal(g, x + rr(10, 38), y + 2, rr(14, 24), rr(3.5, 5.5), rr(-0.4, 0.4)); // small crystals poking up
  else if (rnd() < 0.25) caveMushroom(g, x + rr(12, 36), y + 2, 0.7);
}
function drawCaveAir() { // (Stage 9 air) glowing spores drifting up, and water drips falling from the ceiling
  ctx.save(); const t = G.clock;
  for (let i = 0; i < 40; i++) {
    const sx = ((i * 173.3 + Math.sin(t * 0.7 + i) * 26 - G.cam.x * (0.3 + (i % 4) * 0.12)) % (W + 40) + W + 40) % (W + 40) - 20;
    const sy = H - ((i * 97 + t * (14 + (i % 5) * 6)) % (H + 40)) + 20, r = 1.4 + (i % 3) * 0.8;
    const gl = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 5); gl.addColorStop(0, 'rgba(150,230,255,0.8)'); gl.addColorStop(1, 'rgba(150,230,255,0)');
    ctx.fillStyle = gl; ctx.fillRect(sx - r * 5, sy - r * 5, r * 10, r * 10);
  }
  for (let i = 0; i < 6; i++) { // drips
    const per = 2.2 + (i % 3) * 0.7, ph = ((t + i * 0.9) % per) / per;
    const dx = ((i * 263 - G.cam.x * 0.6) % (W + 60) + W + 60) % (W + 60) - 30, dy = 40 + ph * (H - 60);
    ctx.fillStyle = 'rgba(170,230,255,0.75)'; ctx.beginPath(); ctx.ellipse(dx, dy, 2, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- back to the start screen
const HOME_BTN = { x: W / 2 - 150, y: H / 2 + 120, w: 300, h: 64 };
function goHome() {
  closeChat();
  G.state = 'title'; G.click = null; touchPtrs.clear(); syncTouchKeys(); SFX.check();
}

// ---------------------------------------------------------------- update
function update(dt) {
  pollPad();
  G.clock += dt;
  if (G.state === 'chat') { for (const f of G.friends) f.t += dt; for (const k in pressed) pressed[k] = false; return; } // chatting: the game waits
  if (tap('pause') && (G.state === 'play' || G.state === 'pause')) G.state = G.state === 'play' ? 'pause' : 'play';
  if (G.state === 'title') { if (tap('start') || tap('jump')) { G.state = 'select'; G.selT = 0; initAudio(); SFX.check(); } G.click = null; return; }
  if (G.state === 'select') { updateSelect(dt); return; }
  if (tap('home') && ['play', 'pause', 'over', 'clear', 'dying'].includes(G.state)) { goHome(); return; }
  if (G.state === 'pause') { const c = G.click; G.click = null; if (c && c.x > HOME_BTN.x && c.x < HOME_BTN.x + HOME_BTN.w && c.y > HOME_BTN.y && c.y < HOME_BTN.y + HOME_BTN.h) goHome(); return; }
  if (G.state === 'over') { if (tap('start') || tap('jump')) { respawn(true); G.state = 'play'; } return; }
  if (G.state === 'clear') {
    G.clearT += dt; updateParts(dt);
    if (G.clearT > 1.5 && (tap('start') || tap('jump'))) {
      if (G.stageIdx < STAGES.length - 1) { startStage(G.stageIdx + 1); G.state = 'play'; }
      else { G.stageIdx = 0; newGame(); G.state = 'select'; G.selT = 0; }
    }
    return;
  }
  if (G.hitstop > 0) { G.hitstop -= dt; return; }
  for (const f of G.friends) f.t += dt;
  if (G.state === 'play' && tap('talk')) { const f = nearFriend(); if (f) { openChat(f); return; } }

  for (const m of G.plats) {
    m.t += dt; const k = m.range * (0.5 - 0.5 * Math.cos(m.t * m.sp));
    if (m.axis === 'y') { const ny = m.y0 - k; m.dy = ny - m.y; m.y = ny; m.dx = 0; }
    else { const nx = m.x0 + k; m.dx = nx - m.x; m.x = nx; m.dy = 0; }
  }
  // moon-stones: the two groups swap every 1.6 s (they flicker for the last 0.5 s)
  if (G.phaseTiles.length) {
    G.phaseT += dt;
    const nowA = Math.floor(G.phaseT / 1.6) % 2 === 0;
    if (nowA !== G.phaseA) {
      G.phaseA = nowA; tone(nowA ? 660 : 520, nowA ? 880 : 700, 0.12, 'sine', 0.03);
      // never leave the player stuck inside a moon-stone that just appeared: lift them on top of it
      const p = G.player;
      if (G.state === 'play' && touchSolid(p.x, p.y, p.w, p.h)) {
        const tx0 = Math.floor(p.x / TS), tx1 = Math.floor((p.x + p.w - 1) / TS);
        let top = null; // the highest solid row the player overlaps
        rows: for (let ty = Math.floor(p.y / TS); ty <= Math.floor((p.y + p.h - 1) / TS); ty++)
          for (let tx = tx0; tx <= tx1; tx++) if (isSolid(tx, ty)) { top = ty; break rows; }
        if (top !== null && !touchSolid(p.x, top * TS - p.h, p.w, p.h)) { p.y = top * TS - p.h; p.vy = 0; }
      }
    }
  }
  // zap barriers: ON half the time, with a flicker warning just before switching on
  for (const z of G.zaps) {
    z.t += dt; const ph = (z.t + z.phase) % z.period;
    const wasOn = z.on; z.on = ph < z.period * (z.onFrac || 0.5); z.warn = !z.on && ph > z.period - 0.45;
    const near = Math.abs(z.x - (G.cam.x + W / 2)) < W;
    if (z.on && !wasOn && near) {
      if (z.crusher) { tone(70, 35, 0.3, 'square', 0.08); G.shake = Math.max(G.shake, 5); dust(z.x - 18, z.bottom, 4); dust(z.x + 18, z.bottom, 4); }
      else if (z.fire) tone(120, 60, 0.4, 'sawtooth', 0.03); else tone(90, 180, 0.15, 'sawtooth', 0.025);
    }
    if (z.fire && z.on && Math.random() < 0.5) G.parts.push({ x: z.x + R(-8, 8), y: z.top + R(0, 30), vx: R(-30, 30), vy: R(-120, -40), life: R(0.3, 0.6), max: 0.6, r: R(3, 6), col: Math.random() < 0.5 ? '#FFB347' : '#FF5A2A', grav: 0, grow: -6 });
    // what hurts: a crusher's head while it's down; a zap beam or geyser flame while it's on
    let hit = null;
    if (z.crusher) { const k = crusherK(z); if (k > 0.55) hit = { x: z.x - 22, y: z.top, w: 44, h: (z.bottom - z.top) * k }; }
    else if (z.on) hit = { x: z.x - 9, y: z.top, w: 18, h: z.bottom - z.top - 6 };
    if (hit && G.state === 'play' && overlap(G.player, hit)) {
      if (hurtPlayer(1, z.x)) {
        const col = z.crusher ? '#c9b79a' : z.fire ? '#FF8A1E' : '#8ff3ff';
        burst(G.player.x + 17, G.player.y + 20, 12, col); addText(z.x, z.top - 10, z.crusher ? 'CRUNCH!' : z.fire ? 'HOT!' : 'ZAP!', col);
      }
    }
  }
  if (G.state === 'play') { G.time += dt; updatePlayer(dt); }
  else if (G.state === 'dying') {
    const p = G.player; p.vy += GRAV * dt; p.y += p.vy * dt; G.dieT -= dt;
    if (G.dieT <= 0) G.state = 'over';
  }
  for (const e of G.enemies) { // shots fired by a flying villain are marked: they can shrink a big hero
    const n = G.projs.length; updateEnemy(e, dt);
    if (FLOATERS.includes(e.type)) for (let i = n; i < G.projs.length; i++) G.projs[i].fly = true;
  }
  G.enemies = G.enemies.filter(e => !e.remove);

  // boss trigger
  const p = G.player;
  if (G.state === 'play' && !G.bossActive && !G.bossDefeated && p.x > G.arena.l + 5 * TS) {
    G.bossActive = true; G.gateClosed = true; G.boss.state = 'intro'; G.boss.t = 1.8; SFX.roar(); G.shake = 12;
    G.banner = { text: G.boss.name, sub: G.boss.title, t: 2.6, max: 2.6 };
  }
  // springs relax, crumbling tiles shake -> fall -> come back
  for (const s of G.springs) s.squash = approach(s.squash, 0, dt * 4);
  for (const key in G.crumbles) {
    const k = G.crumbles[key];
    if (k.state === 'shake') { k.t -= dt; if (k.t <= 0) { k.state = 'gone'; k.t = 3;
      for (let i = 0; i < 6; i++) G.parts.push({ x: k.tx * TS + R(4, TS - 4), y: k.ty * TS + R(4, TS - 4), vx: R(-60, 60), vy: R(0, 120),
        life: 0.8, max: 0.8, r: R(4, 8), col: Math.random() < 0.5 ? '#a0705a' : '#6e4a3a', grav: 1400, grow: 0 }); } }
    else if (k.state === 'gone') { k.t -= dt; if (k.t <= 0 && !overlap(p, { x: k.tx * TS, y: k.ty * TS, w: TS, h: TS })) { k.state = 'ok'; } }
  }
  if (G.icicles.length) updateIcicles(dt);
  for (const c of G.cannons) { c.cool -= dt; c.t += dt; c.kick = Math.max(0, c.kick - dt * 3); }
  for (const bb of G.berries) bb.t += dt;
  updateBoss(dt);
  updateProjs(dt);
  updateShots(dt);

  for (const gm of G.gems) {
    gm.t += dt;
    if (gm.phys && !gm.got) {
      gm.vy += 1500 * dt; gm.x = clamp(gm.x + gm.vx * dt, G.arena.l + 70, G.arena.r - 70); gm.y += gm.vy * dt;
      if (gm.vy > 0 && touchSolid(gm.x - 8, gm.y + 6, 16, 8)) {
        gm.y = Math.floor((gm.y + 14) / TS) * TS - 14; gm.vy *= -0.45; gm.vx *= 0.6;
        if (Math.abs(gm.vy) < 90) { gm.vy = 0; gm.vx = 0; gm.phys = false; }
      }
    }
  }
  for (const c of G.checks) c.t += dt;
  // dropped key: pops up, falls, lands
  const k = G.key;
  if (k && !k.got) {
    k.t += dt;
    if (k.phys) {
      k.vy += 1500 * dt; k.y += k.vy * dt;
      if (k.vy > 0 && touchSolid(k.x - 8, k.y + 10, 16, 6)) { k.y = Math.floor((k.y + 16) / TS) * TS - 16; k.vy = 0; k.phys = false; dust(k.x, k.y + 16, 6); }
    }
  }
  if (G.goal) G.goal.t += dt;
  if (G.rescueT > 0) { G.rescueT -= dt; if (G.rescueT <= 0 && G.state === 'play') stageClear(); }
  for (const gh of G.ghosts) gh.life -= dt;
  G.ghosts = G.ghosts.filter(g => g.life > 0);
  updateParts(dt);
  if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }

  // camera
  G.cam.look = approach(G.cam.look, p.facing * 90, 300 * dt);
  let lo = 0, hi = LW * TS - W;
  if (G.bossActive && !G.bossGone) { lo = G.arena.l; hi = G.arena.r - W; }
  const tx = clamp(p.x + p.w / 2 - W / 2 + G.cam.look, lo, hi);
  G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 7);
  G.shake = approach(G.shake, 0, 40 * dt);
}
// ---------------------------------------------------------------- character select
const CARD_W = 300, CARD_H = 400, CARD_Y = 150;
const cardX = i => W / 2 + (i - (CHARS.length - 1) / 2) * 340 - CARD_W / 2;
function chooseChar(i) {
  if (i === G.charIdx) return;
  G.charIdx = i; G.selT = 0; tone(660, 880, 0.08, 'square', 0.04);
}
function startWithChar() {
  if (CHARS[G.charIdx || 0].locked) return;
  G.saved = []; // a fresh run
  SAVE.hero = G.charIdx || 0; SAVE.stage = G.stageIdx; writeSave();
  startStage(G.stageIdx);
  G.state = 'play'; SFX.clear();
}
const STAGE_PILL = { x: W / 2 - 260, y: 572, w: 520, h: 44 };
function chooseStage(d) {
  const n = maxUnlockedStage() + 1; // only unlocked stages can be picked
  if (n <= 1) { tone(200, 150, 0.1, 'square', 0.04); return; }
  G.stageIdx = (G.stageIdx + d + n) % n; tone(520, 780, 0.08, 'square', 0.04);
}
function updateSelect(dt) {
  G.selT += dt;
  if (G.charIdx === undefined) G.charIdx = 0;
  const move = (tap('right') ? 1 : 0) - (tap('left') ? 1 : 0);
  if (move) chooseChar((G.charIdx + move + CHARS.length) % CHARS.length);
  if (tap('down')) chooseStage(1);
  if (pressed.ArrowUp || pressed.KeyW) chooseStage(-1);
  if (pressed.KeyU) { // tester shortcut: U unlocks every stage
    for (let i = 0; i < STAGES.length - 1; i++) if (!SAVE.cleared.includes(i)) SAVE.cleared.push(i);
    writeSave(); G.unlockMsgT = 2; tone(660, 1320, 0.2, 'square', 0.05);
  }
  G.unlockMsgT = (G.unlockMsgT || 0) - dt;
  if (G.click) {
    const c = G.click; G.click = null;
    const sp = STAGE_PILL;
    if (c.x > sp.x && c.x < sp.x + sp.w && c.y > sp.y && c.y < sp.y + sp.h) chooseStage(c.x < sp.x + sp.w / 2 ? -1 : 1);
    CHARS.forEach((ch, i) => {
      if (c.x > cardX(i) && c.x < cardX(i) + CARD_W && c.y > CARD_Y && c.y < CARD_Y + CARD_H) {
        if (i === G.charIdx) startWithChar(); else chooseChar(i);
      }
    });
  }
  if (tap('start') || pressed.Space || pressed.KeyZ || tap('attack') || (pad.now.jump && !pad.prev.jump)) startWithChar();
  if (tap('pause')) G.state = 'title';
}
function drawSelect() {
  ctx.fillStyle = 'rgba(20,12,6,0.55)'; ctx.fillRect(0, 0, W, H);
  txt('CHOOSE YOUR HERO', W / 2, 90, 64, '#ffd27a', 'center', '#2a1a10', 11);
  CHARS.forEach((ch, i) => {
    const sel = i === G.charIdx, x = cardX(i);
    const pop = sel ? 1 + 0.04 * Math.max(0, 1 - G.selT * 4) + 0.015 * Math.sin(G.clock * 4) : 1;
    ctx.save(); ctx.translate(x + CARD_W / 2, CARD_Y + CARD_H / 2); ctx.scale(pop, pop); ctx.translate(-CARD_W / 2, -CARD_H / 2);
    rrect(ctx, 0, 0, CARD_W, CARD_H, 22);
    ctx.fillStyle = ch.locked ? 'rgba(70,64,58,0.92)' : 'rgba(255,248,232,0.96)'; ctx.fill();
    ctx.lineWidth = sel ? 8 : 4; ctx.strokeStyle = sel ? (ch.locked ? '#bbbbbb' : ch.color) : OUT; ctx.stroke();
    if (sel) { rrect(ctx, -4, -4, CARD_W + 8, CARD_H + 8, 25); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke(); }
    // stage spot
    const sp = ctx.createRadialGradient(CARD_W / 2, 236, 10, CARD_W / 2, 236, 110);
    sp.addColorStop(0, ch.locked ? 'rgba(255,255,255,0.08)' : 'rgba(255,214,120,0.55)'); sp.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = sp; ctx.fillRect(0, 100, CARD_W, 180);
    ell(ctx, CARD_W / 2, 252, 70, 12); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fill();
    if (ch.locked) {
      txt('?', CARD_W / 2, 175, 150, '#d8d2c8', 'center', '#2a2420', 10);
    } else {
      const pv = makePlayer(0, 0);
      Object.assign(pv, { ch: i, onGround: true, inv: 0, x: -17, y: -PH, cheer: sel && G.selT < 1.4 });
      ctx.save(); ctx.translate(CARD_W / 2, 250); ctx.scale(3.3, 3.3); drawHero(ctx, pv); ctx.restore();
    }
    txt(ch.name, CARD_W / 2, 296, 34, ch.locked ? '#d8d2c8' : ch.color, 'center', OUT, 7);
    ctx.font = '700 18px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = ch.locked ? '#e8e2d8' : '#5a4632'; ctx.fillText(ch.tag, CARD_W / 2, 334);
    ctx.font = '800 18px "Trebuchet MS", sans-serif'; ctx.fillStyle = ch.locked ? '#bdb6aa' : '#b4501c'; ctx.fillText(ch.ability, CARD_W / 2, 364);
    ctx.restore();
  });
  // stage picker
  const sp = STAGE_PILL;
  rrect(ctx, sp.x, sp.y, sp.w, sp.h, 22); ctx.fillStyle = 'rgba(255,248,232,0.95)'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OUT; ctx.stroke();
  txt('◀', sp.x + 26, sp.y + sp.h / 2, 24, '#b4501c', 'center', OUT, 4);
  txt('▶', sp.x + sp.w - 26, sp.y + sp.h / 2, 24, '#b4501c', 'center', OUT, 4);
  const done = SAVE.cleared.includes(G.stageIdx) ? '  ✓' : '';
  txt(`STAGE ${G.stageIdx + 1} · ${STAGES[G.stageIdx].name}${done}`, W / 2, sp.y + sp.h / 2 + 1, 24, '#ffd27a', 'center', OUT, 6);
  const blink = Math.floor(G.clock * 2) % 2 === 0;
  const nextLocked = maxUnlockedStage() < STAGES.length - 1;
  if (blink) txt(promptKey('← → hero     ↑ ↓ stage     ENTER start', 'Tap a hero, then tap again to start'), W / 2, 652, 28, '#fff');
  txt(nextLocked ? `Stage ${maxUnlockedStage() + 2} unlocks when you clear Stage ${maxUnlockedStage() + 1}`
    : promptKey('or click a card / the stage bar', 'tap ◀ ▶ on the stage bar to change stage'), W / 2, 692, 18, '#e8dcc8', 'center', '#2a1a10', 4);
  if (G.unlockMsgT > 0) txt('ALL STAGES UNLOCKED (tester shortcut)', W / 2, 126, 26, '#8ff3a0', 'center', OUT, 6);
}

function updateParts(dt) {
  for (const q of G.parts) { q.life -= dt; q.vy += q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
  G.parts = G.parts.filter(q => q.life > 0);
  for (const t of G.texts) { t.life -= dt; t.y -= 40 * dt; }
  G.texts = G.texts.filter(t => t.life > 0);
}

// =====================================================================
//  PAINTED ART — backgrounds and tiles are painted once into canvases
// =====================================================================
function dabW(g, w, x, y, r, col, a) { for (const o of [0, -w, w]) dab(g, x + o, y, r, col, a); }
function makeSky() {
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#4f98cf'); gr.addColorStop(0.5, '#9fd0e6'); gr.addColorStop(1, '#f7dcaa');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const sg = g.createRadialGradient(990, 160, 10, 990, 160, 300);
  sg.addColorStop(0, 'rgba(255,248,215,1)'); sg.addColorStop(0.18, 'rgba(255,238,185,0.65)'); sg.addColorStop(1, 'rgba(255,238,185,0)');
  g.fillStyle = sg; g.fillRect(0, 0, W, H);
  srand(7);
  for (let i = 0; i < 420; i++) { const x = rr(-80, W), y = rr(0, H * 0.85); brush(g, x, y, x + rr(60, 220), y + rr(-5, 5), rr(4, 14), rnd() < 0.5 ? '#ffffff' : '#2f78b5', 0.035); }
  return c;
}
function makeClouds(light = '#ffffff', shade = '#c9d6e6', glow = '#fff8e6') {
  const w = 2560, c = mk(w, 420), g = c.getContext('2d'); srand(11);
  for (let k = 0; k < 10; k++) {
    const cx = rr(0, w), cy = rr(70, 300), s = rr(0.6, 1.4);
    for (let i = 0; i < 46; i++) {
      const ox = rr(-140, 140) * s, oy = rr(-34, 22) * s * (1 - Math.abs(ox) / (170 * s));
      dabW(g, w, cx + ox, cy + oy + 10, rr(26, 50) * s, shade, 0.3);
      dabW(g, w, cx + ox, cy + oy, rr(24, 48) * s, light, 0.32);
    }
    for (let i = 0; i < 8; i++) dabW(g, w, cx + rr(-90, 60) * s, cy - rr(10, 30) * s, rr(12, 26) * s, glow, 0.4);
  }
  return c;
}
// ---- dusk theme (stage 2): sunset sky, lantern-lit town silhouettes ----
function makeSkyDusk() {
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#221a44'); gr.addColorStop(0.42, '#5e3a80'); gr.addColorStop(0.72, '#d9706a'); gr.addColorStop(1, '#ffc07a');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  srand(5);
  for (let i = 0; i < 90; i++) { const a = rr(0.3, 1); g.globalAlpha = a * (1 - i / 140); g.fillStyle = '#fff6e0'; circle(g, rr(0, W), rr(0, H * 0.4), rr(0.6, 1.8)); g.fill(); }
  g.globalAlpha = 1;
  const sg = g.createRadialGradient(860, 470, 20, 860, 470, 340);
  sg.addColorStop(0, 'rgba(255,214,150,0.95)'); sg.addColorStop(0.25, 'rgba(255,160,110,0.45)'); sg.addColorStop(1, 'rgba(255,140,100,0)');
  g.fillStyle = sg; g.fillRect(0, 0, W, H);
  circle(g, 860, 470, 78); g.fillStyle = '#ffd99a'; g.fill();
  for (let i = 0; i < 6; i++) brush(g, 790, 440 + i * 12, 930, 440 + i * 12 + rr(-3, 3), 3, '#e0806a', 0.35);
  for (let i = 0; i < 380; i++) { const x = rr(-80, W), y = rr(0, H * 0.85); brush(g, x, y, x + rr(60, 220), y + rr(-5, 5), rr(4, 14), rnd() < 0.5 ? '#ffd0b0' : '#2a1d50', 0.035); }
  return c;
}
function makeTown(w, baseY, col, seed, s, lanterns) {
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const houses = []; let x = 0;
  while (x < w) {
    const hw = rr(44, 92) * s, hh = rr(50, 170) * s, roof = rnd(), wins = [];
    for (let wy = 14 * s; wy < hh + 140; wy += 26 * s) for (let wx = 9 * s; wx < hw - 14 * s; wx += 18 * s) if (rnd() < 0.33) wins.push([wx, wy, rr(0.45, 0.95)]);
    houses.push({ x, hw, hh, roof, wins, ch: rr(0.55, 0.8) }); x += hw + rr(-6, 8) * s;
  }
  for (const off of [0, -w, w]) for (const h of houses) {
    const hx = h.x + off, top = baseY - h.hh;
    g.fillStyle = col; g.fillRect(hx, top, h.hw, H - top);
    if (h.roof < 0.5) { g.beginPath(); g.moveTo(hx - 5 * s, top + 1); g.lineTo(hx + h.hw / 2, top - h.hw * 0.42); g.lineTo(hx + h.hw + 5 * s, top + 1); g.closePath(); g.fill(); }
    else if (h.roof < 0.75) g.fillRect(hx + h.hw * h.ch, top - 20 * s, 9 * s, 20 * s);
    else { g.fillRect(hx + h.hw * 0.4, top - 34 * s, 4 * s, 34 * s); circle(g, hx + h.hw * 0.4 + 2 * s, top - 36 * s, 4 * s); g.fill(); }
    for (const [wx, wy, a] of h.wins) {
      g.fillStyle = `rgba(255,${200 + Math.round(a * 20)},120,${a})`; g.fillRect(hx + wx, top + wy, 8 * s, 11 * s);
    }
  }
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 900; i++) dab(g, rr(0, w), rr(baseY - 200 * s, H), rr(6, 18) * s, rnd() < 0.5 ? '#ffffff' : '#000000', 0.035);
  g.globalCompositeOperation = 'source-over';
  if (lanterns) {
    const cols = ['#ffd45a', '#ff7a5a', '#8ff3ff', '#ffb0e0'];
    for (let i = 0; i < 9; i++) {
      const x1 = rr(0, w), x2 = x1 + rr(180, 320), y1 = baseY - rr(60, 150) * s, y2 = y1 + rr(-30, 30), sag = rr(25, 45);
      for (const off of [0, -w, w]) {
        g.strokeStyle = 'rgba(20,12,24,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x1 + off, y1);
        g.quadraticCurveTo((x1 + x2) / 2 + off, (y1 + y2) / 2 + sag * 2, x2 + off, y2); g.stroke();
        for (let k = 1; k < 9; k++) {
          const t = k / 9, lx = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2 + off;
          const ly = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * ((y1 + y2) / 2 + sag * 2) + t * t * y2;
          const lc = cols[(i + k) % cols.length];
          const gg = g.createRadialGradient(lx, ly + 6, 1, lx, ly + 6, 16); gg.addColorStop(0, lc); gg.addColorStop(1, 'rgba(255,200,120,0)');
          g.globalAlpha = 0.55; g.fillStyle = gg; circle(g, lx, ly + 6, 16); g.fill(); g.globalAlpha = 1;
          ell(g, lx, ly + 6, 4.5, 6); g.fillStyle = lc; g.fill(); g.strokeStyle = '#241828'; g.lineWidth = 1.5; g.stroke();
        }
      }
    }
  }
  return c;
}
function makeSkyStorm() {
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#0d0e22'); gr.addColorStop(0.5, '#262350'); gr.addColorStop(1, '#4b3d70');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  srand(9);
  const mg = g.createRadialGradient(300, 140, 10, 300, 140, 220); mg.addColorStop(0, 'rgba(200,190,255,0.35)'); mg.addColorStop(1, 'rgba(200,190,255,0)');
  g.fillStyle = mg; g.fillRect(0, 0, W, H);
  // a frozen bolt of lightning far away
  g.strokeStyle = 'rgba(200,220,255,0.5)'; g.lineWidth = 3; g.beginPath(); let x = 900, y = 0; g.moveTo(x, y);
  while (y < 360) { x += rr(-30, 30); y += rr(20, 40); g.lineTo(x, y); } g.stroke();
  for (let i = 0; i < 380; i++) { const bx = rr(-80, W), by = rr(0, H * 0.85); brush(g, bx, by, bx + rr(60, 220), by + rr(-5, 5), rr(4, 14), rnd() < 0.5 ? '#8a7ad0' : '#0a0a1a', 0.04); }
  return c;
}
function makeSkyVolcano() {
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#1a0a14'); gr.addColorStop(0.45, '#4a1420'); gr.addColorStop(0.8, '#a2361c'); gr.addColorStop(1, '#f07a2a');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  srand(13);
  // smoky haze + distant erupting volcano glow
  const vg = g.createRadialGradient(820, 430, 20, 820, 430, 380); vg.addColorStop(0, 'rgba(255,170,70,0.6)'); vg.addColorStop(1, 'rgba(255,90,40,0)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) dab(g, rr(0, W), rr(0, H * 0.5), rr(30, 90), rnd() < 0.5 ? '#2a0e16' : '#5a1e22', 0.12);
  for (let i = 0; i < 380; i++) { const bx = rr(-80, W), by = rr(0, H * 0.85); brush(g, bx, by, bx + rr(60, 220), by + rr(-5, 5), rr(4, 14), rnd() < 0.5 ? '#ff8a4a' : '#12060a', 0.035); }
  return c;
}
function makeVolcanoes(w, baseY, col, seed, s) { // jagged peaks with a lava glow at some tops
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const peaks = []; let x = 0;
  while (x < w) { const pw = rr(260, 520) * s, ph = rr(140, 300) * s; peaks.push({ x, pw, ph, lava: rnd() < 0.5 }); x += pw * rr(0.6, 0.9); }
  for (const off of [0, -w, w]) for (const pk of peaks) {
    const px = pk.x + off, cx = px + pk.pw / 2, top = baseY - pk.ph, crater = pk.pw * 0.08;
    g.fillStyle = col; g.beginPath(); g.moveTo(px, H); g.lineTo(px, baseY); g.lineTo(cx - crater, top); g.lineTo(cx + crater, top); g.lineTo(px + pk.pw, baseY); g.lineTo(px + pk.pw, H); g.closePath(); g.fill();
    if (pk.lava) {
      const lg = g.createRadialGradient(cx, top, 2, cx, top, 60 * s); lg.addColorStop(0, 'rgba(255,190,80,0.9)'); lg.addColorStop(1, 'rgba(255,90,30,0)');
      g.fillStyle = lg; g.fillRect(cx - 60 * s, top - 60 * s, 120 * s, 120 * s);
      g.strokeStyle = 'rgba(255,140,50,0.8)'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(cx, top); g.quadraticCurveTo(cx + rr(-30, 30) * s, top + pk.ph * 0.4, cx + rr(-60, 60) * s, baseY); g.stroke();
    }
  }
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 900; i++) dab(g, rr(0, w), rr(baseY - 300 * s, H), rr(6, 18) * s, rnd() < 0.5 ? '#ff9a5a' : '#000000', 0.04);
  g.globalCompositeOperation = 'source-over';
  return c;
}
function makeSkyNight() {
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#070b24'); gr.addColorStop(0.55, '#182656'); gr.addColorStop(1, '#2c3f78');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  srand(17);
  for (let i = 0; i < 220; i++) { g.globalAlpha = rr(0.25, 1) * (1 - i / 300); g.fillStyle = rnd() < 0.15 ? '#ffe9b0' : '#ffffff'; circle(g, rr(0, W), rr(0, H * 0.6), rr(0.6, 1.9)); g.fill(); }
  g.globalAlpha = 1;
  // big full moon with a soft halo and craters
  const mg = g.createRadialGradient(960, 160, 40, 960, 160, 300); mg.addColorStop(0, 'rgba(220,230,255,0.45)'); mg.addColorStop(1, 'rgba(220,230,255,0)');
  g.fillStyle = mg; g.fillRect(0, 0, W, H);
  circle(g, 960, 160, 78); const mm = g.createRadialGradient(940, 140, 10, 960, 160, 80); mm.addColorStop(0, '#fffdf0'); mm.addColorStop(1, '#d8dcf0'); g.fillStyle = mm; g.fill();
  for (const [cx, cy, r] of [[930, 140, 14], [985, 185, 10], [995, 130, 7], [945, 195, 8]]) { circle(g, cx, cy, r); g.fillStyle = 'rgba(160,170,210,0.35)'; g.fill(); }
  for (let i = 0; i < 300; i++) { const bx = rr(-80, W), by = rr(0, H * 0.85); brush(g, bx, by, bx + rr(60, 220), by + rr(-5, 5), rr(4, 14), rnd() < 0.5 ? '#6a80c8' : '#04061a', 0.035); }
  return c;
}
// ---- factory theme (Stage 6 Rust Works) ----
function makeSkyFactory() {
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#2e2320'); gr.addColorStop(0.5, '#6e4230'); gr.addColorStop(1, '#c98a50');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  srand(19);
  const sg = g.createRadialGradient(330, 300, 10, 330, 300, 240); sg.addColorStop(0, 'rgba(255,200,120,0.55)'); sg.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = sg; g.fillRect(0, 0, W, H);
  circle(g, 330, 300, 55); g.fillStyle = 'rgba(255,215,150,0.75)'; g.fill(); // hazy sun through the smog
  for (let i = 0; i < 70; i++) dab(g, rr(0, W), rr(0, H * 0.6), rr(40, 110), rnd() < 0.5 ? '#4a3430' : '#8a6050', 0.1);
  for (let i = 0; i < 380; i++) { const bx = rr(-80, W), by = rr(0, H * 0.85); brush(g, bx, by, bx + rr(60, 220), by + rr(-5, 5), rr(4, 14), rnd() < 0.5 ? '#e0a070' : '#1a1210', 0.035); }
  return c;
}
function makeFactorySkyline(w, baseY, col, seed, s, glow) {
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const blocks = []; let x = 0;
  while (x < w) {
    const bw = rr(90, 220) * s, bh = rr(70, 190) * s, stacks = [];
    for (let k = 0; k < Math.floor(rr(0, 3)); k++) stacks.push({ dx: rr(0.15, 0.85) * bw, sw: rr(12, 22) * s, sh: rr(60, 150) * s });
    const saw = rnd() < 0.5, wins = [];
    for (let wy = 16 * s; wy < bh - 10 * s; wy += 24 * s) for (let wx = 10 * s; wx < bw - 16 * s; wx += 20 * s) if (rnd() < 0.25) wins.push([wx, wy, rr(0.3, 0.8)]);
    blocks.push({ x, bw, bh, stacks, saw, wins }); x += bw + rr(-10, 6) * s;
  }
  for (const off of [0, -w, w]) for (const b of blocks) {
    const bx = b.x + off, top = baseY - b.bh;
    g.fillStyle = col; g.fillRect(bx, top, b.bw, H - top);
    if (b.saw) { g.beginPath(); for (let k = 0; k < 4; k++) { const sx = bx + k * b.bw / 4; g.moveTo(sx, top); g.lineTo(sx + b.bw / 4, top - 22 * s); g.lineTo(sx + b.bw / 4, top); } g.fill(); } // saw-tooth roof
    for (const st of b.stacks) {
      g.fillRect(bx + st.dx, top - st.sh, st.sw, st.sh);
      g.fillRect(bx + st.dx - 3 * s, top - st.sh, st.sw + 6 * s, 6 * s);
      g.globalAlpha = 0.3; for (let k = 0; k < 6; k++) dab(g, bx + st.dx + st.sw / 2 + k * 10 * s, top - st.sh - 14 * s - k * 16 * s, (10 + k * 5) * s, '#9a8a80', 1); g.globalAlpha = 1;
    }
    if (glow) for (const [wx, wy, a] of b.wins) { g.fillStyle = `rgba(255,170,80,${a})`; g.fillRect(bx + wx, top + wy, 9 * s, 12 * s); }
  }
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 800; i++) dab(g, rr(0, w), rr(baseY - 300 * s, H), rr(6, 18) * s, rnd() < 0.5 ? '#c08060' : '#000000', 0.04);
  g.globalCompositeOperation = 'source-over';
  return c;
}
function makeGirders(w, baseY, col, seed) { // steel truss silhouettes up close
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  g.strokeStyle = col; g.fillStyle = col;
  for (let x = 0; x < w; x += rr(260, 420)) {
    const top = baseY - rr(120, 260), wdt = rr(40, 60);
    g.fillRect(x, top, 8, H - top); g.fillRect(x + wdt, top, 8, H - top);
    g.lineWidth = 5; g.beginPath();
    for (let y = top; y < H; y += wdt) { g.moveTo(x + 4, y); g.lineTo(x + wdt + 4, y + wdt); g.moveTo(x + wdt + 4, y); g.lineTo(x + 4, y + wdt); }
    g.stroke();
    g.fillRect(x - 30, top - 10, wdt + 70, 12); // crossbeam
  }
  g.fillRect(0, baseY + 40, w, H - baseY - 40);
  return c;
}
// ---- snow theme (Stage 7 Frost Summit) ----
function makeSkySnow() {
  const c = mk(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#081634'); gr.addColorStop(0.5, '#1f4a7a'); gr.addColorStop(1, '#8cc4e0');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  srand(23);
  for (let i = 0; i < 160; i++) { g.globalAlpha = rr(0.2, 0.9) * (1 - i / 220); g.fillStyle = '#ffffff'; circle(g, rr(0, W), rr(0, H * 0.45), rr(0.6, 1.6)); g.fill(); }
  g.globalAlpha = 1;
  // aurora: soft ribbons of green, teal and violet light
  for (const [col, y0, amp, ph] of [['120,255,190', 120, 40, 0], ['90,220,255', 170, 34, 1.7], ['190,140,255', 90, 28, 3.1]]) {
    for (let x = -40; x < W + 40; x += 6) {
      const y = y0 + Math.sin(x / 180 + ph) * amp + Math.sin(x / 63 + ph * 2) * 10;
      const ag = g.createLinearGradient(0, y - 70, 0, y + 10); ag.addColorStop(0, `rgba(${col},0)`); ag.addColorStop(0.8, `rgba(${col},0.16)`); ag.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = ag; g.fillRect(x, y - 70, 7, 80);
    }
  }
  for (let i = 0; i < 300; i++) { const bx = rr(-80, W), by = rr(0, H * 0.85); brush(g, bx, by, bx + rr(60, 220), by + rr(-5, 5), rr(4, 14), rnd() < 0.5 ? '#bfe8ff' : '#061026', 0.03); }
  return c;
}
function makeSnowPeaks(w, baseY, col, seed, s) { // jagged mountains with snow caps
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const peaks = []; let x = 0;
  while (x < w) { const pw = rr(280, 520) * s, ph = rr(160, 320) * s; peaks.push({ x, pw, ph, off: rr(-0.15, 0.15) }); x += pw * rr(0.55, 0.85); }
  for (const off of [0, -w, w]) for (const pk of peaks) {
    const px = pk.x + off, cx = px + pk.pw * (0.5 + pk.off), top = baseY - pk.ph;
    g.fillStyle = col; g.beginPath(); g.moveTo(px, H); g.lineTo(px, baseY); g.lineTo(cx, top); g.lineTo(px + pk.pw, baseY); g.lineTo(px + pk.pw, H); g.closePath(); g.fill();
    // snow cap with a zig-zag lower edge
    const k = 0.38, lx = cx - (cx - px) * k, rx = cx + (px + pk.pw - cx) * k, ly = top + pk.ph * k;
    g.fillStyle = '#eef8ff'; g.beginPath(); g.moveTo(cx, top); g.lineTo(rx, ly);
    for (let i = 1; i <= 5; i++) g.lineTo(rx + (lx - rx) * i / 5, ly + (i % 2 ? 16 : -4) * s);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(120,160,210,0.45)'; g.beginPath(); g.moveTo(cx, top); g.lineTo(rx, ly); g.lineTo(cx + 6, ly + 10 * s); g.closePath(); g.fill(); // shaded side
  }
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 900; i++) dab(g, rr(0, w), rr(baseY - 340 * s, H), rr(6, 18) * s, rnd() < 0.5 ? '#ffffff' : '#0a1a33', 0.04);
  g.globalCompositeOperation = 'source-over';
  const mg = g.createLinearGradient(0, baseY - 20, 0, H); mg.addColorStop(0, 'rgba(200,230,255,0)'); mg.addColorStop(1, 'rgba(200,230,255,0.5)');
  g.fillStyle = mg; g.fillRect(0, 0, w, H);
  return c;
}
function makeLayers(theme) {
  if (theme === 'cave') return {
    sky: makeSkyCave(), clouds: makeCaveMist(),
    far: makeCaveFar(2560, 470, 131),
    mid: makeCaveLake(2560, 560, 133),
    near: makeCaveNear(2560, 610, 137),
  };
  if (theme === 'carnival') return {
    sky: makeSkyCarnival(), clouds: makeClouds('#3a1a24', '#0a0408', '#6a2a3a'),
    far: makeCarnivalFar(2560, 480, '#1c0a18', 111, 1.0),
    mid: makeCarnivalTents(2560, 560, 113, 1.0),
    near: makeCoaster(2560, 600, '#0e0618', 117),
  };
  if (theme === 'snow') return {
    sky: makeSkySnow(), clouds: makeClouds('#c8dcef', '#5a7898', '#ffffff'),
    far: makeSnowPeaks(2560, 470, '#5d7fa8', 101, 1.0),
    mid: makeRidge(2560, 520, 60, '#a8c8e4', '#6f93bc', 103, 'smid', '220,240,255'),
    near: makeRidge(2560, 610, 36, '#7c9cc4', '#3e5c86', 107, 'snear'),
  };
  if (theme === 'factory') return {
    sky: makeSkyFactory(), clouds: makeClouds('#8a6a5a', '#3a2a26', '#c0987a'),
    far: makeFactorySkyline(2560, 470, '#4a3430', 91, 0.8, false),
    mid: makeFactorySkyline(2560, 560, '#2e201e', 93, 1.1, true),
    near: makeGirders(2560, 600, '#1a1210', 95),
  };
  if (theme === 'night') return {
    sky: makeSkyNight(), clouds: makeClouds('#5a6aa0', '#1c2650', '#a8b4e8'),
    far: makeRidge(2560, 420, 100, '#1c2a58', '#2a3a6c', 29, 'far', '90,110,180'),
    mid: makeRidge(2560, 490, 55, '#15284a', '#10203c', 33, 'nmid'),
    near: makeRidge(2560, 590, 36, '#0c1a30', '#08121f', 47, 'nnear'),
  };
  if (theme === 'volcano') return {
    sky: makeSkyVolcano(), clouds: makeClouds('#6a2a2a', '#2a0e12', '#a04a30'),
    far: makeVolcanoes(2560, 470, '#3a1418', 61, 1.0),
    mid: makeRidge(2560, 520, 80, '#24090e', '#3a1210', 71, 'rock'),
    near: makeRidge(2560, 610, 50, '#14060a', '#1c080a', 83, 'rock'),
  };
  if (theme === 'storm') return {
    sky: makeSkyStorm(), clouds: makeClouds('#4a4870', '#1e1d38', '#6e6aa0'),
    far: makeRidge(2560, 400, 150, '#3b3a66', '#5a4f86', 23, 'far', '120,110,170'),
    mid: makeRidge(2560, 500, 110, '#2b2c4a', '#3a3558', 37, 'rock'),
    near: makeRidge(2560, 600, 60, '#1c1d30', '#14142a', 51, 'rock'),
  };
  if (theme === 'dusk') return {
    sky: makeSkyDusk(), clouds: makeClouds('#f6b0a8', '#7d5a95', '#ffd8b8'),
    far: makeRidge(2560, 430, 95, '#5b4b8a', '#a77aa0', 21, 'far', '255,190,170'),
    mid: makeTown(2560, 560, '#3d2c55', 61, 1.0, false),
    near: makeTown(2560, 660, '#231a33', 77, 1.6, true),
  };
  return {
    sky: makeSky(), clouds: makeClouds(),
    far: makeRidge(2560, 400, 110, '#93b3ca', '#c9d8de', 21, 'far'),
    mid: makeRidge(2560, 485, 55, '#79a571', '#4e7a52', 33, 'mid'),
    near: makeRidge(2560, 580, 36, '#44734c', '#2c4c35', 47, 'near'),
  };
}
function makeRidge(w, baseY, amp, colTop, colBot, seed, kind, mist = '255,250,235') {
  const c = mk(w, H), g = c.getContext('2d'); srand(seed);
  const n = []; for (let i = 0; i < 5; i++) n.push({ f: (i + 1) * Math.floor(rr(1, 4)), p: rr(0, 6.283), a: amp / (i + 1) });
  const hy = x => baseY - n.reduce((s, o) => s + o.a * Math.sin(o.f * 6.283 * x / w + o.p), 0);
  const gr = g.createLinearGradient(0, baseY - amp * 1.6, 0, H); gr.addColorStop(0, colTop); gr.addColorStop(1, colBot);
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= w; x += 8) g.lineTo(x, hy(x));
  g.lineTo(w, H); g.closePath(); g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 2200; i++) { const x = rr(0, w), y = rr(hy(x) - 4, H); dab(g, x, y, rr(5, 20), rnd() < 0.5 ? '#ffffff' : '#000000', 0.045); }
  for (let i = 0; i < 300; i++) { const x = rr(0, w), y = rr(hy(x), hy(x) + 120); brush(g, x, y, x + rr(-30, 30), y + rr(20, 60), rr(3, 7), '#000000', 0.05); }
  g.restore();
  for (let x = 0; x < w; x += rr(8, 22)) brush(g, x, hy(x) + 3, x + 18, hy(x + 18) + 3, rr(2, 5), '#fff6dc', 0.22);
  if (kind === 'far') {
    const mg = g.createLinearGradient(0, baseY - 20, 0, H); mg.addColorStop(0, `rgba(${mist},0)`); mg.addColorStop(1, `rgba(${mist},0.55)`);
    g.fillStyle = mg; g.fillRect(0, 0, w, H);
  }
  if (TREE_COLS[kind]) {
    const small = kind === 'mid' || kind === 'nmid' || kind === 'smid', count = small ? 34 : 22;
    for (let i = 0; i < count; i++) {
      const x = rr(0, w);
      for (const o of [0, -w, w]) tree(g, x + o, hy(x) + rr(6, 30), small ? rr(0.6, 0.9) : rr(1.0, 1.5), kind);
    }
  }
  return c;
}
// tree colours per background layer: day meadow (mid/near) and moonlit night forest (nmid/nnear)
const TREE_COLS = {
  mid: { dark: '#3f6a45', mid: '#5f8f5a', light: '#9cc37a', trunk: '#5b4a3a' },
  near: { dark: '#24402c', mid: '#33583a', light: '#5f8a4f', trunk: '#3a2c22' },
  nmid: { dark: '#14304a', mid: '#1f4a60', light: '#4a86a0', trunk: '#2a2a40' },
  nnear: { dark: '#0a1a2a', mid: '#123248', light: '#2e6280', trunk: '#141628' },
  smid: { dark: '#1f4a50', mid: '#2e6a6a', light: '#ffffff', trunk: '#3a3040', pine: true },
  snear: { dark: '#12323a', mid: '#1f4c52', light: '#ffffff', trunk: '#2a2230', pine: true },
};
function tree(g, x, y, s, kind) {
  const T = TREE_COLS[kind], dark = T.dark, mid = T.mid, light = T.light;
  if (T.pine) { // snowy pine: stacked triangles, snow on each tier
    brush(g, x, y, x, y - 30 * s, 7 * s, T.trunk, 0.9);
    for (let k = 0; k < 4; k++) {
      const ty = y - 20 * s - k * 22 * s, hw = (34 - k * 7) * s;
      g.fillStyle = k % 2 ? mid : dark; g.beginPath(); g.moveTo(x - hw, ty); g.lineTo(x, ty - 34 * s); g.lineTo(x + hw, ty); g.closePath(); g.fill();
      g.fillStyle = light; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x - hw * 0.5, ty - 17 * s); g.lineTo(x, ty - 34 * s); g.lineTo(x + hw * 0.55, ty - 16 * s);
      g.quadraticCurveTo(x, ty - 22 * s, x - hw * 0.5, ty - 17 * s); g.fill(); g.globalAlpha = 1;
    }
    return;
  }
  brush(g, x, y, x + rr(-3, 3), y - 50 * s, 9 * s, T.trunk, 0.9);
  const cy = y - 70 * s;
  for (let i = 0; i < 22; i++) dab(g, x + rr(-30, 30) * s, cy + rr(-28, 24) * s, rr(12, 22) * s, dark, 0.8);
  for (let i = 0; i < 16; i++) dab(g, x + rr(-24, 20) * s, cy + rr(-30, 10) * s, rr(10, 18) * s, mid, 0.75);
  for (let i = 0; i < 8; i++) dab(g, x + rr(-20, 6) * s, cy + rr(-32, -8) * s, rr(5, 11) * s, light, 0.6);
}

function paintDirt(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  let depth = 0; for (let k = 1; k <= 4; k++) { if (S(tx, ty - k)) depth++; else break; }
  const l = 40 - depth * 4;
  g.fillStyle = `hsl(${26 + rr(-3, 3)},42%,${l}%)`; g.fillRect(x, y, TS, TS);
  for (let i = 0; i < 14; i++) dab(g, x + rr(0, TS), y + rr(0, TS), rr(4, 10), `hsl(${rr(18, 34)},${rr(30, 50)}%,${l + rr(-10, 8)}%)`, 0.5);
  if (rnd() < 0.5) { const px = x + rr(8, 40), py = y + rr(10, 40), r = rr(3, 6); dab(g, px, py, r, '#8f8473', 0.9); dab(g, px - 1, py - 1, r * 0.5, '#d2c8b6', 0.8); }
  g.strokeStyle = '#2a1a10'; g.lineWidth = 5; g.lineCap = 'round';
  if (!S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2 + rr(-1, 1), y + TS); g.stroke(); dab(g, x + 8, y + TS / 2, 10, '#ffffff', 0.06); }
  if (!S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2 + rr(-1, 1), y + TS); g.stroke(); dab(g, x + TS - 8, y + TS / 2, 10, '#000000', 0.12); }
  if (!S(tx, ty + 1) && ty < LH - 1) { g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke(); }
}
function paintGrass(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS, L = !S(tx - 1, ty), Rr = !S(tx + 1, ty);
  const x0 = x - (L ? 5 : 0), x1 = x + TS + (Rr ? 5 : 0);
  g.fillStyle = '#2f6b2a'; g.beginPath(); g.moveTo(x0, y - 2); g.lineTo(x1, y - 2);
  for (let xx = x1; xx >= x0; xx -= 6) g.lineTo(xx, y + 12 + rr(-2, 5));
  g.closePath(); g.fill();
  g.strokeStyle = '#1d3d18'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y - 1); g.lineTo(x1, y - 1); g.stroke();
  for (let xx = x0; xx < x1; xx += 5) dab(g, xx, y + rr(1, 7), rr(5, 8), `hsl(${rr(92, 110)},${rr(45, 60)}%,${rr(36, 45)}%)`, 0.9);
  for (let i = 0; i < 10; i++) { const bx = rr(x0, x1); brush(g, bx, y + 4, bx + rr(-4, 4), y - rr(4, 11), rr(2, 3.5), `hsl(${rr(88, 105)},55%,${rr(40, 54)}%)`, 0.95); }
  for (let i = 0; i < 5; i++) { const bx = rr(x0, x1 - 10); brush(g, bx, y + 1, bx + rr(6, 12), y + rr(-1, 2), 2, '#c2e88a', 0.7); }
  if (rnd() < 0.14) { const fx = rr(x + 6, x + TS - 6); dab(g, fx, y - 8, 4, rnd() < 0.5 ? '#fff4f0' : '#ffd23f', 1); dab(g, fx, y - 8, 1.6, '#e0802a', 1); }
}
function paintStone(g, tx, ty) {
  const x = tx * TS, y = ty * TS;
  const gr = g.createLinearGradient(x, y, x + TS, y + TS); gr.addColorStop(0, '#b2bac4'); gr.addColorStop(1, '#646c78');
  rrect(g, x + 2, y + 2, TS - 4, TS - 4, 8); g.fillStyle = gr; g.fill();
  g.save(); g.clip(); for (let i = 0; i < 9; i++) dab(g, x + rr(0, TS), y + rr(0, TS), rr(4, 10), rnd() < 0.5 ? '#ffffff' : '#2b2f36', 0.14); g.restore();
  rrect(g, x + 2, y + 2, TS - 4, TS - 4, 8); g.strokeStyle = '#2b2f36'; g.lineWidth = 4; g.stroke();
  brush(g, x + 9, y + 8, x + TS - 14, y + 8, 3, '#eef3f7', 0.75);
  if (rnd() < 0.5) brush(g, x + rr(14, 34), y + rr(14, 22), x + rr(14, 34), y + rr(28, 40), 2, '#3a3f47', 0.7);
}
function paintPlank(g, tx, ty) {
  const x = tx * TS, y = ty * TS;
  g.fillStyle = '#3b2312'; g.beginPath(); g.moveTo(x + 16, y + 16); g.lineTo(x + 24, y + 30); g.lineTo(x + 32, y + 16); g.fill();
  rrect(g, x, y + 2, TS, 16, 4); g.fillStyle = '#b97d43'; g.fill();
  brush(g, x + 4, y + 8, x + TS - 6, y + 8, 2, '#8a5426', 0.8); brush(g, x + 10, y + 13, x + TS - 12, y + 13, 1.5, '#8a5426', 0.6);
  brush(g, x + 4, y + 5, x + TS - 8, y + 5, 2, '#e8b47a', 0.7);
  rrect(g, x, y + 2, TS, 16, 4); g.strokeStyle = '#3b2312'; g.lineWidth = 3; g.stroke();
  dab(g, x + 6, y + 10, 2, '#2a1a10', 1); dab(g, x + TS - 6, y + 10, 2, '#2a1a10', 1);
}
function paintSpikes(g, tx, ty) {
  const x = tx * TS, y = ty * TS;
  for (let k = 0; k < 2; k++) {
    const bx = x + k * 24;
    g.beginPath(); g.moveTo(bx + 2, y + TS); g.lineTo(bx + 12, y + TS - 30); g.lineTo(bx + 22, y + TS); g.closePath();
    const gr = g.createLinearGradient(bx, y + TS - 30, bx + 22, y + TS); gr.addColorStop(0, '#f2f5f8'); gr.addColorStop(1, '#6f7783');
    g.fillStyle = gr; g.fill(); g.strokeStyle = '#2b2f36'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
    brush(g, bx + 11, y + TS - 26, bx + 7, y + TS - 6, 2, '#ffffff', 0.6);
  }
}
// ---- rooftop tiles (dusk theme): brick walls with lit windows, terracotta roofs ----
function paintBrick(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  let depth = 0; for (let k = 1; k <= 4; k++) { if (S(tx, ty - k)) depth++; else break; }
  const l = 33 - depth * 3;
  g.fillStyle = `hsl(${14 + rr(-3, 3)},30%,${l - 8}%)`; g.fillRect(x, y, TS, TS); // mortar
  for (let r = 0; r < 4; r++) {
    const by = y + r * 12, off = ((ty * 4 + r) % 2) * 12;
    for (let bx = x - off; bx < x + TS; bx += 24) {
      const cx = Math.max(bx, x), w = Math.min(bx + 22, x + TS) - cx;
      if (w <= 2) continue;
      g.fillStyle = `hsl(${10 + rr(-6, 6)},${rr(32, 48)}%,${l + rr(-4, 5)}%)`; g.fillRect(cx + 1, by + 1, w - 1, 10);
    }
  }
  for (let i = 0; i < 6; i++) dab(g, x + rr(0, TS), y + rr(0, TS), rr(4, 10), rnd() < 0.5 ? '#ffd0a0' : '#1a0c08', 0.08);
  if (depth >= 1 && S(tx, ty + 1) && rnd() < 0.2) { // warm lit window
    const wg = g.createRadialGradient(x + 24, y + 24, 2, x + 24, y + 24, 30); wg.addColorStop(0, 'rgba(255,210,120,0.55)'); wg.addColorStop(1, 'rgba(255,210,120,0)');
    g.fillStyle = wg; g.fillRect(x - 6, y - 6, TS + 12, TS + 12);
    rrect(g, x + 13, y + 9, 22, 28, 4); g.fillStyle = '#ffcf6a'; g.fill(); g.strokeStyle = '#2a140c'; g.lineWidth = 3; g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(x + 24, y + 9); g.lineTo(x + 24, y + 37); g.moveTo(x + 13, y + 22); g.lineTo(x + 35, y + 22); g.stroke();
  }
  g.strokeStyle = '#1e0e08'; g.lineWidth = 5; g.lineCap = 'round';
  if (!S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2, y + TS); g.stroke(); }
  if (!S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2, y + TS); g.stroke(); dab(g, x + TS - 8, y + TS / 2, 10, '#000000', 0.15); }
  if (!S(tx, ty + 1) && ty < LH - 1) { g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke(); }
}
function paintRoof(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS, L = !S(tx - 1, ty), Rr = !S(tx + 1, ty);
  const x0 = x - (L ? 6 : 0), x1 = x + TS + (Rr ? 6 : 0);
  g.fillStyle = '#7a3122'; g.fillRect(x0, y - 4, x1 - x0, 20);
  for (let row = 0; row < 2; row++) for (let xx = x0 + (row ? 4 : 0); xx < x1; xx += 8) {
    g.beginPath(); g.arc(xx + 4, y + 4 + row * 8, 4.6, 0, Math.PI);
    g.fillStyle = `hsl(${12 + rr(-4, 4)},${rr(50, 62)}%,${rr(40, 50)}%)`; g.fill(); g.strokeStyle = '#3a140c'; g.lineWidth = 1.4; g.stroke();
  }
  brush(g, x0 + 3, y - 1, x1 - 3, y - 1, 3, '#f2a072', 0.7);
  g.strokeStyle = '#2a0e08'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y - 3); g.lineTo(x1, y - 3); g.stroke();
  g.beginPath(); g.moveTo(x0, y + 16); g.lineTo(x1, y + 16); g.lineWidth = 3; g.stroke();
}
// ---- storm-rock tiles (Storm Peaks) ----
function paintRock(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  let depth = 0; for (let k = 1; k <= 4; k++) { if (S(tx, ty - k)) depth++; else break; }
  const l = 30 - depth * 3;
  g.fillStyle = `hsl(${232 + rr(-6, 6)},${rr(14, 22)}%,${l}%)`; g.fillRect(x, y, TS, TS);
  for (let i = 0; i < 12; i++) dab(g, x + rr(0, TS), y + rr(0, TS), rr(4, 11), `hsl(${rr(225, 260)},${rr(12, 28)}%,${l + rr(-8, 8)}%)`, 0.5);
  if (rnd() < 0.45) brush(g, x + rr(6, 20), y + rr(6, 20), x + rr(26, 42), y + rr(24, 42), 2, '#141626', 0.6); // crack
  if (depth >= 1 && rnd() < 0.08) { // glowing crystal in the rock
    const cx = x + rr(12, 36), cy = y + rr(14, 34);
    const gl = g.createRadialGradient(cx, cy, 1, cx, cy, 18); gl.addColorStop(0, 'rgba(194,138,255,0.6)'); gl.addColorStop(1, 'rgba(194,138,255,0)'); g.fillStyle = gl; g.fillRect(cx - 18, cy - 18, 36, 36);
    g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 5, cy); g.lineTo(cx, cy + 9); g.lineTo(cx - 5, cy); g.closePath(); inked(g, '#C28AFF', 2);
  }
  g.strokeStyle = '#0c0d18'; g.lineWidth = 5; g.lineCap = 'round';
  if (!S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2 + rr(-1, 1), y + TS); g.stroke(); }
  if (!S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2 + rr(-1, 1), y + TS); g.stroke(); }
  if (!S(tx, ty + 1) && ty < LH - 1) { g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke(); }
}
function paintRockTop(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS, L = !S(tx - 1, ty), Rr = !S(tx + 1, ty);
  const x0 = x - (L ? 4 : 0), x1 = x + TS + (Rr ? 4 : 0);
  g.fillStyle = '#5d6488'; g.beginPath(); g.moveTo(x0, y - 2); g.lineTo(x1, y - 2);
  for (let xx = x1; xx >= x0; xx -= 6) g.lineTo(xx, y + 9 + rr(-2, 4));
  g.closePath(); g.fill();
  g.strokeStyle = '#0c0d18'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y - 1); g.lineTo(x1, y - 1); g.stroke();
  brush(g, x0 + 3, y + 2, x1 - 3, y + 2, 2.5, '#a9b0d8', 0.7);
  if (rnd() < 0.18) { const cx = rr(x + 8, x + TS - 8); // small crystal cluster on top
    for (const [ox, h] of [[-4, 10], [2, 15], [7, 8]]) { g.beginPath(); g.moveTo(cx + ox - 3, y); g.lineTo(cx + ox, y - h); g.lineTo(cx + ox + 3, y); g.closePath(); inked(g, '#C28AFF', 1.8); } }
  if (rnd() < 0.2) dab(g, rr(x0, x1), y + 4, 4, '#5f8a6a', 0.8); // a bit of moss
}
// ---- basalt tiles (Ember Depths): dark rock with glowing orange cracks ----
function paintBasalt(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  let depth = 0; for (let k = 1; k <= 4; k++) { if (S(tx, ty - k)) depth++; else break; }
  const l = 16 - depth * 2;
  g.fillStyle = `hsl(${350 + rr(-8, 8)},${rr(10, 20)}%,${l}%)`; g.fillRect(x, y, TS, TS);
  for (let i = 0; i < 10; i++) dab(g, x + rr(0, TS), y + rr(0, TS), rr(4, 11), `hsl(${rr(340, 370)},${rr(10, 25)}%,${l + rr(-5, 7)}%)`, 0.5);
  // hexagonal basalt joints
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(x + 12, y); g.lineTo(x + 8, y + 24); g.lineTo(x + 16, y + TS); g.moveTo(x + 8, y + 24); g.lineTo(x + 34, y + 22); g.lineTo(x + 40, y); g.moveTo(x + 34, y + 22); g.lineTo(x + 38, y + TS); g.stroke();
  if (rnd() < 0.35) { // glowing crack
    const cx = x + rr(8, 40), cy = y + rr(8, 40);
    g.strokeStyle = 'rgba(255,140,40,0.85)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + rr(-10, 10), cy + rr(6, 14)); g.lineTo(cx + rr(-12, 12), cy + rr(14, 22)); g.stroke();
    const gl = g.createRadialGradient(cx, cy + 10, 1, cx, cy + 10, 16); gl.addColorStop(0, 'rgba(255,120,40,0.35)'); gl.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gl; g.fillRect(cx - 16, cy - 6, 32, 32);
  }
  g.strokeStyle = '#050205'; g.lineWidth = 5; g.lineCap = 'round';
  if (!S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2, y + TS); g.stroke(); }
  if (!S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2, y + TS); g.stroke(); }
  if (!S(tx, ty + 1) && ty < LH - 1) { g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke(); }
}
function paintBasaltTop(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS, L = !S(tx - 1, ty), Rr = !S(tx + 1, ty);
  const x0 = x - (L ? 4 : 0), x1 = x + TS + (Rr ? 4 : 0);
  g.fillStyle = '#3a2228'; g.beginPath(); g.moveTo(x0, y - 2); g.lineTo(x1, y - 2);
  for (let xx = x1; xx >= x0; xx -= 6) g.lineTo(xx, y + 8 + rr(-2, 3));
  g.closePath(); g.fill();
  g.strokeStyle = '#050205'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y - 1); g.lineTo(x1, y - 1); g.stroke();
  brush(g, x0 + 3, y + 2, x1 - 3, y + 2, 2.5, '#ff9a5a', 0.55); // ember-lit edge
  if (rnd() < 0.15) { const ex = rr(x + 6, x + TS - 6); dab(g, ex, y - 3, 3, '#FFB347', 0.9); }
}
// ---- riveted metal tiles (Rust Works) ----
function paintMetal(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  let depth = 0; for (let k = 1; k <= 4; k++) { if (S(tx, ty - k)) depth++; else break; }
  const l = 34 - depth * 3;
  g.fillStyle = `hsl(${18 + rr(-4, 4)},${rr(10, 18)}%,${l}%)`; g.fillRect(x, y, TS, TS);
  for (let i = 0; i < 8; i++) dab(g, x + rr(0, TS), y + rr(0, TS), rr(4, 10), rnd() < 0.6 ? `hsl(${rr(16, 28)},${rr(40, 60)}%,${l + rr(-6, 4)}%)` : '#d8c8b8', 0.25); // rust
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.strokeRect(x + 2, y + 2, TS - 4, TS - 4);
  g.strokeStyle = 'rgba(255,230,200,0.18)'; g.beginPath(); g.moveTo(x + 3, y + TS - 4); g.lineTo(x + 3, y + 3); g.lineTo(x + TS - 4, y + 3); g.stroke();
  for (const [rx, ry] of [[7, 7], [TS - 7, 7], [7, TS - 7], [TS - 7, TS - 7]]) { circle(g, x + rx, y + ry, 2.6); g.fillStyle = '#2a2220'; g.fill(); circle(g, x + rx - 0.8, y + ry - 0.8, 1); g.fillStyle = 'rgba(255,230,200,0.6)'; g.fill(); }
  g.strokeStyle = '#120c0a'; g.lineWidth = 5; g.lineCap = 'round';
  if (!S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2, y + TS); g.stroke(); }
  if (!S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2, y + TS); g.stroke(); }
  if (!S(tx, ty + 1) && ty < LH - 1) { g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke(); }
}
function paintHazardTop(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS, L = !S(tx - 1, ty), Rr = !S(tx + 1, ty);
  const x0 = x - (L ? 3 : 0), x1 = x + TS + (Rr ? 3 : 0);
  g.save(); g.beginPath(); g.rect(x0, y, x1 - x0, 10); g.clip();
  for (let sx = x0 - 20; sx < x1 + 10; sx += 14) { g.fillStyle = Math.floor((sx - x0) / 14) % 2 ? '#1a1414' : '#FFC300'; g.beginPath(); g.moveTo(sx, y + 10); g.lineTo(sx + 7, y); g.lineTo(sx + 14, y); g.lineTo(sx + 7, y + 10); g.closePath(); g.fill(); }
  g.restore();
  g.strokeStyle = '#120c0a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y - 1); g.lineTo(x1, y - 1); g.moveTo(x0, y + 11); g.lineTo(x1, y + 11); g.stroke();
}
// ---- snow tiles (Frost Summit): frozen blue rock, thick snow caps, clear ice blocks ----
function paintFrostRock(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  let depth = 0; for (let k = 1; k <= 4; k++) { if (S(tx, ty - k)) depth++; else break; }
  const l = 46 - depth * 4;
  g.fillStyle = `hsl(${212 + rr(-5, 5)},${rr(22, 32)}%,${l}%)`; g.fillRect(x, y, TS, TS);
  for (let i = 0; i < 12; i++) dab(g, x + rr(0, TS), y + rr(0, TS), rr(4, 11), `hsl(${rr(200, 225)},${rr(20, 40)}%,${l + rr(-8, 10)}%)`, 0.5);
  if (rnd() < 0.4) brush(g, x + rr(6, 20), y + rr(6, 20), x + rr(26, 42), y + rr(24, 42), 2, '#1a2c48', 0.55);
  if (rnd() < 0.25) dab(g, x + rr(8, 40), y + rr(8, 40), rr(3, 6), '#e8f8ff', 0.55); // frost speck
  g.strokeStyle = '#14243F'; g.lineWidth = 5; g.lineCap = 'round';
  if (!S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2 + rr(-1, 1), y + TS); g.stroke(); }
  if (!S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2 + rr(-1, 1), y + TS); g.stroke(); }
  if (!S(tx, ty + 1) && ty < LH - 1) {
    g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke();
    if (rnd() < 0.3) { const ix = x + rr(10, 38); g.beginPath(); g.moveTo(ix - 3, y + TS); g.lineTo(ix, y + TS + rr(5, 10)); g.lineTo(ix + 4, y + TS); g.closePath(); inked(g, '#dff6ff', 1.5); } // tiny icicle
  }
}
function paintSnowTop(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS, L = !S(tx - 1, ty), Rr = !S(tx + 1, ty);
  const x0 = x - (L ? 6 : 0), x1 = x + TS + (Rr ? 6 : 0);
  g.fillStyle = '#f4fbff'; g.beginPath(); g.moveTo(x0, y + 2); g.quadraticCurveTo(x0, y - 7, x0 + 8, y - 7); g.lineTo(x1 - 8, y - 7); g.quadraticCurveTo(x1, y - 7, x1, y + 2);
  for (let xx = x1; xx >= x0; xx -= 8) g.lineTo(xx, y + 10 + rr(-2, 6)); // drippy lower edge
  g.closePath(); g.fill();
  g.strokeStyle = '#14243F'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y + 1); g.quadraticCurveTo(x0, y - 7, x0 + 8, y - 7); g.lineTo(x1 - 8, y - 7); g.quadraticCurveTo(x1, y - 7, x1, y + 1); g.stroke();
  brush(g, x0 + 4, y + 6, x1 - 4, y + 7, 3, '#a8d0ee', 0.6); // blue shade underneath
  if (rnd() < 0.3) { star(g, rr(x + 6, x + TS - 6), y - 3, 3); g.fillStyle = '#ffffff'; g.fill(); }
}
function paintIce(g, tx, ty, S) {
  const x = tx * TS, y = ty * TS;
  const gr = g.createLinearGradient(x, y, x + TS * 0.6, y + TS); gr.addColorStop(0, '#e6faff'); gr.addColorStop(0.5, '#9fdcf8'); gr.addColorStop(1, '#4a9ad4');
  g.fillStyle = gr; g.fillRect(x, y, TS, TS);
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 8, y + TS - 6); g.lineTo(x + 26, y + 8); g.stroke();
  g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 18, y + TS - 4); g.lineTo(x + 32, y + 16); g.stroke();
  if (rnd() < 0.5) { g.strokeStyle = 'rgba(20,60,110,0.35)'; g.lineWidth = 1.5; g.beginPath(); const cx = x + rr(12, 36), cy = y + rr(14, 34); g.moveTo(cx, cy); g.lineTo(cx + rr(-10, 10), cy + rr(-10, 10)); g.moveTo(cx, cy); g.lineTo(cx + rr(-10, 10), cy + rr(-10, 10)); g.stroke(); }
  const I = (a, b) => getT(a, b) === 'I';
  g.strokeStyle = '#14243F'; g.lineWidth = 4; g.lineCap = 'round';
  if (!I(tx, ty - 1)) { g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + TS, y + 1); g.stroke(); brush(g, x + 2, y + 5, x + TS - 2, y + 5, 3, '#ffffff', 0.9); }
  if (!I(tx - 1, ty) && !S(tx - 1, ty)) { g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 2, y + TS); g.stroke(); }
  if (!I(tx + 1, ty) && !S(tx + 1, ty)) { g.beginPath(); g.moveTo(x + TS - 2, y); g.lineTo(x + TS - 2, y + TS); g.stroke(); }
  if (!S(tx, ty + 1) && !I(tx, ty + 1) && ty < LH - 1) { g.beginPath(); g.moveTo(x, y + TS - 2); g.lineTo(x + TS, y + TS - 2); g.stroke(); }
}
function buildTileCanvas(theme) {
  const c = mk(LW * TS, LH * TS), g = c.getContext('2d'); srand(1234);
  const body = { dusk: paintBrick, storm: paintRock, volcano: paintBasalt, factory: paintMetal, snow: paintFrostRock, carnival: paintBoardwalk, cave: paintCaveRock }[theme] || paintDirt;
  const top = { dusk: paintRoof, storm: paintRockTop, volcano: paintBasaltTop, factory: paintHazardTop, snow: paintSnowTop, carnival: paintAwningTop, cave: paintCaveTop }[theme] || paintGrass;
  const S = (tx, ty) => { const ch = getT(tx, ty); return ch === '#' || ch === '=' || ch === '<' || ch === '>' || ch === 'I'; };
  for (let ty = 0; ty < LH; ty++) for (let tx = 0; tx < LW; tx++) {
    const ch = tiles[ty][tx];
    if (ch === '#') body(g, tx, ty, S);
    else if (ch === '=') paintStone(g, tx, ty);
    else if (ch === '-') paintPlank(g, tx, ty);
    else if (ch === '^') paintSpikes(g, tx, ty);
    else if (ch === 'I') paintIce(g, tx, ty, (a, b) => { const c2 = getT(a, b); return c2 === '#' || c2 === '='; });
  }
  for (let ty = 0; ty < LH; ty++) for (let tx = 0; tx < LW; tx++) if (tiles[ty][tx] === '#' && !S(tx, ty - 1)) top(g, tx, ty, S);
  if (theme === 'night') { // moonlight: the meadow grass and earth, washed in cool blue
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(22,34,96,0.5)'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
  }
  return c;
}
function makeFX() {
  const c = mk(W, H), g = c.getContext('2d');
  const d = g.createImageData(W, H);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = v; d.data[i + 1] = v * 0.95; d.data[i + 2] = v * 0.85; d.data[i + 3] = 13; }
  g.putImageData(d, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(40,20,5,0)'); vg.addColorStop(1, 'rgba(40,20,5,0.38)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return c;
}

// =====================================================================
//  CHARACTER PAINTING (placeholder hero, enemies, boss)
// =====================================================================
function limb(g, x, y, a1, l1, a2, l2, w, col) {
  const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1;
  const fx = kx + Math.sin(a2) * l2, fy = ky + Math.cos(a2) * l2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x, y); g.lineTo(kx, ky); g.lineTo(fx, fy);
  g.strokeStyle = OUT; g.lineWidth = w + 5; g.stroke();
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
  return { fx, fy };
}
function scarf(g, spd) {
  const wind = Math.min(1, spd / 400), t = G.clock;
  for (const [len, ph, w] of [[1, 0, 6], [0.75, 1.7, 5]]) {
    g.beginPath(); g.moveTo(0, 0);
    for (let i = 1; i <= 7; i++) {
      g.lineTo(-i * 4.2 * len * (0.55 + wind * 0.85), i * (1 - wind) * 2.3 * len + Math.sin(t * 12 - i * 0.9 + ph) * (1.2 + i * 0.5) * (0.35 + wind));
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = OUT; g.lineWidth = w + 4; g.stroke();
    g.strokeStyle = '#f08a24'; g.lineWidth = w; g.stroke();
  }
}
function heroState(p) {
  return p.dashing ? 'dash' : p.sliding ? 'slide' : p.wallSlide ? 'wall' : !p.onGround ? (p.vy < 0 ? 'jump' : 'fall') : Math.abs(p.vx) > 40 ? 'run' : 'idle';
}
function drawHero(g, p, alpha = 1) {
  if (p.cannon) return; // hidden inside the snake cannon
  const spd = Math.abs(p.vx), t = p.anim, st = heroState(p);
  g.save();
  g.translate(p.x + p.w / 2, p.y + p.h);
  if (p.big && alpha === 1) { // magic-berry glow
    const gl = g.createRadialGradient(0, -130, 10, 0, -130, 190); gl.addColorStop(0, 'rgba(255,90,170,0.3)'); gl.addColorStop(1, 'rgba(232,255,122,0)');
    g.fillStyle = gl; circle(g, 0, -130, 190); g.fill();
  }
  g.globalAlpha = alpha;
  if (alpha === 1 && p.inv > 0 && G.state === 'play' && Math.floor(p.inv * 16) % 2 === 0) g.globalAlpha = 0.4;
  g.scale(p.facing * p.sx, p.sy);
  if (p.big) g.scale(5, 5); // the magic berry makes you 5 times bigger (looks only: you still fit through the same gaps)
  if (G.state === 'dying' && p === G.player) g.rotate(G.clock * 10);

  let lF = 0.08, bF = 0, lB = -0.08, bB = 0, aF = 0.15, eF = 0.45, aB = -0.1, eB = 0.3, lean = 0, hip = -29, bob = 0;
  switch (st) {
    case 'idle': bob = Math.sin(G.clock * 3) * 1.2; break;
    case 'run': { const s = Math.sin(t);
      lF = s * 0.9; lB = -s * 0.9; bF = 0.3 + 0.9 * Math.max(0, Math.cos(t)); bB = 0.3 + 0.9 * Math.max(0, -Math.cos(t));
      aF = -s * 0.95; aB = s * 0.95; eF = aF + 1.3; eB = aB + 1.3; lean = 0.2; bob = -Math.abs(Math.cos(t)) * 3; break; }
    case 'jump': lF = 0.9; bF = 1.6; lB = -0.25; bB = 0.5; aF = 2.6; eF = 2.9; aB = -0.7; eB = -0.3; lean = 0.05; break;
    case 'fall': lF = 0.35; bF = 0.7; lB = -0.2; bB = 0.3; aF = 1.9; eF = 2.3; aB = -1.8; eB = -1.4; break;
    case 'wall': lF = 0.6; bF = 1.3; lB = 0.25; bB = 0.9; aF = 2.7; eF = 2.9; aB = 1.6; eB = 2.2; lean = -0.1; break;
    case 'dash': lF = 1.1; bF = 0.5; lB = -1.0; bB = 0.7; aF = -1.3; eF = -1.0; aB = -1.5; eB = -1.2; lean = 0.55; break;
    case 'slide': hip = -12; lF = 1.45; bF = 0.05; lB = 1.15; bB = 0.9; aF = 0.9; eF = 1.3; aB = -0.6; eB = -0.3; lean = -1.0; break;
  }
  if (p.attackT > 0) { aF = 1.57; eF = 1.57; lean += 0.12; }
  else if (p.shootT > 0) { aF = 1.45; eF = 1.6; }
  if (p.cheer || (G.state === 'clear' && p === G.player)) {
    const s = Math.sin(G.clock * 10) * 0.3;
    aF = 2.7 + s; eF = aF + 0.2; aB = 2.5 - s; eB = aB + 0.2; bob = -Math.abs(Math.sin(G.clock * 5)) * 5; lean = 0;
  }
  hip =(st === 'slide' ? -9 : -13) + bob * 0.7;

  const C = CHARS[p.ch || 0];
  const cheering = p.cheer || (G.state === 'clear' && p === G.player);
  // ---- real sprite sheet supplied by the artist (see CHARS[].sheet) ----
  if (C.ok) {
    const dying = G.state === 'dying' && p === G.player;
    const pick = (...names) => { for (const nm of names) if (C.rows[nm]) return [nm, ...C.rows[nm]]; return ['idle', ...C.rows.idle]; };
    let anim = pick('idle'), fr = Math.floor(G.clock * 6);
    if (dying) { anim = pick('defeat', 'hurt', 'jump'); fr = Math.min(anim[2] - 1, Math.floor((1.6 - G.dieT) * 4)); }
    else if (cheering) anim = pick('cheer', 'wave', 'idle');
    else if (p.inv > 1.1) { anim = pick('hurt', 'jump'); fr = Math.floor((1.4 - p.inv) * 13); }
    else if (p.attackT > 0) { anim = pick('attack', 'cheer', 'wave'); fr = Math.floor((0.22 - p.attackT) / 0.22 * anim[2]); }
    else if (st === 'run' || st === 'dash' || st === 'slide') { anim = spd < 220 ? pick('walk', 'run') : pick('run', 'walk'); fr = Math.floor(t * 0.8); }
    else if (st === 'jump' || st === 'fall' || st === 'wall') { anim = pick('jump'); fr = p.vy < -300 ? 1 : p.vy < 200 ? 2 : 3; }
    const F = 64, size = 78, row = anim[1], n = anim[2];
    g.rotate(st === 'slide' ? -0.9 : st === 'dash' ? 0.3 : 0);
    if (p.flip > 0) g.rotate((1 - p.flip / 0.4) * Math.PI * 2);
    g.drawImage(C.img, (clamp(fr, 0, 99) % n) * F, row * F, F, F, -size / 2, -size + 4, size, size);
    g.restore(); return;
  }
  if (p.flip > 0) { g.translate(0, -26); g.rotate((1 - p.flip / 0.4) * Math.PI * 2); g.translate(0, 26); }
  const k = { lF, bF, lB, bB, aF, eF, aB, eB, lean, hip, spd, alpha, cheering };
  if (C.id === 'mama') drawMama(g, p, st, k);
  else if (C.id === 'bottle') drawBottleguy(g, p, st, k);
  else drawDeerbrush(g, p, st, k);
  g.restore();
}

// ---- Deerbrush67, painted from the character plan sheet ----
const DB = { body: '#FFD43B', belly: '#FFF2C2', antler: '#80512D', ink: '#242424', cheek: '#FFA726', shade: '#E9A91F', light: '#FFE98A' };
function dbInk(g, fill, lw = 3) { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = DB.ink; g.stroke(); }
function dbLimb(g, x, y, a1, l1, a2, l2, w, col) {
  const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1, fx = kx + Math.sin(a2) * l2, fy = ky + Math.cos(a2) * l2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x, y); g.lineTo(kx, ky); g.lineTo(fx, fy);
  g.strokeStyle = DB.ink; g.lineWidth = w + 5; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke();
  return { fx, fy };
}
function antler(g, pts, branches, w) {
  const path = () => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    for (const b of branches) { g.moveTo(b[0], b[1]); g.lineTo(b[2], b[3]); } };
  g.lineCap = 'round'; g.lineJoin = 'round';
  path(); g.strokeStyle = DB.ink; g.lineWidth = w + 5; g.stroke();
  path(); g.strokeStyle = DB.antler; g.lineWidth = w; g.stroke();
  g.beginPath(); g.moveTo(pts[0][0] + 1, pts[0][1] - 2); g.lineTo(pts[1][0] + 1, pts[1][1] + 1); g.strokeStyle = 'rgba(255,220,170,0.35)'; g.lineWidth = 2; g.stroke();
}
function ear(g, x, y, ang, len) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -8, len, 0); g.quadraticCurveTo(len * 0.5, 8, 0, 0); dbInk(g, DB.body, 2.5);
  g.beginPath(); g.moveTo(3, 0); g.quadraticCurveTo(len * 0.5, -4, len - 4, 0); g.quadraticCurveTo(len * 0.5, 4, 3, 0); g.fillStyle = DB.belly; g.fill();
  g.restore();
}
function drawDeerbrush(g, p, st, k) {
  const { lF, bF, lB, bB, aF, eF, aB, eB, lean, hip, spd } = k;
  const dying = G.state === 'dying' && p === G.player;
  const hurt = !dying && p.inv > 1.05;
  const fierce = p.attackT > 0 || p.dashing;
  const wob = Math.sin(G.clock * 14) * Math.min(1, spd / 300);
  // back arm + tail (torso frame)
  g.save(); g.translate(0, hip); g.rotate(lean);
  let h = dbLimb(g, -6, -7, aB, 7, eB, 7, 8, DB.shade); circle(g, h.fx, h.fy, 4.2); dbInk(g, DB.shade, 2.5);
  g.beginPath(); g.ellipse(-15, -6, 6, 4.5, -0.6 + wob * 0.3, 0, 6.283); dbInk(g, DB.belly, 2.5);
  g.restore();
  // stubby legs
  let f = dbLimb(g, -5, hip, lB * 0.8, 6, lB * 0.8 - bB * 0.6, 6, 10, DB.shade); ell(g, f.fx + 2, f.fy - 1, 6.5, 4); dbInk(g, '#C98A1E', 2.5);
  f = dbLimb(g, 5, hip, lF * 0.8, 6, lF * 0.8 - bF * 0.6, 6, 10, DB.body); ell(g, f.fx + 2, f.fy - 1, 6.5, 4); dbInk(g, '#E09A22', 2.5);
  // body
  g.save(); g.translate(0, hip); g.rotate(lean);
  const bg = g.createRadialGradient(-4, -16, 3, 0, -8, 20); bg.addColorStop(0, DB.light); bg.addColorStop(0.55, DB.body); bg.addColorStop(1, DB.shade);
  ell(g, 0, -6, 14, 12); dbInk(g, bg);
  ell(g, 4, -4, 7.5, 8.5); g.fillStyle = DB.belly; g.fill();
  // front arm sits under the head (head covers raised arms, like the sheet's chibi look)
  const armF = () => { const hh = dbLimb(g, 6, -7, aF, 7, eF, 7, 8, DB.body); circle(g, hh.fx, hh.fy, 4.8); dbInk(g, DB.body, 2.5); return hh; };
  if (!(p.attackT > 0)) h = armF();
  // head (big chibi head)
  const hx = 3, hy = -25;
  ear(g, hx - 15, hy - 3, Math.PI + 0.45 + wob * 0.15, 15);
  antler(g, [[hx - 7, hy - 15], [hx - 11, hy - 25], [hx - 17, hy - 30]], [[hx - 11, hy - 25, hx - 5, hy - 32], [hx - 14, hy - 28, hx - 20, hy - 26]], 4.5);
  const hg = g.createRadialGradient(hx - 6, hy - 8, 3, hx, hy, 22); hg.addColorStop(0, DB.light); hg.addColorStop(0.6, DB.body); hg.addColorStop(1, DB.shade);
  circle(g, hx, hy, 19); dbInk(g, hg, 3.2);
  // little tuft on the forehead, like the sheet
  g.beginPath(); g.moveTo(hx - 4, hy - 17); g.quadraticCurveTo(hx, hy - 25, hx + 3, hy - 17); g.quadraticCurveTo(hx + 6, hy - 23, hx + 8, hy - 16); dbInk(g, DB.body, 2.5);
  antler(g, [[hx + 7, hy - 16], [hx + 9, hy - 26], [hx + 6, hy - 33]], [[hx + 9, hy - 26, hx + 16, hy - 31], [hx + 8, hy - 29, hx + 2, hy - 31]], 4.5);
  ear(g, hx + 17, hy - 4, -0.4 - wob * 0.15, 13);
  // face
  ell(g, hx + 8, hy + 9, 7.5, 5); g.fillStyle = DB.belly; g.fill();
  circle(g, hx - 2, hy + 6, 3.6); g.fillStyle = 'rgba(255,167,38,0.75)'; g.fill();
  circle(g, hx + 17, hy + 6, 2.8); g.fill();
  g.strokeStyle = DB.ink; g.fillStyle = DB.ink; g.lineCap = 'round'; g.lineWidth = 2.2;
  const eyeX = [hx + 3.5, hx + 11];
  if (dying) {
    for (const ex of eyeX) { g.beginPath(); g.moveTo(ex - 2.5, hy - 2.5); g.lineTo(ex + 2.5, hy + 2.5); g.moveTo(ex + 2.5, hy - 2.5); g.lineTo(ex - 2.5, hy + 2.5); g.stroke(); }
  } else if (hurt) {
    for (const [ex, d] of [[eyeX[0], 1], [eyeX[1], -1]]) { g.beginPath(); g.moveTo(ex - 2.5 * d, hy - 2.5); g.lineTo(ex + 2 * d, hy); g.lineTo(ex - 2.5 * d, hy + 2.5); g.stroke(); }
  } else {
    for (const ex of eyeX) { ell(g, ex, hy, 2.6, 3.8); g.fill(); }
    g.fillStyle = '#fff'; for (const ex of eyeX) { circle(g, ex + 0.9, hy - 1.4, 1.1); g.fill(); }
    if (fierce) { g.lineWidth = 2; g.beginPath(); g.moveTo(eyeX[0] - 3, hy - 6); g.lineTo(eyeX[0] + 2.5, hy - 4.5); g.moveTo(eyeX[1] + 3, hy - 6.5); g.lineTo(eyeX[1] - 2, hy - 4.5); g.stroke(); }
  }
  // mouth: open happy smile while moving/attacking, small smile at rest
  if (fierce || st === 'jump' || st === 'run' || hurt || dying) {
    g.beginPath(); g.moveTo(hx + 4.5, hy + 7); g.quadraticCurveTo(hx + 8, hy + (hurt || dying ? 9 : 14), hx + 11.5, hy + 7); g.closePath(); dbInk(g, '#7a2a1c', 1.8);
    if (!hurt && !dying) { ell(g, hx + 8, hy + 10.5, 2.4, 1.4); g.fillStyle = '#ff8a7a'; g.fill(); }
  } else { g.beginPath(); g.moveTo(hx + 5.5, hy + 7.5); g.quadraticCurveTo(hx + 8, hy + 10, hx + 10.5, hy + 7.5); g.strokeStyle = DB.ink; g.lineWidth = 2; g.stroke(); }
  // punching arm goes in front of the head
  if (p.attackT > 0) h = armF();
  // golden swoosh on attack (from the sheet's attack frames)
  if (p.attackT > 0.04) {
    const k2 = 1 - p.attackT / 0.22;
    g.save(); g.translate(h.fx + 6, h.fy); g.globalAlpha = Math.min(1, k.alpha) * (1 - k2 * 0.6);
    g.beginPath(); g.arc(0, 0, 26, -1.2 + k2 * 0.4, 1.1 + k2 * 0.4); g.arc(-6, 0, 18, 1.0 + k2 * 0.4, -1.1 + k2 * 0.4, true); g.closePath();
    const sg = g.createLinearGradient(-10, -20, 26, 20); sg.addColorStop(0, '#FFF2C2'); sg.addColorStop(1, '#FFA726');
    g.fillStyle = sg; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(36,36,36,0.6)'; g.stroke();
    g.restore();
  }
  g.restore();
}

// ---- MAMA, painted from the character plan sheet ----
const MM = { hair: '#1A1A1A', skin: '#FFD9C2', blush: '#FF9E9E', shirt: '#2E9B49', jeans: '#3E6FA5', shoe: '#FFFFFF',
  red: '#EF4C3C', orange: '#F79A00', yellow: '#FFD200', green: '#34C759', pom: '#FFD43B', ink: '#2B2B2B' };
function mmInk(g, fill, lw = 3) { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = MM.ink; g.lineJoin = 'round'; g.stroke(); }
function partyHat(g, x, y, ang, kind) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const cone = () => { g.beginPath(); g.moveTo(-8, 0); g.lineTo(0, -20); g.lineTo(8, 0); g.quadraticCurveTo(0, 3, -8, 0); g.closePath(); };
  // Rainbow Party hat (new MAMA sheet): red, orange, yellow, green bands from tip to brim
  g.save(); cone(); g.clip();
  // band edges chosen so each colour shows a similar area on the narrowing cone
  const bands = [[MM.red, -22, -11], [MM.orange, -11, -6.5], [MM.yellow, -6.5, -2.5], [MM.green, -2.5, 4]];
  for (const [c, y0, y1] of bands) { g.fillStyle = c; g.fillRect(-12, y0, 24, y1 - y0 + 0.5); }
  g.strokeStyle = 'rgba(43,43,43,0.35)'; g.lineWidth = 1;
  for (const y of [-11, -6.5, -2.5]) { g.beginPath(); g.moveTo(-12, y); g.lineTo(12, y); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(-1, -18); g.lineTo(-6, -1); g.lineTo(-3.5, -1); g.lineTo(0.5, -16); g.closePath(); g.fill();
  g.restore();
  cone(); g.lineWidth = 2.5; g.strokeStyle = MM.ink; g.stroke();
  circle(g, 0, -21, 4.8); mmInk(g, MM.pom, 2.2);
  circle(g, -1.5, -22.5, 1.5); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();
  g.restore();
}
function drawMama(g, p, st, k) {
  const { lF, bF, lB, bB, aF, eF, aB, eB, lean, hip, cheering } = k;
  const dying = G.state === 'dying' && p === G.player;
  const hurt = !dying && p.inv > 1.05;
  const fierce = p.attackT > 0 || p.dashing;
  const waving = st === 'idle' && !cheering && !fierce && !hurt && (G.clock % 4) < 1.2;
  // raised arms swing out to the sides so the hands peek beside her big bob (sheet's Wave/Cheer frames)
  let aFx = waving ? 2.05 : aF, eFx = waving ? 2.45 + Math.sin(G.clock * 14) * 0.4 : eF;
  if (aFx > 1.7 && !waving) { aFx = 2.05; eFx = 2.5 + (cheering ? Math.sin(G.clock * 10) * 0.3 : 0); }
  let aBx = aB, eBx = eB;
  if (cheering) { aBx = -2.05; eBx = -2.5 - Math.sin(G.clock * 10) * 0.3; }
  const armUp = p.attackT > 0; // only the punch is drawn in front of the face
  const arm = (x, a, e, back) => {
    const L = Math.abs(a) > 1.7 ? 8.5 : 7;
    const hh = dbLimb(g, x, -13, a, L, e, L, 6.5, back ? '#EBBFA3' : MM.skin);
    circle(g, hh.fx, hh.fy, 3.8); mmInk(g, back ? '#EBBFA3' : MM.skin, 2.2);
    circle(g, x, -13, 5); mmInk(g, back ? '#23803A' : MM.shirt, 2.5); // sleeve
    return hh;
  };
  // back arm
  g.save(); g.translate(0, hip); g.rotate(lean); arm(-6, aBx, eBx, true); g.restore();
  // legs: jeans + white sneakers
  for (const [x, a, b, col] of [[-4, lB, bB, '#335d8c'], [4, lF, bF, MM.jeans]]) {
    const f = dbLimb(g, x, hip, a * 0.8, 6, a * 0.8 - b * 0.6, 6, 9, col);
    ell(g, f.fx + 2.5, f.fy - 1.5, 7, 4.5); mmInk(g, MM.shoe, 2.5);
    g.beginPath(); g.moveTo(f.fx - 3, f.fy + 1); g.lineTo(f.fx + 8, f.fy + 1); g.strokeStyle = '#c9ccd2'; g.lineWidth = 1.5; g.stroke();
  }
  g.save(); g.translate(0, hip); g.rotate(lean);
  // T-shirt with crown emblem
  const sg = g.createLinearGradient(-11, -18, 11, 3); sg.addColorStop(0, '#4CC46B'); sg.addColorStop(0.5, MM.shirt); sg.addColorStop(1, '#1F7535');
  rrect(g, -11, -18, 22, 21, 7); mmInk(g, sg);
  g.beginPath(); g.moveTo(-1, -5); g.lineTo(-1, -10); g.lineTo(1.5, -7.5); g.lineTo(4, -11); g.lineTo(6.5, -7.5); g.lineTo(9, -10); g.lineTo(9, -5); g.closePath();
  g.fillStyle = '#ffffff'; g.fill();
  if (!armUp) arm(8, aFx, eFx, false);
  // head
  const hx = 2, hy = -29;
  rrect(g, hx - 20, hy - 20, 39, 35, 16); mmInk(g, MM.hair, 3);              // bob (back)
  partyHat(g, hx - 10, hy - 17, -0.42, 'rainbow');
  const fg = g.createRadialGradient(hx + 2, hy - 2, 2, hx + 4, hy + 3, 15); fg.addColorStop(0, '#FFE8D8'); fg.addColorStop(1, '#F6C6A6');
  ell(g, hx + 4, hy + 3, 13, 12.5); mmInk(g, fg, 2.8);                        // face
  g.beginPath(); g.moveTo(hx - 14, hy + 5); g.quadraticCurveTo(hx - 13, hy - 20, hx + 4, hy - 20);  // bangs (bowl cut)
  g.quadraticCurveTo(hx + 21, hy - 19, hx + 19, hy - 1); g.lineTo(hx + 15, hy - 3); g.lineTo(hx - 5, hy - 4); g.lineTo(hx - 7, hy + 5); g.closePath();
  mmInk(g, MM.hair, 2.8);
  g.beginPath(); g.moveTo(hx - 9, hy - 11); g.quadraticCurveTo(hx - 2, hy - 18, hx + 7, hy - 16); g.strokeStyle = '#6b6b6b'; g.lineWidth = 2.2; g.stroke();
  partyHat(g, hx + 11, hy - 18, 0.42, 'rainbow');
  // face
  circle(g, hx + 1.5, hy + 8, 2.8); g.fillStyle = MM.blush; g.fill();
  circle(g, hx + 16, hy + 8, 2.3); g.fill();
  const eyeX = [hx + 5.5, hx + 12.5], ey = hy + 3;
  g.strokeStyle = MM.ink; g.lineCap = 'round'; g.lineWidth = 2.1;
  if (dying) {
    for (const ex of eyeX) { g.beginPath(); g.moveTo(ex - 2.3, ey - 2.3); g.lineTo(ex + 2.3, ey + 2.3); g.moveTo(ex + 2.3, ey - 2.3); g.lineTo(ex - 2.3, ey + 2.3); g.stroke(); }
  } else if (hurt) {
    for (const [ex, d] of [[eyeX[0], 1], [eyeX[1], -1]]) { g.beginPath(); g.moveTo(ex - 2.3 * d, ey - 2.3); g.lineTo(ex + 1.8 * d, ey); g.lineTo(ex - 2.3 * d, ey + 2.3); g.stroke(); }
  } else if (cheering || waving) {
    for (const ex of eyeX) { g.beginPath(); g.arc(ex, ey + 1, 2.4, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } // happy ^^ eyes
  } else {
    for (const ex of eyeX) { ell(g, ex, ey, 2.4, 3.4); g.fillStyle = '#3a2418'; g.fill(); }
    g.fillStyle = '#fff'; for (const ex of eyeX) { circle(g, ex + 0.8, ey - 1.3, 1); g.fill(); }
    if (fierce) { g.lineWidth = 1.8; g.beginPath(); g.moveTo(eyeX[0] - 2.5, ey - 5.5); g.lineTo(eyeX[0] + 2, ey - 4.3); g.moveTo(eyeX[1] + 2.5, ey - 5.8); g.lineTo(eyeX[1] - 2, ey - 4.3); g.stroke(); }
  }
  if (hurt || dying) { g.beginPath(); g.ellipse(hx + 9, hy + 10, 2, 1.6, 0, 0, 6.283); mmInk(g, '#7a2a1c', 1.6); }
  else if (st === 'idle' && !waving && !cheering) { g.beginPath(); g.moveTo(hx + 7, hy + 9); g.quadraticCurveTo(hx + 9.5, hy + 11.5, hx + 12, hy + 9); g.lineWidth = 1.8; g.strokeStyle = MM.ink; g.stroke(); }
  else { g.beginPath(); g.moveTo(hx + 6, hy + 8.5); g.quadraticCurveTo(hx + 9.5, hy + 15, hx + 13, hy + 8.5); g.closePath(); mmInk(g, '#8a2a20', 1.6);
    ell(g, hx + 9.5, hy + 11.5, 2.2, 1.3); g.fillStyle = '#ff8a7a'; g.fill(); }
  if (armUp) {
    const hh = arm(6, aFx, eFx, false);
    if (p.attackT > 0.04) { // party-confetti swoosh
      const k2 = 1 - p.attackT / 0.22;
      g.save(); g.translate(hh.fx + 6, hh.fy); g.globalAlpha = Math.min(1, k.alpha) * (1 - k2 * 0.6);
      g.beginPath(); g.arc(0, 0, 26, -1.2 + k2 * 0.4, 1.1 + k2 * 0.4); g.arc(-6, 0, 18, 1.0 + k2 * 0.4, -1.1 + k2 * 0.4, true); g.closePath();
      const sw = g.createLinearGradient(-10, -20, 26, 20); sw.addColorStop(0, '#9be3ad'); sw.addColorStop(1, MM.shirt);
      g.fillStyle = sw; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(43,43,43,0.6)'; g.stroke();
      ['#EF4C3C', '#F79A00', '#FFD200'].forEach((c, i) => { star(g, 22 + i * 3, -14 + i * 13, 3); g.fillStyle = c; g.fill(); });
      g.restore();
    }
  }
  g.restore();
}

// ---- BOTTLEGUY, painted from the character plan sheet ----
const BG = { body: '#55C7FF', cap: '#8EE3FF', hi: '#FFFFFF', blush: '#FFB9C2', red: '#FF4C4C', ink: '#0F2A5C', shade: '#2E9FDB', light: '#A8E6FF' };
function bgInk(g, fill, lw = 3) { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = BG.ink; g.lineJoin = 'round'; g.stroke(); }
function bgLimb(g, x, y, a1, l1, a2, l2, w, col) {
  const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1, fx = kx + Math.sin(a2) * l2, fy = ky + Math.cos(a2) * l2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x, y); g.lineTo(kx, ky); g.lineTo(fx, fy);
  g.strokeStyle = BG.ink; g.lineWidth = w + 5; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke();
  return { fx, fy };
}
function drawBottleguy(g, p, st, k) {
  const { lF, bF, lB, bB, aF, eF, aB, eB, lean, hip, cheering } = k;
  const dying = G.state === 'dying' && p === G.player;
  const hurt = !dying && p.inv > 1.05;
  const fierce = p.attackT > 0 || p.dashing;
  let aFx = aF, eFx = eF, aBx = aB, eBx = eB;
  if (cheering) { aBx = -2.3; eBx = -2.7 - Math.sin(G.clock * 10) * 0.3; }
  const arm = (x, a, e, back) => {
    const L = Math.abs(a) > 1.7 ? 8 : 6.5, col = back ? BG.shade : BG.body;
    const hh = bgLimb(g, x, -12, a, L, e, L, 7.5, col); circle(g, hh.fx, hh.fy, 4.3); bgInk(g, col, 2.4); return hh;
  };
  // back arm
  g.save(); g.translate(0, hip); g.rotate(lean); arm(-8, aBx, eBx, true); g.restore();
  // stubby legs + round feet
  for (const [x, a, b, col] of [[-4, lB, bB, BG.shade], [4, lF, bF, BG.body]]) {
    const f = bgLimb(g, x, hip, a * 0.8, 6, a * 0.8 - b * 0.6, 6, 9.5, col);
    ell(g, f.fx + 2, f.fy - 1.5, 6.5, 4.2); bgInk(g, col, 2.5);
  }
  g.save(); g.translate(0, hip); g.rotate(lean);
  // bottle body
  const bodyG = g.createLinearGradient(-12, -20, 12, 4); bodyG.addColorStop(0, BG.light); bodyG.addColorStop(0.45, BG.body); bodyG.addColorStop(1, BG.shade);
  g.beginPath(); g.moveTo(-8, -20); g.quadraticCurveTo(-14, -14, -13, -4); g.quadraticCurveTo(-12, 4, 0, 4); g.quadraticCurveTo(12, 4, 13, -4);
  g.quadraticCurveTo(14, -14, 8, -20); g.closePath(); bgInk(g, bodyG, 3);
  g.beginPath(); g.moveTo(-9, -14); g.quadraticCurveTo(-10, -6, -7, -1); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2.5; g.lineCap = 'round'; g.stroke();
  const armFront = !(p.attackT > 0);
  if (armFront) arm(8, aFx, eFx, false);
  // head
  const hx = 2, hy = -29;
  const hg = g.createRadialGradient(hx - 6, hy - 7, 2, hx, hy, 20); hg.addColorStop(0, '#C8F0FF'); hg.addColorStop(0.5, BG.body); hg.addColorStop(1, BG.shade);
  circle(g, hx, hy, 17); bgInk(g, hg, 3.2);
  // glossy highlight (sheet: "glossy highlights on head and body")
  g.beginPath(); g.arc(hx, hy, 12.5, Math.PI * 1.08, Math.PI * 1.42); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.stroke();
  circle(g, hx - 10, hy - 3, 1.6); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
  // striped bent straw (behind the cap rim)
  const straw = () => { g.beginPath(); g.moveTo(hx + 4, hy - 20); g.lineTo(hx + 6, hy - 34); g.lineTo(hx + 15, hy - 39); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  straw(); g.strokeStyle = BG.ink; g.lineWidth = 8.5; g.stroke();
  straw(); g.strokeStyle = BG.hi; g.lineWidth = 4.5; g.stroke();
  straw(); g.setLineDash([3, 3]); g.strokeStyle = BG.red; g.lineWidth = 4.5; g.lineCap = 'butt'; g.stroke(); g.setLineDash([]);
  // ribbed cap
  const cg = g.createLinearGradient(0, hy - 25, 0, hy - 13); cg.addColorStop(0, '#C9F3FF'); cg.addColorStop(1, '#5FCDEB');
  rrect(g, hx - 14, hy - 25, 28, 12, 4); bgInk(g, cg, 2.8);
  g.strokeStyle = 'rgba(15,42,92,0.35)'; g.lineWidth = 1.4;
  for (let i = -10; i <= 10; i += 4) { g.beginPath(); g.moveTo(hx + i, hy - 22.5); g.lineTo(hx + i, hy - 15.5); g.stroke(); }
  g.beginPath(); g.moveTo(hx - 11, hy - 22.5); g.lineTo(hx + 4, hy - 22.5); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.8; g.stroke();
  // face
  circle(g, hx + 0.5, hy + 6, 2.8); g.fillStyle = BG.blush; g.fill();
  circle(g, hx + 15.5, hy + 6, 2.3); g.fill();
  const eyeX = [hx + 4.5, hx + 11.5], ey = hy;
  g.strokeStyle = BG.ink; g.lineCap = 'round'; g.lineWidth = 2.1;
  if (dying) {
    for (const ex of eyeX) { g.beginPath(); g.moveTo(ex - 2.3, ey - 2.3); g.lineTo(ex + 2.3, ey + 2.3); g.moveTo(ex + 2.3, ey - 2.3); g.lineTo(ex - 2.3, ey + 2.3); g.stroke(); }
  } else if (hurt) {
    for (const [ex, d] of [[eyeX[0], 1], [eyeX[1], -1]]) { g.beginPath(); g.moveTo(ex - 2.3 * d, ey - 2.3); g.lineTo(ex + 1.8 * d, ey); g.lineTo(ex - 2.3 * d, ey + 2.3); g.stroke(); }
  } else if (cheering) {
    for (const ex of eyeX) { g.beginPath(); g.arc(ex, ey + 1, 2.4, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  } else {
    for (const ex of eyeX) { ell(g, ex, ey, 2.6, 4); g.fillStyle = BG.ink; g.fill(); }
    g.fillStyle = '#fff'; for (const ex of eyeX) { circle(g, ex + 0.8, ey - 1.6, 1.1); g.fill(); }
    if (fierce) { g.lineWidth = 1.9; g.beginPath(); g.moveTo(eyeX[0] - 2.5, ey - 6.2); g.lineTo(eyeX[0] + 2, ey - 4.8); g.moveTo(eyeX[1] + 2.5, ey - 6.5); g.lineTo(eyeX[1] - 2, ey - 4.8); g.stroke(); }
  }
  if (hurt || dying) { g.beginPath(); g.ellipse(hx + 8, hy + 8, 2, 1.6, 0, 0, 6.283); bgInk(g, '#8a1c2a', 1.6); }
  else if (st === 'idle' && !cheering) { g.beginPath(); g.moveTo(hx + 5.5, hy + 6.5); g.quadraticCurveTo(hx + 8, hy + 9, hx + 10.5, hy + 6.5); g.lineWidth = 1.9; g.strokeStyle = BG.ink; g.stroke(); }
  else { g.beginPath(); g.moveTo(hx + 4.5, hy + 6); g.quadraticCurveTo(hx + 8, hy + 13, hx + 11.5, hy + 6); g.closePath(); bgInk(g, '#c8202c', 1.6);
    ell(g, hx + 8, hy + 9.5, 2.2, 1.3); g.fillStyle = '#ff8a95'; g.fill(); }
  if (!armFront) {
    const hh = arm(8, aFx, eFx, false);
    if (p.attackT > 0.04) { // water splash punch
      const k2 = 1 - p.attackT / 0.22;
      g.save(); g.translate(hh.fx + 6, hh.fy); g.globalAlpha = Math.min(1, k.alpha) * (1 - k2 * 0.6);
      g.beginPath(); g.arc(0, 0, 26, -1.2 + k2 * 0.4, 1.1 + k2 * 0.4); g.arc(-6, 0, 18, 1.0 + k2 * 0.4, -1.1 + k2 * 0.4, true); g.closePath();
      const sw = g.createLinearGradient(-10, -20, 26, 20); sw.addColorStop(0, '#E6FAFF'); sw.addColorStop(1, BG.body);
      g.fillStyle = sw; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(15,42,92,0.6)'; g.stroke();
      for (const [bx, by, r] of [[24, -12, 3], [28, 2, 2.2], [22, 14, 2.8]]) { circle(g, bx, by, r); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.2; g.stroke(); }
      g.restore();
    }
  }
  g.restore();
}

// =====================================================================
//  THE USER'S VILLAINS — painted from their plan sheets
// =====================================================================
function vInk(g, fill, ink, lw = 3) { g.fillStyle = fill; g.fill(); g.lineWidth = lw; g.strokeStyle = ink; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); }
function vLimb(g, x, y, a1, l1, a2, l2, w, col, ink) {
  const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1, fx = kx + Math.sin(a2) * l2, fy = ky + Math.cos(a2) * l2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x, y); g.lineTo(kx, ky); g.lineTo(fx, fy);
  g.strokeStyle = ink; g.lineWidth = w + 4.5; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke();
  return { fx, fy };
}
function villainFrame(g, e, pivotY) { // common: position, defeat flip, hit flash, facing
  if (e.dead) { g.translate(0, -pivotY); g.rotate(e.rot); g.translate(0, pivotY); }
  if (e.flash > 0) hitFlash(g);
  g.scale(e.dir, 1);
}

// ---- EYEHOP: white runner, angular head with ONE hollow eye hole, long pink-lined ears, purple crescent tail ----
const EH = { body: '#F8F6FF', shade: '#D8CFFF', tail: '#A48BFF', ear: '#FF8FB3', mouth: '#FF4D6A', hole: '#2B0E4D', ink: '#2B1E4D' };
function drawEyehop(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 26);
  const dash = e.mode === 'dash', crouch = e.mode === 'crouch';
  const run = Math.sin(e.t * (dash ? 24 : 11)), lean = dash ? 0.45 : crouch ? -0.1 : 0.12;
  const hip = crouch ? -16 : -22;
  // crescent tail (behind)
  g.save(); g.translate(-10, hip - 8); g.rotate(-0.4 + Math.sin(e.t * 6) * 0.15);
  g.beginPath(); g.arc(-8, -8, 14, -0.2, Math.PI * 1.15); g.arc(-4, -12, 9, Math.PI * 1.1, -0.1, true); g.closePath();
  vInk(g, EH.tail, EH.ink, 2.5); g.restore();
  // lanky legs
  for (const [s, col] of [[-1, EH.shade], [1, EH.body]]) {
    const a = s * run * (dash ? 1.1 : 0.7);
    const f = vLimb(g, s * 3, hip, a, 12, a - (crouch ? 1.2 : 0.5) - Math.max(0, -s * run) * 0.6, 12, 4.5, col, EH.ink);
    ell(g, f.fx + 3, f.fy - 1, 5, 2.6); vInk(g, col, EH.ink, 2);
  }
  g.save(); g.translate(0, hip); g.rotate(lean);
  // slim body
  ell(g, 0, -8, 7, 11); vInk(g, EH.body, EH.ink, 2.6);
  vLimb(g, 3, -14, dash ? -1.3 : 0.5 + run * 0.4, 8, dash ? -1.0 : 0.9, 7, 3.5, EH.body, EH.ink);
  // long angular head pointing forward
  g.translate(4, -22);
  g.beginPath(); g.moveTo(-10, -8); g.quadraticCurveTo(-4, -16, 6, -13); g.lineTo(26, -2); g.lineTo(22, 4);
  g.quadraticCurveTo(8, 10, -6, 6); g.quadraticCurveTo(-13, 0, -10, -8); g.closePath();
  const hg = g.createLinearGradient(-10, -14, 20, 8); hg.addColorStop(0, '#FFFFFF'); hg.addColorStop(1, EH.shade);
  vInk(g, hg, EH.ink, 3);
  // long ears with pink inner
  for (const [ex, ang, len] of [[-6, -0.55, 26], [0, -0.25, 24]]) {
    g.save(); g.translate(ex, -11); g.rotate(ang + Math.sin(e.t * 5 + ex) * 0.06);
    g.beginPath(); g.moveTo(-4, 0); g.quadraticCurveTo(-6, -len * 0.6, 0, -len); g.quadraticCurveTo(6, -len * 0.6, 4, 0); g.closePath(); vInk(g, EH.body, EH.ink, 2.5);
    g.beginPath(); g.moveTo(-1.5, -3); g.quadraticCurveTo(-3, -len * 0.55, 0, -len + 5); g.quadraticCurveTo(3, -len * 0.55, 1.5, -3); g.closePath(); g.fillStyle = EH.ear; g.fill();
    g.restore();
  }
  // the eye HOLE (a void, not an eye)
  ell(g, 8, -3, 5.2, 6.5, 0.25); g.fillStyle = EH.hole; g.fill();
  ell(g, 9, -2, 2.4, 3.2, 0.25); g.fillStyle = e.mode === 'crouch' ? '#B06AE8' : '#4a1d80'; g.fill();
  // red mouth (open wide when biting)
  g.beginPath(); g.moveTo(14, 3); g.quadraticCurveTo(19, dash || crouch ? 9 : 5, 24, 2); g.closePath(); vInk(g, EH.mouth, EH.ink, 1.8);
  g.restore();
  g.restore();
}

// ---- BURGER (user's sheet): sesame top bun that opens like a mouth, lettuce, tomato, cheese, patty, cartoon gloves ----
const BUR = { bun: '#F5A742', bunL: '#FFD27A', bunD: '#D9822B', seed: '#FFF1C8', let: '#8BC34A', letD: '#5E9A2E', tom: '#E5463A', cheese: '#FFC727', patty: '#7A3E22', ink: '#2A1A10', limb: '#F7B548' };
function drawBurger(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 30);
  const walk = Math.sin(e.t * 10), air = e.mode === 'chomp';
  // legs + big shoes
  for (const [s, k] of [[-1, walk], [1, -walk]]) {
    const f = vLimb(g, s * 10, -14, air ? s * 0.5 : k * 0.4, 7, air ? s * 0.2 : k * 0.2, 6, 4.5, BUR.limb, BUR.ink);
    ell(g, f.fx + 4, f.fy - 1, 8, 4); vInk(g, BUR.limb, BUR.ink, 2.2);
  }
  // bottom bun, patty, cheese, tomatoes, lettuce
  rrect(g, -26, -26, 52, 14, 7); const bb = g.createLinearGradient(0, -26, 0, -12); bb.addColorStop(0, BUR.bunL); bb.addColorStop(1, BUR.bunD); vInk(g, bb, BUR.ink, 2.6);
  rrect(g, -25, -34, 50, 10, 5); vInk(g, BUR.patty, BUR.ink, 2.4);
  g.beginPath(); g.moveTo(-26, -35); g.lineTo(26, -35); g.lineTo(24, -31);
  for (const [x, d] of [[16, 8], [6, 4], [-6, 9], [-16, 5]]) { g.lineTo(x + 3, -31); g.lineTo(x, -31 + d); g.lineTo(x - 3, -31); }
  g.lineTo(-24, -31); g.closePath(); vInk(g, BUR.cheese, BUR.ink, 2);
  for (const x of [-11, 11]) { ell(g, x, -38, 12, 4); vInk(g, BUR.tom, BUR.ink, 2); }
  g.beginPath(); g.moveTo(-28, -40); for (let x = -28; x <= 28; x += 7) g.quadraticCurveTo(x + 3.5, -47, x + 7, -41); g.lineTo(26, -38); g.lineTo(-26, -38); g.closePath(); vInk(g, BUR.let, BUR.ink, 2);
  // back arm (reaching up, gloved claw)
  const glove = (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); circle(g, 0, 0, 6); vInk(g, BUR.limb, BUR.ink, 2);
    for (const fa of [-0.9, -0.3, 0.3]) { ell(g, Math.sin(fa) * 7, -Math.cos(fa) * 7, 2.6, 3.6, fa); vInk(g, BUR.limb, BUR.ink, 1.6); } g.restore(); };
  const armUp = e.mode === 'open' || air ? 1 : 0.6 + 0.2 * Math.sin(e.t * 6);
  const ab = vLimb(g, -20, -48, 2.6 * armUp, 10, 2.9 * armUp, 9, 4, BUR.limb, BUR.ink); glove(ab.fx, ab.fy, -0.4);
  // top bun: hinged at the back, opens like a mouth
  g.save(); g.translate(-24, -44); g.rotate(-e.open * 0.75);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-2, -30, 26, -32); g.quadraticCurveTo(54, -30, 54, 2); g.closePath();
  const tb = g.createLinearGradient(0, -32, 30, 4); tb.addColorStop(0, BUR.bunL); tb.addColorStop(1, BUR.bunD); vInk(g, tb, BUR.ink, 3);
  for (const [x, y, a] of [[12, -20, -0.5], [24, -26, 0], [36, -22, 0.4], [44, -10, 0.9], [16, -8, -0.2]]) { ell(g, x, y, 3.2, 1.9, a); vInk(g, BUR.seed, BUR.ink, 1.2); }
  // the dark slit mouth with one tooth
  g.beginPath(); g.moveTo(34, -32); g.quadraticCurveTo(28, -18, 30, -4); g.quadraticCurveTo(36, -16, 34, -32); g.closePath(); g.fillStyle = BUR.ink; g.fill();
  g.beginPath(); g.moveTo(30, -12); g.lineTo(32, -5); g.lineTo(33.5, -12); g.closePath(); g.fillStyle = '#FFF6E0'; g.fill();
  g.restore();
  const af = vLimb(g, 22, -46, 2.4 * armUp, 10, 2.8 * armUp, 9, 4, BUR.limb, BUR.ink); glove(af.fx, af.fy, 0.4);
  g.restore();
}
// ---- CROWNED KICKER (user's sheet): white box body with a yellow spiky crown + purple gem, angry eyes, 3 red dots, zig-zag mouth, purple limbs, lavender gloves ----
const CK = { body: '#FBF1F8', bodyD: '#9B59C9', crown: '#FFC93C', crownD: '#E89A12', gem: '#7B2FA8', limb: '#A855D8', glove: '#E5C4F5', dot: '#FF5A6A', mouth: '#7A1F3A', ink: '#1E1024' };
function drawCrownKick(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 36);
  const wind = e.mode === 'windup', kick = e.mode === 'kick', step = Math.sin(e.t * 9) * 0.35;
  // legs: kicking leg swings back (windup) then forward (kick)
  const kA = wind ? -1.0 : kick ? 1.5 : step, kB = wind ? 0.4 : kick ? 0.2 : -step;
  for (const [x, a, col] of [[-8, kB, '#8A3FB8'], [8, kA, CK.limb]]) {
    const f = vLimb(g, x, -22, a, 11, a * 0.6, 10, 5, col, CK.ink);
    g.save(); g.translate(f.fx, f.fy); g.rotate(a * 0.5); ell(g, 6, -2, 10, 5.5); vInk(g, col, CK.ink, 2.2);
    if (kick && x > 0) { circle(g, 10, -2, 1.6); circle(g, 4, -2, 1.6); g.fillStyle = CK.ink; g.fill(); }
    g.restore();
  }
  const lean = wind ? -0.12 : kick ? 0.15 : 0;
  g.save(); g.translate(0, -22); g.rotate(lean);
  // back arm with big glove
  const gl = (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); ell(g, 0, 0, 8, 7); vInk(g, CK.glove, CK.ink, 2);
    for (const fa of [-1.0, -0.4, 0.2, 0.8]) { ell(g, Math.sin(fa) * 9, -Math.cos(fa) * 9, 2.6, 4.4, fa); vInk(g, CK.glove, CK.ink, 1.6); } g.restore(); };
  const ba = vLimb(g, -14, -38, 2.5 + Math.sin(e.t * 4) * 0.15, 11, 2.8, 10, 4, '#8A3FB8', CK.ink); gl(ba.fx, ba.fy, -0.5);
  // box body (trapezoid) with a purple zig-zag base
  g.beginPath(); g.moveTo(-17, -44); g.lineTo(16, -46); g.lineTo(13, 0); g.lineTo(-13, 0); g.closePath();
  g.save(); g.clip(); g.fillStyle = CK.body; g.fillRect(-20, -50, 40, 52);
  g.beginPath(); g.moveTo(-20, -8); for (let i = 0; i <= 6; i++) g.lineTo(-20 + i * 7, -8 + (i % 2 ? -6 : 0)); g.lineTo(22, 2); g.lineTo(-20, 2); g.closePath(); g.fillStyle = CK.bodyD; g.fill();
  g.restore();
  g.beginPath(); g.moveTo(-17, -44); g.lineTo(16, -46); g.lineTo(13, 0); g.lineTo(-13, 0); g.closePath(); g.strokeStyle = CK.ink; g.lineWidth = 2.8; g.lineJoin = 'round'; g.stroke();
  // crown
  g.beginPath(); g.moveTo(-17, -42); g.lineTo(-19, -58); g.lineTo(-10, -50); g.lineTo(-4, -66); g.lineTo(3, -52); g.lineTo(10, -64); g.lineTo(12, -50); g.lineTo(19, -56); g.lineTo(16, -44); g.closePath();
  const cg = g.createLinearGradient(0, -66, 0, -44); cg.addColorStop(0, '#FFF0A0'); cg.addColorStop(1, CK.crownD); vInk(g, cg, CK.ink, 2.4);
  g.beginPath(); g.moveTo(1, -50); g.lineTo(4, -42); g.lineTo(1, -36); g.lineTo(-2, -42); g.closePath(); vInk(g, CK.gem, CK.ink, 1.5);
  // angry eyes, three red dots, zig-zag mouth
  for (const [x, d] of [[-7, 1], [8, -1]]) { g.beginPath(); g.moveTo(x - 5, -36 - d * 2); g.lineTo(x + 5, -36 + d * 2); g.lineTo(x + d * 2, -31); g.closePath(); g.fillStyle = CK.ink; g.fill(); }
  for (const [x, r] of [[-9, 2.6], [0, 3.2], [9, 2.6]]) { circle(g, x, -26, r); vInk(g, CK.dot, CK.ink, 1.3); }
  g.beginPath(); g.moveTo(-11, -20); for (let i = 0; i <= 6; i++) g.lineTo(-11 + i * 3.7, -20 + (i % 2 ? 4 : -1)); g.lineTo(11, -12); for (let i = 6; i >= 0; i--) g.lineTo(-11 + i * 3.7, -12 + (i % 2 ? 0 : 3)); g.closePath();
  vInk(g, CK.mouth, CK.ink, 2);
  const fa = vLimb(g, 15, -38, kick ? 1.4 : 2.2 + Math.sin(e.t * 4 + 1) * 0.15, 11, kick ? 1.8 : 2.6, 10, 4, CK.limb, CK.ink); gl(fa.fx, fa.fy, 0.5);
  g.restore();
  g.restore();
}
function drawBall(g, o) {
  g.save(); g.translate(o.x, o.y);
  g.strokeStyle = 'rgba(255,111,168,0.6)'; g.lineWidth = 3; // speed streak
  for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-Math.sign(o.vx) * (16 + i * 4), -6 + i * 6); g.lineTo(-Math.sign(o.vx) * (30 + i * 6), -8 + i * 6); g.stroke(); }
  g.rotate(o.rot);
  circle(g, 0, 0, o.r); vInk(g, '#ffffff', '#111111', 2.4);
  g.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * 4.6, Math.sin(a) * 4.6); } g.closePath(); g.fillStyle = '#111111'; g.fill();
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - Math.PI / 2; g.beginPath(); g.arc(Math.cos(a) * 11, Math.sin(a) * 11, 3.4, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
// ---- BLUE FISH (user's sketch): tall blue fish, angry brows, one fang, pale belly patch, wing fins, horn fins + wavy crest, split tail ----
const BF = { body: '#3D8EE0', light: '#8EC0F5', fin: '#7DB8F5', ink: '#13202E', fang: '#FFF6E0' };
function drawBlueFish(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h / 2);
  if (e.dead) g.rotate(e.rot);
  if (e.flash > 0) hitFlash(g);
  g.scale(e.dir, 1);
  const lunge = e.mode === 'lunge', sw = Math.sin(e.t * (lunge ? 20 : 6));
  g.rotate(lunge ? Math.atan2(e.vy, Math.abs(e.vx)) * 0.6 + 0.5 : sw * 0.05);
  g.scale(0.62, 0.62); // the sheet is drawn tall; fit it to the 40x64 box
  // split tail
  g.save(); g.translate(0, 34); g.rotate(sw * 0.25);
  g.beginPath(); g.moveTo(-9, -6); g.quadraticCurveTo(-14, 20, -30, 40); g.lineTo(-6, 34); g.lineTo(0, 24); g.lineTo(6, 34); g.lineTo(30, 40); g.quadraticCurveTo(14, 20, 9, -6); g.closePath();
  vInk(g, BF.body, BF.ink, 3.2); g.restore();
  // horn fins + wavy crest
  for (const [x, a] of [[-10, -0.5], [10, 0.5]]) { g.beginPath(); g.moveTo(x - 4, -40); g.quadraticCurveTo(x + a * 30, -62, x + a * 44, -82); g.quadraticCurveTo(x + a * 16, -58, x + 4, -40); g.closePath(); vInk(g, BF.fin, BF.ink, 2.6); }
  g.beginPath(); g.moveTo(-2, -48); g.bezierCurveTo(-12 + sw * 4, -62, 10, -70, -4 + sw * 4, -90); g.bezierCurveTo(14, -74, 2, -62, 6, -48); g.closePath(); vInk(g, BF.fin, BF.ink, 2.4);
  // wing fins
  for (const s of [-1, 1]) {
    g.save(); g.translate(s * 16, -22); g.rotate(s * (0.15 + sw * 0.2));
    g.beginPath(); g.moveTo(0, -6); g.quadraticCurveTo(s * 14, -18, s * 34, -40); g.quadraticCurveTo(s * 30, -8, 0, 8); g.closePath(); vInk(g, BF.fin, BF.ink, 2.6);
    g.strokeStyle = BF.ink; g.lineWidth = 1.4; for (const k of [0.4, 0.7]) { g.beginPath(); g.moveTo(s * 6, -2); g.lineTo(s * 30 * k + s * 4, -30 * k); g.stroke(); }
    g.restore();
  }
  // body
  g.beginPath(); g.moveTo(-17, -40); g.quadraticCurveTo(-16, -58, 0, -58); g.quadraticCurveTo(16, -58, 17, -40); g.quadraticCurveTo(20, 10, 9, 30); g.lineTo(-9, 30); g.quadraticCurveTo(-20, 10, -17, -40); g.closePath();
  vInk(g, BF.body, BF.ink, 3.2);
  g.beginPath(); g.moveTo(-14, 4); g.quadraticCurveTo(-14, -14, -6, -16); g.quadraticCurveTo(2, -8, 2, 22); g.quadraticCurveTo(-10, 20, -14, 4); g.closePath(); g.fillStyle = BF.light; g.fill();
  g.strokeStyle = BF.ink; g.lineWidth = 1.6; for (const y of [-2, 4]) { g.beginPath(); g.arc(12, y, 5, -0.9, 0.9); g.stroke(); } // gills
  // angry brows + eyes, frown, one fang
  g.lineWidth = 3; g.beginPath(); g.moveTo(-10, -42); g.lineTo(-2, -38); g.moveTo(12, -42); g.lineTo(4, -38); g.stroke();
  for (const x of [-5, 7]) { ell(g, x, -32, 2, 4); g.fillStyle = BF.ink; g.fill(); }
  g.beginPath(); g.moveTo(-6, -20); g.quadraticCurveTo(2, -26, 12, -20); g.lineWidth = 2.4; g.stroke();
  g.beginPath(); g.moveTo(5, -23); g.lineTo(7, -14); g.lineTo(10, -22); g.closePath(); vInk(g, BF.fang, BF.ink, 1.6);
  g.restore();
}

// ---- VAMPIE: round lavender head, pointy ears, magenta eyes, fangs, red boxing gloves, trailing magenta scarf ----
const VP = { body: '#F2E6FF', shade: '#D5B8FF', ink: '#2B1E4D', scarf: '#D92677', eye: '#8C0F3C', glove: '#E33950', gloveS: '#B0102E', cuff: '#FFFFFF' };
function drawVampie(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h / 2);
  if (e.dead) g.rotate(e.rot);
  if (e.flash > 0) hitFlash(g);
  g.scale(e.dir, 1);
  if (e.mode === 'windup') g.rotate(-0.2);
  if (e.mode === 'dash') g.rotate(0.25);
  const bob = Math.sin(e.t * 5) * 2;
  // trailing scarf tail
  g.beginPath(); g.moveTo(-4, 10); g.quadraticCurveTo(-16, 22 + Math.sin(e.t * 8) * 4, -30, 14 + Math.sin(e.t * 8 + 1) * 5);
  g.quadraticCurveTo(-18, 16, -8, 4); g.closePath(); vInk(g, VP.scarf, VP.ink, 2.5);
  // back glove
  const punch = e.mode === 'dash';
  circle(g, -12, 12 + bob, 7.5); vInk(g, VP.gloveS, VP.ink, 2.5);
  // head
  for (const s of [-1, 1]) { // pointy ears
    g.beginPath(); g.moveTo(s * 10, -8); g.lineTo(s * 24, -14); g.lineTo(s * 14, 2); g.closePath(); vInk(g, VP.shade, VP.ink, 2.5);
  }
  const hg = g.createRadialGradient(-5, -7, 2, 0, 0, 20); hg.addColorStop(0, '#FFFFFF'); hg.addColorStop(0.6, VP.body); hg.addColorStop(1, VP.shade);
  circle(g, 0, bob * 0.5, 17); vInk(g, hg, VP.ink, 3);
  // angry slanted magenta eyes
  for (const [ex, d] of [[2, 1], [10, -1]]) {
    g.beginPath(); g.moveTo(ex - 3.5, -3 + bob * 0.5 - d * 1.5); g.lineTo(ex + 3.5, -3 + bob * 0.5 + d * 1.5); g.lineTo(ex, 2 + bob * 0.5); g.closePath(); vInk(g, VP.eye, VP.ink, 1.5);
  }
  // fanged grin
  g.beginPath(); g.moveTo(1, 7 + bob * 0.5); g.quadraticCurveTo(7, e.mode === 'windup' ? 14 : 10, 13, 6 + bob * 0.5); g.strokeStyle = VP.ink; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#FFF7F7';
  for (const fx of [3.5, 10]) { g.beginPath(); g.moveTo(fx - 1.6, 7.5 + bob * 0.5); g.lineTo(fx, 11 + bob * 0.5); g.lineTo(fx + 1.6, 7.3 + bob * 0.5); g.closePath(); g.fill(); }
  // front boxing glove with white cuff
  const gx = punch ? 22 : 13, gy = punch ? 4 : 12 + bob;
  rrect(g, gx - 11, gy - 3, 6, 7, 2); vInk(g, VP.cuff, VP.ink, 2);
  circle(g, gx, gy, 8.5); vInk(g, VP.glove, VP.ink, 2.5);
  brush(g, gx - 3, gy - 4, gx + 2, gy - 5, 2, '#ff9aa8', 0.8);
  g.restore();
}

// ---- ROOTSHADE: living tree, angry red eyes, owl in the trunk, leafy branch arms ----
const RS = { trunk: '#6B4A34', trunkL: '#A1744E', leafD: '#2E7D32', leafL: '#7BC043', owl: '#E6D6B8', eye: '#E53935', ink: '#2B2B2B' };
function drawRootshade(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 36);
  const cast = e.mode === 'cast', sway = Math.sin(e.t * 2) * 0.06 + (cast ? -0.12 : 0);
  const step = Math.sin(e.t * 5) * 3;
  // root feet
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 6, -10); g.quadraticCurveTo(s * 20 + step * s, -4, s * 26, 0); g.lineTo(s * 4, 0); g.closePath(); vInk(g, RS.trunk, RS.ink, 2.5); }
  g.save(); g.rotate(sway);
  // branch arms with leaves
  for (const s of [-1, 1]) {
    const lift = cast ? -10 : Math.sin(e.t * 3 + s) * 3;
    g.beginPath(); g.moveTo(s * 14, -34); g.quadraticCurveTo(s * 26, -36 + lift, s * 34, -46 + lift);
    g.strokeStyle = RS.ink; g.lineWidth = 8; g.lineCap = 'round'; g.stroke(); g.strokeStyle = RS.trunk; g.lineWidth = 4.5; g.stroke();
    for (const [lx, ly, a] of [[34, -50, -0.6], [38, -42, 0.3]]) { ell(g, s * lx, ly + lift, 6, 3.2, s * a); vInk(g, RS.leafL, RS.ink, 2); }
  }
  // trunk
  g.beginPath(); g.moveTo(-16, -6); g.quadraticCurveTo(-20, -30, -13, -50); g.lineTo(13, -50); g.quadraticCurveTo(20, -30, 16, -6); g.closePath();
  const tg = g.createLinearGradient(-16, 0, 16, 0); tg.addColorStop(0, RS.trunk); tg.addColorStop(0.45, RS.trunkL); tg.addColorStop(1, RS.trunk);
  vInk(g, tg, RS.ink, 3);
  brush(g, -8, -12, -6, -40, 1.5, '#4a3020', 0.6); brush(g, 9, -14, 7, -36, 1.5, '#4a3020', 0.6);
  // face: angry red eyes + open mouth
  for (const [ex, d] of [[-6, 1], [6, -1]]) {
    g.beginPath(); g.moveTo(ex - 5, -36 - d * 2); g.lineTo(ex + 5, -36 + d * 2); g.lineTo(ex, -31); g.closePath(); vInk(g, RS.eye, RS.ink, 1.8);
  }
  ell(g, 0, -21, 4.5, cast ? 7 : 5); vInk(g, '#2a1a10', RS.ink, 2);
  // owl peeking from a hole on the side
  circle(g, -12, -24, 5.5); g.fillStyle = '#3a2618'; g.fill();
  circle(g, -12, -24, 4.2); vInk(g, RS.owl, RS.ink, 1.5);
  circle(g, -13.5, -25, 1); g.fillStyle = RS.ink; g.fill(); circle(g, -10.5, -25, 1); g.fill();
  // big leafy canopy
  const cg = g.createRadialGradient(-8, -78, 4, 0, -66, 36); cg.addColorStop(0, '#A6DB63'); cg.addColorStop(0.5, RS.leafL); cg.addColorStop(1, RS.leafD);
  const puffs = [[-24, -58, 13], [-14, -74, 15], [2, -80, 16], [18, -72, 15], [26, -58, 12], [0, -60, 18]];
  // clean outline: ink silhouette slightly bigger, then the leafy fill on top
  g.beginPath(); for (const [px, py, pr] of puffs) { g.moveTo(px + pr + 3, py); g.arc(px, py, pr + 3, 0, Math.PI * 2); } g.fillStyle = RS.ink; g.fill();
  g.beginPath(); for (const [px, py, pr] of puffs) { g.moveTo(px + pr, py); g.arc(px, py, pr, 0, Math.PI * 2); } g.fillStyle = cg; g.fill();
  for (const [px, py, pr] of [[-16, -64, 9], [10, -66, 10]]) { g.beginPath(); g.arc(px, py, pr, Math.PI * 1.1, Math.PI * 1.7); g.strokeStyle = RS.leafD; g.lineWidth = 2; g.stroke(); }
  for (let i = 0; i < 4; i++) brush(g, -16 + i * 9, -80 + (i % 2) * 6, -10 + i * 9, -84 + (i % 2) * 6, 2.5, '#d8f0a0', 0.7);
  if (e.hp < 3) brush(g, 4, -46, -2, -40, 2, '#2a1a10', 0.8); // cracked bark when hurt
  g.restore();
  g.restore();
}

// ---- STARO: yellow star head, purple scarf/cape, gold star emblem, floating ----
const ST = { head: '#FFD44D', scarf: '#5A2D91', cape: '#8A59C4', gold: '#F5C542', ink: '#1A1A1A' };
function drawStaro(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h / 2);
  if (e.dead) g.rotate(e.rot);
  if (e.flash > 0) hitFlash(g);
  g.scale(e.dir, 1);
  const flow = Math.sin(e.t * 6), cast = e.mode === 'cast';
  // floating cape
  g.beginPath(); g.moveTo(-14, 4); g.quadraticCurveTo(-22, 16, -18 + flow * 3, 26); g.lineTo(-8, 21); g.lineTo(0, 27 + flow * 2); g.lineTo(8, 21); g.lineTo(18 - flow * 3, 26);
  g.quadraticCurveTo(22, 14, 14, 4); g.closePath(); vInk(g, ST.cape, ST.ink, 2.5);
  // star head
  g.save(); g.translate(0, -6); g.rotate(-0.12 + Math.sin(e.t * 2) * 0.06);
  star(g, 0, 0, 20); const hg = g.createRadialGradient(-5, -6, 2, 0, 0, 20); hg.addColorStop(0, '#FFF2A8'); hg.addColorStop(1, ST.head);
  vInk(g, hg, ST.ink, 2.8);
  // eyes: tall dashes (neutral) / sly lids when casting
  g.strokeStyle = ST.ink; g.lineCap = 'round';
  if (cast) { g.lineWidth = 2.2; g.beginPath(); g.moveTo(1, -2); g.lineTo(6, -1); g.moveTo(9, -1.5); g.lineTo(14, -3); g.stroke(); }
  else { g.lineWidth = 3; g.beginPath(); g.moveTo(3.5, -5); g.lineTo(3.5, 1); g.moveTo(10, -5); g.lineTo(10, 1); g.stroke(); }
  g.beginPath(); g.ellipse(7, 6, cast ? 3.5 : 2.2, cast ? 3 : 1.6, 0, 0, Math.PI * 2); vInk(g, '#E5525B', ST.ink, 1.5);
  g.restore();
  // scarf wrap + emblem
  g.beginPath(); g.moveTo(-15, 3); g.quadraticCurveTo(0, 12, 15, 3); g.lineTo(13, 10); g.quadraticCurveTo(0, 17, -13, 10); g.closePath(); vInk(g, ST.scarf, ST.ink, 2.5);
  g.beginPath(); g.moveTo(-12, 8); g.quadraticCurveTo(-22, 10 + flow * 3, -28, 4 + flow * 4); g.quadraticCurveTo(-20, 14, -10, 12); g.closePath(); vInk(g, ST.scarf, ST.ink, 2.2);
  circle(g, 5, 10, 5.5); vInk(g, ST.gold, ST.ink, 2);
  star(g, 5, 10, 3.2); g.fillStyle = ST.scarf; g.fill();
  if (cast) { const a = Math.min(1, (0.4 - e.modeT) / 0.4); star(g, 22, -4, 4 + a * 5); g.fillStyle = `rgba(255,212,77,${0.5 + a * 0.5})`; g.fill(); }
  g.restore();
}

// ---- MOUSELLE: dark-purple sorcerer, big round ears (one with a pink spiral), white face, angry eyes, magenta cape ----
const MS = { ear: '#4A1A6B', inner: '#7A2DB8', cape: '#D81B60', skin: '#F8F8FF', pink: '#FF4DA6', ink: '#2B0E4D' };
function drawMouselle(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 28);
  const walk = Math.sin(e.t * (Math.abs(e.vx) > 10 ? 10 : 3)), cast = e.mode === 'cast';
  // cape (behind)
  g.beginPath(); g.moveTo(-6, -36); g.quadraticCurveTo(-20, -18, -22 + walk * 2, 0); g.lineTo(-4, -4); g.lineTo(6, -2); g.quadraticCurveTo(12, -20, 8, -36); g.closePath();
  const cg = g.createLinearGradient(-20, -36, 10, 0); cg.addColorStop(0, '#E8457E'); cg.addColorStop(1, '#9A0F45');
  vInk(g, cg, MS.ink, 2.6);
  // boots
  for (const s of [-1, 1]) { rrect(g, s * 5 - 4 + walk * s * 2, -12, 8, 12, 3); vInk(g, MS.ear, MS.ink, 2.2); }
  // small dark body
  rrect(g, -9, -32, 18, 22, 7); vInk(g, MS.ear, MS.ink, 2.6);
  // collar
  g.beginPath(); g.moveTo(-11, -34); g.lineTo(-4, -26); g.lineTo(0, -32); g.lineTo(4, -26); g.lineTo(11, -34); g.lineTo(0, -30); g.closePath(); vInk(g, MS.cape, MS.ink, 2);
  // casting hand (white glove with pink orb)
  const hx = cast ? 18 : 11, hy = cast ? -30 : -18;
  vLimb(g, 4, -26, cast ? 1.9 : 0.6, 7, cast ? 1.7 : 0.9, 6, 4.5, MS.ear, MS.ink);
  circle(g, hx, hy, 4.5); vInk(g, MS.skin, MS.ink, 2);
  if (cast) { const gl = g.createRadialGradient(hx + 5, hy, 1, hx + 5, hy, 12); gl.addColorStop(0, 'rgba(255,77,166,0.9)'); gl.addColorStop(1, 'rgba(176,106,232,0)'); g.fillStyle = gl; circle(g, hx + 5, hy, 12); g.fill(); }
  // big round ears
  for (const [ex, ey] of [[-13, -58], [13, -60]]) { circle(g, ex, ey, 10.5); vInk(g, MS.ear, MS.ink, 2.6); circle(g, ex, ey, 6); g.fillStyle = MS.inner; g.fill(); }
  // pink spiral on the right ear (key feature)
  g.beginPath(); for (let a = 0; a < Math.PI * 4; a += 0.3) { const r = 1 + a * 0.45; g.lineTo(13 + Math.cos(a) * r, -60 + Math.sin(a) * r); }
  g.strokeStyle = MS.pink; g.lineWidth = 1.6; g.stroke();
  // head + white face
  circle(g, 0, -44, 12); vInk(g, MS.ear, MS.ink, 2.6);
  g.beginPath(); g.ellipse(2.5, -41, 9, 9.5, 0, 0, Math.PI * 2); g.fillStyle = MS.skin; g.fill();
  // angry eyes
  for (const [ex, d] of [[-1, 1], [6, -1]]) {
    g.beginPath(); g.moveTo(ex - 3, -46 - d * 1.5); g.lineTo(ex + 3, -46 + d * 1.5); g.lineTo(ex + 0.5, -40.5); g.closePath(); g.fillStyle = MS.ink; g.fill();
  }
  g.beginPath(); g.moveTo(-1, -36); g.quadraticCurveTo(3, cast ? -33 : -35, 7, -37); g.strokeStyle = MS.ink; g.lineWidth = 1.8; g.stroke();
  g.restore();
}
// ---- THE HOPLORD: lanky crowned rabbit, one big expressive eye, ball hands, big feet ----
const HL = { body: '#F9F7FF', shade: '#D6CFFF', ink: '#1A0F2E', dark: '#6A3DFF', light: '#B784FF', ear: '#FF8ED6', crown: '#FFD83D', eye: '#FF2E6E' };
function drawHoplord(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 42);
  const dash = e.mode === 'dash', crouch = e.mode === 'crouch', air = !e.onGround;
  const run = Math.sin(e.t * (dash ? 24 : 9));
  const hip = crouch ? -26 : -36, lean = dash ? 0.4 : 0;
  // legs: dark-purple stick legs, big lavender feet
  for (const [s, col] of [[-1, HL.dark], [1, HL.light]]) {
    const a = air ? s * 0.5 : s * run * (dash ? 0.9 : 0.25);
    const f = vLimb(g, s * 4, hip, a, 18, a - (crouch ? 1.1 : 0.2), 16, 4.5, col, HL.ink);
    ell(g, f.fx + 4, f.fy - 3, 9, 5); vInk(g, HL.shade, HL.ink, 2.5);
  }
  g.save(); g.translate(0, hip); g.rotate(lean);
  g.strokeStyle = HL.ink; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(2, -14); g.stroke();
  g.strokeStyle = HL.dark; g.lineWidth = 3.5; g.stroke();
  // arms with white ball hands (swipe forward when dashing)
  for (const [s, a] of [[-1, dash ? -1.4 : -0.6 + run * 0.3], [1, dash ? 1.6 : 0.7 - run * 0.3]]) {
    const f = vLimb(g, s * 2, -10, a, 16, a, 0.1, 3.5, HL.dark, HL.ink);
    circle(g, f.fx, f.fy, 5); vInk(g, HL.body, HL.ink, 2.2);
  }
  // head + long ears + crown
  g.translate(3, -26);
  for (const [ex, a] of [[-6, -0.45], [6, 0.4]]) {
    g.save(); g.translate(ex, -9); g.rotate(a + Math.sin(e.t * 6 + ex) * 0.05);
    g.beginPath(); g.moveTo(-5, 0); g.quadraticCurveTo(-9, -22, 0, -34); g.quadraticCurveTo(9, -22, 5, 0); g.closePath(); vInk(g, HL.body, HL.ink, 2.5);
    g.beginPath(); g.moveTo(-2.5, -3); g.quadraticCurveTo(-5, -20, 0, -29); g.quadraticCurveTo(5, -20, 2.5, -3); g.closePath(); g.fillStyle = HL.ear; g.fill();
    g.restore();
  }
  circle(g, 0, 0, 13); vInk(g, HL.body, HL.ink, 3);
  g.beginPath(); g.moveTo(-6, -11); g.lineTo(-6, -18); g.lineTo(-2, -14); g.lineTo(0, -20); g.lineTo(2, -14); g.lineTo(6, -18); g.lineTo(6, -11); g.closePath(); vInk(g, HL.crown, HL.ink, 1.8);
  // big round eye with angry brow, small eye beside it
  circle(g, 5, -1, 6); vInk(g, '#ffffff', HL.ink, 2); circle(g, 6.5, -0.5, 2.6); g.fillStyle = dash ? HL.eye : HL.ink; g.fill();
  circle(g, -4, -1, 2.4); g.fillStyle = HL.ink; g.fill();
  g.strokeStyle = HL.ink; g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, -8); g.lineTo(11, -6); g.stroke();
  g.beginPath(); g.arc(3, 6, 4, 0.2, Math.PI - 0.6); g.stroke();
  g.restore();
  g.restore();
}

// ---- THE CROSSBLADE: two crossed blades, each with its own face ----
const CB = { body: '#F4F4F4', shade: '#C9C9C9', ink: '#1A1A1A', stripe: '#3A3A3A', aura: '#8A4DFF', eye: '#E02B8C' };
function drawCrossblade(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h / 2);
  if (e.flash > 0) hitFlash(g);
  if (e.dead) g.rotate(e.rot); else g.rotate(e.rot);
  const att = e.mode === 'spin' || e.mode === 'spinPrep' || e.mode === 'cut';
  if (att) { const gl = g.createRadialGradient(0, 0, 4, 0, 0, 46); gl.addColorStop(0, 'rgba(138,77,255,0.5)'); gl.addColorStop(1, 'rgba(138,77,255,0)'); g.fillStyle = gl; circle(g, 0, 0, 46); g.fill(); }
  for (const [a, face] of [[Math.PI / 4, 0], [-Math.PI / 4, 1]]) {
    g.save(); g.rotate(a);
    rrect(g, -38, -9, 76, 18, 9);
    const bg = g.createLinearGradient(0, -9, 0, 9); bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, CB.shade); vInk(g, bg, CB.ink, 3);
    g.fillStyle = CB.stripe; rrect(g, -26, -2.5, 46, 5, 2.5); g.fill();
    // face near the upper end of each blade
    g.save(); g.translate(face ? -24 : 24, 0); g.rotate(face ? Math.PI / 2 : -Math.PI / 2);
    for (const [ex, d] of [[-4, 1], [4, -1]]) { g.beginPath(); g.moveTo(ex - 3, -2 - d); g.lineTo(ex + 3, -2 + d); g.lineTo(ex, 1); g.closePath(); g.fillStyle = att ? CB.eye : CB.ink; g.fill(); }
    g.beginPath(); g.arc(0, 3, 3.5, 0.2, Math.PI - 0.2); g.strokeStyle = CB.ink; g.lineWidth = 1.6; g.stroke();
    g.restore();
    g.restore();
  }
  g.restore();
}

// ---- THE GRINDER: tall blocky "grinder" shape, overhanging head plate, single eye, hinge jaw, rivets ----
const GR = { body: '#EDEDED', shade: '#B5B5B5', ink: '#1F1F1F', metal: '#6E6E6E', rivet: '#9A3FCD' };
function drawGrinder(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h); villainFrame(g, e, 43);
  const prep = e.mode === 'stompPrep', stomp = e.mode === 'stomp', bite = e.mode === 'bite';
  const lift = prep ? -10 * Math.min(1, (0.7 - e.modeT) / 0.7) : 0, squash = stomp ? 0.92 : 1;
  const walk = Math.abs(e.vx) > 5 ? Math.sin(e.t * 8) * 2 : 0;
  g.scale(1, squash); g.translate(0, lift);
  // heavy base
  rrect(g, -32, -12, 64, 12, 4); vInk(g, GR.shade, GR.ink, 3);
  // back column with purple rivets
  rrect(g, -30, -84 + walk, 20, 74, 4);
  const cg = g.createLinearGradient(-30, 0, -10, 0); cg.addColorStop(0, GR.body); cg.addColorStop(1, GR.shade); vInk(g, cg, GR.ink, 3);
  for (let i = 0; i < 3; i++) { circle(g, -20, -70 + i * 20 + walk, 3.2); vInk(g, GR.rivet, GR.ink, 1.5); }
  // overhanging head plate (the top bar of the "G")
  g.beginPath(); g.moveTo(-30, -86 + walk); g.lineTo(22, -90 + walk); g.quadraticCurveTo(32, -88 + walk, 32, -78 + walk); g.lineTo(30, -66 + walk); g.lineTo(-10, -60 + walk); g.lineTo(-10, -84 + walk); g.closePath();
  const hg = g.createLinearGradient(0, -90, 0, -60); hg.addColorStop(0, '#ffffff'); hg.addColorStop(1, GR.shade); vInk(g, hg, GR.ink, 3);
  // single eye at the front + angry brow
  circle(g, 20, -79 + walk, 6); vInk(g, '#ffffff', GR.ink, 2); circle(g, 21.5, -78.5 + walk, 3.4); g.fillStyle = '#000'; g.fill();
  g.strokeStyle = GR.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(12, -88 + walk); g.lineTo(28, -84 + walk); g.stroke();
  // hinge jaw plate (opens on a crush bite)
  const jaw = bite ? Math.sin(Math.min(1, (0.5 - e.modeT) / 0.5) * Math.PI) * 0.5 : 0;
  g.save(); g.translate(-4, -12); g.rotate(-jaw);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(10, -40); g.lineTo(24, -40); g.lineTo(16, 0); g.closePath(); vInk(g, GR.shade, GR.ink, 3);
  brush(g, 12, -36, 6, -6, 2, '#ffffff', 0.6);
  g.restore();
  g.restore();
}

// ---- THE ARCLIGHT: tall floating figure, smiling minimal face, flowing light arcs, wing-like arms, crescent blade ----
const AL = { body: '#F9F7FF', shade: '#D9D0FF', ink: '#2A0D63', purple: '#8E45FF', glow: '#E9C6FF', light: '#FFE84D' };
function drawArclight(g, e) {
  g.save(); g.translate(e.x + e.w / 2, e.y + e.h / 2);
  if (e.dead) g.rotate(e.rot);
  if (e.flash > 0) hitFlash(g);
  g.scale(e.dir, 1);
  const t = e.t, cast = e.mode === 'slash' || e.mode === 'collapse';
  // purple shadow pool below
  ell(g, 0, 54, 24, 5); g.fillStyle = 'rgba(142,69,255,0.35)'; g.fill();
  // flowing light arcs from the head
  for (const [k, w] of [[0, 3], [1, 2.2]]) {
    g.beginPath(); g.moveTo(2, -40); g.quadraticCurveTo(-20 - k * 8, -64 + Math.sin(t * 3 + k) * 5, -46 - k * 6, -46 + Math.sin(t * 3 + k + 1) * 6);
    g.strokeStyle = AL.ink; g.lineWidth = w + 3; g.lineCap = 'round'; g.stroke(); g.strokeStyle = k ? AL.purple : AL.shade; g.lineWidth = w; g.stroke();
  }
  // wing-like arms (raised when casting)
  for (const [s, col] of [[-1, AL.shade], [1, AL.body]]) {
    const up = cast ? -14 : Math.sin(t * 2 + s) * 3;
    g.beginPath(); g.moveTo(0, -20); g.quadraticCurveTo(s * 34, -26 + up, s * 40, 6 + up); g.quadraticCurveTo(s * 20, -2, 0, -6); g.closePath();
    const wg = g.createLinearGradient(0, -20, s * 40, 6); wg.addColorStop(0, col); wg.addColorStop(1, AL.purple); vInk(g, wg, AL.ink, 2.5);
  }
  // body
  g.beginPath(); g.moveTo(-8, -24); g.quadraticCurveTo(-14, 4, 0, 30); g.quadraticCurveTo(14, 4, 8, -24); g.closePath(); vInk(g, AL.body, AL.ink, 2.5);
  // crescent lower blade
  g.beginPath(); g.arc(0, 30, 16, 0.15, Math.PI - 0.15); g.arc(0, 26, 12, Math.PI - 0.3, 0.3, true); g.closePath();
  const cgl = g.createRadialGradient(0, 36, 2, 0, 36, 26); cgl.addColorStop(0, 'rgba(255,232,77,0.6)'); cgl.addColorStop(1, 'rgba(255,232,77,0)');
  vInk(g, AL.light, AL.ink, 2.5); g.fillStyle = cgl; circle(g, 0, 36, 26); g.fill();
  // head with minimalist smiling face
  circle(g, 2, -34, 11); vInk(g, '#ffffff', AL.ink, 2.6);
  ell(g, 0, -36, 1.4, 2.4); g.fillStyle = AL.ink; g.fill(); ell(g, 6, -36, 1.4, 2.4); g.fill();
  g.beginPath(); g.arc(3, -32, 4, 0.2, Math.PI - 0.2); g.strokeStyle = AL.ink; g.lineWidth = 1.8; g.stroke();
  if (cast) { const a = 0.5 + 0.5 * Math.sin(t * 20); circle(g, 26, -10, 6 + a * 4); g.fillStyle = `rgba(255,232,77,${0.5 + a * 0.4})`; g.fill(); }
  g.restore();
}

// ---- THE GATEKEEPER: massive arch, pillar legs, digital face screen, crowned controller, swirling void core ----
const GK = { main: '#1A0A2E', shade: '#3D0F6B', core: '#8E00FF', glow: '#C66BFF', trim: '#FFB300', eye: '#FFD23F', void: '#000000', ink: '#0B0414' };
function drawGatekeeper(g, b) {
  const st = b.state, t = b.anim;
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h);
  if (b.flash > 0) hitFlash(g);
  if (st === 'dead') { g.translate(R(-4, 4), 0); g.globalAlpha = 0.4 + 0.6 * clamp(b.t / 2.4, 0, 1); }
  // tilt toward the slamming leg (pivot on the other foot), kneel when dazed
  const side = b.slamSide || 1;
  if (b.tilt) { g.translate(-side * 75, 0); g.rotate(-b.tilt); g.translate(side * 75, 0); }
  g.scale(1, 1 - 0.2 * b.crouch);
  const bob = st === 'walk' ? Math.abs(Math.sin(t * 5.2)) * -3 : 0;
  g.translate(0, bob);
  // swirling void aura (big, behind)
  const aura = g.createRadialGradient(0, -90, 20, 0, -90, 150); aura.addColorStop(0, 'rgba(198,107,255,0.25)'); aura.addColorStop(1, 'rgba(142,0,255,0)');
  g.fillStyle = aura; g.fillRect(-160, -250, 320, 260);
  // the arch body
  g.beginPath();
  g.moveTo(-100, 0); g.lineTo(-100, -118); g.quadraticCurveTo(-100, -172, -44, -172); g.lineTo(44, -172); g.quadraticCurveTo(100, -172, 100, -118); g.lineTo(100, 0);
  g.lineTo(52, 0); g.lineTo(52, -82); g.quadraticCurveTo(52, -112, 0, -112); g.quadraticCurveTo(-52, -112, -52, -82); g.lineTo(-52, 0); g.closePath();
  const bg = g.createLinearGradient(-100, -172, 100, 0); bg.addColorStop(0, GK.shade); bg.addColorStop(0.5, GK.main); bg.addColorStop(1, '#2a0d4a');
  g.fillStyle = bg; g.fill(); g.lineWidth = 5; g.strokeStyle = GK.ink; g.lineJoin = 'round'; g.stroke();
  // lavender rim light + glowing feet cuffs
  g.strokeStyle = 'rgba(198,107,255,0.6)'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(-94, -20); g.lineTo(-94, -116); g.quadraticCurveTo(-94, -166, -44, -166); g.lineTo(30, -166); g.stroke();
  for (const fx of [-76, 76]) { rrect(g, fx - 25, -18, 50, 18, 5); vInk(g, GK.glow, GK.ink, 3); }
  // orange circuit lines (zigzags) on both legs
  g.strokeStyle = GK.trim; g.lineWidth = 3; g.lineCap = 'round';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 70, -150); g.lineTo(s * 84, -120); g.lineTo(s * 70, -96); g.lineTo(s * 84, -66); g.lineTo(s * 72, -36); g.stroke(); }
  // digital face screen
  rrect(g, -46, -164, 92, 42, 8); vInk(g, '#0a0410', GK.trim, 4);
  g.fillStyle = GK.eye;
  if (st === 'stunned' || st === 'dead') {
    for (const ex of [-20, 20]) { g.save(); g.translate(ex, -143); g.rotate(t * 6); g.strokeStyle = GK.eye; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 7, 0, 4.5); g.stroke(); g.restore(); }
  } else {
    const fury = b.enraged || st === 'slamPrep' || st === 'burstPrep';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 34, -152 + (fury ? 0 : 2)); g.lineTo(s * 8, -142); g.lineTo(s * 30, -134); g.closePath(); g.fill(); }
    if (fury) { g.strokeStyle = '#FF4D6A'; g.lineWidth = 2; g.beginPath(); g.moveTo(-36, -156); g.lineTo(-8, -150); g.moveTo(36, -156); g.lineTo(8, -150); g.stroke(); }
  }
  // crowned controller on top (antenna + tiny crown)
  g.strokeStyle = GK.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(6, -180); g.quadraticCurveTo(14, -196, 22, -194); g.stroke();
  circle(g, 22, -194, 3); g.fillStyle = GK.trim; g.fill();
  circle(g, 0, -182, 11); vInk(g, GK.shade, GK.ink, 3);
  circle(g, -3, -184, 3); g.fillStyle = GK.eye; g.fill();
  g.beginPath(); g.moveTo(-8, -192); g.lineTo(-8, -200); g.lineTo(-3, -195); g.lineTo(0, -203); g.lineTo(3, -195); g.lineTo(8, -200); g.lineTo(8, -192); g.closePath(); vInk(g, GK.eye, GK.ink, 2);
  // swirling void core floating under the arch
  const cy = -GK_CORE_Y + Math.sin(t * 2.4) * 3, pulse = st === 'burstPrep' ? 1 + 0.25 * Math.sin(t * 30) : 1;
  const cgl = g.createRadialGradient(0, cy, 4, 0, cy, 44 * pulse); cgl.addColorStop(0, 'rgba(142,0,255,0.7)'); cgl.addColorStop(1, 'rgba(142,0,255,0)');
  g.fillStyle = cgl; circle(g, 0, cy, 44 * pulse); g.fill();
  circle(g, 0, cy, 20 * pulse); vInk(g, GK.void, GK.glow, 3);
  g.save(); g.translate(0, cy); g.rotate(t * 4); g.strokeStyle = GK.core; g.lineWidth = 3;
  for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, 0, (8 + k * 4) * pulse, k * 2.1, k * 2.1 + 3.4); g.stroke(); }
  g.restore();
  if (st === 'stunned') for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; star(g, Math.cos(a) * 40, -205 + Math.sin(a) * 10, 8); inked(g, '#ffe14d', 2.5); }
  g.restore();
}
// ---- THE FLARESHADE: flowing dark flame spirit, spiky flame crown, yellow X eyes, sharp grin, dangling earring ----
const FS = { body: '#1A0A2E', shade: '#3D0F6B', flame: '#FF2E8C', glow: '#FF6AD5', eye: '#FFE74D', teeth: '#FFFFFF', ink: '#0d0518' };
function drawFlareshade(g, b) {
  const st = b.state, t = b.anim;
  if (st === 'dashPrep') { const y = b.y + b.h / 2, a = 0.35 + 0.35 * Math.sin(t * 30);
    g.save(); g.strokeStyle = `rgba(255,46,140,${a})`; g.lineWidth = 4; g.setLineDash([18, 12]); g.beginPath(); g.moveTo(G.arena.l + TS, y); g.lineTo(G.arena.r - TS, y); g.stroke(); g.setLineDash([]); g.restore(); }
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h);
  if (b.flash > 0) hitFlash(g);
  if (st === 'dead') { g.translate(R(-4, 4), 0); g.globalAlpha = 0.4 + 0.6 * clamp(b.t / 2.4, 0, 1); }
  g.scale(b.facing, 1);
  const low = st === 'stunned' ? 0.82 : 1; // exhausted: smaller, dimmer flame
  g.scale(low, low);
  const fl = Math.sin(t * 14) * 3, fl2 = Math.sin(t * 11 + 1) * 4;
  const big = st === 'infernoPrep' || b.enraged ? 1.12 : 1;
  // outer magenta flame aura (flickering), drawn behind the dark body
  g.save(); g.scale(big, big);
  const og = g.createLinearGradient(0, -150, 0, 0); og.addColorStop(0, FS.glow); og.addColorStop(1, FS.flame);
  g.globalAlpha *= low < 1 ? 0.55 : 0.9;
  g.beginPath(); g.moveTo(-8, -126 + fl); g.quadraticCurveTo(40, -126, 42, -84); g.quadraticCurveTo(44, -48, 12, -34);
  g.quadraticCurveTo(-10, -22, -40, -4 + fl2); g.quadraticCurveTo(-74, 4, -96, -6 + fl); g.quadraticCurveTo(-60, -22, -40, -40);
  g.quadraticCurveTo(-44, -80, -26, -112); g.closePath(); g.fillStyle = og; g.fill();
  g.restore();
  // spiky flame crown (behind the head)
  for (const [bx, tx2, ty2] of [[-22, -50, -142 + fl], [-10, -26, -158 + fl2], [4, 2, -156 - fl], [16, 30, -140 + fl2], [-26, -62, -118]]) {
    g.beginPath(); g.moveTo(bx - 9, -104); g.quadraticCurveTo(bx - 4, -128, tx2, ty2); g.quadraticCurveTo(bx + 6, -122, bx + 10, -100); g.closePath();
    const cg = g.createLinearGradient(bx, -100, tx2, ty2); cg.addColorStop(0, FS.body); cg.addColorStop(1, FS.flame); vInk(g, cg, FS.ink, 2.5);
  }
  // dark flowing body + tail
  g.beginPath(); g.moveTo(-20, -96); g.quadraticCurveTo(-34, -60, -18, -40); g.quadraticCurveTo(-40, -22, -78, -12 + fl2 * 0.5);
  g.quadraticCurveTo(-46, -6, -14, -22); g.quadraticCurveTo(14, -38, 24, -66); g.closePath();
  const bg = g.createLinearGradient(-60, -100, 30, -10); bg.addColorStop(0, FS.shade); bg.addColorStop(1, FS.body); vInk(g, bg, FS.ink, 3);
  g.strokeStyle = FS.flame; g.lineWidth = 3; g.beginPath(); g.moveTo(-74, -12 + fl2 * 0.5); g.quadraticCurveTo(-44, -10, -16, -24); g.stroke(); // hot edge of the tail
  // flame-arm wisp
  g.beginPath(); g.moveTo(14, -54); g.quadraticCurveTo(40, -58 + fl, 54, -40); g.quadraticCurveTo(36, -46, 16, -44); g.closePath(); vInk(g, FS.shade, FS.ink, 2.4);
  // head
  const hg = g.createRadialGradient(-2, -90, 4, 4, -82, 34); hg.addColorStop(0, FS.shade); hg.addColorStop(1, FS.body);
  circle(g, 4, -82, 30); vInk(g, hg, FS.ink, 3);
  // dangling earring
  g.strokeStyle = FS.ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-22, -80); g.lineTo(-24 + Math.sin(t * 3) * 3, -56); g.stroke();
  circle(g, -24 + Math.sin(t * 3) * 3, -52, 5); vInk(g, FS.shade, FS.ink, 2);
  // yellow X eyes (swirl when exhausted)
  for (const ex of [-4, 18]) {
    circle(g, ex, -88, 8.5); vInk(g, FS.eye, FS.ink, 2.5);
    g.strokeStyle = FS.ink; g.lineWidth = 2.6; g.lineCap = 'round';
    if (st === 'stunned' || st === 'dead') { g.beginPath(); g.arc(ex, -88, 4, t * 6, t * 6 + 4.5); g.stroke(); }
    else { g.beginPath(); g.moveTo(ex - 4, -92); g.lineTo(ex + 4, -84); g.moveTo(ex + 4, -92); g.lineTo(ex - 4, -84); g.stroke(); }
  }
  // wide sharp grin
  g.beginPath(); g.moveTo(-14, -73); g.quadraticCurveTo(8, st === 'burstPrep' || st === 'infernoPrep' ? -52 : -58, 32, -76); g.quadraticCurveTo(8, -70, -14, -73); g.closePath();
  vInk(g, FS.teeth, FS.ink, 2);
  g.strokeStyle = FS.ink; g.lineWidth = 1.2; for (const tx2 of [-4, 4, 12, 20]) { g.beginPath(); g.moveTo(tx2, -71); g.lineTo(tx2 + 1, -66); g.stroke(); }
  if (st === 'stunned') for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; star(g, 4 + Math.cos(a) * 30, -130 + Math.sin(a) * 8, 7); inked(g, '#ffe14d', 2.5); }
  g.restore();
}
// ---- ZIGVOLT: angular white zigzag "Z" body, long snout, striped crest fin, big wing-fins, pink eye, purple swirl ----
const ZV = { main: '#F5F5FF', shade: '#D9D7F0', ink: '#1A1A2E', core: '#8B3DFF', detail: '#C28AFF', eye: '#FF2ED6' };
function drawZigvolt(g, b) {
  const st = b.state, t = b.anim;
  if (st === 'dashPrep') { // warning line across the arena at dash height
    const y = b.y + b.h / 2, a = 0.35 + 0.35 * Math.sin(t * 30);
    g.save(); g.strokeStyle = `rgba(255,46,214,${a})`; g.lineWidth = 4; g.setLineDash([18, 12]);
    g.beginPath(); g.moveTo(G.arena.l + TS, y); g.lineTo(G.arena.r - TS, y); g.stroke(); g.setLineDash([]); g.restore();
  }
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h);
  if (b.flash > 0) hitFlash(g);
  if (st === 'dead') { g.translate(R(-4, 4), 0); g.globalAlpha = 0.4 + 0.6 * clamp(b.t / 2.4, 0, 1); }
  g.scale(b.facing, 1);
  if (st === 'dash') g.rotate(0.08);
  if (st === 'stunned') g.rotate(-0.15);
  const flap = Math.sin(t * (st === 'dash' ? 20 : 6)) * 0.06;
  // swirling purple base / tail
  ell(g, -6, -6, 46, 9); const tg = g.createLinearGradient(-50, 0, 40, 0); tg.addColorStop(0, ZV.detail); tg.addColorStop(1, ZV.core); vInk(g, tg, ZV.ink, 3);
  g.strokeStyle = ZV.detail; g.lineWidth = 3; g.beginPath(); g.arc(-30, -10, 10, 0.3, 4.2); g.stroke();
  // big back fins (wing-like), striped
  g.save(); g.translate(-8, -66); g.rotate(flap);
  for (const [pts, k] of [[[-2, -10, -36, -58, -92, -56, -52, -32, -16, 6], 0], [[-4, 2, -52, -22, -100, -6, -58, 0, -16, 18], 1], [[-6, 14, -46, 10, -82, 30, -46, 24, -12, 28], 2]]) {
    g.beginPath(); g.moveTo(pts[0], pts[1]); g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); g.quadraticCurveTo(pts[6], pts[7], pts[8], pts[9]); g.closePath();
    const fg = g.createLinearGradient(0, 0, pts[4], pts[5]); fg.addColorStop(0, ZV.main); fg.addColorStop(1, k === 1 ? ZV.core : ZV.detail);
    vInk(g, fg, ZV.ink, 2.6);
    g.strokeStyle = 'rgba(139,61,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(pts[0] - 6, pts[1]); g.lineTo(pts[4] * 0.7, pts[5] * 0.7 + 4); g.stroke();
  }
  g.restore();
  // the zigzag "Z" body
  g.beginPath();
  for (const [x, y] of [[-30, -98], [16, -102], [64, -80], [14, -72], [-2, -72], [-30, -30], [26, -28], [32, -12], [-46, -12], [-50, -24], [-34, -76]]) g.lineTo(x, y);
  g.closePath();
  const bg = g.createLinearGradient(-40, -100, 40, -10); bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, ZV.shade);
  vInk(g, bg, ZV.ink, 3.5);
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-26, -95); g.lineTo(14, -98); g.lineTo(50, -82); g.stroke();
  // striped crest fin
  g.beginPath(); g.moveTo(-26, -98); g.quadraticCurveTo(-32, -132, -6, -140); g.quadraticCurveTo(-8, -118, 6, -101); g.closePath();
  const cg = g.createLinearGradient(-30, -140, 6, -100); cg.addColorStop(0, ZV.core); cg.addColorStop(1, ZV.detail); vInk(g, cg, ZV.ink, 2.6);
  g.strokeStyle = '#2a1060'; g.lineWidth = 1.6; for (const k of [0.3, 0.55, 0.8]) { g.beginPath(); g.moveTo(-26 + k * 22, -100 - k * 4); g.lineTo(-24 + k * 14, -122 - k * 10); g.stroke(); }
  // glowing pink eye + mouth line
  const eg = g.createRadialGradient(30, -86, 0, 30, -86, 14); eg.addColorStop(0, 'rgba(255,46,214,0.8)'); eg.addColorStop(1, 'rgba(255,46,214,0)'); g.fillStyle = eg; circle(g, 30, -86, 14); g.fill();
  g.beginPath(); g.moveTo(22, -91); g.lineTo(40, -85); g.lineTo(24, -82); g.closePath(); g.fillStyle = st === 'stunned' ? '#9a8aa8' : ZV.eye; g.fill();
  g.strokeStyle = ZV.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(18, -76); g.lineTo(54, -79); g.stroke();
  // little pink wing emblem on the torso
  g.beginPath(); g.moveTo(-28, -46); g.quadraticCurveTo(-20, -58, -12, -50); g.quadraticCurveTo(-18, -48, -22, -40); g.closePath(); g.fillStyle = ZV.eye; g.fill();
  if (b.enraged || st === 'dash' || st === 'overloadPrep') { // crackling electricity
    g.strokeStyle = Math.random() < 0.5 ? '#8ff3ff' : '#FF2ED6'; g.lineWidth = 2;
    for (let i = 0; i < 3; i++) { let x = R(-60, 50), y = R(-110, -10); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += R(-12, 14); y += R(-12, 12); g.lineTo(x, y); } g.stroke(); }
  }
  if (st === 'stunned') for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; star(g, 10 + Math.cos(a) * 30, -124 + Math.sin(a) * 8, 7); inked(g, '#ffe14d', 2.5); }
  g.restore();
}
function drawPillar(g, o) {
  const floor = 13 * TS;
  if (o.style === 'bolt') { // Zigvolt's lightning: dotted aim line + floor glow, then a bolt from the sky
    if (o.warn > 0) {
      const a = 0.35 + 0.35 * Math.sin(o.t * 24);
      ell(g, o.x, floor - 4, 30, 8); g.fillStyle = `rgba(143,243,255,${a})`; g.fill();
      g.save(); g.strokeStyle = `rgba(143,243,255,${a * 0.6})`; g.lineWidth = 2; g.setLineDash([4, 10]); g.beginPath(); g.moveTo(o.x, 0); g.lineTo(o.x, floor); g.stroke(); g.restore();
      return;
    }
    g.save(); g.globalAlpha = Math.min(1, o.life / 0.2);
    const gl = g.createLinearGradient(o.x - 26, 0, o.x + 26, 0); gl.addColorStop(0, 'rgba(143,243,255,0)'); gl.addColorStop(0.5, 'rgba(143,243,255,0.5)'); gl.addColorStop(1, 'rgba(143,243,255,0)');
    g.fillStyle = gl; g.fillRect(o.x - 26, 0, 52, floor);
    for (const [col, w] of [['#8B3DFF', 9], ['#8ff3ff', 5], ['#ffffff', 2]]) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let y = 0; g.moveTo(o.x, y);
      srand(Math.floor(o.x) + Math.floor(o.t * 20)); while (y < floor) { y += 34; g.lineTo(o.x + rr(-12, 12), Math.min(y, floor)); } g.stroke();
    }
    g.restore();
    return;
  }
  if (o.warn > 0) { // warning glow on the floor
    const a = 0.35 + 0.35 * Math.sin(o.t * 22);
    ell(g, o.x, floor - 4, 30, 8); g.fillStyle = `rgba(198,107,255,${a})`; g.fill();
    g.fillStyle = `rgba(198,107,255,${a * 0.25})`; g.fillRect(o.x - 18, floor - 220, 36, 216);
    return;
  }
  const fade = Math.min(1, o.life / 0.25);
  g.save(); g.globalAlpha = fade;
  const gr = g.createLinearGradient(o.x - 22, 0, o.x + 22, 0); gr.addColorStop(0, 'rgba(142,0,255,0)'); gr.addColorStop(0.3, '#8E00FF'); gr.addColorStop(0.5, '#F3E0FF'); gr.addColorStop(0.7, '#8E00FF'); gr.addColorStop(1, 'rgba(142,0,255,0)');
  g.fillStyle = gr; g.fillRect(o.x - 22, 0, 44, floor);
  g.strokeStyle = '#ffffff'; g.lineWidth = 2;
  g.beginPath(); let y = floor; g.moveTo(o.x, y); while (y > 0) { y -= 30; g.lineTo(o.x + R(-8, 8), y); } g.stroke();
  g.restore();
}
// ---- THE OVERLORD: tall, sharp white beak-head with crest, magenta scarf, lavender armor,
//      spotted tentacle arms, wide dark legs, long tail ----
const OV = { main: '#F3F1FF', dark: '#4B2A7A', torso: '#9A77FF', tent: '#6D2C8F', spot: '#FF7AC8', scarf: '#E0266B', eye: '#FF1E63', ink: '#220F3D' };
function ovTentacle(g, pts, w0) {
  const N = 16, P = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    P.push([u * u * u * pts[0][0] + 3 * u * u * t * pts[1][0] + 3 * u * t * t * pts[2][0] + t * t * t * pts[3][0],
            u * u * u * pts[0][1] + 3 * u * u * t * pts[1][1] + 3 * u * t * t * pts[2][1] + t * t * t * pts[3][1]]);
  }
  g.lineCap = 'round';
  for (const pass of [0, 1]) for (let i = 0; i < N; i++) {
    const w = w0 * (1 - i / N * 0.85);
    g.beginPath(); g.moveTo(P[i][0], P[i][1]); g.lineTo(P[i + 1][0], P[i + 1][1]);
    g.strokeStyle = pass ? (i > N * 0.78 ? OV.scarf : OV.tent) : OV.ink; g.lineWidth = pass ? w : w + 5; g.stroke();
  }
  for (const i of [3, 6, 9, 12]) { const w = w0 * (1 - i / N * 0.85); circle(g, P[i][0], P[i][1], w * 0.3); g.fillStyle = OV.spot; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OV.ink; g.stroke(); }
  return P[N];
}
function drawOverlord(g, b) {
  const st = b.state, t = b.anim, sway = Math.sin(t * 2.2);
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h);
  if (b.flash > 0) hitFlash(g);
  if (st === 'dead') { g.translate(R(-4, 4), 0); g.globalAlpha = 0.4 + 0.6 * clamp(b.t / 2.4, 0, 1); }
  g.scale(b.facing, 1);
  const walk = Math.abs(b.vx) > 5 ? Math.sin(t * 7) : 0;
  const lean = st === 'strikePrep' ? -0.14 : st === 'strike' ? 0.16 : st === 'stunned' ? 0.24 : st === 'surgePrep' ? -0.06 : 0;
  // long tail (behind)
  g.beginPath(); g.moveTo(-8, -66); g.quadraticCurveTo(-52, -42 + sway * 4, -100, -4); g.quadraticCurveTo(-50, -26, -6, -50); g.closePath();
  const tg = g.createLinearGradient(-8, -60, -100, 0); tg.addColorStop(0, OV.tent); tg.addColorStop(1, OV.scarf);
  vInk(g, tg, OV.ink, 3);
  // wide dark legs + big feet
  for (const [s, col] of [[-1, '#3a2060'], [1, OV.dark]]) {
    const a = s * 0.38 + (s > 0 ? walk : -walk) * 0.18;
    const f = vLimb(g, s * 12, -62, a, 32, a * 0.6, 28, 17, col, OV.ink);
    ell(g, f.fx + 8, f.fy - 4, 17, 8); vInk(g, col, OV.ink, 3);
  }
  g.save(); g.translate(0, -62); g.rotate(lean);
  // back tentacle arm
  ovTentacle(g, [[-16, -42], [-48, -52 + sway * 6], [-68, -10 + sway * 5], [-60, 30]], 15);
  // dark body + lavender chest armor
  g.beginPath(); g.moveTo(-13, 4); g.lineTo(-18, -44); g.quadraticCurveTo(0, -52, 18, -44); g.lineTo(13, 4); g.closePath(); vInk(g, OV.dark, OV.ink, 3);
  g.beginPath(); g.moveTo(-9, -40); g.quadraticCurveTo(0, -44, 9, -40); g.lineTo(7, -12); g.quadraticCurveTo(0, -4, -7, -12); g.closePath();
  const cg = g.createLinearGradient(-9, -40, 9, -8); cg.addColorStop(0, '#C9B8FF'); cg.addColorStop(1, OV.torso); vInk(g, cg, OV.ink, 2.5);
  brush(g, -4, -36, -3, -18, 2, '#ffffff', 0.5);
  // scarf tails flowing back
  g.beginPath(); g.moveTo(-6, -48); g.quadraticCurveTo(-30, -60 + sway * 5, -52, -52 + sway * 7); g.quadraticCurveTo(-30, -50, -6, -42); g.closePath(); vInk(g, OV.scarf, OV.ink, 2.5);
  // head: sharp beak, spiky crest, glowing slit eye
  g.save(); g.translate(4, -62); g.rotate(st === 'surgePrep' ? -0.18 : st === 'intro' ? -0.25 : 0);
  g.beginPath(); g.moveTo(-12, 8); g.lineTo(-15, -6); g.lineTo(-10, -22); g.lineTo(-4, -12); g.lineTo(0, -30); g.lineTo(5, -14); g.lineTo(13, -26); g.lineTo(13, -8);
  g.lineTo(42, 0); g.lineTo(14, 8); g.quadraticCurveTo(0, 14, -12, 8); g.closePath();
  const hg = g.createLinearGradient(-12, -24, 30, 10); hg.addColorStop(0, '#FFFFFF'); hg.addColorStop(1, '#D8D0F0'); vInk(g, hg, OV.ink, 3);
  const eg = g.createRadialGradient(11, -3, 0, 11, -3, 10); eg.addColorStop(0, 'rgba(255,30,99,0.8)'); eg.addColorStop(1, 'rgba(255,30,99,0)');
  g.fillStyle = eg; circle(g, 11, -3, 10); g.fill();
  g.beginPath(); g.moveTo(5, -7); g.lineTo(17, -3); g.lineTo(7, -1); g.closePath(); g.fillStyle = st === 'stunned' ? '#9a8aa8' : OV.eye; g.fill();
  if (['strike', 'surge', 'surgePrep', 'intro', 'summon'].includes(st)) { g.beginPath(); g.moveTo(16, 4); g.lineTo(32, 2); g.lineTo(18, 9); g.closePath(); g.fillStyle = '#5a0a2a'; g.fill(); }
  g.restore();
  // scarf collar (over the neck)
  ell(g, 3, -46, 14, 5); vInk(g, OV.scarf, OV.ink, 2.5);
  // front tentacle arm: sways, sweeps the floor on a strike, raises an orb for a surge
  let pts;
  if (st === 'strike' || st === 'stunned') { const Rch = b.reach; pts = [[16, -42], [40, -60], [40 + Rch * 0.55, 20], [40 + Rch, 54]]; }
  else if (st === 'strikePrep') pts = [[16, -42], [-6, -70], [-30, -60], [-36, -40]];
  else if (st === 'surgePrep' || st === 'summon') pts = [[16, -42], [36, -66], [44, -78], [30, -90]];
  else pts = [[16, -42], [46, -48 + sway * 6], [64, -6 - sway * 4], [52, 30]];
  ovTentacle(g, pts, 16);
  if (st === 'surgePrep') { // dark orb charging
    const k = 1 - clamp(b.t / 0.95, 0, 1), rr2 = 6 + k * 14;
    const og = g.createRadialGradient(30, -6, 1, 30, -6, rr2 * 2); og.addColorStop(0, 'rgba(255,30,99,0.9)'); og.addColorStop(1, 'rgba(75,42,122,0)');
    g.fillStyle = og; circle(g, 30, -6, rr2 * 2); g.fill(); circle(g, 30, -6, rr2 * 0.6); vInk(g, OV.dark, OV.ink, 2);
  }
  if (st === 'stunned') for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; star(g, 6 + Math.cos(a) * 26, -100 + Math.sin(a) * 8, 7); inked(g, '#ffe14d', 2.5); }
  g.restore();
  g.restore();
}
function drawIcefall(g, o) {
  const floor = 13 * TS;
  if (o.warn > 0 || o.y < floor - 200) { // the shadow grows as it comes
    const k = o.warn > 0 ? clamp(1 - o.warn / 0.9, 0.2, 1) : 1;
    g.save(); g.globalAlpha = 0.25 + 0.35 * k; ell(g, o.x, floor - 3, 22 * k, 6 * k); g.fillStyle = '#1a3a66'; g.fill(); g.restore();
  }
  if (o.warn > 0) return;
  g.save(); g.translate(o.x, o.y);
  g.beginPath(); g.moveTo(-12, -32); g.lineTo(12, -32); g.lineTo(0, 16); g.closePath();
  const gr = g.createLinearGradient(-12, 0, 12, 0); gr.addColorStop(0, '#e8f8ff'); gr.addColorStop(1, '#5aa8e0');
  vInk(g, gr, '#14243F', 2.5); brush(g, -5, -26, -1, 6, 2, '#ffffff', 0.8);
  g.restore();
}
function drawEShot(g, o) {
  g.save(); g.translate(o.x, o.y);
  if (o.style === 'pebble') { // Craggle's lobbed pebble
    g.rotate(o.t * 8); g.beginPath(); g.moveTo(-9, -3); g.lineTo(-4, -9); g.lineTo(6, -8); g.lineTo(10, 1); g.lineTo(4, 9); g.lineTo(-7, 7); g.closePath();
    const pg = g.createRadialGradient(-3, -4, 1, 0, 0, 11); pg.addColorStop(0, '#8fa8c4'); pg.addColorStop(1, '#4a6280'); vInk(g, pg, '#0e1726', 2.2);
    g.restore(); return;
  }
  if (o.style === 'goo') { // Cotton Candy Cloud's sticky goo
    const k = 1 + Math.sin(o.t * 14) * 0.1;
    g.beginPath(); g.moveTo(0, -14 * k); g.quadraticCurveTo(10, -2, 9, 4); g.quadraticCurveTo(6, 12, 0, 12); g.quadraticCurveTo(-6, 12, -9, 4); g.quadraticCurveTo(-10, -2, 0, -14 * k); g.closePath();
    vInk(g, '#FF6FB5', '#3A1B3A', 2.2); ell(g, -3, 1, 2.5, 4, 0.3); g.fillStyle = '#ffffff'; g.fill();
  } else if (o.style === 'seed') { // Burger's sesame seed
    g.rotate(Math.atan2(o.vy, o.vx)); ell(g, 0, 0, 8, 4.5); vInk(g, '#FFF1C8', '#2A1A10', 2);
  } else if (o.style === 'bubble') { // Blue Fish's bubble
    const k = 1 + Math.sin(o.t * 12) * 0.08; circle(g, 0, 0, 11 * k); g.fillStyle = 'rgba(160,215,255,0.45)'; g.fill();
    g.lineWidth = 2.5; g.strokeStyle = '#13202E'; g.stroke(); ell(g, -4, -4, 3.5, 2, -0.6); g.fillStyle = '#ffffff'; g.fill();
  } else if (o.style === 'frost') { // King Cryoshell's ice shard
    g.rotate(Math.atan2(o.vy, o.vx));
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 20); gl.addColorStop(0, 'rgba(200,240,255,0.7)'); gl.addColorStop(1, 'rgba(120,200,255,0)');
    g.fillStyle = gl; circle(g, 0, 0, 20); g.fill();
    g.beginPath(); g.moveTo(16, 0); g.lineTo(0, -7); g.lineTo(-14, 0); g.lineTo(0, 7); g.closePath(); vInk(g, '#dff6ff', '#14243F', 2.2);
    brush(g, -8, -1, 10, -1, 1.5, '#ffffff', 0.9);
  } else if (o.style === 'fire') { // Flareshade's flame burst
    const a = Math.atan2(o.vy, o.vx); g.rotate(a);
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 22); gl.addColorStop(0, 'rgba(255,106,213,0.8)'); gl.addColorStop(1, 'rgba(255,46,140,0)');
    g.fillStyle = gl; circle(g, 0, 0, 22); g.fill();
    g.beginPath(); g.moveTo(14, 0); g.quadraticCurveTo(4, -12, -16, -4 + Math.sin(o.t * 30) * 3); g.quadraticCurveTo(-8, 0, -16, 4 - Math.sin(o.t * 30) * 3); g.quadraticCurveTo(4, 12, 14, 0); g.closePath();
    vInk(g, '#FF2E8C', '#0d0518', 2.2); circle(g, 4, 0, 4.5); g.fillStyle = '#FFE74D'; g.fill();
  } else if (o.style === 'spark') { // Zigvolt's Storm Overload spark
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 18); gl.addColorStop(0, 'rgba(255,46,214,0.7)'); gl.addColorStop(1, 'rgba(143,243,255,0)');
    g.fillStyle = gl; circle(g, 0, 0, 18); g.fill();
    g.rotate(o.t * 12); star(g, 0, 0, 9); vInk(g, '#ffffff', '#8B3DFF', 2);
  } else if (o.style === 'xcut') { // Crossblade's Cross Cut
    g.rotate(o.t * 6);
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 20); gl.addColorStop(0, 'rgba(224,43,140,0.6)'); gl.addColorStop(1, 'rgba(138,77,255,0)');
    g.fillStyle = gl; circle(g, 0, 0, 20); g.fill();
    for (const a of [Math.PI / 4, -Math.PI / 4]) { g.save(); g.rotate(a); rrect(g, -14, -3, 28, 6, 3); vInk(g, '#FFD6EC', '#1A1A1A', 2); g.restore(); }
  } else if (o.style === 'crescent') { // Arclight's Light Slash
    g.scale(Math.sign(o.vx) || 1, 1);
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 22); gl.addColorStop(0, 'rgba(255,232,77,0.7)'); gl.addColorStop(1, 'rgba(142,69,255,0)');
    g.fillStyle = gl; circle(g, 0, 0, 22); g.fill();
    g.beginPath(); g.arc(-4, 0, 16, -1.3, 1.3); g.arc(-11, 0, 12, 1.1, -1.1, true); g.closePath(); vInk(g, '#FFE84D', '#2A0D63', 2.5);
  } else if (o.style === 'light') { // Arclight's Arc Collapse ring
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 16); gl.addColorStop(0, 'rgba(255,244,176,0.9)'); gl.addColorStop(1, 'rgba(255,232,77,0)');
    g.fillStyle = gl; circle(g, 0, 0, 16); g.fill(); circle(g, 0, 0, 6); vInk(g, '#FFE84D', '#2A0D63', 2);
  } else if (o.style === 'void') { // Gatekeeper's Void Burst
    const gl = g.createRadialGradient(0, 0, 2, 0, 0, o.r * 1.8); gl.addColorStop(0, 'rgba(142,0,255,0.7)'); gl.addColorStop(1, 'rgba(26,10,46,0)');
    g.fillStyle = gl; circle(g, 0, 0, o.r * 1.8); g.fill();
    circle(g, 0, 0, o.r); vInk(g, '#000000', '#C66BFF', 3);
    g.rotate(o.t * 5); g.strokeStyle = '#8E00FF'; g.lineWidth = 2.5;
    for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(0, 0, o.r * (0.45 + k * 0.25), k * 2, k * 2 + 3.6); g.stroke(); }
  } else if (o.style === 'surge') { // The Overlord's dark orb
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 20); gl.addColorStop(0, 'rgba(255,30,99,0.75)'); gl.addColorStop(1, 'rgba(75,42,122,0)');
    g.fillStyle = gl; circle(g, 0, 0, 20); g.fill();
    circle(g, 0, 0, 9); vInk(g, '#4B2A7A', '#220F3D', 2.5);
    circle(g, -2, -2, 4); g.fillStyle = '#FF7AC8'; g.fill();
  } else if (o.style === 'star') {
    g.rotate(o.t * 9);
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 18); gl.addColorStop(0, 'rgba(255,212,77,0.7)'); gl.addColorStop(1, 'rgba(138,89,196,0)');
    g.fillStyle = gl; circle(g, 0, 0, 18); g.fill();
    star(g, 0, 0, 10); vInk(g, '#FFD44D', '#5A2D91', 2.5);
  } else { // shadow slash crescent
    g.scale(Math.sign(o.vx) || 1, 1);
    const gl = g.createRadialGradient(0, 0, 1, 0, 0, 22); gl.addColorStop(0, 'rgba(176,106,232,0.6)'); gl.addColorStop(1, 'rgba(74,26,107,0)');
    g.fillStyle = gl; circle(g, 0, 0, 22); g.fill();
    g.beginPath(); g.arc(-4, 0, 16, -1.2, 1.2); g.arc(-10, 0, 12, 1.0, -1.0, true); g.closePath();
    vInk(g, '#B06AE8', '#2B0E4D', 2.5);
  }
  g.restore();
}
function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  g.closePath();
}
// ---- hero shots: same power, each hero's own look ----
function drawShot(g, s) {
  const id = CHARS[s.ch].id, a = Math.atan2(s.vy, s.vx);
  g.save(); g.translate(s.x, s.y);
  const glowCol = id === 'bottle' ? '143,227,255' : id === 'mama' ? '255,210,120' : '255,212,59';
  const gl = g.createRadialGradient(0, 0, 1, 0, 0, 22); gl.addColorStop(0, `rgba(${glowCol},0.7)`); gl.addColorStop(1, `rgba(${glowCol},0)`);
  g.fillStyle = gl; circle(g, 0, 0, 22); g.fill();
  if (id === 'bottle') {            // water drop bolt
    g.rotate(a);
    g.beginPath(); g.moveTo(13, 0); g.quadraticCurveTo(4, -9, -8, -7); g.quadraticCurveTo(-14, 0, -8, 7); g.quadraticCurveTo(4, 9, 13, 0); g.closePath();
    const wg = g.createLinearGradient(-10, -8, 10, 8); wg.addColorStop(0, '#E6FAFF'); wg.addColorStop(1, '#55C7FF');
    g.fillStyle = wg; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#0F2A5C'; g.stroke();
    ell(g, 2, -3, 4, 2, -0.3); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill();
  } else if (id === 'mama') {       // rainbow party star
    g.rotate(s.t * 12);
    star(g, 0, 0, 12);
    const rg = g.createLinearGradient(-12, -12, 12, 12);
    ['#EF4C3C', '#F79A00', '#FFD200', '#34C759'].forEach((c, i) => rg.addColorStop(i / 3, c));
    g.fillStyle = rg; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#2B2B2B'; g.lineJoin = 'round'; g.stroke();
  } else {                          // golden leaf-star (Deerbrush67)
    g.rotate(s.t * 10);
    star(g, 0, 0, 12); g.fillStyle = '#FFD43B'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#242424'; g.lineJoin = 'round'; g.stroke();
    circle(g, 0, 0, 4); g.fillStyle = '#FFF2C2'; g.fill();
  }
  g.restore();
}

// ---- stage 2 props & foes ----
function drawSpring(g, s) {
  if (s.turtle) { drawTurtle(g, s); return; }
  const q = s.squash, top = s.y - 18 + q * 8;
  if (STAGES[G.stageIdx].theme === 'night') { // Moonlit Woods: a glowing bounce-mushroom instead of a metal spring
    g.save();
    const gl = g.createRadialGradient(s.x, top, 2, s.x, top, 40); gl.addColorStop(0, 'rgba(120,230,255,0.45)'); gl.addColorStop(1, 'rgba(120,230,255,0)');
    g.fillStyle = gl; g.fillRect(s.x - 40, top - 40, 80, 70);
    rrect(g, s.x - 7, top, 14, s.y - top, 5); inked(g, '#e8f0ff', 3);
    g.beginPath(); g.moveTo(s.x - 26, top + 4); g.quadraticCurveTo(s.x - 24, top - 18 + q * 4, s.x, top - 20 + q * 5); g.quadraticCurveTo(s.x + 24, top - 18 + q * 4, s.x + 26, top + 4); g.closePath();
    const cg = g.createLinearGradient(0, top - 20, 0, top + 4); cg.addColorStop(0, '#7ff0ff'); cg.addColorStop(1, '#2a8ab8'); inked(g, cg, 3);
    for (const [dx, dy, r] of [[-12, -6, 3.5], [3, -12, 3], [14, -4, 2.5]]) { circle(g, s.x + dx, top + dy + q * 3, r); g.fillStyle = '#e8fbff'; g.fill(); }
    g.restore(); return;
  }
  g.save();
  g.strokeStyle = OUT; g.lineWidth = 6; g.lineJoin = 'round';
  const coil = () => { g.beginPath(); g.moveTo(s.x - 12, s.y - 4); for (let i = 1; i <= 4; i++) g.lineTo(s.x + (i % 2 ? 12 : -12), s.y - 4 - (s.y - 4 - top) * i / 4); };
  coil(); g.stroke(); coil(); g.strokeStyle = '#d9dde3'; g.lineWidth = 3; g.stroke();
  rrect(g, s.x - 18, s.y - 6, 36, 6, 3); inked(g, '#5a5f6a', 3);
  rrect(g, s.x - 21, top - 7, 42, 9, 4); inked(g, '#ff5a6a', 3);
  brush(g, s.x - 14, top - 4, s.x + 10, top - 4, 2, '#ffc0c8', 0.8);
  g.restore();
}
function drawCrumble(g, c) {
  if (c.state === 'gone') {
    g.save(); g.globalAlpha = 0.25 + 0.15 * Math.sin(G.clock * 6); g.setLineDash([5, 5]); g.strokeStyle = '#fff0d8'; g.lineWidth = 2;
    g.strokeRect(c.tx * TS + 4, c.ty * TS + 4, TS - 8, TS - 8); g.restore(); return;
  }
  const sh = c.state === 'shake' ? R(-2.5, 2.5) : 0, x = c.tx * TS + sh, y = c.ty * TS;
  rrect(g, x + 2, y + 2, TS - 4, TS - 6, 6);
  const gr = g.createLinearGradient(x, y, x, y + TS); gr.addColorStop(0, '#c8906c'); gr.addColorStop(1, '#7a4a36');
  inked(g, gr, 3.5);
  g.strokeStyle = '#3a1c10'; g.lineWidth = 2.2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x + 10, y + 6); g.lineTo(x + 18, y + 18); g.lineTo(x + 14, y + 28); g.moveTo(x + 18, y + 18); g.lineTo(x + 30, y + 22);
  g.moveTo(x + 36, y + 8); g.lineTo(x + 32, y + 22); g.lineTo(x + 38, y + 36); g.stroke();
  g.strokeStyle = 'rgba(255,220,190,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 7, y + 7); g.lineTo(x + TS - 12, y + 7); g.stroke();
}
function drawTargetMark(g, t) {
  const pulse = 0.5 + 0.5 * Math.sin(G.clock * 18);
  g.save(); g.translate(t.x, t.y - 4);
  ell(g, 0, 0, 46, 10); g.fillStyle = `rgba(255,60,80,${0.25 + 0.25 * pulse})`; g.fill();
  g.lineWidth = 3; g.strokeStyle = '#ff3a50'; g.stroke();
  txt('!', 0, -50 - pulse * 6, 40, '#ff5a6a', 'center', OUT, 6);
  g.restore();
}
function drawBomb(g, o) {
  g.save(); g.translate(o.x, o.y); g.rotate(o.rot * 0.3);
  const gr = g.createRadialGradient(-4, -4, 2, 0, 0, o.r); gr.addColorStop(0, '#6a6e8a'); gr.addColorStop(1, '#1e1c34');
  circle(g, 0, 0, o.r); inked(g, gr, 3);
  rrect(g, -4, -o.r - 5, 8, 6, 2); inked(g, '#8a8fa8', 2);
  const sp = Math.sin(G.clock * 40) > 0;
  star(g, 0, -o.r - 9, sp ? 6 : 4); g.fillStyle = sp ? '#8ff3ff' : '#ffffff'; g.fill();
  brush(g, -6, -6, -2, -9, 2.5, '#ffffff', 0.5);
  g.restore();
}
function drawFeather(g, o) {
  g.save(); g.translate(o.x, o.y); g.rotate(o.ang);
  const gl = g.createRadialGradient(0, 0, 1, 0, 0, 16); gl.addColorStop(0, 'rgba(143,243,255,0.6)'); gl.addColorStop(1, 'rgba(143,243,255,0)');
  g.fillStyle = gl; circle(g, 0, 0, 16); g.fill();
  g.beginPath(); g.moveTo(12, 0); g.quadraticCurveTo(0, -7, -12, -2); g.lineTo(-9, 0); g.lineTo(-12, 2); g.quadraticCurveTo(0, 7, 12, 0); g.closePath();
  inked(g, '#6a5ad0', 2.2);
  g.strokeStyle = '#d8d0ff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-10, 0); g.lineTo(11, 0); g.stroke();
  g.restore();
}
// ---- BARON VOLTCROW: big storm crow in a tiny top hat, with a brass monocle ----
function crowWing(g, flap, col, dx) {
  g.save(); g.translate(dx, -8);
  g.beginPath(); g.moveTo(6, -4);
  g.quadraticCurveTo(-26, -36 - flap * 26, -70, -28 - flap * 42);
  g.lineTo(-58, -18 - flap * 30); g.lineTo(-66, -10 - flap * 20); g.lineTo(-50, -6 - flap * 12); g.lineTo(-54, 2 - flap * 4);
  g.quadraticCurveTo(-20, 8, 6, 10); g.closePath();
  inked(g, col, 3.5);
  g.strokeStyle = 'rgba(160,150,255,0.5)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-6, -6); g.quadraticCurveTo(-30, -20 - flap * 14, -56, -22 - flap * 30); g.stroke();
  g.restore();
}
function drawCrow(g, b) {
  const st = b.state, t = b.anim;
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h / 2);
  if (b.flash > 0) hitFlash(g);
  if (st === 'dead') { g.translate(R(-4, 4), 0); g.globalAlpha = 0.4 + 0.6 * clamp(b.t / 2.4, 0, 1); }
  g.scale(b.facing, 1);
  const grounded = st === 'stunned' || st === 'dead';
  let flap = Math.sin(t * 9), tilt = 0;
  if (st === 'swoop') { tilt = clamp(Math.atan2(b.vy, Math.abs(b.vx) + 1) * 0.7, -0.9, 0.9); flap = -0.8; }
  if (st === 'swoopPrep') { flap = Math.sin(t * 24) * 0.6; tilt = -0.25; }
  if (grounded) { flap = 0.9; tilt = 0.12; }
  g.rotate(tilt);
  crowWing(g, flap, '#26214a', -6);
  // tail
  g.beginPath(); g.moveTo(-34, -4); g.lineTo(-66, -16); g.lineTo(-60, -2); g.lineTo(-70, 8); g.lineTo(-56, 10); g.lineTo(-62, 20); g.lineTo(-30, 12); g.closePath();
  inked(g, '#2e2858', 3);
  // legs + talons when on the ground
  if (grounded) for (const lx of [-8, 10]) {
    g.strokeStyle = OUT; g.lineWidth = 6; g.beginPath(); g.moveTo(lx, 20); g.lineTo(lx, 40); g.stroke();
    g.strokeStyle = '#e0b040'; g.lineWidth = 3; g.stroke();
    for (const tx of [-6, 0, 6]) { g.beginPath(); g.moveTo(lx, 40); g.lineTo(lx + tx, 44); g.strokeStyle = '#e0b040'; g.stroke(); }
  }
  // body
  const bg = g.createRadialGradient(-6, -14, 4, 0, 0, 46); bg.addColorStop(0, '#5e5aa8'); bg.addColorStop(0.6, '#36326e'); bg.addColorStop(1, '#1c1938');
  ell(g, 0, 0, 42, 30); inked(g, bg, 4);
  ell(g, 10, 10, 22, 14); inked(g, '#9aa4c0', 3);  // steel chest plate
  for (const rx of [-4, 10, 24]) { circle(g, rx, 10, 2); g.fillStyle = '#5a6078'; g.fill(); }
  const core = 0.6 + 0.4 * Math.sin(t * (b.enraged ? 14 : 5));
  circle(g, 10, 10, 6); g.fillStyle = `rgba(143,243,255,${core})`; g.fill(); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke();
  // head
  const hg = g.createRadialGradient(30, -26, 3, 34, -18, 24); hg.addColorStop(0, '#5e5aa8'); hg.addColorStop(1, '#1e1b3c');
  circle(g, 34, -18, 21); inked(g, hg, 4);
  g.beginPath(); g.moveTo(50, -24); g.lineTo(78, -14); g.lineTo(50, -6); g.closePath(); inked(g, '#e0b040', 3); // beak
  g.strokeStyle = '#8a6420'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(52, -15); g.lineTo(74, -14); g.stroke();
  const eye = grounded ? '#9aa0b0' : '#8ff3ff';
  const eg = g.createRadialGradient(40, -22, 0, 40, -22, 12); eg.addColorStop(0, eye); eg.addColorStop(1, 'rgba(143,243,255,0)');
  g.fillStyle = eg; circle(g, 40, -22, 12); g.fill();
  circle(g, 40, -22, 5); g.fillStyle = eye; g.fill();
  circle(g, 40, -22, 8); g.strokeStyle = '#e0b040'; g.lineWidth = 2.5; g.stroke();          // monocle
  g.beginPath(); g.moveTo(40, -14); g.quadraticCurveTo(38, -2, 30, 4); g.strokeStyle = '#e0b040'; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = OUT; g.lineWidth = 3.5; g.beginPath(); g.moveTo(30, -33); g.lineTo(48, -27); g.stroke(); // angry brow
  // tiny top hat
  g.save(); g.translate(26, -40); g.rotate(-0.2);
  ell(g, 0, 0, 15, 4); inked(g, '#16142a', 2.5);
  rrect(g, -9, -20, 18, 20, 3); inked(g, '#16142a', 2.5);
  g.fillStyle = '#7a5ad0'; g.fillRect(-9, -7, 18, 5);
  g.restore();
  crowWing(g, flap * 0.9, '#3b3672', 4);
  if (b.enraged && st !== 'dead') { // crackling electricity
    g.strokeStyle = '#8ff3ff'; g.lineWidth = 2;
    for (let i = 0; i < 2; i++) { let x = R(-50, 30), y = R(-40, 20); g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += R(-10, 14); y += R(-12, 12); g.lineTo(x, y); } g.stroke(); }
  }
  if (st === 'stunned') for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; star(g, 34 + Math.cos(a) * 26, -52 + Math.sin(a) * 8, 7); inked(g, '#ffe14d', 2.5); }
  g.restore();
}

function drawBoss(g, b) {
  if (G.bossGone) return;
  if (b.kind === 'voltcrow') { drawCrow(g, b); return; }
  if (b.kind === 'overlord') { drawOverlord(g, b); return; }
  if (b.kind === 'gatekeeper') { drawGatekeeper(g, b); return; }
  if (b.kind === 'zigvolt') { drawZigvolt(g, b); return; }
  if (b.kind === 'flareshade') { drawFlareshade(g, b); return; }
  if (b.kind === 'cryoshell') { drawCryoshell(g, b); return; }
  if (b.kind === 'vevemorea') { drawVevemorea(g, b); return; }
  const st = b.state, t = b.anim;
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h);
  if (b.flash > 0) hitFlash(g);
  if (st === 'dead') { g.translate(R(-4, 4), 0); g.globalAlpha = 0.4 + 0.6 * clamp(b.t / 2.4, 0, 1); }
  g.scale(b.facing, 1);
  let lean = 0, bob = 0, aF = 0.3, eF = 0.9, aB = -0.2, eB = 0.5, lF = 0.12, lB = -0.12;
  if (st === 'idle' || st === 'intro' || st === 'sleep') { bob = Math.sin(t * 3) * 2; aF = 0.25 + Math.sin(t * 3) * 0.1; }
  if (st === 'intro') { aF = 2.5; eF = 2.9; aB = 2.4; eB = 2.8; bob = R(-1.5, 1.5); }
  if (st === 'windup') { lean = -0.14; aF = 2.6; eF = 3.0; aB = 2.4; eB = 2.8; bob = R(-1.5, 1.5); }
  if (st === 'charge') { lean = 0.38; aF = 1.3; eF = 1.6; aB = -1.0; eB = -0.6; const s = Math.sin(t * 18); lF = s * 0.6; lB = -s * 0.6; bob = -Math.abs(s) * 4; }
  if (st === 'stunned') { lean = Math.sin(t * 6) * 0.12; aF = 0.05; eF = 0.2; aB = 0.05; eB = 0.2; bob = 4; }
  if (st === 'leapPrep') { bob = 12; lean = 0.18; aF = -0.6; aB = -0.7; }
  if (st === 'leap') { aF = 2.8; eF = 3.0; aB = 2.7; eB = 3.0; lF = 0.7; lB = -0.5; }
  if (st === 'throw') { const up = b.t > 0.15; aF = up ? 2.9 : 1.2; eF = up ? 3.1 : 1.3; aB = -0.3; }
  const hip = -46 + bob;
  for (const [a, x, col] of [[lB, -18, '#2c2420'], [lF, 18, '#3a2e2a']]) {
    const f = limb(g, x, hip, a, 24, a - 0.15, 20, 20, col); ell(g, f.fx + 6, f.fy - 3, 16, 9); inked(g, '#4a3f3a', 3);
  }
  g.save(); g.translate(0, hip); g.rotate(lean);
  let h = limb(g, -34, -66, aB, 28, eB, 26, 18, '#3c3f48'); circle(g, h.fx, h.fy, 15); inked(g, '#4d515c');
  g.beginPath(); g.moveTo(-42, -80); g.lineTo(42, -80); g.quadraticCurveTo(52, -30, 30, 2); g.lineTo(-30, 2); g.quadraticCurveTo(-52, -30, -42, -80); g.closePath();
  const tg = g.createLinearGradient(-40, -80, 40, 0); tg.addColorStop(0, '#6c717e'); tg.addColorStop(1, '#25272d');
  inked(g, tg, 5);
  g.strokeStyle = '#c4622d'; g.lineWidth = 4; g.beginPath(); g.moveTo(-34, -70); g.quadraticCurveTo(0, -56, 34, -70); g.stroke();
  const pulse = 0.6 + 0.4 * Math.sin(t * (b.enraged ? 10 : 4));
  const cg = g.createRadialGradient(4, -42, 2, 4, -42, 22); cg.addColorStop(0, `rgba(255,230,140,${pulse})`); cg.addColorStop(0.5, `rgba(255,120,40,${pulse * 0.8})`); cg.addColorStop(1, 'rgba(255,80,20,0)');
  g.fillStyle = cg; circle(g, 4, -42, 22); g.fill();
  circle(g, 4, -42, 9); inked(g, b.enraged ? '#ff5a2a' : '#ffb347', 3);
  g.fillStyle = '#6b3a1f'; rrect(g, -32, -14, 64, 12, 4); g.fill(); g.strokeStyle = OUT; g.lineWidth = 3; g.stroke();
  circle(g, 4, -8, 6); inked(g, '#d9a441', 2.5);
  for (const s of [-1, 1]) {
    for (const k of [-10, 4]) { g.beginPath(); g.moveTo(s * 40 + k, -88); g.lineTo(s * 40 + k + 5, -106); g.lineTo(s * 40 + k + 10, -88); g.closePath(); inked(g, '#cfd4da', 2.5); }
    ell(g, s * 40, -80, 24, 16); inked(g, '#565b66', 4);
    brush(g, s * 40 - 12, -86, s * 40 + 6, -90, 3, '#a9b0bb', 0.7);
  }
  // head
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(s * 12 + 4, -108); g.quadraticCurveTo(s * 40 + 10, -112, s * 34 + 18, -146); g.quadraticCurveTo(s * 28 + 6, -120, s * 6 + 4, -116); g.closePath();
    inked(g, '#eadcc0', 3);
  }
  const hg = g.createRadialGradient(0, -110, 4, 6, -100, 26); hg.addColorStop(0, '#8a909c'); hg.addColorStop(1, '#2f3239');
  g.beginPath(); g.moveTo(-18, -84); g.quadraticCurveTo(-24, -122, 6, -124); g.quadraticCurveTo(32, -122, 28, -84); g.closePath(); inked(g, hg, 4);
  g.fillStyle = '#120c0a'; rrect(g, -6, -106, 32, 12, 5); g.fill();
  const eyeCol = st === 'stunned' ? '#a0a0a0' : '#ffdf3a';
  for (const ex of [4, 18]) {
    const eg = g.createRadialGradient(ex, -100, 0, ex, -100, 10); eg.addColorStop(0, eyeCol); eg.addColorStop(1, 'rgba(255,200,40,0)');
    g.fillStyle = eg; circle(g, ex, -100, 10); g.fill();
    g.fillStyle = eyeCol; g.beginPath(); g.moveTo(ex - 5, -103); g.lineTo(ex + 5, -101); g.lineTo(ex + 4, -98); g.lineTo(ex - 4, -99); g.closePath(); g.fill();
  }
  for (const tx of [2, 20]) { g.beginPath(); g.moveTo(tx, -86); g.lineTo(tx + 3, -94); g.lineTo(tx + 6, -86); g.closePath(); inked(g, '#fff4dc', 2); }
  h = limb(g, 34, -66, aF, 28, eF, 26, 18, '#4a4d57'); circle(g, h.fx, h.fy, 16); inked(g, '#5b5f6b');
  brush(g, h.fx - 6, h.fy - 8, h.fx + 4, h.fy - 10, 3, '#a9b0bb', 0.8);
  if (st === 'stunned') {
    for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; star(g, 6 + Math.cos(a) * 34, -132 + Math.sin(a) * 10, 8); inked(g, '#ffe14d', 2.5); }
  }
  g.restore();
  g.restore();
}

// KING CRYOSHELL: crystal-domed shell with ice spikes, blue scaly head, frosty beard, gold crown
function csShell(g, b, t) { // the shell, centred on (0,-50)
  g.beginPath(); g.moveTo(-74, -18); g.quadraticCurveTo(-78, -96, -6, -104); g.quadraticCurveTo(70, -100, 70, -18); g.closePath();
  const sg = g.createLinearGradient(-60, -104, 40, -18); sg.addColorStop(0, '#f2fcff'); sg.addColorStop(0.45, '#8fd3f5'); sg.addColorStop(1, '#2f6fa8');
  inked(g, sg, 5);
  g.save(); g.clip(); // hex plates + frost
  g.strokeStyle = 'rgba(20,36,63,0.45)'; g.lineWidth = 2.5;
  for (const [cx, cy] of [[-40, -60], [0, -74], [38, -58], [-18, -36], [22, -34], [-56, -30], [56, -30]]) {
    g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + 0.5; g.lineTo(cx + Math.cos(a) * 19, cy + Math.sin(a) * 15); } g.closePath(); g.stroke();
  }
  for (let i = 0; i < 6; i++) dab(g, -50 + i * 18, -84 + (i % 2) * 10, 10, '#ffffff', 0.18);
  g.restore();
  for (const [x, h, a] of [[-46, 26, -0.5], [-20, 38, -0.2], [8, 44, 0.05], [34, 34, 0.3], [54, 22, 0.6]]) { // ice spikes
    g.save(); g.translate(x, -96 + Math.abs(x) * 0.25); g.rotate(a);
    g.beginPath(); g.moveTo(-9, 6); g.lineTo(0, -h); g.lineTo(9, 6); g.closePath();
    const ig = g.createLinearGradient(-9, 0, 9, 0); ig.addColorStop(0, '#ffffff'); ig.addColorStop(1, b.enraged ? '#7fb4ff' : '#9fdcff');
    vInk(g, ig, '#14243F', 3); brush(g, -3, 0, -1, -h * 0.7, 2, '#ffffff', 0.8);
    g.restore();
  }
  // rim with gold trim
  rrect(g, -78, -26, 152, 14, 7); inked(g, '#2E5C8A', 4);
  g.strokeStyle = '#FFC83D'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-70, -19); g.lineTo(66, -19); g.stroke();
  for (let x = -60; x <= 60; x += 30) { circle(g, x, -19, 3.5); inked(g, '#bfe8ff', 1.5); }
}
function csLeg(g, x, ph, col) {
  g.save(); g.translate(x, -14); g.rotate(ph);
  rrect(g, -13, -4, 26, 26, 10); inked(g, col, 4);
  for (const cx of [-8, 0, 8]) { g.beginPath(); g.moveTo(cx - 3, 20); g.lineTo(cx, 27); g.lineTo(cx + 3, 20); g.closePath(); inked(g, '#e8f8ff', 1.8); }
  g.restore();
}
function csHead(g, b, t, st) {
  const open = st === 'breathPrep' ? 0.6 + 0.4 * Math.sin(t * 30) : st === 'cast' && b.last === 'breath' ? 1 : 0;
  const hy = st === 'rainPrep' ? -84 : -56 + Math.sin(t * 2) * 2;
  g.save(); g.translate(78, hy);
  // neck
  g.beginPath(); g.moveTo(-34, 18); g.quadraticCurveTo(-20, -10, 0, -6); g.lineTo(4, 22); g.closePath(); inked(g, '#5E7FA8', 4);
  // jaw (opens)
  g.save(); g.rotate(open * 0.35);
  g.beginPath(); g.moveTo(-10, 6); g.quadraticCurveTo(30, 6, 34, 14); g.quadraticCurveTo(14, 24, -10, 18); g.closePath(); inked(g, '#4C6C95', 3.5);
  for (const tx of [14, 24]) { g.beginPath(); g.moveTo(tx, 8); g.lineTo(tx + 3, 2); g.lineTo(tx + 6, 9); g.closePath(); inked(g, '#ffffff', 1.5); }
  // frosty beard
  for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-6 + i * 7, 18); g.lineTo(-2 + i * 7, 34 + (i % 2) * 6); g.lineTo(2 + i * 7, 18); g.closePath(); inked(g, '#f2fcff', 1.8); }
  g.restore();
  // skull
  g.beginPath(); g.moveTo(-14, 8); g.quadraticCurveTo(-16, -26, 10, -28); g.quadraticCurveTo(38, -26, 38, 6); g.quadraticCurveTo(14, 12, -14, 8); g.closePath();
  const hg = g.createRadialGradient(6, -18, 3, 10, -8, 34); hg.addColorStop(0, '#a9c8e8'); hg.addColorStop(1, '#4C6C95');
  inked(g, hg, 4);
  for (let i = 0; i < 5; i++) dab(g, -4 + i * 8, -16 + (i % 2) * 6, 3, '#3B5679', 0.5); // scales
  // eye: glowing ice-blue (X when dizzy)
  if (st === 'stunned') { g.strokeStyle = '#14243F'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, -16); g.lineTo(24, -6); g.moveTo(24, -16); g.lineTo(14, -6); g.stroke(); }
  else {
    const eg = g.createRadialGradient(20, -11, 0, 20, -11, 12); eg.addColorStop(0, b.enraged ? '#ff6a8a' : '#7ff6ff'); eg.addColorStop(1, 'rgba(127,246,255,0)');
    g.fillStyle = eg; circle(g, 20, -11, 12); g.fill();
    ell(g, 20, -11, 6, 4.5); g.fillStyle = b.enraged ? '#ff3a5a' : '#2ee6ff'; g.fill();
    circle(g, 21, -11, 2); g.fillStyle = '#0a1830'; g.fill();
    g.strokeStyle = '#14243F'; g.lineWidth = 4; g.beginPath(); g.moveTo(8, -22); g.lineTo(30, -16); g.stroke(); // brow
  }
  // crown
  g.save(); g.translate(8, -26); g.rotate(-0.12);
  g.beginPath(); g.moveTo(-16, 2); g.lineTo(-18, -16); g.lineTo(-8, -8); g.lineTo(0, -22); g.lineTo(8, -8); g.lineTo(18, -16); g.lineTo(16, 2); g.closePath();
  const cg = g.createLinearGradient(0, -22, 0, 2); cg.addColorStop(0, '#fff1a0'); cg.addColorStop(1, '#d89a18');
  inked(g, cg, 3);
  for (const [gx, gy] of [[0, -6], [-11, -3], [11, -3]]) { g.beginPath(); g.moveTo(gx, gy - 4); g.lineTo(gx + 3, gy); g.lineTo(gx, gy + 4); g.lineTo(gx - 3, gy); g.closePath(); inked(g, '#7ff6ff', 1.5); }
  g.restore();
  if (open > 0.2) { // frost mist
    const mg = g.createRadialGradient(40, 12, 2, 40, 12, 26); mg.addColorStop(0, 'rgba(230,250,255,0.8)'); mg.addColorStop(1, 'rgba(160,220,255,0)');
    g.fillStyle = mg; circle(g, 40, 12, 26); g.fill();
  }
  g.restore();
}
function drawCryoshell(g, b) {
  const st = b.state, t = b.anim;
  g.save(); g.translate(b.x + b.w / 2, b.y + b.h);
  if (b.flash > 0) hitFlash(g);
  if (st === 'dead') { g.translate(R(-4, 4), 0); g.globalAlpha = 0.4 + 0.6 * clamp(b.t / 2.4, 0, 1); }
  if (st === 'spin' || st === 'spinPrep') { // tucked in: only the spinning shell
    const lift = st === 'spinPrep' ? Math.sin(t * 40) * 2 : 0;
    g.translate(0, -36 + lift); g.rotate(b.spinA); g.scale(0.72, 0.72); g.translate(0, 58);
    csShell(g, b, t);
    g.restore();
    if (st === 'spin') { g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#e8f8ff'; g.lineWidth = 3;
      for (let i = 0; i < 3; i++) { const yy = b.y + b.h - 20 - i * 18, dir = Math.sign(b.vx); g.beginPath(); g.moveTo(b.x + b.w / 2 - dir * (70 + i * 6), yy); g.lineTo(b.x + b.w / 2 - dir * (120 + i * 14), yy); g.stroke(); }
      g.restore(); }
    return;
  }
  if (st === 'stunned') { // flipped on his back, legs flailing — stomp the belly!
    g.translate(0, -146); g.rotate(Math.PI + Math.sin(t * 7) * 0.08);
    csShell(g, b, t);
    for (const [x, k] of [[-50, 0], [-18, 1], [18, 2], [50, 3]]) csLeg(g, x, Math.sin(t * 14 + k * 1.7) * 0.5, '#5E7FA8');
    // belly plate
    ell(g, 0, -16, 62, 14); inked(g, '#d8e4c0', 4);
    g.restore();
    g.save(); g.translate(b.x + b.w / 2, b.y + b.h - 185);
    for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.09; star(g, Math.cos(a) * 40, Math.sin(a) * 10, 8); inked(g, '#ffe14d', 2.5); }
    g.restore();
    return;
  }
  g.scale(b.facing, 1);
  const rear = st === 'rainPrep' ? clamp(1 - b.t / 0.8, 0, 1) : 0;
  g.rotate(-rear * 0.18);
  const walk = st === 'walk' ? t * 7 : 0;
  csLeg(g, -48, Math.sin(walk) * 0.3, '#3B5679'); csLeg(g, 30, Math.sin(walk + 2) * 0.3, '#3B5679');
  csShell(g, b, t);
  csHead(g, b, t, st);
  csLeg(g, -26, Math.sin(walk + 3.1) * 0.3, '#5E7FA8'); csLeg(g, 52, Math.sin(walk + 1) * 0.3, '#5E7FA8');
  g.restore();
}

// ---- SNAKE CANNON (user's sheet): striped black-and-gold cannon on riveted feet, a friendly orange snake curling out the back ----
function cannonMuzzle(c) { const a = -0.8, bx = c.x + 70, by = c.y - 50; return { x: bx + Math.cos(a) * 74, y: by + Math.sin(a) * 74 }; }
function drawCannon(g, c) {
  const bx = c.x + 70, by = c.y - 50, a = -0.8, load = c.timer > 0, rec = c.kick * 8;
  g.save();
  // snake curling out of the back (behind the body)
  const sq = load ? Math.sin(G.clock * 30) * 2 : Math.sin(c.t * 2) * 2;
  g.lineCap = 'round';
  const neck = () => { g.beginPath(); g.moveTo(bx - 22, by + 4); g.bezierCurveTo(bx - 52, by + 2, bx - 58, by - 42 + sq, bx - 34, by - 58 + sq); };
  neck(); g.strokeStyle = '#2A1A10'; g.lineWidth = 22; g.stroke();
  neck(); g.strokeStyle = '#E8732A'; g.lineWidth = 16; g.stroke();
  g.beginPath(); g.moveTo(bx - 30, by + 2); g.bezierCurveTo(bx - 46, by, bx - 50, by - 36 + sq, bx - 34, by - 50 + sq); g.strokeStyle = '#F6E0B0'; g.lineWidth = 6; g.stroke(); // cream belly
  for (const [dx, dy] of [[-50, -14], [-52, -28], [-46, -42]]) { circle(g, bx + dx, by + dy + sq * 0.6, 2.4); g.fillStyle = '#B8461E'; g.fill(); }
  // snake head with big eyes and a forked tongue
  g.save(); g.translate(bx - 28, by - 64 + sq); g.rotate(0.2);
  ell(g, 0, 0, 17, 12); inked(g, '#E8732A', 3);
  ell(g, 6, 5, 11, 5); g.fillStyle = '#F6E0B0'; g.fill();
  for (const ex of [-4, 7]) { circle(g, ex, -8, 6); inked(g, '#ffffff', 2); circle(g, ex + 1.5, -7.5, 3); g.fillStyle = '#111'; g.fill(); }
  g.beginPath(); g.arc(9, 3, 5, 0.1, Math.PI - 0.4); g.strokeStyle = '#2A1A10'; g.lineWidth = 2; g.stroke();
  if (!load) { g.strokeStyle = '#E02B2B'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 2); g.lineTo(26 + Math.sin(c.t * 9) * 2, 0); g.lineTo(30, -3); g.moveTo(26, 0); g.lineTo(30, 3); g.stroke(); }
  g.restore();
  // riveted feet + cradle
  for (const fx of [bx - 34, bx + 10]) { rrect(g, fx, c.y - 16, 30, 16, 3); inked(g, '#4A4A52', 3); for (const rx of [8, 22]) { circle(g, fx + rx, c.y - 8, 2.6); g.fillStyle = '#F2A81D'; g.fill(); } }
  g.beginPath(); g.moveTo(bx - 40, by + 20); g.quadraticCurveTo(bx, by + 44, bx + 40, by + 20); g.lineTo(bx + 34, by + 34); g.lineTo(bx - 34, by + 34); g.closePath(); inked(g, '#E8D2A8', 3);
  // barrel (recoils when it fires)
  g.save(); g.translate(bx, by); g.rotate(a); g.translate(-rec, 0);
  rrect(g, 10, -16, 64, 32, 6); const bg = g.createLinearGradient(0, -16, 0, 16); bg.addColorStop(0, '#5A5A62'); bg.addColorStop(1, '#26262C'); inked(g, bg, 3);
  for (const x of [26, 46]) { g.fillStyle = '#F2A81D'; g.fillRect(x, -15, 8, 30); }
  rrect(g, 68, -19, 10, 38, 4); inked(g, '#F2A81D', 3);
  g.restore();
  // round striped body
  circle(g, bx, by, 34); const cg = g.createRadialGradient(bx - 10, by - 12, 4, bx, by, 36); cg.addColorStop(0, '#5E5E66'); cg.addColorStop(1, '#232328');
  g.fillStyle = cg; g.fill();
  g.save(); circle(g, bx, by, 34); g.clip(); g.strokeStyle = '#F2A81D'; g.lineWidth = 8;
  for (const k of [-14, 6]) { g.beginPath(); g.moveTo(bx + k - 20, by - 40); g.quadraticCurveTo(bx + k + 6, by, bx + k - 6, by + 40); g.stroke(); }
  g.restore();
  circle(g, bx, by, 34); g.strokeStyle = '#2A1A10'; g.lineWidth = 3.5; g.stroke();
  if (load) { const m = cannonMuzzle(c); circle(g, m.x, m.y, 10 + Math.sin(G.clock * 40) * 2); g.fillStyle = 'rgba(255,220,120,0.5)'; g.fill(); }
  g.restore();
}
// ---- TURTLE TRAMPOLINE (user's sheet): smiling yellow turtle, green shell, red trampoline pad with springs on a yellow rim ----
function drawTurtle(g, s) {
  const q = s.squash, x = s.x, y = s.y, top = y - 46 + q * 8, t = G.clock;
  g.save();
  // tail + legs
  g.beginPath(); g.moveTo(x + 60, y - 22); g.quadraticCurveTo(x + 84, y - 26, x + 80, y - 40); g.quadraticCurveTo(x + 72, y - 28, x + 58, y - 30); g.closePath(); inked(g, '#F5D76E', 3);
  for (const lx of [x - 46, x - 18, x + 16, x + 44]) { rrect(g, lx - 10, y - 20, 20, 20, 8); inked(g, '#6DBE45', 3); for (const k of [-5, 0, 5]) { circle(g, lx + k, y - 2, 2.6); g.fillStyle = '#F3E7C4'; g.fill(); } }
  // shell
  g.beginPath(); g.moveTo(x - 64, y - 22); g.quadraticCurveTo(x - 66, y - 44, x - 56, top + 4); g.lineTo(x + 56, top + 4); g.quadraticCurveTo(x + 66, y - 44, x + 64, y - 22); g.closePath();
  const sg = g.createLinearGradient(0, top, 0, y - 20); sg.addColorStop(0, '#4FC63A'); sg.addColorStop(1, '#2E8B2A'); inked(g, sg, 3.5);
  g.strokeStyle = 'rgba(20,60,20,0.6)'; g.lineWidth = 2; for (const k of [-40, -14, 14, 40]) { g.beginPath(); g.moveTo(x + k, top + 8); g.lineTo(x + k * 1.05, y - 24); g.stroke(); }
  rrect(g, x - 64, y - 26, 128, 8, 4); inked(g, '#F3D98A', 2.5); // belly rim
  // head
  g.save(); g.translate(x - 74, y - 44 + Math.sin(t * 3) * 1.5); g.scale(1.45, 1.45);
  g.beginPath(); g.moveTo(14, 18); g.quadraticCurveTo(-4, 10, -8, -10); g.quadraticCurveTo(-6, -30, 10, -30); g.quadraticCurveTo(24, -28, 22, -6); g.quadraticCurveTo(22, 8, 28, 16); g.closePath(); inked(g, '#F5D76E', 3);
  for (const ex of [0, 12]) { ell(g, ex, -16, 2.6, 4); g.fillStyle = '#2A1A10'; g.fill(); }
  g.beginPath(); g.moveTo(-6, -4); g.quadraticCurveTo(6, 10 + q * 3, 18, -4); g.closePath(); inked(g, '#C8475A', 2); // big happy grin
  g.restore();
  // trampoline: yellow rim, springs, red pad that dips when bounced
  g.beginPath(); ell(g, x, top, 60, 12); inked(g, '#FFC93C', 3);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, sx2 = x + Math.cos(a) * 50, sy2 = top + Math.sin(a) * 9;
    g.strokeStyle = '#8FA3B8'; g.lineWidth = 3; g.beginPath(); g.moveTo(sx2, sy2); g.lineTo(x + Math.cos(a) * 40, top + Math.sin(a) * 6); g.stroke(); }
  ell(g, x, top + q * 4, 40, 7); const pg = g.createRadialGradient(x, top + 2, 2, x, top, 40); pg.addColorStop(0, '#F0605A'); pg.addColorStop(1, '#C02E2E'); inked(g, pg, 2.5);
  g.setLineDash([4, 4]); ell(g, x, top + q * 4, 30, 5); g.strokeStyle = 'rgba(255,230,230,0.7)'; g.lineWidth = 1.4; g.stroke(); g.setLineDash([]);
  if (q > 0.3) { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; for (const k of [-14, 0, 14]) { g.beginPath(); g.moveTo(x + k, top - 14); g.lineTo(x + k * 1.4, top - 30); g.stroke(); } }
  g.restore();
}
// ---- MAGIC BERRY (user's sheet): glossy pink berry with an S, three leaves, a spinning green-gold glow ----
function drawBerry(g, b) {
  const bob = Math.sin(b.t * 3) * 5;
  g.save(); g.translate(b.x, b.y + bob);
  const gl = g.createRadialGradient(0, 8, 2, 0, 8, 34); gl.addColorStop(0, 'rgba(232,255,122,0.55)'); gl.addColorStop(1, 'rgba(232,255,122,0)');
  g.fillStyle = gl; circle(g, 0, 8, 34); g.fill();
  g.strokeStyle = 'rgba(220,255,110,0.8)'; g.lineWidth = 2.5; // swirl rings
  for (const [ry, w] of [[14, 22], [22, 16]]) { g.beginPath(); g.ellipse(0, ry - 4, w, 5, 0, b.t * 3, b.t * 3 + 4.2); g.stroke(); }
  for (const [lx, a] of [[-9, -0.9], [0, -0.1], [9, 0.8]]) { g.save(); g.translate(lx, -14); g.rotate(a); ell(g, 0, -7, 5, 9); inked(g, '#6CC23A', 2); g.restore(); }
  g.save(); g.rotate(-0.25); ell(g, 0, 0, 13, 16); const bg = g.createRadialGradient(-5, -6, 2, 0, 0, 17); bg.addColorStop(0, '#FF7AB8'); bg.addColorStop(1, '#D4145A'); inked(g, bg, 2.6);
  g.beginPath(); g.moveTo(4, -6); g.bezierCurveTo(1, -10, -6, -7, -4, -2); g.bezierCurveTo(-2, 2, 5, 1, 4, 6); g.bezierCurveTo(3, 10, -4, 10, -5, 6);
  g.lineCap = 'round'; g.strokeStyle = '#FFE8A8'; g.lineWidth = 2.6; g.stroke();
  ell(g, -6, -8, 3.5, 2, -0.6); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();
  g.restore();
  if (!b.mimic && (b.t % 1.6) < 0.3) { star(g, 14, -18, 5); g.fillStyle = '#FFFBD0'; g.fill(); }
  g.restore();
}

// ---------------------------------------------------------------- props
function drawGem(g, gm) { // the user's spiral S coin (2026-12-03 sheet)
  const bobY = gm.phys ? 0 : Math.sin(gm.t * 3) * 4, sx = Math.cos(gm.t * 2.5);
  g.save(); g.translate(gm.x, gm.y + bobY); g.scale(0.3 + 0.7 * Math.abs(sx), 1);
  circle(g, 0, 0, 14); const gr = g.createLinearGradient(-12, -14, 12, 14); gr.addColorStop(0, '#FFE680'); gr.addColorStop(0.5, '#FFC21A'); gr.addColorStop(1, '#D98A00');
  inked(g, gr, 3);
  circle(g, 0, 0, 9.5); g.strokeStyle = '#E09A08'; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.moveTo(4.5, -5.5); g.bezierCurveTo(2, -9, -5, -7, -4, -2.5); g.bezierCurveTo(-3, 1, 4, 0.5, 4.5, 4); g.bezierCurveTo(5, 8.5, -3, 9, -5, 5.5);
  g.lineCap = 'round'; g.strokeStyle = '#B86E00'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#FFE68A'; g.lineWidth = 2; g.stroke();
  ell(g, -6, -7, 3, 1.6, -0.7); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill();
  g.restore();
  if ((gm.t % 2.4) < 0.25) { g.save(); g.globalAlpha = 0.9; star(g, gm.x + 7, gm.y - 9 + bobY, 5); g.fillStyle = '#fff'; g.fill(); g.restore(); }
}
function drawCheck(g, c) {
  g.save(); g.translate(c.x, c.y);
  g.lineCap = 'round'; g.strokeStyle = OUT; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -80); g.stroke();
  g.strokeStyle = '#8a6a48'; g.lineWidth = 4; g.stroke();
  circle(g, 0, -82, 6); inked(g, '#ffd45a', 2.5);
  const w = Math.sin(c.t * 6) * 4;
  g.beginPath();
  if (c.on) { g.moveTo(2, -78); g.quadraticCurveTo(20, -78 + w, 38, -70 + w); g.quadraticCurveTo(20, -64 - w, 2, -60); }
  else { g.moveTo(2, -40); g.quadraticCurveTo(14, -40, 18, -26); g.quadraticCurveTo(10, -24, 2, -24); }
  g.closePath(); inked(g, c.on ? '#f08a24' : '#9a948a', 3);
  g.restore();
}
function wrapText(g, text, maxW) {
  const words = text.split(' '), lines = []; let line = '';
  for (const w of words) { const test = line ? line + ' ' + w : w; if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test; }
  lines.push(line); return lines;
}
function drawSign(g, s) {
  g.save(); g.translate(s.x, s.y);
  g.fillStyle = '#6b4626'; g.fillRect(-4, -34, 8, 34); g.strokeStyle = OUT; g.lineWidth = 3; g.strokeRect(-4, -34, 8, 34);
  rrect(g, -28, -64, 56, 34, 6); inked(g, '#c58a4a');
  brush(g, -22, -58, 18, -58, 2, '#e6b67c', 0.8);
  g.font = '900 24px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3b2312'; g.fillText('!', 0, -46);
  g.restore();
  if (s.near && s.text) {
    g.save(); g.font = '700 19px "Trebuchet MS", "Segoe UI", sans-serif';
    const lines = wrapText(g, forDevice(s.text), 330), bw = 360, bh = lines.length * 25 + 26;
    const bx = clamp(s.x - bw / 2, G.cam.x + 10, G.cam.x + W - bw - 10), by = s.y - 90 - bh;
    rrect(g, bx, by, bw, bh, 14); inked(g, '#fff8e8', 4);
    g.beginPath(); g.moveTo(s.x - 10, by + bh - 2); g.lineTo(s.x, by + bh + 16); g.lineTo(s.x + 10, by + bh - 2); g.fillStyle = '#fff8e8'; g.fill();
    g.strokeStyle = OUT; g.lineWidth = 4; g.beginPath(); g.moveTo(s.x - 10, by + bh); g.lineTo(s.x, by + bh + 16); g.lineTo(s.x + 10, by + bh); g.stroke();
    g.fillStyle = '#2a1a10'; g.textAlign = 'left'; g.textBaseline = 'top';
    lines.forEach((l, i) => g.fillText(l, bx + 16, by + 13 + i * 25));
    g.restore();
  }
}
// ---- the dropped key ----
function drawKey(g, x, y, s = 1, glow = true) {
  g.save(); g.translate(x, y); g.scale(s, s);
  if (glow) { const gl = g.createRadialGradient(0, 0, 2, 0, 0, 30); gl.addColorStop(0, 'rgba(255,225,77,0.6)'); gl.addColorStop(1, 'rgba(255,225,77,0)'); g.fillStyle = gl; circle(g, 0, 0, 30); g.fill(); }
  g.rotate(-0.5);
  circle(g, -10, 0, 8); inked(g, '#FFD43B', 3); circle(g, -10, 0, 3.2); g.fillStyle = '#9a6a10'; g.fill();
  rrect(g, -3, -2.5, 22, 5, 2); inked(g, '#FFD43B', 2.5);
  rrect(g, 12, 2, 4, 6, 1); inked(g, '#FFD43B', 2); rrect(g, 6, 2, 4, 5, 1); inked(g, '#FFD43B', 2);
  brush(g, -14, -4, -9, -6, 2, '#ffffff', 0.8);
  g.restore();
}
// ---- mushroom friend (placeholder design) ----
function drawMushroom(g, m, x, y, mood, t) {
  g.save(); g.translate(x, y);
  const hop = mood === 'happy' ? -Math.abs(Math.sin(t * 9)) * 16 : 0;
  g.translate(0, hop);
  // feet + stem body
  for (const s of [-1, 1]) { ell(g, s * 7, -3, 6, 3.5); inked(g, '#8a6a4a', 2.5); }
  rrect(g, -12, -30, 24, 28, 10); inked(g, '#FFF4E0', 3);
  // little arms (up when happy)
  for (const s of [-1, 1]) { g.strokeStyle = OUT; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 11, -18);
    g.lineTo(s * 18, mood === 'happy' ? -32 : -10); g.stroke(); g.strokeStyle = '#FFF4E0'; g.lineWidth = 3; g.stroke(); }
  // face
  if (mood === 'sad') { g.strokeStyle = OUT; g.lineWidth = 2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 5 - 2, -20); g.lineTo(s * 5 + 2, -21.5); g.stroke(); }
    g.beginPath(); g.arc(0, -10, 3, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); circle(g, 7, -17, 1.6); g.fillStyle = '#7ac8ff'; g.fill(); }
  else { for (const s of [-1, 1]) { ell(g, s * 5, -19, 1.8, 2.8); g.fillStyle = OUT; g.fill(); }
    g.beginPath(); g.arc(0, -13, 3.5, 0.15, Math.PI - 0.15); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); }
  for (const s of [-1, 1]) { circle(g, s * 9, -14, 2.4); g.fillStyle = 'rgba(255,140,140,0.55)'; g.fill(); }
  // big dome cap with round spots
  g.beginPath(); g.moveTo(-24, -26); g.quadraticCurveTo(-24, -58, 0, -60); g.quadraticCurveTo(24, -58, 24, -26); g.quadraticCurveTo(0, -20, -24, -26); g.closePath();
  const cg = g.createLinearGradient(0, -60, 0, -22); cg.addColorStop(0, m.cap); cg.addColorStop(1, m.capS); inked(g, cg, 3);
  for (const [sx, sy, r] of [[-12, -42, 4.5], [5, -50, 5], [14, -36, 3.5], [-2, -34, 3]]) { circle(g, sx, sy, r); g.fillStyle = m.spot; g.fill(); }
  brush(g, -16, -46, -8, -54, 2.5, '#ffffff', 0.6);
  g.restore();
}
// ---- the cage at the end of each stage ----
function drawCage(g, gl) {
  const m = MUSHROOMS[G.stageIdx % MUSHROOMS.length];
  const lift = gl.open ? Math.min(1, gl.t * 1.5) : 0; // cage lifts away when opened
  if (gl.open) {
    drawMushroom(g, m, gl.x, gl.y, 'happy', gl.t);
    g.save(); g.font = '800 20px "Trebuchet MS", sans-serif';
    const msg = `Thank you! I'm ${m.name}!`, bw = g.measureText(msg).width + 28;
    rrect(g, gl.x - bw / 2, gl.y - 128, bw, 36, 12); inked(g, '#fff8e8', 3);
    g.fillStyle = '#2a1a10'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(msg, gl.x, gl.y - 110); g.restore();
  } else drawMushroom(g, m, gl.x, gl.y, 'sad', gl.t);
  g.save(); g.translate(gl.x, gl.y - lift * 220); g.globalAlpha = 1 - lift * 0.7;
  // base + roof
  rrect(g, -44, -8, 88, 10, 4); inked(g, '#5a3a24', 3);
  g.beginPath(); g.moveTo(-46, -86); g.quadraticCurveTo(0, -112, 46, -86); g.lineTo(46, -80); g.lineTo(-46, -80); g.closePath(); inked(g, '#5a3a24', 3);
  circle(g, 0, -106, 6); inked(g, '#9aa2ad', 2.5);
  // iron bars
  for (let i = -3; i <= 3; i++) {
    const bx = i * 13;
    g.fillStyle = OUT; g.fillRect(bx - 3, -82, 6, 76);
    const gr = g.createLinearGradient(bx - 2, 0, bx + 2, 0); gr.addColorStop(0, '#c9d0d8'); gr.addColorStop(1, '#6a7280');
    g.fillStyle = gr; g.fillRect(bx - 1.6, -81, 3.2, 74);
  }
  // padlock
  if (!gl.open) {
    g.strokeStyle = OUT; g.lineWidth = 5; g.beginPath(); g.arc(0, -44, 7, Math.PI, 0); g.stroke(); g.strokeStyle = '#c9a227'; g.lineWidth = 2.5; g.stroke();
    rrect(g, -10, -44, 20, 17, 4); inked(g, '#FFD43B', 3);
    circle(g, 0, -37, 2.5); g.fillStyle = OUT; g.fill(); g.fillRect(-1, -37, 2, 6);
  }
  g.restore();
  // hint
  if (!gl.open && gl.near) {
    const msg = G.hasKey ? '' : (G.bossGone ? 'Locked! Grab the key the boss dropped.' : 'Locked! Beat the boss to get the key.');
    if (msg) { g.save(); g.font = '700 17px "Trebuchet MS", sans-serif'; const bw = g.measureText(msg).width + 26;
      rrect(g, gl.x - bw / 2, gl.y - 160, bw, 32, 10); inked(g, '#fff8e8', 3);
      g.fillStyle = '#2a1a10'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(msg, gl.x, gl.y - 144); g.restore(); }
  }
}
function drawGates(g) {
  for (const gt of G.gates) {
    const shut = gt.k === 'L' ? G.gateClosed : !G.gateOpen;
    if (!shut) continue;
    const x = gt.tx * TS, y = gt.ty * TS;
    g.fillStyle = 'rgba(30,24,28,0.55)'; g.fillRect(x + 4, y, TS - 8, TS);
    for (let i = 0; i < 3; i++) {
      const bx = x + 8 + i * 14;
      const gr = g.createLinearGradient(bx, 0, bx + 8, 0); gr.addColorStop(0, '#9aa2ad'); gr.addColorStop(1, '#3e434c');
      g.fillStyle = gr; g.fillRect(bx, y, 8, TS); g.strokeStyle = OUT; g.lineWidth = 2; g.strokeRect(bx, y, 8, TS);
    }
    g.fillStyle = '#5a3a24'; g.fillRect(x + 2, y + 20, TS - 4, 8); g.strokeRect(x + 2, y + 20, TS - 4, 8);
  }
}
function drawGeyser(g, z) {
  const x = z.x, top = z.top, bot = z.bottom, t = G.clock;
  // crusted vent in the floor
  g.beginPath(); g.moveTo(x - 18, bot); g.lineTo(x - 11, bot - 10); g.lineTo(x + 11, bot - 10); g.lineTo(x + 18, bot); g.closePath(); inked(g, '#3a2420', 3);
  ell(g, x, bot - 10, 9, 3); g.fillStyle = z.on ? '#FFE08A' : z.warn ? '#FF8A1E' : '#5a2a14'; g.fill();
  if (z.warn) for (let i = 0; i < 3; i++) { circle(g, x + Math.sin(t * 9 + i * 2) * 7, bot - 14 - ((t * 60 + i * 9) % 20), 3); g.fillStyle = '#FF8A1E'; g.fill(); } // bubbling
  if (!z.on) return;
  const h = bot - 10 - top;
  for (const [col, wd, fl] of [['rgba(255,60,30,0.85)', 20, 1], ['rgba(255,160,40,0.9)', 13, 0.8], ['rgba(255,240,170,0.95)', 6, 0.6]]) {
    g.beginPath(); g.moveTo(x - wd, bot - 10);
    for (let k = 0; k <= 8; k++) { const yy = bot - 10 - h * k / 8; g.lineTo(x - wd * (1 - k / 10) + Math.sin(t * 20 + k * 1.7) * 3 * fl, yy); }
    g.quadraticCurveTo(x, top - 18 - Math.sin(t * 15) * 6, x + wd * 0.2, top);
    for (let k = 8; k >= 0; k--) { const yy = bot - 10 - h * k / 8; g.lineTo(x + wd * (1 - k / 10) + Math.sin(t * 18 + k * 2.1) * 3 * fl, yy); }
    g.closePath(); g.fillStyle = col; g.fill();
  }
}
function drawMoonstone(g, m) { // Moonlit Woods: platforms that take turns appearing
  const x = m.tx * TS, y = m.ty * TS;
  const solid = m.group === 'D' ? G.phaseA : !G.phaseA;
  const warn = (G.phaseT % 1.6) > 1.1; // about to switch
  const col = m.group === 'D' ? ['#e8f0ff', '#9fb6f0', '#5a6fc0'] : ['#f6e8ff', '#c9a6f0', '#7a52c0'];
  if (!solid) { // a faint dotted ghost so you know where it will appear
    g.save(); g.globalAlpha = warn ? 0.35 + 0.3 * Math.sin(G.clock * 30) : 0.22;
    g.setLineDash([4, 5]); g.strokeStyle = col[1]; g.lineWidth = 2; rrect(g, x + 3, y + 3, TS - 6, TS - 14, 8); g.stroke(); g.restore();
    return;
  }
  g.save(); if (warn) g.globalAlpha = Math.floor(G.clock * 16) % 2 ? 0.45 : 1; // flicker before vanishing
  const gl = g.createRadialGradient(x + 24, y + 14, 2, x + 24, y + 14, 34); gl.addColorStop(0, 'rgba(200,220,255,0.35)'); gl.addColorStop(1, 'rgba(200,220,255,0)');
  g.fillStyle = gl; g.fillRect(x - 10, y - 12, TS + 20, TS + 10);
  rrect(g, x + 2, y + 2, TS - 4, TS - 12, 9);
  const bg = g.createLinearGradient(0, y, 0, y + TS - 10); bg.addColorStop(0, col[0]); bg.addColorStop(1, col[1]); inked(g, bg, 3);
  // little crescent moon carved on the face
  g.beginPath(); g.arc(x + 24, y + 19, 8, 0.6, Math.PI * 2 - 0.6); g.arc(x + 28, y + 17, 6.5, Math.PI * 2 - 0.9, 0.9, true); g.closePath(); g.fillStyle = col[2]; g.fill();
  g.restore();
}
function drawLava(g, l) { // animated lava pool tile
  const x = l.tx * TS, y = l.ty * TS, t = G.clock;
  const gr = g.createLinearGradient(0, y, 0, y + TS); gr.addColorStop(0, l.surface ? '#FFB347' : '#E0501E'); gr.addColorStop(1, '#A8240E');
  g.fillStyle = gr; g.fillRect(x, y + (l.surface ? 8 : 0), TS + 0.5, TS - (l.surface ? 8 : 0));
  if (l.surface) {
    g.beginPath(); g.moveTo(x, y + 12);
    for (let k = 0; k <= 6; k++) g.lineTo(x + k * 8, y + 9 + Math.sin(t * 3 + (l.tx * 6 + k) * 0.8) * 3);
    g.lineTo(x + TS, y + 16); g.lineTo(x, y + 16); g.closePath(); g.fillStyle = '#FFE08A'; g.fill();
    if (Math.sin(t * 2 + l.tx * 1.7) > 0.92) { circle(g, x + 24 + Math.sin(l.tx) * 10, y + 8, 4); g.fillStyle = '#FFE08A'; g.fill(); }
  } else {
    g.fillStyle = 'rgba(255,200,90,0.25)'; circle(g, x + 24 + Math.sin(t + l.tx) * 12, y + 24, 7); g.fill();
  }
}
function drawCrusher(g, z) {
  const k = crusherK(z), shake = z.warn ? R(-2, 2) : 0, x = z.x + shake;
  const headH = 40, travel = z.bottom - z.top - headH - 14, hy = z.top + 14 + travel * k;
  // ceiling mount
  rrect(g, x - 26, z.top - 4, 52, 18, 4); inked(g, '#5a4a44', 3);
  // piston rod
  g.fillStyle = '#2a2224'; g.fillRect(x - 9, z.top + 12, 18, hy - z.top - 12);
  const rg = g.createLinearGradient(x - 7, 0, x + 7, 0); rg.addColorStop(0, '#d8d0c8'); rg.addColorStop(1, '#7a706a');
  g.fillStyle = rg; g.fillRect(x - 7, z.top + 12, 14, hy - z.top - 12);
  // heavy head with hazard stripes
  rrect(g, x - 26, hy, 52, headH, 5);
  const hg = g.createLinearGradient(0, hy, 0, hy + headH); hg.addColorStop(0, '#8a7a70'); hg.addColorStop(1, '#4a3e3a'); inked(g, hg, 3.5);
  g.save(); rrect(g, x - 24, hy + headH - 12, 48, 10, 3); g.clip();
  for (let i = -4; i < 8; i++) { g.fillStyle = i % 2 ? '#1a1414' : '#FFC300'; g.beginPath(); g.moveTo(x - 24 + i * 8, hy + headH - 2); g.lineTo(x - 18 + i * 8, hy + headH - 12); g.lineTo(x - 10 + i * 8, hy + headH - 12); g.lineTo(x - 16 + i * 8, hy + headH - 2); g.closePath(); g.fill(); }
  g.restore();
  for (const rx of [-17, 17]) { circle(g, x + rx, hy + 10, 3); g.fillStyle = '#2a2224'; g.fill(); }
  if (z.warn) { g.strokeStyle = 'rgba(255,195,0,0.8)'; g.lineWidth = 3; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(x - 24, z.bottom - 2); g.lineTo(x + 24, z.bottom - 2); g.stroke(); g.setLineDash([]); }
}
function drawBelt(g, b) { // animated conveyor belt
  const x = b.tx * TS, y = b.ty * TS;
  rrect(g, x, y + 2, TS, 22, 6); inked(g, '#3a3436', 3);
  g.save(); rrect(g, x + 3, y + 5, TS - 6, 16, 4); g.clip();
  const off = ((G.clock * 150 * b.dir) % 16 + 16) % 16;
  g.strokeStyle = '#FFC300'; g.lineWidth = 3; g.lineCap = 'round';
  for (let cx = x - 16 + off; cx < x + TS + 16; cx += 16) {
    g.beginPath(); g.moveTo(cx - b.dir * 4, y + 8); g.lineTo(cx + b.dir * 3, y + 13); g.lineTo(cx - b.dir * 4, y + 18); g.stroke();
  }
  g.restore();
  g.fillStyle = '#4a3e3a'; g.fillRect(x, y + 24, TS, TS - 24);
  for (const rx of [x + 8, x + TS - 8]) { circle(g, rx, y + 32, 7); inked(g, '#6a5e58', 2.5); circle(g, rx, y + 32, 2); g.fillStyle = '#1a1414'; g.fill(); }
}
function drawZap(g, z) {
  if (z.crusher) { drawCrusher(g, z); return; }
  if (z.fire) { drawGeyser(g, z); return; }
  const x = z.x, top = z.top, bot = z.bottom;
  // emitter caps (bottom on the floor, top under the rock or at beam height)
  for (const [y, flip] of [[bot, 1], [top, -1]]) {
    rrect(g, x - 13, flip > 0 ? y - 12 : y, 26, 12, 4); inked(g, '#4a4f62', 3);
    circle(g, x, flip > 0 ? y - 12 : y + 12, 5); g.fillStyle = z.on ? '#ffffff' : z.warn ? '#8ff3ff' : '#2a3044'; g.fill();
  }
  if (z.on) {
    const gl = g.createLinearGradient(x - 18, 0, x + 18, 0); gl.addColorStop(0, 'rgba(143,243,255,0)'); gl.addColorStop(0.5, 'rgba(143,243,255,0.55)'); gl.addColorStop(1, 'rgba(143,243,255,0)');
    g.fillStyle = gl; g.fillRect(x - 18, top + 10, 36, bot - top - 22);
    for (const [col, w] of [['#8B3DFF', 6], ['#8ff3ff', 3.5], ['#ffffff', 1.5]]) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, bot - 12);
      for (let y = bot - 12; y > top + 12; y -= 14) g.lineTo(x + R(-7, 7), y);
      g.lineTo(x, top + 12); g.stroke();
    }
  } else if (z.warn && Math.floor(G.clock * 20) % 2) { // flicker: about to switch on
    g.strokeStyle = 'rgba(143,243,255,0.7)'; g.lineWidth = 2; g.setLineDash([6, 8]);
    g.beginPath(); g.moveTo(x, bot - 12); g.lineTo(x, top + 12); g.stroke(); g.setLineDash([]);
  }
}
function drawPlat(g, m) {
  if (m.rock) { // rising storm-stone platform with a glowing crystal
    rrect(g, m.x, m.y, m.w, m.h, 9);
    const rg = g.createLinearGradient(0, m.y, 0, m.y + m.h); rg.addColorStop(0, '#7d86a8'); rg.addColorStop(1, '#3a3f5c'); inked(g, rg, 4);
    g.beginPath(); g.moveTo(m.x + m.w / 2 - 8, m.y + m.h); g.lineTo(m.x + m.w / 2, m.y + m.h + 16); g.lineTo(m.x + m.w / 2 + 8, m.y + m.h); g.closePath(); inked(g, '#C28AFF', 2.5);
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(m.x + 10, m.y + 5); g.lineTo(m.x + m.w - 14, m.y + 5); g.stroke();
    return;
  }
  rrect(g, m.x, m.y, m.w, m.h, 9);
  const gr = g.createLinearGradient(0, m.y, 0, m.y + m.h); gr.addColorStop(0, '#d9a060'); gr.addColorStop(1, '#8c5a2c');
  inked(g, gr, 4);
  srand(Math.floor(m.x0));
  brush(g, m.x + 10, m.y + 6, m.x + m.w - 14, m.y + 6, 3, '#f4c88e', 0.8);
  brush(g, m.x + 20, m.y + 13, m.x + m.w - 30, m.y + 13, 2, '#6e4220', 0.7);
  for (const k of [0.2, 0.5, 0.8]) { g.fillStyle = '#3f7a35'; circle(g, m.x + m.w * k, m.y + m.h + 4, 6); g.fill(); }
}
function drawRock(g, o) {
  g.save(); g.translate(o.x, o.y); g.rotate(o.rot);
  g.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, r = o.r * (0.85 + 0.15 * Math.sin(i * 3.1)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath();
  const gr = g.createRadialGradient(-5, -5, 2, 0, 0, o.r); gr.addColorStop(0, '#c9a77a'); gr.addColorStop(1, '#6e4f33');
  inked(g, gr, 3); g.restore();
}
function drawWave(g, o) {
  if (o.style === 'inferno') { // Flareshade's Inferno Wave: a tall rolling wall of flame
    g.save(); g.translate(o.x + o.w / 2, o.y + o.h); g.scale(Math.sign(o.vx), 1);
    for (const [col, s, ph] of [['rgba(255,46,140,0.9)', 1, 0], ['rgba(255,106,213,0.9)', 0.75, 1.5], ['rgba(255,231,77,0.95)', 0.45, 3]]) {
      g.beginPath(); g.moveTo(-34 * s, 0);
      for (let k = 0; k <= 6; k++) { const yy = -o.h * s * k / 6; g.lineTo(-34 * s + Math.sin(o.t * 18 + k + ph) * 6 * s - k * 2, yy); }
      g.quadraticCurveTo(16 * s, -o.h * s - 22 * s, 38 * s, -o.h * s * 0.55);
      g.quadraticCurveTo(26 * s, -o.h * s * 0.2, 34 * s, 0); g.closePath(); g.fillStyle = col; g.fill();
    }
    g.restore(); return;
  }
  if (o.style === 'frost') { // Cryoshell's frost wave: jagged ice crystals bursting up along the floor
    g.save(); g.translate(o.x + o.w / 2, o.y + o.h); g.scale(Math.sign(o.vx), 1);
    for (const [ox, hgt, lean] of [[-12, 26, -0.25], [0, 40, 0.1], [12, 22, 0.4]]) {
      g.beginPath(); g.moveTo(ox - 7, 0); g.lineTo(ox + lean * hgt, -hgt); g.lineTo(ox + 7, 0); g.closePath();
      const gr = g.createLinearGradient(0, -hgt, 0, 0); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#5aa8e0');
      vInk(g, gr, '#14243F', 2.2);
    }
    g.restore(); return;
  }
  if (o.style === 'root') { // Rootshade's Root Strike: roots erupting from the ground
    g.save(); g.translate(o.x + o.w / 2, o.y + o.h); g.scale(Math.sign(o.vx), 1);
    const grow = Math.min(1, o.t * 6);
    for (const [ox, hgt, lean] of [[-10, 22, -0.3], [2, 34, 0.15], [12, 18, 0.45]]) {
      const hh = hgt * grow;
      g.beginPath(); g.moveTo(ox - 6, 0); g.quadraticCurveTo(ox + lean * 10, -hh * 0.6, ox + lean * hh * 0.5, -hh); g.quadraticCurveTo(ox + 2, -hh * 0.4, ox + 6, 0); g.closePath();
      inked(g, '#8A5E3C', 2.5);
      brush(g, ox - 1, -2, ox + lean * hh * 0.4, -hh * 0.8, 1.5, '#C99A6A', 0.8);
    }
    ell(g, 6, -26 * grow, 5, 3, 0.4); inked(g, '#7BC043', 2);
    g.restore(); return;
  }
  g.save(); g.translate(o.x + o.w / 2, o.y + o.h); g.scale(Math.sign(o.vx) * o.w / 34, o.h / 38);
  const fl = Math.sin(o.t * 30) * 3;
  g.beginPath(); g.moveTo(-20, 0); g.quadraticCurveTo(-14, -26 - fl, 2, -40 - fl); g.quadraticCurveTo(4, -20, 20, 0); g.closePath();
  const gr = g.createLinearGradient(0, -40, 0, 0);
  if (o.style === 'dark') { gr.addColorStop(0, '#FFD0EA'); gr.addColorStop(0.5, '#FF1E63'); gr.addColorStop(1, '#4B2A7A'); }
  else if (o.style === 'grind') { gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.5, '#C9A3E6'); gr.addColorStop(1, '#6E6E6E'); }
  else if (o.style === 'void') { gr.addColorStop(0, '#F0D0FF'); gr.addColorStop(0.5, '#8E00FF'); gr.addColorStop(1, '#1A0A2E'); }
  else if (o.volt) { gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#8ff3ff'); gr.addColorStop(1, '#4a6ad8'); }
  else { gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.5, '#ffb347'); gr.addColorStop(1, '#e0502a'); }
  inked(g, gr, 3); g.restore();
}
function drawHeart(g, x, y, full) {
  g.save(); g.translate(x, y);
  g.beginPath(); g.moveTo(0, 14); g.bezierCurveTo(-22, 0, -16, -18, 0, -8); g.bezierCurveTo(16, -18, 22, 0, 0, 14); g.closePath();
  if (full) { const gr = g.createLinearGradient(0, -14, 0, 14); gr.addColorStop(0, '#ff7a6a'); gr.addColorStop(1, '#c4202c'); inked(g, gr, 4); ell(g, -7, -5, 4, 3, -0.6); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill(); }
  else inked(g, 'rgba(60,50,50,0.55)', 4);
  g.restore();
}
function txt(s, x, y, size, col = '#fff', align = 'center', outline = '#2a1a10', lw = 7) {
  ctx.font = `900 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = outline; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}

// ---------------------------------------------------------------- render
function drawRepeat(img, off, y) {
  let x = -(((off % img.width) + img.width) % img.width);
  for (; x < W; x += img.width) ctx.drawImage(img, x, y);
}
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; // start every frame clean, even if the last one failed
  const camX = clamp(G.cam.x, 0, LW * TS - W), cxI = Math.round(camX);
  let sx = 0, sy = 0; if (G.shake > 0.3) { sx = R(-1, 1) * G.shake; sy = R(-1, 1) * G.shake; }
  ctx.drawImage(LAY.sky, 0, 0);
  drawRepeat(LAY.clouds, camX * 0.06 + G.clock * 8, 0);
  drawRepeat(LAY.far, camX * 0.15, 0);
  drawRepeat(LAY.mid, camX * 0.35, 0);
  drawRepeat(LAY.near, camX * 0.6, 0);
  ctx.save(); ctx.translate(sx, sy);
  ctx.drawImage(TILECV, cxI, 0, W, H, 0, 0, W, H);
  ctx.translate(-cxI, 0);
  const vis = (x, m = 200) => x > camX - m && x < camX + W + m;
  drawGates(ctx);
  for (const c of G.checks) if (vis(c.x)) drawCheck(ctx, c);
  if (G.goal && vis(G.goal.x, 300)) drawCage(ctx, G.goal);
  if (G.key && !G.key.got) drawKey(ctx, G.key.x, G.key.y + Math.sin(G.key.t * 4) * (G.key.phys ? 0 : 4), 1.3);
  for (const m of G.plats) if (vis(m.x, 300)) drawPlat(ctx, m);
  for (const z of G.zaps) if (vis(z.x)) drawZap(ctx, z);
  for (const l of G.lava) if (vis(l.tx * TS, 60)) drawLava(ctx, l);
  for (const m of G.phaseTiles) if (vis(m.tx * TS, 60)) drawMoonstone(ctx, m);
  for (const b of G.belts) if (vis(b.tx * TS, 60)) drawBelt(ctx, b);
  for (const k in G.crumbles) { const c = G.crumbles[k]; if (vis(c.tx * TS)) drawCrumble(ctx, c); }
  for (const s of G.springs) if (vis(s.x)) drawSpring(ctx, s);
  for (const ic of G.icicles) if (vis(ic.x)) drawIcicle(ctx, ic);
  for (const c of G.cannons) if (vis(c.x, 300)) drawCannon(ctx, c);
  for (const f of G.friends) if (vis(f.x)) drawFriend(ctx, f);
  for (const bb of G.berries) if (!bb.got && vis(bb.x)) drawBerry(ctx, bb);
  if (G.boss && G.boss.target && G.boss.state === 'swoopPrep') drawTargetMark(ctx, G.boss.target);
  for (const gm of G.gems) if (!gm.got && vis(gm.x)) drawGem(ctx, gm);
  for (const e of G.enemies) if (vis(e.x)) ({ eyehop: drawEyehop, rootshade: drawRootshade, staro: drawStaro, mouselle: drawMouselle,
    hoplord: drawHoplord, crossblade: drawCrossblade, grinder: drawGrinder, arclight: drawArclight,
    burger: drawBurger, crownkick: drawCrownKick, bluefish: drawBlueFish, popcorn: drawPopcorn, candycloud: drawCandyCloud, babysnake: drawBabySnake, hedgehog: drawHedgehog, craggle: drawCraggle, mimic: drawMimic, axolotl: drawAxolotl }[e.type] || drawVampie)(ctx, e);
  if (G.boss) drawBoss(ctx, G.boss);
  for (const o of G.projs) ({ rock: drawRock, bomb: drawBomb, feather: drawFeather, eshot: drawEShot, pillar: drawPillar, icefall: drawIcefall, ball: drawBall, kernel: drawKernel }[o.type] || drawWave)(ctx, o);
  for (const s of G.shots) drawShot(ctx, s);
  for (const gh of G.ghosts) drawHero(ctx, gh, gh.life / 0.22 * 0.35);
  drawHero(ctx, G.player);
  for (const q of G.parts) {
    ctx.globalAlpha = clamp(q.life / q.max, 0, 1); ctx.fillStyle = q.col;
    circle(ctx, q.x, q.y, Math.max(0.5, q.r + q.grow * (q.max - q.life))); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const s of G.signs) if (vis(s.x)) drawSign(ctx, s);
  for (const t of G.texts) { ctx.save(); ctx.globalAlpha = clamp(t.life / 0.3, 0, 1); const sc = 1 + Math.max(0, t.life - 0.55) * 4;
    ctx.translate(t.x, t.y); ctx.scale(sc, sc); ctx.rotate(-0.08); txt(t.text, 0, 0, 30, t.col); ctx.restore(); }
  ctx.restore();
  if (STAGES[G.stageIdx].theme === 'storm') drawStormWeather();
  if (STAGES[G.stageIdx].theme === 'volcano') drawVolcanoWeather();
  if (STAGES[G.stageIdx].theme === 'night') drawFireflies();
  if (STAGES[G.stageIdx].theme === 'factory') drawFactoryAir();
  if (STAGES[G.stageIdx].theme === 'snow') drawSnowfall();
  if (STAGES[G.stageIdx].theme === 'carnival') drawConfetti();
  if (STAGES[G.stageIdx].theme === 'cave') drawCaveAir();
  ctx.drawImage(FX, 0, 0);
  drawHUD();
}
// gentle snowfall on Frost Summit
function drawSnowfall() {
  ctx.save(); const t = G.clock;
  for (let i = 0; i < 70; i++) {
    const sp = 40 + (i % 5) * 18, r = 1.5 + (i % 4) * 0.9;
    const sx = ((i * 151.7 + t * (20 + i % 3 * 10) + Math.sin(t * 0.8 + i) * 30 - G.cam.x * (0.2 + (i % 4) * 0.15)) % (W + 40) + W + 40) % (W + 40) - 20;
    const sy = (i * 97.3 + t * sp) % (H + 20) - 10;
    ctx.globalAlpha = 0.55 + (i % 4) * 0.1; ctx.fillStyle = '#ffffff'; circle(ctx, sx, sy, r); ctx.fill();
  }
  ctx.restore();
}
function drawIcicle(g, ic) {
  if (ic.state === 'gone') return;
  const k = ic.state === 'grow' ? clamp(1 - ic.t / 0.8, 0.1, 1) : 1;
  const sx = ic.state === 'shake' ? Math.sin(G.clock * 70) * 2.5 : 0;
  g.save(); g.translate(ic.x + sx, ic.y); g.scale(k * 1.35, k * 1.35);
  const gl = g.createRadialGradient(0, 14, 2, 0, 14, 26); gl.addColorStop(0, 'rgba(190,240,255,0.45)'); gl.addColorStop(1, 'rgba(190,240,255,0)'); g.fillStyle = gl; circle(g, 0, 14, 26); g.fill();
  g.beginPath(); g.moveTo(-13, -2); g.lineTo(13, -2); g.lineTo(3, 26); g.lineTo(0, 40); g.lineTo(-3, 26); g.closePath();
  const gr = g.createLinearGradient(-13, 0, 13, 0); gr.addColorStop(0, '#f2fcff'); gr.addColorStop(1, '#6ab4e6');
  vInk(g, gr, '#14243F', 2.5); brush(g, -6, 2, -1, 26, 2, '#ffffff', 0.85);
  g.restore();
}
// drifting smoke + falling sparks in the Rust Works
function drawFactoryAir() {
  ctx.save(); const t = G.clock;
  for (let i = 0; i < 14; i++) { // slow smoke puffs
    const sx = (i * 263.1 + t * (14 + i % 4 * 6)) % (W + 300) - 150, sy = (i * 71.3) % (H * 0.7) + Math.sin(t * 0.4 + i) * 20;
    const sg = ctx.createRadialGradient(sx, sy, 5, sx, sy, 90); sg.addColorStop(0, 'rgba(120,100,90,0.14)'); sg.addColorStop(1, 'rgba(120,100,90,0)');
    ctx.fillStyle = sg; ctx.fillRect(sx - 90, sy - 90, 180, 180);
  }
  for (let i = 0; i < 22; i++) { // sparks drifting down
    const sx = (i * 197.9 + Math.sin(t + i) * 20) % W, sy = (i * 113.7 + t * (90 + i % 5 * 30)) % (H + 20) - 10;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 9 + i); ctx.fillStyle = i % 3 ? '#FFC300' : '#FF7A2A';
    ctx.fillRect(sx, sy, 2, 4);
  }
  ctx.restore();
}
// drifting fireflies in the Moonlit Woods
function drawFireflies() {
  ctx.save(); const t = G.clock;
  for (let i = 0; i < 40; i++) {
    const sx = (i * 173.3 + Math.sin(t * 0.6 + i * 1.7) * 60 + t * 12) % (W + 40) - 20;
    const sy = H * 0.25 + ((i * 89.7) % (H * 0.7)) + Math.sin(t * 0.9 + i) * 25;
    const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 + i * 2.3));
    const gl = ctx.createRadialGradient(sx, sy, 0, sx, sy, 10); gl.addColorStop(0, `rgba(220,255,140,${a})`); gl.addColorStop(1, 'rgba(220,255,140,0)');
    ctx.fillStyle = gl; ctx.fillRect(sx - 10, sy - 10, 20, 20);
  }
  ctx.restore();
}
// rising embers + heat glow in Ember Depths
function drawVolcanoWeather() {
  ctx.save(); const t = G.clock;
  for (let i = 0; i < 60; i++) {
    const sx = (i * 211.7 + Math.sin(t * 0.7 + i) * 30) % W, sy = H - ((i * 97.3 + t * (40 + (i % 5) * 18)) % (H + 40));
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + i); ctx.fillStyle = i % 3 ? '#FFB347' : '#FF5A2A';
    ctx.beginPath(); ctx.arc(sx, sy, 1.5 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const hg = ctx.createLinearGradient(0, H * 0.6, 0, H); hg.addColorStop(0, 'rgba(255,90,30,0)'); hg.addColorStop(1, `rgba(255,90,30,${0.12 + 0.04 * Math.sin(t * 2)})`);
  ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
// rain + lightning flashes over Storm Peaks
let stormFlash = 0, stormNext = 3;
function drawStormWeather() {
  ctx.save();
  ctx.strokeStyle = 'rgba(190,205,255,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath();
  const t = G.clock;
  for (let i = 0; i < 110; i++) {
    const sx = (i * 137.5 + t * 260 + (i % 7) * 40) % (W + 100) - 50, sy = (i * 91.3 + t * 900) % (H + 60) - 30;
    ctx.moveTo(sx, sy); ctx.lineTo(sx - 7, sy + 22);
  }
  ctx.stroke();
  stormNext -= 1 / 60; if (stormNext <= 0) { stormFlash = 1; stormNext = R(4, 9); if (inGameplay()) tone(60, 30, 0.8, 'sawtooth', 0.03); }
  if (stormFlash > 0) { ctx.fillStyle = `rgba(220,225,255,${stormFlash * 0.35})`; ctx.fillRect(0, 0, W, H); stormFlash = Math.max(0, stormFlash - 0.06); }
  ctx.restore();
}
function fmtTime(s) { const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${m}:${String(r).padStart(2, '0')}`; }
function drawHUD() {
  const p = G.player;
  if (G.state === 'select') { drawSelect(); return; }
  if (G.state !== 'title') {
    for (let i = 0; i < p.maxHp; i++) drawHeart(ctx, 44 + i * 46, 42, i < p.hp);
    drawGem(ctx, { x: 46, y: 96, t: G.clock, phys: true });
    txt(`× ${G.gemsGot}`, 66, 97, 30, '#fff2c4', 'left');
    if (G.hasKey) { drawKey(ctx, 48, 146, 1.1, false); txt('KEY', 72, 146, 22, '#FFE14D', 'left', '#2a1a10', 5); }
    txt(fmtTime(G.time), W - 30, 42, 30, '#fff', 'right');
  }
  const b = G.boss;
  if (G.bossActive && !G.bossGone && b) {
    const bw = 560, bx = W / 2 - bw / 2, by = H - 56;
    txt(b.name, W / 2, by - 22, 24, b.enraged ? '#ff8a5a' : '#ffd27a');
    rrect(ctx, bx, by, bw, 24, 12); ctx.fillStyle = 'rgba(30,20,20,0.75)'; ctx.fill();
    const fw = (bw - 8) * Math.max(0, b.hp) / b.maxHp;
    if (fw > 0) { rrect(ctx, bx + 4, by + 4, fw, 16, 8); const gr = ctx.createLinearGradient(0, by, 0, by + 24); gr.addColorStop(0, '#ff8a5a'); gr.addColorStop(1, '#b8202c'); ctx.fillStyle = gr; ctx.fill(); }
    rrect(ctx, bx, by, bw, 24, 12); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
  }
  if (G.banner) {
    const bn = G.banner, a = clamp(Math.min(bn.t, bn.max - bn.t) / 0.3, 0, 1);
    ctx.globalAlpha = a; txt(bn.text, W / 2, 190, 64, '#ffd27a', 'center', '#2a1a10', 10); txt(bn.sub, W / 2, 245, 26, '#fff'); ctx.globalAlpha = 1;
  }
  const dim = a => { ctx.fillStyle = `rgba(20,12,6,${a})`; ctx.fillRect(0, 0, W, H); };
  const blink = Math.floor(G.clock * 2) % 2 === 0;
  if (G.state === 'title') {
    dim(0.45);
    txt('PARKOUR QUEST', W / 2, 165, 96, '#FFD43B', 'center', '#242424', 14);
    txt('starring Deerbrush67, MAMA & Bottleguy — painted platformer prototype', W / 2, 238, 28, '#fff');
    const rows = G.touchUI
      ? [['Run', '◀ ▶ buttons'], ['Jump (hold = higher)', 'JUMP'], ['Double jump', 'JUMP again in the air'], ['Slide (while running)', '▼'],
         ['Dash (also mid-air)', 'DASH'], ['Punch', 'PUNCH'], ['Shoot', 'SHOOT'], ['Wall-jump', 'jump at a wall, jump again'], ['Pause', 'II']]
      : [['Run', 'Arrows / A-D'], ['Jump (hold = higher)', 'Space / Z / W'], ['Slide (while running)', 'Down / S'],
         ['Dash (also mid-air)', 'Shift / C'], ['Punch', 'X / J'], ['Shoot', 'F / L'], ['Wall-jump', 'jump at a wall, jump again'], ['Pause', 'P / Esc']];
    rrect(ctx, W / 2 - 300, 284, 600, rows.length * 34 + 26, 18); ctx.fillStyle = 'rgba(255,248,232,0.92)'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
    rows.forEach((r, i) => {
      ctx.font = '800 22px "Trebuchet MS", sans-serif'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#2a1a10';
      ctx.textAlign = 'left'; ctx.fillText(r[0], W / 2 - 270, 314 + i * 34);
      ctx.textAlign = 'right'; ctx.fillStyle = '#b4501c'; ctx.fillText(r[1], W / 2 + 270, 314 + i * 34);
    });
    if (blink) txt(promptKey('Press ENTER or SPACE to start', 'Tap to start'), W / 2, 640, 34, '#fff');
    const friends = SAVE.mushrooms.length;
    txt(friends ? `Mushroom friends rescued: ${friends} / ${STAGES.length}` : promptKey('Gamepad supported', 'Play in landscape'), W / 2, 685, 18, '#e8dcc8', 'center', '#2a1a10', 4);
  } else if (G.state === 'pause') { dim(0.5); txt('PAUSED', W / 2, H / 2, 80, '#ffd27a'); txt(promptKey('Press P to resume', 'Tap II to resume'), W / 2, H / 2 + 70, 28);
    rrect(ctx, HOME_BTN.x, HOME_BTN.y, HOME_BTN.w, HOME_BTN.h, 18); ctx.fillStyle = 'rgba(255,248,232,0.92)'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
    txt('MAIN MENU', W / 2, HOME_BTN.y + HOME_BTN.h / 2, 30, '#b4501c', 'center', '#fff6d6', 5);
    txt(promptKey('or press H at any time', 'Tap to go back to the start screen'), W / 2, HOME_BTN.y + HOME_BTN.h + 30, 20, '#e8dcc8', 'center', '#2a1a10', 4); }
  else if (G.state === 'over') { dim(0.55); txt('TRY AGAIN!', W / 2, H / 2 - 20, 88, '#ff8a5a'); if (blink) txt(promptKey('Press ENTER to continue from the checkpoint', 'Tap to continue from the checkpoint'), W / 2, H / 2 + 60, 28); }
  else if (G.state === 'clear') {
    dim(Math.min(0.5, G.clearT * 0.5));
    const last = G.stageIdx >= STAGES.length - 1;
    txt(last ? 'ALL STAGES CLEAR!' : `STAGE ${G.stageIdx + 1} CLEAR!`, W / 2, 220, 92, '#ffd27a', 'center', '#2a1a10', 14);
    txt(`S-coins  ${G.gemsGot} / ${G.gemTotal}`, W / 2, 330, 36);
    txt(`Foes defeated  ${G.kills}`, W / 2, 380, 36);
    txt(`Time  ${fmtTime(G.time)}`, W / 2, 430, 36);
    txt(`Mushroom friends saved  ${G.saved.length} / ${STAGES.length}`, W / 2, 480, 36, '#ffe3b0');
    G.saved.forEach((si, i) => drawMushroom(ctx, MUSHROOMS[si % MUSHROOMS.length], W / 2 + 330 + i * 60, 500, 'happy', G.clock + i));
    const go = promptKey('Press ENTER', 'Tap');
    if (G.clearT > 1.5 && blink) txt(last ? `${go} to play again` : `${go} for Stage ${G.stageIdx + 2}: ${STAGES[G.stageIdx + 1].name}`, W / 2, 565, 30);
  }
  if (G.touchUI && inGameplay()) drawTouchButtons();
  if (G.touchUI && innerHeight > innerWidth) { // portrait phone: ask to rotate
    ctx.fillStyle = 'rgba(20,12,6,0.88)'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2 - 60); ctx.rotate(-Math.PI / 2 * (0.5 + 0.5 * Math.sin(G.clock * 2)));
    rrect(ctx, -45, -80, 90, 160, 16); inked(ctx, '#3a3a48', 5); rrect(ctx, -34, -64, 68, 128, 6); ctx.fillStyle = '#9fd0e6'; ctx.fill();
    ctx.restore();
    txt('Please turn your device sideways', W / 2, H / 2 + 110, 40, '#ffd27a');
  }
}
function drawTouchButtons() {
  for (const b of TOUCH_BTNS) {
    if (b.id === 'T_pause' && G.state === 'dying') continue;
    if (b.show && !b.show()) continue;
    const on = !!keys[b.id], col = b.col || '255,248,232';
    ctx.save(); ctx.globalAlpha = on ? 0.85 : 0.5;
    circle(ctx, b.x, b.y, b.r); ctx.fillStyle = `rgba(${col},${on ? 0.75 : 0.35})`; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(42,26,16,0.8)'; ctx.stroke();
    ctx.globalAlpha = on ? 1 : 0.85;
    const big = b.label.length <= 2;
    txt(b.label, b.x, b.y - (b.sub ? 6 : 0) + (on ? 2 : 0), big ? b.r * 0.75 : b.r * 0.36, '#fff', 'center', '#2a1a10', big ? 6 : 5);
    if (b.sub) txt(b.sub, b.x, b.y + 22, 13, '#fff', 'center', '#2a1a10', 4);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- boot
if (/[?&]touch\b/.test(location.search)) G.touchUI = true; // test the touch layout on a PC: index.html?touch
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) G.touchUI = G.touchUI || matchMedia('(pointer: coarse)').matches;
G.charIdx = SAVE.hero; G.stageIdx = Math.min(SAVE.stage, maxUnlockedStage());
newGame();
G.state = 'title';
const FX = makeFX();
// ---- running inside the Android / iOS app (Capacitor) ----
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
if (NATIVE) {
  G.touchUI = true;
  const CP = window.Capacitor.Plugins || {};
  if (CP.StatusBar) CP.StatusBar.hide().catch(() => {});
  if (CP.App) CP.App.addListener('backButton', () => { // Android back button
    if (chatOpen()) { closeChat(); return; }
    if (G.state === 'play') G.state = 'pause';
    else if (G.state === 'pause') G.state = 'play';
    else if (G.state === 'select') G.state = 'title';
    else if (G.state === 'title') CP.App.exitApp();
    else pressed.Enter = true;
  });
}
// app sent to background (phone call, home button): pause and silence
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (G.state === 'play') G.state = 'pause'; touchPtrs.clear(); syncTouchKeys(); if (AC && AC.suspend) AC.suspend(); }
  else if (AC && AC.resume) AC.resume();
});
let acc = 0, last = performance.now();
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  const portraitHold = G.touchUI && innerHeight > innerWidth && G.state === 'play';
  try { // one bad frame must never freeze the game
    while (acc >= STEP) { if (!portraitHold) update(STEP); acc -= STEP; for (const k in pressed) delete pressed[k]; }
    render();
  } catch (err) { acc = 0; console.error(err); }
  requestAnimationFrame(frame);
}
if (!window.ART_MODE) requestAnimationFrame(frame);
