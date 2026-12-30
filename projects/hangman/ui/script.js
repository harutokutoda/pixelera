/* ============================================================
   PIXELERA — HANGMAN
   Vanilla JS. No frameworks. Offline-ready.
   ============================================================ */

(function () {
  'use strict';

  /* ----------------------------------------------------------
     WORD BANK
     Every entry has a short hint that never reveals the answer.
     ---------------------------------------------------------- */
  const WORDS = {
    animals: {
      label: 'ANIMALS',
      words: [
        { word: 'ELEPHANT', hint: 'Huge mammal with a trunk and tusks' },
        { word: 'GIRAFFE', hint: 'Tallest living land animal' },
        { word: 'PENGUIN', hint: 'Flightless bird that swims in cold seas' },
        { word: 'DOLPHIN', hint: 'Intelligent marine mammal that clicks and leaps' },
        { word: 'KANGAROO', hint: 'Hopping marsupial from Australia' },
        { word: 'OCTOPUS', hint: 'Eight-armed sea creature' },
        { word: 'BUTTERFLY', hint: 'Winged insect that starts as a caterpillar' },
        { word: 'CROCODILE', hint: 'Armored reptile with a long snout' },
        { word: 'SQUIRREL', hint: 'Bushy-tailed rodent that hoards nuts' },
        { word: 'HEDGEHOG', hint: 'Small spiny mammal that rolls into a ball' },
        { word: 'FLAMINGO', hint: 'Pink wading bird with a curved bill' },
        { word: 'JELLYFISH', hint: 'Gelatinous drifting sea creature with tentacles' },
        { word: 'RHINOCEROS', hint: 'Heavy hoofed mammal with horns on its nose' },
        { word: 'TORTOISE', hint: 'Slow land reptile with a hard shell' },
        { word: 'PANDA', hint: 'Black-and-white bamboo-eating bear' },
        { word: 'CHIMPANZEE', hint: 'Smart ape that uses tools' },
        { word: 'WALRUS', hint: 'Tusked Arctic marine mammal' },
        { word: 'PEACOCK', hint: 'Bird famous for its colorful tail display' },
        { word: 'CHEETAH', hint: 'Fastest land animal' },
        { word: 'OTTER', hint: 'Playful river mammal that floats on its back' }
      ]
    },
    technology: {
      label: 'TECH',
      words: [
        { word: 'COMPUTER', hint: 'Machine that processes data with a CPU' },
        { word: 'KEYBOARD', hint: 'Set of keys used for typing' },
        { word: 'INTERNET', hint: 'Global network of connected devices' },
        { word: 'SOFTWARE', hint: 'Programs and apps, not hardware' },
        { word: 'ALGORITHM', hint: 'Step-by-step procedure for solving a problem' },
        { word: 'SMARTPHONE', hint: 'Pocket device with apps and a touchscreen' },
        { word: 'SATELLITE', hint: 'Object orbiting a planet' },
        { word: 'BLUETOOTH', hint: 'Short-range wireless tech for peripherals' },
        { word: 'FIREWALL', hint: 'Security barrier that filters network traffic' },
        { word: 'DATABASE', hint: 'Organized collection of stored records' },
        { word: 'ENCRYPTION', hint: 'Scrambling data so only key holders can read it' },
        { word: 'MICROPHONE', hint: 'Device that captures sound' },
        { word: 'WEBCAM', hint: 'Video camera for online calls' },
        { word: 'PIXEL', hint: 'Smallest dot on a digital display' },
        { word: 'BATTERY', hint: 'Portable store of electrical power' },
        { word: 'MONITOR', hint: 'Screen that shows your computer output' },
        { word: 'ROUTER', hint: 'Device that directs network traffic' },
        { word: 'PROCESSOR', hint: 'Chip that executes instructions' },
        { word: 'BROWSER', hint: 'App used to visit websites' },
        { word: 'PASSWORD', hint: 'Secret string that unlocks an account' }
      ]
    },
    science: {
      label: 'SCIENCE',
      words: [
        { word: 'GRAVITY', hint: 'Force that pulls objects toward each other' },
        { word: 'PHOTOSYNTHESIS', hint: 'How plants turn light into energy' },
        { word: 'MOLECULE', hint: 'Group of atoms bonded together' },
        { word: 'ELECTRON', hint: 'Negatively charged particle orbiting a nucleus' },
        { word: 'MAGNETISM', hint: 'Force that attracts iron and aligns compasses' },
        { word: 'EVOLUTION', hint: 'Change in species over generations' },
        { word: 'ECOSYSTEM', hint: 'Community of living things and their environment' },
        { word: 'NUCLEUS', hint: 'Core of an atom or cell' },
        { word: 'TELESCOPE', hint: 'Instrument for viewing distant objects' },
        { word: 'MICROSCOPE', hint: 'Instrument for viewing tiny things' },
        { word: 'CHEMISTRY', hint: 'Study of matter and its reactions' },
        { word: 'ATOM', hint: 'Smallest unit of a chemical element' },
        { word: 'ENERGY', hint: 'Capacity to do work' },
        { word: 'VOLCANO', hint: 'Mountain that erupts molten rock' },
        { word: 'EARTHQUAKE', hint: 'Sudden shaking of the ground' },
        { word: 'GENETICS', hint: 'Study of heredity and DNA' },
        { word: 'ORBIT', hint: 'Curved path of a body around another' },
        { word: 'FOSSIL', hint: 'Preserved remains of ancient life' },
        { word: 'CLIMATE', hint: 'Long-term weather pattern of a region' },
        { word: 'BACTERIA', hint: 'Tiny single-celled organisms' }
      ]
    },
    food: {
      label: 'FOOD',
      words: [
        { word: 'PIZZA', hint: 'Flatbread topped with cheese and sauce' },
        { word: 'SPAGHETTI', hint: 'Long thin pasta served with sauce' },
        { word: 'CHOCOLATE', hint: 'Sweet treat made from cocoa' },
        { word: 'SANDWICH', hint: 'Filling between two slices of bread' },
        { word: 'PANCAKES', hint: 'Flat cakes cooked on a griddle' },
        { word: 'AVOCADO', hint: 'Green creamy fruit used in guacamole' },
        { word: 'BROCCOLI', hint: 'Green vegetable with a tree-like shape' },
        { word: 'CINNAMON', hint: 'Warm spice from tree bark' },
        { word: 'DUMPLING', hint: 'Dough parcel with a savory filling' },
        { word: 'LASAGNA', hint: 'Layered pasta bake with sauce and cheese' },
        { word: 'POPCORN', hint: 'Snack that pops when heated' },
        { word: 'STRAWBERRY', hint: 'Red fruit with seeds on the outside' },
        { word: 'CHEESEBURGER', hint: 'Grilled patty in a bun with melted cheese' },
        { word: 'SMOOTHIE', hint: 'Blended fruit drink' },
        { word: 'OMELETTE', hint: 'Folded egg dish with fillings' },
        { word: 'NOODLES', hint: 'Long strands of dough, often in soup' },
        { word: 'YOGURT', hint: 'Cultured dairy product' },
        { word: 'PRETZEL', hint: 'Twisted baked snack with salt' },
        { word: 'CURRY', hint: 'Spiced dish often served with rice' },
        { word: 'WAFFLE', hint: 'Grid-patterned breakfast cake' }
      ]
    },
    countries: {
      label: 'COUNTRIES',
      words: [
        { word: 'AUSTRALIA', hint: 'Continent and country with kangaroos' },
        { word: 'BRAZIL', hint: 'South American country famous for Carnival' },
        { word: 'CANADA', hint: 'Northern neighbor of the United States' },
        { word: 'DENMARK', hint: 'Scandinavian country of LEGO and hygge' },
        { word: 'ETHIOPIA', hint: 'East African country known for coffee' },
        { word: 'FRANCE', hint: 'European country of wine and the Eiffel Tower' },
        { word: 'GERMANY', hint: 'European country of beer and the autobahn' },
        { word: 'ICELAND', hint: 'Nordic island of geysers and glaciers' },
        { word: 'JAPAN', hint: 'Island nation of sushi and cherry blossoms' },
        { word: 'MOROCCO', hint: 'North African country of Marrakech and tagines' },
        { word: 'NORWAY', hint: 'Land of fjords and midnight sun' },
        { word: 'PORTUGAL', hint: 'Iberian country of port wine and explorers' },
        { word: 'SINGAPORE', hint: 'Island city-state at the tip of the Malay Peninsula' },
        { word: 'THAILAND', hint: 'Southeast Asian country of temples and pad thai' },
        { word: 'VIETNAM', hint: 'Southeast Asian country of pho and Halong Bay' },
        { word: 'MEXICO', hint: 'Country of tacos and ancient pyramids' },
        { word: 'EGYPT', hint: 'Land of pyramids and the Nile' },
        { word: 'GREECE', hint: 'Birthplace of democracy and the Olympics' },
        { word: 'INDIA', hint: 'Country of the Taj Mahal and spices' },
        { word: 'KENYA', hint: 'East African country famous for safaris' }
      ]
    },
    general: {
      label: 'GENERAL',
      words: [
        { word: 'LIBRARY', hint: 'Building full of borrowed books' },
        { word: 'UMBRELLA', hint: 'Rain shield you hold overhead' },
        { word: 'MOUNTAIN', hint: 'Tall natural landform with a peak' },
        { word: 'BIRTHDAY', hint: 'Annual celebration of the day you were born' },
        { word: 'HOLIDAY', hint: 'A day off for rest or celebration' },
        { word: 'MUSIC', hint: 'Organized sound with rhythm and melody' },
        { word: 'PAINTING', hint: 'Art made with brushes and pigment' },
        { word: 'TRIANGLE', hint: 'Three-sided polygon' },
        { word: 'DICTIONARY', hint: 'Reference book of word meanings' },
        { word: 'CALENDAR', hint: 'Chart of days, weeks, and months' },
        { word: 'FESTIVAL', hint: 'Community event with food, music, and fun' },
        { word: 'TREASURE', hint: 'Hidden riches, often buried' },
        { word: 'ADVENTURE', hint: 'Exciting and risky journey' },
        { word: 'MYSTERY', hint: 'Puzzle or story with an unknown answer' },
        { word: 'WHISPER', hint: 'Very quiet way of speaking' },
        { word: 'JOURNEY', hint: 'A trip from one place to another' },
        { word: 'HORIZON', hint: 'Line where earth meets sky' },
        { word: 'COMPASS', hint: 'Tool that points north' },
        { word: 'SHADOW', hint: 'Dark shape cast by an object blocking light' },
        { word: 'THUNDER', hint: 'Loud rumble that follows lightning' }
      ]
    }
  };

  /* ----------------------------------------------------------
     CONFIG
     ---------------------------------------------------------- */
  const DIFFICULTIES = {
    easy:   { label: 'EASY',   maxWrong: 10 },
    medium: { label: 'MEDIUM', maxWrong: 7 },
    hard:   { label: 'HARD',   maxWrong: 5 }
  };

  const TOTAL_PARTS = 10;
  const STATS_KEY = 'pixelera_hangman_stats_v1';
  const PREFS_KEY = 'pixelera_hangman_prefs_v1';

  /* ----------------------------------------------------------
     STATE
     ---------------------------------------------------------- */
  const state = {
    category: 'animals',
    difficulty: 'medium',
    word: '',
    hint: '',
    hintUsed: false,
    guessed: new Set(),
    wrong: 0,
    maxWrong: 7,
    over: false,
    won: false,
    lastWord: ''
  };

  let stats = { wins: 0, losses: 0, streak: 0, best: 0, words: 0 };

  /* ----------------------------------------------------------
     DOM REFERENCES
     ---------------------------------------------------------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    wordDisplay: $('#wordDisplay'),
    keyboard: $('#keyboard'),
    categoryChip: $('#categoryChip'),
    difficultyChip: $('#difficultyChip'),
    hintBox: $('#hintBox'),
    hintBtn: $('#hintBtn'),
    restartBtn: $('#restartBtn'),
    attempts: $('#attempts'),
    modal: $('#modal'),
    modalTitle: $('#modalTitle'),
    modalText: $('#modalText'),
    modalWord: $('#modalWord'),
    playAgainBtn: $('#playAgainBtn'),
    statWins: $('#statWins'),
    statLosses: $('#statLosses'),
    statStreak: $('#statStreak'),
    statBest: $('#statBest'),
    statWords: $('#statWords'),
    hangman: $('#hangman'),
    parts: $$('.part'),
    diffBar: $('#diffBar'),
    catBar: $('#catBar')
  };

  const partMap = new Map();
  els.parts.forEach((p) => partMap.set(Number(p.dataset.part), p));

  /* ----------------------------------------------------------
     PERSISTENCE
     ---------------------------------------------------------- */
  function loadStats() {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        stats = {
          wins: Number(parsed.wins) || 0,
          losses: Number(parsed.losses) || 0,
          streak: Number(parsed.streak) || 0,
          best: Number(parsed.best) || 0,
          words: Number(parsed.words) || 0
        };
      }
    } catch (err) {
      /* localStorage unavailable — use defaults */
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch (err) {
      /* ignore */
    }
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.difficulty && DIFFICULTIES[parsed.difficulty]) {
          state.difficulty = parsed.difficulty;
        }
        if (parsed.category && WORDS[parsed.category]) {
          state.category = parsed.category;
        }
      }
    } catch (err) {
      /* ignore */
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ difficulty: state.difficulty, category: state.category })
      );
    } catch (err) {
      /* ignore */
    }
  }

  /* ----------------------------------------------------------
     KEYBOARD BUILD
     ---------------------------------------------------------- */
  function buildKeyboard() {
    els.keyboard.innerHTML = '';
    for (let i = 0; i < 26; i++) {
      const letter = String.fromCharCode(65 + i);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key';
      btn.dataset.letter = letter;
      btn.textContent = letter;
      btn.addEventListener('click', () => handleGuess(letter));
      els.keyboard.appendChild(btn);
    }
  }

  /* ----------------------------------------------------------
     GAME START
     ---------------------------------------------------------- */
  function pickWord() {
    const list = WORDS[state.category].words;
    let entry = list[Math.floor(Math.random() * list.length)];
    let tries = 0;
    while (entry.word === state.lastWord && tries < 10 && list.length > 1) {
      entry = list[Math.floor(Math.random() * list.length)];
      tries++;
    }
    state.lastWord = entry.word;
    return entry;
  }

  function startGame() {
    if (localStorage.getItem('pixeleraHangmanOpen')) {
      localStorage.removeItem('pixeleraHangmanOpen');
      stats.streak = 0;
      if (typeof saveStats === 'function') saveStats();
      updateStatsUI();
    }
    state.guessed = new Set();
    state.wrong = 0;
    state.hintUsed = false;
    state.over = false;
    state.won = false;
    state.maxWrong = DIFFICULTIES[state.difficulty].maxWrong;

    const entry = pickWord();
    state.word = entry.word;
    state.hint = entry.hint;

    hideModal();
    resetHangman();
    buildWordDisplay();
    resetKeyboard();
    updateAttempts();
    updateMeta();
    resetHintUI();
  }

  function resetHangman() {
    (window.pxFx || []).splice(0).forEach(clearTimeout);
    els.hangman.classList.remove('dead');
    els.parts.forEach((p) => p.classList.remove('visible'));
  }

  function buildWordDisplay() {
    els.wordDisplay.innerHTML = '';
    for (const ch of state.word) {
      const tile = document.createElement('span');
      tile.className = 'letter-tile';
      tile.setAttribute('aria-hidden', 'true');
      els.wordDisplay.appendChild(tile);
    }
  }

  function resetKeyboard() {
    $$('.key').forEach((btn) => {
      btn.disabled = false;
      btn.classList.remove('correct', 'wrong');
    });
  }

  function updateAttempts() {
    const remaining = state.maxWrong - state.wrong;
    els.attempts.innerHTML = '';
    for (let i = 0; i < state.maxWrong; i++) {
      const pip = document.createElement('span');
      pip.className = 'pip ' + (i < remaining ? 'alive' : 'dead');
      els.attempts.appendChild(pip);
    }
  }

  function updateMeta() {
    els.categoryChip.textContent = WORDS[state.category].label;
    els.difficultyChip.textContent = DIFFICULTIES[state.difficulty].label;
  }

  function resetHintUI() {
    els.hintBox.textContent = '';
    els.hintBox.classList.remove('visible');
    els.hintBtn.disabled = false;
    els.hintBtn.textContent = 'SHOW HINT';
    els.hintBtn.classList.remove('used');
  }

  /* ----------------------------------------------------------
     GUESS HANDLING
     ---------------------------------------------------------- */
  function handleGuess(letter) {
    if (state.over) return;
    if (state.guessed.has(letter)) return;
    if (letter.length !== 1 || letter < 'A' || letter > 'Z') return;

    localStorage.setItem('pixeleraHangmanOpen', '1'), state.guessed.add(letter);

    if (state.word.includes(letter)) {
      revealLetter(letter);
      markKey(letter, 'correct');
      if (isWordComplete()) {
        endGame(true);
      }
    } else {
      state.wrong++;
      markKey(letter, 'wrong');
      drawPart(state.wrong);
      updateAttempts();
      if (state.wrong >= state.maxWrong) {
        endGame(false);
      }
    }
  }

  function revealLetter(letter) {
    const tiles = els.wordDisplay.children;
    for (let i = 0; i < state.word.length; i++) {
      if (state.word[i] === letter) {
        tiles[i].textContent = letter;
        tiles[i].classList.add('revealed');
      }
    }
  }

  function isWordComplete() {
    for (const ch of state.word) {
      if (!state.guessed.has(ch)) return false;
    }
    return true;
  }

  function markKey(letter, result) {
    const btn = els.keyboard.querySelector('[data-letter="' + letter + '"]');
    if (btn) {
      btn.classList.add(result);
      btn.disabled = true;
    }
  }

  function drawPart(index) {
    const part = partMap.get(index);
    if (part) part.classList.add('visible');
  }

  /* ----------------------------------------------------------
     END GAME
     ---------------------------------------------------------- */
  function endGame(won) {
    localStorage.removeItem('pixeleraHangmanOpen');
    state.over = true;
    state.won = won;

    $$('.key').forEach((btn) => { btn.disabled = true; });
    els.hintBtn.disabled = true;

    if (won) {
      stats.wins++;
      stats.streak++;
      if (stats.streak > stats.best) stats.best = stats.streak; window.px?.score(stats.best);
      stats.words++;
      saveStats();
      updateStatsUI();
      showModal(true);
    } else {
      revealWord();
      animateRemainingParts();
      stats.losses++;
      stats.streak = 0;
      stats.words++;
      saveStats();
      updateStatsUI();
      showModal(false);
    }
  }

  function revealWord() {
    const tiles = els.wordDisplay.children;
    for (let i = 0; i < state.word.length; i++) {
      const ch = state.word[i];
      tiles[i].textContent = ch;
      if (state.guessed.has(ch)) {
        tiles[i].classList.add('revealed');
      } else {
        tiles[i].classList.add('missed');
      }
    }
  }

  function animateRemainingParts() {
    const toAnimate = [];
    for (let i = state.wrong + 1; i <= TOTAL_PARTS; i++) {
      const part = partMap.get(i);
      if (part && !part.classList.contains('visible')) {
        toAnimate.push(part);
      }
    }
    toAnimate.forEach((part, idx) => {
      (window.pxFx ||= []).push(setTimeout(() => part.classList.add('visible'), idx * 130));
    });
    const delay = toAnimate.length * 130 + 160;
    window.pxFx = window.pxFx || [];
    window.pxFx.push(setTimeout(() => els.hangman.classList.add('dead'), delay));
  }

  /* ----------------------------------------------------------
     MODAL
     ---------------------------------------------------------- */
  function showModal(won) {
    els.modal.hidden = false;
    void els.modal.offsetWidth; /* force reflow so transition plays */
    els.modal.classList.add('show');

    if (won) {
      els.modalTitle.textContent = 'VICTORY';
      els.modalTitle.className = 'win';
      els.modalText.textContent = 'You guessed the word:';
    } else {
      els.modalTitle.textContent = 'GAME OVER';
      els.modalTitle.className = 'lose';
      els.modalText.textContent = 'The word was:';
    }
    els.modalWord.textContent = state.word;
  }

  function hideModal() {
    els.modal.classList.remove('show');
    els.modal.hidden = true;
  }

  /* ----------------------------------------------------------
     STATS UI
     ---------------------------------------------------------- */
  function updateStatsUI() {
    els.statWins.textContent = stats.wins;
    els.statLosses.textContent = stats.losses;
    els.statStreak.textContent = stats.streak;
    els.statBest.textContent = stats.best;
    els.statWords.textContent = stats.words;
  }

  /* ----------------------------------------------------------
     HINT
     ---------------------------------------------------------- */
  function useHint() {
    if (state.hintUsed || state.over) return;
    state.hintUsed = true;
    els.hintBox.textContent = state.hint;
    els.hintBox.classList.add('visible');
    els.hintBtn.disabled = true;
    els.hintBtn.textContent = 'HINT USED';
    els.hintBtn.classList.add('used');
  }

  /* ----------------------------------------------------------
     DIFFICULTY / CATEGORY SWITCHING
     ---------------------------------------------------------- */
  function updateActiveButtons() {
    $$('.diff-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.diff === state.difficulty);
    });
    $$('.cat-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cat === state.category);
    });
  }

  function setDifficulty(diff) {
    if (!DIFFICULTIES[diff]) return;
    if (state.difficulty === diff) return;
    state.difficulty = diff;
    savePrefs();
    updateActiveButtons();
    startGame();
  }

  function setCategory(cat) {
    if (!WORDS[cat]) return;
    if (state.category === cat) return;
    state.category = cat;
    savePrefs();
    updateActiveButtons();
    startGame();
  }

  /* ----------------------------------------------------------
     INIT
     ---------------------------------------------------------- */
  function init() {
    loadStats();
    loadPrefs();
    buildKeyboard();
    updateStatsUI();
    updateActiveButtons();
    startGame();

    /* buttons */
    els.restartBtn.addEventListener('click', startGame);
    els.playAgainBtn.addEventListener('click', startGame);
    els.hintBtn.addEventListener('click', useHint);

    /* difficulty / category bars */
    els.diffBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.diff-btn');
      if (!btn) return;
      setDifficulty(btn.dataset.diff);
    });

    els.catBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.cat-btn');
      if (!btn) return;
      setCategory(btn.dataset.cat);
    });

    /* physical keyboard */
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1) {
        const letter = e.key.toUpperCase();
        if (letter >= 'A' && letter <= 'Z') {
          e.preventDefault();
          handleGuess(letter);
        }
      }
    });
  }

  /* ----------------------------------------------------------
     BOOT
     ---------------------------------------------------------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
window.px?.score(stats.best);
})();