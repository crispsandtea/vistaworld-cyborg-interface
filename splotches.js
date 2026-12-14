from pathlib import Path
import re

p = Path("/mnt/data/splotches.js")
src = p.read_text()

# Mondrian/Broadway Boogie Woogie palette: primary-color blocks with black, white, and warm yellow.
src = src.replace(
"""/* Colour splotches that quietly play like Space Invaders.
   Click or tap a blank spot to fire. The mouse steers. */""",
"""/* Subtle Broadway Boogie Woogie grid: Mondrian-like colour blocks with a hidden Space Invaders game.
   Double-click an empty page area to play. */"""
)
src = src.replace(
"""  const COLORS = ['#e53935', '#fdd835', '#1e50d8',
                  '#2eaa4a', '#8e3fbf', '#f57c00'];""",
"""  const COLORS = ['#e5231b', '#f4d600', '#1746a2', '#111111', '#f7f4e9'];"""
)

start = src.index("  function makeSplotch(x, y) {")
end = src.index("\n  function spawn()", start)
src = src[:start] + """  // Build compact, rectilinear mosaics rather than organic blobs.
  // Uneven block sizes and small yellow/white beats evoke the city-grid rhythm.
  function makeSplotch(x, y) {
    const cells = new Map();
    const width = 5 + Math.floor(Math.random() * 4);
    const height = 3 + Math.floor(Math.random() * 3);
    const base = pick(['#e5231b', '#1746a2', '#f4d600']);
    const key = (cx, cy) => cx + ',' + cy;
    const put = (cx, cy, color) => cells.set(key(cx, cy), [cx, cy, color]);

    // A broken, asymmetric field of rectangular colour bars.
    for (let cy = 0; cy < height; cy++) {
      for (let cx = 0; cx < width; cx++) {
        const edge = cx === 0 || cy === 0 || cx === width - 1 || cy === height - 1;
        if (Math.random() < (edge ? .48 : .76)) {
          let color = base;
          if (Math.random() < .24) color = pick(COLORS);
          put(cx, cy, color);
        }
      }
    }

    // Add short horizontal/vertical beats like the illuminated city blocks.
    for (let i = 0; i < 4; i++) {
      const horizontal = Math.random() < .5;
      const cx = Math.floor(Math.random() * width);
      const cy = Math.floor(Math.random() * height);
      const color = pick(['#f4d600', '#f7f4e9', '#e5231b', '#1746a2']);
      const length = 1 + Math.floor(Math.random() * 3);
      for (let j = 0; j < length; j++) {
        const xx = cx + (horizontal ? j : 0);
        const yy = cy + (horizontal ? 0 : j);
        if (xx < width && yy < height) put(xx, yy, color);
      }
    }
    return { x, y, color: base, cells: [...cells.values()] };
  }
""" + src[end:]

# Cell painter: tiny consistent gaps create the crisp tiled composition.
src = src.replace(
"""  function square(g, x, y, color) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(...grid.warp(x + 1, y + 1));
    g.lineTo(...grid.warp(x + S - 1, y + 1));
    g.lineTo(...grid.warp(x + S - 1, y + S - 1));
    g.lineTo(...grid.warp(x + 1, y + S - 1));
    g.fill();
  }""",
"""  function square(g, x, y, color, inset = 1) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(...grid.warp(x + inset, y + inset));
    g.lineTo(...grid.warp(x + S - inset, y + inset));
    g.lineTo(...grid.warp(x + S - inset, y + S - inset));
    g.lineTo(...grid.warp(x + inset, y + S - inset));
    g.fill();
  }"""
)

# Replace round/radial particle spray with grid-snapped rectangular fragments.
a = src.index("  // A hit leaves a short-lived coloured flash")
b = src.index("\n  grid.paint =", a)
src = src[:a] + """  // Hits break into crisp, grid-aligned colour tiles rather than glowing sparks.
  function explode(x, y, color) {
    const fragments = [];
    const offsets = [[-2,-1],[-1,-2],[1,-2],[2,-1],[-2,1],[-1,2],[1,2],[2,1],[0,-2],[0,2]];
    offsets.forEach(([dx, dy], i) => {
      fragments.push({
        x: x + S / 2, y: y + S / 2,
        tx: x + S / 2 + dx * S * (1.2 + Math.random() * .55),
        ty: y + S / 2 + dy * S * (1.2 + Math.random() * .55),
        size: i % 3 === 0 ? S * .8 : S * .55
      });
    });
    bursts.push({ x, y, color, age: 0, duration: .34, fragments });
  }
""" + src[b:]

# Use the individual cell colors, keeping the background understated.
src = src.replace(
"""    splotches.forEach(s => s.cells.forEach(([a, b]) =>
      square(g, snap(s.x) + a * S, snap(s.y) + b * S, s.color)));""",
"""    splotches.forEach(s => s.cells.forEach(([a, b, color]) =>
      square(g, snap(s.x) + a * S, snap(s.y) + b * S, color || s.color, 1.4)));"""
)
src = src.replace("g.globalAlpha = active ? .8 : .10;", "g.globalAlpha = active ? .88 : .075;")

old = """    // Impact flash and pixel fragments retain the struck target's exact colour.
    bursts.forEach(burst => {
      const progress = Math.min(1, burst.age / burst.duration);
      const alpha = 1 - progress;
      g.save();
      g.globalAlpha = alpha;
      g.shadowColor = burst.color;
      g.shadowBlur = 3 + 8 * alpha;
      square(g, burst.x, burst.y, burst.color);
      g.restore();

      burst.particles.forEach(p => {
        g.save();
        g.globalAlpha = alpha;
        g.shadowColor = burst.color;
        g.shadowBlur = 2 * alpha;
        g.fillStyle = burst.color;
        g.fillRect(p.x, p.y, p.size, p.size);
        g.restore();
      });
    });"""
new = """    // A brief Mondrian-like disassembly: solid coloured tiles jump apart on right angles.
    bursts.forEach(burst => {
      const progress = Math.min(1, burst.age / burst.duration);
      g.save();
      g.globalAlpha = (1 - progress) * .92;
      square(g, burst.x, burst.y, burst.color, 1);
      burst.fragments.forEach(tile => {
        const x = tile.x + (tile.tx - tile.x) * progress;
        const y = tile.y + (tile.ty - tile.y) * progress;
        g.fillStyle = burst.color;
        g.fillRect(x - tile.size / 2, y - tile.size / 2, tile.size, tile.size);
      });
      g.restore();
    });"""
src = src.replace(old, new)

# Adapt collision to colored cells; remove neighboring cells but retain their color tuples.
src = src.replace(
"""        const hit = s.cells.find(([a, b]) =>
          Math.abs(snap(s.x) + a * S - p.x) < S &&
          Math.abs(snap(s.y) + b * S - p.y) < S);""",
"""        const hit = s.cells.find(([a, b]) =>
          Math.abs(snap(s.x) + a * S - p.x) < S &&
          Math.abs(snap(s.y) + b * S - p.y) < S);"""
)
src = src.replace("explode(hitX, hitY, s.color);", "explode(hitX, hitY, hit[2] || s.color);")
src = src.replace(
"""          s.cells = s.cells.filter(([a, b]) =>
            Math.abs(a - hit[0]) + Math.abs(b - hit[1]) > 1);""",
"""          s.cells = s.cells.filter(([a, b]) =>
            Math.abs(a - hit[0]) + Math.abs(b - hit[1]) > 1);"""
)

# Keep the game movement in a measured, slower rhythm and use rectilinear projectiles.
src = src.replace("const speed = 24 + Math.max(0, 6 - splotches.length) * 5;", "const speed = 18 + Math.max(0, 6 - splotches.length) * 4;")
src = src.replace("shots.forEach(p => p.y -= 520 * dt);", "shots.forEach(p => p.y -= 430 * dt);")
src = src.replace("drops.forEach(p => p.y += 180 * dt);", "drops.forEach(p => p.y += 145 * dt);")

# Keep ambient movement less busy.
src = src.replace("if (splotches.length && Math.random() < dt * .28)", "if (splotches.length && Math.random() < dt * .18)")

p.write_text(src)
print(f"Updated {p} ({p.stat().st_size} bytes)")
