(function () {
  'use strict';

  /* =========================================================
     CONSTANTS
     ========================================================= */
  const W = 480, H = 640;
  const HS_KEY = 'pixelera.spaceinvaders.highscore';
  const MARGIN = 10;
  const EW = 24, EH = 18;
  const POINTS = [60, 35, 15];
  const PLAYER_BASE_Y = H - 56;
  const MAX_PLAYER_BULLETS = 8;
  const MAX_ENEMY_BULLETS = 7;
  const SHOOT_COOLDOWN = 0.18;
  const RAPID_COOLDOWN = 0.08;
  const SPRITE_PAD = 6;
  const FINAL_WAVE = 10;

  const INVINCIBLE = false;

  const BOSS_SCALE = 6;
  const BOSS_W = 13 * BOSS_SCALE;
  const BOSS_H = 9 * BOSS_SCALE;
  const BOSS_HP = 45;

  // Power-up tuning
  const POWERUP_DROP_CHANCE = 0.07;
  const POWERUP_FALL_SPEED = 78;
  const POWERUP_SIZE = 22;
  const RAPID_DURATION = 6;
  const TRIPLE_DURATION = 8;

  const POWERUP_COLORS = {
    RAPID: '#7cf6ff',
    TRIPLE: '#ffd166',
    SHIELD: '#b6ff5d',
    LIFE: '#ff5d8f'
  };
  const POWERUP_LETTERS = { RAPID: 'R', TRIPLE: 'T', SHIELD: 'S', LIFE: '+' };

  /* =========================================================
     UTILITIES
     ========================================================= */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const overlaps = (a, b) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  /* =========================================================
     CANVAS SETUP
     ========================================================= */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  let DPR = 1;

  function resizeCanvasBuffer() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.imageSmoothingEnabled = false;
  }
  resizeCanvasBuffer();

  /* =========================================================
     DOM REFERENCES
     ========================================================= */
  const el = (id) => document.getElementById(id);
  const els = {
    score: el('scoreVal'), high: el('highVal'), wave: el('waveVal'),
    lives: el('livesVal'), stage: el('stage'), stageWrap: el('stageWrap'),
    overlay: el('overlay'), ovTitle: el('ovTitle'), ovSub: el('ovSub'),
    ovBody: el('ovBody'), ovBtn: el('ovBtn'),
    btnStart: el('btnStart'), btnPause: el('btnPause'),
    btnRestart: el('btnRestart'), btnMute: el('btnMute'),
    tLeft: el('tLeft'), tRight: el('tRight'), tFire: el('tFire')
  };

  /* =========================================================
     RESPONSIVE LAYOUT
     ========================================================= */
  function layout() {
    const aw = els.stageWrap.clientWidth;
    const ah = els.stageWrap.clientHeight;
    if (aw <= 0 || ah <= 0) return;
    const scale = Math.min(aw / W, ah / H);
    els.stage.style.width = Math.floor(W * scale) + 'px';
    els.stage.style.height = Math.floor(H * scale) + 'px';
  }
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 120));
  if (window.ResizeObserver) new ResizeObserver(layout).observe(els.stageWrap);

  /* =========================================================
     AUDIO
     ========================================================= */
  const Sound = {
    ctx: null, master: null, noiseBuf: null, ready: false, muted: false,
    init() {
      if (this.ready) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.28;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.ready = true;
    },
    setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.28; },
    tone(o) {
      if (!this.ready || this.muted) return;
      const opt = o || {}, f = opt.f || 440, f2 = opt.f2 || null, d = opt.d || 0.1,
        t = opt.t || 'square', v = opt.v == null ? 0.15 : opt.v, delay = opt.delay || 0;
      const c = this.ctx, t0 = c.currentTime + delay;
      const osc = c.createOscillator(), gain = c.createGain();
      osc.type = t; osc.frequency.setValueAtTime(f, t0);
      if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + d);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(v, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      osc.connect(gain).connect(this.master);
      osc.start(t0); osc.stop(t0 + d + 0.03);
    },
    noise(o) {
      if (!this.ready || this.muted || !this.noiseBuf) return;
      const opt = o || {}, d = opt.d || 0.18, v = opt.v == null ? 0.16 : opt.v,
        freq = opt.f || 1800, delay = opt.delay || 0;
      const c = this.ctx, t0 = c.currentTime + delay;
      const src = c.createBufferSource(), filt = c.createBiquadFilter(), gain = c.createGain();
      src.buffer = this.noiseBuf;
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(freq, t0);
      filt.frequency.exponentialRampToValueAtTime(Math.max(90, freq * 0.22), t0 + d);
      gain.gain.setValueAtTime(v, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      src.connect(filt).connect(gain).connect(this.master);
      src.start(t0); src.stop(t0 + d + 0.03);
    },
    shoot() { this.tone({ f: 940, f2: 300, d: 0.09, t: 'square', v: 0.09 }); },
    enemyHit() {
      this.noise({ d: 0.16, v: 0.15, f: 2800 });
      this.tone({ f: 280, f2: 70, d: 0.16, t: 'sawtooth', v: 0.07 });
    },
    enemyDamage() { this.tone({ f: 620, f2: 420, d: 0.05, t: 'square', v: 0.06 }); },
    bossHit() {
      this.tone({ f: 160, f2: 60, d: 0.12, t: 'sawtooth', v: 0.09 });
      this.noise({ d: 0.08, v: 0.06, f: 900 });
    },
    dive() { this.tone({ f: 900, f2: 180, d: 0.32, t: 'sawtooth', v: 0.08 }); },
    playerHit() {
      this.tone({ f: 320, f2: 48, d: 0.5, t: 'sawtooth', v: 0.2 });
      this.noise({ d: 0.4, v: 0.18, f: 1100 });
    },
    shieldBreak() {
      this.tone({ f: 880, f2: 220, d: 0.22, t: 'square', v: 0.12 });
      this.noise({ d: 0.15, v: 0.10, f: 2400 });
    },
    powerup() {
      [660, 880, 1100].forEach((f, i) =>
        this.tone({ f, d: 0.11, t: 'square', v: 0.10, delay: i * 0.055 }));
    },
    waveClear() {
      [523, 659, 784, 1046].forEach((f, i) => this.tone({ f, d: 0.2, t: 'square', v: 0.11, delay: i * 0.09 }));
    },
    bossWarning() {
      [220, 170, 130].forEach((f, i) => this.tone({ f, d: 0.32, t: 'sawtooth', v: 0.12, delay: i * 0.28 }));
    },
    victory() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone({ f, d: 0.28, t: 'square', v: 0.13, delay: i * 0.13 }));
    },
    gameOver() {
      [440, 330, 247, 165].forEach((f, i) => this.tone({ f, d: 0.34, t: 'triangle', v: 0.15, delay: i * 0.16 }));
    },
    ui() { this.tone({ f: 680, d: 0.06, t: 'square', v: 0.07 }); }
  };

  /* =========================================================
     SPRITES
     ========================================================= */
  const PAT_PLAYER = [
    '.....A.....', '....ABA....', '....ABA....', '.A..ABA..A.',
    'AAA.ABA.AAA', 'AAAAAAAAAAA', 'AA.AAAAA.AA'
  ];
  const PAT_E = [
    ['#..##..#', '#.####.#', '##+##+##', '########', '.#.##.#.', '#..##..#'],
    ['...##...', '..####..', '.######.', '##+##+##', '########', '.#....#.'],
    ['..####..', '.######.', '#+####+#', '########', '..####..', '.#.##.#.']
  ];
  const PAT_BOSS = [
    '.....#.#.....', '....#####....', '...##+++##...', '..###+++###..',
    '.###+++++###.', '#####+++#####', '##o##+++##o##', '.#.#.###.#.#.',
    '...#.....#...'
  ];

  function makeSprite(rows, px, palette, glow) {
    const w = rows[0].length * px, h = rows.length * px;
    const c = document.createElement('canvas');
    c.width = w + SPRITE_PAD * 2;
    c.height = h + SPRITE_PAD * 2;
    const g = c.getContext('2d');
    g.shadowColor = glow; g.shadowBlur = 8;
    for (let pass = 0; pass < 2; pass++) {
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        for (let i = 0; i < row.length; i++) {
          const ch = row[i];
          if (ch === '.' || !palette[ch]) continue;
          g.fillStyle = palette[ch];
          g.fillRect(SPRITE_PAD + i * px, SPRITE_PAD + r * px, px, px);
        }
      }
    }
    return { canvas: c, w, h };
  }

  const SPRITES = {
    player: makeSprite(PAT_PLAYER, 3, { A: '#dffbff', B: '#3fe3ff' }, '#2fd8ff'),
    enemies: [
      makeSprite(PAT_E[0], 3, { '#': '#ff8ab0', '+': '#ffffff' }, '#ff2d6f'),
      makeSprite(PAT_E[1], 3, { '#': '#ffd166', '+': '#ffffff' }, '#ffab00'),
      makeSprite(PAT_E[2], 3, { '#': '#7cf6ff', '+': '#ffffff' }, '#00c8ff')
    ],
    boss: makeSprite(PAT_BOSS, BOSS_SCALE, { '#': '#ff5d8f', '+': '#ffe066', 'o': '#5b0f2e' }, '#ff2d6f')
  };
  const ENEMY_COLORS = ['#ff5d8f', '#ffd166', '#7cf6ff'];

  function drawSprite(spr, x, y, alpha) {
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.drawImage(spr.canvas, Math.round(x) - SPRITE_PAD, Math.round(y) - SPRITE_PAD);
    if (alpha !== undefined) ctx.globalAlpha = 1;
  }

  /* =========================================================
     STARFIELD
     ========================================================= */
  const stars = [];
  let starTime = 0;

  function initStars() {
    stars.length = 0;
    for (let i = 0; i < 120; i++) {
      const layer = i % 3;
      stars.push({
        x: Math.random() * W, y: Math.random() * H, layer,
        size: layer === 2 ? 2 : layer === 1 ? 1.5 : 1,
        speed: 8 + layer * 24, alpha: 0.22 + layer * 0.22,
        tw: Math.random() * Math.PI * 2
      });
    }
  }
  function updateStars(dt) {
    starTime += dt;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.y += s.speed * dt;
      if (s.y > H + 2) { s.y = -2; s.x = Math.random() * W; }
    }
  }
  function drawStars() {
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = 0.75 + 0.25 * Math.sin(starTime * 2 + s.tw);
      ctx.globalAlpha = s.alpha * tw;
      ctx.fillStyle = s.layer === 2 ? '#cfe8ff' : '#8fa6c9';
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }
  let bgGrad = null;
  function drawBackground() {
    if (!bgGrad) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#05070f');
      bgGrad.addColorStop(0.55, '#080a1c');
      bgGrad.addColorStop(1, '#140b26');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
    drawStars();
  }

  /* =========================================================
     GAME STATE
     ========================================================= */
  let gameState = 'menu';
  let resumeState = 'playing';
  let stateTime = 0;
  let score = 0, highScore = 0, lives = 3, wave = 1;
  let readyTimer = 0, waveTimer = 0, fireTimer = 1.4, shake = 0;
  let diverCount = 0, diveCooldown = 0;

  const player = {
    x: (W - 33) / 2, y: PLAYER_BASE_Y,
    w: 33, h: 21, speed: 270,
    cooldown: 0, invuln: 0, recoil: 0, alive: true,
    shield: false, rapidTimer: 0, tripleTimer: 0
  };

  let formation = null;
  let boss = null;
  const playerBullets = [];
  const enemyBullets = [];
  const particles = [];
  const powerUps = [];
  const keys = { left: false, right: false, fire: false };

  function loadHigh() {
    try { const v = parseInt(localStorage.getItem(HS_KEY), 10); return isNaN(v) ? 0 : v; }
    catch (e) { return 0; }
  }
  function saveHigh(v) { try { localStorage.setItem(HS_KEY, String(v)); } catch (e) {} }
  highScore = loadHigh(); window.px?.score(highScore);

  /* =========================================================
     HUD
     ========================================================= */
  function renderLives() {
    els.lives.innerHTML = '';
    const shown = Math.max(lives, 0);
    for (let i = 0; i < Math.max(3, shown); i++) {
      const s = document.createElement('i');
      s.className = 'life' + (i < shown ? '' : ' lost');
      els.lives.appendChild(s);
    }
    els.lives.setAttribute('aria-label', shown + ' lives remaining');
  }
  function updateHUD() {
    els.score.textContent = score;
    els.high.textContent = highScore;
    els.wave.textContent = (boss && boss.alive) ? 'BOSS' : wave;
    renderLives();
  }
  function addScore(n) {
    score += n;
    if (score > highScore) { highScore = score; saveHigh(highScore); }
    updateHUD();
  }

  /* =========================================================
     OVERLAY
     ========================================================= */
  function showOverlay(title, sub, bodyHTML, btnLabel, btnAction) {
    els.ovTitle.textContent = title;
    els.ovSub.textContent = sub;
    els.ovBody.innerHTML = bodyHTML || '';
    if (btnLabel) {
      els.ovBtn.style.display = '';
      els.ovBtn.textContent = btnLabel;
      els.ovBtn.onclick = function () { els.ovBtn.blur(); btnAction(); };
    } else {
      els.ovBtn.style.display = 'none';
      els.ovBtn.onclick = null;
    }
    els.overlay.classList.add('show');
  }
  function hideOverlay() { els.overlay.classList.remove('show'); }
  function setButtons() {
    const inGame = gameState === 'playing' || gameState === 'ready' || gameState === 'paused';
    els.btnStart.disabled = inGame;
    els.btnPause.disabled = !inGame;
    els.btnPause.textContent = gameState === 'paused' ? 'RESUME' : 'PAUSE';
  }

  /* =========================================================
     ENEMY SCALING
     ========================================================= */
  function enemyHpFor(waveNum, type) {
    if (waveNum <= 1) return 1;
    const tier = Math.floor((waveNum - 2) / 2);
    const typeBonus = type === 0 ? 1 : 0;
    return Math.min(1 + tier + typeBonus, 4);
  }
  function pointsFor(e) { return POINTS[e.type] + (e.maxHp - 1) * 10; }
  function maxDivers() {
    if (wave < 2) return 0;
    if (wave <= 6) return 1;
    return 2;
  }
  function diveCooldownFor(w) {
    const base = w <= 4 ? rand(8, 12) : w <= 7 ? rand(6, 10) : rand(5, 8);
    return Math.max(3.0, base - w * 0.1);
  }

  /* =========================================================
     FORMATION
     ========================================================= */
  function createFormation(waveNum) {
    const cols = clamp(5 + Math.floor(waveNum / 2), 5, 8);
    const rows = clamp(3 + Math.floor(waveNum / 4), 3, 4);

    const fieldW = (W - MARGIN * 2) * 0.85;
    const cellW = fieldW / cols;
    const cellH = 46;

    const totalEnemyWidth = (cols - 1) * cellW + EW;
    const startX = (W - totalEnemyWidth) / 2;

    const enemies = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const type = r === 0 ? 0 : (r <= 2 ? 1 : 2);
        const hp = enemyHpFor(waveNum, type);

        const jx = rand(-cellW * 0.22, cellW * 0.22);
        const jy = rand(-cellH * 0.18, cellH * 0.18);
        const ox = startX + c * cellW + jx;
        const oy = 72 + r * cellH + cellH / 2 - EH / 2 + jy;

        enemies.push({
          type, hp, maxHp: hp,
          hitFlash: 0, alive: true, state: 'formation',
          ox, oy, x: ox, y: oy, w: EW, h: EH,
          vx: 0, vy: 0, angle: 0, diveSpeed: 0,
          diveTimer: (function () {
            const minW = waveNum <= 2 ? 10 : waveNum <= 4 ? 7 : waveNum <= 6 ? 5 : 3;
            const maxW = waveNum <= 2 ? 20 : waveNum <= 4 ? 14 : waveNum <= 6 ? 10 : 7;
            return rand(minW, maxW);
          })()
        });
      }
    }

    formation = {
      x: 0, y: 0, dir: 1,
      drop: 6,
      lastDrop: 0,
      speed: 0,
      totalSpawned: enemies.length,
      enemies
    };
  }

  function aliveEnemies() {
    if (!formation) return [];
    const out = [];
    for (let i = 0; i < formation.enemies.length; i++) {
      if (formation.enemies[i].alive) out.push(formation.enemies[i]);
    }
    return out;
  }
  function lowestEnemyY() {
    if (!formation) return -Infinity;
    let lowest = -Infinity;
    for (let i = 0; i < formation.enemies.length; i++) {
      const e = formation.enemies[i];
      if (!e.alive || e.state !== 'formation') continue;
      if (e.y + e.h > lowest) lowest = e.y + e.h;
    }
    return lowest;
  }

  /* -------- Dive launch -------- */
  function startDive(e) {
    e.state = 'diving';
    e.diveSpeed = 130 + wave * 10;

    const dx = (player.x + player.w / 2) - (e.x + EW / 2);
    const dy = (player.y + player.h / 2) - (e.y + EH / 2);
    const len = Math.hypot(dx, dy) || 1;

    e.vx = (dx / len) * e.diveSpeed * 0.55;
    e.vy = Math.max(85, (dy / len) * e.diveSpeed);
    e.angle = 0;

    explode(e.x + EW / 2, e.y + EH / 2, ENEMY_COLORS[e.type], 8, 130);
    Sound.dive();
  }

  /* -------- Enemy update -------- */
  function updateEnemies(dt) {
    const f = formation;
    if (!f) return;

    diveCooldown = Math.max(0, diveCooldown - dt);

    diverCount = 0;
    let formationCount = 0, aliveCount = 0;
    let minOx = Infinity, maxOx = -Infinity;

    for (let i = 0; i < f.enemies.length; i++) {
      const e = f.enemies[i];
      if (!e.alive) continue;
      aliveCount++;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.state === 'diving') diverCount++;
      else {
        formationCount++;
        if (e.ox < minOx) minOx = e.ox;
        if (e.ox > maxOx) maxOx = e.ox;
      }
    }
    if (aliveCount === 0) return;

    if (formationCount > 0) {
      const ratio = formationCount / Math.max(1, f.totalSpawned);
      const base = 30 + (wave - 1) * 8;
      f.speed = Math.min(base * (1 + (1 - ratio) * 2.0), 210);

      f.x += f.dir * f.speed * dt;
      f.y += (0.4 + wave * 0.1) * dt;

      const leftX = f.x + minOx;
      const rightX = f.x + maxOx + EW;
      let bounced = false;

      if (f.dir > 0 && rightX >= W - MARGIN) {
        f.dir = -1;
        f.x = Math.min(f.x, W - MARGIN - maxOx - EW);
        bounced = true;
      } else if (f.dir < 0 && leftX <= MARGIN) {
        f.dir = 1;
        f.x = Math.max(f.x, MARGIN - minOx);
        bounced = true;
      }

      if (bounced && (stateTime - f.lastDrop) > 2.0) {
        f.y += f.drop;
        f.lastDrop = stateTime;
      }
    }

    for (let i = 0; i < f.enemies.length; i++) {
      const e = f.enemies[i];
      if (!e.alive) continue;

      if (e.state === 'formation') {
        e.x = f.x + e.ox;
        e.y = f.y + e.oy;
        e.diveTimer -= dt;
      } else if (e.state === 'diving') {
        const px = player.x + player.w / 2;
        const py = player.y + player.h / 2;
        const cx = e.x + EW / 2;
        const cy = e.y + EH / 2;
        const dx = px - cx, dy = py - cy;
        const len = Math.hypot(dx, dy) || 1;

        const HOMING = 350;
        e.vx += (dx / len) * HOMING * dt;
        e.vy += (dy / len) * HOMING * dt;

        const sp = Math.hypot(e.vx, e.vy);
        if (sp > e.diveSpeed) {
          e.vx = e.vx / sp * e.diveSpeed;
          e.vy = e.vy / sp * e.diveSpeed;
        }

        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.angle = Math.atan2(e.vy, e.vx) - Math.PI / 2;

        if (Math.random() < 0.45) {
          const life = rand(0.18, 0.38);
          particles.push({
            x: e.x + EW / 2 + rand(-4, 4),
            y: e.y + EH / 2 + rand(-4, 4),
            vx: rand(-18, 18), vy: rand(-45, -12),
            life, maxLife: life, size: 2, color: ENEMY_COLORS[e.type]
          });
        }

        if (e.y > H + 16) {
          e.alive = false;
          explode(e.x + EW / 2, H - 8, ENEMY_COLORS[e.type], 10, 140);
        }
      }
    }

    if (wave >= 2 && diverCount < maxDivers() && diveCooldown <= 0) {
      const px = player.x + player.w / 2;
      const ready = [];
      for (let i = 0; i < f.enemies.length; i++) {
        const e = f.enemies[i];
        if (!e.alive || e.state !== 'formation') continue;
        if (e.diveTimer <= 0) ready.push(e);
      }
      if (ready.length > 0) {
        ready.sort((a, b) => {
          const da = Math.abs((a.x + EW / 2) - px);
          const db = Math.abs((b.x + EW / 2) - px);
          return da - db;
        });
        let chosen;
        if (Math.random() < 0.7) chosen = ready[randInt(0, Math.min(1, ready.length - 1))];
        else chosen = ready[randInt(0, ready.length - 1)];
        startDive(chosen);
        diveCooldown = diveCooldownFor(wave);
      }
    }
  }

  /* =========================================================
     BOSS
     ========================================================= */
  function createBoss() {
    boss = {
      x: (W - BOSS_W) / 2, y: 64, w: BOSS_W, h: BOSS_H,
      hp: BOSS_HP, maxHp: BOSS_HP, dir: 1, speed: 78,
      fireTimer: 1.5, aimTimer: 2.2, hitFlash: 0,
      descend: 8, alive: true
    };
  }
  function updateBoss(dt) {
    const b = boss;
    if (!b || !b.alive) return;
    b.x += b.dir * b.speed * dt;
    if (b.x < 16) { b.x = 16; b.dir = 1; }
    if (b.x + b.w > W - 16) { b.x = W - 16 - b.w; b.dir = -1; }
    b.y += b.descend * dt;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);

    b.fireTimer -= dt;
    if (b.fireTimer <= 0 && enemyBullets.length < 12) {
      b.fireTimer = 1.35;
      const cx = b.x + b.w / 2 - 3, cy = b.y + b.h - 6;
      const spread = [-90, 0, 90];
      for (let i = 0; i < spread.length; i++) {
        enemyBullets.push({ x: cx, y: cy, w: 6, h: 12, vx: spread[i], vy: 195 });
      }
    }
    b.aimTimer -= dt;
    if (b.aimTimer <= 0 && enemyBullets.length < 14) {
      b.aimTimer = 2.2;
      const bx = b.x + b.w / 2, by = b.y + b.h;
      const px = player.x + player.w / 2, py = player.y;
      const dx = px - bx, dy = py - by;
      const len = Math.hypot(dx, dy) || 1;
      const sp = 240;
      let vy = (dy / len) * sp;
      if (vy < 80) vy = 80;
      enemyBullets.push({ x: bx - 3, y: by, w: 6, h: 12, vx: (dx / len) * sp, vy });
    }
  }
  function bossDefeated() {
    if (!boss) return;
    boss.alive = false;
    shake = 16;
    const cx = boss.x + boss.w / 2, cy = boss.y + boss.h / 2;
    explode(cx, cy, '#ff5d8f', 34, 300);
    explode(cx, cy, '#ffe066', 24, 240);
    explode(cx, cy, '#ffffff', 16, 180);
    addScore(750);
    victory();
  }
  function drawBoss() {
    if (!boss || !boss.alive) return;
    drawSprite(SPRITES.boss, boss.x, boss.y);
    if (boss.hitFlash > 0) {
      ctx.globalAlpha = Math.min(1, boss.hitFlash * 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(boss.x), Math.round(boss.y), boss.w, boss.h);
      ctx.globalAlpha = 1;
    }
  }
  function drawBossBar() {
    if (!boss || !boss.alive) return;
    const barW = W - 130, barH = 8, bx = 65, by = 22;
    ctx.fillStyle = 'rgba(4,8,20,0.78)';
    ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
    ctx.strokeStyle = 'rgba(255,93,143,0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 2.5, by - 2.5, barW + 5, barH + 5);
    const ratio = Math.max(0, boss.hp / boss.maxHp);
    const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
    grad.addColorStop(0, '#ff5d8f');
    grad.addColorStop(1, '#ffd166');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, barW * ratio, barH);
    ctx.fillStyle = '#ffd9e5';
    ctx.font = '700 9px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CAPITAL SHIP', W / 2, by - 7);
    ctx.textAlign = 'left';
  }

  /* =========================================================
     ENEMY FIRE — fully aimed at player (fixes corner camping)
     ========================================================= */
  function enemyShoot() {
    if (!formation || enemyBullets.length >= MAX_ENEMY_BULLETS) return;

    const px = player.x + player.w / 2;
    const candidates = [];
    for (let i = 0; i < formation.enemies.length; i++) {
      const e = formation.enemies[i];
      if (e.alive && e.state === 'formation') candidates.push(e);
    }
    if (candidates.length === 0) return;

    candidates.sort((a, b) => {
      const da = Math.abs((a.x + EW / 2) - px);
      const db = Math.abs((b.x + EW / 2) - px);
      return da - db;
    });
    const poolSize = Math.min(5, candidates.length);
    const shooter = candidates[randInt(0, poolSize - 1)];

    const sx = shooter.x + EW / 2;
    const sy = shooter.y + EH;
    const py = player.y;
    const dx = px - sx;
    const dy = Math.max(1, py - sy);
    const len = Math.hypot(dx, dy) || 1;
    const speed = Math.min(170 + wave * 15, 340);

    // Full aim at player's current position — no more safe corners.
    enemyBullets.push({
      x: sx - 3, y: sy, w: 6, h: 12,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed
    });
  }

  function updateEnemyFire(dt) {
    fireTimer -= dt;
    if (fireTimer <= 0) {
      const interval = Math.max(0.35, rand(0.7, 1.8) / (1 + wave * 0.1));
      fireTimer = interval;
      enemyShoot();
    }
  }

  /* =========================================================
     PARTICLES
     ========================================================= */
  function explode(x, y, color, count, power) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(40, power);
      const life = rand(0.3, 0.75);
      particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life, maxLife: life, size: rand(1.5, 3.5), color
      });
    }
    if (particles.length > 320) particles.splice(0, particles.length - 320);
  }
  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 170 * dt;
      p.vx *= 1 - 2.6 * dt;
    }
  }

  /* =========================================================
     POWER-UPS
     ========================================================= */
  function spawnPowerUp(x, y) {
    const r = Math.random();
    let type;
    if (r < 0.35) type = 'RAPID';
    else if (r < 0.65) type = 'TRIPLE';
    else if (r < 0.94) type = 'SHIELD';
    else type = 'LIFE';

    powerUps.push({
      x: x - POWERUP_SIZE / 2,
      y: y - POWERUP_SIZE / 2,
      w: POWERUP_SIZE, h: POWERUP_SIZE,
      type, vy: POWERUP_FALL_SPEED,
      life: 0
    });
  }

  function updatePowerUps(dt) {
    for (let i = powerUps.length - 1; i >= 0; i--) {
      const p = powerUps[i];
      p.y += p.vy * dt;
      p.life += dt;

      if (p.y > H + 24) { powerUps.splice(i, 1); continue; }

      if (player.alive) {
        const box = playerHitbox();
        if (overlaps(p, box)) {
          applyPowerUp(p.type);
          explode(p.x + POWERUP_SIZE / 2, p.y + POWERUP_SIZE / 2,
            POWERUP_COLORS[p.type], 16, 200);
          shake = Math.max(shake, 5);
          Sound.powerup();
          powerUps.splice(i, 1);
        }
      }
    }
  }

  function applyPowerUp(type) {
    switch (type) {
      case 'RAPID':   player.rapidTimer = RAPID_DURATION; break;
      case 'TRIPLE':  player.tripleTimer = TRIPLE_DURATION; break;
      case 'SHIELD':  player.shield = true; break;
      case 'LIFE':
        lives = Math.min(lives + 1, 5);
        updateHUD();
        break;
    }
  }

  function drawPowerUps() {
    for (let i = 0; i < powerUps.length; i++) {
      const p = powerUps[i];
      const cx = p.x + POWERUP_SIZE / 2;
      const cy = p.y + POWERUP_SIZE / 2;
      const pulse = 0.55 + 0.45 * Math.sin(p.life * 8);
      const color = POWERUP_COLORS[p.type];

      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 14 * pulse;

      // Hexagon backing
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k - Math.PI / 6;
        const px = cx + Math.cos(a) * (POWERUP_SIZE / 2);
        const py = cy + Math.sin(a) * (POWERUP_SIZE / 2);
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(6,10,20,0.9)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Letter icon
      ctx.shadowBlur = 0;
      ctx.fillStyle = color;
      ctx.font = '700 13px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(POWERUP_LETTERS[p.type], cx, cy + 1);
      ctx.restore();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  function drawBuffs() {
    let x = 12;
    const y = 12;
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    if (player.shield) {
      ctx.fillStyle = POWERUP_COLORS.SHIELD;
      ctx.fillText('SHIELD', x, y);
      x += 54;
    }
    if (player.rapidTimer > 0) {
      ctx.fillStyle = POWERUP_COLORS.RAPID;
      ctx.fillText('RAPID ' + Math.ceil(player.rapidTimer), x, y);
      x += 62;
    }
    if (player.tripleTimer > 0) {
      ctx.fillStyle = POWERUP_COLORS.TRIPLE;
      ctx.fillText('TRIPLE ' + Math.ceil(player.tripleTimer), x, y);
      x += 70;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  /* =========================================================
     PLAYER
     ========================================================= */
  function playerHitbox() {
    return { x: player.x + 5, y: player.y + 4, w: player.w - 10, h: player.h - 6 };
  }

  function shoot() {
    if (player.cooldown > 0) return;
    if (playerBullets.length >= MAX_PLAYER_BULLETS) return;

    const rapid = player.rapidTimer > 0;
    const triple = player.tripleTimer > 0;

    player.cooldown = rapid ? RAPID_COOLDOWN : SHOOT_COOLDOWN;
    player.recoil = 1;

    const cx = player.x + player.w / 2;
    const by = player.y - 12;

    if (triple) {
      playerBullets.push({ x: cx - 2, y: by, w: 4, h: 12, vx: 0, vy: -660 });
      playerBullets.push({ x: cx - 8, y: player.y - 8, w: 4, h: 12, vx: -130, vy: -640 });
      playerBullets.push({ x: cx + 4, y: player.y - 8, w: 4, h: 12, vx: 130, vy: -640 });
    } else {
      playerBullets.push({ x: cx - 2, y: by, w: 4, h: 12, vx: 0, vy: -660 });
    }

    for (let i = 0; i < 5; i++) {
      const life = rand(0.12, 0.26);
      particles.push({
        x: cx + rand(-4, 4), y: player.y + 2,
        vx: rand(-70, 70), vy: rand(-30, 130),
        life, maxLife: life, size: 2, color: '#9ff6ff'
      });
    }

    Sound.shoot();
  }

  function updatePlayer(dt) {
    let dir = 0;
    if (keys.left) dir -= 1;
    if (keys.right) dir += 1;
    player.x += dir * player.speed * dt;
    player.x = clamp(player.x, 6, W - 6 - player.w);

    player.cooldown = Math.max(0, player.cooldown - dt);
    player.invuln = Math.max(0, player.invuln - dt);
    player.recoil = Math.max(0, player.recoil - dt * 6);
    player.y = PLAYER_BASE_Y + player.recoil * 2;
    player.rapidTimer = Math.max(0, player.rapidTimer - dt);
    player.tripleTimer = Math.max(0, player.tripleTimer - dt);

    if (keys.fire) shoot();
  }

  function damagePlayer() {
    if (INVINCIBLE) return;
    if (player.invuln > 0 || !player.alive) return;

    // Shield absorbs the hit instead of a life.
    if (player.shield) {
      player.shield = false;
      player.invuln = 1.2;
      shake = 8;
      explode(player.x + player.w / 2, player.y + player.h / 2, '#b6ff5d', 20, 200);
      Sound.shieldBreak();
      return;
    }

    lives--;
    player.invuln = 2.2;
    shake = 10;

    explode(player.x + player.w / 2, player.y + player.h / 2, '#ff7fa8', 26, 220);
    explode(player.x + player.w / 2, player.y + player.h / 2, '#ffffff', 10, 140);
    Sound.playerHit();
    updateHUD();

    if (lives <= 0) { player.alive = false; gameOver('HULL DESTROYED'); }
  }

  /* =========================================================
     BULLETS
     ========================================================= */
  function updateBullets(dt) {
    for (let i = playerBullets.length - 1; i >= 0; i--) {
      const b = playerBullets[i];
      b.x += (b.vx || 0) * dt;
      b.y += b.vy * dt;
      if (b.y + b.h < -12 || b.x < -20 || b.x > W + 20) playerBullets.splice(i, 1);
    }
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      b.x += (b.vx || 0) * dt;
      b.y += b.vy * dt;
      if (b.y > H + 12 || b.x < -24 || b.x > W + 24) enemyBullets.splice(i, 1);
    }
  }

  /* =========================================================
     COLLISIONS
     ========================================================= */
  function onEnemyKilled(e) {
    addScore(pointsFor(e));
    explode(e.x + e.w / 2, e.y + e.h / 2, ENEMY_COLORS[e.type], 14, 190);
    explode(e.x + e.w / 2, e.y + e.h / 2, '#ffffff', 5, 110);
    shake = Math.max(shake, 4);
    Sound.enemyHit();

    if (Math.random() < POWERUP_DROP_CHANCE) {
      spawnPowerUp(e.x + e.w / 2, e.y + e.h / 2);
    }
  }

  function handleCollisions() {
    if (formation) {
      for (let i = playerBullets.length - 1; i >= 0; i--) {
        const b = playerBullets[i];
        let hit = false;
        for (let j = 0; j < formation.enemies.length; j++) {
          const e = formation.enemies[j];
          if (!e.alive) continue;
          if (overlaps(b, e)) {
            hit = true;
            e.hp -= 1;
            e.hitFlash = 0.12;
            if (e.hp <= 0) { e.alive = false; onEnemyKilled(e); }
            else {
              explode(b.x + b.w / 2, b.y, ENEMY_COLORS[e.type], 4, 90);
              Sound.enemyDamage();
            }
            break;
          }
        }
        if (hit) playerBullets.splice(i, 1);
      }
    }

    if (boss && boss.alive) {
      for (let i = playerBullets.length - 1; i >= 0; i--) {
        const b = playerBullets[i];
        if (overlaps(b, boss)) {
          playerBullets.splice(i, 1);
          boss.hp -= 1;
          boss.hitFlash = 0.1;
          explode(b.x + b.w / 2, b.y, '#ffd166', 5, 120);
          if (boss.hp <= 0) { bossDefeated(); break; }
          else Sound.bossHit();
        }
      }
    }

    if (player.alive && formation) {
      const box = playerHitbox();
      for (let i = 0; i < formation.enemies.length; i++) {
        const e = formation.enemies[i];
        if (!e.alive || e.state !== 'diving') continue;
        const eb = { x: e.x + 3, y: e.y + 2, w: EW - 6, h: EH - 4 };
        if (overlaps(box, eb)) {
          e.alive = false;
          explode(e.x + EW / 2, e.y + EH / 2, ENEMY_COLORS[e.type], 18, 200);
          shake = Math.max(shake, 8);
          damagePlayer();
          break;
        }
      }
    }

    if (player.alive && player.invuln <= 0) {
      const box = playerHitbox();
      for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        if (overlaps(b, box)) {
          enemyBullets.splice(i, 1);
          damagePlayer();
          break;
        }
      }
    }
  }

  /* =========================================================
     WAVE / GAME FLOW
     ========================================================= */
  function resetRun() {
    score = 0; lives = 3; wave = 1;
    player.alive = true; player.invuln = 0; player.cooldown = 0; player.recoil = 0;
    player.shield = false; player.rapidTimer = 0; player.tripleTimer = 0;
    player.x = (W - player.w) / 2; player.y = PLAYER_BASE_Y;
    playerBullets.length = 0; enemyBullets.length = 0;
    particles.length = 0; powerUps.length = 0;
    formation = null; boss = null;
    diverCount = 0; diveCooldown = 0;
    updateHUD();
  }
  function startWave(n) {
    wave = n;
    playerBullets.length = 0; enemyBullets.length = 0;
    particles.length = 0; powerUps.length = 0;
    player.x = (W - player.w) / 2; player.y = PLAYER_BASE_Y;
    player.cooldown = 0; player.recoil = 0;
    formation = null; boss = null;
    diverCount = 0; diveCooldown = 0;

    if (n >= FINAL_WAVE) {
      createBoss();
      readyTimer = 2.4;
      Sound.bossWarning();
    } else {
      createFormation(n);
      fireTimer = Math.max(0.7, 1.6 - wave * 0.06);
      readyTimer = 1.3;
    }

    gameState = 'ready';
    stateTime = 0;
    hideOverlay();
    updateHUD();
    setButtons();
  }
  function startNewGame() { Sound.init(); Sound.ui(); resetRun(); startWave(1); }
  function togglePause() {
    if (gameState === 'playing' || gameState === 'ready') {
      resumeState = gameState;
      gameState = 'paused'; keys.fire = false;
      showOverlay('PAUSED', 'SYSTEM HOLD',
        '<p>Take a breath, pilot.</p><p class="hint">P / ESC to resume</p>',
        'RESUME', togglePause);
      setButtons(); Sound.ui();
    } else if (gameState === 'paused') {
      gameState = resumeState;
      hideOverlay(); setButtons(); Sound.ui();
    }
  }
  function completeWave() {
    gameState = 'waveComplete'; stateTime = 0; waveTimer = 2.2;
    const bonus = 100 * wave;
    addScore(bonus);
    explode(W / 2, H / 2, '#7cf6ff', 22, 260);
    Sound.waveClear();
    showOverlay(
      'WAVE ' + wave + ' CLEARED', 'SECTOR SECURED',
      '<p class="big">BONUS +' + bonus + '</p><p>Reinforcements inbound…</p>',
      null, null
    );
    setButtons();
  }
  function victory() {
    gameState = 'victory'; stateTime = 0; window.px?.score(score);
    enemyBullets.length = 0; keys.fire = false;
    if (score > highScore) { highScore = score; saveHigh(highScore); }
    updateHUD();
    Sound.victory();
    showOverlay(
      'VICTORY', 'SECTOR CLEARED',
      '<p class="big">SCORE ' + score + '</p>' +
      '<p>Capital Ship destroyed.</p>' +
      '<p class="hint">ENTER to play again</p>',
      'PLAY AGAIN', startNewGame
    );
    setButtons();
  }
  function gameOver(reason) {
    if (gameState === 'gameover') return;
    gameState = 'gameover'; stateTime = 0; window.px?.score(score); player.alive = false;
    if (score > highScore) { highScore = score; saveHigh(highScore); }
    updateHUD();
    Sound.gameOver();
    explode(player.x + player.w / 2, player.y + player.h / 2, '#ffd166', 30, 260);
    showOverlay(
      'GAME OVER', reason || 'MISSION FAILED',
      '<p class="big">SCORE ' + score + '</p>' +
      '<p>WAVE REACHED ' + wave + ' · BEST ' + highScore + '</p>' +
      '<p class="hint">ENTER to try again</p>',
      'PLAY AGAIN', startNewGame
    );
    setButtons();
  }

  /* =========================================================
     UPDATE
     ========================================================= */
  function updatePlaying(dt) {
    updateStars(dt);
    updatePlayer(dt);
    if (formation) { updateEnemies(dt); updateEnemyFire(dt); }
    if (boss && boss.alive) updateBoss(dt);
    updateBullets(dt);
    updateParticles(dt);
    updatePowerUps(dt);
    handleCollisions();

    if (gameState !== 'playing') return;

    if (player.alive && !INVINCIBLE) {
      if (formation && lowestEnemyY() >= player.y - 6) {
        player.alive = false; shake = 12;
        gameOver('INVADERS BREACHED THE LINE');
        return;
      }
      if (boss && boss.alive && boss.y + boss.h >= player.y - 6) {
        player.alive = false; shake = 12;
        gameOver('CAPITAL SHIP BREACHED THE LINE');
        return;
      }
    }
    if (!boss && formation && aliveEnemies().length === 0) completeWave();
  }
  function update(dt) {
    if (gameState !== 'paused') {
      stateTime += dt;
      shake = Math.max(0, shake - 48 * dt);
    }
    switch (gameState) {
      case 'menu': updateStars(dt); break;
      case 'ready':
        updateStars(dt); updateParticles(dt);
        readyTimer -= dt;
        if (readyTimer <= 0) { gameState = 'playing'; stateTime = 0; setButtons(); }
        break;
      case 'playing': updatePlaying(dt); break;
      case 'paused': break;
      case 'waveComplete':
        updateStars(dt); updateParticles(dt);
        waveTimer -= dt;
        if (waveTimer <= 0) startWave(wave + 1);
        break;
      case 'gameover':
      case 'victory':
        updateStars(dt); updateParticles(dt); break;
    }
  }

  /* =========================================================
     RENDER
     ========================================================= */
  function drawEnemy(e) {
    const spr = SPRITES.enemies[e.type];
    const diving = e.state === 'diving';
    if (diving) {
      ctx.save();
      ctx.translate(e.x + EW / 2, e.y + EH / 2);
      ctx.rotate(e.angle || 0);
      ctx.drawImage(spr.canvas, -spr.canvas.width / 2, -spr.canvas.height / 2);
      ctx.restore();
    } else drawSprite(spr, e.x, e.y);

    if (e.hitFlash > 0) {
      ctx.globalAlpha = Math.min(1, e.hitFlash * 10);
      ctx.fillStyle = '#ffffff';
      if (diving) {
        ctx.beginPath();
        ctx.arc(e.x + EW / 2, e.y + EH / 2, EW / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(Math.round(e.x), Math.round(e.y), EW, EH);
      }
      ctx.globalAlpha = 1;
    }

    if (e.maxHp > 1) {
      const total = Math.min(e.maxHp, 4);
      const live = Math.min(e.hp, total);
      const startX = e.x + EW / 2 - (total * 4 - 2) / 2;
      for (let i = 0; i < total; i++) {
        ctx.fillStyle = i < live ? ENEMY_COLORS[e.type] : 'rgba(255,255,255,0.18)';
        ctx.fillRect(Math.round(startX + i * 4), Math.round(e.y + EH + 2), 2, 2);
      }
    }
  }
  function drawEnemies() {
    if (!formation) return;
    for (let i = 0; i < formation.enemies.length; i++) {
      const e = formation.enemies[i];
      if (e.alive) drawEnemy(e);
    }
  }
  function drawPlayer() {
    if (!player.alive) return;

    // Shield ring (persistent while active)
    if (player.shield) {
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(starTime * 6);
      ctx.strokeStyle = '#b6ff5d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x + player.w / 2, player.y + player.h / 2, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (player.invuln > 0 && Math.floor(starTime * 14) % 2 === 0) return;

    if (player.invuln > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(starTime * 12);
      ctx.strokeStyle = '#7cf6ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x + player.w / 2, player.y + player.h / 2, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawSprite(SPRITES.player, player.x, player.y);
  }
  function drawBullets() {
    // Player bullets with proper velocity-aware trails
    for (let i = 0; i < playerBullets.length; i++) {
      const b = playerBullets[i];
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const sp = Math.hypot(b.vx || 0, b.vy) || 1;
      const backLen = 12;
      const bx = cx - (b.vx || 0) / sp * backLen;
      const by = cy - b.vy / sp * backLen;

      ctx.globalAlpha = 0.34;
      ctx.strokeStyle = '#4ff2d8';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#d8fff6';
      ctx.fillRect(Math.round(b.x), Math.round(b.y), b.w, b.h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(b.x) + 1, Math.round(b.y) + 2, b.w - 2, b.h - 5);
    }

    // Enemy bullets with velocity-aware trails
    for (let i = 0; i < enemyBullets.length; i++) {
      const b = enemyBullets[i];
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const sp = Math.hypot(b.vx || 0, b.vy) || 1;
      const backLen = 13;
      const bx = cx - (b.vx || 0) / sp * backLen;
      const by = cy - b.vy / sp * backLen;

      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y);
      ctx.lineTo(b.x + b.w, b.y + b.h * 0.45);
      ctx.lineTo(b.x + b.w / 2, b.y + b.h);
      ctx.lineTo(b.x, b.y + b.h * 0.45);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffd9d9';
      ctx.fillRect(b.x + b.w / 2 - 1, b.y + 3, 2, 6);
    }
  }
  function drawParticles() {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  function drawStateText() {
    if (gameState !== 'ready') return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10,20,40,0.62)';
    ctx.fillRect(0, H / 2 - 60, W, 120);
    if (boss) {
      const blink = Math.floor(stateTime * 4) % 2 === 0;
      ctx.fillStyle = blink ? '#ff5d8f' : '#ffd166';
      ctx.font = '700 26px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText('WARNING', W / 2, H / 2 - 22);
      ctx.fillStyle = '#ffd9e5';
      ctx.font = '700 14px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText('CAPITAL SHIP INBOUND', W / 2, H / 2 + 14);
      if (Math.floor(stateTime * 3) % 2 === 0) {
        ctx.fillStyle = '#9fb6cf';
        ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
        ctx.fillText('PREPARE FOR BATTLE', W / 2, H / 2 + 42);
      }
    } else {
      ctx.fillStyle = '#8ef6ff';
      ctx.font = '700 24px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText('WAVE ' + wave, W / 2, H / 2 - 14);
      if (Math.floor(stateTime * 3) % 2 === 0) {
        ctx.fillStyle = '#cfe9ff';
        ctx.font = '700 13px ui-monospace, Menlo, Consolas, monospace';
        ctx.fillText('GET READY', W / 2, H / 2 + 22);
      }
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawBackground();
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawEnemies();
    drawBoss();
    drawBullets();
    drawPowerUps();
    drawPlayer();
    drawParticles();
    ctx.restore();
    drawBossBar();
    drawBuffs();
    drawStateText();
  }

  /* =========================================================
     MAIN LOOP
     ========================================================= */
  let lastTime = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!lastTime) lastTime = now;
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);
    update(dt);
    render();
  }

  /* =========================================================
     INPUT
     ========================================================= */
  const HANDLED_KEYS = {
    ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1,
    Space: 1, KeyA: 1, KeyD: 1, KeyP: 1, Escape: 1, Enter: 1
  };
  function canRestartFromOverlay() {
    return (gameState === 'gameover' || gameState === 'victory') && stateTime > 0.8;
  }
  function onKeyDown(e) {
    if (HANDLED_KEYS[e.code]) e.preventDefault();
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': keys.left = true; break;
      case 'ArrowRight': case 'KeyD': keys.right = true; break;
      case 'Space':
        keys.fire = true;
        if (e.repeat) return;
        Sound.init();
        if (gameState === 'menu') startNewGame();
        else if (canRestartFromOverlay()) startNewGame();
        break;
      case 'Enter':
        if (e.repeat) return;
        Sound.init();
        if (gameState === 'menu') startNewGame();
        else if (canRestartFromOverlay()) startNewGame();
        else if (gameState === 'paused') togglePause();
        break;
      case 'KeyP': case 'Escape':
        if (e.repeat) return;
        Sound.init();
        togglePause();
        break;
    }
  }
  function onKeyUp(e) {
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': keys.left = false; break;
      case 'ArrowRight': case 'KeyD': keys.right = false; break;
      case 'Space': keys.fire = false; break;
    }
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', function () {
    keys.left = keys.right = keys.fire = false;
  });

  function bindHold(elm, onDown, onUp) {
    elm.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      Sound.init();
      elm.classList.add('active');
      onDown();
      if (elm.setPointerCapture) {
        try { elm.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });
    ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach(function (ev) {
      elm.addEventListener(ev, function () { elm.classList.remove('active'); onUp(); });
    });
  }
  bindHold(els.tLeft, () => { keys.left = true; }, () => { keys.left = false; });
  bindHold(els.tRight, () => { keys.right = true; }, () => { keys.right = false; });
  bindHold(els.tFire, () => {
    keys.fire = true;
    if (gameState === 'menu') startNewGame();
    else if (canRestartFromOverlay()) startNewGame();
  }, () => { keys.fire = false; });

  els.stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  els.btnStart.addEventListener('click', function (e) {
    e.currentTarget.blur();
    if (gameState === 'menu' || gameState === 'gameover' || gameState === 'victory') startNewGame();
  });
  els.btnPause.addEventListener('click', function (e) { e.currentTarget.blur(); togglePause(); });
  els.btnRestart.addEventListener('click', function (e) { e.currentTarget.blur(); startNewGame(); });
  els.btnMute.addEventListener('click', function (e) {
    e.currentTarget.blur();
    Sound.init();
    Sound.setMuted(!Sound.muted);
    els.btnMute.textContent = Sound.muted ? 'SOUND OFF' : 'SOUND ON';
    els.btnMute.classList.toggle('muted', Sound.muted);
    els.btnMute.setAttribute('aria-pressed', String(Sound.muted));
    if (!Sound.muted) Sound.ui();
  });

  /* =========================================================
     BOOT
     ========================================================= */
  function boot() {
    initStars();
    updateHUD();
    setButtons();
    layout();
    showOverlay(
      'PIXELERA', 'SPACE INVADERS',
      '<div class="keys">' +
        '<div><b>← →</b> or <b>A D</b> — MOVE</div>' +
        '<div><b>SPACE</b> — FIRE</div>' +
        '<div><b>P</b> / <b>ESC</b> — PAUSE</div>' +
      '</div>' +
      '<p>Collect <b style="color:#7cf6ff">RAPID</b>, <b style="color:#ffd166">TRIPLE</b>, ' +
      '<b style="color:#b6ff5d">SHIELD</b> and <b style="color:#ff5d8f">LIFE</b> power-ups.</p>' +
      '<p>Survive <b>10 waves</b> to face the Capital Ship.</p>',
      'START', startNewGame
    );
    requestAnimationFrame(loop);
  }
  boot();
})();
