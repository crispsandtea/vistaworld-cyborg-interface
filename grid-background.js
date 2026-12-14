
(function () {
  /* =======================================================
     NEWTON QUARKS — OMNIEYE LABORATORIES
     COMPUTATIONAL GRID / VERMILION INTERFERENCE
     ======================================================= */

  const CELL = 40;

  // Computational modernism palette
  const COLOR = '#aaa49d';
  const RED = '#f01832';
  const RED_DARK = '#c90026';

  const MAX_DEPTH = 2;
  const BUCKETS = 8;

  const COUNT_MIN = 2, COUNT_MAX = 3;
  const WAVE = 1.2;

  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  // Canvas replaces the CSS grid.
  document.documentElement.style.backgroundImage = 'none';

  const canvas = document.createElement('canvas');

  canvas.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;pointer-events:none';

  document.body.insertBefore(canvas, document.body.firstChild);

  const ctx = canvas.getContext('2d');

  let W = 0, H = 0;
  let CLOCK = 0;

  let points = [];
  let bumps = [];
  let all = [];
  let paths = [];

  let redPaths = [];
  let ghost = null;
  let lastRender = 0;

  // Shared with splotches.js
  const api = window.NQGrid = {
    paint: null,

    warp: (x, y) => warp(x, y),

    bump(x, y) {
      if (!reduceMotion) {
        bumps.push({
          x,
          y,
          born: performance.now(),
          life: 900
        });
      }
    },

    refresh() {
      if (performance.now() - lastRender > 25) {
        step();
        render();
      }
    }
  };

  const rand = (a, b) => a + Math.random() * (b - a);

  const smooth = t => t * t * (3 - 2 * t);

  /* -------------------------------------------------------
     SLOW DISTORTION FIELDS
     ------------------------------------------------------- */

  function spawn(p, randomAge) {
    const life = rand(24000, 48000);
    const heading = rand(0, Math.PI * 2);
    const speed = rand(0.003, 0.009);

    p.x0 = rand(0, W);
    p.y0 = rand(0, H);

    p.vx = Math.cos(heading) * speed;
    p.vy = Math.sin(heading) * speed;

    p.r0 = Math.min(W, H) * rand(0.14, 0.26);

    p.s = rand(0.14, 0.28);

    p.twist = rand(0.08, 0.28) *
      (Math.random() < 0.5 ? -1 : 1);

    p.breathF = rand(0.0008, 0.0012);
    p.phase = rand(0, Math.PI * 2);

    p.life = life;
    p.born = CLOCK -
      (randomAge ? Math.random() * life * 0.8 : 0);

    return p;
  }

  function makePoints() {
    const n = Math.floor(
      rand(COUNT_MIN, COUNT_MAX + 1)
    );

    points = [];

    for (let i = 0; i < n; i++) {
      points.push(spawn({}, true));
    }
  }

  function step() {
    for (const p of points) {
      let age = CLOCK - p.born;

      if (age >= p.life) {
        spawn(p, false);
        age = 0;
      }

      const u = age / p.life;

      const env = u < 0.95
        ? smooth(u / 0.95)
        : 1 - smooth((u - 0.95) / 0.05);

      const breath = Math.pow(
        Math.max(
          0,
          Math.sin(CLOCK * p.breathF + p.phase)
        ),
        3
      );

      p.x = p.x0 + p.vx * age;
      p.y = p.y0 + p.vy * age;

      p.env = env;
      p.r = p.r0 * (0.7 + 0.3 * env);
      p.r2 = p.r * p.r;

      p.pull = p.s * env *
        (0.75 + 0.25 * breath);

      p.ang = p.twist * env;
    }

    const now = performance.now();

    bumps = bumps.filter(
      b => now - b.born < b.life
    );

    for (const b of bumps) {
      const env = Math.sin(
        Math.PI * (now - b.born) / b.life
      );

      b.env = env;
      b.r = 90;
      b.r2 = b.r * b.r;
      b.pull = 0.4 * env;
      b.ang = 0.35 * env;
    }

    all = points.concat(bumps);

    if (!ghost || CLOCK > ghost.born + ghost.life) {
      ghost = {
        x: Math.floor(Math.random() * W / CELL) * CELL,
        y: Math.floor(Math.random() * H / CELL) * CELL,
        born: CLOCK + rand(4000, 14000),
        life: rand(2500, 6000)
      };
    }
  }

  /* -------------------------------------------------------
     INFLUENCE / WARP
     ------------------------------------------------------- */

  function influence(x, y) {
    let m = 0;

    for (const p of all) {
      const dx = x - p.x;
      const dy = y - p.y;
      const d2 = dx * dx + dy * dy;

      if (d2 < p.r2) {
        m = Math.max(
          m,
          p.env * (1 - Math.sqrt(d2) / p.r)
        );
      }
    }

    return m;
  }

  function warp(x, y) {
    for (const p of all) {
      const dx = x - p.x;
      const dy = y - p.y;

      const d2 = dx * dx + dy * dy;

      if (d2 < p.r2) {
        const t = 1 - Math.sqrt(d2) / p.r;
        const t2 = t * t;

        const scale = 1 - p.pull * t2;
        const a = p.ang * t2;

        const c = Math.cos(a);
        const s = Math.sin(a);

        x = p.x + (dx * c - dy * s) * scale;
        y = p.y + (dx * s + dy * c) * scale;
      }
    }

    return [
      x + WAVE * Math.sin(y * 0.012 + CLOCK * 0.00025),
      y + WAVE * Math.sin(x * 0.010 + CLOCK * 0.00031 + 1.7)
    ];
  }

  /* -------------------------------------------------------
     STABLE CELL RANDOMNESS
     ------------------------------------------------------- */

  function hash(ix, iy, d) {
    let h =
      Math.imul(ix, 374761393) ^
      Math.imul(iy, 668265263) ^
      Math.imul(d + 1, 1274126177);

    h = Math.imul(
      h ^ (h >>> 13),
      1103515245
    );

    h ^= h >>> 16;

    return (h >>> 0) / 4294967296;
  }

  /* -------------------------------------------------------
     GRID GEOMETRY
     ------------------------------------------------------- */

  function edge(p, x0, y0, x1, y1, steps) {
    p.moveTo.apply(p, warp(x0, y0));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;

      p.lineTo.apply(
        p,
        warp(
          x0 + (x1 - x0) * t,
          y0 + (y1 - y0) * t
        )
      );
    }
  }

  function split(x, y, size, depth, fade) {
    const h = size / 2;

    cell(x, y, h, depth + 1, fade);
    cell(x + h, y, h, depth + 1, fade);
    cell(x, y + h, h, depth + 1, fade);
    cell(x + h, y + h, h, depth + 1, fade);
  }

  function cell(x, y, size, depth, alpha) {
    const b = Math.min(
      BUCKETS - 1,
      Math.floor(alpha * BUCKETS)
    );

    const p = paths[depth][b];

    const steps = Math.max(
      2,
      Math.round(size / 4)
    );

    edge(p, x, y, x + size, y, steps);
    edge(p, x + size, y, x + size, y + size, steps);
    edge(p, x + size, y + size, x, y + size, steps);
    edge(p, x, y + size, x, y, steps);

    if (depth >= MAX_DEPTH) return;

    const inf = influence(
      x + size / 2,
      y + size / 2
    );

    const v = inf * 1.2 -
      (0.3 + 0.7 * hash(
        Math.round(x / size),
        Math.round(y / size),
        depth
      ));

    let fade = v > 0
      ? Math.min(1, v / 0.25)
      : 0;

    if (depth === 0 && x === ghost.x && y === ghost.y) {
      const u = (CLOCK - ghost.born) / ghost.life;

      if (u > 0 && u < 1) {
        fade = Math.max(
          fade,
          Math.sin(Math.PI * u)
        );
      }
    }

    if (fade > 0) {
      split(
        x,
        y,
        size,
        depth,
        Math.min(alpha, fade)
      );
    }
  }

  /* -------------------------------------------------------
     RENDER — GRAPHITE / VERMILION
     ------------------------------------------------------- */

  function render() {
    lastRender = performance.now();

    ctx.clearRect(0, 0, W, H);

    paths = [];
    redPaths = [];

    for (let d = 0; d <= MAX_DEPTH; d++) {
      paths.push([]);
      redPaths.push([]);

      for (let b = 0; b < BUCKETS; b++) {
        paths[d].push(new Path2D());
        redPaths[d].push(new Path2D());
      }
    }

    for (
      let y = -CELL;
      y < H + CELL;
      y += CELL
    ) {
      for (
        let x = -CELL;
        x < W + CELL;
        x += CELL
      ) {
        cell(x, y, CELL, 0, 1);
      }
    }

    /* BASE GRID */

    ctx.strokeStyle = COLOR;

    for (let d = 0; d <= MAX_DEPTH; d++) {
      ctx.lineWidth = Math.max(
        0.5,
        1 - d * 0.25
      );

      for (let b = 0; b < BUCKETS; b++) {
        ctx.globalAlpha = (b + 1) / BUCKETS;
        ctx.stroke(paths[d][b]);
      }
    }

    /* RED INTERFERENCE
       Only a small selection of subdivided cells
       receive a red signal. Stable between frames. */

    for (
      let y = -CELL;
      y < H + CELL;
      y += CELL
    ) {
      for (
        let x = -CELL;
        x < W + CELL;
        x += CELL
      ) {
        const inf = influence(
          x + CELL / 2,
          y + CELL / 2
        );

        const seed = hash(x / CELL, y / CELL, 7);

        // Sparse red cells, activated by distortions.
        if (inf > 0.32 && seed > 0.79) {
          const alpha = Math.min(
            0.48,
            inf * 0.55
          );

          const p = redPaths[1][
            Math.min(
              BUCKETS - 1,
              Math.floor(alpha * BUCKETS)
            )
          ];

          const h = CELL / 2;

          // Highlight one edge of a subdivided cell.
          const side = Math.floor(seed * 4);

          if (side === 0) {
            edge(p, x, y, x + h, y, 2);
          } else if (side === 1) {
            edge(p, x + CELL, y, x + CELL, y + h, 2);
          } else if (side === 2) {
            edge(p, x + h, y + CELL, x + CELL, y + CELL, 2);
          } else {
            edge(p, x, y + h, x, y + CELL, 2);
          }
        }
      }
    }

    /* RED SIGNAL LAYER */

    ctx.strokeStyle = RED;
    ctx.lineWidth = 1.15;

    for (let d = 0; d <= MAX_DEPTH; d++) {
      for (let b = 0; b < BUCKETS; b++) {
        ctx.globalAlpha =
          ((b + 1) / BUCKETS) * 0.8;

        ctx.stroke(redPaths[d][b]);
      }
    }

    ctx.globalAlpha = 1;

    // Other experimental canvas effects.
    if (api.paint) {
      api.paint(ctx);
    }
  }

  /* -------------------------------------------------------
     RESIZE
     ------------------------------------------------------- */

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;

    const dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    canvas.width = W * dpr;
    canvas.height = H * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  makePoints();
  step();
  render();

  let t;

  window.addEventListener('resize', function () {
    clearTimeout(t);

    t = setTimeout(function () {
      resize();
      makePoints();
      ghost = null;
      step();
      render();
    }, 150);
  });

  if (reduceMotion) return;

  /* -------------------------------------------------------
     TEMPORAL BEHAVIOR
     ------------------------------------------------------- */

  let last = performance.now();

  let holdUntil = 0;
  let nextHold = rand(8000, 18000);

  function frame(now) {
    const dt = Math.min(
      50,
      Math.max(0, now - last)
    );

    last = now;

    // Occasional computational pauses.
    if (now >= holdUntil) {
      CLOCK += dt;

      if (CLOCK >= nextHold) {
        holdUntil = now + rand(500, 1400);

        nextHold = CLOCK + rand(10000, 25000);
      }

      step();
      render();
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

})();
