(() => {
'use strict';
const COLS = 10, ROWS = 20, SIZE = 30;
const SHAPES = {
  I: ['0000','1111','0000','0000'], O: ['11','11'], T: ['010','111','000'],
  S: ['011','110','000'], Z: ['110','011','000'], J: ['100','111','000'], L: ['001','111','000']
};
const COLORS = { I:'#ffb627', O:'#e8578a', T:'#5ec8e5', S:'#b58cff', Z:'#8fd14f', J:'#ff6b3d', L:'#f4e9c9' };
const POINTS = [0, 100, 300, 500, 800];
const delayFor = level => Math.max(80, Math.round(800 * 0.85 ** (level - 1)));

// ---------- Rules (no DOM) ----------
function createGame(random = Math.random, emit = () => {}) {
  const g = { delayFor };
  let bag = [], timer = 0;

  function draw() {
    if (!bag.length) {
      bag = Object.keys(SHAPES);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  }
  const makePiece = type => ({ type, cells: SHAPES[type].map(r => [...r].map(Number)), x: type === 'O' ? 4 : 3, y: type === 'I' ? -1 : 0 });
  const blocks = (p = g.piece) => p.cells.flatMap((row, r) => row.flatMap((v, c) => v ? [[p.x + c, p.y + r]] : []));
  const fits = p => blocks(p).every(([x, y]) => x >= 0 && x < COLS && y < ROWS && !g.board[y]?.[x]);

  function spawn() {
    g.piece = makePiece(g.next);
    g.next = draw();
    timer = 0;
    if (!fits(g.piece)) end();
  }
  function end() { g.status = 'over'; globalThis.px?.score(g.score); emit('over'); }

  g.reset = () => {
    bag = [];
    Object.assign(g, { board: Array.from({ length: ROWS }, () => Array(COLS).fill(0)), score: 0, lines: 0, level: 1, status: 'playing' });
    g.next = draw();
    spawn();
  };
  g.move = (dx, dy = 0) => {
    if (g.status !== 'playing') return false;
    const p = { ...g.piece, x: g.piece.x + dx, y: g.piece.y + dy };
    if (!fits(p)) return false;
    g.piece = p;
    return true;
  };
  g.rotate = dir => {
    if (g.status !== 'playing') return false;
    const m = g.piece.cells, n = m.length;
    const cells = m.map((row, r) => row.map((_, c) => dir > 0 ? m[n - 1 - c][r] : m[c][n - 1 - r]));
    // Wall kicks: in place, sideways, then up one row.
    for (const [dx, dy] of [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[-1,-1],[1,-1]]) {
      const p = { ...g.piece, cells, x: g.piece.x + dx, y: g.piece.y + dy };
      if (fits(p)) { g.piece = p; return true; }
    }
    return false;
  };
  function lock() {
    const placed = blocks();
    if (placed.some(([, y]) => y < 0)) return end();
    placed.forEach(([x, y]) => g.board[y][x] = g.piece.type);
    const kept = g.board.filter(row => !row.every(Boolean));
    const cleared = ROWS - kept.length;
    while (kept.length < ROWS) kept.unshift(Array(COLS).fill(0));
    g.board = kept;
    g.score += POINTS[cleared] * g.level;
    g.lines += cleared;
    g.level = 1 + Math.floor(g.lines / 10);
    if (cleared) emit('clear');
    spawn();
  }
  g.fall = () => { if (g.status === 'playing' && !g.move(0, 1)) lock(); };
  g.hardDrop = () => {
    if (g.status !== 'playing') return;
    while (g.move(0, 1));
    lock();
  };
  g.ghost = () => {
    const p = { ...g.piece };
    while (fits({ ...p, y: p.y + 1 })) p.y++;
    return blocks(p);
  };
  g.update = dt => {
    if (g.status !== 'playing') return;
    timer += Math.min(dt, 100); // a stalled tab never causes a jump
    if (timer >= delayFor(g.level)) { timer -= delayFor(g.level); g.fall(); }
  };
  g.togglePause = () => {
    if (g.status === 'playing') g.status = 'paused';
    else if (g.status === 'paused') g.status = 'playing';
  };
  g.blocks = blocks;
  g.reset();
  g.status = 'ready';
  return g;
}

if (typeof document === 'undefined') { module.exports = { createGame, COLS, ROWS }; return; }

// ---------- Interface ----------
const $ = id => document.getElementById(id);
const boardCtx = $('board').getContext('2d'), nextCtx = $('next').getContext('2d');
const read = key => { try { return localStorage.getItem('pixelera.stackfall.' + key); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem('pixelera.stackfall.' + key, value); } catch {} };
const stored = Number(read('high'));
let high = Number.isSafeInteger(stored) && stored > 0 ? stored : 0; window.px?.score(high);
let soundOn = read('sound') !== 'off';
let audio, last = 0, repeat;

// [start Hz, end Hz, seconds, wave]
const SOUNDS = {
  move: [220,220,.04,'square'], rotate: [330,520,.07,'square'], soft: [160,130,.04,'triangle'],
  hard: [180,50,.14,'sawtooth'], clear: [440,1320,.3,'square'], over: [330,60,.8,'sawtooth']
};
function play(name) {
  if (!soundOn) return;
  try {
    audio ||= new AudioContext();
    audio.resume();
    const [from, to, time, type] = SOUNDS[name], now = audio.currentTime;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + time);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + time);
    osc.connect(gain).connect(audio.destination);
    osc.start(now);
    osc.stop(now + time);
  } catch {}
}

const game = createGame(Math.random, event => {
  play(event);
  if (event === 'clear') {
    $('board').classList.remove('flash');
    void $('board').offsetWidth;
    $('board').classList.add('flash');
  }
});

function cell(ctx, x, y, size, color, ghost) {
  if (ghost) {
    ctx.strokeStyle = color;
    ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);
    return;
  }
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
  ctx.fillStyle = '#0005';
  ctx.fillRect(x + size / 3, y + size / 3, size / 3, size / 3);
}

function render() {
  boardCtx.clearRect(0, 0, COLS * SIZE, ROWS * SIZE);
  boardCtx.fillStyle = '#ffffff12';
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) boardCtx.fillRect(x * SIZE + 14, y * SIZE + 14, 2, 2);
  nextCtx.clearRect(0, 0, 96, 96);
  if (game.status !== 'ready') {
    game.board.forEach((row, y) => row.forEach((t, x) => t && cell(boardCtx, x * SIZE, y * SIZE, SIZE, COLORS[t])));
    const color = COLORS[game.piece.type];
    if (game.status !== 'over') game.ghost().forEach(([x, y]) => cell(boardCtx, x * SIZE, y * SIZE, SIZE, color, true));
    game.blocks().forEach(([x, y]) => cell(boardCtx, x * SIZE, y * SIZE, SIZE, color));
    const rows = SHAPES[game.next].filter(r => r.includes('1'));
    const left = (96 - rows[0].length * 22) / 2, top = (96 - rows.length * 22) / 2;
    rows.forEach((row, r) => [...row].forEach((v, c) => v === '1' && cell(nextCtx, left + c * 22, top + r * 22, 22, COLORS[game.next])));
  }
  if (game.score > high) save('high', high = game.score);
  for (const [id, value] of Object.entries({ score: game.score, high, level: game.level, lines: game.lines })) $(id).textContent = value;
  const s = game.status;
  $('overlay').hidden = s === 'playing';
  if (s !== 'playing') {
    $('message').textContent = { ready: 'Ready?', paused: 'Paused', over: 'Game over' }[s];
    $('detail').textContent = s === 'over' ? `You scored ${game.score}` : s === 'paused' ? 'Take a breather.' : 'Clear rows. Stay low.';
    $('play').textContent = { ready: 'Start', paused: 'Resume', over: 'Play again' }[s];
  }
  $('pause').disabled = s === 'ready' || s === 'over';
  $('pause').textContent = s === 'paused' ? 'Resume' : 'Pause';
  $('sound').textContent = soundOn ? 'Sound on' : 'Sound off';
}

const stopRepeat = () => { clearTimeout(repeat); clearInterval(repeat); };
function restart() { stopRepeat(); game.reset(); render(); }
function pause() { stopRepeat(); game.togglePause(); render(); }

function act(name) {
  if (game.status !== 'playing') return;
  if (name === 'left' && game.move(-1)) play('move');
  if (name === 'right' && game.move(1)) play('move');
  if (name === 'soft' && game.move(0, 1)) play('soft');
  if (name === 'rotate' && game.rotate(1)) play('rotate');
  if (name === 'back' && game.rotate(-1)) play('rotate');
  if (name === 'hard') { play('hard'); game.hardDrop(); }
  render();
}

const KEYS = { arrowleft:'left', a:'left', arrowright:'right', d:'right', arrowdown:'soft', s:'soft', arrowup:'rotate', w:'rotate', z:'back', ' ':'hard' };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase(), name = KEYS[key];
  if (key === 'p') { if (!e.repeat) pause(); }
  else if (key === 'r') { if (!e.repeat) restart(); }
  else if (name && game.status === 'playing') {
    e.preventDefault();
    if (!e.repeat || ['left','right','soft'].includes(name)) act(name);
  }
});

document.querySelectorAll('[data-act]').forEach(button => {
  const name = button.dataset.act;
  button.addEventListener('pointerdown', e => {
    e.preventDefault();
    stopRepeat();
    act(name);
    if (['left','right','soft'].includes(name))
      repeat = setTimeout(() => repeat = setInterval(() => act(name), 70), 200);
  });
  for (const type of ['pointerup','pointercancel','pointerleave']) button.addEventListener(type, stopRepeat);
  button.addEventListener('click', e => { if (!e.detail) act(name); }); // keyboard activation
  button.addEventListener('contextmenu', e => e.preventDefault());
});

$('play').addEventListener('click', () => { game.status === 'paused' ? pause() : restart(); $('play').blur(); });
$('pause').addEventListener('click', () => { pause(); $('pause').blur(); });
$('restart').addEventListener('click', () => { restart(); $('restart').blur(); });
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  save('sound', soundOn ? 'on' : 'off');
  render();
  $('sound').blur();
});
const autoPause = () => { stopRepeat(); if (game.status === 'playing') pause(); };
addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => document.hidden && autoPause());

requestAnimationFrame(function frame(now) {
  const before = game.status;
  game.update(last ? now - last : 0);
  last = now;
  if (before === 'playing') render();
  requestAnimationFrame(frame);
});
render();
})();
