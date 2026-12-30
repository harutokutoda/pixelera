/* Memory Match — Pixelera */
(() => {
  'use strict';

  // ===== Configuration =====
  const LEVELS = {
    easy:   { name: 'EASY',   cols: 4, rows: 3, pairs: 6 },
    medium: { name: 'MEDIUM', cols: 4, rows: 4, pairs: 8 },
    hard:   { name: 'HARD',   cols: 6, rows: 4, pairs: 12 }
  };

  const MISMATCH_DELAY = 850;
  const WIN_DELAY = 700;
  const STORAGE_KEY = 'pixelera.memoryMatch.records';

  // Original pixel art: "#" = main colour, "o" = accent, "." = empty.
  const SYMBOLS = [
    { name: 'Heart', main: '#e8245c', accent: '#ff9dbb', art: [
      '.##...##.', '#oo#.####', '#o#######', '#########', '.#######.',
      '..#####..', '...###...', '....#....'] },
    { name: 'Star', main: '#f2a900', accent: '#ffe27a', art: [
      '....#....', '...#o#...', '...#o#...', '####o####', '.##ooo##.',
      '..#####..', '..##.##..', '.##...##.'] },
    { name: 'Gem', main: '#0aa8c2', accent: '#8ff3ff', art: [
      '..#####..', '.#oo####.', '#oo######', '#########', '.#######.',
      '..#####..', '...###...', '....#....'] },
    { name: 'Crown', main: '#d98200', accent: '#e8245c', art: [
      '....#....', '#..###..#', '##.###.##', '#########', '#########',
      '##o#o#o##', '#########'] },
    { name: 'Key', main: '#8a5a12', accent: '#f2b632', art: [
      '..###....', '.#ooo#...', '.#o.o#...', '.#ooo#...', '..###....',
      '...#.....', '...###...', '...#.....', '...##....'] },
    { name: 'Potion', main: '#4b3a8f', accent: '#b94dff', art: [
      '...###...', '...#.#...', '...#.#...', '..#...#..', '.#ooooo#.',
      '#oo.oooo#', '#ooooooo#', '.#ooooo#.', '..#####..'] },
    { name: 'Lightning', main: '#e56b00', accent: '#ffcf33', art: [
      '.....##..', '....#o#..', '...#o#...', '..#oo###.', '.###oo#..',
      '...#o#...', '..#o#....', '..##.....'] },
    { name: 'Moon', main: '#3f51c9', accent: '#8c9bff', art: [
      '...####..', '..##o....', '.##o.....', '.#oo.....', '.#oo.....',
      '.##oo....', '..##ooo#.', '...#####.'] },
    { name: 'Rocket', main: '#44506e', accent: '#ff5a36', art: [
      '....#....', '...###...', '..##.##..', '..#...#..', '..##.##..',
      '.#######.', '##.###.##', '#..ooo..#', '....o....'] },
    { name: 'Skull', main: '#2b2540', accent: '#8b84a8', art: [
      '..#####..', '.#######.', '#########', '#..###..#', '#..###..#',
      '####.####', '.#######.', '..#o#o#..'] },
    { name: 'Apple', main: '#d62828', accent: '#1f9d45', art: [
      '.....oo..', '....oo...', '.###o###.', '#########', '#.#######',
      '#.#######', '#########', '.#######.', '..##.##..'] },
    { name: 'Sword', main: '#53637f', accent: '#b5651d', art: [
      '.......##', '......###', '.....###.', '....###..', '.o.###...',
      '.oo##....', '..oo.....', '.o.oo....', 'o....o...'] }
  ];

  // ===== DOM =====
  const $ = (id) => document.getElementById(id);
  const el = {
    app: $('app'), menu: $('menu'), game: $('game'), board: $('board'),
    difficultyList: $('difficultyList'),
    moves: $('moves'), time: $('time'), pairs: $('pairs'),
    progress: $('progress'), progressFill: $('progressFill'),
    levelName: $('levelName'), recordText: $('recordText'),
    startBtn: $('startBtn'), pauseBtn: $('pauseBtn'), restartBtn: $('restartBtn'),
    newGameBtn: $('newGameBtn'), resumeBtn: $('resumeBtn'),
    playAgainBtn: $('playAgainBtn'), menuBtn: $('menuBtn'),
    pauseOverlay: $('pauseOverlay'), winOverlay: $('winOverlay'),
    stars: $('stars'), badge: $('badge'), announcer: $('announcer')
  };

  // Hard mode turns into 4 × 6 on upright phones so cards stay tappable.
  const narrowScreen = window.matchMedia('(max-width: 560px) and (orientation: portrait)');

  // ===== State =====
  let selectedLevel = 'easy';
  let game = null;
  let tickId = null;
  let mismatchId = null;
  let winId = null;

  // ===== Records =====
  const isPositive = (n) => Number.isFinite(n) && n > 0;

  function loadRecords() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }

  let records = loadRecords();

  function getRecord(level) {
    const r = records[level];
    return r && isPositive(r.moves) && isPositive(r.time) ? r : null;
  }

  /** Best moves and best time are tracked separately. */
  function saveRecord(level, moves, time) {
    records = loadRecords();
    const old = getRecord(level);
    const result = {
      newMoves: !old || moves < old.moves,
      newTime: !old || time < old.time,
      first: !old
    };
    records[level] = {
      moves: old ? Math.min(old.moves, moves) : moves,
      time: old ? Math.min(old.time, time) : time
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Storage blocked: records last until the page is closed.
    }
    return result;
  }

  // ===== Helpers =====
  /** Fisher-Yates shuffle (returns a new array). */
  function shuffle(items) {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function formatTime(ms) {
    const tenths = Math.floor(ms / 100);
    const minutes = Math.floor(tenths / 600);
    const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, '0');
    return `${minutes}:${seconds}.${tenths % 10}`;
  }

  function symbolSvg(symbol) {
    const width = Math.max(...symbol.art.map((row) => row.length));
    const size = Math.max(width, symbol.art.length);
    const offsetX = (size - width) / 2;
    const offsetY = (size - symbol.art.length) / 2;
    let rects = '';
    symbol.art.forEach((row, y) => {
      [...row].forEach((pixel, x) => {
        if (pixel === '.') return;
        const fill = pixel === 'o' ? symbol.accent : symbol.main;
        rects += `<rect x="${x + offsetX}" y="${y + offsetY}" width="1.03" height="1.03" fill="${fill}"/>`;
      });
    });
    return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
  }

  const announce = (text) => { el.announcer.textContent = text; };

  // ===== Timer =====
  function elapsed() {
    if (!game) return 0;
    return game.timeBefore + (game.startedAt === null ? 0 : performance.now() - game.startedAt);
  }

  function startTimer() {
    if (game.startedAt !== null) return;
    game.startedAt = performance.now();
    tickId = setInterval(() => { el.time.textContent = formatTime(elapsed()); }, 100);
  }

  function stopTimer() {
    if (game && game.startedAt !== null) {
      game.timeBefore = elapsed();
      game.startedAt = null;
    }
    clearInterval(tickId);
  }

  function clearPending() {
    stopTimer();
    clearTimeout(mismatchId);
    clearTimeout(winId);
  }

  // ===== Menu =====
  function renderMenu() {
    el.difficultyList.innerHTML = Object.entries(LEVELS).map(([key, level]) => {
      const record = getRecord(key);
      const best = record
        ? `Best: ${record.moves} moves · ${formatTime(record.time)}`
        : 'Best: not set';
      const selected = key === selectedLevel;
      return `<button type="button" class="difficulty" role="radio" data-level="${key}"
          aria-checked="${selected}">
          <span class="difficulty-name">${level.name}</span>
          <span class="difficulty-info">${level.cols * level.rows} cards · ${level.pairs} pairs</span>
          <span class="difficulty-best">${best}</span>
        </button>`;
    }).join('');
  }

  function showMenu() {
    clearPending();
    game = null;
    el.game.hidden = true;
    el.menu.hidden = false;
    closeOverlays();
    renderMenu();
    el.startBtn.focus({ preventScroll: true });
  }

  // ===== Game setup =====
  function startGame(levelKey = selectedLevel) {
    clearPending();
    closeOverlays();
    selectedLevel = levelKey;
    const level = LEVELS[levelKey];

    const chosen = shuffle(SYMBOLS).slice(0, level.pairs);
    const deck = shuffle([...chosen, ...chosen]);

    game = {
      levelKey,
      cards: deck.map((symbol) => ({ symbol, matched: false, element: null })),
      flipped: [],
      moves: 0,
      matches: 0,
      timeBefore: 0,
      startedAt: null,
      paused: false,
      finished: false
    };

    el.menu.hidden = true;
    el.game.hidden = false;
    el.levelName.textContent = level.name;
    renderRecordLine();
    renderBoard();
    updateHud();
    window.scrollTo(0, 0);
    announce(`${level.name} game ready. ${level.pairs} pairs to find.`);
  }

  function renderBoard() {
    const fragment = document.createDocumentFragment();
    game.cards.forEach((card, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'card';
      button.dataset.index = index;
      button.style.animationDelay = `${index * 18}ms`;
      button.innerHTML = `<span class="card-inner">
          <span class="card-face card-back"></span>
          <span class="card-face card-front">${symbolSvg(card.symbol)}</span>
        </span>`;
      card.element = button;
      labelCard(card, false);
      fragment.appendChild(button);
    });
    el.board.replaceChildren(fragment);
    applyLayout();
  }

  function applyLayout() {
    if (!game) return;
    let { cols, rows } = LEVELS[game.levelKey];
    if (game.levelKey === 'hard' && narrowScreen.matches) [cols, rows] = [rows, cols];
    el.board.style.setProperty('--cols', cols);
    el.board.style.setProperty('--rows', rows);
  }

  function labelCard(card, faceUp) {
    const number = Number(card.element.dataset.index) + 1;
    let state = 'face down';
    if (card.matched) state = `${card.symbol.name}, matched`;
    else if (faceUp) state = card.symbol.name;
    card.element.setAttribute('aria-label', `Card ${number}: ${state}`);
  }

  function renderRecordLine() {
    const record = getRecord(game.levelKey);
    el.recordText.textContent = record
      ? `Best ${record.moves} moves · ${formatTime(record.time)}`
      : 'No record yet';
  }

  function updateHud() {
    const { pairs } = LEVELS[game.levelKey];
    el.moves.textContent = game.moves;
    el.time.textContent = formatTime(elapsed());
    el.pairs.textContent = `${game.matches}/${pairs}`;
    el.progressFill.style.transform = `scaleX(${game.matches / pairs})`;
    el.progress.setAttribute('aria-valuemax', pairs);
    el.progress.setAttribute('aria-valuenow', game.matches);
    el.pauseBtn.disabled = game.startedAt === null || game.finished;
  }

  // ===== Turns =====
  function flipCard(index) {
    const card = game && game.cards[index];
    // Ignore: paused, finished, two cards already up, matched, or same card again.
    if (!card || game.paused || game.finished || game.flipped.length >= 2 ||
        card.matched || game.flipped.includes(card)) return;

    startTimer();
    card.element.classList.add('is-flipped');
    labelCard(card, true);
    game.flipped.push(card);
    announce(card.symbol.name);

    if (game.flipped.length === 2) resolveTurn();
    updateHud();
  }

  function resolveTurn() {
    const [first, second] = game.flipped;
    game.moves++;

    if (first.symbol !== second.symbol) {
      first.element.classList.add('is-wrong');
      second.element.classList.add('is-wrong');
      mismatchId = setTimeout(hideMismatch, MISMATCH_DELAY);
      return;
    }

    [first, second].forEach((card) => {
      card.matched = true;
      card.element.classList.add('is-matched');
      card.element.setAttribute('aria-disabled', 'true');
      labelCard(card, true);
    });
    game.flipped = [];
    game.matches++;
    announce(`${first.symbol.name} matched.`);

    if (game.matches === LEVELS[game.levelKey].pairs) finishGame();
  }

  function hideMismatch() {
    game.flipped.forEach((card) => {
      card.element.classList.remove('is-flipped', 'is-wrong');
      labelCard(card, false);
    });
    game.flipped = [];
  }

  // ===== Victory =====
  function finishGame() {
    game.finished = true; window.px?.win();
    stopTimer();

    const { levelKey, moves } = game;
    const time = Math.round(game.timeBefore);
    const result = saveRecord(levelKey, moves, time);
    renderRecordLine();
    winId = setTimeout(() => showVictory(moves, time, result), WIN_DELAY);
  }

  function showVictory(moves, time, result) {
    const level = LEVELS[game.levelKey];
    const record = getRecord(game.levelKey);
    const stars = moves <= level.pairs * 1.5 ? 3 : moves <= level.pairs * 2.25 ? 2 : 1;

    el.stars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    el.stars.setAttribute('aria-label', `${stars} out of 3 stars`);

    let badge = '';
    if (result.first) badge = 'FIRST CLEAR!';
    else if (result.newMoves && result.newTime) badge = 'NEW BEST MOVES AND TIME!';
    else if (result.newMoves) badge = 'NEW BEST MOVES!';
    else if (result.newTime) badge = 'NEW BEST TIME!';
    el.badge.textContent = badge;
    el.badge.hidden = !badge;

    $('winLevel').textContent = level.name;
    $('winMoves').textContent = moves;
    $('winTime').textContent = formatTime(time);
    $('winAccuracy').textContent = `${Math.round((level.pairs / moves) * 100)}%`;
    $('winBestMoves').textContent = record.moves;
    $('winBestTime').textContent = formatTime(record.time);

    openOverlay(el.winOverlay, el.playAgainBtn);
  }

  // ===== Pause and overlays =====
  function openOverlay(overlay, focusTarget) {
    overlay.hidden = false;
    el.app.inert = true;
    focusTarget.focus({ preventScroll: true });
  }

  function closeOverlays() {
    el.pauseOverlay.hidden = true;
    el.winOverlay.hidden = true;
    el.app.inert = false;
  }

  function pauseGame() {
    if (!game || game.paused || game.finished || game.startedAt === null) return;
    game.paused = true;
    stopTimer();
    clearTimeout(mismatchId);
    el.time.textContent = formatTime(elapsed());
    openOverlay(el.pauseOverlay, el.resumeBtn);
  }

  function resumeGame() {
    if (!game || !game.paused) return;
    game.paused = false;
    closeOverlays();
    startTimer();
    // A mismatched pair gets its full viewing time again.
    if (game.flipped.length === 2) mismatchId = setTimeout(hideMismatch, MISMATCH_DELAY);
    el.pauseBtn.focus({ preventScroll: true });
  }

  // ===== Events =====
  el.difficultyList.addEventListener('click', (event) => {
    const option = event.target.closest('.difficulty');
    if (!option) return;
    selectedLevel = option.dataset.level;
    el.difficultyList.querySelectorAll('.difficulty').forEach((button) => {
      button.setAttribute('aria-checked', button === option);
    });
  });

  // "click" covers both mouse clicks and touchscreen taps.
  el.board.addEventListener('click', (event) => {
    const card = event.target.closest('.card');
    if (card) flipCard(Number(card.dataset.index));
  });

  el.startBtn.addEventListener('click', () => startGame());
  el.restartBtn.addEventListener('click', () => startGame(game.levelKey));
  el.playAgainBtn.addEventListener('click', () => startGame(game.levelKey));
  el.newGameBtn.addEventListener('click', showMenu);
  el.menuBtn.addEventListener('click', showMenu);
  el.pauseBtn.addEventListener('click', pauseGame);
  el.resumeBtn.addEventListener('click', resumeGame);

  document.addEventListener('keydown', (event) => {
    if (event.repeat || (event.key !== 'Escape' && event.key.toLowerCase() !== 'p')) return;
    if (game && game.paused) resumeGame();
    else pauseGame();
  });

  window.addEventListener('blur', () => pauseGame());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame();
  });

  narrowScreen.addEventListener('change', applyLayout);

  renderMenu();
})();
