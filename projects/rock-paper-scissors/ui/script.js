
(() => {
  'use strict';

  // ==========================================
  // PIXELERA - ROCK PAPER SCISSORS
  // ==========================================

  const MOVES = ['rock', 'paper', 'scissors'];

  const ICONS = {
    rock: '✊',
    paper: '✋',
    scissors: '✌️'
  };

  const BEATS = {
    rock: 'scissors',
    paper: 'rock',
    scissors: 'paper'
  };

  const STORAGE_KEY = 'pixelera-rps-stats-v1';

  const DEFAULT_STATS = {
    wins: 0,
    losses: 0,
    draws: 0,
    currentStreak: 0,
    bestStreak: 0
  };

  // ==========================================
  // DOM ELEMENTS
  // ==========================================

  const $ = (id) => document.getElementById(id);

  const ui = {
    mode: $('mode-select'),
    difficulty: $('difficulty-select'),
    difficultyNote: $('difficulty-note'),

    playerScore: $('player-score'),
    computerScore: $('computer-score'),
    roundLabel: $('round-label'),

    playerDisplay: $('player-display'),
    computerDisplay: $('computer-display'),

    arenaStatus: $('arena-status'),

    resultTitle: $('result-title'),
    resultMessage: $('result-message'),

    progressText: $('progress-text'),
    progressTrack: $('progress-track'),
    progressFill: $('progress-fill'),

    playAgain: $('play-again'),
    newMatch: $('new-match'),

    choiceButtons: [
      ...document.querySelectorAll('[data-choice]')
    ],

    statWins: $('stat-wins'),
    statLosses: $('stat-losses'),
    statDraws: $('stat-draws'),
    statStreak: $('stat-streak'),
    statBest: $('stat-best')
  };

  // ==========================================
  // GAME STATE
  // ==========================================

  let match = createMatchState();
  let stats = loadStats();

  let roundLocked = false;

  function createMatchState() {
    return {
      player: 0,
      computer: 0,
      round: 1,
      playerHistory: [],
      finished: false
    };
  }

  // ==========================================
  // LOCAL STORAGE
  // ==========================================

  function loadStats() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(STORAGE_KEY)
      );

      if (!saved || typeof saved !== 'object') {
        return { ...DEFAULT_STATS };
      }

      return Object.fromEntries(
        Object.keys(DEFAULT_STATS).map((key) => [
          key,
          Number.isSafeInteger(saved[key]) && saved[key] >= 0
            ? saved[key]
            : 0
        ])
      );

    } catch (error) {
      return { ...DEFAULT_STATS };
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(stats)
      );
    } catch (error) {
      // Game remains playable if storage is unavailable.
    }
  }

  // ==========================================
  // COMPUTER AI
  // ==========================================

  function randomMove() {
    return MOVES[
      Math.floor(Math.random() * MOVES.length)
    ];
  }

  function mostFrequentPreviousMove(history) {
    if (!history.length) return null;

    const counts = {
      rock: 0,
      paper: 0,
      scissors: 0
    };

    history.forEach((move) => {
      counts[move] += 1;
    });

    const highest = Math.max(
      ...Object.values(counts)
    );

    const tied = MOVES.filter(
      (move) => counts[move] === highest
    );

    return tied[
      Math.floor(Math.random() * tied.length)
    ];
  }

  // Computer only receives previous player moves.
  // It never receives the current player selection.

  function chooseComputerMove(difficulty, previousMoves) {

    // EASY: Completely random.
    if (
      difficulty === 'easy' ||
      previousMoves.length === 0
    ) {
      return randomMove();
    }

    const commonMove = mostFrequentPreviousMove(
      previousMoves
    );

    const counterMove = MOVES.find(
      (move) => BEATS[move] === commonMove
    );

    // MEDIUM: 25% pattern-based, 75% random.
    if (difficulty === 'medium') {
      return Math.random() < 0.25
        ? counterMove
        : randomMove();
    }

    // HARD: 75% pattern-based, 25% random.
    return Math.random() < 0.75
      ? counterMove
      : randomMove();
  }

  // ==========================================
  // GAME RULES
  // ==========================================

  function getTargetWins() {
    if (ui.mode.value === 'unlimited') {
      return null;
    }

    return Math.ceil(
      Number(ui.mode.value) / 2
    );
  }

  function getRoundResult(playerMove, computerMove) {

    if (playerMove === computerMove) {
      return 'draw';
    }

    return BEATS[playerMove] === computerMove
      ? 'win'
      : 'loss';
  }

  // ==========================================
  // DISPLAY FUNCTIONS
  // ==========================================

  function setDisplay(element, move) {

    element.textContent = move
      ? ICONS[move]
      : '?';

    element.classList.remove('reveal');

    if (move) {
      void element.offsetWidth;
      element.classList.add('reveal');
    }
  }

  function setResult(title, message, outcome = '') {

    ui.resultTitle.textContent = title;

    ui.resultTitle.className =
      `result-title ${outcome}`.trim();

    ui.resultMessage.textContent = message;
  }

  function capitalize(word) {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }

  // ==========================================
  // SCOREBOARD
  // ==========================================

  function updateScoreboard() {

    ui.playerScore.textContent = match.player;

    ui.computerScore.textContent = match.computer;

    ui.roundLabel.textContent =
      `ROUND ${match.round}`;

    const target = getTargetWins();

    if (target === null) {

      ui.progressText.textContent =
        `${match.round - 1} rounds played`;

      ui.progressTrack.setAttribute(
        'aria-valuemax',
        String(Math.max(1, match.round - 1))
      );

      ui.progressTrack.setAttribute(
        'aria-valuenow',
        String(match.round - 1)
      );

      ui.progressFill.style.width = '100%';

    } else {

      const progress = Math.min(
        match.player + match.computer,
        (target * 2 - 1)
      );

      ui.progressText.textContent =
        `${progress} / ${(target * 2 - 1)} decisive wins`;

      ui.progressTrack.setAttribute(
        'aria-valuemax',
        String((target * 2 - 1))
      );

      ui.progressTrack.setAttribute(
        'aria-valuenow',
        String(progress)
      );

      ui.progressFill.style.width =
        `${Math.min(
          100,
          progress / ((target * 2 - 1)) * 100
        )}%`;
    }
  }

  // ==========================================
  // STATISTICS
  // ==========================================

  function updateStatsDisplay() {

    ui.statWins.textContent = stats.wins;

    ui.statLosses.textContent = stats.losses;

    ui.statDraws.textContent = stats.draws;

    ui.statStreak.textContent =
      stats.currentStreak;

    ui.statBest.textContent =
      stats.bestStreak;
  }

  // ==========================================
  // BUTTON CONTROL
  // ==========================================

  function setChoicesDisabled(disabled) {

    ui.choiceButtons.forEach((button) => {
      button.disabled = disabled;
    });
  }

  // ==========================================
  // MATCH ENDING
  // ==========================================

  function finishMatch() {

    const target = getTargetWins();

    if (
      target === null ||
      (
        match.player < target &&
        match.computer < target
      )
    ) {
      return false;
    }

    match.finished = true; if (match.player > match.computer) window.px?.win();

    setChoicesDisabled(true);

    ui.playAgain.hidden = false;

    ui.arenaStatus.textContent = 'MATCH COMPLETE';

    if (match.player > match.computer) {

      setResult(
        '🏆 YOU WIN THE MATCH!',
        `Final score: ${match.player}–${match.computer}. Brilliant play.`,
        'win'
      );

    } else {

      setResult(
        'CPU WINS THE MATCH',
        `Final score: ${match.player}–${match.computer}. Run it back?`,
        'loss'
      );
    }

    return true;
  }

  // ==========================================
  // PLAY ROUND
  // ==========================================

  function playRound(playerMove) {

    // Prevent duplicate rounds.
    if (roundLocked || match.finished) {
      return;
    }

    roundLocked = true;

    setChoicesDisabled(true);

    ui.playAgain.hidden = true;

    // IMPORTANT:
    // Computer chooses before current player move
    // is used to calculate the result.

    const computerMove = chooseComputerMove(
      ui.difficulty.value,
      match.playerHistory
    );

    const outcome = getRoundResult(
      playerMove,
      computerMove
    );

    // Store player move for future AI decisions.
    match.playerHistory.push(playerMove);

    // Reveal both moves.
    setDisplay(ui.playerDisplay, playerMove);

    setDisplay(ui.computerDisplay, computerMove);

    ui.choiceButtons.forEach((button) => {

      button.classList.toggle(
        'selected',
        button.dataset.choice === playerMove
      );

    });

    ui.arenaStatus.textContent = 'ROUND RESULT';

    // ========================================
    // PLAYER WINS
    // ========================================

    if (outcome === 'win') {

      match.player += 1;

      stats.wins += 1;

      stats.currentStreak += 1;

      stats.bestStreak = Math.max(
        stats.bestStreak,
        stats.currentStreak
      );

      setResult(
        'YOU WIN THIS ROUND!',
        `${capitalize(playerMove)} beats ${computerMove}. Nice move!`,
        'win'
      );

    }

    // ========================================
    // COMPUTER WINS
    // ========================================

    else if (outcome === 'loss') {

      match.computer += 1;

      stats.losses += 1;

      stats.currentStreak = 0;

      setResult(
        'CPU TAKES THE ROUND',
        `${capitalize(computerMove)} beats ${playerMove}. The machine got this one.`,
        'loss'
      );

    }

    // ========================================
    // DRAW
    // ========================================

    else {

      stats.draws += 1;

      stats.currentStreak = 0;

      setResult(
        'IT’S A DRAW!',
        `Both chose ${playerMove}. No points this round — try again.`,
        'draw'
      );
    }

    // ========================================
    // UPDATE GAME
    // ========================================

    match.round += 1;

    saveStats();

    updateStatsDisplay();

    updateScoreboard();

    // Check whether the match has ended.
    if (!finishMatch()) {

      ui.arenaStatus.textContent =
        'YOUR MOVE NEXT';

      // Brief reveal delay.
      window.setTimeout(() => {

        if (!match.finished) {

          roundLocked = false;

          setChoicesDisabled(false);
        }

      }, 450);
    }
  }

  // ==========================================
  // RESET MATCH
  // ==========================================

  function resetMatch() {

    match = createMatchState();

    roundLocked = false;

    ui.playAgain.hidden = true;

    ui.arenaStatus.textContent =
      'AWAITING YOUR MOVE';

    ui.choiceButtons.forEach((button) => {

      button.classList.remove('selected');

    });

    setChoicesDisabled(false);

    setDisplay(ui.playerDisplay, null);

    setDisplay(ui.computerDisplay, null);

    setResult(
      'MAKE YOUR MOVE',
      'Choose rock, paper, or scissors to start the round.'
    );

    updateScoreboard();
  }

  // ==========================================
  // DIFFICULTY DESCRIPTION
  // ==========================================

  function updateDifficultyNote() {

    const notes = {

      easy: 'Completely random · no pattern reading',

      medium: 'Mostly random · occasional pattern reads',

      hard: 'Adapts to your previous choices'

    };

    ui.difficultyNote.textContent =
      notes[ui.difficulty.value];
  }

  // ==========================================
  // EVENT LISTENERS
  // ==========================================

  // Player choices.
  ui.choiceButtons.forEach((button) => {

    button.addEventListener('click', () => {

      playRound(button.dataset.choice);

    });

  });

  // Play again.
  ui.playAgain.addEventListener(
    'click',
    resetMatch
  );

  // Start a completely new match.
  ui.newMatch.addEventListener(
    'click',
    resetMatch
  );

  // Changing game mode resets the match.
  ui.mode.addEventListener(
    'change',
    resetMatch
  );

  // Changing difficulty resets the match.
  ui.difficulty.addEventListener('change', () => {

    updateDifficultyNote();

    resetMatch();

  });

  // ==========================================
  // INITIALIZE GAME
  // ==========================================

  updateDifficultyNote();

  updateStatsDisplay();

  updateScoreboard();

})();
