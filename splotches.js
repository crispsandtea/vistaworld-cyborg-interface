/*
  SPLOTCHES — BABEL
  Three clicks on the page view to play. Climb to the gold line.
    ← →  / A D      walk, climb one block, or push a block that is too tall to climb
    Shift + ← →     push the block ahead, or pull the block behind
    Z  undo    R  restart    N  new tower    P  pause    M  sound    Esc  exit
    1 / 2 / 3       Easy / Medium / Difficult (start screen)
  Blocks stay up if something is below them or diagonally below them.
  Every tower is random, and checked to need block moving. There is no game over.

    <div id="splotches-container" style="width:100%;height:500px"></div>
    <script src="splotches.js"></script>
*/
(() => {
  "use strict";

  const container = document.getElementById("splotches-container");
  if (!container) return console.error("Splotches: missing #splotches-container.");
  if (container.querySelector("#splotches-canvas")) return;

  const BG = "#666666", FG = "#f5f5f5";
  const W = 9; // tower width in blocks
  // Taller and denser towers are harder.
  const LEVELS = [
    { name: "Easy", height: 6, fill: 0.45 },
    { name: "Medium", height: 9, fill: 0.5 },
    { name: "Difficult", height: 12, fill: 0.55 }
  ];
  let level = 0;
  const FONT = '"Times New Roman", Times, serif';

  const canvas = document.createElement("canvas");
  canvas.id = "splotches-canvas";
  canvas.tabIndex = 0;
  canvas.style.cssText = `display:block;width:100%;height:100%;min-height:220px;background:${BG};outline:none;cursor:crosshair`;
  container.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const exitButton = document.createElement("button");
  exitButton.type = "button";
  exitButton.textContent = "EXIT ✕";
  exitButton.style.cssText = `display:none;position:fixed;top:14px;right:14px;z-index:2147483647;padding:10px 14px;border:3px solid ${BG};background:${FG};color:${BG};font:bold 13px ${FONT};cursor:pointer`;
  document.body.appendChild(exitButton);

  let width = 1, height = 1;
  let full = false, savedStyle = "", savedOverflow = "";

  let mode = "ready", stage = 1, score = 0, stageScore = 0;
  let blocks = new Map(), food = new Map();
  let player, facing, floor, top, history, camY;

  const rand = n => Math.floor(Math.random() * n);
  const wrap = x => (x + W) % W;
  const key = (x, y) => wrap(x) + "," + y;
  const solid = (x, y) => blocks.has(key(x, y));

  // ---------- tower ----------

  let initial = null, solving = false;

  // Random blocks, each resting on something below or diagonally below.
  function randomTower(height, fill) {
    floor = 0;
    blocks = new Map();
    food = new Map();
    for (let x = 0; x < W; x++) blocks.set(key(x, 0), FG);
    for (let y = 1; y <= height; y++) {
      for (let x = 0; x < W; x++) {
        if ([-1, 0, 1].some(d => solid(x + d, y - 1)) && Math.random() < fill) blocks.set(key(x, y), FG);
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

  // Tries real game moves, highest positions first. True if the top is reachable.
  function solvable(moves, limit) {
    const start = snapshot();
    const queues = [[start]];
    const seen = new Set();
    let found = false, count = 0;
    solving = true;
    while (!found && count < limit) {
      let h = queues.length - 1;
      while (h >= 0 && !(queues[h] && queues[h].length)) h--;
      if (h < 0) break;
      const state = queues[h].pop();
      for (const [move, d] of moves) {
        restore(state);
        move(d);
        if (player.y > top) { found = true; break; }
        const id = player.x + ":" + player.y + ":" + [...blocks.keys()].sort().join(";");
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

  function buildStage() {
    const { height, fill } = LEVELS[level];
    let h = height + Math.min(4, stage - 1);
    // Keep a tower only if walking alone fails and moving blocks succeeds.
    for (let attempt = 1; ; attempt++) {
      randomTower(h, fill);
      const walkOnly = [[step, -1], [step, 1]];
      const everything = [[walk, -1], [walk, 1], [shove, -1], [shove, 1]];
      if (!solvable(walkOnly, 500) && solvable(everything, 2500)) break;
      if (attempt % 30 === 0 && h > 4) h--;
    }
    for (let y = 2; y <= top; y += 2) {
      const x = rand(W);
      if (!solid(x, y) && solid(x, y - 1)) food.set(key(x, y), FG);
    }
    camY = 0;
    initial = snapshot();
    mode = "playing";
  }

  function restart() {
    restore(initial);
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

  // Unsupported blocks fall until something holds them.
  function settle() {
    // One bottom-up pass is enough: a block only depends on the row below it.
    const order = [...blocks.keys()]
      .map(k => k.split(",").map(Number))
      .sort((a, b) => a[1] - b[1]);
    for (const [x, start] of order) {
      let y = start;
      while (y > floor && ![-1, 0, 1].some(d => solid(x + d, y - 1)) &&
             !(player.x === x && player.y === y - 1)) {
        blocks.set(key(x, y - 1), blocks.get(key(x, y)));
        blocks.delete(key(x, y));
        y--;
      }
    }
  }

  function fall() {
    while (!solid(player.x, player.y - 1)) {
      if (player.y - 1 < floor) { // rescue: a new block catches you
        blocks.set(key(player.x, floor), FG);
        player.y = floor + 1;
        blocks.delete(key(player.x, player.y));
        break;
      }
      goTo(player.x, player.y - 1);
    }
    if (player.y > top) {
      score += 100 * stage;
      mode = "clear";
      sfx("clear");
    }
  }

  const snapshot = () => ({
    blocks: new Map(blocks), food: new Map(food), player: { ...player }, score, facing
  });

  function commit(before) {
    history.push(before);
    if (history.length > 100) history.shift();
    settle();
    fall();
  }

  // Walk or climb one block. Returns false if something too tall is in the way.
  function step(d) {
    const before = snapshot();
    facing = d;
    const { x, y } = player;
    if (!solid(x + d, y)) goTo(x + d, y);
    else if (!solid(x + d, y + 1) && !solid(x, y + 1)) goTo(x + d, y + 1);
    else return false;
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
    if (solid(x + d, y)) { // push a whole row of touching blocks
      let n = 1;
      while (n < W && solid(x + d * (n + 1), y)) n++;
      if (n >= W - 1) return;
      for (let i = n; i >= 1; i--) {
        const from = key(x + d * i, y);
        blocks.set(key(x + d * (i + 1), y), blocks.get(from));
        blocks.delete(from);
      }
      facing = d;
    } else if (solid(x - d, y)) { // pull the block behind
      blocks.set(key(x, y), blocks.get(key(x - d, y)));
      blocks.delete(key(x - d, y));
      facing = -d;
      goTo(x + d, y);
    } else return;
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

  // ---------- drawing ----------

  function square(x, y, w, h, color, line = 3) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = line;
    ctx.strokeStyle = BG;
    ctx.strokeRect(x, y, w, h);
  }

  function text(str, x, y, size, align = "center", color = FG) {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
  }

  // One small isometric cube: top, left and right faces in three reds.
  function cube(x, y, r) {
    const h = r * 0.866;
    const face = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([px, py]) => ctx.lineTo(x + px, y + py));
      ctx.closePath();
      ctx.fill();
    };
    face("#ff4a3d", [[0, -r], [h, -r / 2], [0, 0], [-h, -r / 2]]);
    face("#c91f17", [[-h, -r / 2], [0, 0], [0, r], [-h, r / 2]]);
    face("#8f120d", [[h, -r / 2], [0, 0], [0, r], [h, r / 2]]);
  }

  // The view on the website: flat grey with a flickering grid of red cubes.
  function drawCubes(time) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gap = 56;
    for (let row = 0; row * gap < height + gap; row++) {
      for (let col = 0; col * gap < width + gap; col++) {
        // each cube fades in and out on its own rhythm
        ctx.globalAlpha = still ? 1 : 0.75 + 0.25 * Math.sin(time / 180 + row * 2.3 + col * 4.1);
        cube(col * gap + gap / 2, row * gap + gap / 2, 11);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawGame(time) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    const s = Math.max(8, Math.floor(Math.min(width / (W + 1), (height - 130) / 13)));
    const bw = s * W, bh = s * 13;
    const left = Math.floor((width - bw) / 2), topY = 70;
    camY += (Math.max(floor - 1, player.y - 5) - camY) * 0.15;
    const sy = y => topY + bh - (y - camY + 1) * s;

    square(left, topY, bw, bh, BG, 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, topY, bw, bh);
    ctx.clip();

    // goal line
    for (let x = 0; x < W; x++) {
      ctx.fillStyle = FG;
      ctx.fillRect(left + x * s + 3, sy(top + 1) + s - 5, s - 6, 5);
    }

    for (const [k, color] of blocks) {
      const [x, y] = k.split(",").map(Number);
      square(left + x * s, sy(y), s, s, color, 4);
    }

    const pulse = Math.sin(time / 180) * 2;
    for (const [k, color] of food) {
      const [x, y] = k.split(",").map(Number);
      square(left + x * s + s * 0.3 - pulse / 2, sy(y) + s * 0.3 - pulse / 2,
        s * 0.4 + pulse, s * 0.4 + pulse, color, 2);
    }

    const px = left + player.x * s, py = sy(player.y);
    for (const d of [-1, 1]) { // arrows on the blocks beside you
      if (!solid(player.x + d, player.y)) continue;
      const bx = left + wrap(player.x + d) * s;
      square(bx + s * 0.15, py + s * 0.15, s * 0.7, s * 0.7, BG, 2);
      text(d < 0 ? "←" : "→", bx + s / 2, py + s * 0.72, s * 0.6);
    }

    // you: a white figure with a pulsing frame
    square(px + s * 0.3, py + s * 0.4, s * 0.4, s * 0.55, FG, 3);
    ctx.fillStyle = FG;
    ctx.beginPath();
    ctx.arc(px + s / 2, py + s * 0.25, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3 + Math.sin(time / 200);
    ctx.strokeStyle = FG;
    ctx.strokeRect(px + 1, py + 1, s - 2, s - 2);
    square(px + s / 2 - 24, py - 22, 48, 19, FG, 2);
    text("YOU", px + s / 2, py - 7, 15, "center", BG);
    ctx.restore();

    // what the arrows will do right now
    const does = (d, arrow) => {
      const { x, y } = player;
      if (!solid(x + d, y)) return `${arrow} walk`;
      if (!solid(x + d, y + 1) && !solid(x, y + 1)) return `${arrow} climb, Shift+${arrow} push`;
      return `${arrow} push`;
    };
    const small = Math.min(15, width / 30);
    text("BABEL", left, 30, 18, "left");
    text(`${LEVELS[level].name}   Stage ${stage}   Score ${score}`, left, 55, 14, "left");
    text(`${Math.max(0, top + 1 - player.y)} rows to go`, left + bw, 55, 14, "right");
    text(`${does(-1, "←")}   |   ${does(1, "→")}`, width / 2, topY + bh + 22, small);
    text("Z undo, R restart, N new tower, P pause, M sound", width / 2, topY + bh + 44, small);

    if (mode === "playing") return;
    const cy = topY + bh / 2;
    square(left + 10, cy - 70, bw - 20, 140, FG, 6);
    const [title, line] = {
      ready: ["BABEL", "Reach the gold line. Press Enter"],
      paused: ["PAUSED", "Press P to continue"],
      clear: ["STAGE CLEAR", "Enter for the next tower"]
    }[mode];
    text(title, width / 2, cy - 8, Math.min(26, bw / 11), "center", BG);
    text(line, width / 2, cy + 30, Math.min(15, bw / 18), "center", BG);
    if (mode === "ready") {
      const menu = LEVELS.map((l, i) => i === level ? `[${i + 1} ${l.name}]` : `${i + 1} ${l.name}`).join("   ");
      text(menu, width / 2, cy + 56, Math.min(14, bw / 22), "center", BG);
    }
  }

  // ---------- sound effects ----------

  // Each tone is [from Hz, to Hz, seconds, delay, wave].
  const SOUNDS = {
    step: [[300, 360, 0.06, 0, "triangle"]],
    push: [[140, 80, 0.16, 0, "square"]],
    build: [[220, 440, 0.1, 0, "square"]],
    collect: [[660, 660, 0.08, 0, "sine"], [990, 990, 0.14, 0.08, "sine"]],
    undo: [[500, 250, 0.14, 0, "triangle"]],
    clear: [[523, 523, 0.12, 0, "triangle"], [659, 659, 0.12, 0.12, "triangle"],
      [784, 784, 0.12, 0.24, "triangle"], [1047, 1047, 0.35, 0.36, "triangle"]]
  };
  let audio = null, muted = false;

  function unlockAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audio) audio = new Audio();
    audio.resume();
  }

  function sfx(name) {
    if (!audio || muted || solving) return;
    for (const [from, to, length, delay, wave] of SOUNDS[name]) {
      const when = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(from, when);
      osc.frequency.exponentialRampToValueAtTime(to, when + length);
      gain.gain.setValueAtTime(0.08, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + length);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(when);
      osc.stop(when + length);
    }
  }

  // ---------- page integration ----------

  function resize() {
    const rect = container.getBoundingClientRect();
    width = full ? window.innerWidth : Math.max(1, rect.width);
    height = full ? window.innerHeight : Math.max(220, rect.height);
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
      position: "fixed", left: "0", top: "0", width: "100vw", height: "100vh",
      minHeight: "0", zIndex: "2147483646", cursor: "default"
    });
    document.body.style.overflow = "hidden";
    exitButton.style.display = "block";
    resize();
    stage = 1;
    score = 0;
    stageScore = 0;
    buildStage();
    mode = "ready";
    unlockAudio();
    canvas.focus({ preventScroll: true });
  }

  function exit() {
    full = false;
    canvas.style.cssText = savedStyle;
    document.body.style.overflow = savedOverflow;
    exitButton.style.display = "none";
    resize();
  }

  let clicks = 0, clickTimer;
  canvas.addEventListener("click", () => {
    if (full) return;
    clearTimeout(clickTimer);
    if (++clicks >= 3) { clicks = 0; enter(); }
    else clickTimer = setTimeout(() => { clicks = 0; }, 800);
  });
  exitButton.addEventListener("click", exit);

  window.addEventListener("keydown", e => {
    if (!full) return;
    const k = e.key.toLowerCase();
    if (k === "escape") { e.preventDefault(); return exit(); }
    if (k === "m") {
      muted = !muted;
      return;
    }

    const d = { arrowleft: -1, a: -1, arrowright: 1, d: 1 }[k];
    if (d === undefined && !["1", "2", "3", " ", "z", "p", "r", "n", "enter", "arrowup", "arrowdown"].includes(k)) return;
    e.preventDefault();

    if (mode === "ready" && ["1", "2", "3"].includes(k)) {
      level = Number(k) - 1;
      stage = 1;
      score = 0;
      stageScore = 0;
      buildStage();
      mode = "ready";
      return;
    }

    if (mode === "ready") { if (k === "enter" || d) mode = "playing"; else return; }

    if (mode === "clear") {
      if (k === "enter") { stage++; stageScore = score; buildStage(); }
    } else if (k === "p") {
      mode = mode === "paused" ? "playing" : "paused";
    } else if (mode === "playing") {
      if (d) e.shiftKey ? shove(d) : walk(d);
      else if (k === "z") undo();
      else if (k === "r") restart();
      else if (k === "n") buildStage();
    }
  });

  let last = 0;
  function frame(now) {
    const dt = Math.min(now - last, 50);
    last = now;
    if (full) {
      drawGame(now);
    } else {
      drawCubes(now);
    }
    requestAnimationFrame(frame);
  }

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => { if (!full) resize(); }).observe(container);
  }
  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);
})();
