// Pixelera progress. Does nothing without Tauri, and never interrupts the game.
window.px = (() => {
  const call = (cmd, args) => { try { window.__TAURI__?.core?.invoke(cmd, args)?.catch(() => {}); } catch (e) {} };
  return {
    score() {},
    win() {
      call('pixelera_stat', { key: 'wins', amount: 1 });
      try {
        const wins = Number(localStorage.getItem('pixelera-wins') || 0) + 1;
        localStorage.setItem('pixelera-wins', wins);
        call('pixelera_score', { score: wins }); // the launcher ranks this game by total wins
        if (wins >= 5) call('pixelera_unlock', { id: 'high-score' });
      } catch (e) {}
    },
  };
})();
// A target reached before Pixelera was installed still counts.
try { if (Number(localStorage.getItem('pixelera-wins')) >= 5) window.__TAURI__?.core?.invoke('pixelera_unlock', { id: 'high-score' })?.catch(() => {}); } catch (e) {}
try { const w = Number(localStorage.getItem('pixelera-wins')); if (w > 0) window.__TAURI__?.core?.invoke('pixelera_score', { score: w })?.catch(() => {}); } catch (e) {}
