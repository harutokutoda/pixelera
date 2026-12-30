// Leave browser shortcuts (Ctrl/Cmd+R, etc.) to the browser, not the game.
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey) e.stopImmediatePropagation(); }, true);
