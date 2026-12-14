
/*
  SPLOTCHES — BROADWAY SNAKE
  A hidden Snake-game Easter egg for an existing website.

  Normal mode:
    Mondrian / Broadway Boogie Woogie-inspired animated artwork
    embedded inside #splotches-container.

  Easter egg:
    Click the artwork three times within 800ms to enter full-screen Snake.
    Arrow keys / WASD = move
    Space = pause
    Escape or the EXIT button = leave the game

  Add to your page:
    <div id="splotches-container" style="width:100%;height:500px"></div>
    <script src="splotches.js"></script>
*/

(() => {
  "use strict";

  const container = document.getElementById("splotches-container");

  if (!container) {
    console.error("Splotches: missing #splotches-container.");
    return;
  }

  if (container.querySelector("#splotches-canvas")) return;

  const canvas = document.createElement("canvas");
  canvas.id = "splotches-canvas";
  canvas.tabIndex = 0;

  Object.assign(canvas.style, {
    display: "block",
    width: "100%",
    height: "100%",
    minHeight: "220px",
    background: "#f7f4e9",
    outline: "none",
    cursor: "crosshair",
    touchAction: "none"
  });

  container.appendChild(canvas);

  const ctx = canvas.getContext("2d");

  const COLORS = {
    paper: "#f7f4e9",
    black: "#111111",
    red: "#e5231b",
    yellow: "#f4d600",
    blue: "#1746a2",
    white: "#ffffff"
  };

  const PRIMARY = [COLORS.red, COLORS.yellow, COLORS.blue];

  const CELL = 22;
  const GRID_LINE = "rgba(17,17,17,0.22)";

  let width = 1;
  let height = 1;
  let dpr = 1;
  let cols = 1;
  let rows = 1;

  let mode = "art";
  let isFullscreen = false;
  let previousCanvasStyle = null;
  let previousBodyOverflow = "";

  let blocks = [];
  let snake = [];
  let direction = { x: 1, y: 0 };
  let queuedDirection = { x: 1, y: 0 };
  let food = null;

  let score = 0;
  let bestScore = 0;
  let stepMs = 145;
  let accumulator = 0;
  let lastFrame = 0;
  let artTime = 0;

  let clickCount = 0;
  let clickTimer = null;

  const random = (min, max) => Math.random() * (max - min) + min;
  const pick = array => array[Math.floor(Math.random() * array.length)];
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  // Exit button
  const exitButton = document.createElement("button");
  exitButton.type = "button";
  exitButton.textContent = "EXIT ✕";

  Object.assign(exitButton.style, {
    display: "none",
    position: "fixed",
    top: "18px",
    right: "18px",
    zIndex: "2147483647",
    padding: "10px 14px",
    border: "2px solid #111",
    background: "#f4d600",
    color: "#111",
    font: "bold 13px \"Times New Roman\", Times, serif",
    cursor: "pointer"
  });

  document.body.appendChild(exitButton);

  // --------------------------------------------------
  // RESIZING
  // --------------------------------------------------

  function getDisplaySize() {
    if (isFullscreen) {
      return {
        width: window.innerWidth,
        height: window.innerHeight
      };
    }

    const rect = container.getBoundingClientRect();

    return {
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height)
    };
  }

  function resize() {
    const size = getDisplaySize();

    width = size.width;
    height = size.height;

    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cols = Math.max(8, Math.floor(width / CELL));
    rows = Math.max(7, Math.floor(height / CELL));

    if (mode === "art") {
      createArtwork();
    } else if (snake.length) {
      snake = snake.filter(
        p => p.x >= 0 && p.y >= 0 && p.x < cols && p.y < rows
      );

      if (snake.length < 2) {
        finishGame();
      } else if (food && (food.x >= cols || food.y >= rows)) {
        placeFood();
      }
    }
  }

  // --------------------------------------------------
  // AMBIENT MONDRIAN ARTWORK
  // --------------------------------------------------

  function makeBlock() {
    const w = Math.floor(random(2, 7));
    const h = Math.floor(random(2, 6));
    const base = pick(PRIMARY);

    const cells = [];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const edge =
          x === 0 || y === 0 || x === w - 1 || y === h - 1;

        if (Math.random() < (edge ? 0.58 : 0.76)) {
          cells.push({
            x,
            y,
            color: Math.random() < 0.22
              ? pick([...PRIMARY, COLORS.paper])
              : base
          });
        }
      }
    }

    for (let i = 0; i < 3; i++) {
      const horizontal = Math.random() < 0.5;
      const sx = Math.floor(random(0, w));
      const sy = Math.floor(random(0, h));
      const length = Math.floor(random(1, 4));
      const color = pick(PRIMARY);

      for (let j = 0; j < length; j++) {
        const x = sx + (horizontal ? j : 0);
        const y = sy + (horizontal ? 0 : j);

        if (x < w && y < h) {
          cells.push({ x, y, color });
        }
      }
    }

    return {
      x: Math.floor(random(0, Math.max(1, cols - w))) * CELL,
      y: Math.floor(random(0, Math.max(1, rows - h))) * CELL,
      cells,
      phase: random(0, Math.PI * 2),
      speed: random(0.12, 0.4),
      drift: random(0.5, 2.5),
      opacity: random(0.55, 0.95)
    };
  }

  function createArtwork() {
    blocks = [];

    const count = clamp(
      Math.floor((width * height) / 12500),
      16,
      100
    );

    for (let i = 0; i < count; i++) {
      blocks.push(makeBlock());
    }
  }

  function drawArtBackground() {
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 1;

    for (let x = 0; x <= width; x += CELL) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    for (let y = 0; y <= height; y += CELL) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  function drawArtwork(time) {
    drawArtBackground();

    for (const block of blocks) {
      const dx =
        Math.sin(time * block.speed + block.phase) * block.drift;

      const dy =
        Math.cos(time * block.speed * 0.7 + block.phase) * block.drift;

      ctx.save();
      ctx.globalAlpha = block.opacity;

      for (const cell of block.cells) {
        ctx.fillStyle = cell.color;

        ctx.fillRect(
          block.x + dx + cell.x * CELL + 2,
          block.y + dy + cell.y * CELL + 2,
          CELL - 4,
          CELL - 4
        );
      }

      ctx.restore();
    }
  }

  // --------------------------------------------------
  // SNAKE GAME
  // --------------------------------------------------

  function resetGame() {
    const cx = Math.floor(cols / 2);
    const cy = Math.floor(rows / 2);

    snake = [
      { x: cx, y: cy },
      { x: cx - 1, y: cy },
      { x: cx - 2, y: cy },
      { x: cx - 3, y: cy }
    ];

    direction = { x: 1, y: 0 };
    queuedDirection = { x: 1, y: 0 };

    score = 0;
    stepMs = 145;
    accumulator = 0;

    placeFood();
  }

  function placeFood() {
    const free = [];

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!snake.some(part => part.x === x && part.y === y)) {
          free.push({ x, y });
        }
      }
    }

    food = free.length
      ? { ...pick(free), color: pick(PRIMARY) }
      : null;
  }

  function startGame() {
    resetGame();
    mode = "playing";
    canvas.focus({ preventScroll: true });
  }

  function finishGame() {
    bestScore = Math.max(bestScore, score);
    mode = "over";
  }

  function setDirection(x, y) {
    const reverse =
      x === -direction.x && y === -direction.y;

    if (!reverse) {
      queuedDirection = { x, y };
    }
  }

  function updateGame() {
    if (mode !== "playing") return;

    direction = queuedDirection;

    const head = {
      x: snake[0].x + direction.x,
      y: snake[0].y + direction.y
    };

    const eating =
      food && head.x === food.x && head.y === food.y;

    const bodyToCheck = eating ? snake : snake.slice(0, -1);

    const hitWall =
      head.x < 0 ||
      head.y < 0 ||
      head.x >= cols ||
      head.y >= rows;

    const hitSelf = bodyToCheck.some(
      part => part.x === head.x && part.y === head.y
    );

    if (hitWall || hitSelf) {
      finishGame();
      return;
    }

    snake.unshift(head);

    if (eating) {
      score += 10;
      stepMs = Math.max(65, 145 - score * 0.65);
      placeFood();

      if (!food) finishGame();
    } else {
      snake.pop();
    }
  }

  // --------------------------------------------------
  // GAME DRAWING
  // --------------------------------------------------

  function drawGameBackground() {
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = COLORS.black;
    ctx.lineWidth = 2;

    for (let x = 0; x <= cols; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, rows * CELL);
      ctx.stroke();
    }

    for (let y = 0; y <= rows; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * CELL);
      ctx.lineTo(cols * CELL, y * CELL);
      ctx.stroke();
    }

    const accents = [
      {
        x: 1, y: 1, w: 2, h: 1,
        c: COLORS.yellow
      },
      {
        x: Math.max(1, cols - 3), y: 2, w: 1, h: 2,
        c: COLORS.blue
      },
      {
        x: 2, y: Math.max(1, rows - 2), w: 2, h: 1,
        c: COLORS.red
      }
    ];

    for (const a of accents) {
      ctx.fillStyle = a.c;

      ctx.fillRect(
        a.x * CELL + 3,
        a.y * CELL + 3,
        a.w * CELL - 6,
        a.h * CELL - 6
      );
    }
  }

  function drawFood(time) {
    if (!food) return;

    const pulse = Math.sin(time * 0.008) * 1.5;
    const x = food.x * CELL;
    const y = food.y * CELL;

    ctx.fillStyle = food.color;

    ctx.fillRect(
      x + 4 - pulse,
      y + 4 - pulse,
      CELL - 8 + pulse * 2,
      CELL - 8 + pulse * 2
    );

    ctx.strokeStyle = COLORS.black;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 4, y + 4, CELL - 8, CELL - 8);
  }

  function drawSnake() {
    for (let i = snake.length - 1; i >= 0; i--) {
      const part = snake[i];
      const x = part.x * CELL;
      const y = part.y * CELL;

      ctx.fillStyle = i === 0
        ? COLORS.black
        : PRIMARY[(i - 1) % PRIMARY.length];

      ctx.fillRect(
        x + 2,
        y + 2,
        CELL - 4,
        CELL - 4
      );

      if (i === 0) {
        ctx.fillStyle = COLORS.white;
        ctx.fillRect(x + 7, y + 7, 4, 4);
      }
    }
  }

  function drawHUD() {
    ctx.fillStyle = COLORS.black;
    ctx.font = "bold 14px \"Times New Roman\", Times, serif";
    ctx.textAlign = "left";
    ctx.fillText("BROADWAY SNAKE", 14, 22);

    ctx.textAlign = "right";
    ctx.fillText("SCORE " + score, width - 14, 22);
  }

  function drawGameOverlay() {
    if (mode === "playing") return;

    ctx.fillStyle = "rgba(247,244,233,0.90)";
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;

    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.black;

    if (mode === "paused") {
      ctx.font = "bold 26px \"Times New Roman\", Times, serif";
      ctx.fillText("PAUSED", cx, cy);

      ctx.font = "14px \"Times New Roman\", Times, serif";
      ctx.fillText("PRESS SPACE TO CONTINUE", cx, cy + 30);
    } else if (mode === "over") {
      ctx.font = "bold 26px \"Times New Roman\", Times, serif";
      ctx.fillText("CITY COLLAPSED", cx, cy - 25);

      ctx.font = "14px \"Times New Roman\", Times, serif";
      ctx.fillText(
        "SCORE " + score + " / BEST " + bestScore,
        cx,
        cy + 5
      );

      ctx.fillText(
        "PRESS ENTER TO PLAY AGAIN",
        cx,
        cy + 34
      );
    } else {
      ctx.font = "bold 26px \"Times New Roman\", Times, serif";
      ctx.fillText("BROADWAY SNAKE", cx, cy - 28);

      ctx.font = "14px \"Times New Roman\", Times, serif";
      ctx.fillText("COLLECT THE COLOURED BLOCKS", cx, cy + 2);
      ctx.fillText("ARROWS / WASD TO MOVE", cx, cy + 25);
      ctx.fillText("PRESS ENTER TO START", cx, cy + 52);
    }
  }

  function drawGame(time) {
    drawGameBackground();
    drawFood(time);
    drawSnake();
    drawHUD();
    drawGameOverlay();
  }

  // --------------------------------------------------
  // THREE-CLICK EASTER EGG
  // --------------------------------------------------

  function enterFullscreen() {
    if (isFullscreen) return;

    isFullscreen = true;

    previousCanvasStyle = canvas.getAttribute("style");
    previousBodyOverflow = document.body.style.overflow;

    Object.assign(canvas.style, {
      position: "fixed",
      inset: "0",
      width: "100vw",
      height: "100vh",
      minHeight: "0",
      zIndex: "2147483646",
      background: COLORS.paper,
      cursor: "default"
    });

    document.body.style.overflow = "hidden";
    exitButton.style.display = "block";

    resize();
    startGame();
  }

  function exitFullscreen() {
    if (!isFullscreen) return;

    isFullscreen = false;
    mode = "art";

    if (previousCanvasStyle === null) {
      canvas.removeAttribute("style");
    } else {
      canvas.setAttribute("style", previousCanvasStyle);
    }

    document.body.style.overflow = previousBodyOverflow;
    exitButton.style.display = "none";

    clearTimeout(clickTimer);
    clickCount = 0;

    resize();
  }

  function registerArtworkClick() {
    if (isFullscreen) return;

    clickCount++;
    clearTimeout(clickTimer);

    if (clickCount >= 3) {
      clickCount = 0;
      enterFullscreen();
    } else {
      clickTimer = setTimeout(() => {
        clickCount = 0;
      }, 800);
    }
  }

  canvas.addEventListener("click", () => {
    if (!isFullscreen) registerArtworkClick();
  });

  exitButton.addEventListener("click", exitFullscreen);

  // --------------------------------------------------
  // KEYBOARD CONTROLS
  // --------------------------------------------------

  window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();

    if (isFullscreen && key === "escape") {
      event.preventDefault();
      exitFullscreen();
      return;
    }

    if (!isFullscreen) return;

    const controls = {
      arrowup: [0, -1],
      w: [0, -1],
      arrowdown: [0, 1],
      s: [0, 1],
      arrowleft: [-1, 0],
      a: [-1, 0],
      arrowright: [1, 0],
      d: [1, 0]
    };

    if (controls[key]) {
      event.preventDefault();

      if (mode !== "playing") {
        if (mode === "over") startGame();
        else mode = "playing";
      }

      setDirection(...controls[key]);
      return;
    }

    if (key === "enter") {
      event.preventDefault();

      if (mode === "over" || mode === "ready") {
        startGame();
      } else if (mode === "paused") {
        mode = "playing";
      }

      return;
    }

    if (key === " ") {
      event.preventDefault();

      if (mode === "playing") {
        mode = "paused";
      } else if (mode === "paused") {
        mode = "playing";
      } else if (mode === "over") {
        startGame();
      }
    }
  });

  // --------------------------------------------------
  // ANIMATION LOOP
  // --------------------------------------------------

  function frame(timestamp) {
    const dt = Math.min(timestamp - lastFrame, 50);
    lastFrame = timestamp;
    artTime += dt / 1000;

    if (isFullscreen) {
      if (mode === "playing") {
        accumulator += dt;

        while (accumulator >= stepMs) {
          updateGame();
          accumulator -= stepMs;

          if (mode !== "playing") break;
        }
      }

      drawGame(timestamp);
    } else {
      drawArtwork(artTime);
    }

    requestAnimationFrame(frame);
  }

  // --------------------------------------------------
  // INITIALIZE
  // --------------------------------------------------

  const observer = "ResizeObserver" in window
    ? new ResizeObserver(() => {
        if (!isFullscreen) resize();
      })
    : null;

  if (observer) observer.observe(container);

  window.addEventListener("resize", resize);

  resize();
  requestAnimationFrame(frame);

})();
