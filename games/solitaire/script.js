/* =========================================================
   Klondike Solitaire
   ---------------------------------------------------------
   - 52-card deck, shuffled and dealt into 7 tableau columns
   - Draw-1 stock/waste with unlimited recycling
   - 4 foundations indexed by suit: 0=♠ 1=♥ 2=♦ 3=♣
   - Click-to-select + click-to-place, double-click auto-send
   - Undo, restart, move counter, timer, win detection
   ========================================================= */

/* ---------- Card helpers ---------- */
const SUITS = ['♠', '♥', '♦', '♣'];
const RED = new Set(['♥', '♦']);
const RANK_LABEL = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

const rankLabel = r => RANK_LABEL[r] || String(r);
const isRed = card => RED.has(card.suit);

/* ---------- DOM ---------- */
const boardEl       = document.getElementById('board');
const tableauEl     = document.getElementById('tableau');
const stockEl       = document.getElementById('stock');
const wasteEl       = document.getElementById('waste');
const foundationEls = [0, 1, 2, 3].map(i => document.getElementById('f' + i));
const movesEl       = document.getElementById('moves');
const timeEl        = document.getElementById('time');
const undoBtn       = document.getElementById('undo');
const restartBtn    = document.getElementById('restart');
const overlayEl     = document.getElementById('overlay');
const overlayTitle  = document.getElementById('overlay-title');
const overlayText   = document.getElementById('overlay-text');
const overlayBtn    = document.getElementById('overlay-btn');

/* ---------- State ---------- */
let state = null;              // { stock, waste, foundations, tableau, moves }
let tableauEls = [];           // 7 column DOM nodes
let selection = null;          // { pileType, pileIdx, cardIndex }
let undoStack = [];
let gameWon = false;

let timerId = null;
let elapsed = 0;               // seconds

let metrics = { cw: 72, ch: 102, offUp: 22, offDown: 12, gap: 8 };

/* =========================================================
   Layout — measure the board and size everything from it
   ========================================================= */

function layout() {
  const cs = getComputedStyle(boardEl);
  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const contentW = boardEl.clientWidth - padL - padR;

  const gap = window.innerWidth < 480 ? 5 : 8;

  let cw = (contentW - gap * 6) / 7;
  cw = Math.max(30, Math.min(cw, 88));

  const ch = Math.round(cw * 1.42);

  metrics = {
    cw:     Math.round(cw * 100) / 100,
    ch,
    offUp:  Math.round(cw * 0.30 * 100) / 100,
    offDown: Math.round(cw * 0.16 * 100) / 100,
    gap,
  };

  const root = document.documentElement.style;
  root.setProperty('--cw', metrics.cw + 'px');
  root.setProperty('--ch', metrics.ch + 'px');
  root.setProperty('--gap', gap + 'px');
}

/* =========================================================
   Deck & dealing
   ========================================================= */

function makeDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ suit, rank, faceUp: false });
    }
  }
  return deck;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* =========================================================
   New game
   ========================================================= */

function newGame() {
  stopTimer();
  elapsed = 0;
  gameWon = false;
  undoStack = [];
  selection = null;

  state = {
    stock: [],
    waste: [],
    foundations: [[], [], [], []],
    tableau: [[], [], [], [], [], [], []],
    moves: 0,
  };

  const deck = shuffle(makeDeck());
  let i = 0;

  // Deal 1..7 cards per column; the last card of each column is face up
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = deck[i++];
      card.faceUp = (row === col);
      state.tableau[col].push(card);
    }
  }

  // Remaining 24 cards go to the stock
  for (; i < deck.length; i++) {
    deck[i].faceUp = false;
    state.stock.push(deck[i]);
  }

  hideOverlay();
  render();
}

/* =========================================================
   Rendering
   ========================================================= */

function render() {
  renderStock();
  renderWaste();
  state.foundations.forEach((cards, i) => renderSimplePile(foundationEls[i], cards));
  state.tableau.forEach((cards, i) => renderColumn(tableauEls[i], i, cards));
  updateHud();
}

function makeCardEl(card, index) {
  const el = document.createElement('div');
  el.className = 'card';

  if (index !== undefined && index >= 0) {
    el.dataset.index = String(index);
  }

  if (!card.faceUp) {
    el.classList.add('back');
    return el;
  }

  if (isRed(card)) el.classList.add('red');

  const rank = rankLabel(card.rank);
  el.innerHTML =
    '<div class="corner">' +
      '<span class="rank">' + rank + '</span>' +
      '<span class="suit">' + card.suit + '</span>' +
    '</div>' +
    '<div class="big">' + card.suit + '</div>';

  return el;
}

function renderStock() {
  stockEl.innerHTML = '';
  const empty = state.stock.length === 0;

  stockEl.classList.toggle('empty', empty);
  stockEl.classList.toggle('recycle', empty && state.waste.length > 0);

  if (!empty) {
    stockEl.appendChild(makeCardEl({ faceUp: false }));
  }
}

function renderWaste() {
  wasteEl.innerHTML = '';
  const n = state.waste.length;
  wasteEl.classList.toggle('empty', n === 0);
  if (n === 0) return;

  const card = state.waste[n - 1];
  const el = makeCardEl(card, n - 1);

  if (selection && selection.pileType === 'waste') {
    el.classList.add('selected');
  }

  wasteEl.appendChild(el);
}

function renderSimplePile(container, cards) {
  container.innerHTML = '';
  container.classList.toggle('empty', cards.length === 0);
  if (cards.length === 0) return;

  const idx = cards.length - 1;
  container.appendChild(makeCardEl(cards[idx], idx));
}

function renderColumn(container, colIdx, cards) {
  container.innerHTML = '';
  container.classList.toggle('empty', cards.length === 0);

  const { ch, offUp, offDown } = metrics;
  let y = 0;
  let lastY = 0;

  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    lastY = y;

    const el = makeCardEl(card, i);
    el.style.top = y + 'px';

    if (
      selection &&
      selection.pileType === 'tableau' &&
      selection.pileIdx === colIdx &&
      i >= selection.cardIndex
    ) {
      el.classList.add('selected');
    }

    container.appendChild(el);
    y += card.faceUp ? offUp : offDown;
  }

  container.style.height = (lastY + ch) + 'px';
}

function updateHud() {
  movesEl.textContent = state.moves;
  timeEl.textContent = formatTime(elapsed);
  undoBtn.disabled = undoStack.length === 0 || gameWon;
}

/* =========================================================
   Timer
   ========================================================= */

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m + ':' + String(sec).padStart(2, '0');
}

function startTimer() {
  if (timerId) return;
  timerId = setInterval(() => {
    elapsed++;
    timeEl.textContent = formatTime(elapsed);
  }, 1000);
}

function stopTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

/* =========================================================
   Move validation
   ========================================================= */

function canPlaceOnTableau(card, dest) {
  if (dest.length === 0) return card.rank === 13;  // only a King on an empty column
  const top = dest[dest.length - 1];
  if (!top.faceUp) return false;
  return top.rank === card.rank + 1 && isRed(top) !== isRed(card);
}

function canPlaceOnFoundation(card, pile) {
  if (pile.length === 0) return card.rank === 1;   // only an Ace on an empty foundation
  return pile[pile.length - 1].rank === card.rank - 1;
}

/* =========================================================
   Selection helpers
   ========================================================= */

function clearSelection() {
  selection = null;
}

function getCard(pileType, pileIdx, cardIdx) {
  let pile;
  if (pileType === 'tableau')       pile = state.tableau[pileIdx];
  else if (pileType === 'waste')    pile = state.waste;
  else if (pileType === 'foundation') pile = state.foundations[pileIdx];
  else return null;
  return pile ? (pile[cardIdx] || null) : null;
}

function getSelectedCards() {
  if (!selection) return null;

  if (selection.pileType === 'waste') {
    const n = state.waste.length;
    if (n === 0) return null;
    return [state.waste[n - 1]];
  }

  if (selection.pileType === 'tableau') {
    const col = state.tableau[selection.pileIdx];
    if (!col || selection.cardIndex >= col.length) return null;
    return col.slice(selection.cardIndex);
  }

  return null;
}

/* =========================================================
   Undo
   ========================================================= */

function snapshot() {
  undoStack.push(JSON.stringify(state));
  if (undoStack.length > 300) undoStack.shift();
}

function undo() {
  if (gameWon || undoStack.length === 0) return;
  state = JSON.parse(undoStack.pop());
  clearSelection();
  render();
}

/* =========================================================
   Move execution
   ========================================================= */

function removeFromSource(count) {
  if (selection.pileType === 'waste') {
    state.waste.pop();
  } else if (selection.pileType === 'tableau') {
    state.tableau[selection.pileIdx].splice(selection.cardIndex, count);
  }
}

function flipExposedSource() {
  if (selection.pileType !== 'tableau') return;
  const col = state.tableau[selection.pileIdx];
  if (col.length > 0 && !col[col.length - 1].faceUp) {
    col[col.length - 1].faceUp = true;
  }
}

function doMoveToTableau(cards, colIdx) {
  // Block pointless "moves" back into the same column
  if (selection.pileType === 'tableau' && selection.pileIdx === colIdx) return false;

  const dest = state.tableau[colIdx];
  if (!canPlaceOnTableau(cards[0], dest)) return false;

  snapshot();
  removeFromSource(cards.length);
  dest.push(...cards);
  flipExposedSource();

  state.moves++;
  clearSelection();
  startTimer();
  render();
  return true;
}

function doMoveToFoundation(card, fIdx) {
  if (card.suit !== SUITS[fIdx]) return false;

  const pile = state.foundations[fIdx];
  if (!canPlaceOnFoundation(card, pile)) return false;

  snapshot();
  removeFromSource(1);
  pile.push(card);
  flipExposedSource();

  state.moves++;
  clearSelection();
  startTimer();
  render();
  checkWin();
  return true;
}

function attemptMoveTo(targetType, targetIdx) {
  const cards = getSelectedCards();
  if (!cards || cards.length === 0) return false;

  if (targetType === 'tableau')    return doMoveToTableau(cards, targetIdx);
  if (targetType === 'foundation') {
    if (cards.length !== 1) return false;
    return doMoveToFoundation(cards[0], targetIdx);
  }
  return false;
}

/* =========================================================
   Stock / waste
   ========================================================= */

function drawFromStock() {
  if (gameWon) return;

  if (state.stock.length === 0) {
    if (state.waste.length === 0) return;
    // Recycle: flip the whole waste back over into the stock
    snapshot();
    state.stock = state.waste.reverse();
    state.waste = [];
    for (const c of state.stock) c.faceUp = false;
  } else {
    snapshot();
    const card = state.stock.pop();
    card.faceUp = true;
    state.waste.push(card);
  }

  state.moves++;
  clearSelection();
  startTimer();
  render();
}

/* =========================================================
   Win detection
   ========================================================= */

function checkWin() {
  const total = state.foundations.reduce((sum, f) => sum + f.length, 0);
  if (total < 52) return;

  gameWon = true;
  stopTimer();
  updateHud();
  showOverlay(
    'You Win! 🎉',
    'Solved in ' + state.moves + ' moves and ' + formatTime(elapsed) + '.'
  );
}

/* =========================================================
   Click handling
   ========================================================= */

function onBoardClick(e) {
  if (gameWon) return;

  const pileEl = e.target.closest('[data-pile]');
  if (!pileEl || !boardEl.contains(pileEl)) return;

  const pileType = pileEl.dataset.pile;
  const pileIdx = Number(pileEl.dataset.col);

  if (pileType === 'stock') {
    drawFromStock();
    return;
  }

  const cardEl = e.target.closest('.card');
  const cardIdx = cardEl ? Number(cardEl.dataset.index) : -1;

  if (cardEl && Number.isFinite(cardIdx) && cardIdx >= 0) {
    handleCardClick(pileType, pileIdx, cardIdx);
  } else {
    handleEmptyClick(pileType, pileIdx);
  }
}

function handleCardClick(pileType, pileIdx, cardIdx) {
  const card = getCard(pileType, pileIdx, cardIdx);

  if (selection) {
    const same =
      selection.pileType === pileType &&
      selection.pileIdx === pileIdx &&
      selection.cardIndex === cardIdx;

    if (same) {
      clearSelection();
      render();
      return;
    }

    if (attemptMoveTo(pileType, pileIdx)) return;
    clearSelection();
  }

  if (!card || !card.faceUp) {
    render();
    return;
  }

  if (pileType === 'tableau') {
    selection = { pileType, pileIdx, cardIndex: cardIdx };
  } else if (pileType === 'waste' && cardIdx === state.waste.length - 1) {
    selection = { pileType, pileIdx: -1, cardIndex: cardIdx };
  }

  render();
}

function handleEmptyClick(pileType, pileIdx) {
  if (selection) {
    if (attemptMoveTo(pileType, pileIdx)) return;
    clearSelection();
  }
  render();
}

/* =========================================================
   Double-click: send a single exposed card to its foundation
   ========================================================= */

function onBoardDblClick(e) {
  if (gameWon) return;

  const cardEl = e.target.closest('.card');
  if (!cardEl) return;

  const pileEl = cardEl.closest('[data-pile]');
  if (!pileEl) return;

  const pileType = pileEl.dataset.pile;
  const pileIdx = Number(pileEl.dataset.col);
  const cardIdx = Number(cardEl.dataset.index);
  if (!Number.isFinite(cardIdx) || cardIdx < 0) return;

  let card = null;
  let sel = null;

  if (pileType === 'waste') {
    if (cardIdx !== state.waste.length - 1) return;
    card = state.waste[cardIdx];
    sel = { pileType: 'waste', pileIdx: -1, cardIndex: cardIdx };
  } else if (pileType === 'tableau') {
    const col = state.tableau[pileIdx];
    if (cardIdx !== col.length - 1) return;
    card = col[cardIdx];
    sel = { pileType: 'tableau', pileIdx, cardIndex: cardIdx };
  } else {
    return;
  }

  if (!card || !card.faceUp) return;

  selection = sel;
  const fIdx = SUITS.indexOf(card.suit);

  if (!doMoveToFoundation(card, fIdx)) {
    clearSelection();
    render();
  }
}

/* =========================================================
   Overlay
   ========================================================= */

function showOverlay(title, text) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayEl.classList.remove('hidden');
}

function hideOverlay() {
  overlayEl.classList.add('hidden');
}

/* =========================================================
   Board construction
   ========================================================= */

function buildTableau() {
  tableauEl.innerHTML = '';
  tableauEls = [];

  for (let i = 0; i < 7; i++) {
    const col = document.createElement('div');
    col.className = 'pile column';
    col.dataset.pile = 'tableau';
    col.dataset.col = String(i);
    tableauEl.appendChild(col);
    tableauEls.push(col);
  }
}

/* =========================================================
   Wiring
   ========================================================= */

boardEl.addEventListener('click', onBoardClick);
boardEl.addEventListener('dblclick', onBoardDblClick);

undoBtn.addEventListener('click', undo);
restartBtn.addEventListener('click', newGame);
overlayBtn.addEventListener('click', newGame);

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    layout();
    render();
  }, 120);
});

/* =========================================================
   Boot
   ========================================================= */

layout();
buildTableau();
newGame();
