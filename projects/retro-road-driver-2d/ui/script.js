'use strict';
const W = 360, H = 640, ROAD = 40, LANE = 70, LANES = 4;
const PLAYER_Y = 540, BEST_KEY = 'pixelera.retroRoadDriver.best';
const TYPES = {
  car:   { w: 38, h: 68,  colors: ['#ff5d5d', '#35d0ba', '#8f7bff', '#f4f4f4'] },
  van:   { w: 42, h: 84,  colors: ['#ffb534', '#5ba8ff'] },
  truck: { w: 46, h: 128, colors: ['#d96ad0', '#7ccf5a'] }
};
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d', { alpha: false });
const keys = { left: false, right: false };
// start/max: km/h, accel: km/h per second, space: clear road between rows, extra: chance of more traffic
const MODES = {
  easy:   { start: 80,  max: 200, accel: 6,  space: 420, extra: 0.1 },
  normal: { start: 115, max: 250, accel: 8,  space: 390, extra: 0.35 },
  hard:   { start: 145, max: 300, accel: 10, space: 380, extra: 0.6 }
};
let mode = 'normal', bonus = 0, shield = false, safe = 0, note = '', noteTime = 0;
const pickup = { active: false, x: 0, y: 0, shield: false };
const player = { x: 0, y: PLAYER_Y, w: 36, h: 66, vx: 0 };
const traffic = Array.from({ length: 16 }, () => ({ active: false }));
let state = 'ready', speed, distance, gap, scroll, last = 0, hudTimer = 0;
let best = 0;
function loadBest() {
  try { best = Number(localStorage.getItem(BEST_KEY + '.' + mode)) || 0; } catch (e) { best = 0; }
  window.px?.score(best);
}

// Sprites are drawn once, then copied each frame.
function sprite(type, color) {
  const { w, h } = TYPES[type] || player;
  const c = document.createElement('canvas');
  c.width = w + 8; c.height = h;
  const g = c.getContext('2d');
  const box = (col, x, y, bw, bh) => { g.fillStyle = col; g.fillRect(x + 4, y, bw, bh); };
  for (const y of [8, h - 24]) { box('#111', -4, y, 6, 16); box('#111', w - 2, y, 6, 16); }
  box(color, 0, 4, w, h - 8); box(color, 4, 0, w - 8, h);
  if (type === 'truck') {
    box('#17132b', 5, h - 36, w - 10, 12);                  // windscreen (cab faces down)
    box('#fff1cf', 3, 5, w - 6, h - 50);                    // cargo box
    for (let y = 16; y < h - 50; y += 14) box('#c9bda0', 3, y, w - 6, 3);
  } else {
    box('#17132b', 5, h * 0.22, w - 10, 12);
    box('#17132b', 5, h * (type === 'van' ? 0.78 : 0.64), w - 10, 9);
    if (type === 'player') box('#fff1cf', w / 2 - 4, 2, 8, h - 4);
  }
  const front = type === 'player' ? 1 : h - 5, rear = type === 'player' ? h - 5 : 1;
  for (const x of [5, w - 13]) { box('#ffe96b', x, front, 8, 4); box('#e0233c', x, rear, 8, 4); }
  return c;
}
const playerSprite = sprite('player', '#e93d4f');
const sprites = {};
for (const t in TYPES) sprites[t] = TYPES[t].colors.map(c => sprite(t, c));

// ---- Audio (generated, optional) ----
let audio = null, out = null, noise = null, soundOn = true;
let engineOsc = [], engineGain = null, engineFilter = null;
function initAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !soundOn) return;
  if (!audio) {
    audio = new AC();
    out = audio.createDynamicsCompressor();             // keeps stacked sounds from clipping
    out.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    engineFilter = audio.createBiquadFilter(); engineFilter.frequency.value = 300;
    engineGain = audio.createGain(); engineGain.gain.value = 0;
    engineFilter.connect(engineGain).connect(out);
    engineOsc = ['triangle', 'sine'].map(type => {    // main note plus a detuned low rumble
      const o = audio.createOscillator(); o.type = type; o.connect(engineFilter); o.start();
      return o;
    });
  }
  if (audio.state === 'suspended') audio.resume();
}
function tone(freq, dur, delay = 0, type = 'triangle', volume = 0.14, endFreq = freq) {
  if (!audio || !soundOn) return;
  const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
function burst(dur, from, to, volume) {
  if (!audio || !soundOn) return;
  const t = audio.currentTime, src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = noise; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(out); src.start(t); src.stop(t + dur);
}
function crashSound() {
  burst(0.7, 4000, 120, 0.5);
  tone(140, 0.45, 0, 'sine', 0.5, 35);
  [392, 330, 262, 196].forEach((f, i) => tone(f, 0.28, 0.6 + i * 0.2, 'square', 0.07));
}
function rewardSound(text) {
  if (text === 'Shield up!') [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, i * 0.07));
  else if (text === 'Shield broke!') { burst(0.3, 6000, 800, 0.25); tone(600, 0.3, 0, 'square', 0.1, 120); }
  else { burst(0.22, 500, 3000, 0.2); tone(988, 0.12, 0.05); }
}
function updateEngine() {
  if (!engineOsc.length) return;
  const t = audio.currentTime, pitch = 80 + speed * 0.45;
  engineOsc[0].frequency.setTargetAtTime(pitch, t, 0.08);
  engineOsc[1].frequency.setTargetAtTime(pitch * 0.503, t, 0.08);
  engineFilter.frequency.setTargetAtTime(500 + speed, t, 0.1);
  engineGain.gain.setTargetAtTime(soundOn && state === 'playing' ? 0.05 : 0, t, 0.05);
}

// ---- Game state ----
const laneX = i => ROAD + LANE * i + LANE / 2;
const score = () => Math.floor(distance) + bonus;
function reset() {
  speed = MODES[mode].start;
  distance = bonus = scroll = safe = noteTime = 0; gap = 120;
  shield = pickup.active = false;
  player.x = laneX(1); player.vx = 0;
  for (const v of traffic) v.active = false;
  for (const k in keys) keys[k] = false;
}
function overlay(title, message, button) {
  $('title').textContent = title; $('message').textContent = message;
  $('action').textContent = button; $('modes').hidden = state === 'paused';
  $('overlay').hidden = false;
}
function setState(next) {
  state = next;
  $('pause').disabled = next !== 'playing' && next !== 'paused';
  $('pause').textContent = next === 'paused' ? 'Resume' : 'Pause';
  if (next === 'playing') $('overlay').hidden = true;
  updateEngine(); hud();
}
function start() { saveBest(); initAudio(); reset(); setState('playing'); }
function togglePause() {
  if (state === 'playing') { setState('paused'); overlay('Paused', 'Your run is waiting.', 'Resume'); }
  else if (state === 'paused') { initAudio(); setState('playing'); }
}
function saveBest() {
  if (distance <= best) return;
  best = Math.floor(distance);
  try { localStorage.setItem(BEST_KEY + '.' + mode, best); } catch (e) { /* storage blocked */ }
}
function crash() {
  saveBest(); setState('over'); window.px?.score(distance); crashSound();
  overlay('Crash! Game over', `Distance: ${Math.floor(distance)} m\nScore: ${score()}\nBest distance: ${best} m`, 'Play again');
}
function hud() {
  $('score').textContent = score();
  $('distance').textContent = Math.floor(distance) + ' m';
  $('speed').textContent = (state === 'playing' || state === 'paused' ? Math.round(speed) : 0) + ' km/h';
  $('best').textContent = Math.max(best, Math.floor(distance)) + ' m';
}

// ---- Traffic ----
// Each row blocks the lane you are in, so sitting still never works. One adjacent lane
// stays open, and every vehicle shares one speed, so rows never close up on each other.
function spawnRow(level) {
  const m = MODES[mode];
  const here = Math.round((player.x - laneX(0)) / LANE);
  const sides = [here - 1, here + 1].filter(i => i >= 0 && i < LANES);
  const open = sides[Math.floor(Math.random() * sides.length)];
  const lanes = [0, 1, 2, 3].filter(i => i !== open && i !== here).sort(() => Math.random() - 0.5);
  lanes.unshift(here);
  let count = 1;
  if (Math.random() < m.extra + level * 0.4) count++;
  if (Math.random() < m.extra * level) count++;
  let tallest = 0;
  for (let i = 0; i < count; i++) {
    const v = traffic.find(t => !t.active);
    if (!v) break;
    const r = Math.random(), type = r < 0.6 ? 'car' : r < 0.82 ? 'van' : 'truck';
    const { w, h } = TYPES[type];
    Object.assign(v, { active: true, close: false, x: laneX(lanes[i]), y: -10 - h / 2, w, h,
      img: sprites[type][Math.floor(Math.random() * sprites[type].length)] });
    tallest = Math.max(tallest, h);
  }
  if (!pickup.active && !shield && Math.random() < 0.02)
    Object.assign(pickup, { active: true, x: laneX(open), y: -40, shield: true });
  gap = tallest + Math.max(m.space, (speed - 25 - level * 35) * 2.6 * 0.85);
}
function reward(points, text) { bonus += points; note = text; noteTime = 1; rewardSound(text); }
function update(dt) {
  // Speed rises with score, at this mode's acceleration, so bonuses never cause a jump.
  const m = MODES[mode];
  const goal = m.start + (m.max - m.start) * Math.min(1, score() / 3000);
  speed = Math.min(goal, speed + m.accel * dt);
  const level = (speed - m.start) / (m.max - m.start);
  safe -= dt; noteTime -= dt;
  const flow = (speed - (25 + level * 35)) * 2.6;       // px/s toward the player
  distance += speed / 3.6 * dt;
  scroll += flow * dt;

  const dir = keys.right - keys.left;
  player.vx += (dir * 300 - player.vx) * Math.min(1, dt * 18);
  player.x += player.vx * dt;
  player.x = Math.max(ROAD + player.w / 2 + 3, Math.min(W - ROAD - player.w / 2 - 3, player.x));

  gap -= flow * dt;
  if (gap <= 0) spawnRow(level);
  if (pickup.active) {
    pickup.y += flow * dt;
    if (Math.abs(pickup.x - player.x) < 30 && Math.abs(pickup.y - player.y) < 42) {
      pickup.active = false;
      shield = true; reward(0, 'Shield up!');
    } else if (pickup.y > H + 20) pickup.active = false;
  }
  for (const v of traffic) {
    if (!v.active) continue;
    v.y += flow * dt;
    const dx = Math.abs(v.x - player.x) - (v.w + player.w) / 2;
    const dy = Math.abs(v.y - player.y) - (v.h + player.h) / 2;
    // Hitboxes are slightly smaller than the art, so near misses stay misses.
    if (dx < -4 && dy < -5 && safe <= 0) {
      if (!shield) return crash();
      shield = false; safe = 1; v.active = false; reward(0, 'Shield broke!');
      continue;
    }
    if (dy < 0 && dx >= -4 && dx < 14) v.close = true;
    if (v.y - v.h / 2 > H) {
      v.active = false;
      if (v.close) reward(150, 'Close call +150'); else bonus += 25;
    }
  }
}

// ---- Drawing ----
function rect(color, x, y, w, h) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function draw() {
  rect('#1f6b55', 0, 0, W, H);
  for (let y = scroll % 80 - 80; y < H; y += 80) { rect('#247a5f', 0, y, W, 40); }
  rect('#3b3856', ROAD, 0, W - ROAD * 2, H);
  for (let y = scroll % 40 - 40; y < H; y += 40) {
    for (const x of [ROAD - 6, W - ROAD]) { rect('#fff1cf', x, y, 6, 20); rect('#ff5d5d', x, y + 20, 6, 20); }
  }
  for (let y = scroll % 64 - 64; y < H; y += 64)
    for (let i = 1; i < LANES; i++) rect('#fff1cf', ROAD + LANE * i - 2, y, 4, 32);
  for (let y = scroll % 320 - 320; y < H; y += 160) {
    for (const x of [4, W - 30]) {                       // pine trees
      rect('#6b3f2a', x + 10, y + 32, 6, 10);
      rect('#0f4a3c', x, y + 22, 26, 12); rect('#135946', x + 4, y + 11, 18, 12); rect('#176a51', x + 8, y, 10, 12);
    }
    rect('#ddd', 18, y + 95, 3, 22); rect('#ffb534', 8, y + 82, 23, 15); rect('#17132b', 12, y + 88, 15, 3);
  }
  // Night falls and lifts every 1,000 m.
  const night = Math.max(0, -Math.cos(distance / 1000 * Math.PI));
  if (night) rect(`rgba(12,8,50,${night * 0.55})`, 0, 0, W, H);
  if (pickup.active) {
    const x = pickup.x, y = Math.round(pickup.y);
    rect(pickup.shield ? '#35d0ba' : '#ffb534', x - 11, y - 11, 22, 22);
    rect('#17132b', x - 3, y - 7, 6, 14);
    if (pickup.shield) rect('#17132b', x - 7, y - 3, 14, 6);
  }
  for (const v of traffic)
    if (v.active) ctx.drawImage(v.img, Math.round(v.x - v.img.width / 2), Math.round(v.y - v.h / 2));
  ctx.drawImage(playerSprite, Math.round(player.x - playerSprite.width / 2), PLAYER_Y - player.h / 2);
  if (shield || safe > 0) {
    ctx.strokeStyle = '#35d0ba'; ctx.lineWidth = 3;
    ctx.strokeRect(player.x - 24, PLAYER_Y - 39, 48, 78);
  }
  if (noteTime > 0 && state === 'playing') {
    ctx.font = 'bold 22px monospace'; ctx.textAlign = 'center';
    ctx.fillStyle = '#17132b'; ctx.fillText(note, W / 2 + 2, 92);
    ctx.fillStyle = '#fff1cf'; ctx.fillText(note, W / 2, 90);
  }
}
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0);
  last = now;
  if (state === 'playing') {
    update(dt); updateEngine();
    if ((hudTimer += dt) > 0.1) { hudTimer = 0; hud(); }
  }
  draw();
  requestAnimationFrame(frame);
}

// ---- Input and layout ----
const KEYMAP = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (KEYMAP[k]) { keys[KEYMAP[k]] = true; e.preventDefault(); }
  else if (!e.repeat && k === 'p') togglePause();
  else if (!e.repeat && k === 'r') start();
});
addEventListener('keyup', e => { const k = KEYMAP[e.key.toLowerCase()]; if (k) keys[k] = false; });
function onButton(id, fn) {
  $(id).addEventListener('click', () => { initAudio(); tone(660, 0.07); fn(); $(id).blur(); });
}
onButton('action', () => state === 'paused' ? togglePause() : start());
onButton('pause', togglePause);
onButton('restart', start);
onButton('sound', () => {
  soundOn = !soundOn;
  $('sound').textContent = soundOn ? 'Sound on' : 'Sound off';
  $('sound').setAttribute('aria-pressed', soundOn);
  if (soundOn) initAudio();
  updateEngine();
});
function setMode(next) {
  mode = next; if (state !== 'playing') distance = 0; loadBest(); hud();
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
}
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { initAudio(); tone(660, 0.07); setMode(b.dataset.mode); }));
function autoPause() { for (const k in keys) keys[k] = false; if (state === 'playing') togglePause(); saveBest(); }
addEventListener('blur', autoPause);
addEventListener('pagehide', autoPause);
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
function resize() {
  const s = $('stage'), k = Math.max(0.1, Math.min((s.clientWidth - 8) / W, (s.clientHeight - 8) / H));
  $('screen').style.width = W * k + 8 + 'px';
  $('screen').style.height = H * k + 8 + 'px';
}
addEventListener('resize', resize);
setMode(mode); reset(); resize(); hud();
requestAnimationFrame(frame);
