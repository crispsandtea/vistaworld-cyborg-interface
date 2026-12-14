from pathlib import Path

source = r"""/* Colour splotches that quietly play like Space Invaders.
   Click or tap a blank spot to fire. The mouse steers. */
(() => {
  const COLORS = ['#e53935', '#fdd835', '#1e50d8',
                  '#2eaa4a', '#8e3fbf', '#f57c00'];
  const S = 10;
  const IDLE = 12000;

  const grid = window.NQGrid;
  if (!grid) return;

  let W, H, splotches = [], shots = [], drops = [], bursts = [];
  let shipX = 0, dir = 1, active = false, lastShot = 0, prev = 0, hitUntil = 0;
  const pick = a => a[Math.floor(Math.random() * a.length)];

  function makeSplotch(x, y) {
    const color = pick(COLORS), cells = new Map();
    let cx = 0, cy = 0;
    const n = 7 + Math.floor(Math.random() * 10);
    for (let i = 0; i < n * 3 && cells.size < n; i++) {
      cells.set(cx + ',' + cy, [cx, cy]);
      if (Math.random() < .5) cx += pick([-1, 1]); else cy += pick([-1, 1]);
      if (Math.abs(cx) > 2 || Math.abs(cy) > 2) cx = cy = 0;
    }
    for (let i = 0; i < 3; i++) {
      const a = pick([-4, -3, 3, 4]), b = pick([-3, -2, 0, 2, 3]);
      cells.set(a + ',' + b, [a, b]);
    }
    return { x, y, color, cells: [...cells.values()] };
  }

  function spawn() {
    const busy = [...document.querySelectorAll('body > :not(script):not(canvas)')]
      .map(e => e.getBoundingClientRect());
    const count = W < 700 ? 4 : 9;
    splotches = [];
    for (let i = 0; i < count; i++) {
      let x, y;
      for (let t = 0; t < 60; t++) {
        x = 50 + Math.random() * (W - 100);
        y = 50 + Math.random() * (H * .6);
        const blocked = busy.some(r => x > r.left - 45 && x < r.right + 45 &&
                                       y > r.top - 45 && y < r.bottom + 45);
        if (!blocked) break;
      }
      splotches.push(makeSplotch(x, y));
    }
  }

  const snap = v => Math.round(v / S) * S;

  function square(g, x, y, color) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(...grid.warp(x + 1, y + 1));
    g.lineTo(...grid.warp(x + S - 1, y + 1));
    g.lineTo(...grid.warp(x + S - 1, y + S - 1));
    g.lineTo(...grid.warp(x + 1, y + S - 1));
    g.fill();
  }

  // A hit leaves a short-lived coloured flash and a burst of matching pixels.
  function explode(x, y, color) {
    const particles = [];
    for (let i = 0; i < 13; i++) {
      const angle = (Math.PI * 2 * i / 13) + (Math.random() - .5) * .35;
      const speed = 55 + Math.random() * 135;
      particles.push({
        x: x + S / 2, y: y + S / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 5
      });
    }
    bursts.push({ x, y, color, age: 0, duration: .38, particles });
  }

  grid.paint = g => {
    const now = performance.now();
    g.globalAlpha = .8;
    splotches.forEach(s => s.cells.forEach(([a, b]) =>
      square(g, snap(s.x) + a * S, snap(s.y) + b * S, s.color)));

    shots.concat(drops).forEach(p => square(g, snap(p.x), p.y, p.color));

    // Impact flash and pixel fragments retain the struck target's exact colour.
    bursts.forEach(burst => {
      const progress = Math.min(1, burst.age / burst.duration);
      const alpha = 1 - progress;
      g.save();
      g.globalAlpha = alpha;
      g.shadowColor = burst.color;
      g.shadowBlur = 7 + 18 * alpha;
      square(g, burst.x, burst.y, burst.color);
      g.restore();

      burst.particles.forEach(p => {
        g.save();
        g.globalAlpha = alpha;
        g.shadowColor = burst.color;
        g.shadowBlur = 5 * alpha;
        g.fillStyle = burst.color;
        g.fillRect(p.x, p.y, p.size, p.size);
        g.restore();
      });
    });

    if (active && (now > hitUntil || Math.floor(now / 100) % 2)) {
      [[0,0],[-1,1],[0,1],[1,1],[-2,1],[2,1]].forEach(([a, b]) =>
        square(g, snap(shipX) + a * S, snap(H - 40) + b * S, '#5a5a5a'));
    }
    g.globalAlpha = 1;
  };

  function step(now) {
    if (!active) return;
    const dt = Math.min((now - prev) / 1000, .05);
    prev = now;

    const speed = 30 + Math.max(0, 9 - splotches.length) * 10;
    splotches.forEach(s => s.x += dir * speed * dt);
    if (splotches.some(s => (dir > 0 && s.x > W - 45) || (dir < 0 && s.x < 45))) {
      dir *= -1;
      splotches.forEach(s => s.y += 24);
    }

    shots.forEach(p => p.y -= 520 * dt);
    drops.forEach(p => p.y += 180 * dt);

    shots = shots.filter(p => {
      for (const s of splotches) {
        const hit = s.cells.find(([a, b]) =>
          Math.abs(snap(s.x) + a * S - p.x) < S &&
          Math.abs(snap(s.y) + b * S - p.y) < S);
        if (hit) {
          const hitX = snap(s.x) + hit[0] * S;
          const hitY = snap(s.y) + hit[1] * S;
          explode(hitX, hitY, s.color);
          s.cells = s.cells.filter(([a, b]) =>
            Math.abs(a - hit[0]) + Math.abs(b - hit[1]) > 1);
          grid.bump(hitX + S / 2, hitY + S / 2);
          return false;
        }
      }
      return p.y > -S;
    });
    splotches = splotches.filter(s => s.cells.length);

    // Advance and fade the coloured impact particles.
    bursts.forEach(burst => {
      burst.age += dt;
      burst.particles.forEach(p => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(.12, dt);
        p.vy *= Math.pow(.12, dt);
      });
    });
    bursts = bursts.filter(burst => burst.age < burst.duration);

    if (splotches.length && Math.random() < dt * .8) {
      const s = pick(splotches);
      drops.push({ x: s.x, y: s.y, color: s.color });
    }
    drops = drops.filter(p => {
      if (Math.abs(p.x - shipX) < 25 && Math.abs(p.y - (H - 30)) < 14) {
        hitUntil = now + 800;
        grid.bump(shipX, H - 30);
        return false;
      }
      return p.y < H;
    });

    if (!splotches.length || splotches.some(s => s.y > H - 90)) spawn();

    if (now - lastShot > IDLE) {
      active = false;
      shots = [];
      drops = [];
      bursts = [];
      spawn();
    }
    grid.refresh();
    if (active) requestAnimationFrame(step);
  }

  function resize() {
    W = document.documentElement.clientWidth;
    H = window.innerHeight;
  }

  addEventListener('pointermove', e => shipX = e.clientX);
  addEventListener('click', e => {
    if (e.target !== document.body && e.target !== document.documentElement) return;
    shipX = e.clientX;
    lastShot = performance.now();
    shots.push({ x: shipX - S / 2, y: H - 50, color: pick(COLORS) });
    if (!active) {
      active = true;
      prev = lastShot;
      requestAnimationFrame(step);
    }
  });

  let oldW = 0;
  addEventListener('resize', () => {
    resize();
    if (W !== oldW) { oldW = W; spawn(); }
    grid.refresh();
  });
  addEventListener('load', () => {
    resize();
    oldW = W;
    spawn();
    grid.refresh();
  });
})();
"""
out = Path("/mnt/data/splotches.js")
out.write_text(source)
print(f"Created {out} ({out.stat().st_size:,} bytes)")
