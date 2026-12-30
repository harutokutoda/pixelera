// Pixelera progress. Does nothing without Tauri, and never interrupts the game.
window.px = (() => {
  const call = (cmd, args) => { try { window.__TAURI__?.core?.invoke(cmd, args)?.catch(() => {}); } catch (e) {} };
  return {
    score(n) {
      n = Math.floor(n); if (n > 0) call('pixelera_score', { score: n });
      if (n >= 10000) call('pixelera_unlock', { id: 'high-score' });
    },
    win() { call('pixelera_stat', { key: 'wins', amount: 1 }); },
  };
})();
