'use strict';
const W = 360, H = 640, GROUND = 580;
const BIRD_X = 90, RADIUS = 13;
const GRAVITY = 1400, FLAP = -400, MAX_FALL = 520;
const TOWER_W = 62, SPACING = 220;

const $ = id => document.getElementById(id);
const ctx = $('game').getContext('2d');
const store = {
  get(k) { try { return localStorage.getItem('pixelera-moth-' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('pixelera-moth-' + k, v); } catch { /* storage blocked */ } }
};
let best = Number(store.get('best')) || 0; window.px?.score(best);
let muted = store.get('muted') === '1';
let state, moth, towers, score, scroll = 0, clock = 0, overAt = 0, audio;

/* ---------- Sound ---------- */
function sound(from, to, secs, type = 'sine') {
  if (muted) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + secs);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + secs);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + secs);
  } catch { /* sound is optional */ }
}

/* ---------- Rules ---------- */
// Difficulty rises over the first 30 points, then holds steady.
const level = () => Math.min(score / 30, 1);
const speed = () => 130 + 65 * level();
const gapSize = () => 180 - 38 * level();

function addTower(x) {
  const gap = gapSize();
  const last = towers.length ? towers[towers.length - 1].mid : H / 2 - 30;
  // Limit the height change so the next gap is always reachable.
  const low = Math.max(70 + gap / 2, last - 150);
  const high = Math.min(GROUND - 60 - gap / 2, last + 150);
  towers.push({ x, gap, mid: low + Math.random() * (high - low), passed: false });
}

function hits(t) {
  const touches = (top, bottom) => {
    const dx = BIRD_X - Math.max(t.x, Math.min(BIRD_X, t.x + TOWER_W));
    const dy = moth.y - Math.max(top, Math.min(moth.y, bottom));
    return dx * dx + dy * dy < RADIUS * RADIUS;
  };
  return touches(0, t.mid - t.gap / 2) || touches(t.mid + t.gap / 2, GROUND);
}

function step(dt) {
  moth.vy = Math.min(moth.vy + GRAVITY * dt, MAX_FALL);
  moth.y += moth.vy * dt;
  const move = speed() * dt;
  scroll += move;
  towers.forEach(t => { t.x -= move; });
  if (towers[towers.length - 1].x <= W + 40 - SPACING) addTower(towers[towers.length - 1].x + SPACING);
  towers = towers.filter(t => t.x + TOWER_W > 0);
  for (const t of towers) {
    if (hits(t)) return end();
    if (!t.passed && t.x + TOWER_W < BIRD_X - RADIUS) {
      t.passed = true;
      score++;
      sound(660, 990, 0.12, 'triangle');
    }
  }
  if (moth.y - RADIUS <= 0 || moth.y + RADIUS >= GROUND) end();
}

/* ---------- States ---------- */
function show(title, text, button) {
  $('overlay').hidden = !title;
  $('title').textContent = title || '';
  $('text').textContent = text || '';
  $('action').textContent = button || '';
  $('pause').disabled = state !== 'playing' && state !== 'paused';
  $('pause').textContent = state === 'paused' ? 'Resume' : 'Pause';
}

function reset() {
  state = 'ready';
  moth = { y: H * 0.4, vy: 0 };
  towers = [];
  score = 0;
  show('Moth Flight', `Fly through the lantern towers.\nTap, click, Space or ↑ to flap.\nBest: ${best}`, 'Start flying');
}

function play() {
  reset();
  state = 'playing';
  addTower(W + 40);
  show();
  flap();
}

function flap() {
  moth.vy = FLAP;
  sound(280, 520, 0.09);
}

function end() {
  if (state !== 'playing') return;
  state = 'over';
  overAt = Date.now();
  const record = score > best;
  if (record) { best = score; store.set('best', best); } window.px?.score(score);
  sound(220, 55, 0.45, 'sawtooth');
  show('Game over', `Score: ${score}\nBest: ${best}${record ? '\nNew best!' : ''}`, 'Restart');
}

function pause() {
  if (state !== 'playing') return;
  state = 'paused';
  show('Paused', `Score: ${score}`, 'Resume');
}

function resume() {
  state = 'playing';
  show();
}

// One input for tap, click and keyboard.
function press() {
  if (state === 'playing') flap();
  else if (state === 'paused') resume();
  else if (state === 'ready' || Date.now() - overAt > 500) play();
}

/* ---------- Drawing ---------- */
function circle(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function rect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function oval(x, y, rx, ry, angle, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

function hills(base, size, factor, color) {
  const offset = (scroll * factor) % 180;
  for (let x = -offset; x < W + 180; x += 180) {
    circle(x, base, size, color);
    circle(x + 90, base + 30, size, color);
  }
}

function draw() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#1b1650');
  sky.addColorStop(0.6, '#7a3f88');
  sky.addColorStop(1, '#ff9d6c');
  rect(0, 0, W, H, sky);
  for (let i = 0; i < 40; i++) {
    rect((i * 97 + W - (scroll * 0.03) % W) % W, (i * 53) % 300, 2, 2, '#fff8');
  }
  circle(280, 100, 36, '#ffe9b0');
  hills(560, 90, 0.2, '#5a3478');
  hills(600, 70, 0.45, '#362460');

  for (const t of towers) {
    const top = t.mid - t.gap / 2, bottom = t.mid + t.gap / 2;
    for (const [y, h, cap] of [[0, top, top - 16], [bottom, GROUND - bottom, bottom]]) {
      rect(t.x + 6, y, TOWER_W - 12, h, '#17474f');
      for (let wy = y + 24; wy < y + h - 26; wy += 34) rect(t.x + 25, wy, 12, 16, '#ffd36e');
      rect(t.x, cap, TOWER_W, 16, '#35b7a6');
    }
  }

  rect(0, GROUND, W, H - GROUND, '#1d1438');
  for (let x = -(scroll % 30); x < W; x += 30) rect(x, GROUND, 16, 8, '#6fd08c');

  const bob = state === 'ready' ? Math.sin(clock * 3) * 8 : 0;
  ctx.save();
  ctx.translate(BIRD_X, moth.y + bob);
  ctx.rotate(Math.max(-0.4, Math.min(moth.vy / 700, 0.8)));
  const wing = state === 'paused' || state === 'over' ? 0.3 : Math.sin(clock * 22) * 0.5;
  oval(-7, -9, 9, 16, -0.7 + wing, '#c9b6ff');
  oval(-9, 7, 7, 10, 0.9 - wing, '#9d84e8');
  oval(0, 0, 15, 11, 0, '#fff0cf');
  circle(8, -3, 4, '#1b1440');
  circle(9, -4, 1.3, '#fff');
  ctx.strokeStyle = '#fff0cf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, -9);
  ctx.quadraticCurveTo(12, -20, 20, -19);
  ctx.stroke();
  ctx.restore();

  if (state !== 'ready') {
    ctx.font = '900 48px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1b1440';
    ctx.fillText(score, W / 2 + 3, 75);
    ctx.fillStyle = '#fff4d6';
    ctx.fillText(score, W / 2, 72);
  }
}

/* ---------- One loop for the whole session ---------- */
let previous = null;
function frame(time) {
  let dt = previous === null ? 0 : Math.min((time - previous) / 1000, 0.05);
  previous = time;
  if (state !== 'paused') clock += dt;
  // Small fixed-size substeps keep physics consistent across refresh rates.
  while (dt > 0 && state === 'playing') {
    step(Math.min(dt, 1 / 120));
    dt -= 1 / 120;
  }
  draw();
  requestAnimationFrame(frame);
}

/* ---------- Input ---------- */
$('stage').addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0 || e.target.closest('button')) return;
  e.preventDefault();
  press();
});
$('action').addEventListener('click', () => { $('action').blur(); press(); });
$('pause').addEventListener('click', () => {
  $('pause').blur();
  state === 'paused' ? resume() : pause();
});
function showMute() { $('mute').textContent = muted ? 'Sound off' : 'Sound on'; }
$('mute').addEventListener('click', () => {
  $('mute').blur();
  muted = !muted;
  store.set('muted', muted ? '1' : '0');
  showMute();
});
document.addEventListener('keydown', e => {
  if (e.code === 'KeyP' || e.code === 'Escape') {
    state === 'paused' ? resume() : pause();
  } else if (e.code === 'Space' || e.code === 'ArrowUp') {
    e.preventDefault();
    if (!e.repeat) press();
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('blur', pause);

showMute();
reset();
requestAnimationFrame(frame);
