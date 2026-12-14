/*
  SPLOTCHES — BABEL
  Three clicks on the page view to play. Climb to the gold line.
    ← →  / A D      walk, climb one block, or push a block that is too tall to climb
    Shift + ← →     push the block ahead, or pull the block behind
    ↑ / W           build a block under your feet (always works)
    X / Space       place a block in front of you
    Z  undo    R  restart    P  pause    M  music    Esc  exit
    1 / 2 / 3       Easy / Medium / Difficult (start screen)
  Blocks stay up if something is below them or diagonally below them.
  There is no game over: a collapsing floor just lifts you up.

    <div id="splotches-container" style="width:100%;height:500px"></div>
    <script src="splotches.js"></script>
*/
(() => {
  "use strict";

  const container = document.getElementById("splotches-container");
  if (!container) return console.error("Splotches: missing #splotches-container.");
  if (container.querySelector("#splotches-canvas")) return;

  const C = {
    bg: "#2a2a2d", cell: "#343438", black: "#0d0d0d", white: "#f2f0e8",
    red: "#d9251d", yellow: "#f5cf0a", blue: "#1b469c"
  };
  const PRIMARY = [C.red, C.yellow, C.blue];
  const W = 9; // tower width in blocks
  // speed: ms per collapsing row (0 = never); gap: higher means fewer missing steps
  const LEVELS = [
    { name: "Easy", speed: 0, gap: 12 },
    { name: "Medium", speed: 12000, gap: 9 },
    { name: "Difficult", speed: 8000, gap: 7 }
  ];
  let level = 0;
  const FONT = '"Times New Roman", Times, serif';

  const canvas = document.createElement("canvas");
  canvas.id = "splotches-canvas";
  canvas.tabIndex = 0;
  canvas.style.cssText = `display:block;width:100%;height:100%;min-height:220px;background:#666666;outline:none;cursor:crosshair`;
  container.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const exitButton = document.createElement("button");
  exitButton.type = "button";
  exitButton.textContent = "EXIT ✕";
  exitButton.style.cssText = `display:none;position:fixed;top:14px;right:14px;z-index:2147483647;padding:10px 14px;border:3px solid ${C.black};background:${C.yellow};color:${C.black};font:bold 13px ${FONT};cursor:pointer`;
  document.body.appendChild(exitButton);

  let width = 1, height = 1;
  let full = false, savedStyle = "", savedOverflow = "";
  let art = [];

  let mode = "ready", stage = 1, score = 0, stageScore = 0;
  let blocks = new Map(), food = new Map();
  let player, facing, floor, top, collapseIn, started, history, camY;

  const rand = n => Math.floor(Math.random() * n);
  const wrap = x => (x + W) % W;
  const key = (x, y) => wrap(x) + "," + y;
  const solid = (x, y) => blocks.has(key(x, y));

  // ---------- tower ----------

  // A wrapping diagonal staircase with occasional missing steps,
  // plus loose blocks placed away from the route.
  function buildStage() {
    blocks = new Map();
    food = new Map();
    top = 16 + stage * 4;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const gapEvery = Math.max(3, LEVELS[level].gap - stage);
    let x = 4;

    for (let c = 0; c < W; c++) blocks.set(key(c, 0), C.white);

    for (let y = 1; y <= top; y++) {
      x = wrap(x + dir);
      const gap = y > 2 && y < top && y % gapEvery === 0;
      if (!gap) blocks.set(key(x, y), PRIMARY[y % 3]);
      if (!gap && y % 3 === 1) food.set(key(x, y + 1), PRIMARY[rand(3)]);

      for (let n = 0; n < 2; n++) {
        const lx = wrap(x + 4 + rand(2));
        const held = [-1, 0, 1].some(d => solid(lx + d, y - 1));
        if (held && Math.random() < 0.55) {
          blocks.set(key(lx, y), Math.random() < 0.7 ? C.white : PRIMARY[rand(3)]);
        }
      }
    }

    player = { x: 3 - (dir < 0 ? -2 : 0), y: 1 };
    blocks.delete(key(player.x, 1));
    facing = dir;
    floor = 0;
    camY = 0;
    history = [];
    started = false;
    collapseIn = 0;
    stageScore = score;
    mode = "playing";
  }

  function goTo(x, y) {
    player = { x: wrap(x), y };
    if (food.delete(key(player.x, player.y))) score += 10 * stage;
  }

  // Unsupported blocks fall until something holds them.
  function settle() {
    let moved = true;
    while (moved) {
      moved = false;
      const order = [...blocks.keys()]
        .map(k => k.split(",").map(Number))
        .sort((a, b) => a[1] - b[1]);
      for (const [x, y] of order) {
        if (y <= floor || [-1, 0, 1].some(d => solid(x + d, y - 1))) continue;
        if (player.x === x && player.y === y - 1) continue;
        const color = blocks.get(key(x, y));
        blocks.delete(key(x, y));
        blocks.set(key(x, y - 1), color);
        moved = true;
      }
    }
  }

  function fall() {
    while (!solid(player.x, player.y - 1)) {
      if (player.y - 1 < floor) { // rescue: a new block catches you
        blocks.set(key(player.x, floor), C.white);
        player.y = floor + 1;
        blocks.delete(key(player.x, player.y));
        break;
      }
      goTo(player.x, player.y - 1);
    }
    if (player.y > top) {
      score += 100 * stage;
      mode = "clear";
    }
  }

  const snapshot = () => ({
    blocks: new Map(blocks), food: new Map(food), player: { ...player }, score, facing
  });

  function commit(before) {
    started = true;
    history.push(before);
    if (history.length > 100) history.shift();
    settle();
    fall();
  }

  function walk(d) {
    const before = snapshot();
    facing = d;
    const { x, y } = player;
    if (!solid(x + d, y)) goTo(x + d, y);
    else if (!solid(x + d, y + 1) && !solid(x, y + 1)) goTo(x + d, y + 1);
    else return shove(d);
    commit(before);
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
    commit(before);
  }

  const canPlace = () => {
    const x = player.x + facing, y = player.y;
    return !solid(x, y) && [-1, 0, 1].some(d => solid(x + d, y - 1));
  };

  function stamp() {
    if (!canPlace()) return;
    const before = snapshot();
    blocks.set(key(player.x + facing, player.y), C.white);
    food.delete(key(player.x + facing, player.y));
    commit(before);
  }

  function buildUp() {
    const before = snapshot();
    const { x, y } = player;
    blocks.delete(key(x, y + 1));
    goTo(x, y + 1);
    blocks.set(key(x, y), C.white);
    commit(before);
  }

  function undo() {
    const s = history.pop();
    if (!s) return;
    ({ blocks, food, player, score, facing } = s);
    for (const k of blocks.keys()) if (+k.split(",")[1] < floor) blocks.delete(k);
    settle();
    fall();
  }

  function collapse() {
    for (const k of blocks.keys()) if (+k.split(",")[1] <= floor) blocks.delete(k);
    floor++;
    settle();
    fall();
  }

  // ---------- drawing ----------

  function square(x, y, w, h, color, line = 3) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = line;
    ctx.strokeStyle = C.black;
    ctx.strokeRect(x, y, w, h);
  }

  function text(str, x, y, size, align = "center", color = C.white) {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
  }

  // Recursive Mondrian subdivision, mostly grey with a few primaries.
  function compose(x, y, w, h, depth) {
    if (depth > 4 || (w < 110 && h < 110) || (depth > 2 && Math.random() < 0.25)) {
      const color = Math.random() < 0.28 ? PRIMARY[rand(3)]
        : Math.random() < 0.08 ? C.white : Math.random() < 0.5 ? C.bg : C.cell;
      art.push({ x, y, w, h, color });
      return;
    }
    const t = 0.3 + Math.random() * 0.4;
    if (w > h) {
      compose(x, y, w * t, h, depth + 1);
      compose(x + w * t, y, w * (1 - t), h, depth + 1);
    } else {
      compose(x, y, w, h * t, depth + 1);
      compose(x, y + h * t, w, h * (1 - t), depth + 1);
    }
  }

  // The view on the website: flat grey with flickering red scantron lines.
  function drawScantron(time) {
    ctx.fillStyle = "#666666";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = C.red;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const offset = still ? 0 : (time / 60) % 22;
    for (let y = -offset; y < height; y += 22) {
      ctx.globalAlpha = still ? 0.8 : 0.45 + Math.random() * 0.55;
      ctx.fillRect(0, y, width, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Mondrian backdrop behind the game board.
  function drawArt(time) {
    for (const r of art) square(r.x, r.y, r.w, r.h, r.color, 7);
    art.forEach((r, i) => { // little boogie-woogie squares running the lines
      if (i % 2) return;
      const p = (time / 6000 + i * 0.137) % 1;
      ctx.fillStyle = PRIMARY[i % 3];
      ctx.fillRect(r.x + p * r.w - 4, r.y - 4, 8, 8);
    });
  }

  function drawGame(time) {
    drawArt(0);
    ctx.fillStyle = "rgba(42,42,45,0.78)";
    ctx.fillRect(0, 0, width, height);

    const s = Math.max(8, Math.floor(Math.min(width / (W + 1), (height - 130) / 13)));
    const bw = s * W, bh = s * 13;
    const left = Math.floor((width - bw) / 2), topY = 70;
    camY += (Math.max(floor - 1, player.y - 5) - camY) * 0.15;
    const sy = y => topY + bh - (y - camY + 1) * s;

    square(left, topY, bw, bh, C.bg, 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, topY, bw, bh);
    ctx.clip();

    ctx.strokeStyle = C.cell;
    ctx.lineWidth = 1;
    for (let i = 1; i < W; i++) ctx.strokeRect(left + i * s, topY, 0, bh);

    // goal line
    for (let x = 0; x < W; x++) {
      ctx.fillStyle = x % 2 ? C.white : C.yellow;
      ctx.fillRect(left + x * s, sy(top + 1) + s - 5, s, 5);
    }

    for (const [k, color] of blocks) {
      const [x, y] = k.split(",").map(Number);
      const shaking = started && y === floor && collapseIn < 1000;
      const jitter = shaking ? Math.sin(time / 30 + x) * 2 : 0;
      square(left + x * s + jitter, sy(y), s, s, color, 4);
    }

    const pulse = Math.sin(time / 180) * 2;
    for (const [k, color] of food) {
      const [x, y] = k.split(",").map(Number);
      square(left + x * s + s * 0.3 - pulse / 2, sy(y) + s * 0.3 - pulse / 2,
        s * 0.4 + pulse, s * 0.4 + pulse, color, 2);
    }

    const px = left + player.x * s, py = sy(player.y);
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.white;
    if (canPlace()) { // where X will place a block
      const gx = left + wrap(player.x + facing) * s;
      ctx.strokeRect(gx + 4, py + 4, s - 8, s - 8);
      text("X", gx + s / 2, py + s * 0.65, s * 0.45);
    }
    ctx.setLineDash([]);
    for (const d of [-1, 1]) { // arrows on the blocks beside you
      if (!solid(player.x + d, player.y)) continue;
      const bx = left + wrap(player.x + d) * s;
      square(bx + s * 0.15, py + s * 0.15, s * 0.7, s * 0.7, C.black, 2);
      text(d < 0 ? "←" : "→", bx + s / 2, py + s * 0.72, s * 0.6);
    }

    // you: a white figure with a pulsing yellow frame
    square(px + s * 0.3, py + s * 0.4, s * 0.4, s * 0.55, C.white, 3);
    ctx.fillStyle = C.white;
    ctx.beginPath();
    ctx.arc(px + s / 2, py + s * 0.25, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 3 + Math.sin(time / 200);
    ctx.strokeStyle = C.yellow;
    ctx.strokeRect(px + 1, py + 1, s - 2, s - 2);
    square(px + s / 2 - 24, py - 22, 48, 19, C.yellow, 2);
    text("YOU", px + s / 2, py - 7, 15, "center", C.black);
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
    text("↑ build under you, X place, Z undo, P pause, M music", width / 2, topY + bh + 44, small);

    if (mode === "playing") return;
    const cy = topY + bh / 2;
    square(left + 10, cy - 70, bw - 20, 140, C.white, 6);
    const [title, line] = {
      ready: ["BABEL", "Reach the gold line. Press Enter"],
      paused: ["PAUSED", "Press P to continue"],
      clear: ["STAGE CLEAR", "Enter for the next tower"]
    }[mode];
    text(title, width / 2, cy - 8, Math.min(26, bw / 11), "center", C.black);
    text(line, width / 2, cy + 30, Math.min(15, bw / 18), "center", C.black);
    if (mode === "ready") {
      const menu = LEVELS.map((l, i) => i === level ? `[${i + 1} ${l.name}]` : `${i + 1} ${l.name}`).join("   ");
      text(menu, width / 2, cy + 56, Math.min(14, bw / 22), "center", C.red);
    }
  }

  // ---------- music ----------

  // J.S. Bach, Prelude in C major, BWV 846 (opening bars), as MIDI note numbers.
  const BARS = [
    [60, 64, 67, 72, 76], [60, 62, 69, 74, 77], [59, 62, 67, 74, 77],
    [60, 64, 67, 72, 76], [60, 64, 69, 76, 81], [60, 62, 66, 69, 74],
    [59, 62, 67, 74, 79], [59, 60, 64, 67, 72], [57, 60, 64, 67, 72],
    [50, 57, 62, 66, 72], [55, 59, 62, 67, 71]
  ];
  const ORDER = [0, 1, 2, 3, 4, 2, 3, 4]; // each half bar, played twice per bar
  const STEP = 0.21; // seconds per sixteenth note
  let audio = null, volume = null, muted = false, beat = 0, nextNote = 0;

  function startMusic() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audio) {
      audio = new Audio();
      volume = audio.createGain();
      volume.connect(audio.destination);
    }
    audio.resume();
    volume.gain.value = muted ? 0 : 0.12;
    beat = 0;
    nextNote = audio.currentTime + 0.1;
  }

  function playNote(midi, when, length, level) {
    const osc = audio.createOscillator();
    const env = audio.createGain();
    osc.type = "triangle";
    osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(level, when + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(env);
    env.connect(volume);
    osc.start(when);
    osc.stop(when + length);
  }

  // Queue notes slightly ahead of time so the rhythm stays even.
  function scheduleMusic() {
    if (!audio || mode === "paused") return;
    if (nextNote < audio.currentTime) nextNote = audio.currentTime + 0.05;
    while (nextNote < audio.currentTime + 0.2) {
      const bar = BARS[Math.floor(beat / 16) % BARS.length];
      const i = ORDER[beat % 8];
      playNote(bar[i], nextNote, i < 2 ? STEP * (8 - beat % 8) : STEP * 2.5, i < 2 ? 0.7 : 0.5);
      nextNote += STEP;
      beat++;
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
    art = [];
    compose(0, 0, width, height, 0);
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
    buildStage();
    mode = "ready";
    startMusic();
    canvas.focus({ preventScroll: true });
  }

  function exit() {
    full = false;
    if (audio) audio.suspend();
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
      if (volume) volume.gain.value = muted ? 0 : 0.12;
      return;
    }

    const d = { arrowleft: -1, a: -1, arrowright: 1, d: 1 }[k];
    if (d === undefined && !["1", "2", "3", "x", " ", "z", "p", "r", "enter", "w", "arrowup", "arrowdown"].includes(k)) return;
    e.preventDefault();

    if (mode === "ready" && ["1", "2", "3"].includes(k)) {
      level = Number(k) - 1;
      stage = 1;
      score = 0;
      buildStage();
      mode = "ready";
      return;
    }

    if (mode === "ready") { if (k === "enter" || d) mode = "playing"; else return; }

    if (mode === "clear") {
      if (k === "enter") { stage++; buildStage(); }
    } else if (k === "p") {
      mode = mode === "paused" ? "playing" : "paused";
    } else if (mode === "playing") {
      if (d) e.shiftKey ? shove(d) : walk(d);
      else if (k === "x" || k === " ") stamp();
      else if (k === "arrowup" || k === "w") buildUp();
      else if (k === "z") undo();
      else if (k === "r") { score = stageScore; buildStage(); }
    }
  });

  let last = 0;
  function frame(now) {
    const dt = Math.min(now - last, 50);
    last = now;
    if (full) {
      if (mode === "playing" && started && LEVELS[level].speed) {
        collapseIn = collapseIn > 0 ? collapseIn - dt : LEVELS[level].speed;
        if (collapseIn <= 0) collapse();
      }
      scheduleMusic();
      drawGame(now);
    } else {
      drawScantron(now);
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
