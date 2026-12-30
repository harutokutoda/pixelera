(function () {
  'use strict';

  /* ============================================================
     CONFIG
     ============================================================ */

  var DIFFS = {
    easy: {
      label: 'Easy',
      duration: 60,
      up: 1550, upMin: 900, upStep: 70,
      spawn: 1150, spawnMin: 720, spawnStep: 55,
      maxActive: 1, maxActiveCap: 2,
      rampEvery: 12
    },
    medium: {
      label: 'Medium',
      duration: 60,
      up: 1050, upMin: 560, upStep: 60,
      spawn: 850, spawnMin: 430, spawnStep: 50,
      maxActive: 2, maxActiveCap: 3,
      rampEvery: 9
    },
    hard: {
      label: 'Hard',
      duration: 60,
      up: 730, upMin: 340, upStep: 45,
      spawn: 620, spawnMin: 300, spawnStep: 42,
      maxActive: 2, maxActiveCap: 4,
      rampEvery: 6
    }
  };

  var POINTS_PER_HIT = 10;
  var HOLE_COUNT = 9;
  var STORE_KEY = 'pixelera.whackamole.v1';
  var HOLE_RESPAWN_COOLDOWN = 260;
  var HIT_HOLD = 150;

  /* ============================================================
     PERSISTENCE
     ============================================================ */

  var store = {
    data: { best: { easy: 0, medium: 0, hard: 0 }, diff: 'easy' },
    load: function () {
      try {
        var raw = window.localStorage.getItem(STORE_KEY);
        if (!raw) return;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return;
        if (parsed.best && typeof parsed.best === 'object') {
          for (var k in this.data.best) {
            if (Object.prototype.hasOwnProperty.call(parsed.best, k)) {
              var v = Number(parsed.best[k]);
              if (isFinite(v) && v >= 0) this.data.best[k] = v;
            }
          }
        }
        if (parsed.diff && DIFFS[parsed.diff]) this.data.diff = parsed.diff;
      } catch (e) { /* storage unavailable */ }
    },
    save: function () {
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
      } catch (e) { /* quota / privacy mode */ }
    }
  };
  store.load();

  /* ============================================================
     DOM REFERENCES
     ============================================================ */

  var boardEl    = document.getElementById('board');
  var scoreEl    = document.getElementById('score');
  var timeEl     = document.getElementById('time');
  var bestEl     = document.getElementById('best');
  var overlayEl  = document.getElementById('overlay');
  var ovTitleEl  = document.getElementById('ovTitle');
  var ovTextEl   = document.getElementById('ovText');
  var ovStatsEl  = document.getElementById('ovStats');
  var ovNoteEl   = document.getElementById('ovNote');
  var ovBtnEl    = document.getElementById('ovBtn');
  var ovHintEl   = document.getElementById('ovHint');
  var btnPrimary = document.getElementById('btnPrimary');
  var btnRestart = document.getElementById('btnRestart');
  var diffBtns   = Array.prototype.slice.call(document.querySelectorAll('.diff__btn'));

  /* ============================================================
     GAME STATE
     ============================================================ */

  var G = {
    phase: 'idle',
    diff: store.data.diff,
    score: 0,
    hits: 0,
    appeared: 0,
    missed: 0,
    clicks: 0,
    elapsed: 0,
    rafId: null,
    lastTs: 0,
    nextSpawnAt: 0,
    lastShownSecond: -1
  };

  var holes = [];

  /* ============================================================
     BOARD CONSTRUCTION
     ============================================================ */

  function buildBoard() {
    boardEl.innerHTML = '';
    holes = [];

    for (var i = 0; i < HOLE_COUNT; i++) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'hole';
      el.dataset.index = String(i);
      el.setAttribute('aria-label', 'Hole ' + (i + 1));

      el.innerHTML =
        '<span class="hole__mound"></span>' +
        '<span class="hole__opening"></span>' +
        '<span class="hole__slot">' +
          '<span class="mole">' +
            '<span class="mole__ear mole__ear--l"></span>' +
            '<span class="mole__ear mole__ear--r"></span>' +
            '<span class="mole__body">' +
              '<span class="mole__eye mole__eye--l"></span>' +
              '<span class="mole__eye mole__eye--r"></span>' +
              '<span class="mole__cheek mole__cheek--l"></span>' +
              '<span class="mole__cheek mole__cheek--r"></span>' +
              '<span class="mole__snout">' +
                '<span class="mole__nose"></span>' +
                '<span class="mole__mouth"></span>' +
              '</span>' +
            '</span>' +
          '</span>' +
        '</span>' +
        '<span class="hole__lip"></span>';

      boardEl.appendChild(el);

      holes.push({
        index: i,
        el: el,
        active: false,
        hit: false,
        expireAt: 0,
        readyAt: 0
      });
    }

    boardEl.addEventListener('animationend', function (e) {
      if (e.animationName === 'holeMiss') {
        var holeEl = e.target.closest ? e.target.closest('.hole') : null;
        if (holeEl) holeEl.classList.remove('miss');
      }
    });
  }

  /* ============================================================
     DIFFICULTY RAMP
     ============================================================ */

  function level() {
    return Math.floor(G.hits / DIFFS[G.diff].rampEvery);
  }
  function currentUpTime() {
    var c = DIFFS[G.diff];
    return Math.max(c.upMin, c.up - level() * c.upStep);
  }
  function currentSpawnInterval() {
    var c = DIFFS[G.diff];
    return Math.max(c.spawnMin, c.spawn - level() * c.spawnStep);
  }
  function currentMaxActive() {
    var c = DIFFS[G.diff];
    return Math.min(c.maxActiveCap, c.maxActive + Math.floor(level() / 4));
  }

  /* ============================================================
     MOLE LIFECYCLE
     ============================================================ */

  function activeCount() {
    var n = 0;
    for (var i = 0; i < holes.length; i++) if (holes[i].active) n++;
    return n;
  }

  function spawn(hole) {
    hole.active = true;
    hole.hit = false;
    hole.expireAt = G.elapsed + currentUpTime();
    hole.el.classList.remove('hit', 'miss');
    hole.el.classList.add('up');
    hole.el.setAttribute('aria-label', 'Mole up in hole ' + (hole.index + 1));
    G.appeared += 1;
  }

  function despawn(hole) {
    if (!hole.active) return;
    if (!hole.hit) G.missed += 1;
    hole.active = false;
    hole.hit = false;
    hole.readyAt = G.elapsed + HOLE_RESPAWN_COOLDOWN;
    hole.el.classList.remove('up');
    hole.el.setAttribute('aria-label', 'Hole ' + (hole.index + 1));
  }

  function trySpawn() {
    if (activeCount() >= currentMaxActive()) return false;
    var free = [];
    for (var i = 0; i < holes.length; i++) {
      var h = holes[i];
      if (!h.active && G.elapsed >= h.readyAt) free.push(h);
    }
    if (free.length === 0) return false;
    spawn(free[Math.floor(Math.random() * free.length)]);
    return true;
  }

  /* ============================================================
     SCORING & FEEDBACK
     ============================================================ */

  function spawnFloat(holeEl, text) {
    var el = document.createElement('span');
    el.className = 'float';
    el.textContent = text;
    holeEl.appendChild(el);
    el.addEventListener('animationend', function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
  }

  function hitMole(hole) {
    hole.hit = true;
    hole.expireAt = G.elapsed + HIT_HOLD;
    G.score += POINTS_PER_HIT;
    G.hits += 1;
    hole.el.classList.add('hit');
    spawnFloat(hole.el, '+' + POINTS_PER_HIT);
    updateScoreUI();
  }

  function missHole(hole) {
    var el = hole.el;
    el.classList.remove('miss');
    void el.offsetWidth;
    el.classList.add('miss');
  }

  /* ============================================================
     INPUT
     ============================================================ */

  function whackIndex(idx) {
    if (G.phase !== 'running') return;
    var hole = holes[idx];
    if (!hole) return;

    G.clicks += 1;

    if (hole.active && !hole.hit) {
      hitMole(hole);
    } else if (!hole.active) {
      missHole(hole);
    }
    // already-hit mole: click counts, no score
  }

  boardEl.addEventListener('pointerdown', function (e) {
    if (G.phase !== 'running') return;
    if (e.button !== 0) return; // left click / primary touch only
    var target = e.target;
    var holeEl = target && target.closest ? target.closest('.hole') : null;
    if (!holeEl) return;
    e.preventDefault();
    whackIndex(Number(holeEl.dataset.index));
  });

  boardEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.addEventListener('keydown', function (e) {
    if (e.repeat) return;

    // Number keys 1-9 whack matching hole (top row and numpad)
    if (e.key >= '1' && e.key <= '9') {
      e.preventDefault();
      whackIndex(Number(e.key) - 1);
      return;
    }

    // Skip shortcuts when a form control has focus so buttons
    // can be activated natively without double-firing.
    var tag = (e.target && e.target.tagName) || '';
    var onControl = tag === 'BUTTON' || tag === 'INPUT' ||
                    tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';

    if ((e.key === ' ' || e.code === 'Space') && !onControl) {
      e.preventDefault();
      if (G.phase === 'running' || G.phase === 'paused') {
        togglePause();
      } else if (G.phase === 'idle' || G.phase === 'over') {
        startGame();
      }
      return;
    }

    if (e.key === 'Enter' && !onControl) {
      if (G.phase === 'idle' || G.phase === 'over') {
        e.preventDefault();
        startGame();
      }
      return;
    }

    if ((e.key === 'r' || e.key === 'R') && !onControl) {
      e.preventDefault();
      startGame();
      return;
    }

    if (e.key === 'Escape' && G.phase === 'running' && !onControl) {
      e.preventDefault();
      pauseGame();
    }
  });

  /* ============================================================
     GAME LOOP
     ============================================================ */

  function startLoop() {
    if (G.rafId !== null) return;
    G.lastTs = 0;
    G.rafId = window.requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (G.rafId !== null) {
      window.cancelAnimationFrame(G.rafId);
      G.rafId = null;
    }
    G.lastTs = 0;
  }

  function loop(ts) {
    if (G.phase !== 'running') { G.rafId = null; return; }
    G.rafId = window.requestAnimationFrame(loop);

    if (!G.lastTs) G.lastTs = ts;
    var dt = ts - G.lastTs;
    G.lastTs = ts;

    if (dt < 0) dt = 0;
    if (dt > 120) dt = 120;

    G.elapsed += dt;

    var durationMs = DIFFS[G.diff].duration * 1000;
    var remaining = durationMs - G.elapsed;

    if (remaining <= 0) {
      updateTimeUI(0);
      endGame();
      return;
    }
    updateTimeUI(remaining);

    for (var i = 0; i < holes.length; i++) {
      var h = holes[i];
      if (h.active && G.elapsed >= h.expireAt) despawn(h);
    }

    if (G.elapsed >= G.nextSpawnAt) {
      if (trySpawn()) {
        G.nextSpawnAt = G.elapsed + currentSpawnInterval();
      } else {
        G.nextSpawnAt = G.elapsed + 90;
      }
    }
  }

  /* ============================================================
     UI UPDATES
     ============================================================ */

  function updateScoreUI() {
    scoreEl.textContent = String(G.score);
    scoreEl.classList.remove('bump');
    void scoreEl.offsetWidth;
    scoreEl.classList.add('bump');
  }

  scoreEl.addEventListener('animationend', function (e) {
    if (e.animationName === 'scoreBump') scoreEl.classList.remove('bump');
  });

  function updateTimeUI(remainingMs) {
    var secs = Math.max(0, Math.ceil(remainingMs / 1000));
    if (secs === G.lastShownSecond) return;
    G.lastShownSecond = secs;
    timeEl.textContent = String(secs);
    timeEl.classList.toggle('is-low', secs <= 10);
  }

  function updateBestUI() {
    bestEl.textContent = String(store.data.best[G.diff] || 0);
  }

  function syncUI() {
    var p = G.phase;
    var locked = (p === 'running' || p === 'paused');

    for (var i = 0; i < diffBtns.length; i++) {
      var b = diffBtns[i];
      b.classList.toggle('is-active', b.dataset.diff === G.diff);
      b.disabled = locked;
      b.setAttribute('aria-pressed', b.dataset.diff === G.diff ? 'true' : 'false');
    }

    if (p === 'idle') {
      btnPrimary.textContent = 'Start';
      btnPrimary.disabled = false;
    } else if (p === 'running') {
      btnPrimary.textContent = 'Pause';
      btnPrimary.disabled = false;
    } else if (p === 'paused') {
      btnPrimary.textContent = 'Resume';
      btnPrimary.disabled = false;
    } else {
      btnPrimary.textContent = 'Play Again';
      btnPrimary.disabled = false;
    }

    btnRestart.disabled = false;
  }

  /* ============================================================
     OVERLAY
     ============================================================ */

  function showOverlay(kind, opts) {
    opts = opts || {};

    if (kind === 'idle') {
      ovTitleEl.textContent = 'Whack-a-Mole';
      ovTextEl.innerHTML =
        'Moles pop out of the nine holes. <strong>Click</strong> a mole before it ducks away — ' +
        'each one is worth <strong>' + POINTS_PER_HIT + ' points</strong>. ' +
        'You have <strong>' + DIFFS[G.diff].duration + ' seconds</strong>.';
      ovStatsEl.innerHTML = '';
      ovNoteEl.textContent = '';
      ovBtnEl.textContent = 'Start Game';
      ovHintEl.textContent = 'Keys 1-9 to whack · Space to pause';
    } else if (kind === 'paused') {
      ovTitleEl.textContent = 'Paused';
      ovTextEl.innerHTML = 'Take a breath. Your score, timer and every mole are exactly where you left them.';
      ovStatsEl.innerHTML = '';
      ovNoteEl.textContent =
        'So far · ' + G.score + ' pts · ' + G.hits + ' of ' + G.appeared + ' moles hit · ' + G.missed + ' missed';
      ovBtnEl.textContent = 'Resume';
      ovHintEl.textContent = 'Press Space to resume';
    } else if (kind === 'over') {
      var acc = G.clicks > 0 ? Math.round((G.hits / G.clicks) * 100) : 0;
      var bestNow = store.data.best[G.diff] || 0;

      ovTitleEl.textContent = opts.isBest ? 'New Record!' : "Time's Up!";
      ovTextEl.innerHTML = opts.isBest
        ? 'You beat your personal best on <strong>' + DIFFS[G.diff].label + '</strong>. Outstanding whacking.'
        : 'Nice run on <strong>' + DIFFS[G.diff].label + '</strong>. Think you can go higher?';

      ovStatsEl.innerHTML =
        '<div class="stat-chip"><span class="stat-chip__label">Score</span>' +
          '<span class="stat-chip__value">' + G.score + '</span></div>' +
        '<div class="stat-chip stat-chip--best"><span class="stat-chip__label">Best</span>' +
          '<span class="stat-chip__value">' + bestNow + '</span></div>' +
        '<div class="stat-chip stat-chip--hits"><span class="stat-chip__label">Moles Hit</span>' +
          '<span class="stat-chip__value">' + G.hits +
          ' <span class="stat-chip__of">/ ' + G.appeared + '</span></span></div>' +
        '<div class="stat-chip stat-chip--miss"><span class="stat-chip__label">Missed</span>' +
          '<span class="stat-chip__value">' + G.missed + '</span></div>';

      if (G.clicks > 0) {
        ovNoteEl.textContent =
          'Click accuracy ' + acc + '% · ' + G.hits + ' hit' + (G.hits === 1 ? '' : 's') +
          ' from ' + G.clicks + ' click' + (G.clicks === 1 ? '' : 's');
      } else {
        ovNoteEl.textContent = 'No clicks this round — give it another go!';
      }

      ovBtnEl.textContent = 'Play Again';
      ovHintEl.textContent = 'Press Enter to play again';
    }

    overlayEl.classList.add('show');
    overlayEl.setAttribute('aria-hidden', 'false');
  }

  function hideOverlay() {
    overlayEl.classList.remove('show');
    overlayEl.setAttribute('aria-hidden', 'true');
  }

  /* ============================================================
     GAME FLOW
     ============================================================ */

  function resetBoard() {
    for (var i = 0; i < holes.length; i++) {
      var h = holes[i];
      h.active = false;
      h.hit = false;
      h.expireAt = 0;
      h.readyAt = 0;
      h.el.classList.remove('up', 'hit', 'miss');
      h.el.setAttribute('aria-label', 'Hole ' + (i + 1));
      var floats = h.el.querySelectorAll('.float');
      for (var j = 0; j < floats.length; j++) {
        if (floats[j].parentNode) floats[j].parentNode.removeChild(floats[j]);
      }
    }
  }

  function resetRoundStats() {
    G.score = 0;
    G.hits = 0;
    G.appeared = 0;
    G.missed = 0;
    G.clicks = 0;
    G.elapsed = 0;
    G.lastShownSecond = -1;
  }

  function startGame() {
    stopLoop();
    resetBoard();

    G.phase = 'running';
    resetRoundStats();
    G.lastTs = 0;
    G.nextSpawnAt = 260;

    scoreEl.textContent = '0';
    scoreEl.classList.remove('bump');
    timeEl.classList.remove('is-low');
    updateTimeUI(DIFFS[G.diff].duration * 1000);
    updateBestUI();
    hideOverlay();
    syncUI();
    startLoop();
  }

  function pauseGame() {
    if (G.phase !== 'running') return;
    G.phase = 'paused';
    stopLoop();
    syncUI();
    showOverlay('paused');
  }

  function resumeGame() {
    if (G.phase !== 'paused') return;
    G.phase = 'running';
    hideOverlay();
    syncUI();
    startLoop();
  }

  function togglePause() {
    if (G.phase === 'running') pauseGame();
    else if (G.phase === 'paused') resumeGame();
  }

  function endGame() {
    if (G.phase !== 'running') return;

    G.phase = 'over'; window.px?.score(G.score);
    stopLoop();

    // tally still-active moles as missed so appeared === hits + missed
    for (var i = 0; i < holes.length; i++) {
      if (holes[i].active) despawn(holes[i]);
    }

    resetBoard();
    updateTimeUI(0);

    var isBest = G.score > (store.data.best[G.diff] || 0);
    if (isBest) {
      store.data.best[G.diff] = G.score;
      store.save();
    }
    updateBestUI();
    syncUI();
    showOverlay('over', { isBest: isBest });
  }

  /* ============================================================
     EVENT WIRING
     ============================================================ */

  btnPrimary.addEventListener('click', function () {
    switch (G.phase) {
      case 'idle':    startGame();   break;
      case 'running': pauseGame();   break;
      case 'paused':  resumeGame();  break;
      case 'over':    startGame();   break;
    }
  });

  btnRestart.addEventListener('click', startGame);

  ovBtnEl.addEventListener('click', function () {
    switch (G.phase) {
      case 'idle':    startGame();   break;
      case 'paused':  resumeGame();  break;
      case 'over':    startGame();   break;
      default: break;
    }
  });

  for (var d = 0; d < diffBtns.length; d++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        if (G.phase === 'running' || G.phase === 'paused') return;
        var key = btn.dataset.diff;
        if (!DIFFS[key] || key === G.diff) return;

        G.diff = key;
        store.data.diff = key;
        store.save();

        stopLoop();
        resetBoard();
        G.phase = 'idle';
        resetRoundStats();

        scoreEl.textContent = '0';
        scoreEl.classList.remove('bump');
        timeEl.classList.remove('is-low');
        updateTimeUI(DIFFS[G.diff].duration * 1000);
        updateBestUI();
        syncUI();
        showOverlay('idle');
      });
    })(diffBtns[d]);
  }

  window.addEventListener('blur', function () { if (G.phase === 'running') pauseGame(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && G.phase === 'running') pauseGame();
  });

  window.addEventListener('pagehide', function () { stopLoop(); });

  /* ============================================================
     INIT
     ============================================================ */

  function init() {
    buildBoard();
    G.phase = 'idle';
    resetRoundStats();

    scoreEl.textContent = '0';
    updateBestUI();
    updateTimeUI(DIFFS[G.diff].duration * 1000);
    syncUI();
    showOverlay('idle');
  }

  init();
window.px?.score(Math.max(...Object.values(store.data.best)));
})();