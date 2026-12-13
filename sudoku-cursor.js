(function () {
  // Only for mouse/trackpad users; touch devices keep their normal behavior.
  if (!window.matchMedia('(pointer:fine)').matches) return;

  const SIZE = 108;
  const MAX_SCALE = 3.2;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const style = document.createElement('style');
  style.textContent =
    'html, html *{cursor:none !important}' +
    '#sudoku-cursor{position:fixed;top:0;left:0;width:' + SIZE + 'px;height:' + SIZE + 'px;' +
    'pointer-events:none;z-index:2147483647;transform-origin:50% 50%;' +
    'transform:translate(-200px,-200px)}';
  document.head.appendChild(style);

  const canvas = document.createElement('canvas');
  canvas.id = 'sudoku-cursor';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const res = (window.devicePixelRatio || 1) * MAX_SCALE;  // stays crisp when enlarged
  canvas.width = SIZE * res;
  canvas.height = SIZE * res;
  ctx.scale(res, res);

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // Validity-preserving shuffles of a known-good pattern.
  function makeGrid() {
    const rows = [], cols = [];
    shuffle([0, 1, 2]).forEach(b => shuffle([0, 1, 2]).forEach(r => rows.push(b * 3 + r)));
    shuffle([0, 1, 2]).forEach(s => shuffle([0, 1, 2]).forEach(c => cols.push(s * 3 + c)));
    const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    return rows.map(r => cols.map(c => digits[(3 * (r % 3) + Math.floor(r / 3) + c) % 9]));
  }

  // Dress a digit up as an expression: [base, exponent].
  function mathify(n) {
    const roll = Math.random();
    if (roll < 0.22) return [String(n), pick(['2', '3', 'n', 'x', '−1', 'i', 'π'])];
    if (roll < 0.27) return ['√' + n, ''];
    if (roll < 0.30) return [n + '!', ''];
    if (roll < 0.34) return [pick(['π', 'e', '∑', '∫', '∂', '∞', 'Δ', 'λ']), ''];
    return [String(n), ''];
  }

  let cells = [];
  function refresh() {
    cells = makeGrid().map(row => row.map(mathify));
  }

  function draw() {
    const cell = SIZE / 9;
    const font = s => s + 'px "Times New Roman", serif';
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = '#5a5a5a';
    ctx.textBaseline = 'middle';

    // A torn horizontal band: one or two rows slide sideways.
    const tear = !calm && Math.random() < 0.18 ? Math.floor(rand(0, 9)) : -9;
    const slip = rand(-7, 7);

    for (let r = 0; r < 9; r++) {
      const dx = r === tear || r === tear + 1 ? slip : 0;
      for (let c = 0; c < 9; c++) {
        const [base, exp] = cells[r][c];
        const x = c * cell + 2 + dx;
        const y = r * cell + cell / 2 + 1;
        ctx.font = font(cell * (exp ? 0.62 : 0.7));
        ctx.fillText(base, x, y);
        if (exp) {
          const w = ctx.measureText(base).width;
          ctx.font = font(cell * 0.42);
          ctx.fillText(exp, x + w, y - cell * 0.24);
        }
      }
    }
  }

  let mx = -200, my = -200;
  let sx = 1, sy = 1, jx = 0, jy = 0, skew = 0, turn = 0;
  let nextTick = 0;

  function place() {
    canvas.style.transform =
      'translate(' + (mx - SIZE / 2 + jx) + 'px,' + (my - SIZE / 2 + jy) + 'px) scale(' + sx + ',' + sy + ') ' +
      'rotate(' + turn + 'deg) skewX(' + skew + 'deg)';
  }

  document.addEventListener('mousemove', e => {
    mx = e.clientX;
    my = e.clientY;
    refresh();
    draw();
    place();
  });

  refresh();
  draw();
  if (calm) return;   // reduced motion: math cursor, no jitter

  // Uneven timing is what makes it read as a glitch and not a vibration.
  function frame(now) {
    if (now >= nextTick) {
      nextTick = now + rand(40, 190);
      const spike = Math.random() < 0.22;
      sx = sy = rand(0.75, 1.3);
      skew = turn = 0;
      if (spike) {
        const kind = pick(['huge', 'tiny', 'wide', 'tall', 'shear', 'flip']);
        if (kind === 'huge') sx = sy = rand(2.2, MAX_SCALE);
        if (kind === 'tiny') sx = sy = rand(0.12, 0.35);
        if (kind === 'wide') { sx = rand(2.2, MAX_SCALE); sy = rand(0.1, 0.3); }
        if (kind === 'tall') { sx = rand(0.1, 0.3); sy = rand(2.2, MAX_SCALE); }
        if (kind === 'shear') { skew = rand(-60, 60); turn = rand(-25, 25); sx = rand(1, 2); }
        if (kind === 'flip') { sx = -rand(0.8, 1.8); sy = rand(0.8, 1.8); }
      }
      jx = rand(-2, 2) * (spike ? 5 : 1);
      jy = rand(-2, 2) * (spike ? 5 : 1);

      // A few cells corrupt even while the mouse is still.
      for (let i = 0; i < 4; i++)
        cells[Math.floor(rand(0, 9))][Math.floor(rand(0, 9))] = mathify(Math.floor(rand(1, 10)));

      draw();
      place();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
