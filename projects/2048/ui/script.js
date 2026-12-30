'use strict';
const SIZE = 4;
let nextId = 1;

/* ---------- Game logic (no DOM) ---------- */
const emptyGrid = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null));

// Coordinates of line i, starting at the edge the tiles slide toward.
function lineCells(dir, i) {
  return [0, 1, 2, 3].map(j => {
    if (dir === 'left') return [i, j];
    if (dir === 'right') return [i, 3 - j];
    if (dir === 'up') return [j, i];
    return [3 - j, i];
  });
}

// Returns a new grid; the input is never changed, so it can be kept for undo.
function slide(grid, dir) {
  const next = emptyGrid(), ghosts = [];
  let gained = 0, moved = false;
  for (let i = 0; i < SIZE; i++) {
    const cells = lineCells(dir, i);
    const tiles = cells.map(([r, c]) => grid[r][c]).filter(Boolean);
    let slot = 0;
    for (let k = 0; k < tiles.length; k++, slot++) {
      const [r, c] = cells[slot];
      const a = tiles[k], b = tiles[k + 1];
      if (b && a.v === b.v) {
        next[r][c] = { id: nextId++, v: a.v * 2, merged: true };
        ghosts.push({ ...a, r, c }, { ...b, r, c });
        gained += a.v * 2;
        k++; // b is used up, so the new tile cannot merge again this move
      } else {
        next[r][c] = { id: a.id, v: a.v };
      }
    }
    cells.forEach(([r, c]) => { if (grid[r][c]?.id !== next[r][c]?.id) moved = true; });
  }
  return { grid: next, gained, moved, ghosts };
}

function addTile(grid, random = Math.random) {
  const free = [];
  grid.forEach((row, r) => row.forEach((t, c) => { if (!t) free.push([r, c]); }));
  if (!free.length) return;
  const [r, c] = free[Math.floor(random() * free.length)];
  grid[r][c] = { id: nextId++, v: random() < 0.9 ? 2 : 4, fresh: true };
}

const canMove = grid => ['left', 'right', 'up', 'down'].some(d => slide(grid, d).moved);

/* ---------- Browser ---------- */
function start() {
  const $ = id => document.getElementById(id);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } }
  };
  let grid, score, won, previous, modal;
  let best = Number(store.get('pixelera-2048-best')) || 0; window.px?.score(best);
  let muted = store.get('pixelera-2048-muted') === '1';
  let audio;
  const elements = new Map();

  function beep(freq, length = 0.08) {
    if (muted) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.05, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + length);
    } catch { /* sound is optional */ }
  }

  function place(tile, r, c) {
    let el = elements.get(tile.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'tile' + (tile.fresh ? ' new' : '') + (tile.merged ? ' merged' : '');
      el.dataset.v = tile.v;
      el.innerHTML = `<span>${tile.v}</span>`;
      el.classList.toggle('long', String(tile.v).length === 4);
      el.classList.toggle('longer', String(tile.v).length > 4);
      elements.set(tile.id, el);
      $('tiles').append(el);
    }
    el.style.setProperty('--r', r);
    el.style.setProperty('--c', c);
  }

  function render(ghosts = []) {
    const keep = new Set();
    ghosts.forEach(g => { keep.add(g.id); place(g, g.r, g.c); });
    grid.forEach((row, r) => row.forEach((t, c) => { if (t) { keep.add(t.id); place(t, r, c); } }));
    elements.forEach((el, id) => {
      if (!keep.has(id)) { el.remove(); elements.delete(id); }
    });
    ghosts.forEach(g => {
      const el = elements.get(g.id);
      setTimeout(() => { if (!el || grid.flat().some(t => t && t.id === g.id)) return; el.remove(); if (elements.get(g.id) === el) elements.delete(g.id); }, 130);
    });
    store.set('pixelera-2048-game', JSON.stringify({ grid: grid.map(row => row.map(t => t && { id: t.id, v: t.v })), score, won }));
    $('score').textContent = score;
    $('best').textContent = best;
    $('undo').disabled = !previous;
    $('mute').textContent = muted ? 'Sound off' : 'Sound on';
    $('mute').setAttribute('aria-pressed', muted);
  }

  const dialogs = {
    win: ['You made 2048!', () => `Score: ${score}`, 'Keep going', 'New game'],
    over: ['Game over', () => `No moves left. Score: ${score}`, 'New game', 'Undo'],
    confirm: ['Restart?', () => 'Your current game will be lost.', 'Restart', 'Cancel']
  };
  let returnTo = null;

  function show(name) {
    modal = name;
    $('overlay').hidden = !name;
    if (!name) return;
    const [title, text, yes, no] = dialogs[name];
    $('title').textContent = title;
    $('text').textContent = text();
    $('primary').textContent = yes;
    $('secondary').textContent = no;
    $('secondary').hidden = name === 'over' && !previous;
    $('primary').focus({ preventScroll: true });
  }

  function newGame() {
    grid = emptyGrid();
    score = 0;
    won = false;
    previous = null;
    addTile(grid);
    addTile(grid);
    show(null);
    render();
  }

  function move(dir) {
    if (modal) return;
    const result = slide(grid, dir);
    if (!result.moved) return;
    previous = { grid, score, won };
    grid = result.grid;
    score += result.gained;
    if (score > best) { best = score; store.set('pixelera-2048-best', best); }
    addTile(grid);
    render(result.ghosts);
    // Flags only drive the animation for this render.
    grid.flat().forEach(t => { if (t) { delete t.fresh; delete t.merged; } });
    beep(result.gained ? 440 : 180);
    if (!won && grid.flat().some(t => t?.v >= 2048)) {
      won = true;
      beep(880, 0.4);
      show('win');
    } else if (!canMove(grid)) {
      beep(90, 0.4);
      show('over');
    }
  }

  function undo() {
    if (!previous || modal === 'confirm') return;
    ({ grid, score, won } = previous);
    previous = null;
    show(null);
    render();
  }

  function askRestart() {
    if (modal === 'confirm') return;
    if (modal === 'over' || score === 0) return newGame();
    returnTo = modal;
    show('confirm');
  }

  $('new').onclick = askRestart;
  $('undo').onclick = undo;
  $('mute').onclick = () => {
    muted = !muted;
    store.set('pixelera-2048-muted', muted ? '1' : '0');
    render();
  };
  $('primary').onclick = () => {
    if (modal !== 'win') return newGame();
    show(null);
    if (!canMove(grid)) show('over'); if (!canMove(grid)) window.px?.score(score);
  };
  $('secondary').onclick = () => {
    if (modal === 'win') newGame();
    else if (modal === 'over') undo();
    else show(returnTo);
  };

  const keys = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && modal === 'confirm') return show(returnTo);
    const dir = keys[e.key.toLowerCase()];
    if (!dir) return;
    e.preventDefault();
    if (!e.repeat) move(dir);
  });

  let origin = null;
  const board = $('board');
  board.addEventListener('pointerdown', e => {
    if (modal || !e.isPrimary) return;
    origin = { x: e.clientX, y: e.clientY };
    board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointerup', e => {
    if (!origin || !e.isPrimary) return;
    const dx = e.clientX - origin.x, dy = e.clientY - origin.y;
    origin = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  board.addEventListener('pointercancel', () => { origin = null; });

  $('cells').innerHTML = '<i></i>'.repeat(SIZE * SIZE);
  let saved = null;
  try { saved = JSON.parse(store.get('pixelera-2048-game')); } catch { /* start fresh */ }
  if (saved?.grid?.length === SIZE && canMove(saved.grid)) {
    ({ grid, score, won } = saved);
    previous = null;
    nextId = 1 + Math.max(0, ...grid.flat().map(t => t?.id || 0));
    render();
  } else newGame();
}

if (typeof document !== 'undefined') start();
if (typeof module !== 'undefined') module.exports = { slide, addTile, canMove, emptyGrid };
