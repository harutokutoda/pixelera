'use strict';
// Board: 64 cells. 0 empty, 1 red man, 2 red king, -1 white man, -2 white king.
const RED = 1, WHITE = -1, DRAW_PLIES = 80;

const isDark = i => ((i >> 3) + i % 8) % 2 === 1;
const initialBoard = () => Array.from({ length: 64 }, (_, i) =>
  !isDark(i) ? 0 : i < 24 ? WHITE : i >= 40 ? RED : 0);

function directions(piece) {
  if (Math.abs(piece) === 2) return [[-1,-1],[-1,1],[1,-1],[1,1]];
  return piece > 0 ? [[-1,-1],[-1,1]] : [[1,-1],[1,1]];
}
function offset(from, dr, dc) {
  const r = (from >> 3) + dr, c = from % 8 + dc;
  return r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1;
}
const crowns = (piece, to) => (piece === RED && to < 8) || (piece === WHITE && to >= 56);

// Every complete jump sequence for the piece on `from`.
function jumps(board, from, path = [from], caps = []) {
  const piece = board[from], found = [];
  for (const [dr, dc] of directions(piece)) {
    const mid = offset(from, dr, dc), to = offset(from, dr * 2, dc * 2);
    if (to < 0 || board[to] !== 0 || board[mid] * piece >= 0) continue;
    const next = board.slice();
    next[from] = next[mid] = 0;
    next[to] = piece;
    const p = [...path, to], c = [...caps, mid];
    // American rules: being crowned ends the turn.
    const more = crowns(piece, to) ? [] : jumps(next, to, p, c);
    found.push(...(more.length ? more : [{ path: p, caps: c }]));
  }
  return found;
}

function legalMoves(board, side) {
  const captures = [], steps = [];
  board.forEach((piece, from) => {
    if (piece * side <= 0) return;
    captures.push(...jumps(board, from));
    for (const [dr, dc] of directions(piece)) {
      const to = offset(from, dr, dc);
      if (to >= 0 && board[to] === 0) steps.push({ path: [from, to], caps: [] });
    }
  });
  return captures.length ? captures : steps;
}

// Applies a move, or only its first `hops` hops.
function applyMove(board, move, hops = move.path.length - 1) {
  const next = board.slice(), from = move.path[0], to = move.path[hops];
  const piece = next[from];
  next[from] = 0;
  move.caps.slice(0, hops).forEach(i => next[i] = 0);
  next[to] = crowns(piece, to) ? piece * 2 : piece;
  return next;
}

// ---------- AI ----------
function evaluate(board, side) {
  let score = 0;
  board.forEach((p, i) => {
    if (!p) return;
    const row = i >> 3, col = i % 8, man = Math.abs(p) === 1;
    let v = man ? 100 : 170;
    if (man) v += (p > 0 ? 7 - row : row) * 4;
    if (man && row === (p > 0 ? 7 : 0)) v += 12;      // guards the back row
    if (col === 0 || col === 7) v += 6;               // cannot be jumped on an edge
    if (row > 1 && row < 6 && col > 1 && col < 6) v += 8;
    score += p * side > 0 ? v : -v;
  });
  return score;
}

function search(board, side, depth, alpha, beta) {
  const moves = legalMoves(board, side);
  if (!moves.length) return -10000 - depth;
  // Never stop in the middle of an exchange.
  if (depth <= 0 && !moves[0].caps.length) return evaluate(board, side);
  for (const m of moves) {
    alpha = Math.max(alpha, -search(applyMove(board, m), -side, depth - 1, -beta, -alpha));
    if (alpha >= beta) break;
  }
  return alpha;
}

function chooseMove(board, side, level) {
  const moves = legalMoves(board, side);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  if (level === 'easy') return pick(moves);
  const score = m => {
    const next = applyMove(board, m);
    if (level === 'hard') return -search(next, -side, 6, -Infinity, Infinity);
    const to = m.path[m.path.length - 1];
    const risk = Math.max(0, ...legalMoves(next, -side).map(r => r.caps.length));
    const crowned = Math.abs(next[to]) > Math.abs(board[m.path[0]]);
    return m.caps.length * 10 + (crowned ? 8 : 0) - risk * 9;
  };
  const scored = moves.map(m => [score(m), m]);
  const best = Math.max(...scored.map(s => s[0]));
  return pick(scored.filter(s => s[0] === best))[1];
}

// ---------- Interface ----------
function startUI() {
  const $ = id => document.getElementById(id);
  const names = { [RED]: 'Red', [WHITE]: 'White' };
  const STORE = 'pixelera.checkers.stats';
  let game, timer, focus = 40;

  let stats = {};
  try { stats = JSON.parse(localStorage.getItem(STORE)) || {}; } catch {}
  const statsKey = () => game.mode === 'cpu' ? 'cpu-' + game.level : 'pvp';

  const squares = Array.from({ length: 64 }, (_, i) => {
    const b = document.createElement('button');
    b.className = isDark(i) ? 'sq dark' : 'sq';
    b.addEventListener('click', () => choose(i));
    b.addEventListener('focus', () => { focus = i; squares.forEach((s, j) => s.tabIndex = j === i ? 0 : -1); });
    $('board').append(b);
    return b;
  });

  function start(mode, level) {
    clearTimeout(timer); // cancels any pending computer move
    game = { mode, level, board: initialBoard(), turn: RED, moves: [], path: [],
      quiet: 0, seen: {}, last: [], over: null };
    $('toast').textContent = '';
    beginTurn();
  }

  const aiTurn = () => game.mode === 'cpu' && game.turn === WHITE;

  function beginTurn() {
    game.path = [];
    game.moves = legalMoves(game.board, game.turn);
    const key = game.board.join() + game.turn;
    game.seen[key] = (game.seen[key] || 0) + 1;
    if (!game.moves.length) finish(-game.turn);
    else if (game.seen[key] >= 3) finish(0, 'the position repeated three times');
    else if (game.quiet >= DRAW_PLIES) finish(0, '40 moves each without a capture or man advance');
    render();
    if (!game.over && aiTurn()) timer = setTimeout(playAI, 450);
  }

  function finish(winner, why) {
    game.over = { winner, why }; if (game.mode === 'cpu' && winner === RED) window.px?.win();
    const key = statsKey(), s = stats[key] = stats[key] || { red: 0, white: 0, draw: 0 };
    s[winner === RED ? 'red' : winner === WHITE ? 'white' : 'draw']++;
    try { localStorage.setItem(STORE, JSON.stringify(stats)); } catch {}
  }

  // Performs one hop; ends the turn once the sequence is complete.
  function hop(move) {
    const n = game.path.length;
    const shown = applyMove(game.board, move, n);
    game.path = move.path.slice(0, n + 1);
    if (move.caps.length) $('toast').textContent = `${names[game.turn]} captured a piece.`;
    else $('toast').textContent = '';
    if (n < move.path.length - 1) {
      if (!aiTurn()) $('toast').textContent += ' Keep jumping.';
      render();
      if (aiTurn()) timer = setTimeout(() => hop(move), 450);
      return;
    }
    const man = Math.abs(game.board[move.path[0]]) === 1;
    game.quiet = man || move.caps.length ? 0 : game.quiet + 1;
    if (man && crowns(game.board[move.path[0]], move.path[n])) $('toast').textContent += ` ${names[game.turn]} has a new king!`;
    game.board = applyMove(game.board, move);
    game.last = [move.path[0], move.path[n]];
    game.turn = -game.turn;
    beginTurn();
  }

  function playAI() { hop(chooseMove(game.board, game.turn, game.level)); }

  // Legal moves that match the hops made or selected so far.
  const matching = () => game.moves.filter(m => game.path.every((sq, k) => m.path[k] === sq));

  function choose(i) {
    if (game.over || aiTurn()) return;
    const n = game.path.length;
    const move = n && matching().find(m => m.path[n] === i);
    if (move) return hop(move);
    if (n > 1) return; // mid-jump: the same piece must continue
    if (game.moves.some(m => m.path[0] === i)) game.path = [i];
    else {
      game.path = [];
      if (game.board[i] * game.turn > 0)
        $('toast').textContent = game.moves[0].caps.length ? 'A capture is required.' : 'That piece cannot move.';
    }
    render();
  }

  function render() {
    const n = game.path.length, at = game.path[n - 1];
    const hints = n ? matching().map(m => m.path[n]) : [];
    // While a multi-jump is in progress, show the partial position.
    const view = n > 1 ? applyMove(game.board, matching()[0], n - 1) : game.board;
    const human = !game.over && !aiTurn();
    squares.forEach((sq, i) => {
      const p = view[i];
      sq.innerHTML = p ? `<span class="piece ${p > 0 ? 'red' : 'white'}${Math.abs(p) === 2 ? ' king' : ''}">${Math.abs(p) === 2 ? '♚\uFE0E' : ''}</span>` : '';
      sq.classList.toggle('sel', i === at);
      sq.classList.toggle('hint', human && hints.includes(i));
      sq.classList.toggle('last', game.last.includes(i));
      sq.classList.toggle('movable', human && !n && game.moves.some(m => m.path[0] === i));
      sq.tabIndex = i === focus ? 0 : -1;
      const what = p ? `${p > 0 ? 'red' : 'white'} ${Math.abs(p) === 2 ? 'king' : 'man'}` : 'empty';
      sq.setAttribute('aria-label', `${'abcdefgh'[i % 8]}${8 - (i >> 3)}, ${what}${hints.includes(i) ? ', legal destination' : ''}`);
    });
    try { localStorage.setItem('pixelera.checkers.game', game.over ? '' : JSON.stringify(game)); } catch (e) {}
    const o = game.over;
    const result = o && (o.winner ? `${names[o.winner]} wins!` : 'Draw');
    $('over').hidden = !o;
    $('result').textContent = result || '';
    $('status').textContent = o ? `${result}${o.why ? ': ' + o.why : ''}` :
      aiTurn() ? 'Computer is thinking…' :
      `${names[game.turn]} to move${game.moves[0].caps.length ? ' (capture required)' : ''}`;
    const s = stats[statsKey()] || { red: 0, white: 0, draw: 0 };
    $('stats').textContent = game.mode === 'cpu'
      ? `${game.level} record: ${s.red} won, ${s.white} lost, ${s.draw} drawn`
      : `Two-player record: Red ${s.red}, White ${s.white}, draws ${s.draw}`;
  }

  const newGame = () => start($('mode').value, $('level').value);
  $('new').addEventListener('click', newGame);
  $('restart').addEventListener('click', () => start(game.mode, game.level));
  $('again').addEventListener('click', () => start(game.mode, game.level));
  $('mode').addEventListener('change', () => $('level').disabled = $('mode').value === 'pvp');

  $('board').addEventListener('keydown', e => {
    const step = { ArrowUp: [-1,0], ArrowDown: [1,0], ArrowLeft: [0,-1], ArrowRight: [0,1] }[e.key];
    if (step) {
      e.preventDefault();
      const to = offset(focus, ...step);
      if (to >= 0) squares[to].focus();
    } else if (e.key === 'Escape' && game.path.length === 1) {
      game.path = [];
      render();
    }
  });
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('pixelera.checkers.game')); } catch (e) {}
  if (saved && saved.board && saved.board.length === 64) {
    game = saved;
    $('mode').value = game.mode; $('level').value = game.level; $('level').disabled = game.mode === 'pvp';
    game.seen[game.board.join() + game.turn]--; // beginTurn counts this position again
    beginTurn();
  } else newGame();
}

if (typeof document !== 'undefined') startUI();
else module.exports = { initialBoard, legalMoves, applyMove, chooseMove };
