// Scale the game to fill the window and keep it centred.
(() => {
  const later = setTimeout.bind(window);
  function box() {
    let t = 1e9, l = 1e9, r = 0, b = 0;
    document.body.querySelectorAll('*').forEach(e => {
      const c = getComputedStyle(e);
      const panel = parseFloat(c.borderTopWidth) > 0 || c.backgroundColor !== 'rgba(0, 0, 0, 0)';
      if ((e.children.length && !panel && !/^(BUTTON|SELECT)$/.test(e.tagName)) || e.closest('dialog') || c.visibility === 'hidden') return;
      const q = e.getBoundingClientRect();
      if (!q.width || !q.height || q.width > innerWidth * 0.97) return;
      t = Math.min(t, q.top); l = Math.min(l, q.left); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    });
    return { t, b, w: r - l, h: b - t };
  }
  function fit() {
    const s = document.body.style;
    let z = 1;
    s.position = 'relative';
    for (let i = 0; i < 4; i++) {
      s.zoom = z; s.top = '0px'; s.setProperty('min-height', 100 / z + 'vh', 'important');
      const c = box();
      z = Math.min(2, Math.max(0.6, z * Math.min(innerHeight * 0.95 / c.h, innerWidth * 0.95 / c.w)));
    }
    s.zoom = z; s.setProperty('min-height', 100 / z + 'vh', 'important');
    const c = box();
    s.top = ((innerHeight - c.h) / 2 - c.t) / z + 'px';
    const d = box(), fits = d.t >= -1 && d.b <= innerHeight + 1;
    s.overflow = document.documentElement.style.overflow = fits ? 'hidden' : 'auto';
  }
  const watch = () => { const c = box(); if (c.b > innerHeight + 4) fit(); later(watch, 700); };
  addEventListener('load', () => later(() => { fit(); watch(); }, 60));
  addEventListener('resize', fit);
})();
