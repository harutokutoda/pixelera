(function () {
  'use strict';

  /* ================= Constants ================= */

  const SUITS = ['♠', '♥', '♦', '♣'];
  const RED   = [false, true, true, false];
  const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  const CARD_W = 90;
  const CARD_H = 126;
  const GAP_X  = 14;
  const GAP_Y  = 22;
  const COL_W  = CARD_W + GAP_X;          // 104
  const BOARD_W = 7 * COL_W - GAP_X;      // 714
  const TAB_Y   = CARD_H + GAP_Y;         // 148
  const BOARD_H = 706;
  const WASTE_FAN = 20;
  const TABLEAU_AVAIL = BOARD_H - TAB_Y - CARD_H;

  const OFF_DOWN = 12;
  const OFF_UP   = 28;

  const TAP_SLOP       = 9;    // px of movement before a press becomes a drag
  const DOUBLE_TAP_MS  = 380;  // ms window for double-click / double-tap

  document.documentElement.style.setProperty('--card-w', CARD_W + 'px');
  document.documentElement.style.setProperty('--card-h', CARD_H + 'px');

  /* ================= DOM ================= */

  const board      = document.getElementById('board');
  const boardWrap  = document.getElementById('boardWrap');
  const boardOuter = document.getElementById('boardOuter');
  const movesEl    = document.getElementById('movesEl');
  const timerEl    = document.getElementById('timerEl');
  const undoBtn    = document.getElementById('undoBtn');
  const newBtn     = document.getElementById('newBtn');
  const drawModeEl = document.getElementById('drawMode');
  const overlay    = document.getElementById('overlay');
  const winMovesEl = document.getElementById('winMoves');
  const winTimeEl  = document.getElementById('winTime');
  const winNewBtn  = document.getElementById('winNewBtn');

  /* ================= State ================= */

  let state = null;
  let history = [];
  let selection = null;
  let cardLoc = new Map();
  let cardEls = new Map();
  let allCards = new Map();
  let lastPositions = new Map();   // cardId -> {x,y,z,faceUp,selected}
  let stockSlot = null;
  let boardScale = 1;

  let pending = null;              // press that may become a drag
  let drag = null;                 // active drag
  let lastTap = { id: null, time: 0 };

  const timer = { id: null, seconds: 0, running: false, startStamp: 0 };

  /* ================= Deck / deal ================= */

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
  }

  function getDrawCount() {
    return Math.max(1, Math.min(3, Number(drawModeEl.value) || 1));
  }

  function newGame() {
    const deck = [];
    for (let s = 0; s < 4; s++) {
      for (let r = 1; r <= 13; r++) {
        deck.push({ id: s + '-' + r, suit: s, rank: r, faceUp: false });
      }
    }
    shuffle(deck);

    state = {
      stock: [],
      waste: [],
      foundations: [[], [], [], []],
      tableau: [[], [], [], [], [], [], []],
      moves: 0,
      won: false
    };

    allCards.clear();
    deck.forEach(c => allCards.set(c.id, c));

    let i = 0;
    for (let col = 0; col < 7; col++) {
      for (let k = 0; k <= col; k++) {
        const c = deck[i++];
        c.faceUp = (k === col);
        state.tableau[col].push(c);
      }
    }
    while (i < deck.length) state.stock.push(deck[i++]);

    history = [];
    selection = null;
    pending = null;
    drag = null;
    lastTap = { id: null, time: 0 };

    cardEls.forEach(el => el.remove());
    cardEls.clear();

    resetTimer();
    overlay.classList.remove('show');
    render();
  }

  /* ================= Layout / render ================= */

  function buildSlots() {
    const make = (pile, col, x, y, w, h) => {
      const d = document.createElement('div');
      d.className = 'slot';
      d.dataset.pile = pile;
      d.dataset.col = col;
      d.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      d.style.width = w + 'px';
      d.style.height = h + 'px';
      d.innerHTML = '<div class="icon">↻</div>';
      board.appendChild(d);
      return d;
    };

    stockSlot = make('stock', 0, 0, 0, CARD_W, CARD_H);
    make('waste', 0, COL_W, 0, CARD_W, CARD_H);

    for (let f = 0; f < 4; f++) {
      make('foundation', f, (3 + f) * COL_W, 0, CARD_W, CARD_H);
    }
    for (let c = 0; c < 7; c++) {
      make('tableau', c, c * COL_W, TAB_Y, CARD_W, BOARD_H - TAB_Y);
    }
  }

  function getCardEl(card) {
    let el = cardEls.get(card.id);
    if (el) return el;

    el = document.createElement('div');
    el.className = 'card face-down';
    el.dataset.id = card.id;

    const sym = SUITS[card.suit];
    const rk  = RANKS[card.rank];
    const colour = RED[card.suit] ? 'red' : 'black';
    const centerContent = card.rank >= 11
      ? '<div class="center letter">' + rk + '</div>'
      : '<div class="center">' + sym + '</div>';

    el.innerHTML =
      '<div class="card-inner">' +
        '<div class="card-face card-front ' + colour + '">' +
          '<div class="corner tl"><span class="r">' + rk + '</span><span class="s">' + sym + '</span></div>' +
          centerContent +
          '<div class="corner br"><span class="r">' + rk + '</span><span class="s">' + sym + '</span></div>' +
        '</div>' +
        '<div class="card-face card-back"></div>' +
      '</div>';

    board.appendChild(el);
    cardEls.set(card.id, el);
    return el;
  }

  function computePositions() {
    cardLoc.clear();
    const pos = new Map();
    const selIds = selection
      ? new Set(getSelectionCards().map(c => c.id))
      : null;

    // stock
    state.stock.forEach((c, i) => {
      pos.set(c.id, { x: 0, y: 0, z: 10 + i, faceUp: false, selected: false });
      cardLoc.set(c.id, { pile: 'stock', col: 0, index: i });
    });

    // waste (fan top three)
    const w = state.waste;
    const wStart = Math.max(0, w.length - 3);
    for (let i = wStart; i < w.length; i++) {
      const c = w[i];
      pos.set(c.id, {
        x: COL_W + (i - wStart) * WASTE_FAN,
        y: 0,
        z: 50 + i,
        faceUp: true,
        selected: !!(selIds && selIds.has(c.id))
      });
      cardLoc.set(c.id, { pile: 'waste', col: 0, index: i });
    }

    // foundations
    state.foundations.forEach((f, fi) => {
      f.forEach((c, i) => {
        pos.set(c.id, {
          x: (3 + fi) * COL_W,
          y: 0,
          z: 90 + i,
          faceUp: true,
          selected: !!(selIds && selIds.has(c.id))
        });
        cardLoc.set(c.id, { pile: 'foundation', col: fi, index: i });
      });
    });

    // tableau
    state.tableau.forEach((col, ci) => {
      const n = col.length;
      let offDown = OFF_DOWN;
      let offUp = OFF_UP;

      let needed = 0;
      for (let i = 0; i < n - 1; i++) {
        needed += col[i].faceUp ? offUp : offDown;
      }
      if (needed > TABLEAU_AVAIL && needed > 0) {
        const k = TABLEAU_AVAIL / needed;
        offDown *= k;
        offUp *= k;
      }

      let y = TAB_Y;
      for (let i = 0; i < n; i++) {
        const c = col[i];
        pos.set(c.id, {
          x: ci * COL_W,
          y: y,
          z: 130 + i,
          faceUp: c.faceUp,
          selected: !!(selIds && selIds.has(c.id))
        });
        cardLoc.set(c.id, { pile: 'tableau', col: ci, index: i });
        y += c.faceUp ? offUp : offDown;
      }
    });

    return pos;
  }

  function saveDeal() {
    try {
      if (state.won) localStorage.removeItem('solitaireDeal');
      else localStorage.setItem('solitaireDeal', JSON.stringify({ state, seconds: timer.seconds }));
    } catch (e) {}
  }
  window.addEventListener('pagehide', saveDeal);

  function render() {
    saveDeal();
    const positions = computePositions();
    lastPositions = positions;

    positions.forEach((p, id) => {
      const card = allCards.get(id);
      const el = getCardEl(card);
      el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)';
      el.style.zIndex = p.z;
      el.classList.toggle('face-down', !p.faceUp);
      el.classList.toggle('selected', !!p.selected);
    });

    const canRecycle = state.stock.length === 0 && state.waste.length > 0;
    stockSlot.classList.toggle('recycle', canRecycle);

    updateHUD();
    undoBtn.disabled = history.length === 0;
  }

  function updateHUD() {
    movesEl.textContent = state.moves;
    timerEl.textContent = fmtTime(timer.seconds);
  }

  /* ================= Timer ================= */

  function fmtTime(total) {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function resetTimer() {
    clearInterval(timer.id);
    timer.id = null;
    timer.seconds = 0;
    timer.running = false;
    timer.startStamp = 0;
    updateHUD();
  }

  function startTimerIfNeeded() {
    if (timer.running || !state || state.won) return;
    timer.running = true;
    timer.startStamp = Date.now() - timer.seconds * 1000;
    timer.id = setInterval(function () {
      timer.seconds = Math.floor((Date.now() - timer.startStamp) / 1000);
      timerEl.textContent = fmtTime(timer.seconds);
    }, 250);
  }

  window.addEventListener('blur', () => { if (timer.running) stopTimer(); });
  window.addEventListener('focus', () => { if (timer.seconds > 0) startTimerIfNeeded(); });

  function stopTimer() {
    clearInterval(timer.id);
    timer.id = null;
    timer.running = false;
  }

  /* ================= Rules ================= */

  function isRed(card) { return RED[card.suit]; }

  function canPlaceOnTableau(card, colIdx) {
    const col = state.tableau[colIdx];
    if (col.length === 0) return card.rank === 13;
    const top = col[col.length - 1];
    if (!top.faceUp) return false;
    return top.rank === card.rank + 1 && isRed(top) !== isRed(card);
  }

  function canPlaceOnFoundation(card, fIdx) {
    const f = state.foundations[fIdx];
    if (f.length === 0) return card.rank === 1;
    const top = f[f.length - 1];
    return top.suit === card.suit && top.rank === card.rank - 1;
  }

  function isValidRun(col, startIdx) {
    if (!col[startIdx] || !col[startIdx].faceUp) return false;
    for (let i = startIdx; i < col.length - 1; i++) {
      const a = col[i], b = col[i + 1];
      if (!b.faceUp) return false;
      if (a.rank !== b.rank + 1) return false;
      if (isRed(a) === isRed(b)) return false;
    }
    return true;
  }

  function getSelectionCards() {
    if (!selection) return [];
    if (selection.pile === 'waste') {
      return state.waste.length ? [state.waste[state.waste.length - 1]] : [];
    }
    if (selection.pile === 'foundation') {
      const f = state.foundations[selection.col];
      return f.length ? [f[f.length - 1]] : [];
    }
    return state.tableau[selection.col].slice(selection.index);
  }

  /* ================= History ================= */

  function pushHistory() {
    history.push(JSON.parse(JSON.stringify({
      stock: state.stock,
      waste: state.waste,
      foundations: state.foundations,
      tableau: state.tableau,
      moves: state.moves
    })));
    if (history.length > 300) history.shift();
  }

  function undo() {
    if (!history.length) return;
    const s = history.pop();
    state.stock = s.stock;
    state.waste = s.waste;
    state.foundations = s.foundations;
    state.tableau = s.tableau;
    state.moves = s.moves;
    state.won = false;
    selection = null;
    pending = null;
    drag = null;
    overlay.classList.remove('show');
    render();
  }

  /* ================= Moves ================= */

  function removeFrom(from) {
    if (from.pile === 'waste') return [state.waste.pop()];
    if (from.pile === 'foundation') return [state.foundations[from.col].pop()];
    return state.tableau[from.col].splice(from.index);
  }

  function doMove(from, to) {
    pushHistory();

    const cards = removeFrom(from);
    if (to.pile === 'foundation') {
      state.foundations[to.col].push.apply(state.foundations[to.col], cards);
    } else {
      state.tableau[to.col].push.apply(state.tableau[to.col], cards);
    }

    state.moves++;
    selection = null;
    afterMove();
  }

  function afterMove() {
    state.tableau.forEach(function (col) {
      if (col.length && !col[col.length - 1].faceUp) {
        col[col.length - 1].faceUp = true;
      }
    });

    startTimerIfNeeded();
    checkWin();
    render();
  }

  function drawStock() {
    if (state.won) return;

    if (state.stock.length === 0) {
      if (state.waste.length === 0) return;
      pushHistory();
      while (state.waste.length) {
        const c = state.waste.pop();
        c.faceUp = false;
        state.stock.push(c);
      }
      state.moves++;
      selection = null;
      startTimerIfNeeded();
      render();
      return;
    }

    pushHistory();
    const n = Math.min(getDrawCount(), state.stock.length);
    for (let i = 0; i < n; i++) {
      const c = state.stock.pop();
      c.faceUp = true;
      state.waste.push(c);
    }
    state.moves++;
    selection = null;
    startTimerIfNeeded();
    render();
  }

  function attemptMoveTo(loc) {
    const cards = getSelectionCards();
    if (!cards.length) return false;
    const card = cards[0];

    if (loc.pile === 'foundation') {
      if (cards.length !== 1) return false;
      if (selection.pile === 'foundation' && selection.col === loc.col) return false;
      if (!canPlaceOnFoundation(card, loc.col)) return false;
      doMove(selection, { pile: 'foundation', col: loc.col });
      return true;
    }

    if (loc.pile === 'tableau') {
      if (selection.pile === 'tableau' && selection.col === loc.col) return false;
      if (!canPlaceOnTableau(card, loc.col)) return false;
      doMove(selection, { pile: 'tableau', col: loc.col });
      return true;
    }

    return false;
  }

  /* ================= Tap / select logic ================= */

  function handleCardTap(id) {
    const now = Date.now();

    if (lastTap.id === id && now - lastTap.time < DOUBLE_TAP_MS) {
      lastTap = { id: null, time: 0 };
      autoToFoundation(id);
      return;
    }

    lastTap = { id: id, time: now };
    handleCardClick(id);
  }

  function handleCardClick(id) {
    if (state.won) return;
    const loc = cardLoc.get(id);
    if (!loc) return;

    if (loc.pile === 'stock') {
      drawStock();
      return;
    }

    if (selection) {
      const selIds = getSelectionCards().map(c => c.id);
      if (selIds.indexOf(id) !== -1) {
        selection = null;
        render();
        return;
      }
      if (attemptMoveTo(loc)) return;
    }

    trySelect(loc);
  }

  function trySelect(loc) {
    if (loc.pile === 'waste') {
      if (loc.index !== state.waste.length - 1) return;
      selection = { pile: 'waste', col: 0, index: loc.index };
      render();
      return;
    }

    if (loc.pile === 'foundation') {
      if (loc.index !== state.foundations[loc.col].length - 1) return;
      selection = { pile: 'foundation', col: loc.col, index: loc.index };
      render();
      return;
    }

    if (loc.pile === 'tableau') {
      const col = state.tableau[loc.col];
      if (!col[loc.index] || !col[loc.index].faceUp) return;
      if (!isValidRun(col, loc.index)) return;
      selection = { pile: 'tableau', col: loc.col, index: loc.index };
      render();
    }
  }

  function handleSlotClick(pile, col) {
    if (state.won) return;

    if (pile === 'stock') {
      drawStock();
      return;
    }

    if (selection) {
      if ((pile === 'tableau' || pile === 'foundation') &&
          attemptMoveTo({ pile: pile, col: col })) {
        return;
      }
      selection = null;
      render();
    }
  }

  function autoToFoundation(id) {
    if (state.won) return;
    const loc = cardLoc.get(id);
    if (!loc || loc.pile === 'foundation' || loc.pile === 'stock') return;

    if (loc.pile === 'waste' && loc.index !== state.waste.length - 1) return;
    if (loc.pile === 'tableau' && loc.index !== state.tableau[loc.col].length - 1) return;

    const card = allCards.get(id);
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(card, f)) {
        selection = null;
        doMove(
          { pile: loc.pile, col: loc.col, index: loc.index },
          { pile: 'foundation', col: f }
        );
        return;
      }
    }
  }

  /* ================= Geometry-based hit testing ================= */

  function getBoardScale() { return boardScale || 1; }

  function boardPoint(clientX, clientY) {
    const rect = boardWrap.getBoundingClientRect();
    const s = getBoardScale();
    return { x: (clientX - rect.left) / s, y: (clientY - rect.top) / s };
  }

  function hitTest(pt) {
    let best = null;
    lastPositions.forEach(function (p, id) {
      if (pt.x >= p.x && pt.x < p.x + CARD_W &&
          pt.y >= p.y && pt.y < p.y + CARD_H) {
        if (!best || p.z > best.z) best = { id: id, z: p.z };
      }
    });
    if (best) return { cardId: best.id };

    // stock (also the recycle target when empty)
    if (pt.x >= 0 && pt.x < CARD_W && pt.y >= 0 && pt.y < CARD_H) {
      return { slot: { pile: 'stock', col: 0 } };
    }
    if (pt.x >= COL_W && pt.x < COL_W + CARD_W && pt.y >= 0 && pt.y < CARD_H) {
      return { slot: { pile: 'waste', col: 0 } };
    }
    if (pt.y >= 0 && pt.y < CARD_H && pt.x >= 3 * COL_W) {
      let fi = Math.max(0, Math.min(3, Math.floor(pt.x / COL_W) - 3));
      return { slot: { pile: 'foundation', col: fi } };
    }
    if (pt.y >= TAB_Y) {
      let ci = Math.max(0, Math.min(6, Math.floor(pt.x / COL_W)));
      return { slot: { pile: 'tableau', col: ci } };
    }
    return null;
  }

  function dropTargetAt(clientX, clientY) {
    const hit = hitTest(boardPoint(clientX, clientY));
    if (!hit) return null;
    if (hit.cardId) {
      const loc = cardLoc.get(hit.cardId);
      return loc ? { pile: loc.pile, col: loc.col } : null;
    }
    return hit.slot;
  }

  /* ================= Drag visuals ================= */

  function getDragInfo(cardId) {
    const loc = cardLoc.get(cardId);
    if (!loc) return null;

    let cards = null;

    if (loc.pile === 'tableau') {
      const col = state.tableau[loc.col];
      if (!col[loc.index] || !col[loc.index].faceUp) return null;
      if (!isValidRun(col, loc.index)) return null;
      cards = col.slice(loc.index);
    } else if (loc.pile === 'waste') {
      if (loc.index !== state.waste.length - 1) return null;
      cards = [state.waste[loc.index]];
    } else if (loc.pile === 'foundation') {
      const f = state.foundations[loc.col];
      if (loc.index !== f.length - 1) return null;
      cards = [f[loc.index]];
    } else {
      return null;
    }

    return { cards: cards, from: { pile: loc.pile, col: loc.col, index: loc.index } };
  }

  function startDrag() {
    const info = pending.dragInfo;
    drag = { cards: info.cards, from: info.from, base: new Map() };

    selection = null;
    cardEls.forEach(function (el) { el.classList.remove('selected'); });

    info.cards.forEach(function (c, i) {
      const p = lastPositions.get(c.id) || { x: 0, y: 0 };
      drag.base.set(c.id, { x: p.x, y: p.y });
      const el = cardEls.get(c.id);
      if (el) {
        el.classList.add('dragging');
        el.style.zIndex = 5000 + i;
      }
    });
  }

  function moveDrag(clientX, clientY) {
    if (!pending) return;
    const s = getBoardScale();
    const dx = (clientX - pending.startX) / s;
    const dy = (clientY - pending.startY) / s;

    drag.cards.forEach(function (c) {
      const b = drag.base.get(c.id);
      const el = cardEls.get(c.id);
      if (el) {
        el.style.transform = 'translate(' + (b.x + dx) + 'px,' + (b.y + dy) + 'px)';
      }
    });
  }

  function cleanupDrag() {
    if (!drag) return;
    drag.cards.forEach(function (c) {
      const el = cardEls.get(c.id);
      if (el) el.classList.remove('dragging');
    });
  }

  function finishDrag(clientX, clientY) {
    const target = dropTargetAt(clientX, clientY);
    const from = drag.from;
    cleanupDrag();

    if (target && target.pile !== 'stock' && target.pile !== 'waste') {
      selection = { pile: from.pile, col: from.col, index: from.index };
      const moved = attemptMoveTo(target);
      selection = null;
      if (moved) return;
    }
    render();  // snap back
  }

  /* ================= Pointer input ================= */

  board.addEventListener('pointerdown', function (e) {
    if (state.won) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    startTimerIfNeeded();   // timer begins on first interaction

    const hit = hitTest(boardPoint(e.clientX, e.clientY));

    pending = {
      startX: e.clientX,
      startY: e.clientY,
      cardId: hit && hit.cardId ? hit.cardId : null,
      slot:   hit && hit.slot   ? hit.slot   : null,
      dragInfo: null
    };

    if (pending.cardId) {
      pending.dragInfo = getDragInfo(pending.cardId);
    }
  });

  window.addEventListener('pointermove', function (e) {
    if (!pending) return;

    if (!drag && pending.dragInfo) {
      const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY);
      if (dist > TAP_SLOP) startDrag();
    }

    if (drag) moveDrag(e.clientX, e.clientY);
  });

  window.addEventListener('pointerup', function (e) {
    if (!pending) return;
    const p = pending;
    pending = null;

    if (drag) {
      finishDrag(e.clientX, e.clientY);
      drag = null;
      return;
    }

    // treat as a click / tap
    if (p.cardId) {
      handleCardTap(p.cardId);
    } else if (p.slot) {
      handleSlotClick(p.slot.pile, p.slot.col);
    }
  });

  window.addEventListener('pointercancel', function () {
    if (drag) {
      cleanupDrag();
      drag = null;
      render();
    }
    pending = null;
  });

  /* ================= Win ================= */

  function checkWin() {
    const won = state.foundations.every(function (f) { return f.length === 13; });
    if (!won) return;

    state.won = true; if (!state.counted) { state.counted = true; window.px?.win(); }
    stopTimer();

    setTimeout(function () {
      winMovesEl.textContent = state.moves;
      winTimeEl.textContent = fmtTime(timer.seconds);
      overlay.classList.add('show');
    }, 420);
  }

  /* ================= Board scaling ================= */

  function fitBoard() {
    const avail = boardOuter.clientWidth;
    const scale = Math.min((innerHeight - 110) / BOARD_H, avail / BOARD_W);
    boardScale = scale;
    boardWrap.style.transform = 'scale(' + scale + ')';
    boardOuter.style.height = (BOARD_H * scale) + 'px';
  }

  /* ================= Boot ================= */

  boardWrap.style.marginLeft = (-BOARD_W / 2) + 'px';

  buildSlots();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('solitaireDeal')); } catch (e) {}
  newGame();
  if (saved && saved.state && saved.state.tableau && saved.state.tableau.length === 7) {
    state = saved.state;
    history = [];
    allCards.clear();
    [state.stock, state.waste, ...state.foundations, ...state.tableau].flat().forEach(c => allCards.set(c.id, c));
    timer.seconds = saved.seconds || 0;
    timerEl.textContent = fmtTime(timer.seconds);
    render();
  }
  fitBoard();

  undoBtn.addEventListener('click', undo);
  newBtn.addEventListener('click', newGame);
  winNewBtn.addEventListener('click', newGame);

  window.addEventListener('resize', fitBoard);

  window.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'SELECT') return;
    const k = e.key.toLowerCase();
    if (k === 'u' && !e.ctrlKey && !e.metaKey) { undo(); }
    if (k === 'n' && !e.ctrlKey && !e.metaKey) { newGame(); }
  });

})();
