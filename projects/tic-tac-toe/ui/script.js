/* ============================================================
   Pixelera · Tic-Tac-Toe — script.js (corrected)
   ============================================================ */

(function () {
  'use strict';

  /* ----------------------------------------------------------
     Constants
     ---------------------------------------------------------- */
  const WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  const STORAGE_KEY = 'pixelera-ttt-stats-v1';

  /* ----------------------------------------------------------
     DOM references — must match IDs in index.html exactly
     ---------------------------------------------------------- */
  const boardEl         = document.getElementById('board');
  const statusEl        = document.getElementById('status');
  const statusTextEl    = document.getElementById('statusText');
  const thinkingEl      = document.getElementById('thinking');
  const scoreXEl        = document.getElementById('scoreX');
  const scoreOEl        = document.getElementById('scoreO');
  const scoreDrawsEl    = document.getElementById('scoreDraws');
  const xLabelEl        = document.getElementById('xLabel');
  const oLabelEl        = document.getElementById('oLabel');
  const restartBtn      = document.getElementById('restartBtn');
  const newMatchBtn     = document.getElementById('newMatchBtn');
  const modeGroup       = document.getElementById('modeGroup');
  const diffGroup       = document.getElementById('diffGroup');
  const markGroup       = document.getElementById('markGroup');
  const difficultyGroup = document.getElementById('difficultyGroup');
  const markGroupWrap   = document.getElementById('markGroupWrap');

  /* ----------------------------------------------------------
     Game state
     ---------------------------------------------------------- */
  const state = {
    board: Array(9).fill(null),
    currentPlayer: 'X',
    gameOver: false,
    mode: 'pvp',
    difficulty: 'medium',
    playerMark: 'X',
    stats: {
      pvp: { xWins: 0, oWins: 0, draws: 0 },
      pvc: { playerWins: 0, cpuWins: 0, draws: 0 }
    },
    aiTimer: null,
    aiActive: false,
    cells: []
  };

  /* ----------------------------------------------------------
     Audio
     ---------------------------------------------------------- */
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx) {
      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type, volume) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(volume || 0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {}
  }

  function playWinSound() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach(function (f, i) {
      setTimeout(function () { playTone(f, 0.18, 'square', 0.07); }, i * 90);
    });
  }

  /* ----------------------------------------------------------
     LocalStorage
     ---------------------------------------------------------- */
  function loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && data.pvp) {
        state.stats.pvp = {
          xWins: Number(data.pvp.xWins) || 0,
          oWins: Number(data.pvp.oWins) || 0,
          draws: Number(data.pvp.draws) || 0
        };
      }
      if (data && data.pvc) {
        state.stats.pvc = {
          playerWins: Number(data.pvc.playerWins) || 0,
          cpuWins: Number(data.pvc.cpuWins) || 0,
          draws: Number(data.pvc.draws) || 0
        };
      }
    } catch (e) {}
  }

  function saveStats() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.stats)); } catch (e) {}
  }

  /* ----------------------------------------------------------
     Board construction
     ---------------------------------------------------------- */
  function cellLabel(index, mark) {
    const row = Math.floor(index / 3) + 1;
    const col = (index % 3) + 1;
    return 'Row ' + row + ', Column ' + col + ', ' + (mark ? mark : 'empty');
  }

  function buildBoard() {
    boardEl.innerHTML = '';
    state.cells = [];
    for (let i = 0; i < 9; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.dataset.index = String(i);
      btn.setAttribute('aria-label', cellLabel(i, null));

      const mark = document.createElement('span');
      mark.className = 'mark';
      btn.appendChild(mark);

      btn.addEventListener('click', (function (idx) {
        return function () { handleCellClick(idx); };
      })(i));
      btn.addEventListener('keydown', handleCellKeydown);

      boardEl.appendChild(btn);
      state.cells.push(btn);
    }
  }

  function handleCellKeydown(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const row = Math.floor(idx / 3);
    const col = idx % 3;
    let next = null;
    switch (e.key) {
      case 'ArrowUp':    next = ((row + 2) % 3) * 3 + col; break;
      case 'ArrowDown':  next = ((row + 1) % 3) * 3 + col; break;
      case 'ArrowLeft':  next = row * 3 + ((col + 2) % 3); break;
      case 'ArrowRight': next = row * 3 + ((col + 1) % 3); break;
      default: return;
    }
    e.preventDefault();
    const open = [...Array(9)].map((_, i) => (next + i) % 9).find(i => !state.cells[i].disabled);
    if (open !== undefined) state.cells[open].focus();
  }

  /* ----------------------------------------------------------
     Status
     ---------------------------------------------------------- */
  function setStatus(text, type) {
    statusEl.className = 'status' + (type ? ' type-' + type : '');
    statusTextEl.textContent = text;
    thinkingEl.classList.toggle('show', type === 'think');
  }

  function updateStatusForTurn() {
    if (state.gameOver) return;
    const isPlayerTurn = state.mode === 'pvp' || state.currentPlayer === state.playerMark;
    if (!isPlayerTurn) {
      setStatus('CPU THINKING', 'think');
    } else {
      setStatus(state.currentPlayer + "'S TURN", state.currentPlayer === 'X' ? 'x-turn' : 'o-turn');
    }
  }

  /* ----------------------------------------------------------
     Game flow
     ---------------------------------------------------------- */
  function startGame() {
    if (state.aiTimer) { clearTimeout(state.aiTimer); state.aiTimer = null; }
    state.aiActive = false;
    state.board = Array(9).fill(null);
    state.gameOver = false;
    state.currentPlayer = 'X';

    for (let i = 0; i < 9; i++) {
      const c = state.cells[i];
      c.className = 'cell';
      c.disabled = false;
      c.querySelector('.mark').textContent = '';
      c.setAttribute('aria-label', cellLabel(i, null));
    }

    thinkingEl.classList.remove('show');
    updateStatusForTurn();

    if (state.mode === 'pvc' && state.currentPlayer !== state.playerMark) {
      scheduleAI();
    }
  }

  function handleCellClick(index) {
    if (state.gameOver) return;
    if (state.board[index] !== null) return;
    if (state.mode === 'pvc') {
      if (state.aiActive) return;
      if (state.currentPlayer !== state.playerMark) return;
    }
    makeMove(index);
  }

  function makeMove(index) {
    const mark = state.currentPlayer;
    state.board[index] = mark;

    const cell = state.cells[index];
    cell.classList.add('filled', mark.toLowerCase());
    cell.querySelector('.mark').textContent = mark;
    cell.setAttribute('aria-label', cellLabel(index, mark));
    cell.disabled = true;

    playTone(mark === 'X' ? 560 : 460, 0.08, 'square', 0.07);

    const result = evaluateBoard(state.board);

    if (result.winner) {
      state.gameOver = true;
      highlightWin(result.line);
      updateStats(result.winner); if (state.mode === 'pvc' && result.winner === state.playerMark) window.px?.win();
      setStatus(result.winner + ' WINS!', 'win');
      playWinSound();
      disableAllCells();
      return;
    }

    if (result.draw) {
      state.gameOver = true;
      updateStats(null);
      setStatus("IT'S A DRAW", 'draw');
      playTone(220, 0.3, 'sine', 0.09);
      disableAllCells();
      return;
    }

    state.currentPlayer = mark === 'X' ? 'O' : 'X';
    updateStatusForTurn();

    if (state.mode === 'pvc' && state.currentPlayer !== state.playerMark) {
      scheduleAI();
    }
  }

  function disableAllCells() {
    state.cells.forEach(function (c) { c.disabled = true; });
  }

  function highlightWin(line) {
    line.forEach(function (i) { state.cells[i].classList.add('win'); });
  }

  /* ----------------------------------------------------------
     Board evaluation
     ---------------------------------------------------------- */
  function evaluateBoard(board) {
    for (let i = 0; i < WIN_LINES.length; i++) {
      const line = WIN_LINES[i];
      const a = line[0], b = line[1], c = line[2];
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: line, draw: false };
      }
    }
    let full = true;
    for (let i = 0; i < 9; i++) { if (board[i] === null) { full = false; break; } }
    return { winner: null, line: null, draw: full };
  }

  /* ----------------------------------------------------------
     AI
     ---------------------------------------------------------- */
  function scheduleAI() {
    if (state.gameOver) return;
    if (state.aiActive) return;

    state.aiActive = true;
    setStatus('CPU THINKING', 'think');

    const delay = 450 + Math.random() * 400;
    state.aiTimer = setTimeout(function () {
      state.aiTimer = null;
      if (state.gameOver) { state.aiActive = false; return; }

      const move = chooseAIMove();
      state.aiActive = false;
      if (move === null || move === undefined) return;
      makeMove(move);
    }, delay);
  }

  function chooseAIMove() {
    const board = state.board.slice();
    const aiMark = state.playerMark === 'X' ? 'O' : 'X';
    const humanMark = state.playerMark;

    const available = [];
    for (let i = 0; i < 9; i++) if (board[i] === null) available.push(i);
    if (available.length === 0) return null;

    if (state.difficulty === 'easy') {
      return available[Math.floor(Math.random() * available.length)];
    }
    if (state.difficulty === 'medium') {
      if (Math.random() < 0.5) {
        return available[Math.floor(Math.random() * available.length)];
      }
      return findBestMove(board, aiMark, humanMark);
    }
    return findBestMove(board, aiMark, humanMark);
  }

  function findBestMove(board, aiMark, humanMark) {
    const available = [];
    for (let i = 0; i < 9; i++) if (board[i] === null) available.push(i);
    if (available.length === 0) return null;

    let bestScore = -Infinity;
    let bestMove = available[0];
    for (let k = 0; k < available.length; k++) {
      const i = available[k];
      board[i] = aiMark;
      const score = minimax(board, humanMark, aiMark, humanMark, 1);
      board[i] = null;
      if (score > bestScore) { bestScore = score; bestMove = i; }
    }
    return bestMove;
  }

  function minimax(board, playerToMove, aiMark, humanMark, depth) {
    const result = evaluateBoard(board);
    if (result.winner === aiMark)    return 10 - depth;
    if (result.winner === humanMark) return depth - 10;
    if (result.draw)                 return 0;

    const available = [];
    for (let i = 0; i < 9; i++) if (board[i] === null) available.push(i);

    if (playerToMove === aiMark) {
      let best = -Infinity;
      for (let k = 0; k < available.length; k++) {
        const i = available[k];
        board[i] = aiMark;
        const score = minimax(board, humanMark, aiMark, humanMark, depth + 1);
        board[i] = null;
        if (score > best) best = score;
      }
      return best;
    } else {
      let best = Infinity;
      for (let k = 0; k < available.length; k++) {
        const i = available[k];
        board[i] = humanMark;
        const score = minimax(board, aiMark, aiMark, humanMark, depth + 1);
        board[i] = null;
        if (score < best) best = score;
      }
      return best;
    }
  }

  /* ----------------------------------------------------------
     Stats + scoreboard
     ---------------------------------------------------------- */
  function updateStats(winner) {
    if (state.mode === 'pvp') {
      if (winner === 'X')      state.stats.pvp.xWins++;
      else if (winner === 'O') state.stats.pvp.oWins++;
      else                     state.stats.pvp.draws++;
    } else {
      if (winner && winner === state.playerMark) state.stats.pvc.playerWins++;
      else if (winner)                           state.stats.pvc.cpuWins++;
      else                                       state.stats.pvc.draws++;
    }
    saveStats();
    renderScoreboard();
    bumpScores();
  }

  function bumpScores() {
    [scoreXEl, scoreOEl, scoreDrawsEl].forEach(function (el) {
      if (!el) return;
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    });
  }

  function renderScoreboard() {
    if (state.mode === 'pvp') {
      xLabelEl.textContent = 'X WINS';
      oLabelEl.textContent = 'O WINS';
      scoreXEl.textContent = String(state.stats.pvp.xWins);
      scoreOEl.textContent = String(state.stats.pvp.oWins);
      scoreDrawsEl.textContent = String(state.stats.pvp.draws);
    } else {
      const pm = state.playerMark;
      if (pm === 'X') {
        xLabelEl.textContent = 'YOU · X';
        oLabelEl.textContent = 'CPU · O';
        scoreXEl.textContent = String(state.stats.pvc.playerWins);
        scoreOEl.textContent = String(state.stats.pvc.cpuWins);
      } else {
        xLabelEl.textContent = 'CPU · X';
        oLabelEl.textContent = 'YOU · O';
        scoreXEl.textContent = String(state.stats.pvc.cpuWins);
        scoreOEl.textContent = String(state.stats.pvc.playerWins);
      }
      scoreDrawsEl.textContent = String(state.stats.pvc.draws);
    }
  }

  /* ----------------------------------------------------------
     Controls visibility + segmented state
     ---------------------------------------------------------- */
  function updateControlsVisibility() {
    const isPvc = state.mode === 'pvc';
    difficultyGroup.style.display = isPvc ? '' : 'none';
    markGroupWrap.style.display   = isPvc ? '' : 'none';
  }

  function updateSegmented(group, activeBtn) {
    const btns = group.querySelectorAll('.seg-btn');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      const isActive = b === activeBtn;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  }

  /* ----------------------------------------------------------
     Events
     ---------------------------------------------------------- */
  function wireEvents() {
    modeGroup.addEventListener('click', function (e) {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const mode = btn.dataset.mode;
      if (!mode || mode === state.mode) return;
      state.mode = mode;
      updateSegmented(modeGroup, btn);
      updateControlsVisibility();
      renderScoreboard();
      startGame();
    });

    diffGroup.addEventListener('click', function (e) {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const diff = btn.dataset.diff;
      if (!diff || diff === state.difficulty) return;
      state.difficulty = diff;
      updateSegmented(diffGroup, btn);
    });

    markGroup.addEventListener('click', function (e) {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const mark = btn.dataset.mark;
      if (!mark || mark === state.playerMark) return;
      state.playerMark = mark;
      updateSegmented(markGroup, btn);
      renderScoreboard();
      startGame();
    });

    restartBtn.addEventListener('click', function () { startGame(); });

    newMatchBtn.addEventListener('click', function () {
      if (state.mode === 'pvp') {
        state.stats.pvp = { xWins: 0, oWins: 0, draws: 0 };
      } else {
        state.stats.pvc = { playerWins: 0, cpuWins: 0, draws: 0 };
      }
      saveStats();
      renderScoreboard();
      startGame();
    });
  }

  /* ----------------------------------------------------------
     Init
     ---------------------------------------------------------- */
  function init() {
    loadStats();
    buildBoard();
    renderScoreboard();
    updateControlsVisibility();
    wireEvents();
    startGame();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
