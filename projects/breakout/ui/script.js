(() => {
'use strict';

/* =========================================================
   CONSTANTS
   ========================================================= */
const W = 900;
const H = 640;

const PADDLE_Y      = H - 46;
const PADDLE_H      = 16;
const PADDLE_W      = 120;
const PADDLE_MAX_W  = 240;
const PADDLE_SPEED  = 720;      // px per second (keyboard)
const PADDLE_MARGIN = 5;

const BALL_R      = 8;
const BASE_SPEED  = 400;

const BRICK_COLS = 11;
const BRICK_TOP  = 90;
const BRICK_SIDE = 42;
const BRICK_GAP  = 6;
const BRICK_H    = 26;
const BRICK_W    = (W - BRICK_SIDE * 2 - BRICK_GAP * (BRICK_COLS - 1)) / BRICK_COLS;

// Durability → colour (bright, dark) — retro mint / mustard / coral
const HP_COLORS = {
  1: ['#7ef0c2', '#2a8f6e'],
  2: ['#f7d774', '#b8862a'],
  3: ['#ff9e7d', '#c94f3a'],
};

const POWER_DEFS = {
  expand: { label: 'W', color: '#7ef0c2', text: 'WIDE PADDLE' },
  multi:  { label: 'M', color: '#f7d774', text: 'MULTI BALL'  },
  slow:   { label: 'S', color: '#c4b5fd', text: 'SLOW BALL'   },
  life:   { label: '+', color: '#ffb38a', text: 'EXTRA LIFE'  },
};
const POWER_KEYS = Object.keys(POWER_DEFS);

/* =========================================================
   LEVELS  (0 = empty, 1/2/3 = brick durability)
   ========================================================= */
const LEVELS = [
  [
    '11111111111',
    '11111111111',
    '11111111111',
    '11111111111',
  ],
  [
    '20202020202',
    '02020202020',
    '20202020202',
    '02020202020',
    '20202020202',
  ],
  [
    '00000100000',
    '00001210000',
    '00012321000',
    '00123332100',
    '01233333210',
  ],
  [
    '22222222222',
    '20000000002',
    '20111111102',
    '20100000102',
    '20111111102',
    '20000000002',
    '22222222222',
  ],
  [
    '00003330000',
    '00032223000',
    '00321112300',
    '03211111230',
    '32111111123',
    '03211111230',
    '00321112300',
    '00032223000',
    '00003330000',
  ],
];

/* =========================================================
   DOM
   ========================================================= */
const canvas   = document.getElementById('game');
const ctx      = canvas.getContext('2d');
const overlay  = document.getElementById('overlay');
const ovTitle  = document.getElementById('ovTitle');
const ovText   = document.getElementById('ovText');
const ovBtn    = document.getElementById('ovBtn');
const scoreEl  = document.getElementById('score');
const levelEl  = document.getElementById('level');
const livesEl  = document.getElementById('lives');

canvas.width  = W;
canvas.height = H;

/* =========================================================
   GAME STATE
   ========================================================= */
let gameState = 'menu';   // menu | ready | playing | paused | levelclear | over | win
let pausedFrom = 'playing';

let score      = 0;
let best = 0;
try { best = Number(localStorage.getItem('breakoutBest')) || 0; } catch (e) {}
window.px?.score(best);
let lives      = 3;
let levelIndex = 0;
let ballSpeed  = BASE_SPEED;

let bricks     = [];
let bricksLeft = 0;
let balls      = [];
let powerUps   = [];
let particles  = [];
let floaters   = [];

let paddle = { x: W / 2 - PADDLE_W / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };

let keys         = { left: false, right: false };
let usingPointer = false;
let pointerX     = W / 2;

let levelClearTimer = 0;
let shake = 0;

/* =========================================================
   HELPERS
   ========================================================= */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);

function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y,     x + w, y + h, r);
  c.arcTo(x + w, y + h, x,     y + h, r);
  c.arcTo(x,     y + h, x,     y,     r);
  c.arcTo(x,     y,     x + w, y,     r);
  c.closePath();
}

/* =========================================================
   HUD / OVERLAY
   ========================================================= */
function updateHud() {
  scoreEl.textContent = score;
  if (score > best) { best = score; try { localStorage.setItem('breakoutBest', best); } catch (e) {} }
  document.getElementById('best').textContent = best;
  levelEl.textContent = levelIndex + 1;
  livesEl.textContent = lives > 0 ? '❤'.repeat(lives) : '—';
}

function showOverlay(title, text, btnLabel, action) {
  ovTitle.textContent = title;
  ovText.textContent  = text;
  ovBtn.textContent   = btnLabel;
  overlay.classList.add('visible');
  ovBtn.onclick = () => { hideOverlay(); action(); };
}

function hideOverlay() {
  overlay.classList.remove('visible');
}

/* =========================================================
   LEVEL SETUP
   ========================================================= */
function buildLevel(idx) {
  bricks = [];
  bricksLeft = 0;

  const pattern = LEVELS[idx];
  for (let r = 0; r < pattern.length; r++) {
    const row = pattern[r];
    for (let c = 0; c < BRICK_COLS; c++) {
      const ch = row[c];
      if (!ch || ch === '0' || ch === '.') continue;
      const hp = parseInt(ch, 10);
      if (!hp) continue;

      bricks.push({
        x: BRICK_SIDE + c * (BRICK_W + BRICK_GAP),
        y: BRICK_TOP + r * (BRICK_H + BRICK_GAP),
        w: BRICK_W,
        h: BRICK_H,
        hp,
        maxHp: hp,
        dead: false,
        flash: 0,
      });
      bricksLeft++;
    }
  }
}

function makeBall() {
  return {
    x: paddle.x + paddle.w / 2,
    y: PADDLE_Y - BALL_R - 1,
    vx: 0,
    vy: 0,
    r: BALL_R,
    dead: false,
    trail: [],
  };
}

function loadLevel(idx) {
  levelIndex = idx;
  ballSpeed  = BASE_SPEED + idx * 28;

  buildLevel(idx);

  paddle.w = PADDLE_W;
  paddle.x = W / 2 - paddle.w / 2;

  powerUps = [];
  balls    = [makeBall()];
  gameState = 'ready';

  updateHud();
}

function startGame() {
  score = 0;
  lives = 3;
  particles = [];
  floaters  = [];
  powerUps  = [];
  shake     = 0;
  loadLevel(0);
}

/* =========================================================
   BALL LAUNCH
   ========================================================= */
function launch() {
  if (gameState !== 'ready') return;

  const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
  for (const b of balls) {
    b.vx = Math.cos(angle) * ballSpeed;
    b.vy = Math.sin(angle) * ballSpeed;
  }
  gameState = 'playing';
}

/* =========================================================
   EFFECTS
   ========================================================= */
function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 230;
    const life = 0.45 + Math.random() * 0.45;
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 60,
      life,
      max: life,
      size: 2 + Math.random() * 4,
      color,
    });
  }
}

function addFloater(x, y, text, color) {
  floaters.push({ x, y, text, color, life: 1.3, max: 1.3 });
}

/* =========================================================
   BRICKS
   ========================================================= */
function damageBrick(brick) {
  const color = HP_COLORS[clamp(brick.hp, 1, 3)][0];

  brick.hp--;
  brick.flash = 1;
  score += 10;

  const cx = brick.x + brick.w / 2;
  const cy = brick.y + brick.h / 2;

  if (brick.hp <= 0) {
    brick.dead = true;
    bricksLeft--;
    score += 40;
    burst(cx, cy, color, 16);
    shake = Math.max(shake, 5);
    maybeDropPowerUp(brick);
  } else {
    burst(cx, cy, color, 5);
  }

  updateHud();
}

function maybeDropPowerUp(brick) {
  if (Math.random() > 0.16) return;
  const id = POWER_KEYS[Math.floor(Math.random() * POWER_KEYS.length)];
  powerUps.push({
    x: brick.x + brick.w / 2 - 14,
    y: brick.y + brick.h / 2 - 14,
    w: 28,
    h: 28,
    vy: 135,
    id,
  });
}

/* =========================================================
   BALL PHYSICS
   ========================================================= */
function preventHorizontal(b) {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed < 1) return;

  const minVy = speed * 0.24;
  if (Math.abs(b.vy) < minVy) {
    b.vy = (b.vy >= 0 ? 1 : -1) * minVy;
    b.vx = (b.vx >= 0 ? 1 : -1) * Math.sqrt(Math.max(0, speed * speed - b.vy * b.vy));
  }
}

function moveBall(b, dt) {
  b.x += b.vx * dt;
  b.y += b.vy * dt;

  /* --- walls --- */
  if (b.x - b.r < 0) { b.x = b.r;     b.vx = Math.abs(b.vx); }
  if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
  if (b.y - b.r < 0) { b.y = b.r;     b.vy = Math.abs(b.vy); }

  /* --- fell off the bottom --- */
  if (b.y - b.r > H) { b.dead = true; return; }

  /* --- paddle --- */
  if (
    b.vy > 0 &&
    b.y + b.r > paddle.y &&
    b.y - b.r < paddle.y + paddle.h &&
    b.x + b.r > paddle.x &&
    b.x - b.r < paddle.x + paddle.w
  ) {
    const rel   = clamp((b.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2), -1, 1);
    const angle = rel * (Math.PI / 3);           // max 60°
    const speed = Math.hypot(b.vx, b.vy) || ballSpeed;

    b.vx = speed * Math.sin(angle);
    b.vy = -speed * Math.cos(angle);
    b.y  = paddle.y - b.r - 0.5;

    burst(b.x, paddle.y, '#7ef0c2', 4);
    shake = Math.max(shake, 2);
  }

  /* --- bricks --- */
  for (const brick of bricks) {
    if (brick.dead) continue;

    const cx = clamp(b.x, brick.x, brick.x + brick.w);
    const cy = clamp(b.y, brick.y, brick.y + brick.h);
    const dx = b.x - cx;
    const dy = b.y - cy;
    const d2 = dx * dx + dy * dy;

    if (d2 > b.r * b.r) continue;

    const dist = Math.sqrt(d2);
    let nx, ny, pen;

    if (dist > 0.0001) {
      nx  = dx / dist;
      ny  = dy / dist;
      pen = b.r - dist;
    } else {
      // Ball centre is inside the brick — push out along the shallowest axis
      const l  = b.x - brick.x;
      const r  = brick.x + brick.w - b.x;
      const t  = b.y - brick.y;
      const bo = brick.y + brick.h - b.y;
      const m  = Math.min(l, r, t, bo);

      if (m === l)       { nx = -1; ny = 0; pen = l + b.r; }
      else if (m === r)  { nx = 1;  ny = 0; pen = r + b.r; }
      else if (m === t)  { nx = 0;  ny = -1; pen = t + b.r; }
      else               { nx = 0;  ny = 1; pen = bo + b.r; }
    }

    // Push out of the brick
    b.x += nx * pen;
    b.y += ny * pen;

    // Reflect the velocity about the collision normal
    const dot = b.vx * nx + b.vy * ny;
    if (dot < 0) {
      b.vx -= 2 * dot * nx;
      b.vy -= 2 * dot * ny;
    }

    damageBrick(brick);
    break; // one brick per sub-step
  }

  preventHorizontal(b);
}

function updateBalls(dt) {
  for (let i = balls.length - 1; i >= 0; i--) {
    const b  = balls[i];
    const sp = Math.hypot(b.vx, b.vy);

    // Sub-stepping keeps fast balls from tunnelling through bricks
    const steps = clamp(Math.ceil((sp * dt) / (b.r * 0.7)), 1, 12);
    const sdt   = dt / steps;

    for (let s = 0; s < steps; s++) {
      moveBall(b, sdt);
      if (b.dead) break;
    }

    if (b.dead) {
      balls.splice(i, 1);
    } else {
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 7) b.trail.shift();
    }
  }

  if (balls.length === 0) loseLife();
}

/* =========================================================
   PADDLE
   ========================================================= */
function updatePaddle(dt) {
  let dir = 0;
  if (keys.left)  dir -= 1;
  if (keys.right) dir += 1;

  if (dir !== 0) {
    usingPointer = false;
    paddle.x += dir * PADDLE_SPEED * dt;
  } else if (usingPointer) {
    const target = pointerX - paddle.w / 2;
    paddle.x += (target - paddle.x) * Math.min(1, dt * 22);
  }

  paddle.x = clamp(paddle.x, PADDLE_MARGIN, W - paddle.w - PADDLE_MARGIN);
}

/* =========================================================
   POWER-UPS
   ========================================================= */
function spawnExtraBalls() {
  const extra = [];
  for (const b of balls) {
    if (balls.length + extra.length >= 8) break;

    const speed = Math.hypot(b.vx, b.vy) || ballSpeed;
    const base  = Math.atan2(b.vy, b.vx);

    for (const off of [-0.45, 0.45]) {
      extra.push({
        x: b.x,
        y: b.y,
        vx: Math.cos(base + off) * speed,
        vy: Math.sin(base + off) * speed,
        r: b.r,
        dead: false,
        trail: [],
      });
    }
  }
  balls.push(...extra);
}

function applyPowerUp(p) {
  const def = POWER_DEFS[p.id];
  addFloater(paddle.x + paddle.w / 2, paddle.y - 24, def.text, def.color);
  burst(p.x + p.w / 2, p.y + p.h / 2, def.color, 12);

  switch (p.id) {
    case 'expand': {
      const cx = paddle.x + paddle.w / 2;
      paddle.w = Math.min(PADDLE_MAX_W, paddle.w * 1.6);
      paddle.x = cx - paddle.w / 2;
      break;
    }
    case 'multi':
      spawnExtraBalls();
      break;
    case 'slow':
      for (const b of balls) {
        const sp = Math.hypot(b.vx, b.vy);
        if (sp < 1) continue;
        const target = Math.max(260, sp * 0.82);
        b.vx = (b.vx / sp) * target;
        b.vy = (b.vy / sp) * target;
      }
      break;
    case 'life':
      lives = Math.min(5, lives + 1);
      updateHud();
      break;
  }
}

function updatePowerUps(dt) {
  for (let i = powerUps.length - 1; i >= 0; i--) {
    const p = powerUps[i];
    p.y += p.vy * dt;

    if (
      p.y + p.h > paddle.y &&
      p.y < paddle.y + paddle.h &&
      p.x + p.w > paddle.x &&
      p.x < paddle.x + paddle.w
    ) {
      applyPowerUp(p);
      powerUps.splice(i, 1);
      continue;
    }

    if (p.y > H + 40) powerUps.splice(i, 1);
  }
}

/* =========================================================
   LIVES / LEVEL FLOW
   ========================================================= */
function loseLife() {
  lives--;
  updateHud();
  shake = 14;

  if (lives <= 0) {
    gameState = 'over'; updateHud(); window.px?.score(score);
    showOverlay('GAME OVER', `You scored ${score} points.`, 'PLAY AGAIN', startGame);
    return;
  }

  paddle.w = PADDLE_W;                    // wide-paddle power-up expires
  paddle.x = clamp(paddle.x, PADDLE_MARGIN, W - paddle.w - PADDLE_MARGIN);
  powerUps = [];
  balls    = [makeBall()];
  gameState = 'ready';
}

function checkLevelClear() {
  if (bricksLeft > 0) return;

  if (levelIndex + 1 >= LEVELS.length) {
    gameState = 'win'; updateHud(); window.px?.score(score);
    showOverlay(
      'VICTORY!',
      `You cleared all ${LEVELS.length} levels with ${score} points.`,
      'PLAY AGAIN',
      startGame
    );
  } else {
    levelIndex++;
    gameState = 'levelclear';
    levelClearTimer = 1.6;
    updateHud();
  }
}

/* =========================================================
   PAUSE
   ========================================================= */
function togglePause() {
  if (gameState === 'playing' || gameState === 'ready') {
    pausedFrom = gameState;
    gameState  = 'paused';
    showOverlay('PAUSED', 'Take a breath.', 'RESUME', () => { gameState = pausedFrom; });
  } else if (gameState === 'paused') {
    gameState = pausedFrom;
    hideOverlay();
  }
}

/* =========================================================
   UPDATE
   ========================================================= */
function update(dt) {
  if (gameState === 'paused') return;

  if (gameState === 'playing' || gameState === 'ready') {
    updatePaddle(dt);
  }

  if (gameState === 'ready') {
    for (const b of balls) {
      b.x = paddle.x + paddle.w / 2;
      b.y = paddle.y - b.r - 1;
    }
  }

  if (gameState === 'playing') {
    updateBalls(dt);
    updatePowerUps(dt);
    checkLevelClear();
  }

  if (gameState === 'levelclear') {
    levelClearTimer -= dt;
    if (levelClearTimer <= 0) loadLevel(levelIndex);
  }

  /* particles */
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += 430 * dt;
    p.x  += p.vx * dt;
    p.y  += p.vy * dt;
  }

  /* floating text */
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt;
    if (f.life <= 0) { floaters.splice(i, 1); continue; }
    f.y -= 34 * dt;
  }

  /* brick flash decay */
  for (const b of bricks) {
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 4);
  }

  if (shake > 0) shake = Math.max(0, shake - dt * 45);
}

/* =========================================================
   RENDER
   ========================================================= */
function drawBackground() {
  ctx.fillStyle = '#0a1410';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(126,240,194,0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 45) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += 45) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();

  const g = ctx.createRadialGradient(W / 2, H + 120, 60, W / 2, H + 120, 620);
  g.addColorStop(0, 'rgba(126,240,194,0.10)');
  g.addColorStop(1, 'rgba(126,240,194,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawBricks() {
  for (const b of bricks) {
    if (b.dead) continue;

    const [c1, c2] = HP_COLORS[clamp(b.hp, 1, 3)];

    const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);

    ctx.fillStyle = g;
    roundRect(ctx, b.x, b.y, b.w, b.h, 6);
    ctx.fill();

    // top highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    roundRect(ctx, b.x + 4, b.y + 3, b.w - 8, 4, 2);
    ctx.fill();

    // subtle inner border
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    roundRect(ctx, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 6);
    ctx.stroke();

    // hit flash
    if (b.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${b.flash * 0.85})`;
      roundRect(ctx, b.x, b.y, b.w, b.h, 6);
      ctx.fill();
    }
  }
}

function drawPaddle() {
  const g = ctx.createLinearGradient(0, paddle.y, 0, paddle.y + paddle.h);
  g.addColorStop(0, '#eafff6');
  g.addColorStop(0.5, '#7ef0c2');
  g.addColorStop(1, '#3fa88a');

  ctx.save();
  ctx.shadowColor = 'rgba(126,240,194,0.9)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = g;
  roundRect(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 8);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(ctx, paddle.x + 6, paddle.y + 3, paddle.w - 12, 4, 2);
  ctx.fill();
}

function drawBalls() {
  for (const b of balls) {
    // trail
    for (let i = 0; i < b.trail.length; i++) {
      const t = b.trail[i];
      const a = (i / b.trail.length) * 0.28;
      ctx.fillStyle = `rgba(126,240,194,${a})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, b.r * (0.35 + 0.6 * (i / b.trail.length)), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.shadowColor = '#7ef0c2';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x - b.r * 0.28, b.y - b.r * 0.28, b.r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPowerUps() {
  for (const p of powerUps) {
    const def = POWER_DEFS[p.id];

    ctx.save();
    ctx.shadowColor = def.color;
    ctx.shadowBlur = 18;

    ctx.fillStyle = 'rgba(8,20,15,0.92)';
    roundRect(ctx, p.x, p.y, p.w, p.h, 8);
    ctx.fill();

    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    roundRect(ctx, p.x + 1, p.y + 1, p.w - 2, p.h - 2, 8);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = def.color;
    ctx.font = 'bold 15px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.label, p.x + p.w / 2, p.y + p.h / 2 + 1);
  }
}

function drawParticles() {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloaters() {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 15px ui-monospace, monospace';

  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.max);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawLaunchHint() {
  const t = performance.now() / 1000;
  ctx.save();
  ctx.globalAlpha = 0.42 + 0.32 * Math.sin(t * 4.2);
  ctx.fillStyle = '#7ef0c2';
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', W / 2, PADDLE_Y - 82);
  ctx.restore();
}

function drawLevelClear() {
  const t = 1 - Math.max(0, levelClearTimer / 1.6);
  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.shadowColor = '#7ef0c2';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#d4ffe8';
  ctx.font = 'bold 40px ui-monospace, monospace';
  ctx.fillText('LEVEL CLEAR', W / 2, H / 2 - 30);

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#7ef0c2';
  ctx.font = 'bold 18px ui-monospace, monospace';
  ctx.fillText(`LEVEL ${levelIndex + 1} INCOMING`, W / 2, H / 2 + 24);
  ctx.restore();
}

function drawFrame() {
  ctx.strokeStyle = 'rgba(126,240,194,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
}

function render() {
  drawBackground();

  ctx.save();
  if (shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }

  drawBricks();
  drawPowerUps();
  drawPaddle();
  drawBalls();
  drawParticles();
  drawFloaters();

  ctx.restore();

  if (gameState === 'ready')      drawLaunchHint();
  if (gameState === 'levelclear') drawLevelClear();

  drawFrame();
}

/* =========================================================
   MAIN LOOP
   ========================================================= */
let lastTime = 0;

function loop(now) {
  if (!lastTime) lastTime = now;
  const dt = Math.min((now - lastTime) / 1000, 1 / 30);
  lastTime = now;

  update(dt);
  render();

  requestAnimationFrame(loop);
}

/* =========================================================
   INPUT
   ========================================================= */
window.addEventListener('keydown', (e) => {
  const k = e.key;

  if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
    keys.left = true;
    usingPointer = false;
    e.preventDefault();
  } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
    keys.right = true;
    usingPointer = false;
    e.preventDefault();
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (gameState === 'ready') {
      launch();
    } else if (overlay.classList.contains('visible')) {
      ovBtn.click();
    }
  } else if (k === 'p' || k === 'P' || k === 'Escape') {
    e.preventDefault();
    togglePause();
  } else if (k === 'r' || k === 'R') {
    hideOverlay();
    startGame();
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft'  || k === 'a' || k === 'A') keys.left  = false;
  if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  pointerX = (e.clientX - rect.left) * (W / rect.width);
  usingPointer = true;
});

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  pointerX = (e.clientX - rect.left) * (W / rect.width);
  usingPointer = true;

  if (gameState === 'ready') launch();
});

/* =========================================================
   BOOT
   ========================================================= */
buildLevel(0);
balls = [makeBall()];
updateHud();

showOverlay(
  'BREAKOUT',
  "Bounce the ball, break every brick, and don't let it fall.",
  'PLAY',
  startGame
);

requestAnimationFrame(loop);


// Pause when you switch tabs or apps.
document.addEventListener('visibilitychange', () => { if (document.hidden && gameState === 'playing') togglePause(); });
window.addEventListener('blur', () => { keys.left = keys.right = false; if (gameState === 'playing') togglePause(); });
})();
