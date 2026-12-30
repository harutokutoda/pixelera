"use strict";

/* ---------- Puzzle logic (no DOM) ---------- */
const CLUES = { easy: 42, medium: 34, hard: 28 };
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const copy = g => g.map(row => [...row]);

/* All 20 cells sharing a row, column or box with (r, c). */
function peers(r, c) {
  const out = [];
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    const box = Math.floor(y / 3) === Math.floor(r / 3) && Math.floor(x / 3) === Math.floor(c / 3);
    if ((y !== r || x !== c) && (y === r || x === c || box)) out.push([y, x]);
  }
  return out;
}
const PEERS = Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => peers(r, c)));
const isSafe = (g, r, c, v) => PEERS[r][c].every(([y, x]) => g[y][x] !== v);
const isValid = g => g.every((row, r) => row.every((v, c) => !v || isSafe(g, r, c, v)));

/* Backtracking on the most constrained cell. Stops once `limit` solutions are found. */
function solve(grid, limit = 2, random = false) {
  const g = copy(grid), found = [];
  if (!isValid(g)) return found;
  (function search() {
    let best = null;
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
      if (g[r][c]) continue;
      const options = DIGITS.filter(v => isSafe(g, r, c, v));
      if (!best || options.length < best.options.length) best = { r, c, options };
    }
    if (!best) { found.push(copy(g)); return; }
    for (const v of random ? shuffle(best.options) : best.options) {
      g[best.r][best.c] = v;
      search();
      g[best.r][best.c] = 0;
      if (found.length >= limit) return;
    }
  })();
  return found;
}

/* Remove clues only while the solution stays unique; retry if short of the target. */
function generate(level) {
  let best;
  for (let attempt = 0; attempt < 12; attempt++) {
    const solution = solve(Array.from({ length: 9 }, () => Array(9).fill(0)), 1, true)[0];
    const puzzle = copy(solution);
    let clues = 81;
    for (const i of shuffle([...Array(81).keys()])) {
      if (clues === CLUES[level]) break;
      const r = Math.floor(i / 9), c = i % 9, v = puzzle[r][c];
      puzzle[r][c] = 0;
      if (solve(puzzle).length === 1) clues--;
      else puzzle[r][c] = v;
    }
    if (!best || clues < best.clues) best = { puzzle, solution, clues };
    if (clues === CLUES[level]) break;
  }
  return best;
}

if (typeof module !== "undefined") module.exports = { CLUES, generate, solve, isValid, isSafe };

/* ---------- Interface ---------- */
if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  const KEY = "pixelera.sudoku";
  let state, sel = [0, 0], noteMode = false;

  const cells = Array.from({ length: 81 }, (_, i) => {
    const el = document.createElement("button");
    el.className = "cell";
    el.addEventListener("click", () => select(Math.floor(i / 9), i % 9));
    $("board").append(el);
    return el;
  });
  const pad = DIGITS.map(v => {
    const el = document.createElement("button");
    el.textContent = v;
    el.onclick = () => enter(v);
    $("pad").append(el);
    return el;
  });

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      const ok = s && CLUES[s.level] && [s.puzzle, s.solution, s.grid, s.notes].every(g => g.length === 9 && g.every(row => row.length === 9));
      return ok ? s : null;
    } catch { return null; }
  }
  const clock = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const blank = () => Array.from({ length: 9 }, () => Array(9).fill(0));

  function reset(base) {
    const { level, puzzle, solution } = base;
    state = { level, puzzle, solution, grid: copy(puzzle), notes: blank(), hinted: blank(), history: [], mistakes: 0, hints: 0, time: 0, done: false };
    if ($("win").open) $("win").close();
    render();
    save();
  }
  function newPuzzle() {
    const level = $("level").value;
    reset({ level, ...generate(level) });
  }

  function select(r, c) {
    sel = [r, c];
    render();
    cells[r * 9 + c].focus();
  }

  const snapshot = (r, c) => [r, c, state.grid[r][c], state.notes[r][c], state.hinted[r][c]];
  const editable = (r, c) => !state.done && !state.puzzle[r][c];

  /* Writes a final digit and clears that note from peers, as one undo step. */
  function place(r, c, v, hinted = 0) {
    const touched = PEERS[r][c].filter(([y, x]) => state.notes[y][x] & (1 << v));
    state.history.push([snapshot(r, c), ...touched.map(([y, x]) => snapshot(y, x))]);
    touched.forEach(([y, x]) => state.notes[y][x] &= ~(1 << v));
    state.grid[r][c] = v;
    state.notes[r][c] = 0;
    state.hinted[r][c] = hinted;
  }

  function enter(v) {
    const [r, c] = sel;
    if (!editable(r, c)) return;
    if (noteMode) {
      if (state.grid[r][c]) return;
      state.history.push([snapshot(r, c)]);
      state.notes[r][c] ^= 1 << v;
    } else {
      if (state.grid[r][c] === v) return;
      place(r, c, v);
      if (v !== state.solution[r][c]) state.mistakes++;
    }
    update();
  }

  function erase() {
    const [r, c] = sel;
    if (!editable(r, c) || (!state.grid[r][c] && !state.notes[r][c])) return;
    state.history.push([snapshot(r, c)]);
    state.grid[r][c] = state.notes[r][c] = state.hinted[r][c] = 0;
    update();
  }

  function undo() {
    if (state.done || !state.history.length) return;
    const step = state.history.pop();
    for (const [r, c, v, n, h] of step) {
      state.grid[r][c] = v;
      state.notes[r][c] = n;
      state.hinted[r][c] = h;
    }
    sel = [step[0][0], step[0][1]];
    update();
  }

  /* Fills the selected cell if it is empty or wrong, otherwise the first such cell. */
  function hint() {
    if (state.done) return;
    const wrong = ([r, c]) => state.grid[r][c] !== state.solution[r][c];
    const target = wrong(sel) ? sel : cells.map((_, i) => [Math.floor(i / 9), i % 9]).find(wrong);
    if (!target) return;
    const [r, c] = sel = target;
    place(r, c, state.solution[r][c], 1);
    state.hints++;
    update();
  }

  function update() {
    state.done = state.grid.every((row, r) => row.every((v, c) => v === state.solution[r][c])); if (state.done && !state.counted) { state.counted = true; window.px?.win(); }
    render();
    save();
    if (state.done) {
      $("summary").textContent = `${state.level[0].toUpperCase() + state.level.slice(1)} puzzle finished in ${clock(state.time)}, with ${state.mistakes} mistakes and ${state.hints} hints.`;
      $("win").showModal();
    }
  }

  function render() {
    const [sr, sc] = sel, chosen = state.grid[sr][sc];
    cells.forEach((el, i) => {
      const r = Math.floor(i / 9), c = i % 9, v = state.grid[r][c], n = state.notes[r][c];
      const selected = r === sr && c === sc;
      const conflict = v && !isSafe(state.grid, r, c, v);
      el.className = "cell";
      el.classList.toggle("clue", !!state.puzzle[r][c]);
      el.classList.toggle("hinted", !!state.hinted[r][c]);
      el.classList.toggle("peer", PEERS[sr][sc].some(([y, x]) => y === r && x === c));
      el.classList.toggle("same", !!chosen && v === chosen);
      el.classList.toggle("conflict", !!conflict);
      el.classList.toggle("selected", selected);
      el.tabIndex = selected ? 0 : -1;
      if (v) el.textContent = v;
      else el.innerHTML = n ? `<span class="marks">${DIGITS.map(d => `<span>${n & (1 << d) ? d : ""}</span>`).join("")}</span>` : "";
      const notes = DIGITS.filter(d => n & (1 << d)).join(" ");
      el.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}: ${v || (notes ? "notes " + notes : "empty")}${state.puzzle[r][c] ? ", clue" : ""}${conflict ? ", conflict" : ""}`);
    });
    pad.forEach(b => b.disabled = state.done);
    $("level").value = state.level;
    $("mistakes").textContent = state.mistakes;
    $("hints").textContent = state.hints;
    $("time").textContent = clock(state.time);
    $("undo").disabled = state.done || !state.history.length;
    $("erase").disabled = $("hint").disabled = state.done;
  }

  function toggleNotes() {
    noteMode = !noteMode;
    $("notes").setAttribute("aria-pressed", noteMode);
    $("notes").textContent = `Notes: ${noteMode ? "on" : "off"}`;
  }

  $("new").onclick = $("again").onclick = $("level").onchange = newPuzzle;
  $("restart").onclick = () => reset(state);
  $("notes").onclick = toggleNotes;
  $("erase").onclick = erase;
  $("undo").onclick = undo;
  $("hint").onclick = hint;
  $("close").onclick = () => $("win").close();

  document.addEventListener("keydown", e => {
    if ($("win").open || e.target.tagName === "SELECT") return;
    const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === "z") undo();
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (move) select((sel[0] + move[0] + 9) % 9, (sel[1] + move[1] + 9) % 9);
    else if (/^[1-9]$/.test(e.key)) enter(Number(e.key));
    else if (e.key === "Backspace" || e.key === "Delete") erase();
    else if (key === "n") toggleNotes();
    else return;
    e.preventDefault();
  });

  setInterval(() => {
    if (state.done || document.hidden || !document.hasFocus()) return;
    state.time++;
    $("time").textContent = clock(state.time);
    save();
  }, 1000);

  state = load();
  if (state) render();
  else newPuzzle();
}
