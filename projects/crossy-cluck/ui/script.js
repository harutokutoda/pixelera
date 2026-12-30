(function () {
'use strict';

/* =========================================================
   CONSTANTS & HELPERS
   ========================================================= */
const TAU = Math.PI * 2;
const MOVE_TIME = 0.115;          // seconds per grid hop
const MIN_ROW = -4;               // furthest backward the chicken may go
const START_GRASS_LOW = -10;      // rows generated below the start

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const pick = arr => arr[(Math.random() * arr.length) | 0];

function hash2(x, y) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263;
  h = (h ^ (h >>> 13)) >>> 0;
  h = (h * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt > 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

/* =========================================================
   DOM
   ========================================================= */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

const hud = document.getElementById('hud');
const scoreEl = document.getElementById('scoreVal');
const bestEl = document.getElementById('bestVal');
const distEl = document.getElementById('distVal');

const menuOverlay = document.getElementById('menuOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const overOverlay = document.getElementById('overOverlay');
const dpad = document.getElementById('dpad');

const menuBestEl = document.getElementById('menuBest');
const finalScoreEl = document.getElementById('finalScore');
const finalDistEl = document.getElementById('finalDist');
const finalBestEl = document.getElementById('finalBest');
const newBestEl = document.getElementById('newBest');

const soundBtn = document.getElementById('soundBtn');
const pauseBtn = document.getElementById('pauseBtn');

/* =========================================================
   VIEW METRICS
   ========================================================= */
let W = 0, H = 0, DPR = 1, tile = 44, cols = 9;

/* =========================================================
   AUDIO (synthesised, no external assets)
   ========================================================= */
let audioCtx = null;
let muted = false;
try { muted = localStorage.getItem('crossyCluckMuted') === '1'; } catch (e) {}

function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { audioCtx = new AC(); } catch (e) { return null; }
  }
  if (audioCtx.state === 'suspended') { audioCtx.resume().catch(() => {}); }
  return audioCtx;
}

function tone(freq, dur, type, vol, delay, slideTo) {
  const ac = audioCtx;
  if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type || 'square';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.03);
}

function noiseBurst(dur, vol) {
  const ac = audioCtx;
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const g = ac.createGain();
  g.gain.value = vol;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1400;
  src.connect(f); f.connect(g); g.connect(ac.destination);
  src.start();
}

function sfx(name) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  switch (name) {
    case 'hop':
      tone(520 + Math.random() * 90, 0.075, 'square', 0.055, 0, 760);
      break;
    case 'score':
      tone(880, 0.07, 'triangle', 0.06, 0);
      tone(1320, 0.09, 'triangle', 0.05, 0.06);
      break;
    case 'crash':
      noiseBurst(0.42, 0.28);
      tone(180, 0.32, 'sawtooth', 0.16, 0, 55);
      tone(90, 0.4, 'square', 0.12, 0.02, 40);
      break;
    case 'click':
      tone(660, 0.05, 'square', 0.05, 0, 880);
      break;
    case 'start':
      tone(523, 0.09, 'square', 0.07, 0);
      tone(659, 0.09, 'square', 0.07, 0.09);
      tone(880, 0.14, 'square', 0.07, 0.18);
      break;
    case 'pause':
      tone(440, 0.08, 'triangle', 0.06, 0);
      tone(330, 0.1, 'triangle', 0.05, 0.07);
      break;
  }
}

function updateSoundIcon() {
  soundBtn.innerHTML = muted
    ? '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3l2.6-2.6-1.4-1.4L15.1 10.6 12.5 8l-1.4 1.4 2.6 2.6-2.6 2.6 1.4 1.4 2.6-2.6 2.6 2.6 1.4-1.4z"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4zm12 3a4 4 0 0 0-2-3.46v6.92A4 4 0 0 0 16 12zm-2-7.7v2.06a6 6 0 0 1 0 11.28v2.06A8 8 0 0 0 14 4.3z"/></svg>';
}
updateSoundIcon();

/* =========================================================
   GAME STATE
   ========================================================= */
let mode = 'menu';           // 'menu' | 'playing' | 'paused' | 'over'
let camRow = 0;
let shake = 0;
let animTime = 0;
let score = 0;
let best = 0;
try { best = parseInt(localStorage.getItem('crossyCluckBest') || '0', 10) || 0; } catch (e) { best = 0; }
 window.px?.score(best);

const world = {
  rows: new Map(),
  nextGenRow: 0,
  maxRow: 0
};

const player = {
  row: 0, col: 4,
  x: 4.5, y: 0,
  fromRow: 0, fromCol: 4,
  t: 0, moving: false,
  queued: null,
  facing: 1
};

const particles = [];

/* =========================================================
   VEHICLE DEFINITIONS
   ========================================================= */
const VEHICLE_SPECS = {
  car: {
    wMin: 1.25, wMax: 1.62, h: 0.72, mult: 1.0,
    colors: ['#e8503a', '#3d7fd6', '#f0b429', '#38b48b', '#a463d6', '#ef7d3a', '#e0483f', '#2fa3c9']
  },
  van: {
    wMin: 1.72, wMax: 2.05, h: 0.78, mult: 0.88,
    colors: ['#eceadf', '#5a6b8c', '#d94f6a', '#6fb3c9', '#c9a24a']
  },
  truck: {
    wMin: 2.42, wMax: 3.10, h: 0.86, mult: 0.70,
    colors: ['#8a8f9c', '#c94f2e', '#3e6b4a', '#4a6b9c', '#b8863a']
  }
};

/* =========================================================
   RESIZE
   ========================================================= */
function resize() {
  const rect = canvas.getBoundingClientRect();
  W = Math.max(1, rect.width);
  H = Math.max(1, rect.height);
  DPR = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  let t = Math.min(W / 9, H / 11);
  t = clamp(t, 26, 78);
  const c = Math.max(6, Math.round(W / t));
  tile = W / c;
  cols = c;

  if (player.col > cols - 1) {
    player.col = cols - 1;
    if (!player.moving) { player.x = player.col + 0.5; player.fromCol = player.col; }
    else { player.fromCol = Math.min(player.fromCol, cols - 1); }
  }
  if (player.col < 0) { player.col = 0; player.x = 0.5; }
}

/* =========================================================
   WORLD GENERATION  (retuned for a gentle start)
   ========================================================= */
function difficulty() {
  const t = clamp(world.maxRow / 130, 0, 1);
  return t * t * (3 - 2 * t);
}

function ensureRowsGenerated(upto) {
  let guard = 0;
  while (world.nextGenRow <= upto && guard++ < 200) generateSection();
}

function generateSection() {
  const start = world.nextGenRow;
  const diff = difficulty();

  let type;
  if (start <= 4) type = 'grass';
  else {
    const grassChance = 0.52 - diff * 0.22;
    type = Math.random() < grassChance ? 'grass' : 'road';
  }

  let len;
  if (type === 'grass') {
    len = 1 + ((Math.random() * 3) | 0);
    if (Math.random() < 0.14) len += 1;
    len = Math.min(len, 4);
  } else {
    len = 1 + (Math.random() < 0.35 + diff * 0.35 ? 1 : 0);
    if (Math.random() < 0.15 + diff * 0.45) len += 1;
    if (Math.random() < 0.02 + diff * 0.25) len += 1;
    len = clamp(len, 1, 4);
  }

  if (type === 'grass') {
    for (let i = 0; i < len; i++) {
      const r = start + i;
      world.rows.set(r, { index: r, type: 'grass', seed: Math.random() * 999 });
    }
  } else {
    let prevDir = Math.random() < 0.5 ? 1 : -1;
    for (let i = 0; i < len; i++) {
      const r = start + i;
      const dir = Math.random() < 0.45 ? -prevDir : prevDir;
      prevDir = dir;
      world.rows.set(r, makeRoadRow(r, dir, diff));
    }
  }

  world.nextGenRow = start + len;
}

function makeRoadRow(index, dir, diff) {
  const roll = Math.random();
  let kind = 'car';
  if (roll > 0.90) kind = 'truck';
  else if (roll > 0.68) kind = 'van';

  const spec = VEHICLE_SPECS[kind];
  const baseSpeed = 1.4 + Math.random() * 0.9 + diff * 2.6;

  const row = {
    index,
    type: 'road',
    dir,
    kind,
    speed: baseSpeed * spec.mult,
    gapMin: 2.6 - diff * 1.0,
    gapMax: 5.5 - diff * 2.8,
    vehicles: [],
    spawnTimer: 0.35,
    seed: Math.random() * 999
  };
  fillLane(row);
  return row;
}

function fillLane(row) {
  const spec = VEHICLE_SPECS[row.kind];
  let x = -2 - Math.random() * 1.5;
  const limit = cols + 2 + Math.random() * 1.5;
  let guard = 0;
  while (x < limit && guard++ < 40) {
    const w = spec.wMin + Math.random() * (spec.wMax - spec.wMin);
    row.vehicles.push({
      x,
      w,
      h: spec.h,
      kind: row.kind,
      color: pick(spec.colors)
    });
    const gap = row.gapMin + Math.random() * (row.gapMax - row.gapMin);
    x += w + gap;
  }
  row.spawnTimer = 0.4;
}

function spawnVehicle(row) {
  const spec = VEHICLE_SPECS[row.kind];
  const w = spec.wMin + Math.random() * (spec.wMax - spec.wMin);
  const v = {
    x: row.dir > 0 ? -w - 0.1 : cols + 0.1,
    w,
    h: spec.h,
    kind: row.kind,
    color: pick(spec.colors)
  };
  row.vehicles.push(v);
  return v;
}

function canSpawn(row) {
  const vs = row.vehicles;
  if (vs.length === 0) return true;
  if (row.dir > 0) {
    let minX = Infinity;
    for (let i = 0; i < vs.length; i++) if (vs[i].x < minX) minX = vs[i].x;
    return minX >= 0;
  } else {
    let maxR = -Infinity;
    for (let i = 0; i < vs.length; i++) {
      const r = vs[i].x + vs[i].w;
      if (r > maxR) maxR = r;
    }
    return maxR <= cols;
  }
}

function updateLane(row, dt) {
  const vs = row.vehicles;
  const sp = row.speed;
  const dir = row.dir;

  for (let i = vs.length - 1; i >= 0; i--) {
    const v = vs[i];
    v.x += dir * sp * dt;
    if (dir > 0 ? v.x > cols + 1.6 : v.x + v.w < -1.6) vs.splice(i, 1);
  }

  row.spawnTimer -= dt;
  if (row.spawnTimer <= 0) {
    if (canSpawn(row)) {
      const v = spawnVehicle(row);
      const gap = row.gapMin + Math.random() * (row.gapMax - row.gapMin);
      row.spawnTimer = (v.w + gap) / sp;
    } else {
      row.spawnTimer = 0.12;
    }
  }
}

function cullRows() {
  const limit = Math.min(player.row, camRow) - 34;
  for (const key of world.rows.keys()) {
    if (key < limit) world.rows.delete(key);
  }
}

/* =========================================================
   PARTICLES
   ========================================================= */
function addParticle(x, y, vx, vy, life, color, size, grav, shape) {
  if (particles.length > 220) particles.shift();
  particles.push({ x, y, vx, vy, life, max: life, color, size, grav, shape: shape || 'dot' });
}

function spawnDust() {
  for (let i = 0; i < 4; i++) {
    addParticle(
      player.x + (Math.random() - 0.5) * 0.4,
      player.y + 0.22,
      (Math.random() - 0.5) * 2.2,
      0.6 + Math.random() * 1.4,
      0.32 + Math.random() * 0.2,
      'rgba(230,235,220,0.9)',
      2 + Math.random() * 2.5,
      2.5,
      'dot'
    );
  }
}

function spawnLandDust() {
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * TAU + Math.random() * 0.4;
    addParticle(
      player.x + Math.cos(ang) * 0.15,
      player.y + 0.24,
      Math.cos(ang) * (0.9 + Math.random() * 0.7),
      0.35 + Math.random() * 0.4,
      0.28 + Math.random() * 0.14,
      'rgba(230,235,220,0.85)',
      2 + Math.random() * 2,
      3,
      'dot'
    );
  }
}

function spawnFeathers() {
  const colors = ['#ffffff', '#ffe9a8', '#ff6b4a', '#ffd35c', '#e8e8ec'];
  for (let i = 0; i < 26; i++) {
    const ang = Math.random() * TAU;
    const spd = 1.5 + Math.random() * 5.5;
    addParticle(
      player.x,
      player.y - 0.1,
      Math.cos(ang) * spd,
      Math.sin(ang) * spd - 1.5,
      0.7 + Math.random() * 0.7,
      pick(colors),
      3 + Math.random() * 4,
      7.5,
      'feather'
    );
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= p.grav * dt;
    p.vx *= (1 - 1.6 * dt);
  }
}

/* =========================================================
   PLAYER
   ========================================================= */
function tryMove(dx, dy) {
  if (mode !== 'playing') return;

  if (player.moving) {
    if (!player.queued) player.queued = { dx, dy };
    return;
  }

  const nr = player.row + dy;
  const nc = player.col + dx;

  if (nr < MIN_ROW) return;
  if (nc < 0 || nc >= cols) return;

  if (dx > 0) player.facing = 1;
  else if (dx < 0) player.facing = -1;

  player.fromRow = player.y;
  player.fromCol = player.x - 0.5;
  player.row = nr;
  player.col = nc;
  player.t = 0;
  player.moving = true;
  player.queued = null;

  ensureRowsGenerated(nr + 28);
  sfx('hop');
  spawnDust();
}

function onLanded() {
  if (player.row > world.maxRow) {
    const gained = player.row - world.maxRow;
    world.maxRow = player.row;
    score += gained * 10;
    sfx('score');
    updateHUD();
  }
}

function updatePlayer(dt) {
  if (!player.moving) return;

  player.t += dt / MOVE_TIME;

  if (player.t >= 1) {
    player.t = 1;
    player.moving = false;
    player.x = player.col + 0.5;
    player.y = player.row;
    onLanded();
    spawnLandDust();

    if (player.queued) {
      const q = player.queued;
      player.queued = null;
      if (mode === 'playing') tryMove(q.dx, q.dy);
    }
  } else {
    const e = 1 - (1 - player.t) * (1 - player.t);
    player.x = lerp(player.fromCol + 0.5, player.col + 0.5, e);
    player.y = lerp(player.fromRow, player.row, e);
  }
}

/* ---- Collision fix: check the row above + below (not just floor(py)) ---- */
function checkCollision() {
  const px = player.x;
  const py = player.y;
  const hw = 0.30;
  const hh = 0.32;

  const r0 = Math.floor(py) - 1;
  const r1 = Math.floor(py) + 1;

  for (let r = r0; r <= r1; r++) {
    const row = world.rows.get(r);
    if (!row || row.type !== 'road') continue;

    for (let i = 0; i < row.vehicles.length; i++) {
      const v = row.vehicles[i];
      const vTop = r - v.h * 0.5 + 0.055;
      const vBot = r + v.h * 0.5 - 0.055;
      if (py + hh <= vTop || py - hh >= vBot) continue;
      if (px + hw > v.x + 0.05 && px - hw < v.x + v.w - 0.05) {
        die();
        return;
      }
    }
  }
}

/* =========================================================
   CAMERA / WORLD UPDATE
   ========================================================= */
function updateCamera(dt) {
  const k = 1 - Math.exp(-dt * 11);
  camRow += (player.y - camRow) * k;
}

function updateWorld(dt) {
  const rMin = Math.floor(camRow - 0.35 * H / tile) - 2;
  const rMax = Math.ceil(camRow + 0.95 * H / tile) + 2;

  ensureRowsGenerated(Math.max(player.row + 28, rMax + 10));

  for (let r = rMin; r <= rMax; r++) {
    const row = world.rows.get(r);
    if (row && row.type === 'road') updateLane(row, dt);
  }

  cullRows();
}

/* =========================================================
   DRAWING — WORLD
   ========================================================= */
function rowToScreenY(row) {
  return H * 0.80 - (row - camRow) * tile;
}

function drawGrassRow(r, top) {
  for (let c = 0; c < cols; c++) {
    const x = c * tile;
    const h = hash2(c, r);

    ctx.fillStyle = ((c + r) & 1) ? '#63c04a' : '#58b340';
    ctx.fillRect(x, top, tile + 1, tile + 1);

    if (h > 0.30) {
      const bx = x + tile * (0.15 + h * 0.6);
      const by = top + tile * (0.25 + h * 0.45);
      ctx.fillStyle = 'rgba(255,255,255,0.11)';
      ctx.fillRect(bx, by, Math.max(1.5, tile * 0.055), Math.max(3, tile * 0.15));
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      ctx.fillRect(bx + tile * 0.13, by + tile * 0.06, Math.max(1.5, tile * 0.05), Math.max(2.5, tile * 0.12));
    }
    if (h < 0.09) {
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      const fx = x + tile * 0.55;
      const fy = top + tile * 0.62;
      const fr = Math.max(2, tile * 0.065);
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, TAU);
      ctx.arc(fx + fr * 1.4, fy, fr * 0.8, 0, TAU);
      ctx.arc(fx - fr * 1.4, fy, fr * 0.8, 0, TAU);
      ctx.fill();
    }
  }
}

function drawLaneDashes(y, seed) {
  const dash = tile * 0.42;
  const period = dash * 2.05;
  const off = ((seed * 0.37) % 1) * period;
  const h = Math.max(3, tile * 0.075);
  ctx.fillStyle = 'rgba(245,240,205,0.5)';
  for (let x = -period + off; x < W + period; x += period) {
    ctx.fillRect(x, y - h / 2, dash, h);
  }
}

function drawRoadRow(r, top) {
  ctx.fillStyle = '#3b414d';
  ctx.fillRect(0, top, W, tile + 1);

  const th = hash2(r, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  ctx.fillRect(0, top + tile * (0.2 + th * 0.5), W, Math.max(1, tile * 0.05));

  const above = world.rows.get(r + 1);
  const below = world.rows.get(r - 1);
  const aboveRoad = above && above.type === 'road';
  const belowRoad = below && below.type === 'road';

  if (aboveRoad) drawLaneDashes(top, r + 0.5);

  const curb = Math.max(2, tile * 0.07);
  if (!aboveRoad) {
    ctx.fillStyle = '#d9dde3';
    ctx.fillRect(0, top, W, curb);
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    ctx.fillRect(0, top + curb, W, Math.max(1, curb * 0.45));
  }
  if (!belowRoad) {
    ctx.fillStyle = '#d9dde3';
    ctx.fillRect(0, top + tile - curb, W, curb);
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    ctx.fillRect(0, top + tile - curb * 1.45, W, Math.max(1, curb * 0.45));
  }
}

/* =========================================================
   DRAWING — VEHICLES
   ========================================================= */
function drawVehicleBody(v, w, h) {
  const col = v.color;
  const dark = shade(col, -0.32);
  const light = shade(col, 0.20);
  const rad = Math.min(h * 0.32, 9);

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.46, w * 0.46, h * 0.18, 0, 0, TAU);
  ctx.fill();

  if (v.kind === 'truck') {
    ctx.fillStyle = shade(col, -0.10);
    roundRect(ctx, -w / 2, -h / 2, w * 0.63, h, rad);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, -w / 2 + 2, -h / 2 + 2, w * 0.63 - 4, h * 0.30, rad * 0.6);
    ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let i = 1; i < 4; i++) {
      ctx.fillRect(-w / 2 + (w * 0.63) * i / 4, -h / 2 + 3, Math.max(1.5, w * 0.012), h - 6);
    }

    ctx.fillStyle = col;
    roundRect(ctx, -w / 2 + w * 0.60, -h * 0.46, w * 0.40, h * 0.92, rad);
    ctx.fill();

    ctx.fillStyle = '#2b3d52';
    roundRect(ctx, -w / 2 + w * 0.755, -h * 0.30, w * 0.125, h * 0.60, 3);
    ctx.fill();
  } else {
    ctx.fillStyle = col;
    roundRect(ctx, -w / 2, -h / 2, w, h, rad);
    ctx.fill();

    ctx.fillStyle = light;
    roundRect(ctx, -w / 2 + 2, -h / 2 + 2, w - 4, h * 0.26, rad * 0.7);
    ctx.fill();

    ctx.fillStyle = dark;
    roundRect(ctx, -w * 0.30, -h * 0.34, w * 0.52, h * 0.68, rad * 0.7);
    ctx.fill();

    ctx.fillStyle = '#2b3d52';
    roundRect(ctx, w * 0.21, -h * 0.29, w * 0.125, h * 0.58, 2);
    ctx.fill();
    roundRect(ctx, -w * 0.40, -h * 0.27, w * 0.095, h * 0.54, 2);
    ctx.fill();
  }

  ctx.fillStyle = '#ffeaa6';
  roundRect(ctx, w / 2 - 5, -h * 0.40, 5, h * 0.20, 2);
  ctx.fill();
  roundRect(ctx, w / 2 - 5, h * 0.20, 5, h * 0.20, 2);
  ctx.fill();

  ctx.fillStyle = '#e34a4a';
  roundRect(ctx, -w / 2 + 1, -h * 0.38, 4, h * 0.16, 2);
  ctx.fill();
  roundRect(ctx, -w / 2 + 1, h * 0.22, 4, h * 0.16, 2);
  ctx.fill();
}

/* =========================================================
   HOP ANIMATION — pose curve
   ========================================================= */
function getHopPose(t) {
  const arc     = Math.sin(t * Math.PI);           // 0 → 1 → 0
  const bodyArc = Math.pow(arc, 0.85);

  const bob      = bodyArc;
  const stretch  = 1 + (arc - 0.5) * 0.30;
  const lean     = -Math.sin(t * Math.PI * 2) * 0.06;
  const legTuck  = bodyArc;
  const wingFlap = Math.sin(t * Math.PI * 3) * arc;
  const headBob  = Math.sin((t - 0.08) * Math.PI) * 1.6;

  let landSquash = 0;
  if (t > 0.82) {
    const lt = (t - 0.82) / 0.18;
    landSquash = Math.sin(Math.min(lt, 1) * Math.PI * 0.5) * 0.15;
  }

  const shadowScale = 1 - arc * 0.50;
  const shadowAlpha = 0.24 * (1 - arc * 0.55);

  return { arc, bob, stretch, lean, legTuck, wingFlap,
           headBob, landSquash, shadowScale, shadowAlpha };
}

/* =========================================================
   DRAWING — CHICKEN
   ========================================================= */
function drawChickenArt(pose) {
  const legTuck  = pose.legTuck  || 0;
  const wingFlap = pose.wingFlap || 0;
  const headBob  = pose.headBob  || 0;
  const lean     = pose.lean     || 0;

  // Legs — tuck upward in the air
  const footY     = -4 * legTuck;
  const legSpread = 1 + legTuck * 0.4;
  const lx = -4 - 2 * legSpread;
  const rx =  5 + 2 * legSpread;

  ctx.strokeStyle = '#e8952f';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -10); ctx.lineTo(lx, footY);
  ctx.moveTo( 5, -10); ctx.lineTo(rx, footY);
  ctx.moveTo(lx - 3, footY); ctx.lineTo(lx, footY);
  ctx.moveTo(rx, footY);     ctx.lineTo(rx + 3, footY);
  ctx.stroke();

  // Body + tail + head — lean as one block
  ctx.save();
  ctx.rotate(lean * 0.6);

  const tw = Math.sin(animTime * 6) * 1.5;
  ctx.fillStyle = '#f2f2f6';
  ctx.beginPath();
  ctx.moveTo(-13, -30); ctx.lineTo(-27, -40 + tw); ctx.lineTo(-23, -25);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-13, -25); ctx.lineTo(-28 + tw, -30); ctx.lineTo(-23, -17);
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-1, -22, 17, 15, -0.08, 0, TAU);
  ctx.fill();

  // Wing — flaps with wingFlap
  ctx.save();
  ctx.translate(-4, -20);
  ctx.rotate(-0.25 + wingFlap * 0.85);
  ctx.fillStyle = '#e4e6ee';
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 8, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#cfd2dd';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Head — bobs with headBob
  const headY = -37 + headBob;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(8, headY, 11.5, 0, TAU);
  ctx.fill();

  ctx.fillStyle = '#e8384f';
  ctx.beginPath();
  ctx.arc(2,  headY - 9,    3.6, 0, TAU);
  ctx.arc(7.5, headY - 11.5, 4.2, 0, TAU);
  ctx.arc(13, headY - 9,    3.4, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(15, headY + 8, 3.2, 4.2, 0.2, 0, TAU);
  ctx.fill();

  ctx.fillStyle = '#f5a623';
  ctx.beginPath();
  ctx.moveTo(17, headY - 2); ctx.lineTo(27, headY + 1.5); ctx.lineTo(17, headY + 5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d98a12';
  ctx.beginPath();
  ctx.moveTo(17, headY + 1.5); ctx.lineTo(25.5, headY + 1.5); ctx.lineTo(17, headY + 5);
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#20222c';
  ctx.beginPath(); ctx.arc(12, headY - 3, 2.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(12.8, headY - 3.9, 0.9, 0, TAU); ctx.fill();

  ctx.restore();
}

function drawPlayer() {
  const cx = player.x * tile;
  const cy = rowToScreenY(player.y);

  let pose;
  if (player.moving) {
    pose = getHopPose(player.t);
  } else {
    const breath = Math.sin(animTime * 2.8);
    pose = {
      arc: 0,
      bob: breath * 0.02,
      stretch: 1 + breath * 0.018,
      lean: 0,
      legTuck: 0,
      wingFlap: breath * 0.15,
      headBob: Math.sin(animTime * 2.8 + 0.4) * 1.2,
      landSquash: 0,
      shadowScale: 1,
      shadowAlpha: 0.24
    };
  }

  // Ground shadow — anchored to the row, shrinks in air
  ctx.save();
  ctx.globalAlpha = pose.shadowAlpha;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(cx, cy + tile * 0.26,
              tile * 0.24 * pose.shadowScale,
              tile * 0.09 * pose.shadowScale,
              0, 0, TAU);
  ctx.fill();
  ctx.restore();

  const bob      = pose.bob * tile * 0.20;
  const stretchY = pose.stretch * (1 - pose.landSquash);
  const stretchX = (1 + (1 - pose.stretch) * 0.5) * (1 + pose.landSquash);

  const s = tile / 68;
  ctx.save();
  ctx.translate(cx, cy + tile * 0.22 - bob);
  ctx.scale(s * player.facing * stretchX, s * stretchY);
  drawChickenArt(pose);
  ctx.restore();
}

/* =========================================================
   DRAWING — PARTICLES
   ========================================================= */
function drawParticles() {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const t = p.life / p.max;
    const sx = p.x * tile;
    const sy = rowToScreenY(p.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, t * 1.4));
    ctx.fillStyle = p.color;

    if (p.shape === 'feather') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate((1 - t) * 6 + p.x);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.55, p.size * 1.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * t, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/* =========================================================
   RENDER
   ========================================================= */
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#1b2029';
  ctx.fillRect(0, 0, W, H);

  const shx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  const shy = shake > 0 ? (Math.random() - 0.5) * shake : 0;

  ctx.save();
  ctx.translate(shx, shy);

  const rMin = Math.floor(camRow - 0.25 * H / tile) - 1;
  const rMax = Math.ceil(camRow + 0.85 * H / tile) + 1;

  for (let r = rMin; r <= rMax; r++) {
    const row = world.rows.get(r);
    if (!row) continue;
    const top = rowToScreenY(r) - tile / 2;
    if (row.type === 'grass') drawGrassRow(r, top);
    else drawRoadRow(r, top);
  }

  for (let r = rMin; r <= rMax; r++) {
    const row = world.rows.get(r);
    if (!row || row.type !== 'road') continue;
    const cy = rowToScreenY(r);
    const vs = row.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      const w = v.w * tile;
      const h = v.h * tile;
      const vx = v.x * tile;
      if (vx > W + tile || vx + w < -tile) continue;
      ctx.save();
      ctx.translate(vx + w / 2, cy);
      if (row.dir < 0) ctx.scale(-1, 1);
      drawVehicleBody(v, w, h);
      ctx.restore();
    }
  }

  drawPlayer();
  drawParticles();

  ctx.restore();
}

/* =========================================================
   GAME FLOW
   ========================================================= */
function updateHUD() {
  scoreEl.textContent = String(score);
  distEl.textContent = world.maxRow + ' m';
  bestEl.textContent = String(best);
}

function setMode(m) {
  mode = m;
  menuOverlay.classList.toggle('show', m === 'menu');
  pauseOverlay.classList.toggle('show', m === 'paused');
  overOverlay.classList.toggle('show', m === 'over');
  hud.classList.toggle('show', m === 'playing' || m === 'paused');
  dpad.classList.toggle('show', m === 'playing' && isTouch);
}

function resetGame() {
  if (score > best) { best = score; try { localStorage.setItem('crossyCluckBest', String(best)); } catch (e) {} }
  world.rows.clear();
  world.maxRow = 0;
  score = 0;

  for (let r = START_GRASS_LOW; r <= 5; r++) {
    world.rows.set(r, { index: r, type: 'grass', seed: Math.random() * 999 });
  }
  world.nextGenRow = 6;

  player.row = 0;
  player.col = Math.floor(cols / 2);
  player.x = player.col + 0.5;
  player.y = 0;
  player.fromRow = 0;
  player.fromCol = player.col;
  player.t = 0;
  player.moving = false;
  player.queued = null;
  player.facing = 1;

  camRow = 0;
  shake = 0;
  particles.length = 0;

  ensureRowsGenerated(24);
  updateHUD();
}

function startGame() {
  ensureAudio();
  resetGame();
  setMode('playing');
  sfx('start');
}

function pauseGame() {
  if (mode !== 'playing') return;
  setMode('paused');
  sfx('pause');
}

function resumeGame() {
  if (mode !== 'paused') return;
  setMode('playing');
  sfx('click');
}

function goMenu() {
  resetGame();
  setMode('menu');
  menuBestEl.textContent = String(best);
  sfx('click');
}

function die() {
  if (mode !== 'playing') return;
  setMode('over'); window.px?.score(score);
  shake = 20;
  spawnFeathers();
  sfx('crash');

  let isNew = false;
  if (score > best) {
    best = score;
    isNew = true;
    try { localStorage.setItem('crossyCluckBest', String(best)); } catch (e) {}
  }
  bestEl.textContent = String(best);
  menuBestEl.textContent = String(best);

  finalScoreEl.textContent = String(score);
  finalDistEl.textContent = world.maxRow + ' m';
  finalBestEl.textContent = String(best);
  newBestEl.classList.toggle('show', isNew);
}

/* =========================================================
   MAIN LOOP
   ========================================================= */
let lastTime = 0;

function update(dt) {
  animTime += dt;
  updateParticles(dt);
  if (shake > 0) shake = Math.max(0, shake - dt * 55);

  if (mode === 'playing') {
    updatePlayer(dt);
    updateCamera(dt);
    updateWorld(dt);
    checkCollision();
  } else if (mode === 'menu') {
    updateCamera(dt);
    updateWorld(dt);
  }
}

function loop(now) {
  requestAnimationFrame(loop);
  if (!lastTime) lastTime = now;
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 0.05);

  update(dt);
  render();
}

/* =========================================================
   INPUT
   ========================================================= */
let isTouch = false;
if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) isTouch = true;

function markTouch() {
  if (!isTouch) {
    isTouch = true;
    if (mode === 'playing') dpad.classList.add('show');
  }
}

window.addEventListener('keydown', (e) => {
  const k = e.key;

  if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight' || k === ' ') {
    e.preventDefault();
  }

  if (mode === 'menu') {
    if (k === 'Enter' || k === ' ') { e.preventDefault(); startGame(); }
    return;
  }
  if (mode === 'over') {
    if (k === 'Enter' || k === ' ') { e.preventDefault(); startGame(); }
    if (k === 'Escape') { goMenu(); }
    return;
  }
  if (mode === 'paused') {
    if (k === 'Escape' || k === 'p' || k === 'P') { resumeGame(); }
    return;
  }

  if (k === 'Escape' || k === 'p' || k === 'P') { pauseGame(); return; }

  if (e.repeat) return;

  if (k === 'ArrowUp' || k === 'w' || k === 'W') tryMove(0, 1);
  else if (k === 'ArrowDown' || k === 's' || k === 'S') tryMove(0, -1);
  else if (k === 'ArrowLeft' || k === 'a' || k === 'A') tryMove(-1, 0);
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') tryMove(1, 0);
});

/* ---- Swipe ---- */
let touchStart = null;
canvas.addEventListener('touchstart', (e) => {
  markTouch();
  if (e.touches.length !== 1) { touchStart = null; return; }
  const t = e.touches[0];
  touchStart = { x: t.clientX, y: t.clientY, t: performance.now() };
}, { passive: true });

canvas.addEventListener('touchmove', (e) => {
  if (e.cancelable) e.preventDefault();
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
  if (!touchStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  touchStart = null;

  if (Math.max(adx, ady) < 22) return;
  if (adx > ady) tryMove(dx > 0 ? 1 : -1, 0);
  else tryMove(0, dy > 0 ? -1 : 1);
}, { passive: true });

canvas.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });

/* ---- D-Pad ---- */
dpad.querySelectorAll('button[data-dir]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    markTouch();
    const d = btn.dataset.dir;
    if (d === 'up') tryMove(0, 1);
    else if (d === 'down') tryMove(0, -1);
    else if (d === 'left') tryMove(-1, 0);
    else if (d === 'right') tryMove(1, 0);
  });
});

/* ---- Buttons ---- */
document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('againBtn').addEventListener('click', startGame);
document.getElementById('menuBtn').addEventListener('click', goMenu);
document.getElementById('resumeBtn').addEventListener('click', resumeGame);
document.getElementById('restartBtn').addEventListener('click', () => { sfx('click'); startGame(); });
document.getElementById('quitBtn').addEventListener('click', goMenu);

pauseBtn.addEventListener('click', () => {
  if (mode === 'playing') pauseGame();
  else if (mode === 'paused') resumeGame();
});

soundBtn.addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem('crossyCluckMuted', muted ? '1' : '0'); } catch (e) {}
  updateSoundIcon();
  if (!muted) { ensureAudio(); sfx('click'); }
});

/* ---- Lifecycle ---- */
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') pauseGame();
});

window.addEventListener('blur', () => {
  if (mode === 'playing') pauseGame();
});

/* =========================================================
   BOOT
   ========================================================= */
resize();
resetGame();
menuBestEl.textContent = String(best);
bestEl.textContent = String(best);
setMode('menu');
requestAnimationFrame(loop);

// Closing the game mid-run must not lose a record.
window.addEventListener('pagehide', () => { if (score > best) { best = score; try { localStorage.setItem('crossyCluckBest', String(best)); } catch (e) {} } });
})();
