(function () {
  const CELL = 40;                 // base cell size
  const COLOR = '#b4b4b4';
  const MAX_DEPTH = 4;             // how many times a cell can split into 4
  const BUCKETS = 4;               // fade levels for cells that are splitting in/out
  const COUNT_MIN = 6, COUNT_MAX = 9;   // simultaneous vortex points
  const WAVE = 5;                  // px amplitude of the liquid ripple over everything
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Hide the plain CSS grid; the canvas replaces it.
  document.documentElement.style.backgroundImage = 'none';

  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;pointer-events:none';
  document.body.insertBefore(canvas, document.body.firstChild);
  const ctx = canvas.getContext('2d');

  let W = 0, H = 0, NOW = 0;
  let points = [];
  let paths = [];

  const rand = (a, b) => a + Math.random() * (b - a);

  // A vortex lives on a random grid intersection, fades in, breathes and twists,
  // fades out, then reappears somewhere else.
  function spawn(p, randomAge) {
    const life = rand(7000, 16000);
    p.x = Math.round(Math.random() * W / CELL) * CELL;
    p.y = Math.round(Math.random() * H / CELL) * CELL;
    p.r0 = Math.min(W, H) * rand(0.14, 0.34);
    p.s = rand(0.35, 0.7);                       // inward pull
    p.twist = rand(0.8, 2.4);                    // swirl amount in radians
    p.pulseF = rand(0.0006, 0.0016);             // breathing speed
    p.twistF = rand(0.0003, 0.0008);
    p.phase = rand(0, Math.PI * 2);
    p.life = life;
    p.born = NOW - (randomAge ? Math.random() * life : 0);
    return p;
  }

  function makePoints() {
    const n = Math.floor(rand(COUNT_MIN, COUNT_MAX + 1));
    points = [];
    for (let i = 0; i < n; i++) points.push(spawn({}, true));
  }

  // Per-frame values: fade envelope, breathing, current radius, swirl.
  function step(now) {
    NOW = now;
    for (const p of points) {
      let age = now - p.born;
      if (age >= p.life) { spawn(p, false); age = 0; }
      const env = Math.sin(Math.PI * age / p.life);            // 0 -> 1 -> 0
      const pulse = 0.55 + 0.45 * Math.sin(now * p.pulseF + p.phase);
      p.env = env;
      p.r = p.r0 * (0.6 + 0.4 * env);
      p.r2 = p.r * p.r;
      p.pull = p.s * env * pulse;
      p.ang = p.twist * env * Math.sin(now * p.twistF + p.phase * 2);
    }
  }

  function influence(x, y) {
    let m = 0;
    for (const p of points) {
      const dx = x - p.x, dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < p.r2) m = Math.max(m, p.env * (1 - Math.sqrt(d2) / p.r));
    }
    return m;
  }

  // Pull points toward each vortex while twisting them around it, then ripple everything.
  function warp(x, y) {
    for (const p of points) {
      const dx = x - p.x, dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < p.r2) {
        const t = 1 - Math.sqrt(d2) / p.r;
        const t2 = t * t;
        const scale = 1 - p.pull * t2;
        const a = p.ang * t2;
        const c = Math.cos(a), s = Math.sin(a);
        x = p.x + (dx * c - dy * s) * scale;
        y = p.y + (dx * s + dy * c) * scale;
      }
    }
    return [
      x + WAVE * Math.sin(y * 0.012 + NOW * 0.0007),
      y + WAVE * Math.sin(x * 0.010 + NOW * 0.0009 + 1.7)
    ];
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
  NOW = performance.now();
  makePoints();
  step(NOW);
  render();

  let t;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(function () { resize(); makePoints(); step(NOW); render(); }, 150);
  });

  if (reduceMotion) return;   // visitors who ask for less motion get a still grid

  function frame(now) {
    step(now);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
