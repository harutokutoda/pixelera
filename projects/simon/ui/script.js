'use strict';
const $ = id => document.getElementById(id);
const TONES = [392, 330, 262, 196]; // green, red, yellow, blue
const KEYS = { q: 0, w: 1, a: 2, s: 3, 1: 0, 2: 1, 3: 2, 4: 3 };
const store = {
  get(k) { try { return localStorage.getItem('pixelera-simon-' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('pixelera-simon-' + k, v); } catch { /* storage blocked */ } }
};

let sequence = [];
let position = 0;       // how many steps the player has repeated
let state = 'idle';     // idle | playing | input | wait | over
let run = 0;            // changes on restart, which cancels older playback
let strictRun = false;  // strict setting locked in when a game starts
let best = Number(store.get('best')) || 0; window.px?.score(best);
let muted = store.get('muted') === '1';
let strict = store.get('strict') === '1';
let audio, master;
const litTimers = [];

const sleep = ms => new Promise(done => setTimeout(done, ms));

// Browsers only allow audio after a tap or key press, so create it lazily.
function unlockAudio() {
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      master = audio.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(audio.destination);
    }
    audio.resume();
  } catch { /* play silently */ }
}

function tone(freq, ms, type = 'triangle') {
  if (muted || !audio) return;
  const osc = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.25, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + ms / 1000);
  osc.connect(gain).connect(master);
  osc.start(now);
  osc.stop(now + ms / 1000);
}

function flash(i, ms) {
  const pad = $('pad' + i);
  clearTimeout(litTimers[i]);
  pad.classList.add('lit');
  litTimers[i] = setTimeout(() => pad.classList.remove('lit'), ms);
  tone(TONES[i], ms);
}

function update(message) {
  if (message) $('status').textContent = message;
  $('level').textContent = sequence.length;
  $('hub').textContent = sequence.length || '–';
  $('best').textContent = best;
  $('sound').textContent = muted ? 'Sound off' : 'Sound on';
  $('strict').textContent = strict ? 'Strict on' : 'Strict off';
  $('restart').disabled = state === 'idle';
}

// Faster each round, with a floor so it stays readable.
const speed = round => Math.max(240, 540 - (round - 1) * 22);

async function playSequence(id) {
  state = 'playing';
  position = 0;
  update('Watch…');
  const on = speed(sequence.length);
  await sleep(600);
  for (const step of sequence) {
    if (id !== run) return;
    flash(step, on);
    await sleep(on + Math.max(120, on * 0.35));
  }
  if (id !== run) return;
  state = 'input';
  update('Your turn');
}

function nextRound(id) {
  sequence.push(Math.floor(Math.random() * 4));
  playSequence(id);
}

function newGame() {
  unlockAudio();
  run++;
  sequence = [];
  strictRun = strict;
  $('overlay').hidden = true;
  nextRound(run);
}

function fail() {
  state = 'over';
  const reached = sequence.length - 1;
  tone(90, 600, 'sawtooth');
  update('Wrong pad');
  $('title').textContent = 'Game over';
  $('text').textContent = `You completed ${reached} ${reached === 1 ? 'round' : 'rounds'}.`;
  $('primary').textContent = strictRun ? 'Play again' : 'Retry round';
  $('secondary').hidden = strictRun;
  $('overlay').hidden = false;
}

async function press(i) {
  if (state !== 'input') return;
  unlockAudio();
  if (i !== sequence[position]) return fail();
  flash(i, 220);
  position++;
  if (position < sequence.length) return;
  state = 'wait'; // ignore extra taps between rounds
  if (sequence.length > best) {
    best = sequence.length;
    store.set('best', best); window.px?.score(best);
  }
  update('Nice!');
  const id = run;
  await sleep(700);
  if (id === run) nextRound(id);
}

[0, 1, 2, 3].forEach(i => {
  const pad = $('pad' + i);
  pad.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.button === 0) press(i);
  });
  // Enter or Space on a focused pad (mouse and touch clicks have detail > 0).
  pad.addEventListener('click', e => { if (e.detail === 0) press(i); });
  pad.addEventListener('contextmenu', e => e.preventDefault());
});

document.addEventListener('keydown', e => {
  const i = KEYS[e.key.toLowerCase()];
  if (i === undefined || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  press(i);
});

$('primary').addEventListener('click', () => {
  if (state !== 'over' || strictRun) return newGame();
  unlockAudio();
  $('overlay').hidden = true;
  playSequence(++run);
});
$('secondary').addEventListener('click', newGame);
$('restart').addEventListener('click', newGame);
$('sound').addEventListener('click', () => {
  muted = !muted;
  store.set('muted', muted ? '1' : '0');
  unlockAudio();
  if (master) master.gain.value = muted ? 0 : 1;
  update();
});
$('strict').addEventListener('click', () => {
  strict = !strict;
  store.set('strict', strict ? '1' : '0');
  update(state === 'idle' ? '' : 'Strict applies to your next game');
});

update();
