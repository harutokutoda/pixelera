/* =========================================================
   Minesweeper — 9 x 9 grid, 10 mines
   ========================================================= */

const SIZE = 9;        // grid is 9 x 9
const MINES = 10;      // 10 mines
const SAFE_CELLS = SIZE * SIZE - MINES;

/* ---------- DOM references ---------- */
const boardEl    = document.getElementById('board');
const timerEl    = document.getElementById('timer');
const scoreEl    = document.getElementById('score');
const mineCntEl  = document.getElementById('mine-count');
const statusEl   = document.getElementById('status');
const restartBtn = document.getElementById('restart');
const flagBtn    = document.getElementById('flag-toggle');

/* ---------- Game state ---------- */
let grid = [];          // 2D array of cell objects
let cellEls = [];       // 2D array of DOM buttons
let firstClick = true;  // mines are placed after the first click
let gameOver = false;
let flagMode = false;

let flagsPlaced = 0;
let revealedSafe = 0;
let seconds = 0;
let score = 0;
let timerId = null;

/* =========================================================
   Setup
   ========================================================= */

/** Build an empty grid data structure. */
function createGrid() {
  grid = [];
  for (let r = 0; r < SIZE; r++) {
    const row = [];
    for (let c = 0; c < SIZE; c++) {
      row.push({ mine: false, revealed: false, flagged: false, adj: 0 });
    }
    grid.push(row);
  }
}

/** Create the 81 DOM buttons and wire up events. */
function buildBoard() {
  boardEl.innerHTML = '';
  cellEls = [];

  for (let r = 0; r < SIZE; r++) {
    const row = [];
    for (let c = 0; c < SIZE; c++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.dataset.row = r;
      btn.dataset.col = c;
      btn.setAttribute('role', 'gridcell');
      btn.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}`);

      btn.addEventListener('click', () => handleReveal(r, c));
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        handleFlag(r, c);
      });

      boardEl.appendChild(btn);
      row.push(btn);
    }
    cellEls.push(row);
  }
}

/** Reset everything and start a fresh game. */
function newGame() {
  clearInterval(timerId);
  timerId = null;

  firstClick = true;
  gameOver = false;
  flagsPlaced = 0;
  revealedSafe = 0;
  seconds = 0;
  score = 0;

  timerEl.textContent = '000';
  scoreEl.textContent = '0';
  mineCntEl.textContent = String(MINES);
  const t = localStorage.getItem('minesweeperBestTime');
  statusEl.textContent = 'Click any cell to start' + (t === null ? '' : ` · Best time ${t}s`);
  statusEl.className = 'status';

  createGrid();
  buildBoard();
}

/* =========================================================
   Mine placement & adjacency
   ========================================================= */

/** Return the list of valid neighbour coordinates around (r, c). */
function neighbours(r, c) {
  const list = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) list.push([nr, nc]);
    }
  }
  return list;
}

/** Randomly place the mines, keeping the first clicked cell safe. */
function placeMines(safeR, safeC) {
  let placed = 0;

  while (placed < MINES) {
    const r = Math.floor(Math.random() * SIZE);
    const c = Math.floor(Math.random() * SIZE);

    if (grid[r][c].mine) continue;            // already a mine
    if (r === safeR && c === safeC) continue; // never on the first click

    grid[r][c].mine = true;
    placed++;
  }

  // Pre-compute adjacent mine counts
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c].mine) continue;
      let count = 0;
      for (const [nr, nc] of neighbours(r, c)) {
        if (grid[nr][nc].mine) count++;
      }
      grid[r][c].adj = count;
    }
  }
}

/* =========================================================
   Timer & score
   ========================================================= */

function startTimer() {
  timerId = setInterval(() => {
    if (document.hidden || !document.hasFocus()) return;
    seconds++;
    timerEl.textContent = String(seconds).padStart(3, '0');
  }, 1000);
}

function addScore(points) {
  score += points;
  scoreEl.textContent = String(score);
}

/* =========================================================
   Player actions
   ========================================================= */

/** Left click / tap on a cell. */
function handleReveal(r, c) {
  if (gameOver) return;

  if (flagMode) {           // flag mode turns taps into flags
    handleFlag(r, c);
    return;
  }

  const cell = grid[r][c];
  if (cell.revealed || cell.flagged) return;

  // First click: place mines and start the clock
  if (firstClick) {
    firstClick = false;
    placeMines(r, c);
    startTimer();
    statusEl.textContent = 'Good luck!';
  }

  if (cell.mine) {
    cell.revealed = true;
    cellEls[r][c].classList.add('revealed', 'exploded');
    cellEls[r][c].textContent = '💣';
    endGame(false, r, c);
    return;
  }

  floodReveal(r, c);
  checkWin();
}

/** Right click (or flag mode) on a cell. */
function handleFlag(r, c) {
  if (gameOver) return;

  const cell = grid[r][c];
  if (cell.revealed) return;

  // Don't allow more flags than there are mines
  if (!cell.flagged && flagsPlaced >= MINES) return;

  cell.flagged = !cell.flagged;
  flagsPlaced += cell.flagged ? 1 : -1;

  const el = cellEls[r][c];
  el.classList.toggle('flagged', cell.flagged);
  el.textContent = cell.flagged ? '🚩' : '';

  mineCntEl.textContent = String(MINES - flagsPlaced);
}

/** Reveal a cell, flood-filling outward through zero-adjacent cells. */
function floodReveal(startR, startC) {
  const stack = [[startR, startC]];

  while (stack.length) {
    const [r, c] = stack.pop();
    const cell = grid[r][c];

    if (cell.revealed || cell.flagged || cell.mine) continue;

    cell.revealed = true;
    revealedSafe++;
    addScore(10);

    const el = cellEls[r][c];
    el.classList.add('revealed');
    el.textContent = '';

    if (cell.adj > 0) {
      el.textContent = String(cell.adj);
      el.classList.add('n' + cell.adj);
    } else {
      // Empty cell → expand to neighbours
      for (const [nr, nc] of neighbours(r, c)) {
        if (!grid[nr][nc].revealed) stack.push([nr, nc]);
      }
    }
  }
}

/* =========================================================
   Win / lose
   ========================================================= */

function checkWin() {
  if (revealedSafe === SAFE_CELLS) endGame(true);
}

function endGame(win, boomR = -1, boomC = -1) {
  if (win) window.px?.win();
  setTimeout(() => window.px?.score(score));
  gameOver = true;
  clearInterval(timerId);
  timerId = null;

  if (win) {
    // Flag every remaining mine for a tidy finish
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (grid[r][c].mine && !grid[r][c].flagged) {
          grid[r][c].flagged = true;
          cellEls[r][c].classList.add('flagged');
          cellEls[r][c].textContent = '🚩';
        }
      }
    }
    mineCntEl.textContent = '0';

    // Time bonus: faster = more points
    const bonus = Math.max(0, 500 - seconds * 5);
    addScore(bonus);

    statusEl.textContent = `🎉 You win! ${seconds}s — Score ${score} (+${bonus} bonus)`;
    try {
      const old = localStorage.getItem('minesweeperBestTime');
      if (old === null || seconds < Number(old)) { localStorage.setItem('minesweeperBestTime', seconds); statusEl.textContent += ' · New best time!'; }
      else statusEl.textContent += ` · Best ${old}s`;
    } catch (e) {}
    statusEl.className = 'status win';
    return;
  }

  // Loss: reveal all mines, mark incorrect flags
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = grid[r][c];
      const el = cellEls[r][c];

      if (cell.mine && !cell.flagged) {
        el.classList.add('revealed');
        el.textContent = '💣';
      } else if (!cell.mine && cell.flagged) {
        el.classList.add('revealed', 'wrong');
        el.textContent = '❌';
      }
    }
  }

  if (boomR >= 0) cellEls[boomR][boomC].classList.add('exploded');

  statusEl.textContent = `💥 Boom! You hit a mine. Score: ${score}`;
  statusEl.className = 'status lose';
}

/* =========================================================
   Controls
   ========================================================= */

restartBtn.addEventListener('click', newGame);

flagBtn.addEventListener('click', () => {
  flagMode = !flagMode;
  flagBtn.classList.toggle('active', flagMode);
  flagBtn.innerHTML = `🚩 Flag Mode: <strong>${flagMode ? 'On' : 'Off'}</strong>`;
});

/* ---------- Boot ---------- */
newGame();

// Keep an unfinished board for next time.
const BOARD_KEY = 'minesweeperBoard';
function saveBoard() {
  try {
    if (gameOver || (firstClick && !flagsPlaced)) localStorage.removeItem(BOARD_KEY);
    else localStorage.setItem(BOARD_KEY, JSON.stringify({ grid, firstClick, flagsPlaced, revealedSafe, seconds, score }));
  } catch (e) {}
}
(function restoreBoard() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(BOARD_KEY)); } catch (e) {}
  if (!s || !Array.isArray(s.grid) || s.grid.length !== SIZE) return;
  ({ grid, firstClick, flagsPlaced, revealedSafe, seconds, score } = s);
  grid.forEach((row, r) => row.forEach((cell, c) => {
    const el = cellEls[r][c];
    if (cell.flagged) { el.classList.add('flagged'); el.textContent = '🚩'; }
    else if (cell.revealed) { el.classList.add('revealed'); if (cell.adj) { el.textContent = cell.adj; el.classList.add('n' + cell.adj); } }
  }));
  timerEl.textContent = String(seconds).padStart(3, '0');
  scoreEl.textContent = score;
  mineCntEl.textContent = MINES - flagsPlaced;
  statusEl.textContent = 'Game restored';
  if (!firstClick) startTimer();
})();
['click', 'contextmenu'].forEach(t => document.addEventListener(t, saveBoard));
window.addEventListener('pagehide', saveBoard);
