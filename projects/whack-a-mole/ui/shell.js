// Pixelera shell: Esc pause menu with close button. Freezes timers, frames, sound and animations.
(() => {
  const st = setTimeout.bind(window), ct = clearTimeout.bind(window);
  const raf = requestAnimationFrame.bind(window), caf = cancelAnimationFrame.bind(window);
  const pn = performance.now.bind(performance), dn = Date.now;
  const timers = new Map(), frames = new Map(), held = new Map(), audio = [];
  let paused = false, since = 0, dSince = 0, lost = 0, next = 1e6, menu, frozen = [];
  const now = () => (paused ? since : pn()) - lost;
  performance.now = now;
  if (!document.currentScript.hasAttribute('data-realclock')) Date.now = () => Math.round((paused ? dSince : dn()) - lost);
  function arm(i, t) {
    t.start = now();
    t.h = st(() => { if (t.every) { t.left = t.ms; arm(i, t); } else timers.delete(i); t.fn(...t.args); }, t.left);
  }
  function add(fn, ms, args, every) {
    const i = next++, t = { fn, ms, left: ms, args, every };
    timers.set(i, t); if (!paused) arm(i, t); return i;
  }
  window.setTimeout = (fn, ms = 0, ...a) => add(fn, ms, a, false);
  window.setInterval = (fn, ms = 0, ...a) => add(fn, ms, a, true);
  window.clearTimeout = window.clearInterval = i => { const t = timers.get(i); if (t) { ct(t.h); timers.delete(i); } };
  function frame(i, fn) {
    const f = { fn }; frames.set(i, f);
    if (!paused) f.h = raf(t => { if (paused) return; frames.delete(i); fn(t - lost); });
  }
  window.requestAnimationFrame = fn => { const i = next++; frame(i, fn); return i; };
  window.cancelAnimationFrame = i => { const f = frames.get(i); if (f) { caf(f.h); frames.delete(i); } };
  if (window.AudioContext) window.AudioContext = class extends AudioContext { constructor(o) { super(o); audio.push(this); } };
  function pause() {
    if (paused || !menu) return;
    held.forEach(e => document.body.dispatchEvent(new KeyboardEvent('keyup', { key: e.key, code: e.code, bubbles: true })));
    held.clear();
    since = pn(); dSince = dn(); paused = true;
    timers.forEach(t => { ct(t.h); t.left = Math.max(0, t.left - (now() - t.start)); });
    frames.forEach(f => caf(f.h));
    audio.forEach(a => a.suspend());
    frozen = document.getAnimations().filter(a => a.playState === 'running'); frozen.forEach(a => a.pause());
    menu.showModal();
  }
  function resume() {
    if (!paused) return;
    menu.close(); lost += pn() - since; paused = false;
    timers.forEach((t, i) => arm(i, t)); frames.forEach((f, i) => frame(i, f.fn));
    audio.forEach(a => a.resume()); frozen.forEach(a => a.play());
  }
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) paused ? resume() : pause(); }
    else if (e.key === 'Meta') pause(); // Windows key: Start opens, the game waits behind it
    else if (paused) e.stopImmediatePropagation();
    else held.set(e.code, e);
  }, true);
  addEventListener('keyup', e => held.delete(e.code), true);
  addEventListener('blur', e => { if (e.target === window) { e.stopImmediatePropagation(); pause(); } }, true);
  addEventListener('visibilitychange', e => { e.stopImmediatePropagation(); if (document.hidden) pause(); }, true);
  // A mouse click must not leave a button focused, or Space would press it again.
  addEventListener('click', e => {
    const b = e.detail && e.target.closest && e.target.closest('button');
    if (b) st(() => { if (document.activeElement === b) b.blur(); });
  }, true);
  addEventListener('DOMContentLoaded', () => {
    document.head.insertAdjacentHTML('beforeend', `<style>#px-menu{margin:auto;min-width:320px;padding:48px 32px 32px;text-align:center;background:#1b1b2f;color:#fff;border:3px solid #ffb000;border-radius:14px;font:700 16px system-ui}#px-menu::backdrop{background:#000b}#px-menu h2{margin:0 0 20px;font:700 32px monospace;color:#ffb000}#px-menu button{cursor:pointer;font:inherit;border:0;border-radius:8px;background:#ffb000;color:#1b1b2f;padding:12px 40px}#px-menu #px-x{position:absolute;top:10px;right:10px;padding:6px 12px;background:#e5484d;color:#fff}#px-menu #px-go,#px-menu #px-quit{display:block;width:220px;margin:12px auto 0}#px-menu #px-quit{background:none;color:#fff;border:2px solid #e5484d}</style>`);
    menu = document.createElement('dialog'); menu.id = 'px-menu';
    menu.innerHTML = '<button id="px-x" aria-label="Close game" title="Close game">✕</button><h2>Paused</h2><button id="px-go" autofocus>Resume</button><button id="px-quit">Close game</button>';
    document.documentElement.appendChild(menu);
    menu.querySelector('#px-go').onclick = resume;
    const quit = () => {
      dispatchEvent(new Event('pagehide')); // lets the game save first
      const t = window.__TAURI__; t ? t.window.getCurrentWindow().close() : window.close();
    };
    menu.querySelector('#px-x').onclick = menu.querySelector('#px-quit').onclick = quit;
    menu.addEventListener('close', () => { if (!menu.open) resume(); });
  });
})();
