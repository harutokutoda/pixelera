(() => {
'use strict';

/* ══════════════════════════════════════════════════════════════
   WORLD CONSTANTS  (logical units — 600 × 200, drawn at `scale`)
   ══════════════════════════════════════════════════════════════ */
const W = 600, H = 200;
const GROUND_Y = 160;
const DINO_X   = 58;
const DINO_W   = 40, DINO_H = 48;
const DINO_TOP = GROUND_Y - DINO_H;      // 112

/* Physics */
const GRAVITY = 2900;                     // px/s²
const JUMP_V  = -760;                     // px/s
const AIR_T   = 2 * Math.abs(JUMP_V) / GRAVITY;   // ≈ 0.524 s of airtime

/* Speed */
const SPEED_MIN  = 420;
const SPEED_MAX  = 900;
const SPEED_GAIN = 7.5;

/* Scoring */
const SCORE_RATE = 0.025;   // score per px travelled
const BM_BLOCK   = 1000;    // Immortal Mode / Blood Moon block length

/* Gap safety margin (logical px) after landing before the next obstacle */
const GAP_PAD = 84;

/* ══════════════════════════════════════════════════════════════
   PIXEL SPRITES  ('#' = filled)
   ══════════════════════════════════════════════════════════════ */
const DINO_RUN_A = [
'............########',
'...........#########',
'...........##.######',
'...........#########',
'...........#########',
'...........#####....',
'...........########.',
'...........#########',
'...........########.',
'...........#####....',
'#..........#####....',
'#.........######....',
'##........#######...',
'###......########...',
'####....#########...',
'#####..##########...',
'##################..',
'.#################..',
'..###############...',
'...#########.####...',
'....####....####....',
'....###.....####....',
'....###.....###.....',
'...####.....####....',
];

const DINO_RUN_B = DINO_RUN_A.slice(0, 19).concat([
'...#########.####...',
'....####....####....',
'...####.....####....',
'...###......####....',
'..####.......###....',
]);

const DINO_JUMP = DINO_RUN_A.slice(0, 19).concat([
'...#########.####...',
'....####....####....',
'...####....#####....',
'...###......####....',
'..####.......##.....',
]);

const CACTUS_TALL = [
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'##...###.....',
'##...###.....',
'##...###..##.',
'##...###..##.',
'###..###..##.',
'..##########.',
'...########..',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
];

const CACTUS_SHORT = [
'.....###.....',
'.....###.....',
'.....###.....',
'##...###.....',
'##...###..##.',
'###..###..##.',
'..##########.',
'...########..',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
'.....###.....',
];

const CLOUD = [
'.....######.....',
'...##########...',
'..############..',
'################',
'################',
'.##############.',
];

/* ══════════════════════════════════════════════════════════════
   PALETTES
   ══════════════════════════════════════════════════════════════ */
const PAL = {
  day: {
    sky:    [247, 247, 247],
    ground: [ 90,  90,  90],
    dino:   [ 83,  83,  83],
    cloud:  [201, 201, 201],
    moon:   [230, 230, 230],
    text:   [ 83,  83,  83],
  },
  night: {
    sky:    [ 20,  26,  38],
    ground: [185, 198, 214],
    dino:   [233, 238, 246],
    cloud:  [ 47,  55,  70],
    moon:   [242, 246, 251],
    text:   [233, 238, 246],
  },
  blood: {
    sky:    [ 24,   6,   6],
    ground: [201, 106, 106],
    dino:   [240, 184, 184],
    cloud:  [ 56,  16,  15],
    moon:   [255,  59,  59],
    text:   [255, 154, 154],
  },
};

const css  = c => `rgb(${c[0]|0},${c[1]|0},${c[2]|0})`;
const rgba = (c, a) => `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;

function mixPal(a, b, t, out) {
  out = out || {};
  for (const key in a) {
    const A = a[key], B = b[key];
    out[key] = [
      A[0] + (B[0] - A[0]) * t,
      A[1] + (B[1] - A[1]) * t,
      A[2] + (B[2] - A[2]) * t,
    ];
  }
  return out;
}

/* ══════════════════════════════════════════════════════════════
   DOM
   ══════════════════════════════════════════════════════════════ */
const canvas   = document.getElementById('game');
const ctx      = canvas.getContext('2d');
const overlay  = document.getElementById('overlay');
const pauseBtn = document.getElementById('pauseBtn');
const finalScoreEl = document.getElementById('finalScore');
const finalBestEl  = document.getElementById('finalBest');

const screens = {
  menu:  document.querySelector('[data-screen="menu"]'),
  pause: document.querySelector('[data-screen="pause"]'),
  over:  document.querySelector('[data-screen="over"]'),
};

/* ══════════════════════════════════════════════════════════════
   STATE
   ══════════════════════════════════════════════════════════════ */
let mode = 'menu';           // 'menu' | 'playing' | 'paused' | 'over'
let scale = 0;               // backing-store multiplier (set in resizeCanvas)

let score = 0, high = 0, speed = SPEED_MIN;
let dino, obstacles, clouds, dust;
let spawnDist = 0, nextGap = 560, lastObstacleW = 0;
let block = 0;               // current 1000-pt block
let immortal = false;        // Immortal Mode = odd block (Blood Moon)
let bloodAmt = 0;            // 0..1 eased blood-moon intensity
let grace = 0;               // post-Immortal invulnerability (seconds)
let banner = null;           // { text, t, total }

let shakeT = 0, shakeDur = 0, shakeMag = 0;   // smooth decaying shake
let saveTimer = 0, highDirty = false;

/* high score (with legacy key migration) */
try {
  const v = localStorage.getItem('pixeleraDinoHigh')
         ?? localStorage.getItem('dinoHigh') ?? '0';
  high = parseInt(v, 10) || 0;
} catch (e) { high = 0; }
if (high > 0) sendScore(high); // a record set before Pixelera was installed

// Pixelera progress. Does nothing without Tauri, and never interrupts the game.
function sendScore(value) {
  try {
    const invoke = window.__TAURI__?.core?.invoke;
    if (invoke) invoke('pixelera_score', { score: Math.floor(value) }).catch(() => {});
    if (invoke && value >= 1000) invoke('pixelera_unlock', { id: 'score-1000' }).catch(() => {});
  } catch (e) {}
}

/* ══════════════════════════════════════════════════════════════
   CANVAS SIZING  (crisp at any width, never distorted)
   ══════════════════════════════════════════════════════════════ */
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(1, rect.width || W);
  const dpr  = Math.min(window.devicePixelRatio || 1, 3);
  const next = Math.max(1, Math.min(4, Math.round((cssW * dpr) / W)));

  if (next !== scale) {
    scale = next;
    canvas.width  = W * scale;
    canvas.height = H * scale;
  }
  ctx.imageSmoothingEnabled = false;
}

function scheduleResize() { requestAnimationFrame(resizeCanvas); }

/* ══════════════════════════════════════════════════════════════
   SETUP
   ══════════════════════════════════════════════════════════════ */
function makeClouds() {
  const a = [];
  for (let i = 0; i < 4; i++) {
    a.push({
      x: Math.random() * W,
      y: 16 + Math.random() * 58,
      s: 1 + Math.random() * 0.6,
    });
  }
  return a;
}

function makeDust() {
  const a = [];
  for (let i = 0; i < 26; i++) {
    a.push({
      x: Math.random() * W,
      y: GROUND_Y + 4 + Math.random() * 16,
      w: 2 + ((Math.random() * 9) | 0),
      o: 0.22 + Math.random() * 0.5,
    });
  }
  return a;
}

function resetGame() {
  score = 0;
  speed = SPEED_MIN;
  dino = { y: DINO_TOP, vy: 0, air: false, anim: 0, flash: 0 };
  obstacles = [];
  clouds = makeClouds();
  dust = makeDust();
  spawnDist = 0;
  nextGap = 560;
  lastObstacleW = 0;
  block = 0;
  immortal = false;
  bloodAmt = 0;
  grace = 0;
  banner = null;
  shakeT = shakeDur = shakeMag = 0;
  saveTimer = 0;
  highDirty = false;
}

/* ══════════════════════════════════════════════════════════════
   MODE / SCREEN MANAGEMENT
   ══════════════════════════════════════════════════════════════ */
const SCREEN_FOR = { menu: 'menu', paused: 'pause', over: 'over' };

function openScreen(name) {
  overlay.hidden = false;
  for (const key in screens) screens[key].hidden = (key !== name);
  pauseBtn.hidden = true;

  const panel = screens[name];
  requestAnimationFrame(() => {
    const first = panel.querySelector('.btn');
    if (first) first.focus({ preventScroll: true });
  });
}

function closeScreen() {
  const active = document.activeElement;
  if (active && overlay.contains(active)) active.blur();
  overlay.hidden = true;
  pauseBtn.hidden = false;
}

function setMode(next) {
  mode = next;
  if (next === 'playing') closeScreen();
  else openScreen(SCREEN_FOR[next]);
}

/* ── transitions ─────────────────────────────────────── */
function startGame()   { if (mode !== 'menu' && mode !== 'over') sendScore(score); resetGame(); setMode('playing'); }
function restartGame() { resetGame(); setMode('playing'); }   // R: instant restart
function pauseGame()   { if (mode === 'playing') setMode('paused'); }
function resumeGame()  { if (mode === 'paused')  setMode('playing'); }
function toMenu()      { if (mode !== 'menu' && mode !== 'over') sendScore(score); resetGame(); setMode('menu'); }

function die() {
  addShake(10, 0.7);
  if (score > high) high = Math.floor(score);
  persistHigh();
  sendScore(score);
  finalScoreEl.textContent = pad5(score);
  finalBestEl.textContent  = pad5(high);
  setMode('over');
}

function persistHigh() {
  try { localStorage.setItem('pixeleraDinoHigh', String(high)); } catch (e) {}
}

/* ══════════════════════════════════════════════════════════════
   INPUT
   ══════════════════════════════════════════════════════════════ */
function onJump() {
  if (mode !== 'playing' || dino.air) return;
  dino.vy = JUMP_V;
  dino.air = true;
}

window.addEventListener('keydown', e => {
  const onButton = e.target && e.target.tagName === 'BUTTON';

  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    if (mode === 'playing') pauseGame();
    else if (mode === 'paused') resumeGame();
    return;
  }

  if (e.code === 'KeyR') {           // FIX 1: instant restart
    e.preventDefault();
    restartGame();
    return;
  }

  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    if (onButton) return;            // let the focused button activate
    e.preventDefault();
    onJump();
  }
}, { passive: false });

canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  onJump();
});

pauseBtn.addEventListener('click', pauseGame);

overlay.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  switch (btn.dataset.action) {
    case 'play':    startGame();   break;
    case 'resume':  resumeGame();  break;
    case 'restart': restartGame(); break;
    case 'menu':    toMenu();      break;
  }
});

window.addEventListener('blur', () => { if (mode === 'playing') pauseGame(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') pauseGame();
});

window.addEventListener('resize', scheduleResize);
window.addEventListener('orientationchange', scheduleResize);

/* ══════════════════════════════════════════════════════════════
   SHAKE  (FIX 4 — smooth sinusoidal decay, no random jitter)
   ══════════════════════════════════════════════════════════════ */
function addShake(mag, dur) {
  const current = shakeAmp();
  shakeMag = Math.max(current, mag);
  shakeT = 0;
  shakeDur = dur;
}

function shakeAmp() {
  if (shakeT >= shakeDur) return 0;
  const p = 1 - shakeT / shakeDur;   // 1 → 0
  return shakeMag * p * p;           // ease-out quad
}

/* ══════════════════════════════════════════════════════════════
   SPAWNING  (FIX 3 — speed-aware, physics-derived spacing)
   ══════════════════════════════════════════════════════════════ */
function planGap(lastW) {
  const minGap = speed * AIR_T + lastW + GAP_PAD;
  const extra  = 150 + speed * 0.20;
  return minGap + Math.random() * extra;
}

function spawnObstacle() {
  const tall = Math.random() < 0.55;
  const rows = tall ? CACTUS_TALL : CACTUS_SHORT;

  const fast = (speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN);  // 0..1

  let count = 1;
  if (Math.random() < 0.32 - fast * 0.16) count = 2;
  if (fast < 0.55 && Math.random() < 0.09) count = 3;

  const unitW = 26, ugap = 2;
  const w = count * unitW + (count - 1) * ugap;
  const h = rows.length * 2;

  obstacles.push({
    x: W + 24,
    y: GROUND_Y - h,
    w, h, rows, count, unitW, ugap,
    ghost: false,
  });

  return w;
}

/* ══════════════════════════════════════════════════════════════
   BLOCK CHANGE  (Blood Moon entry / exit polish)
   ══════════════════════════════════════════════════════════════ */
function onBlockChange(b) {
  if (b % 2 === 1) {
    banner = { text: 'B L O O D   M O O N', t: 3.0, total: 3.0 };
    addShake(7, 1.0);
  } else {
    grace = Math.max(grace, 1.6);       // safe landing back into mortality
    banner = null;
  }
}

/* ══════════════════════════════════════════════════════════════
   UPDATE
   ══════════════════════════════════════════════════════════════ */
function updateBackdrop(dt, drift) {
  for (const c of clouds) {
    c.x -= c.s * drift * dt * 0.11;
    if (c.x < -60) {
      c.x = W + 40 + Math.random() * 120;
      c.y = 16 + Math.random() * 58;
      c.s = 1 + Math.random() * 0.6;
    }
  }
  for (const d of dust) {
    d.x -= drift * dt;
    if (d.x < -14) {
      d.x = W + Math.random() * 80;
      d.y = GROUND_Y + 4 + Math.random() * 16;
      d.w = 2 + ((Math.random() * 9) | 0);
      d.o = 0.22 + Math.random() * 0.5;
    }
  }
}

function update(dt) {
  if (mode === 'paused') return;                 // hard freeze

  if (shakeT < shakeDur) shakeT += dt;
  if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }

  const drift = mode === 'playing' ? speed
              : mode === 'menu'    ? SPEED_MIN * 0.35
              : 0;
  updateBackdrop(dt, drift);

  if (mode === 'menu') { dino.anim += dt * 9; return; }
  if (mode !== 'playing') return;

  /* ── difficulty & score ────────────────────────────── */
  speed = Math.min(SPEED_MAX, speed + SPEED_GAIN * dt);
  score += speed * dt * SCORE_RATE;

  /* ── Immortal Mode / Blood Moon block ──────────────── */
  const b = Math.floor(score / BM_BLOCK);
  if (b !== block) { block = b; onBlockChange(b); }
  immortal = (block % 2) === 1;

  const target = immortal ? 1 : 0;
  bloodAmt += (target - bloodAmt) * Math.min(1, dt * 2.4);
  if (Math.abs(bloodAmt - target) < 0.002) bloodAmt = target;

  if (grace > 0) grace = Math.max(0, grace - dt);
  if (dino.flash > 0) dino.flash = Math.max(0, dino.flash - dt);

  /* ── FIX 8: high score updates & saves live ────────── */
  if (score > high) { high = Math.floor(score); highDirty = true; }
  if (highDirty) {
    saveTimer += dt;
    if (saveTimer >= 0.6) { saveTimer = 0; highDirty = false; persistHigh(); }
  }

  /* ── dino physics ──────────────────────────────────── */
  if (dino.air) {
    dino.vy += GRAVITY * dt;
    dino.y  += dino.vy * dt;
    if (dino.y >= DINO_TOP) {
      dino.y = DINO_TOP;
      dino.vy = 0;
      dino.air = false;
    }
  }
  dino.anim += dino.air ? 0 : dt * (11 + speed * 0.006);

  /* ── obstacles ─────────────────────────────────────── */
  const dx = speed * dt;
  for (const o of obstacles) o.x -= dx;
  while (obstacles.length && obstacles[0].x + obstacles[0].w < -30) obstacles.shift();

  /* ── spawning (distance-based) ─────────────────────── */
  spawnDist += dx;
  if (spawnDist >= nextGap) {
    spawnDist = 0;
    lastObstacleW = spawnObstacle();
    nextGap = planGap(lastObstacleW);
  }

  /* ── collision ─────────────────────────────────────── */
  const hx = DINO_X + 9, hy = dino.y + 6, hw = 24, hh = DINO_H - 10;
  const invuln = immortal || grace > 0;

  for (const o of obstacles) {
    if (o.ghost) continue;
    const ox = o.x + 4, oy = o.y + 2, ow = o.w - 8, oh = o.h - 2;
    if (hx < ox + ow && hx + hw > ox && hy < oy + oh && hy + hh > oy) {
      if (invuln) {
        o.ghost = true;                 // phase through, keep running
        dino.flash = 0.4;
        addShake(2.5, 0.22);
      } else {
        die();
        return;
      }
    }
  }
}

/* ══════════════════════════════════════════════════════════════
   DRAW HELPERS
   ══════════════════════════════════════════════════════════════ */
function drawSprite(rows, x, y, px, color) {
  ctx.fillStyle = color;
  const X = Math.round(x), Y = Math.round(y);
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    let c = 0;
    while (c < row.length) {
      if (row.charCodeAt(c) === 35 /* '#' */) {
        let run = 1;
        while (c + run < row.length && row.charCodeAt(c + run) === 35) run++;
        ctx.fillRect(X + c * px, Y + r * px, run * px, px);
        c += run;
      } else {
        c++;
      }
    }
  }
}

function drawMoon(x, y, r, color, glowColor, glowAmt) {
  if (glowAmt > 0.01) {
    const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 3.4);
    g.addColorStop(0, rgba(glowColor, 0.42 * glowAmt));
    g.addColorStop(1, rgba(glowColor, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = css(color);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.28, r * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + r * 0.30, y + r * 0.10, r * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x - r * 0.05, y + r * 0.42, r * 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

const pad5 = n => String(Math.max(0, Math.floor(n))).padStart(5, '0');

/* ══════════════════════════════════════════════════════════════
   RENDER
   ══════════════════════════════════════════════════════════════ */
function render() {
  const b       = Math.floor(score / BM_BLOCK);
  const p       = (score % BM_BLOCK) / BM_BLOCK;
  const isBlood = (b % 2) === 1;

  /* day → night → day sweep inside a normal block */
  const k = isBlood ? 1 : 0.5 - 0.5 * Math.cos(p * Math.PI * 2);

  const base = mixPal(PAL.day, PAL.night, k);
  const P    = mixPal(base, PAL.blood, bloodAmt);

  const moonAlpha = Math.max(k, bloodAmt);
  const moonColor = mixPal({ m: PAL.night.moon }, { m: PAL.blood.moon }, bloodAmt).m;

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = false;

  /* smooth shake */
  const amp = shakeAmp();
  if (amp > 0.05) {
    const t = shakeT * 47;
    ctx.translate(Math.sin(t) * amp, Math.sin(t * 1.63 + 1.1) * amp * 0.68);
  }

  /* sky */
  ctx.fillStyle = css(P.sky);
  ctx.fillRect(-30, -30, W + 60, H + 60);

  /* moon */
  if (moonAlpha > 0.03) {
    drawMoon(468, 46, 15, moonColor, PAL.blood.moon, bloodAmt);
  }

  /* clouds */
  for (const c of clouds) drawSprite(CLOUD, c.x, c.y, 2 * c.s, css(P.cloud));

  /* ground + dust */
  ctx.fillStyle = css(P.ground);
  ctx.fillRect(-30, GROUND_Y, W + 60, 2);
  ctx.save();
  for (const d of dust) {
    ctx.globalAlpha = d.o;
    ctx.fillRect(Math.round(d.x), Math.round(d.y), d.w, 1);
  }
  ctx.restore();

  /* obstacles */
  const groundCol = css(P.ground);
  for (const o of obstacles) {
    ctx.globalAlpha = o.ghost ? 0.28 : 1;
    for (let i = 0; i < o.count; i++) {
      drawSprite(o.rows, o.x + i * (o.unitW + o.ugap), o.y, 2, groundCol);
    }
  }
  ctx.globalAlpha = 1;

  /* dino */
  let rows;
  if (dino.air) rows = DINO_JUMP;
  else rows = (Math.floor(dino.anim) % 2 === 0) ? DINO_RUN_A : DINO_RUN_B;

  drawSprite(rows, DINO_X, dino.y, 2, css(P.dino));

  if (dino.flash > 0) {
    ctx.globalAlpha = Math.min(1, dino.flash * 2.2) * 0.75;
    drawSprite(rows, DINO_X, dino.y, 2, '#ffffff');
    ctx.globalAlpha = 1;
  }

  /* blood-moon vignette */
  if (bloodAmt > 0.01) {
    const vg = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(28,0,0,${0.6 * bloodAmt})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  /* HUD */
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = css(P.text);

  const cur = pad5(score);
  ctx.fillText(cur, W - 14, 13);

  const hiTxt = 'HI ' + pad5(high);
  ctx.globalAlpha = 0.42;
  ctx.fillText(hiTxt, W - 14 - ctx.measureText(cur).width - 18, 13);
  ctx.globalAlpha = 1;

  /* banner (fade in → hold → fade out) */
  if (banner) {
    const elapsed = banner.total - banner.t;
    const a = Math.min(1, elapsed / 0.5, banner.t / 0.7);
    if (a > 0) {
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 19px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = css(PAL.blood.moon);
      ctx.fillText(banner.text, W / 2, 58);
      ctx.globalAlpha = 1;
    }
  }
}

/* ══════════════════════════════════════════════════════════════
   MAIN LOOP  (fixed 60 Hz simulation, rAF rendering)
   ══════════════════════════════════════════════════════════════ */
const STEP = 1 / 60;
let last = performance.now();
let acc = 0;

function loop(now) {
  let delta = (now - last) / 1000;
  last = now;
  if (delta > 0.25) delta = 0.25;          // tab-switch guard
  acc += delta;

  let guard = 0;
  while (acc >= STEP && guard++ < 8) {
    update(STEP);
    acc -= STEP;
  }

  render();
  requestAnimationFrame(loop);
}

/* ══════════════════════════════════════════════════════════════
   BOOT
   ══════════════════════════════════════════════════════════════ */
resizeCanvas();
resetGame();
setMode('menu');
requestAnimationFrame(loop);

})();

