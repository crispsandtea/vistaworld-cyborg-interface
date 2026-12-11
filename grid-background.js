(function () {
  const CELL = 40;                 // base cell size
  const COLOR = '#b4b4b4';
  const MAX_DEPTH = 4;             // how many times a cell can split into 4
  const BUCKETS = 4;               // fade levels for cells that are splitting in/out
  const SPEED = 22;                // drift speed, px per second
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Hide the plain CSS grid; the canvas replaces it.
  document.documentElement.style.backgroundImage = 'none';

  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;pointer-events:none';
  document.body.insertBefore(canvas, document.body.firstChild);
  const ctx = canvas.getContext('2d');

  let W = 0, H = 0, attractors = [];
  let paths = [];

  function makeAttractors() {
    const n = 3 + Math.floor(Math.random() * 3);
    attractors = [];
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = SPEED * (0.5 + Math.random());
      attractors.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        r0: Math.min(W, H) * (0.18 + Math.random() * 0.22),
        s: 0.35 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
        r: 0
      });
    }
  }

  function step(dt, time) {
    for (const a of attractors) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.x < 0 || a.x > W) a.vx *= -1;
      if (a.y < 0 || a.y > H) a.vy *= -1;
      a.r = a.r0 * (1 + 0.15 * Math.sin(time * 0.0004 + a.phase)); // slow breathing
    }
  }

  function influence(x, y) {
    let m = 0;
    for (const a of attractors) {
      const d = Math.hypot(x - a.x, y - a.y);
      if (d < a.r) m = Math.max(m, 1 - d / a.r);
    }
    return m;
  }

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

  // Stable per-cell random number 0..1, so cells don't flicker between frames.
  function hash(ix, iy, d) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(d + 1, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function edge(p, x0, y0, x1, y1, steps) {
    p.moveTo.apply(p, warp(x0, y0));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      p.lineTo.apply(p, warp(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t));
    }
  }

  function cell(x, y, size, depth, alpha) {
    const b = Math.min(BUCKETS - 1, Math.floor(alpha * BUCKETS));
    const p = paths[depth][b];
    const steps = Math.max(2, Math.round(size / 4));
    edge(p, x, y, x + size, y, steps);
    edge(p, x + size, y, x + size, y + size, steps);
    edge(p, x + size, y + size, x, y + size, steps);
    edge(p, x, y + size, x, y, steps);

    if (depth < MAX_DEPTH) {
      const inf = influence(x + size / 2, y + size / 2);
      const v = inf * 1.4 - hash(Math.round(x / size), Math.round(y / size), depth);
      if (v > 0) {
        const fade = Math.min(alpha, Math.min(1, v / 0.2));   // children fade in as v grows
        const h = size / 2;
        cell(x, y, h, depth + 1, fade);
        cell(x + h, y, h, depth + 1, fade);
        cell(x, y + h, h, depth + 1, fade);
        cell(x + h, y + h, h, depth + 1, fade);
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    paths = [];
    for (let d = 0; d <= MAX_DEPTH; d++) {
      paths.push([]);
      for (let b = 0; b < BUCKETS; b++) paths[d].push(new Path2D());
    }
    for (let y = -CELL; y < H + CELL; y += CELL)
      for (let x = -CELL; x < W + CELL; x += CELL)
        cell(x, y, CELL, 0, 1);

    ctx.strokeStyle = COLOR;
    for (let d = 0; d <= MAX_DEPTH; d++) {
      ctx.lineWidth = Math.max(0.5, 1 - d * 0.15);
      for (let b = 0; b < BUCKETS; b++) {
        ctx.globalAlpha = (b + 1) / BUCKETS;
        ctx.stroke(paths[d][b]);
      }
    }
    ctx.globalAlpha = 1;
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  makeAttractors();
  render();

  let t;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(function () { resize(); makeAttractors(); render(); }, 150);
  });

  if (reduceMotion) return;   // visitors who ask for less motion get a still grid

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt, now);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
