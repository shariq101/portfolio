/* Laboratory 9 · The Ant's Trail
   A pheromone grid with a few dozen ants. Searching ants follow scent with
   noise; carrying ants lay it. The trail is the only memory in the system. */
ManyAsOne.register("ants", (api) => {
  const { ui, paint, onResize, fmt, rng } = api;
  const COLS = 84, ROWS = 44;
  const rand = rng(31);
  let ants = [], pher = new Float32Array(COLS * ROWS);
  let nest = [8, Math.floor(ROWS / 2)];
  let foods = [[70, 12], [70, 32]];
  let count = 50, evap = 0.992, deposit = 0.9, running = true, steps = 0, delivered = 0;
  let stop = null, tickMs = 40;

  function idx(x, y) { return y * COLS + x; }
  function reset() {
    pher = new Float32Array(COLS * ROWS);
    ants = [];
    for (let i = 0; i < count; i++) {
      ants.push({ x: nest[0], y: nest[1], carry: false, dx: 1, dy: 0 });
    }
    steps = 0; delivered = 0;
    draw(); readout();
  }
  function atFood(x, y) {
    return foods.some(([fx, fy]) => Math.abs(x - fx) <= 1 && Math.abs(y - fy) <= 1);
  }
  function chooseDir(ant) {
    const opts = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = ant.x + dx, ny = ant.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      let w = 0.04 + pher[idx(nx, ny)] * 12;
      // a little persistence, so a trail does not dissolve into Brownian motion
      if (dx === ant.dx && dy === ant.dy) w *= 2.2;
      // carrying ants have a weak compass home; searching ants do not
      if (ant.carry) {
        const home = Math.atan2(nest[1] - ant.y, nest[0] - ant.x);
        const ang = Math.atan2(dy, dx);
        let d = Math.abs(ang - home);
        if (d > Math.PI) d = 2 * Math.PI - d;
        w *= 1 + 3.2 * Math.cos(d);
      }
      opts.push({ dx, dy, w: Math.max(0.001, w) });
    }
    const total = opts.reduce((s, o) => s + o.w, 0);
    let r = rand() * total;
    for (const o of opts) { r -= o.w; if (r <= 0) return o; }
    return opts[opts.length - 1];
  }
  function step() {
    steps++;
    // evaporate
    const keep = 1 - evap;
    for (let i = 0; i < pher.length; i++) pher[i] *= keep;
    ants.forEach((a) => {
      if (a.carry) {
        pher[idx(a.x, a.y)] += deposit * 0.02;
      }
      const d = chooseDir(a);
      a.x = Math.max(0, Math.min(COLS - 1, a.x + d.dx));
      a.y = Math.max(0, Math.min(ROWS - 1, a.y + d.dy));
      a.dx = d.dx; a.dy = d.dy;
      if (!a.carry && atFood(a.x, a.y)) a.carry = true;
      else if (a.carry && Math.abs(a.x - nest[0]) <= 1 && Math.abs(a.y - nest[1]) <= 1) {
        a.carry = false; delivered++;
      }
    });
  }
  function draw() {
    paint((ctx, w, h) => {
      const cw = w / COLS, chh = h / ROWS;
      // pheromone field
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const v = Math.min(1, pher[idx(x, y)] / 0.9);
          if (v > 0.01) {
            ctx.fillStyle = "rgba(99,179,164," + (v * 0.55).toFixed(3) + ")";
            ctx.fillRect(x * cw, y * chh, cw + 0.5, chh + 0.5);
          }
        }
      }
      // nest
      ctx.fillStyle = "#d8b25c";
      ctx.beginPath();
      ctx.arc((nest[0] + 0.5) * cw, (nest[1] + 0.5) * chh, Math.min(cw, chh) * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(216,178,92,.4)";
      ctx.beginPath();
      ctx.arc((nest[0] + 0.5) * cw, (nest[1] + 0.5) * chh, Math.min(cw, chh) * 3.4, 0, Math.PI * 2);
      ctx.stroke();
      // food
      foods.forEach(([fx, fy]) => {
        ctx.fillStyle = "#8fbf7f";
        ctx.beginPath();
        ctx.arc((fx + 0.5) * cw, (fy + 0.5) * chh, Math.min(cw, chh) * 2.1, 0, Math.PI * 2);
        ctx.fill();
      });
      // ants
      ants.forEach((a) => {
        ctx.fillStyle = a.carry ? "#f5efe2" : "#e0705a";
        const s = Math.min(cw, chh) * 0.85;
        ctx.fillRect((a.x + 0.5) * cw - s / 2, (a.y + 0.5) * chh - s / 2, s, s);
      });
      // legend
      ctx.fillStyle = "rgba(245,239,226,.4)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("● nest", 10, 10);
      ctx.fillStyle = "rgba(143,191,127,.85)";
      ctx.fillText("● food", 10, 24);
      ctx.fillStyle = "rgba(224,112,90,.9)";
      ctx.fillText("● searching", 10, 38);
      ctx.fillStyle = "rgba(245,239,226,.75)";
      ctx.fillText("● carrying", 10, 52);
    });
  }
  function readout() {
    let mass = 0;
    for (let i = 0; i < pher.length; i++) mass += pher[i];
    ui.set({
      title: "colony ledger",
      rows: [
        ["ants", ants.length],
        ["steps", steps],
        ["food delivered", delivered],
        ["pheromone mass", fmt(mass, 1)],
        ["evaporation", (1 - evap).toFixed(3)],
        ["deposit", deposit.toFixed(2)],
      ],
      big: delivered > 0 ? delivered + " FOOD" : "SEARCHING",
      note: "No ant knows the path. The path is what the colony remembers.",
    });
  }

  ui.range({ label: "ants", min: 10, max: 120, step: 5, value: count,
    format: (x) => x.toFixed(0), onInput: (x) => { count = x; reset(); } });
  ui.range({ label: "evaporation", min: 0.95, max: 0.999, step: 0.001, value: evap,
    format: (x) => x.toFixed(3), onInput: (x) => { evap = x; } });
  ui.range({ label: "deposit", min: 0.2, max: 2, step: 0.05, value: deposit,
    format: (x) => x.toFixed(2), onInput: (x) => { deposit = x; } });
  ui.buttons([
    { label: "pause", onClick: (e) => {
      running = !running;
      e.target.textContent = running ? "pause" : "run";
    } },
    { label: "reset", ghost: true, onClick: reset },
  ]);
  onResize(draw);
  reset();
  stop = api.loop(() => {
    if (!running) return;
    for (let i = 0; i < 3; i++) step();
    draw(); readout();
  });
});
