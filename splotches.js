
/*
  SPLOTCHES.JS
  Broadway Boogie Woogie / Mondrian-inspired generative artwork.

  Normal mode: animated geometric colour composition.
  Hidden game: double-click to activate Space Invaders.
  Move: mouse or arrow keys.
  Fire: click or Space.
  Escape: return to artwork.
*/

(() => {
  "use strict";

  // Avoid creating multiple canvases if this script is loaded twice.
  if (document.getElementById("splotches-canvas")) return;

  const canvas = document.createElement("canvas");
  canvas.id = "splotches-canvas";

  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    zIndex: "0",
    pointerEvents: "auto",
    background: "#f7f4e9",
    cursor: "crosshair"
  });

  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");

  const COLORS = [
    "#e5231b",
    "#f4d600",
    "#1746a2",
    "#111111",
    "#f7f4e9"
  ];

  const PRIMARY = ["#e5231b", "#f4d600", "#1746a2"];

  const CELL = 18;
  const GAP = 2;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastTime = 0;
  let elapsed = 0;

  let gameActive = false;
  let pointerX = 0;
  let pointerY = 0;

  let blocks = [];
  let shots = [];
  let enemies = [];
  let particles = [];

  let score = 0;
  let lives = 3;
  let enemyDirection = 1;
  let spawnTimer = 0;

  const keys = new Set();

  const random = (min, max) =>
    Math.random() * (max - min) + min;

  const pick = array =>
    array[Math.floor(Math.random() * array.length)];

  const clamp = (value, min, max) =>
    Math.max(min, Math.min(max, value));

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    pointerX = width / 2;
    pointerY = height / 2;

    if (!gameActive) createComposition();
  }

  // --------------------------------------------------
  // AMBIENT ARTWORK
  // --------------------------------------------------

  function createBlock() {
    const columns = Math.floor(width / CELL);
    const rows = Math.floor(height / CELL);

    const gridWidth = Math.max(1, columns);
    const gridHeight = Math.max(1, rows);

    const x = Math.floor(random(0, gridWidth));
    const y = Math.floor(random(0, gridHeight));

    const w = Math.floor(random(2, 8));
    const h = Math.floor(random(2, 6));

    const color = pick(PRIMARY);

    const cells = [];
    const occupied = new Set();

    const add = (cx, cy, c) => {
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) return;
      occupied.add(`${cx},${cy}`);
      cells.push({ x: cx, y: cy, color: c });
    };

    // Broken rectangular structure.
    for (let cy = 0; cy < h; cy++) {
      for (let cx = 0; cx < w; cx++) {
        const edge =
          cx === 0 || cy === 0 ||
          cx === w - 1 || cy === h - 1;

        if (Math.random() < (edge ? 0.48 : 0.76)) {
          add(
            cx,
            cy,
            Math.random() < 0.23 ? pick(COLORS) : color
          );
        }
      }
    }

    // Short rhythmic colour bars.
    for (let i = 0; i < 4; i++) {
      const horizontal = Math.random() < 0.5;
      const sx = Math.floor(random(0, w));
      const sy = Math.floor(random(0, h));
      const length = Math.floor(random(1, 4));
      const c = pick(COLORS);

      for (let j = 0; j < length; j++) {
        add(
          sx + (horizontal ? j : 0),
          sy + (horizontal ? 0 : j),
          c
        );
      }
    }

    return {
      x: x * CELL,
      y: y * CELL,
      cells,
      color,
      phase: random(0, Math.PI * 2),
      speed: random(0.08, 0.35),
      amplitude: random(1, 5),
      opacity: random(0.55, 1)
    };
  }

  function createComposition() {
    blocks = [];

    const area = width * height;
    const count = clamp(
      Math.floor(area / 17000),
      20,
      110
    );

    for (let i = 0; i < count; i++) {
      blocks.push(createBlock());
    }
  }

  function drawBackground() {
    ctx.fillStyle = "#f7f4e9";
    ctx.fillRect(0, 0, width, height);

    // Subtle off-white grid.
    ctx.strokeStyle = "rgba(17,17,17,0.055)";
    ctx.lineWidth = 0.5;

    for (let x = 0; x < width; x += CELL) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    for (let y = 0; y < height; y += CELL) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  function drawBlock(block, time) {
    const offsetX =
      Math.sin(time * block.speed + block.phase) *
      block.amplitude;

    const offsetY =
      Math.cos(time * block.speed * 0.7 + block.phase) *
      block.amplitude;

    ctx.save();
    ctx.globalAlpha = block.opacity;

    block.cells.forEach(cell => {
      const x = block.x + offsetX + cell.x * CELL;
      const y = block.y + offsetY + cell.y * CELL;

      ctx.fillStyle = cell.color;

      ctx.fillRect(
        x + GAP,
        y + GAP,
        CELL - GAP * 2,
        CELL - GAP * 2
      );
    });

    ctx.restore();
  }

  function drawArtwork(time) {
    drawBackground();

    blocks.forEach(block => {
      drawBlock(block, time);
    });

    // Occasional tiny yellow beats.
    if (Math.random() < 0.015) {
      const x = Math.floor(random(0, width / CELL)) * CELL;
      const y = Math.floor(random(0, height / CELL)) * CELL;

      ctx.fillStyle = "#f4d600";
      ctx.fillRect(x + 4, y + 4, CELL - 8, CELL - 8);
    }
  }

  // --------------------------------------------------
  // HIDDEN SPACE INVADERS GAME
  // --------------------------------------------------

  function startGame() {
    gameActive = true;

    score = 0;
    lives = 3;
    shots = [];
    enemies = [];
    particles = [];

    enemyDirection = 1;
    spawnTimer = 0;

    const rows = 3;
    const columns = Math.min(
      9,
      Math.max(5, Math.floor(width / 75))
    );

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        enemies.push({
          x: 65 + col * 55,
          y: 75 + row * 48,
          size: 19,
          color: pick(PRIMARY),
          alive: true
        });
      }
    }
  }

  function endGame() {
    gameActive = false;
    shots = [];
    enemies = [];
    particles = [];
    createComposition();
  }

  function fire() {
    if (!gameActive) return;

    const playerX = clamp(pointerX, 20, width - 20);

    shots.push({
      x: playerX,
      y: height - 55,
      speed: 470
    });
  }

  function makeExplosion(x, y, color) {
    for (let i = 0; i < 9; i++) {
      particles.push({
        x,
        y,
        vx: random(-100, 100),
        vy: random(-100, 100),
        size: random(3, 9),
        color,
        life: 0.5
      });
    }
  }

  function updateGame(dt) {
    const playerSpeed = 360;

    if (keys.has("ArrowLeft") || keys.has("a")) {
      pointerX -= playerSpeed * dt;
    }

    if (keys.has("ArrowRight") || keys.has("d")) {
      pointerX += playerSpeed * dt;
    }

    pointerX = clamp(pointerX, 20, width - 20);

    shots.forEach(shot => {
      shot.y -= shot.speed * dt;
    });

    shots = shots.filter(shot => shot.y > 0);

    let hitEdge = false;

    const speed = 25 + Math.max(0, 6 - enemies.length) * 5;

    enemies.forEach(enemy => {
      if (!enemy.alive) return;

      enemy.x += enemyDirection * speed * dt;

      if (enemy.x > width - 30 || enemy.x < 30) {
        hitEdge = true;
      }
    });

    if (hitEdge) {
      enemyDirection *= -1;

      enemies.forEach(enemy => {
        enemy.y += 17;
      });
    }

    // Collision detection.
    shots.forEach(shot => {
      enemies.forEach(enemy => {
        if (!enemy.alive) return;

        const dx = shot.x - enemy.x;
        const dy = shot.y - enemy.y;

        if (Math.abs(dx) < 18 && Math.abs(dy) < 18) {
          enemy.alive = false;
          shot.y = -100;

          score += 10;
          makeExplosion(enemy.x, enemy.y, enemy.color);
        }
      });
    });

    enemies = enemies.filter(enemy => enemy.alive);

    // Enemies reaching the bottom cost a life.
    if (enemies.some(enemy => enemy.y > height - 90)) {
      lives--;

      enemies.forEach(enemy => {
        enemy.y = 70;
        enemy.x = random(40, width - 40);
      });

      if (lives <= 0) {
        endGame();
        return;
      }
    }

    // New waves.
    if (enemies.length === 0) {
      spawnTimer += dt;

      if (spawnTimer > 1.2) {
        spawnTimer = 0;

        for (let i = 0; i < 12; i++) {
          enemies.push({
            x: 50 + i * Math.max(25, (width - 100) / 12),
            y: 65,
            size: 19,
            color: pick(PRIMARY),
            alive: true
          });
        }
      }
    }

    particles.forEach(particle => {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    });

    particles = particles.filter(p => p.life > 0);
  }

  function drawPlayer() {
    const x = clamp(pointerX, 20, width - 20);
    const y = height - 48;

    ctx.fillStyle = "#111111";
    ctx.fillRect(x - 15, y - 5, 30, 13);

    ctx.fillStyle = "#1746a2";
    ctx.fillRect(x - 5, y - 14, 10, 9);

    ctx.fillStyle = "#f4d600";
    ctx.fillRect(x - 2, y - 18, 4, 4);
  }

  function drawGame() {
    drawBackground();

    enemies.forEach(enemy => {
      ctx.fillStyle = enemy.color;

      ctx.fillRect(
        enemy.x - enemy.size / 2,
        enemy.y - enemy.size / 2,
        enemy.size,
        enemy.size
      );

      ctx.fillStyle = "#111111";
      ctx.fillRect(enemy.x - 5, enemy.y - 3, 3, 3);
      ctx.fillRect(enemy.x + 2, enemy.y - 3, 3, 3);
    });

    ctx.fillStyle = "#111111";

    shots.forEach(shot => {
      ctx.fillRect(shot.x - 2, shot.y, 4, 13);
    });

    drawPlayer();

    particles.forEach(particle => {
      ctx.globalAlpha = clamp(particle.life * 2, 0, 1);
      ctx.fillStyle = particle.color;

      ctx.fillRect(
        particle.x,
        particle.y,
        particle.size,
        particle.size
      );

      ctx.globalAlpha = 1;
    });

    // HUD.
    ctx.fillStyle = "#111111";
    ctx.font = "bold 15px monospace";
    ctx.textAlign = "left";
    ctx.fillText("SCORE " + score, 22, 30);
    ctx.fillText("LIVES " + lives, 22, 52);

    ctx.textAlign = "right";
    ctx.fillText("ESC TO EXIT", width - 22, 30);
  }

  // --------------------------------------------------
  // INPUT
  // --------------------------------------------------

  canvas.addEventListener("pointermove", event => {
    pointerX = event.clientX;
    pointerY = event.clientY;
  });

  canvas.addEventListener("pointerdown", event => {
    if (gameActive) {
      fire();
    }
  });

  canvas.addEventListener("dblclick", () => {
    if (!gameActive) startGame();
  });

  window.addEventListener("keydown", event => {
    keys.add(event.key);

    if (event.code === "Space") {
      event.preventDefault();
      fire();
    }

    if (event.key === "Escape" && gameActive) {
      endGame();
    }
  });

  window.addEventListener("keyup", event => {
    keys.delete(event.key);
  });

  window.addEventListener("resize", resize);

  // --------------------------------------------------
  // MAIN LOOP
  // --------------------------------------------------

  function animate(timestamp) {
    const dt = Math.min(
      (timestamp - lastTime) / 1000 || 0,
      0.04
    );

    lastTime = timestamp;
    elapsed += dt;

    if (gameActive) {
      updateGame(dt);
      drawGame();
    } else {
      drawArtwork(elapsed);
    }

    requestAnimationFrame(animate);
  }

  // Initialize.
  resize();
  requestAnimationFrame(animate);

})();
