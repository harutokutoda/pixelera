/* =========================================================
   Snake — 20 x 20 grid rendered on a 400 x 400 canvas
   ========================================================= */

const COLS = 20;
const ROWS = 20;
const CELL = 20;
const W = COLS * CELL;
const H = ROWS * CELL;

/* Speed curve: faster every FOOD_PER_LEVEL foods eaten */
const BASE_STEP       = 150;  // ms per move at level 1
const MIN_STEP        = 60;   // fastest allowed
const STEP_DROP       = 10;   // ms shaved off per level
const FOOD_PER_LEVEL  = 4;    // foods needed to reach the next level

/* ---------- DOM ---------- */
const canvas      = document.getElementById('board');
const ctx         = canvas.getContext('2d');

const scoreEl     = document.getElementById('score');
const bestEl      = document.getElementById('best');
const levelEl     = document.getElementById('level');
const statusEl    = document.getElementById('status');
const overlayEl   = document.getElementById('overlay');
const ovTitleEl   = document.getElementById('overlay-title');
const ovTextEl    = document.getElementById('overlay-text');
const restartBtn  = document.getElementById('restart');
const pauseBtn    = document.getElementById('pause');

/* ---------- State ---------- */
let snake;            // array of {x, y}, index 0 = head
let dir;              // current direction {x, y}
let inputQueue;       // buffered direction changes (max 2)
let food;             // {x, y} or null
let score;
let level;
let stepMs;           // ms between moves

let state = 'ready';  // 'ready' | 'running' | 'paused' | 'over'
let best = loadBest(); window.px?.score(best);

let acc = 0;          // time accumulator
let last = performance.now();

/* =========================================================
   Persistence
   ========================================================= */

function loadBest() {
  try { return Number(localStorage.getItem('snake-best')) || 0; }
  catch { return 0; }
}

function saveBest(value) {
  try { localStorage.setItem('snake-best', String(value)); } catch {}
}

/* =========================================================
   Game setup
   ========================================================= */

function newGame() {
  snake = [
    { x: 9, y: 10 },
    { x: 8, y: 10 },
    { x: 7, y: 10 },
  ];
  dir = { x: 1, y: 0 };
  inputQueue = [];
  score = 0;
  level = 1;
  stepMs = BASE_STEP;
  acc = 0;
  state = 'ready';
  food = spawnFood();

  updateHud();
  pauseBtn.textContent = 'Pause';
  pauseBtn.disabled = true;
  showOverlay('Ready?', 'Press an arrow key to start');
  setStatus('Use arrow keys or WASD to move');
}

/** Pick a random free cell for the food. Returns null if the board is full. */
function spawnFood() {
  const free = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!snake.some(s => s.x === x && s.y === y)) free.push({ x, y });
    }
  }
  if (free.length === 0) return null;
  return free[Math.floor(Math.random() * free.length)];
}

/* =========================================================
   Core movement (one logical step)
   ========================================================= */

function step() {
  // Apply the oldest queued turn
  if (inputQueue.length) dir = inputQueue.shift();

  const head = snake[0];
  const nx = head.x + dir.x;
  const ny = head.y + dir.y;

  /* Wall collision */
  if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
    endGame();
    return;
  }

  const willGrow = food && nx === food.x && ny === food.y;

  /* Self collision — the tail cell frees up unless we are growing */
  const body = willGrow ? snake : snake.slice(0, -1);
  if (body.some(s => s.x === nx && s.y === ny)) {
    endGame();
    return;
  }

  snake.unshift({ x: nx, y: ny });

  if (willGrow) {
    score++;
    if (score > best) {
      best = score;
      saveBest(best);
    }
    level = 1 + Math.floor(score / FOOD_PER_LEVEL);
    stepMs = Math.max(MIN_STEP, BASE_STEP - (level - 1) * STEP_DROP);

    food = spawnFood();
    updateHud();

    if (!food) {          // board completely filled — a rare win
      winGame();
      return;
    }
  } else {
    snake.pop();
  }
}

/* =========================================================
   Game states
   ========================================================= */

function startGame(x, y) {
  // Allow starting in the "wrong" direction by flipping the snake
  if (x === -dir.x && y === -dir.y) snake.reverse();

  dir = { x, y };
  inputQueue = [];
  state = 'running';
  acc = 0;
  last = performance.now();

  pauseBtn.disabled = false;
  pauseBtn.textContent = 'Pause';
  hideOverlay();
  setStatus('Good luck!');
}

function pauseGame() {
  if (state !== 'running') return;
  state = 'paused';
  pauseBtn.textContent = 'Resume';
  showOverlay('Paused', 'Press Space to resume');
  setStatus('Paused');
}

function resumeGame() {
  if (state !== 'paused') return;
  state = 'running';
  acc = 0;
  last = performance.now();
  pauseBtn.textContent = 'Pause';
  hideOverlay();
  setStatus('Go!');
}

function endGame() {
  state = 'over'; window.px?.score(score);
  updateHud();
  pauseBtn.disabled = true;
  showOverlay('Game Over', `Score ${score} • Best ${best}`);
  setStatus('You crashed! Press Restart to try again.');
}

function winGame() {
  state = 'over'; window.px?.score(score);
  updateHud();
  pauseBtn.disabled = true;
  showOverlay('You Win!', `Perfect board! Score ${score}`);
  setStatus('Incredible — you filled the board!');
}

/* =========================================================
   Input
   ========================================================= */

const KEY_DIRS = {
  arrowup:    [0, -1], w: [0, -1],
  arrowdown:  [0,  1], s: [0,  1],
  arrowleft:  [-1, 0], a: [-1, 0],
  arrowright: [1,  0], d: [1,  0],
};

document.addEventListener('keydown', (e) => {
  if (!e.key) return;
  const key = e.key.toLowerCase();

  /* Space: pause / resume / restart */
  if (key === ' ' || key === 'spacebar') {
    e.preventDefault();
    if (state === 'running')      pauseGame();
    else if (state === 'paused')  resumeGame();
    else if (state === 'over')    newGame();
    return;
  }

  /* Enter: restart after game over */
  if (key === 'enter' && state === 'over') {
    newGame();
    return;
  }

  const d = KEY_DIRS[key];
  if (!d) return;
  e.preventDefault();
  inputDir(d[0], d[1]);
});

/** Route a requested direction through the current state. */
function inputDir(x, y) {
  if (state === 'ready')        startGame(x, y);
  else if (state === 'running') queueDir(x, y);
}

/** Buffer a turn, rejecting reversals and duplicates. */
function queueDir(x, y) {
  const ref = inputQueue.length ? inputQueue[inputQueue.length - 1] : dir;

  if (ref.x === x && ref.y === y) return;              // same direction
  if (ref.x === -x && ref.y === -y) return;            // 180° turn
  if (inputQueue.length < 2) inputQueue.push({ x, y });
}

/* ---------- Swipe support ---------- */
let pointerStart = null;

canvas.addEventListener('pointerdown', (e) => {
  pointerStart = { x: e.clientX, y: e.clientY };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});

canvas.addEventListener('pointerup', (e) => {
  if (!pointerStart) return;
  const dx = e.clientX - pointerStart.x;
  const dy = e.clientY - pointerStart.y;
  pointerStart = null;

  if (Math.hypot(dx, dy) < 24) return;  // too short to be a swipe

  if (Math.abs(dx) > Math.abs(dy)) inputDir(Math.sign(dx), 0);
  else                             inputDir(0, Math.sign(dy));
});

/* ---------- Buttons ---------- */
restartBtn.addEventListener('click', newGame);

pauseBtn.addEventListener('click', () => {
  if (state === 'running')     pauseGame();
  else if (state === 'paused') resumeGame();
});

/* =========================================================
   Rendering
   ========================================================= */

function draw(now) {
  /* Board background */
  ctx.fillStyle = '#0b1526';
  ctx.fillRect(0, 0, W, H);

  /* Subtle grid */
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < COLS; i++) {
    const p = i * CELL + 0.5;
    ctx.moveTo(p, 0);
    ctx.lineTo(p, H);
    ctx.moveTo(0, p);
    ctx.lineTo(W, p);
  }
  ctx.stroke();

  /* Food (pulsing) */
  if (food) {
    const cx = food.x * CELL + CELL / 2;
    const cy = food.y * CELL + CELL / 2;
    const r = CELL * 0.30 + Math.sin(now / 180) * 1.4;

    ctx.save();
    ctx.shadowColor = 'rgba(248, 113, 113, 0.85)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* Snake (tail → head so the head is drawn last) */
  for (let i = snake.length - 1; i >= 0; i--) {
    const seg = snake[i];
    const t = snake.length > 1 ? i / (snake.length - 1) : 0;
    const pad = 1.5;
    const size = CELL - pad * 2;

    ctx.fillStyle = i === 0
      ? '#4ade80'
      : `hsl(150, 55%, ${52 - t * 20}%)`;

    roundRect(seg.x * CELL + pad, seg.y * CELL + pad, size, size, i === 0 ? 6 : 4);
    ctx.fill();
  }

  /* Eyes on the head, facing the direction of travel */
  const head = snake[0];
  const cx = head.x * CELL + CELL / 2;
  const cy = head.y * CELL + CELL / 2;
  const px = -dir.y;   // perpendicular to travel
  const py = dir.x;

  ctx.fillStyle = '#0b1526';
  for (const side of [1, -1]) {
    ctx.beginPath();
    ctx.arc(
      cx + dir.x * 4 + px * side * 4,
      cy + dir.y * 4 + py * side * 4,
      2.2, 0, Math.PI * 2
    );
    ctx.fill();
  }
}

/** Rounded rectangle path (uses native roundRect when available). */
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y,     x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x,     y + h, r);
    ctx.arcTo(x,     y + h, x,     y,     r);
    ctx.arcTo(x,     y,     x + w, y,     r);
    ctx.closePath();
  }
}

/* =========================================================
   Main loop (fixed timestep + smooth rendering)
   ========================================================= */

function frame(now) {
  requestAnimationFrame(frame);

  const dt = Math.min(now - last, 100);  // clamp after tab switches
  last = now;

  if (state === 'running') {
    acc += dt;
    while (acc >= stepMs && state === 'running') {
      acc -= stepMs;
      step();
    }
  }

  draw(now);
}

/* =========================================================
   Small helpers
   ========================================================= */

function updateHud() {
  scoreEl.textContent = score;
  bestEl.textContent = best;
  levelEl.textContent = level;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function showOverlay(title, text) {
  ovTitleEl.textContent = title;
  ovTextEl.textContent = text;
  overlayEl.classList.remove('hidden');
}

function hideOverlay() {
  overlayEl.classList.add('hidden');
}

/* ---------- Boot ---------- */
newGame();
requestAnimationFrame(frame);

// Pause when you switch tabs or apps.
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'running') pauseGame(); });

window.addEventListener('blur', () => { if (state === 'running') pauseGame(); });
