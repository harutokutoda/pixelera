// Backs up this game's save to Pixelera and restores it if the game has none.
// load() is always answered before the first save(). Load this before other scripts.
(() => {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke) return;
  const every = setInterval.bind(window), later = setTimeout.bind(window); // real timers
  const WAIT = 'px-restore-pending'; // stays if the game closes before load() is answered
  let last = null, ready = false;
  const backup = () => {
    try {
      const all = Object.entries(localStorage).filter(([k]) => k !== WAIT);
      const data = JSON.stringify(Object.fromEntries(all));
      if (!ready || !all.length || data === last) return;
      last = data;
      invoke('pixelera_save', { data }).catch(() => { last = null; });
    } catch (e) {}
  };
  const clock = Date.now.bind(Date), began = clock();
  // An error means the backup could not be read: keep trying, and never save until it can.
  const restore = n => invoke('pixelera_load').then(data => {
    const saved = data ? Object.entries(JSON.parse(data)) : [];
    if (!saved.length) { localStorage.removeItem(WAIT); ready = true; return; } // no backup
    if (clock() - began > 5000) return; // already playing: restore at the next launch
    localStorage.removeItem(WAIT);
    saved.forEach(([k, v]) => localStorage.setItem(k, v));
    Storage.prototype.setItem = () => {}; // the fresh game must not overwrite it before reload
    location.reload();
  }).catch(() => later(() => restore(n + 1), Math.min(60000, 2000 * 2 ** n)));
  try {
    if (localStorage.length && localStorage.getItem(WAIT) === null) ready = true;
    else { localStorage.setItem(WAIT, '1'); restore(0); }
  } catch (e) {}
  every(backup, 3000);
  addEventListener('load', () => addEventListener('pagehide', backup)); // after the game's own save
})();
