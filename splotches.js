
/*
  SPLOTCHES — BABEL
  COMPUTATIONAL MODERNISM / VERMILION EDITION

  Three clicks on the page view to play.
  ← → / A D       Walk, climb, or push
  Shift + ← →     Push or pull blocks
  Z                Undo
  R                Restart
  N                New tower
  P                Pause
  M                Sound
  Esc              Exit
  1 / 2 / 3        Difficulty

  Blocks remain supported by adjacent blocks.
  Every tower is generated randomly and checked for solvability.
  There is no game over.
*/
(() => {
  "use strict";

  const container = document.getElementById("splotches-container");
  if (!container) return console.error("Splotches: missing #splotches-container.");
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
    { name: "Easy", height: 6, fill: 0.45 },
    { name: "Medium", height: 9, fill: 0.5 },
    { name: "Difficult", height: 12, fill: 0.55 }
  ];

  let level = 0;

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
  `;
  container.appendChild(canvas);

  const ctx = canvas.getContext("2d");

  const exitButton = document.createElement("button");
  exitButton.type = "button";
  exitButton.textContent = "EXIT ×";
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

  let width = 1;
  let height = 1;
  let full = false;
  let savedStyle = "";
  let savedOverflow = "";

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

  function buildStage() {
    const { height, fill } = LEVELS[level];
    let h = height + Math.min(4, stage - 1);

    for (let attempt = 1; ; attempt++) {
      randomTower(h, fill);

      const walkOnly = [[step, -1], [step, 1]];
      const everything = [
        [walk, -1],
        [walk, 1],
        [shove, -1],
        [shove, 1]
      ];

      if (
        !solvable(walkOnly, 500) &&
        solvable(everything, 2500)
      ) break;

      if (attempt % 30 === 0 && h > 4) h--;
    }

    for (let y = 2; y <= top; y += 2) {
      const x = rand(W);
      if (!solid(x, y) && solid(x, y - 1)) {
        food.set(key(x, y), RED);
      }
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

    if (player.y > top) {
      score += 100 * stage;
      mode = "clear";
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

  // ---------- drawing primitives ----------

  function square(x, y, w, h, color, line = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);

    ctx.lineWidth = line;
    ctx.strokeStyle = GRID;
    ctx.strokeRect(x, y, w, h);
  }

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

  function line(x1, y1, x2, y2, color = GRID, weight = 1) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  }

  function cube(x, y, r, alpha = 1) {
    const h = r * 0.866;

    const face = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();

      points.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(x + px, y + py);
        else ctx.lineTo(x + px, y + py);
      });

      ctx.closePath();
      ctx.fill();
    };

    ctx.save();
    ctx.globalAlpha = alpha;

    face(RED_LIGHT, [
      [0, -r],
      [h, -r / 2],
      [0, 0],
      [-h, -r / 2]
    ]);

    face(RED, [
      [-h, -r / 2],
      [0, 0],
      [0, r],
      [-h, r / 2]
    ]);

    face(RED_DEEP, [
      [h, -r / 2],
      [0, 0],
      [0, r],
      [h, r / 2]
    ]);

    ctx.restore();
  }

  // ---------- website preview ----------

  function drawCubes(time) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    const still = reducedMotion();
    const gap = 48;

    // Fine architectural grid.
    ctx.strokeStyle = GRID;
    ctx.lineWidth = 0.65;

    for (let x = 0; x < width; x += gap) {
      line(x, 0, x, height, GRID, 0.65);
    }

    for (let y = 0; y < height; y += gap) {
      line(0, y, width, y, GRID, 0.65);
    }

    // Sparse red geometric interference.
    for (let row = 0; row * gap < height + gap; row++) {
      for (let col = 0; col * gap < width + gap; col++) {
        const seed = (row * 17 + col * 31) % 13;

        if (seed > 3) continue;

        const pulse = still
          ? 0.85
          : 0.45 + 0.4 * Math.sin(
              time / 700 + row * 2.3 + col * 4.1
            );

        cube(
          col * gap + gap / 2,
          row * gap + gap / 2,
          8 + (seed % 3),
          pulse
        );
      }
    }

    // Registration marks.
    ctx.fillStyle = RED;

    for (let i = 0; i < 3; i++) {
      const x = width - 24 - i * 12;
      ctx.fillRect(x, 12, 5, 5);
    }

    ctx.fillStyle = FG;
    ctx.fillRect(12, height - 12, 22, 2);
  }

  // ---------- game interface ----------

  function drawGame(time) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    const s = Math.max(
      8,
      Math.floor(Math.min(width / (W + 1), (height - 130) / 13))
    );

    const bw = s * W;
    const bh = s * 13;

    const left = Math.floor((width - bw) / 2);
    const topY = 70;

    camY += (
      Math.max(floor - 1, player.y - 5) - camY
    ) * (reducedMotion() ? 1 : 0.15);

    const sy = y => topY + bh - (y - camY + 1) * s;

    // Structural frame.
    ctx.fillStyle = SURFACE;
    ctx.fillRect(left, topY, bw, bh);

    ctx.strokeStyle = FG;
    ctx.lineWidth = 2;
    ctx.strokeRect(left, topY, bw, bh);

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, topY, bw, bh);
    ctx.clip();

    // Background construction grid.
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

    // Vermilion objective line.
    const goalY = sy(top + 1) + s - 4;

    ctx.fillStyle = RED;
    ctx.fillRect(left, goalY, bw, 4);

    for (let x = 0; x < W; x++) {
      ctx.fillRect(left + x * s + 3, goalY - 3, s - 6, 3);
    }

    // Tower blocks.
    for (const [k] of blocks) {
      const [x, y] = k.split(",").map(Number);

      const bx = left + x * s;
      const by = sy(y);

      ctx.fillStyle = FG;
      ctx.fillRect(bx, by, s, s);

      ctx.strokeStyle = BG;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, s, s);

      // Tiny vermilion registration mark.
      ctx.fillStyle = RED;
      ctx.fillRect(
        bx + s * 0.14,
        by + s * 0.14,
        Math.max(2, s * 0.13),
        Math.max(2, s * 0.13)
      );
    }

    // Collectibles.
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

    // Directional movement indicators.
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

    // Player character.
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

    // Player frame.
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

    // YOU label.
    ctx.fillStyle = RED;
    ctx.fillRect(
      px + s / 2 - 22,
      py - 22,
      44,
      18
    );

    text(
      "YOU",
      px + s / 2,
      py - 8,
      12,
      "center",
      BG
    );

    ctx.restore();

    // ---------- interface typography ----------

    const does = (d, arrow) => {
      const { x, y } = player;

      if (!solid(x + d, y)) return `${arrow} WALK`;

      if (
        !solid(x + d, y + 1) &&
        !solid(x, y + 1)
      ) {
        return `${arrow} CLIMB / SHIFT PUSH`;
      }

      return `${arrow} PUSH`;
    };

    const small = Math.min(14, width / 30);

    // Header.
    text("BABEL", left, 30, 21, "left", RED);

    text(
      `${LEVELS[level].name.toUpperCase()}  /  STAGE ${stage}`,
      left,
      53,
      12,
      "left",
      FG
    );

    text(
      `SCORE ${score}`,
      left + bw / 2,
      53,
      12,
      "center",
      RED
    );

    text(
      `${Math.max(0, top + 1 - player.y)} ROWS TO GO`,
      left + bw,
      53,
      12,
      "right",
      FG
    );

    line(left, 60, left + bw, 60, RED, 1);

    // Controls.
    text(
      `${does(-1, "←")}     /     ${does(1, "→")}`,
      width / 2,
      topY + bh + 22,
      small,
      "center",
      FG,
      BODY_FONT
    );

    text(
      "Z UNDO   /   R RESTART   /   N NEW TOWER   /   P PAUSE   /   M SOUND",
      width / 2,
      topY + bh + 44,
      Math.min(10, width / 43),
      "center",
      FG,
      BODY_FONT
    );

    // Bottom registration line.
    line(
      left,
      topY + bh + 58,
      left + bw,
      topY + bh + 58,
      GRID,
      1
    );

    // ---------- modal states ----------

    if (mode === "playing") return;

    const cy = topY + bh / 2;

    ctx.fillStyle = BG;
    ctx.fillRect(
      left + 10,
      cy - 70,
      bw - 20,
      140
    );

    ctx.strokeStyle = RED;
    ctx.lineWidth = 2;
    ctx.strokeRect(
      left + 10,
      cy - 70,
      bw - 20,
      140
    );

    const [title, subtitle] = {
      ready: ["BABEL", "REACH THE RED LINE. PRESS ENTER."],
      paused: ["PAUSED", "PRESS P TO CONTINUE."],
      clear: ["STAGE CLEAR", "PRESS ENTER FOR THE NEXT TOWER."]
    }[mode];

    text(
      title,
      width / 2,
      cy - 8,
      Math.min(26, bw / 11),
      "center",
      RED
    );

    text(
      subtitle,
      width / 2,
      cy + 30,
      Math.min(12, bw / 19),
      "center",
      FG,
      BODY_FONT
    );

    if (mode === "ready") {
      const menu = LEVELS.map((l, i) =>
        i === level
          ? `[${i + 1} ${l.name.toUpperCase()}]`
          : `${i + 1} ${l.name.toUpperCase()}`
      ).join("     ");

      text(
        menu,
        width / 2,
        cy + 56,
        Math.min(12, bw / 22),
        "center",
        FG,
        BODY_FONT
      );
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

    audio.resume();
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
      width: "100vw",
      height: "100vh",
      minHeight: "0",
      zIndex: "2147483646",
      cursor: "default"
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

  // Three-click activation.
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

  // ---------- keyboard controls ----------

  window.addEventListener("keydown", e => {
    if (!full) return;

    const k = e.key.toLowerCase();

    if (k === "escape") {
      e.preventDefault();
      return exit();
    }

    if (k === "m") {
      muted = !muted;
      return;
    }

    const d = {
      arrowleft: -1,
      a: -1,
      arrowright: 1,
      d: 1
    }[k];

    if (
      d === undefined &&
      ![
        "1", "2", "3", " ", "z", "p", "r", "n",
        "enter", "arrowup", "arrowdown"
      ].includes(k)
    ) return;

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

    if (mode === "ready") {
      if (k === "enter" || d !== undefined) {
        mode = "playing";
      } else {
        return;
      }
    }

    if (mode === "clear") {
      if (k === "enter") {
        stage++;
        stageScore = score;
        buildStage();
      }
    } else if (k === "p") {
      mode = mode === "paused" ? "playing" : "paused";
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

  // ---------- animation ----------

  function frame(now) {
    if (full) {
      drawGame(now);
    } else {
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

  resize();
  requestAnimationFrame(frame);
})();
