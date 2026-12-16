/*
  splotches — babel
  computational modernism / vermilion edition
  (mobile-friendly build)

  three clicks / taps on the page view to play.

  keyboard
  ← → / a d       walk, climb, or push
  shift + ← →     push or pull blocks
  z                undo
  r                restart
  n                new tower
  p                pause
  m                sound
  esc              exit
  1 / 2 / 3        difficulty

  touch
  on-screen buttons: walk ← →, push « », undo, restart, new,
  pause, sound, exit. hold a move button to repeat.
  tap the board panel to start / continue / unpause.
  portrait and landscape layouts are supported.

  blocks remain supported by adjacent blocks.
  every tower is generated randomly and checked for solvability.
  there is no game over.

  tip: for notched phones add viewport-fit=cover to your viewport
  meta tag; safe-area insets are respected automatically.
*/
(() => {
  "use strict";
    document.head.insertAdjacentHTML("beforeend", '<style>#splotches-canvas, div[style*="z-index: 2147483647"], div[style*="z-index: 2147483647"] * { cursor: auto !important; }</style>');

  const container = document.getElementById("splotches-container");
  if (!container) return console.error("splotches: missing #splotches-container.");
  if (container.querySelector("#splotches-canvas")) return;

  // ---------- visual system ----------

  const BG = "#f4f2ee";
  const FG = "#171717";
  const RED = "#f01832";
  const RED_DARK = "#c90026";
  const RED_DEEP = "#8f001b";
  const RED_LIGHT = "#ff4055";
  const GRID = "#d8d3cc";
  const SURFACE = "#e8e5df";
  const DARK = "#202020";

  const W = 9;

  const LEVELS = [
    { name: "easy", height: 6, fill: 0.45 },
    { name: "medium", height: 9, fill: 0.5 },
    { name: "difficult", height: 12, fill: 0.55 }
  ];

  let level = 0;


  // Optional timed mode; enabled by default to preserve the original challenge.
  let timerEnabled = true;
const FONT = '"Bauhaus 93", "Arial Black", Impact, sans-serif';
  const BODY_FONT = '"Times New Roman", Times, serif';

  const canvas = document.createElement("canvas");
  canvas.id = "splotches-canvas";
  canvas.tabIndex = 0;
  canvas.style.cssText = `
    display:block;
    width:100%;
    height:100%;
    min-height:220px;
    background:${BG};
    outline:none;
    cursor:crosshair;
    touch-action:manipulation;
    -webkit-tap-highlight-color:transparent;
  `;
  container.appendChild(canvas);

  const ctx = canvas.getContext("2d");

  const exitButton = document.createElement("button");
  exitButton.type = "button";
  exitButton.textContent = "exit ×";
  exitButton.style.cssText = `
    display:none;
    position:fixed;
    top:16px;
    right:16px;
    z-index:2147483647;
    padding:10px 16px;
    border:1px solid ${RED};
    background:${DARK};
    color:${BG};
    font:15px ${FONT};
    letter-spacing:1px;
    cursor:pointer;
    box-shadow:4px 4px 0 ${RED};
  `;
  document.body.appendChild(exitButton);

  // invisible probe used to read safe-area insets (notches, home bar)
  const probe = document.createElement("div");
  probe.style.cssText = `
    position:fixed;left:0;top:0;width:0;height:0;
    visibility:hidden;pointer-events:none;
    padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px)
            env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);
  `;
  document.body.appendChild(probe);

  function insets() {
    const cs = getComputedStyle(probe);
    return {
      t: parseFloat(cs.paddingTop) || 0,
      r: parseFloat(cs.paddingRight) || 0,
      b: parseFloat(cs.paddingBottom) || 0,
      l: parseFloat(cs.paddingLeft) || 0
    };
  }

  let width = 1;
  let height = 1;
  let full = false;
  let savedStyle = "";
  let savedOverflow = "";

  // touch ui is on for coarse-pointer devices, and flips with last input used
  let touchUI = !!(
    window.matchMedia && window.matchMedia("(pointer: coarse)").matches
  );

  let buttons = [];
  let menuHits = [];
  let held = null;

  let mode = "ready";
  let stage = 1;
  let score = 0;
  let stageScore = 0;

  let blocks = new Map();
  let food = new Map();

  let player, facing, floor, top, history, camY;

  const rand = n => Math.floor(Math.random() * n);
  const wrap = x => (x + W) % W;
  const key = (x, y) => wrap(x) + "," + y;
  const solid = (x, y) => blocks.has(key(x, y));

  const reducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const buzz = ms => {
    try {
      if (navigator.vibrate && !muted) navigator.vibrate(ms);
    } catch (_) {}
  };

  // ---------- tower generation ----------

  let initial = null;
  let solving = false;

  function randomTower(height, fill) {
    floor = 0;
    blocks = new Map();
    food = new Map();

    for (let x = 0; x < W; x++) {
      blocks.set(key(x, 0), FG);
    }

    for (let y = 1; y <= height; y++) {
      for (let x = 0; x < W; x++) {
        if (
          [-1, 0, 1].some(d => solid(x + d, y - 1)) &&
          Math.random() < fill
        ) {
          blocks.set(key(x, y), FG);
        }
      }
    }

    top = height;
    player = { x: rand(W), y: 1 };
    blocks.delete(key(player.x, 1));

    facing = 1;
    score = stageScore;
    history = [];

    settle();
  }

  function solvable(moves, limit) {
    const start = snapshot();
    const queues = [[start]];
    const seen = new Set();

    let found = false;
    let count = 0;

    solving = true;

    while (!found && count < limit) {
      let h = queues.length - 1;

      while (h >= 0 && !(queues[h] && queues[h].length)) h--;
      if (h < 0) break;

      const state = queues[h].pop();

      for (const [move, d] of moves) {
        restore(state);
        move(d);

        if (player.y > top) {
          found = true;
          break;
        }

        const id =
          player.x + ":" +
          player.y + ":" +
          [...blocks.keys()].sort().join(";");

        if (seen.has(id)) continue;

        seen.add(id);
        count++;

        (queues[player.y] || (queues[player.y] = [])).push(snapshot());
      }
    }

    restore(start);
    history = [];
    solving = false;

    return found;
  }

  let genToken = 0;
  let genAttempts = 0;

  // generates a tower in small slices so the loading screen keeps animating.
  // `after` is the mode to enter once the tower is ready.
  function buildStage(after = "playing") {
    const token = ++genToken;
    const { height, fill } = LEVELS[level];
    let h = height + Math.min(4, stage - 1);
    const started = performance.now();

    genAttempts = 0;
    mode = "loading";
resetRubble();

    const attempt = () => {
      if (token !== genToken) return;

      genAttempts++;
      randomTower(h, fill);

      const walkOnly = [[step, -1], [step, 1]];
      const everything = [
        [walk, -1],
        [walk, 1],
        [shove, -1],
        [shove, 1]
      ];

      const ok =
        !solvable(walkOnly, 500) &&
        solvable(everything, 2500);

      if (!ok) {
        if (genAttempts % 30 === 0 && h > 4) h--;
        setTimeout(attempt, 0);
        return;
      }

      for (let y = 2; y <= top; y += 2) {
        const x = rand(W);
        if (!solid(x, y) && solid(x, y - 1)) {
          food.set(key(x, y), RED);
        }
      }

      camY = 0;
      initial = snapshot();

      // keep the loader up briefly so it never flashes
      const wait = Math.max(0, 450 - (performance.now() - started));

      setTimeout(() => {
        if (token === genToken) mode = after;
      }, wait);
    };

    // let the loading screen paint before the first attempt
    setTimeout(attempt, 30);
  }

  function restart() {
    restore(initial);
resetRubble();
    history = [];
    mode = "playing";
  }

  function goTo(x, y) {
    player = { x: wrap(x), y };

    if (food.delete(key(player.x, player.y))) {
      score += 10 * stage;
      sfx("collect");
    }
  }

  function settle() {
    const order = [...blocks.keys()]
      .map(k => k.split(",").map(Number))
      .sort((a, b) => a[1] - b[1]);

    for (const [x, start] of order) {
      let y = start;

      while (
        y > floor &&
        ![-1, 0, 1].some(d => solid(x + d, y - 1)) &&
        !(player.x === x && player.y === y - 1)
      ) {
        blocks.set(key(x, y - 1), blocks.get(key(x, y)));
        blocks.delete(key(x, y));
        y--;
      }
    }
  }

  function fall() {
    while (!solid(player.x, player.y - 1)) {
      if (player.y - 1 < floor) {
        blocks.set(key(player.x, floor), FG);
        player.y = floor + 1;
        blocks.delete(key(player.x, player.y));
        break;
      }

      goTo(player.x, player.y - 1);
    }

    if (player.y > top && !solving) {
      score += 100 * stage;
      mode = "clear";
submitScore();
      sfx("clear");
    }
  }

  const snapshot = () => ({
    blocks: new Map(blocks),
    food: new Map(food),
    player: { ...player },
    score,
    facing
  });

  function commit(before) {
    history.push(before);
    if (history.length > 100) history.shift();

    settle();
    fall();
  }

  function step(d) {
    const before = snapshot();
    facing = d;

    const { x, y } = player;

    if (!solid(x + d, y)) {
      goTo(x + d, y);
    } else if (
      !solid(x + d, y + 1) &&
      !solid(x, y + 1)
    ) {
      goTo(x + d, y + 1);
    } else {
      return false;
    }

    sfx("step");
    commit(before);

    return true;
  }

  function walk(d) {
    if (!step(d)) shove(d);
  }

  function shove(d) {
    const before = snapshot();
    const { x, y } = player;

    facing = d;

    if (solid(x + d, y)) {
      let n = 1;

      while (n < W && solid(x + d * (n + 1), y)) n++;
      if (n >= W - 1) return;

      for (let i = n; i >= 1; i--) {
        const from = key(x + d * i, y);

        blocks.set(
          key(x + d * (i + 1), y),
          blocks.get(from)
        );

        blocks.delete(from);
      }
    } else if (solid(x - d, y)) {
      blocks.set(key(x, y), blocks.get(key(x - d, y)));
      blocks.delete(key(x - d, y));

      facing = -d;
      goTo(x + d, y);
    } else {
      return;
    }

    sfx("push");
    commit(before);
  }

  function restore(state) {
    blocks = new Map(state.blocks);
    food = new Map(state.food);
    player = { ...state.player };
    score = state.score;
    facing = state.facing;
  }

  function undo() {
    const last = history.pop();
    if (!last) return;

    sfx("undo");
    restore(last);
  }

  // ---------- shared commands (keyboard + touch) ----------

  function setLevel(i) {
    level = i;
    stage = 1;
    score = 0;
    stageScore = 0;

    buildStage("ready");
  }

  function nextStage() {
    stage++;
    stageScore = score;
    buildStage();
  }

  function doEnter() {
    if (mode === "ready") mode = "playing";
    else if (mode === "clear") nextStage();
else if (mode === "crushed") restart();
    else if (mode === "over") setLevel(level);
  }

  function doPause() {
    if (mode === "paused") mode = "playing";
    else if (mode === "playing") mode = "paused";
  }

  function doMove(d, push) {
    if (mode === "ready") mode = "playing";
    if (mode !== "playing") return;

    push ? shove(d) : walk(d);
  }

  // ---------- drawing primitives ----------

  

  function text(
    str,
    x,
    y,
    size,
    align = "center",
    color = FG,
    font = FONT
  ) {
    ctx.fillStyle = color;
    ctx.font = `${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(str, x, y);
  }

  // shrink a font size until the string fits maxW
  function fit(str, size, maxW, font = BODY_FONT) {
    ctx.font = `${size}px ${font}`;

    while (size > 8 && ctx.measureText(str).width > maxW) {
      size--;
      ctx.font = `${size}px ${font}`;
    }

    return size;
  }

  function line(x1, y1, x2, y2, color = GRID, weight = 1) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  }

  // ---------- website preview ----------
  // idle screen: the same flat black blocks, red markers, grid, objective
  // line and player as the game. the tower builds up as the page scrolls.

  const clamp01 = v => Math.max(0, Math.min(1, v));
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  let scrollP = 0;

  function drawCubes(time) {
    const still = reducedMotion();

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    const s = Math.max(
      14,
      Math.min(36, Math.floor(Math.min(width, height * 1.6) / 16))
    );

    const cols = Math.ceil(width / s) + 1;
    const rows = Math.ceil(height / s) + 1;

    // grid, anchored to the bottom edge like the board floor
    for (let x = 0; x <= width; x += s) {
      line(x, 0, x, height, GRID, 0.7);
    }

    for (let y = height; y >= 0; y -= s) {
      line(0, y, width, y, GRID, 0.7);
    }

    // scroll progress: 0 as the canvas enters the viewport, 1 once mostly visible
    const r = canvas.getBoundingClientRect();
    const target = still
      ? 1
      : clamp01(
          ((window.innerHeight - r.top) / (window.innerHeight + r.height)) * 1.7
        );

    scrollP += (target - scrollP) * (still ? 1 : 0.12);

    // stepped terraces; every block sits on the one below, as in the game
    const maxRows = Math.max(3, rows - 4);
    const colHeight = c =>
      Math.min(maxRows, 1 + ((c * 7 + (c >> 1) * 3) % 5));

    let tallest = 1;
    for (let c = 0; c < cols; c++) tallest = Math.max(tallest, colHeight(c));

    const built = c => {
      const local = clamp01(scrollP * 1.5 - ((c * 7) % 9) / 12);
      return Math.round(colHeight(c) * easeOut(local));
    };

    const rowY = y => height - (y + 1) * s;

    // objective line
    const goalRows = Math.min(rows - 1, tallest + 3);
    const goalY = height - goalRows * s;

    ctx.fillStyle = RED;
    ctx.fillRect(0, goalY, width, 4);

    for (let c = 0; c < cols; c++) {
      ctx.fillRect(c * s + 3, goalY - 3, s - 6, 3);
    }

    // blocks
    const mark = Math.max(2, s * 0.13);

    for (let c = 0; c < cols; c++) {
      const n = built(c);

      for (let y = 0; y < n; y++) {
        const bx = c * s;
        const by = rowY(y);

        ctx.fillStyle = FG;
        ctx.fillRect(bx, by, s, s);

        ctx.strokeStyle = BG;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, s, s);

        ctx.fillStyle = RED;
        ctx.fillRect(bx + s * 0.14, by + s * 0.14, mark, mark);
      }
    }

    const done = scrollP > 0.9;

    // collectibles on top of some columns
    if (done) {
      const pulse = still ? 0 : Math.sin(time / 180) * 2;

      for (let c = 2; c < cols; c += 6) {
        const size = s * 0.36 + pulse;

        ctx.fillStyle = RED;
        ctx.fillRect(
          c * s + s * 0.32 - pulse / 2,
          rowY(colHeight(c)) + s * 0.32 - pulse / 2,
          size,
          size
        );
      }
    }

    // player, stepping across the terraces
    if (done) {
      const pc = still ? 3 : Math.floor(time / 520) % Math.max(1, cols - 1);
      const px = pc * s;
      const py = rowY(built(pc));

      ctx.fillStyle = RED;
      ctx.fillRect(px + s * 0.3, py + s * 0.4, s * 0.4, s * 0.55);

      ctx.beginPath();
      ctx.arc(px + s / 2, py + s * 0.25, s * 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = RED;
      ctx.lineWidth = still ? 2 : 2.5 + Math.sin(time / 200) * 0.8;
      ctx.strokeRect(px + 1, py + 1, s - 2, s - 2);

      if (s >= 20) {
        ctx.fillStyle = RED;
        ctx.fillRect(px + s / 2 - 16, py - 20, 32, 15);
        text("you", px + s / 2, py - 8, 10, "center", BG);
      }
    }

    drawTitle();
// corner marks
    ctx.fillStyle = RED;

    for (let i = 0; i < 3; i++) {
      ctx.fillRect(width - 24 - i * 12, 12, 5, 5);
    }

    ctx.fillStyle = FG;
    ctx.fillRect(12, 12, 22, 2);

    if (touchUI) {
      text("tap three times to play", width - 12, height - 8, 10, "right", FG, BODY_FONT);
    }
  }

  // ---------- touch layout ----------

  // returns board geometry plus the on-screen buttons for this frame
  function layout() {
    const ins = insets();
    const out = { s: 8, left: 0, topY: 70, compact: false, land: false, ins, buttons: [] };

    if (!touchUI) {
      out.s = Math.max(
        8,
        Math.floor(Math.min(width / (W + 1), (height - 130) / 13))
      );
      out.left = Math.floor((width - out.s * W) / 2);
      return out;
    }

    const land = width > height * 1.15;
    const mkMove = (id, x, y, w, h, glyph, caption, repeat) => ({
      id, x, y, w, h, glyph, caption, repeat: !!repeat
    });
    const mkUtil = (id, x, y, w, h, label, dim) => ({
      id, x, y, w, h, label, dim: !!dim
    });

    const pauseLabel = mode === "paused" ? "resume" : "pause";
    const soundLabel = muted ? "muted" : "sound";
    const noHistory = !history || history.length === 0;

    // dynamic captions that explain what each move will do
    const walkCap = d => {
      if (!player) return "walk";
      const { x, y } = player;
      if (!solid(x + d, y)) return "walk";
      if (!solid(x + d, y + 1) && !solid(x, y + 1)) return "climb";
      return "push";
    };

    const pushCap = d => {
      if (!player) return "push";
      const { x, y } = player;
      if (solid(x + d, y)) return "push";
      if (solid(x - d, y)) return "pull";
      return "—";
    };

    if (land) {
      out.land = true;
      out.compact = true;
      out.topY = ins.t + 34;

      const sideW = Math.round(Math.min(190, Math.max(100, width * 0.2)));

      out.s = Math.max(
        8,
        Math.floor(
          Math.min(
            (width - 2 * sideW - 16) / W,
            (height - out.topY - 10 - ins.b) / 13
          )
        )
      );

      out.left = Math.floor((width - out.s * W) / 2);

      const pw = sideW - 12;
      const gap = 6;

      // left panel: 2 x 2 movement pad, anchored to the bottom
      const lx = ins.l + 8;
      const bw2 = (pw - gap) / 2;
      const bh2 = Math.max(
        44,
        Math.min(76, (height - out.topY - ins.b - 120 - gap) / 2)
      );
      const y2 = height - ins.b - 8 - bh2;
      const y1 = y2 - gap - bh2;

      out.buttons.push(
        mkMove("pl", lx, y1, bw2, bh2, "«", pushCap(-1), true),
        mkMove("pr", lx + bw2 + gap, y1, bw2, bh2, "»", pushCap(1), true),
        mkMove("wl", lx, y2, bw2, bh2, "←", walkCap(-1), true),
        mkMove("wr", lx + bw2 + gap, y2, bw2, bh2, "→", walkCap(1), true)
      );

      out.statsX = lx + 4;
      out.statsY = out.topY + 14;
      out.statsW = pw;

      // right panel: 2 x 3 utility grid, anchored to the bottom
      const rx = width - ins.r - 8 - pw;
      const uh = Math.max(
        36,
        Math.min(48, (height - out.topY - ins.b - 24) / 4 - gap)
      );
      const labels = [
        ["undo", "undo", noHistory],
        ["restart", "restart"],
        ["new", "new"],
        ["pause", pauseLabel],
        ["sound", soundLabel],
        ["scores", "scores"],
        ["exit", "exit"]
      ];

      labels.forEach(([id, label, dim], i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const y =
          height - ins.b - 8 - (4 - row) * uh - (3 - row) * gap;

        out.buttons.push(
          mkUtil(id, rx + col * (bw2 + gap), y, bw2, uh, label, dim)
        );
      });

      return out;
    }

    // portrait
    out.topY = ins.t + 70;

    const rowA = 72;
    const rowB = 40;
    const ctrlH = rowA + 8 + rowB + 10 + ins.b;

    out.s = Math.max(
      8,
      Math.floor(
        Math.min(width / (W + 1), (height - out.topY - ctrlH - 12) / 13)
      )
    );

    out.left = Math.floor((width - out.s * W) / 2);

    const x0 = ins.l + 8;
    const avail = width - ins.l - ins.r - 16;
    const gap = 8;

    const yB = height - ins.b - 10 - rowB;
    const yA = yB - 8 - rowA;
    const wA = (avail - gap * 3) / 4;

    out.buttons.push(
      mkMove("pl", x0, yA, wA, rowA, "«", pushCap(-1), true),
      mkMove("wl", x0 + (wA + gap), yA, wA, rowA, "←", walkCap(-1), true),
      mkMove("wr", x0 + (wA + gap) * 2, yA, wA, rowA, "→", walkCap(1), true),
      mkMove("pr", x0 + (wA + gap) * 3, yA, wA, rowA, "»", pushCap(1), true)
    );

    const g2 = 6;
    const wB = (avail - g2 * 6) / 7;
    const utils = [
      ["undo", "undo", noHistory],
      ["restart", "restart"],
      ["new", "new"],
      ["pause", pauseLabel],
      ["sound", soundLabel],
      ["scores", "scores"],
      ["exit", "exit"]
    ];

    utils.forEach(([id, label, dim], i) => {
      out.buttons.push(
        mkUtil(id, x0 + i * (wB + g2), yB, wB, rowB, label, dim)
      );
    });

    return out;
  }

  function drawButton(b) {
    const down = held && held.id === b.id;
    const o = down ? 3 : 0;

    if (!down) {
      ctx.fillStyle = RED;
      ctx.fillRect(b.x + 3, b.y + 3, b.w, b.h);
    }

    ctx.save();
    ctx.globalAlpha = b.dim ? 0.45 : 1;

    ctx.fillStyle = down ? RED_DARK : DARK;
    ctx.fillRect(b.x + o, b.y + o, b.w, b.h);

    ctx.strokeStyle = RED;
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x + o, b.y + o, b.w, b.h);

    const cx = b.x + o + b.w / 2;

    if (b.glyph) {
      const gs = Math.min(b.h * 0.5, b.w * 0.5);
      const cs = Math.max(9, Math.min(12, b.h * 0.17));

      text(b.glyph, cx, b.y + o + b.h * 0.58, gs, "center", BG, BODY_FONT);
      text(b.caption, cx, b.y + o + b.h - 7, cs, "center", RED_LIGHT, BODY_FONT);
    } else {
      const size = fit(b.label, Math.min(15, b.h * 0.4), b.w - 8);
      text(b.label, cx, b.y + o + b.h / 2 + size * 0.33, size, "center", BG, BODY_FONT);
    }

    ctx.restore();
  }

  // ---------- loading screen ----------
  // a miniature tower stacking itself, in the same flat blocks as the game

  const LOAD_HEIGHTS = [1, 3, 2, 4, 2, 5, 3, 4, 1];
  const LOAD_ORDER = (() => {
    const out = [];

    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < W; x++) {
        if (LOAD_HEIGHTS[x] > y) out.push([x, y]);
      }
    }

    return out;
  })();

  function drawLoader(time) {
    buttons = [];
    menuHits = [];

    const still = reducedMotion();
    const rowsN = 6;

    const s = Math.max(
      10,
      Math.min(28, Math.floor(Math.min(width / (W + 3), (height - 150) / (rowsN + 3))))
    );

    const bw = s * W;
    const bh = s * rowsN;
    const left = Math.floor((width - bw) / 2);
    const startY = Math.max(10, Math.floor((height - (bh + 110)) / 2));
    const topY = startY + 46;

    ctx.fillStyle = SURFACE;
    ctx.fillRect(left, topY, bw, bh);

    for (let x = 0; x <= W; x++) {
      line(left + x * s, topY, left + x * s, topY + bh, GRID, 0.7);
    }

    for (let y = 0; y <= rowsN; y++) {
      line(left, topY + y * s, left + bw, topY + y * s, GRID, 0.7);
    }

    // objective line
    ctx.fillStyle = RED;
    ctx.fillRect(left, topY, bw, 4);

    for (let x = 0; x < W; x++) {
      ctx.fillRect(left + x * s + 3, topY + 4, s - 6, 3);
    }

    // stacking blocks, restarting every cycle
    const len = LOAD_ORDER.length;
    const n = still
      ? len
      : Math.min(len, Math.floor(((time % 2600) / 2600) * (len + 6)));

    for (let i = 0; i < n; i++) {
      const [x, y] = LOAD_ORDER[i];
      const bx = left + x * s;
      const by = topY + bh - (y + 1) * s;
      const latest = i === n - 1 && !still;

      ctx.fillStyle = latest ? RED : FG;
      ctx.fillRect(bx, by, s, s);

      ctx.strokeStyle = BG;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, s, s);

      if (!latest) {
        ctx.fillStyle = RED;
        ctx.fillRect(
          bx + s * 0.14,
          by + s * 0.14,
          Math.max(2, s * 0.13),
          Math.max(2, s * 0.13)
        );
      }
    }

    ctx.strokeStyle = FG;
    ctx.lineWidth = 2;
    ctx.strokeRect(left, topY, bw, bh);

    // header, matching the game
    text("babel", left, startY + 28, 21, "left", RED);
    text(
      `${LEVELS[level].name} / stage ${stage}`,
      left + bw,
      startY + 28,
      12,
      "right",
      FG
    );
    line(left, startY + 36, left + bw, startY + 36, RED, 1);

    // status
    drawLoadRubble(time, left, topY, s);
    if (timerEnabled) {
      text("finish in " + LIMITS[level] + "s or blocks start falling", width / 2, topY + bh + 68, 11, "center", RED, BODY_FONT);
    } else {
          text("untimed mode / no falling blocks", width / 2, topY + bh + 68, 11, "center", RED, BODY_FONT);
    }
text("building tower", width / 2, topY + bh + 30, 14, "center", FG);
    text(
      `checking it can be solved / attempt ${Math.max(1, genAttempts)}`,
      width / 2,
      topY + bh + 50,
      Math.max(10, Math.min(11, bw / 22)),
      "center",
      FG,
      BODY_FONT
    );
  }

  // ---------- game interface ----------

  function drawGame(time) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    if (mode === "loading") return drawLoader(time);

    const L = layout();
    const { s, left, topY, compact } = L;
    buttons = L.buttons;
    menuHits = [];

    const bw = s * W;
    const bh = s * 13;

    camY += (
      Math.max(floor - 1, player.y - 5) - camY
    ) * (reducedMotion() ? 1 : 0.15);

    const sy = y => topY + bh - (y - camY + 1) * s;
view = { s, left, topY, bw, bh, sy, compact };

    ctx.fillStyle = SURFACE;
    ctx.fillRect(left, topY, bw, bh);

    ctx.strokeStyle = FG;
    ctx.lineWidth = 2;
    ctx.strokeRect(left, topY, bw, bh);

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, topY, bw, bh);
    ctx.clip();

    for (let x = 0; x <= W; x++) {
      line(
        left + x * s,
        topY,
        left + x * s,
        topY + bh,
        GRID,
        0.7
      );
    }

    for (let y = 0; y <= 13; y++) {
      line(
        left,
        topY + y * s,
        left + bw,
        topY + y * s,
        GRID,
        0.7
      );
    }

    // red objective line
    const goalY = sy(top + 1) + s - 4;

    ctx.fillStyle = RED;
    ctx.fillRect(left, goalY, bw, 4);

    for (let x = 0; x < W; x++) {
      ctx.fillRect(left + x * s + 3, goalY - 3, s - 6, 3);
    }

    // tower blocks
    for (const [k] of blocks) {
      const [x, y] = k.split(",").map(Number);

      const bx = left + x * s;
      const by = sy(y);

      ctx.fillStyle = FG;
      ctx.fillRect(bx, by, s, s);

      ctx.strokeStyle = BG;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, s, s);

      ctx.fillStyle = RED;
      ctx.fillRect(
        bx + s * 0.14,
        by + s * 0.14,
        Math.max(2, s * 0.13),
        Math.max(2, s * 0.13)
      );
    }

    // collectibles
    const pulse = reducedMotion()
      ? 0
      : Math.sin(time / 180) * 2;

    for (const [k] of food) {
      const [x, y] = k.split(",").map(Number);
      const size = s * 0.36 + pulse;

      ctx.fillStyle = RED;
      ctx.fillRect(
        left + x * s + s * 0.32 - pulse / 2,
        sy(y) + s * 0.32 - pulse / 2,
        size,
        size
      );
    }

    // directional indicators
    for (const d of [-1, 1]) {
      if (!solid(player.x + d, player.y)) continue;

      const bx = left + wrap(player.x + d) * s;
      const by = sy(player.y);

      ctx.fillStyle = SURFACE;
      ctx.fillRect(
        bx + s * 0.15,
        by + s * 0.15,
        s * 0.7,
        s * 0.7
      );

      text(
        d < 0 ? "←" : "→",
        bx + s / 2,
        by + s * 0.72,
        s * 0.6,
        "center",
        RED,
        BODY_FONT
      );
    }

    // player
    const px = left + player.x * s;
    const py = sy(player.y);

    ctx.fillStyle = RED;
    ctx.fillRect(
      px + s * 0.3,
      py + s * 0.4,
      s * 0.4,
      s * 0.55
    );

    ctx.beginPath();
    ctx.arc(
      px + s / 2,
      py + s * 0.25,
      s * 0.2,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.strokeStyle = RED;
    ctx.lineWidth = reducedMotion()
      ? 2
      : 2.5 + Math.sin(time / 200) * 0.8;

    ctx.strokeRect(
      px + 1,
      py + 1,
      s - 2,
      s - 2
    );

    // player label
    ctx.fillStyle = RED;
    ctx.fillRect(
      px + s / 2 - 22,
      py - 22,
      44,
      18
    );

    text(
      "you",
      px + s / 2,
      py - 8,
      12,
      "center",
      BG
    );

    ctx.restore();

    // ----- header -----
    const rows = `${Math.max(0, top + 1 - player.y)} rows to go`;

    if (compact) {
      // landscape phones: slim header, stats live in the left panel
      text("babel", left, topY - 12, 17, "left", RED);
      line(left, topY - 6, left + bw, topY - 6, RED, 1);

      const sx = L.statsX;
      const sw = L.statsW;
      const lines = [
        [`${LEVELS[level].name} / stage ${stage}`, FG],
        [`score ${score}`, RED],
        [rows, FG]
      ];

      lines.forEach(([str, color], i) => {
        const size = fit(str, 12, sw, FONT);
        text(str, sx, L.statsY + i * 18, size, "left", color);
      });
    } else {
      const hy = topY - 70;

      text("babel", left, hy + 30, 21, "left", RED);

      text(
        `${LEVELS[level].name} / stage ${stage}`,
        left,
        hy + 53,
        12,
        "left",
        FG
      );

      text(
        `score ${score}`,
        left + bw / 2,
        hy + 53,
        12,
        "center",
        RED
      );

      text(rows, left + bw, hy + 53, 12, "right", FG);

      line(left, hy + 60, left + bw, hy + 60, RED, 1);
    }

    // ----- controls -----
    if (touchUI) {
      for (const b of buttons) drawButton(b);
    } else {
      const does = (d, arrow) => {
        const { x, y } = player;

        if (!solid(x + d, y)) return `${arrow} walk`;

        if (
          !solid(x + d, y + 1) &&
          !solid(x, y + 1)
        ) {
          return `${arrow} climb / shift push`;
        }

        return `${arrow} push`;
      };

      const small = Math.min(14, width / 30);

      text(
        `${does(-1, "←")}     /     ${does(1, "→")}`,
        width / 2,
        topY + bh + 22,
        small,
        "center",
        FG,
        BODY_FONT
      );

      [
        "← → or a d: walk / climb / push   shift + ← →: push / pull",
        "z undo / r restart / n new tower / p pause",
        "m sound / l scores / esc exit"
      ].forEach((hint, i) => text(hint, width / 2, topY + bh + 35 + i * 12,
        Math.min(11, width / 40), "center", FG, BODY_FONT));
    }

    if (mode === "playing") return;

    // ----- modal states -----
    const cy = topY + bh / 2;
    const boxH = mode === "ready"
      ? (compact ? Math.min(180, bh - 12) : 180)
      : (compact ? Math.min(140, bh - 20) : 140);

    ctx.fillStyle = BG;
    ctx.fillRect(
      left + 10,
      cy - boxH / 2,
      bw - 20,
      boxH
    );

    ctx.strokeStyle = RED;
    ctx.lineWidth = 2;
    ctx.strokeRect(
      left + 10,
      cy - boxH / 2,
      bw - 20,
      boxH
    );

    const subtitles = touchUI
      ? {
          ready: ["babel", "reach the red line. tap to start."],
          paused: ["paused", "tap to continue."],
          clear: ["stage clear", "tap for the next tower."]
, crushed: ["crushed", "tap to retry this tower."], over: ["game over", "tap to play again."]
        }
      : {
          ready: ["babel", "reach the red line. press enter."],
          paused: ["paused", "press p to continue."],
          clear: ["stage clear", "press enter for the next tower."]
, crushed: ["crushed", "press enter to retry this tower."], over: ["game over", "press enter to play again."]
        };

    const [title, subtitle] = subtitles[mode];

    text(
      title,
      width / 2,
      cy - 8,
      Math.min(26, bw / 11),
      "center",
      RED
    );

    const subSize = fit(
      subtitle,
      Math.max(10, Math.min(12, bw / 19)),
      bw - 28
    );

    text(subtitle, width / 2, cy + 30, subSize, "center", FG, BODY_FONT);

    if (mode === "ready") {
      const cell = (bw - 20) / 3;
      const mSize = Math.max(10, Math.min(12, bw / 22));

      LEVELS.forEach((l, i) => {
        const cx = width / 2 + (i - 1) * cell;
        const label = touchUI
          ? (i === level ? `[${l.name}]` : l.name)
          : (i === level ? `[${i + 1} ${l.name}]` : `${i + 1} ${l.name}`);

        const size = fit(label, mSize, cell - 4);

        text(label, cx, cy + 58, size, "center", FG, BODY_FONT);

        menuHits.push({
          i,
          x: cx - cell / 2,
          y: cy + 58 - 26,
          w: cell,
          h: 38
        });
      });

      // Toggle the timer from the start screen (works with mouse and touch).
      const timerLabel = timerEnabled ? "timer: on" : "timer: off";
      text(timerLabel, width / 2, cy + 88, mSize, "center", RED, BODY_FONT);
      menuHits.push({
        action: "timer",
        x: width / 2 - bw / 2,
        y: cy + 66,
        w: bw,
        h: 32
      });
}
  }

  // ---------- sound ----------

  const SOUNDS = {
    step: [
      [300, 360, 0.06, 0, "triangle"]
    ],

    push: [
      [140, 80, 0.16, 0, "square"]
    ],

    build: [
      [220, 440, 0.1, 0, "square"]
    ],

    collect: [
      [660, 660, 0.08, 0, "sine"],
      [990, 990, 0.14, 0.08, "sine"]
    ],

    undo: [
      [500, 250, 0.14, 0, "triangle"]
    ],

    clear: [
      [523, 523, 0.12, 0, "triangle"],
      [659, 659, 0.12, 0.12, "triangle"],
      [784, 784, 0.12, 0.24, "triangle"],
      [1047, 1047, 0.35, 0.36, "triangle"]
    ]
  };

  let audio = null;
  let muted = false;

  function unlockAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;

    if (!audio) audio = new Audio();

    if (audio.state !== "running") audio.resume();
  }

  function sfx(name) {
    if (!audio || muted || solving || !SOUNDS[name]) return;

    for (const [from, to, length, delay, wave] of SOUNDS[name]) {
      const when = audio.currentTime + delay;

      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = wave;
      osc.frequency.setValueAtTime(from, when);
      osc.frequency.exponentialRampToValueAtTime(
        to,
        when + length
      );

      gain.gain.setValueAtTime(0.08, when);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        when + length
      );

      osc.connect(gain);
      gain.connect(audio.destination);

      osc.start(when);
      osc.stop(when + length);
    }
  }

  // ---------- page integration ----------

  function resize() {
    const rect = container.getBoundingClientRect();

    width = full
      ? window.innerWidth
      : Math.max(1, rect.width);

    height = full
      ? window.innerHeight
      : Math.max(220, rect.height);

    // pixel sizes avoid the mobile 100vh / address-bar mismatch
    if (full) {
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function enter() {
    full = true;

    savedStyle = canvas.style.cssText;
      savedOverflow = document.body.style.overflow;

    Object.assign(canvas.style, {
      position: "fixed",
      left: "0",
      top: "0",
      minHeight: "0",
      zIndex: "2147483646",
      cursor: "default",
      touchAction: "none",
      userSelect: "none",
      webkitUserSelect: "none",
      webkitTouchCallout: "none",
      overscrollBehavior: "none"
    });

    document.body.style.overflow = "hidden";

    resize();

    stage = 1;
    score = 0;
    stageScore = 0;

    buildStage("ready");

    unlockAudio();
    canvas.focus({ preventScroll: true });
  }

  function exit() {
    genToken++;
closeOverlay();
    stopHold();
    full = false;

    canvas.style.cssText = savedStyle;
    document.body.style.overflow = savedOverflow;

    exitButton.style.display = "none";

    resize();
  }

  // three-click / three-tap activation
  let clicks = 0;
  let clickTimer;

  canvas.addEventListener("click", () => {
    if (full) return;

    clearTimeout(clickTimer);

    if (++clicks >= 3) {
      clicks = 0;
      enter();
    } else {
      clickTimer = setTimeout(() => {
        clicks = 0;
      }, 800);
    }
  });

  exitButton.addEventListener("click", exit);

  // ---------- touch / pointer input ----------

  let holdDelay = 0;
  let holdRepeat = 0;

  function stopHold() {
    clearTimeout(holdDelay);
    clearInterval(holdRepeat);
    held = null;
  }

  function run(id) {
    switch (id) {
      case "wl": doMove(-1, false); break;
      case "wr": doMove(1, false); break;
      case "pl": doMove(-1, true); break;
      case "pr": doMove(1, true); break;
      case "undo": if (mode === "playing") undo(); break;
      case "restart": if (["playing", "paused", "crushed"].includes(mode)) restart(); break;
      case "new": if (mode === "playing") buildStage(); break;
      case "pause": doPause(); break;
      case "sound": muted = !muted; break;
      case "exit": stopHold(); setTimeout(exit, 350); break;
case "scores": openScores(); break;
    }
  }

  function press(b, pointerId) {
    stopHold();
    held = { id: b.id, pointerId };

    try {
      canvas.setPointerCapture(pointerId);
    } catch (_) {}

    run(b.id);
    buzz(8);

    // hold a movement button to repeat
    if (b.repeat) {
      holdDelay = setTimeout(() => {
        holdRepeat = setInterval(() => {
          if (!held || !full) return stopHold();
          run(b.id);
        }, 130);
      }, 320);
    }
  }

  const inside = (r, x, y) =>
    x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" || e.pointerType === "pen") {
      touchUI = true;
    }

    if (!full) return;

    e.preventDefault();
    unlockAudio();

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const b = buttons.find(r => inside(r, x, y));

    if (b) return press(b, e.pointerId);

    if (mode === "ready") {
      const m = menuHits.find(r => inside(r, x, y));

      if (m) {
        if (m.action === "timer") {
          timerEnabled = !timerEnabled;
          resetRubble();
        } else {
          setLevel(m.i);
        }
      } else doEnter();
    } else if (mode === "clear" || mode === "crushed" || mode === "over") {
      doEnter();
    } else if (mode === "paused") {
      doPause();
    }
  });

  const release = e => {
    if (full) unlockAudio();
    if (held && held.pointerId === e.pointerId) stopHold();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);

  // stop long-press menus while playing
  canvas.addEventListener("contextmenu", e => {
    if (full) e.preventDefault();
  });

  // auto-pause when the tab or app goes to the background
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && full) {
      stopHold();
      if (mode === "playing") mode = "paused";
    }
  });

  window.addEventListener("blur", stopHold);

  // ---------- keyboard controls ----------

  window.addEventListener("keydown", e => {
    if (!full || overlay) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();

    if (k === "escape") {
      e.preventDefault();
      return exit();
    }

    if (k === "m") {
      muted = !muted;
      return;
    }

    if (k === "l") return openScores();
if (mode === "loading") return;

    const d = {
      arrowleft: -1,
      a: -1,
      arrowright: 1,
      d: 1
    }[k];

    if (
      d === undefined &&
      ![
        "1", "2", "3", " ", "z", "p", "r", "n", "t",
        "enter", "arrowup", "arrowdown"
      ].includes(k)
    ) return;

    e.preventDefault();

    // a real keyboard is in use: show the desktop hints
    touchUI = false;

    if (mode === "ready" && k === "t") {
      timerEnabled = !timerEnabled;
      resetRubble();
      return;
    }

    if (mode === "ready" && ["1", "2", "3"].includes(k)) {
      setLevel(Number(k) - 1);
      return;
    }

    if (mode === "ready") {
      if (k === "enter" || d !== undefined) {
        mode = "playing";
      } else {
        return;
      }
    }

    if (mode === "over") { if (k === "enter") setLevel(level); return; }
    if (mode === "crushed") { if (k === "enter") restart(); return; }
if (mode === "clear") {
      if (k === "enter") nextStage();
    } else if (k === "p") {
      doPause();
    } else if (mode === "playing") {
      if (d !== undefined) {
        e.shiftKey ? shove(d) : walk(d);
      } else if (k === "z") {
        undo();
      } else if (k === "r") {
        restart();
      } else if (k === "n") {
        buildStage();
      }
    }
  });

  // ---------- title ----------
  function drawTitle() {
    const r = canvas.getBoundingClientRect();
    const span = Math.max(1, r.height * 0.7);
    const t = reducedMotion() ? 1
      : clamp01(Math.min((window.innerHeight - r.top) / span, r.bottom / span));
    const size = Math.min(110, width / 4.5, height / 3);
    ctx.save();
    ctx.font = size + "px " + FONT;
    let x = (width - ctx.measureText("babel").width) / 2;
    [..."babel"].forEach((c, i) => {
      const p = easeOut(clamp01(t * 1.8 - i * 0.18));
      const w = ctx.measureText(c).width;
      const y = height * 0.3 - (1 - p) * size;
      ctx.globalAlpha = p;
      text(c, x + 4, y + 4, size, "left", FG);
      text(c, x, y, size, "left", RED);
      x += w;
    });
    ctx.restore();
  }

  // ---------- falling blocks ----------
  const LIMITS = [60, 90, 120]; // seconds: easy, medium, difficult
  let view = null, elapsed = 0, lastTick = 0, piece = null, wait = 0;

  function resetRubble() { elapsed = 0; piece = null; wait = 0; }

  const rests = (x, y) => y <= floor + 1 || [-1, 0, 1].some(d => solid(x + d, y - 1));

  function spawn() {
    for (let i = 0; i < 30; i++) {
      const x = i < 1 && Math.random() < 0.5 ? player.x : rand(W);
      let y = top + 4;
      while (!rests(x, y)) y--;
      if (y <= top && !solid(x, y)) return { x, y: top + 4, warn: 1.2, step: 0 };
    }
    return null;
  }

  function tickRubble(now) {
    const dt = Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;
    if (!timerEnabled || mode !== "playing" || overlay) return;
    elapsed += dt;
    const over = elapsed - LIMITS[level];
    if (over < 0) return;
    if (!piece) {
      if ((wait -= dt) <= 0) piece = spawn();
      return;
    }
    const hit = y => wrap(player.x) === piece.x && player.y === y;
    if (piece.warn > 0) { piece.warn -= dt; return; }
    piece.step += dt;
    while (piece.step >= 0.11) {
      piece.step -= 0.11;
      if (hit(piece.y)) return crush();
      if (rests(piece.x, piece.y)) {
        blocks.set(key(piece.x, piece.y), FG);
        food.delete(key(piece.x, piece.y));
        history = []; // fallen blocks cannot be undone
        sfx("push");
        piece = null;
        wait = Math.max(1, 2.5 - over / 30);
        return;
      }
      if (hit(piece.y - 1)) return crush();
      piece.y--;
    }
  }

  function crush() { piece = null; mode = "crushed"; sfx("undo"); buzz(60); }

  function drawRubble(time) {
    if (!timerEnabled || !view || mode !== "playing") return;
    const { s, left, topY, bw, bh, sy, compact } = view;
    const remain = Math.ceil(LIMITS[level] - elapsed);
    text(remain > 0 ? remain + "s" : "falling!", left + bw, topY - (compact ? 12 : 40),
      16, "right", remain > 10 ? FG : RED);
    if (!piece) return;
    const x = left + piece.x * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, topY, bw, bh);
    ctx.clip();
    if (piece.warn > 0 && (reducedMotion() || Math.floor(time / 150) % 2)) {
      ctx.fillStyle = RED;
      ctx.fillRect(x + 2, topY + 6, s - 4, 6);
      text("!", x + s / 2, topY + 30, 18, "center", RED);
    } else if (piece.warn <= 0) {
      ctx.fillStyle = RED_DEEP;
      ctx.fillRect(x, sy(piece.y), s, s);
    }
    ctx.restore();
  }

  function drawLoadRubble(time, left, topY, s) {
    if (reducedMotion()) return;
    ctx.fillStyle = RED_DEEP;
    [1, 4, 7].forEach((c, i) => {
      const p = (time / 1100 + i / 3) % 1;
      ctx.fillRect(left + c * s, topY + p * s * 2, s, s);
    });
  }

  // ---------- global scoreboard ----------
  const SCORE_API = "https://babel-scores.nick-823.workers.dev/"; // paste your worker URL here
  let overlay = null;

  const store = (k, v) => {
    try {
      if (v !== undefined) localStorage.setItem(k, v);
      return localStorage.getItem(k);
    } catch (_) { return null; }
  };
  const newId = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
  const playerId = store("babel-id") || store("babel-id", newId()) || newId();

  function closeOverlay() { if (overlay) overlay.remove(); overlay = null; }

  function el(tag, txt, parent, css) {
    const n = document.createElement(tag);
    n.textContent = txt;
    n.style.cssText = css || "";
    parent.appendChild(n);
    return n;
  }

  function panel(title) {
    closeOverlay();
    stopHold();
    overlay = el("div", "", document.body, "cursor:auto;pointer-events:auto;position:fixed;inset:0;z-index:2147483647;overflow:auto;padding:max(24px,env(safe-area-inset-top)) 16px;background:" + BG + ";color:" + FG + ";font:16px " + BODY_FONT);
    const box = el("div", "", overlay, "max-width:420px;margin:auto");
    el("h2", title, box, "color:" + RED + ";font:28px " + FONT);
    overlay.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      closeOverlay();
    });
    return box;
  }

  const button = (label, box, fn) => {
    const b = el("button", label, box, "margin:12px 8px 0 0;padding:10px 16px;border:2px solid " + RED + ";background:" + DARK + ";color:" + BG + ";font:15px " + FONT);
    b.onclick = fn;
    return b;
  };

  async function openScores(note) {
    const box = panel("global scores");
    const status = el("p", typeof note === "string" ? note : "loading…", box);
    button("close", box, closeOverlay).focus();
    button("change name", box, () => askName());
    if (!SCORE_API) { status.textContent = "scoreboard not connected yet."; return; }
    try {
      const res = await fetch(SCORE_API);
      if (!res.ok) throw new Error();
      const rows = await res.json();
      if (typeof note !== "string") status.textContent = rows.length ? "" : "no scores yet.";
      const table = el("table", "", box, "width:100%;margin-top:12px;border-collapse:collapse;text-align:left");
      [["rank", "name", "country", "score"], ...rows.map((r, i) => [i + 1, r.name, r.country, r.score])]
        .forEach(cells => {
          const tr = el("tr", "", table, "border-bottom:1px solid " + GRID);
          cells.forEach(c => el("td", c, tr, "padding:6px 4px"));
        });
    } catch (_) { status.textContent = "couldn’t load scores. try again shortly."; }
  }

  function askName(message) {
    const box = panel("your name");
    el("p", message || "2–12 letters, numbers, spaces, - or _. it appears publicly with your country.", box);
    const input = el("input", "", box, "width:100%;box-sizing:border-box;padding:10px;font-size:18px");
    input.maxLength = 12;
    input.value = store("babel-name") || "";
    const save = () => {
      const name = input.value.trim();
      if (!/^[A-Za-z0-9 _-]{2,12}$/.test(name)) return askName("use 2–12 letters, numbers, spaces, - or _.");
      store("babel-name", name);
      send(name);
    };
    input.onkeydown = e => { if (e.key === "Enter") save(); };
    button("save", box, save);
    button("skip", box, () => mode === "over" ? openScores("score not saved.") : closeOverlay());
    input.focus();
  }

  async function send(name) {
    if (!SCORE_API || !score) return openScores();
    try {
      const res = await fetch(SCORE_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: playerId, name, score, stage })
      });
      if (res.status === 422) return askName("that name isn’t allowed. try another.");
      if (!res.ok) throw new Error();
      openScores("score saved.");
    } catch (_) { openScores("couldn’t save your score."); }
  }

  function submitScore() {
    if (!SCORE_API) return;
    const name = store("babel-name");
    if (name) send(name); else askName();
  }

// ---------- dead-end detection ----------
  const STUCK_LIMIT = 30000;
  let watched = "", watchId = 0;

  const stateId = () =>
    player.x + ":" + player.y + ":" + [...blocks.keys()].sort().join(";");

  function watchStuck() {
    if (mode !== "playing" || overlay) return;
    const id = genToken + "|" + stateId();
    if (id === watched) return;
    watched = id;

    const mine = ++watchId;
    const queue = [snapshot()];
    const seen = new Set([stateId()]);

    // search in short slices so the game stays responsive
    const slice = () => {
      if (mine !== watchId || !full) return;
      if (mode !== "playing" || overlay) { watched = ""; return; }

      const live = snapshot(), liveHistory = history;
      const until = performance.now() + 6;
      let found = false;
      solving = true;
      history = [];

      while (!found && queue.length && seen.size < STUCK_LIMIT && performance.now() < until) {
        const state = queue.pop();
        for (const [move, d] of [[walk, -1], [walk, 1], [shove, -1], [shove, 1]]) {
          restore(state);
          move(d);
          if (player.y > top) { found = true; break; }
          const next = stateId();
          if (!seen.has(next)) { seen.add(next); queue.push(snapshot()); }
        }
      }

      restore(live);
      history = liveHistory;
      solving = false;

      if (found || seen.size >= STUCK_LIMIT) return;
      if (queue.length) setTimeout(slice, 0);
      else askStuck();
    };
    setTimeout(slice, 0);
  }

  function askStuck() {
    const box = panel("no way up");
    el("p", "there is no route to the red line from here.", box);
    button("new tower", box, () => { closeOverlay(); buildStage(); }).focus();
    button("end game", box, endGame);
  }

  function endGame() {
    mode = "over";
    const name = store("babel-name");
    if (!SCORE_API || !score) openScores("game over.");
    else if (name) send(name);
    else askName();
  }

// ---------- animation ----------

  function frame(now) {
    if (full) {
      exitButton.style.display = touchUI ? "none" : "block";
      tickRubble(now); drawGame(now); drawRubble(now); watchStuck();
    } else {
      exitButton.style.display = "none";
      drawCubes(now);
    }

    requestAnimationFrame(frame);
  }

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (!full) resize();
    }).observe(container);
  }

  window.addEventListener("resize", resize);

  // orientation changes report their final size a beat late on mobile
  window.addEventListener("orientationchange", () => {
    resize();
    setTimeout(resize, 250);
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", resize);
  }

  resize();
  requestAnimationFrame(frame);
})();
