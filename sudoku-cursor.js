(function () {
  // Only for mouse/trackpad users; touch devices keep their normal behavior.
  if (!window.matchMedia('(pointer:fine)').matches) return;

  const SIZE = 108;

  const style = document.createElement('style');
  style.textContent =
    'html, html *{cursor:none !important}' +
    '#sudoku-cursor{position:fixed;top:0;left:0;width:' + SIZE + 'px;height:' + SIZE + 'px;' +
    'pointer-events:none;z-index:2147483647;transform:translate(-200px,-200px)}';
  document.head.appendChild(style);

  const canvas = document.createElement('canvas');
  canvas.id = 'sudoku-cursor';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = SIZE * dpr;
  canvas.height = SIZE * dpr;
  ctx.scale(dpr, dpr);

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

  function draw() {
    const grid = makeGrid();
    const cell = SIZE / 9;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = '#5a5a5a';
    ctx.font = (cell * 0.7) + 'px "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        ctx.fillText(grid[r][c], c * cell + cell / 2, r * cell + cell / 2 + 1);
  }

  draw();
  document.addEventListener('mousemove', e => {
    canvas.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
    draw();
  });
})();
