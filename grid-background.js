(function () {
  const CELL = 40;                 // base cell size (was 80px)
  const COLOR = '#b4b4b4';
  const MAX_DEPTH = 4;             // how many times a cell can split into 4

  // Hide the plain CSS grid; the canvas replaces it.
  document.documentElement.style.backgroundImage = 'none';

  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;pointer-events:none';
  document.body.insertBefore(canvas, document.body.firstChild);
  const ctx = canvas.getContext('2d');

  let attractors = [];

  function makeAttractors(w, h) {
    const n = 3 + Math.floor(Math.random() * 3);          // 3 to 5 pinch points
    attractors = [];
    for (let i = 0; i < n; i++) {
      attractors.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.min(w, h) * (0.18 + Math.random() * 0.22), // radius of influence
        s: 0.35 + Math.random() * 0.4                      // pull strength
      });
    }
  }

  // 0..1 closeness to the nearest pinch point's core
  function influence(x, y) {
    let m = 0;
    for (const a of attractors) {
      const d = Math.hypot(x - a.x, y - a.y);
      if (d < a.r) m = Math.max(m, 1 - d / a.r);
    }
    return m;
  }

  // Bend points inward, toward each attractor.
  function warp(x, y) {
    for (const a of attractors) {
      const dx = a.x - x, dy = a.y - y;
      const d = Math.hypot(dx, dy);
      if (d < a.r) {
        const t = 1 - d / a.r;
        const pull = a.s * t * t;
        x += dx * pull;
        y += dy * pull;
      }
    }
    return [x, y];
  }

  // Draw a straight grid edge as a warped polyline so it curves smoothly.
  function edge(x0, y0, x1, y1, steps) {
    ctx.moveTo.apply(ctx, warp(x0, y0));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      ctx.lineTo.apply(ctx, warp(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t));
    }
  }

  function cell(x, y, size, depth) {
    const steps = Math.max(2, Math.round(size / 4));
    edge(x, y, x + size, y, steps);
    edge(x + size, y, x + size, y + size, steps);
    edge(x + size, y + size, x, y + size, steps);
    edge(x, y + size, x, y, steps);

    // Cells near a pinch point split into four, again and again: the fractal part.
    if (depth < MAX_DEPTH) {
      const inf = influence(x + size / 2, y + size / 2);
      if (Math.random() < inf * 1.4) {
        const h = size / 2;
        cell(x, y, h, depth + 1);
        cell(x + h, y, h, depth + 1);
        cell(x, y + h, h, depth + 1);
        cell(x + h, y + h, h, depth + 1);
      }
    }
  }

  function render() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    makeAttractors(w, h);
    ctx.strokeStyle = COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    // Overscan so warped lines never reveal blank edges.
    for (let y = -CELL; y < h + CELL; y += CELL)
      for (let x = -CELL; x < w + CELL; x += CELL)
        cell(x, y, CELL, 0);
    ctx.stroke();
  }

  render();
  let t;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(render, 150);
  });
})();
