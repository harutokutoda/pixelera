"use strict";

/* ---------- Game logic (no DOM) ---------- */
const ROWS = 6, COLS = 7; // row 0 is the top

const createBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(0));

function lowestRow(board, col) {
  if (!Number.isInteger(col) || col < 0 || col >= COLS) return -1;
  for (let r = ROWS - 1; r >= 0; r--) if (!board[r][col]) return r;
  return -1;
}

/* Cells forming 4+ in a row through (row, col); empty if no win. */
function winningCells(board, row, col) {
  const player = board[row][col], won = [];
  if (!player) return won;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [[row, col]];
    for (const s of [1, -1]) {
      let r = row + dr * s, c = col + dc * s;
      while (board[r]?.[c] === player) {
        line.push([r, c]);
        r += dr * s; c += dc * s;
      }
    }
    if (line.length >= 4) won.push(...line);
  }
  return won;
}

function isWinningMove(board, col, player) {
  const row = lowestRow(board, col);
  if (row < 0) return false;
  board[row][col] = player;
  const win = winningCells(board, row, col).length > 0;
  board[row][col] = 0;
  return win;
}

/* Win, else block, else a safe column near the centre. */
function chooseMove(board, me) {
  const foe = 3 - me;
  const open = [3, 2, 4, 1, 5, 0, 6].filter(c => lowestRow(board, c) >= 0);
  const urgent = open.find(c => isWinningMove(board, c, me)) ?? open.find(c => isWinningMove(board, c, foe));
  if (urgent !== undefined) return urgent;
  // Avoid moves that let the opponent win on top of our disc.
  const safe = open.filter(c => {
    const r = lowestRow(board, c);
    board[r][c] = me;
    const gift = isWinningMove(board, c, foe);
    board[r][c] = 0;
    return !gift;
  });
  const pool = safe.length ? safe : open;
  return pool[Math.floor(Math.random() ** 2 * pool.length)]; // favours centre
}

if (typeof module !== "undefined") module.exports = { createBoard, lowestRow, winningCells, chooseMove };

/* ---------- Interface ---------- */
if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  const boardEl = $("board"), dialog = $("over");
  const names = ["", "Red", "Yellow"];
  let board, current, moves, over, busy, timer, scores, starter, selected = 3;

  const vsCpu = () => $("mode").value === "cpu";
  const human = () => Number($("color").value);
  const isCpuTurn = () => vsCpu() && current !== human();
  const label = p => !vsCpu() ? names[p] : p === human() ? "You" : "Computer";
  const disc = p => `<span class="disc p${p}"></span>`;

  const columns = Array.from({ length: COLS }, (_, c) => {
    const el = document.createElement("button");
    el.className = "col";
    el.innerHTML = `<span class="preview">${disc(1)}</span>` + '<span class="cell"></span>'.repeat(ROWS);
    el.addEventListener("click", () => { select(c); if (!isCpuTurn()) play(c); });
    el.addEventListener("pointerenter", () => select(c));
    el.addEventListener("focus", () => select(c));
    boardEl.append(el);
    return el;
  });

  function select(c) {
    selected = c;
    columns.forEach((el, i) => el.classList.toggle("sel", i === c));
  }

  function render(status) {
    const locked = over || busy || isCpuTurn();
    columns.forEach((el, c) => {
      const full = lowestRow(board, c) < 0;
      el.disabled = over || full;
      el.setAttribute("aria-label", `Column ${c + 1}${full ? ", full" : ""}`);
      const ghost = el.querySelector(".preview .disc");
      ghost.className = `disc p${current}`;
      ghost.hidden = locked;
    });
    for (const p of [1, 2]) {
      $("name" + p).textContent = label(p);
      $("score" + p).textContent = scores[p];
      $("p" + p).classList.toggle("active", !over && current === p);
    }
    $("moves").textContent = moves;
    $("rematch").hidden = !over;
    $("status").textContent = status || (isCpuTurn() ? "Computer is thinking…" : vsCpu() ? "Your turn" : `${names[current]}’s turn`);
  }

  function play(col) {
    const row = lowestRow(board, col);
    if (over || busy || row < 0) return;
    board[row][col] = current;
    moves++;
    busy = true;
    const cell = columns[col].children[row + 1];
    cell.innerHTML = disc(current);
    cell.firstChild.classList.add("drop");
    cell.firstChild.style.setProperty("--from", `-${(row + 1) * 116}%`);
    render();
    timer = setTimeout(() => finishMove(row, col), 460);
  }

  function finishMove(row, col) {
    busy = false;
    columns[col].children[row + 1].firstChild.classList.remove("drop");
    const win = winningCells(board, row, col);
    if (win.length || moves === ROWS * COLS) return endGame(win);
    current = 3 - current;
    render();
    cpuMove();
  }

  function cpuMove() {
    if (!isCpuTurn()) return;
    timer = setTimeout(() => play(chooseMove(board, current)), 500);
  }

  function endGame(win) {
    over = true;
    win.forEach(([r, c]) => columns[c].children[r + 1].firstChild.classList.add("win"));
    if (win.length) scores[current]++; if (win.length && vsCpu() && current === human()) window.px?.win();
    const title = !win.length ? "Draw game" : !vsCpu() ? `${names[current]} wins` : current === human() ? "You win" : "Computer wins";
    $("result").textContent = title;
    $("summary").textContent = win.length ? `Four connected after ${moves} moves.` : "The board is full.";
    render(title);
    timer = setTimeout(() => dialog.showModal(), 900);
  }

  function newRound() {
    clearTimeout(timer);
    if (dialog.open) dialog.close();
    board = createBoard();
    current = starter;
    moves = 0;
    over = busy = false;
    columns.forEach(el => el.querySelectorAll(".cell").forEach(cell => cell.innerHTML = ""));
    render();
    cpuMove();
  }

  function restart() {
    scores = [0, 0, 0];
    starter = 1;
    $("colorWrap").hidden = !vsCpu();
    newRound();
  }

  function rematch() {
    starter = 3 - starter;
    newRound();
  }

  $("restart").onclick = restart;
  $("mode").onchange = $("color").onchange = restart;
  $("rematch").onclick = $("again").onclick = rematch;
  $("view").onclick = () => dialog.close();
  document.addEventListener("keydown", e => {
    if (dialog.open || e.target.tagName === "SELECT" || !/^[1-7]$/.test(e.key) || isCpuTurn()) return;
    select(e.key - 1);
    play(e.key - 1);
  });
  restart();
}
