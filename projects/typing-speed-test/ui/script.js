'use strict';
const SENTENCES = [
  'The arcade lights flickered as the last player reached for the start button.',
  'A small robot carried a basket of apples across the quiet village square.',
  'Good habits grow slowly, one patient step after another, until they feel natural.',
  'Rain tapped on the window while the kettle began to sing in the kitchen.',
  'She packed a map, two sandwiches, and a flashlight before leaving for the hills.',
  'Every puzzle looks harder before you find the first piece that fits.',
  'The old lighthouse guided fishing boats home through the thick morning fog.',
  'Bright kites danced above the beach, pulling hard against their thin strings.',
  'Practice with care first, and your speed will follow in its own time.',
  'At midnight the library cat walked softly between the tall wooden shelves.',
  'A fresh idea often arrives when you stop chasing it and take a short walk.',
  'The train curved past golden fields, sleepy farms, and a river full of light.'
];
const $ = id => document.getElementById(id);
const BEST_KEY = 'pixelera-typing-best';

let duration = 30;
let target = '';
let typed = '';
let deadline = null;   // set on the first keystroke
let timer = null;      // the only interval
let finished = false;
let chars = [];
let best = {};
try { best = JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { /* start empty */ } window.px?.score(Math.max(0, ...Object.values(best).map(b => b.wpm)));

// One formula for both the live display and the results.
function measure(text, goal, seconds) {
  let correct = 0;
  for (let i = 0; i < text.length; i++) if (text[i] === goal[i]) correct++;
  const incorrect = text.length - correct;
  return {
    correct,
    incorrect,
    wpm: seconds > 0 ? Math.round((correct / 5) / (seconds / 60)) : 0,
    accuracy: text.length ? Math.floor((correct / text.length) * 100) : 100
  };
}

const shuffled = () => SENTENCES.map(s => [Math.random(), s]).sort((a, b) => a[0] - b[0]).map(p => p[1]).join(' ') + ' ';

function addText(text) {
  target += text;
  for (const part of text.match(/\S+\s*/g)) {
    const word = document.createElement('span');
    word.className = 'word';
    for (const letter of part) {
      const span = document.createElement('span');
      span.className = 'char';
      span.textContent = letter;
      chars.push(span);
      word.append(span);
    }
    $('passage').append(word);
  }
}

function paint(from, to) {
  for (let i = from; i <= to && i < chars.length; i++) {
    let name = 'char';
    if (i < typed.length) name += typed[i] === target[i] ? ' correct' : ' incorrect';
    else if (i === typed.length) name += ' current';
    chars[i].className = name;
  }
  const current = chars[typed.length];
  if (current) $('passage').scrollTop = current.offsetTop - current.offsetHeight * 1.5;
}

function showStats(secondsLeft) {
  const elapsed = duration - secondsLeft;
  // At least one second, so the first keys do not show a huge WPM.
  const m = measure(typed, target, elapsed > 0 ? Math.max(elapsed, 1) : 0);
  $('time').textContent = Math.ceil(secondsLeft);
  $('wpm').textContent = m.wpm;
  $('accuracy').textContent = m.accuracy + '%';
  $('correct').textContent = m.correct;
  $('wrong').textContent = m.incorrect;
  $('progress').style.transform = `scaleX(${secondsLeft / duration})`;
}

function showBest() {
  const b = best[duration];
  $('best').textContent = b ? `Best for ${duration}s: ${b.wpm} WPM at ${b.accuracy}% accuracy` : `No best yet for ${duration}s`;
}

function stopTimer() {
  clearInterval(timer);
  timer = null;
}

function reset(text = shuffled()) {
  stopTimer();
  deadline = null;
  finished = false;
  typed = target = '';
  chars = [];
  $('passage').textContent = '';
  addText(text);
  $('input').value = '';
  $('input').disabled = false;
  $('test').hidden = false;
  $('results').hidden = true;
  paint(0, 0);
  showStats(duration);
  showBest();
  $('input').focus({ preventScroll: true });
}

function finish() {
  if (finished) return;
  finished = true;
  stopTimer();
  $('input').disabled = true;
  const m = measure(typed, target, duration); window.px?.score(m.wpm);
  const isBest = m.wpm > (best[duration]?.wpm || 0);
  if (isBest) {
    best[duration] = { wpm: m.wpm, accuracy: m.accuracy };
    try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* storage blocked */ }
  }
  $('heading').textContent = isBest ? 'New personal best!' : 'Time’s up!';
  $('rWpm').textContent = m.wpm;
  $('rAccuracy').textContent = m.accuracy + '%';
  $('rCorrect').textContent = m.correct;
  $('rWrong').textContent = m.incorrect;
  $('rDuration').textContent = duration + ' seconds';
  showBest();
  $('test').hidden = true;
  $('results').hidden = false;
  // Focus the heading, not a button, so a late Space cannot skip the results.
  $('heading').focus();
}

function tick() {
  const left = (deadline - Date.now()) / 1000;
  if (left <= 0) finish();
  else showStats(left);
}

function onInput() {
  if (finished) return;
  if (deadline && Date.now() >= deadline) return finish(); // late keys do not count
  const value = $('input').value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  if (!deadline) {
    if (!value) return;
    deadline = Date.now() + duration * 1000;
    timer = setInterval(tick, 100);
  }
  let from = 0;
  while (from < typed.length && typed[from] === value[from]) from++;
  const to = Math.max(typed.length, value.length);
  typed = value;
  if (target.length - typed.length < 200) addText(shuffled());
  paint(from, to);
  showStats(Math.max(0, (deadline - Date.now()) / 1000));
}

function setDuration(seconds) {
  duration = seconds;
  buttons.forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.seconds) === seconds));
  reset();
}

const buttons = [...document.querySelectorAll('#durations button')];
buttons.forEach(b => b.addEventListener('click', () => setDuration(Number(b.dataset.seconds))));
$('input').addEventListener('input', onInput);
['paste', 'drop'].forEach(type => $('input').addEventListener(type, e => e.preventDefault()));
$('passage').addEventListener('click', () => $('input').focus());
$('restart').addEventListener('click', () => reset());
$('fresh').addEventListener('click', () => reset());
$('again').addEventListener('click', () => reset(target));
document.addEventListener('keydown', e => { if (e.key === 'Escape') reset(); });

setDuration(30);
