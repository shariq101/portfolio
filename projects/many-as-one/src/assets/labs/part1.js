/* Laboratory 1 · The Dark Room
   A tabular Q-learner on a small grid. The canvas shows the value of each cell
   and the greedy path; the readout reports what the last 100 episodes did. */
ManyAsOne.register("maze", (api) => {
  const { ui, paint, onResize, clamp, fmt, pct } = api;
  const ROWS = 7, COLS = 9;
  const start = [0, 0];
  const goal = [COLS - 1, ROWS - 1];
  const walls = new Set(["2,1", "2,2", "2,3", "2,4", "5,4", "5,5", "6,2", "1,5", "7,3"]);
  const actions = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const key = (r, c) => r + "," + c;
  const isWall = (r, c) => walls.has(key(r, c));
  const inside = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS && !isWall(r, c);

  let Q = [];
  let alpha = 0.2, gamma = 0.92, eps = 0.2;
  let episodes = 0, lastSteps = [], path = [];
  let agent = [...start];
  let running = false, stopLoop = null;
  let delay = 0;
  const rand = api.rng(7);

  function reset() {
    Q = Array.from({ length: ROWS * COLS }, () => [0, 0, 0, 0]);
    episodes = 0; lastSteps = []; agent = [...start]; path = []; running = false;
    if (stopLoop) { stopLoop(); stopLoop = null; }
    draw(); readout();
  }

  function q(r, c) { return Q[r * COLS + c]; }
  function best(r, c) {
    const v = q(r, c);
    let i = 0;
    for (let k = 1; k < 4; k++) if (v[k] > v[i]) i = k;
    return i;
  }
  function move(r, c, a) {
    const nr = clamp(r + actions[a][0], 0, ROWS - 1);
    const nc = clamp(c + actions[a][1], 0, COLS - 1);
    return inside(nr, nc) ? [nr, nc] : [r, c];
  }
  function step() {
    const [r, c] = agent;
    const a = rand() < eps ? Math.floor(rand() * 4) : best(r, c);
    const [nr, nc] = move(r, c, a);
    const done = nr === goal[0] && nc === goal[1];
    const reward = done ? 1 : -0.01;
    const target = reward + (done ? 0 : gamma * Math.max(...q(nr, nc)));
    q(r, c)[a] += alpha * (target - q(r, c)[a]);
    agent = [nr, nc];
    return done;
  }
  function episode() {
    agent = [...start];
    let steps = 0;
    while (steps < 160) {
      steps++;
      if (step()) break;
    }
    episodes++;
    lastSteps.push(steps);
    if (lastSteps.length > 100) lastSteps.shift();
    if (episodes % 5 === 0) tracePath();
  }
  function tracePath() {
    let r = start[0], c = start[1];
    const p = [[r, c]];
    for (let i = 0; i < 60; i++) {
      const a = best(r, c);
      const [nr, nc] = move(r, c, a);
      if (nr === r && nc === c) break;
      r = nr; c = nc; p.push([r, c]);
      if (r === goal[0] && c === goal[1]) break;
    }
    path = p;
  }
  function draw() {
    if (!Q.length) return;
    paint((ctx, w, h) => {
      const pad = 16;
      const cw = (w - pad * 2) / COLS;
      const ch = (h - pad * 2) / ROWS;
      const vals = Q.map((v) => Math.max(...v));
      const vmax = Math.max(0.001, ...vals);
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const x = pad + c * cw, y = pad + r * ch;
          if (isWall(r, c)) {
            ctx.fillStyle = "rgba(245,239,226,.10)";
            ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
            continue;
          }
          const v = Math.max(...q(r, c));
          const t = clamp(v / vmax, 0, 1);
          ctx.fillStyle = `rgba(109,135,198,${0.05 + 0.40 * t})`;
          ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
          ctx.strokeStyle = "rgba(245,239,226,.10)";
          ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
          if (v > 0.001) {
            ctx.fillStyle = "rgba(245,239,226,.55)";
            ctx.fillText(v.toFixed(2), x + cw / 2, y + ch / 2);
          }
        }
      }
      // greedy path
      if (path.length > 1) {
        ctx.strokeStyle = "#d8b25c";
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.beginPath();
        path.forEach(([r, c], i) => {
          const x = pad + c * cw + cw / 2, y = pad + r * ch + ch / 2;
          i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
      // goal
      ctx.fillStyle = "#63b3a4";
      ctx.beginPath();
      ctx.arc(pad + goal[1] * cw + cw / 2, pad + goal[0] * ch + ch / 2, Math.min(cw, ch) * 0.18, 0, Math.PI * 2);
      ctx.fill();
      // agent
      ctx.fillStyle = "#e0705a";
      ctx.beginPath();
      ctx.arc(pad + agent[1] * cw + cw / 2, pad + agent[0] * ch + ch / 2, Math.min(cw, ch) * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(224,112,90,.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pad + agent[1] * cw + cw / 2, pad + agent[0] * ch + ch / 2, Math.min(cw, ch) * 0.31, 0, Math.PI * 2);
      ctx.stroke();
      // caption
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.textAlign = "right";
      ctx.fillText("episode " + episodes + " · θ→value", w - 14, h - 10);
    });
  }
  function readout() {
    const recent = lastSteps.slice(-50);
    const success = recent.length ? recent.filter((s) => s < 160).length / recent.length : 0;
    const avg = recent.length ? api.mean(recent) : 0;
    ui.set({
      title: "learner state",
      rows: [
        ["episodes", episodes],
        ["recent success", pct(success, 0)],
        ["mean steps", recent.length ? fmt(avg, 1) : "—"],
        ["greedy path", path.length ? path.length - 1 + " moves" : "not found"],
        ["states known", Q.filter((v) => Math.max(...v) > 0.001).length + " / " + (ROWS * COLS - walls.size)],
      ],
      note: "Values are the maximum over the four actions; the gold line is the greedy path.",
    });
  }
  function run(n) {
    running = true;
    let done = 0;
    const id = setInterval(() => {
      if (!running) { clearInterval(id); return; }
      for (let i = 0; i < n; i++) episode();
      done += n;
      draw(); readout();
      if (done >= 120) { clearInterval(id); running = false; }
    }, 36);
  }

  ui.range({ label: "exploration ε", min: 0, max: 1, step: 0.01, value: eps,
    format: (x) => x.toFixed(2), onInput: (x) => { eps = x; } });
  ui.range({ label: "learning rate α", min: 0.01, max: 0.9, step: 0.01, value: alpha,
    format: (x) => x.toFixed(2), onInput: (x) => { alpha = x; } });
  ui.range({ label: "discount γ", min: 0.5, max: 0.99, step: 0.01, value: gamma,
    format: (x) => x.toFixed(2), onInput: (x) => { gamma = x; } });
  ui.buttons([
    { label: "run 120", onClick: () => run(6) },
    { label: "step 1", ghost: true, onClick: () => { episode(); draw(); readout(); } },
    { label: "reset", ghost: true, onClick: reset },
  ]);
  reset();
  onResize(draw);
});

/* Laboratory 2 · The Two-Armed World
   Three Bernoulli arms, three learners, one cumulative-regret chart. The point
   is the shape of the curve after the early pulls, not the luck of one run. */
ManyAsOne.register("bandit", (api) => {
  const { ui, paint, onResize, clamp, fmt, pct, mean } = api;
  const ARMS = 3, PULLS = 600;
  let gap = 0.25, eps = 0.1, algo = 0;
  let t = 0, totals = [[0, 0], [0, 0], [0, 0]]; // [pulls, successes]
  let regret = 0, curve = [[0, 0]], best = 0, bestPulls = 0;
  let running = false, timer = null, seed = 11;
  let rand = api.rng(seed);
  let mu = [0, 0, 0];

  function setMeans() {
    mu = [clamp(0.5 - gap, 0.03, 0.97), 0.5, clamp(0.5 + gap, 0.03, 0.97)];
    best = mu.indexOf(Math.max(...mu));
  }
  setMeans();

  function reset() {
    if (timer) clearInterval(timer);
    timer = null; running = false;
    seed = (seed * 1103515245 + 12345) >>> 0;
    rand = api.rng(seed);
    setMeans();
    t = 0; regret = 0; curve = [[0, 0]]; totals = [[0, 0], [0, 0], [0, 0]]; bestPulls = 0;
    draw(); readout();
  }

  function estimate(i) {
    const [n, s] = totals[i];
    return n ? s / n : 0;
  }
  function choose() {
    const counts = totals.map((x) => x[0]);
    if (algo === 1) { // UCB1
      let bi = 0, bv = -Infinity;
      for (let i = 0; i < ARMS; i++) {
        if (counts[i] === 0) return i;
        const v = estimate(i) + Math.sqrt((2 * Math.log(Math.max(2, t))) / counts[i]);
        if (v > bv) { bv = v; bi = i; }
      }
      return bi;
    }
    if (algo === 2) { // Thompson
      let bi = 0, bv = -Infinity;
      for (let i = 0; i < ARMS; i++) {
        const [n, s] = totals[i];
        const v = betaSample(1 + s, 1 + (n - s));
        if (v > bv) { bv = v; bi = i; }
      }
      return bi;
    }
    if (rand() < eps) return Math.floor(rand() * ARMS);
    let bi = 0, bv = -Infinity;
    for (let i = 0; i < ARMS; i++) {
      const v = estimate(i) + 1e-9 * rand();
      if (v > bv) { bv = v; bi = i; }
    }
    return bi;
  }
  function betaSample(a, b) {
    // Marsaglia–Tsang for both parameters > 1, with a uniform fallback.
    if (a <= 1 && b <= 1) return rand() < a / (a + b) ? 1 : 0;
    const x = gammaSample(a), y = gammaSample(b);
    return x / (x + y);
  }
  function gammaSample(k) {
    if (k < 1) return gammaSample(k + 1) * Math.pow(rand(), 1 / k);
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do { x = api.gauss(rand); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = rand();
      if (u < 1 - 0.0331 * x * x * x * x) return d * v;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }
  function pull() {
    const a = choose();
    const success = rand() < mu[a] ? 1 : 0;
    totals[a][0]++; totals[a][1] += success;
    if (a === best) bestPulls++;
    regret += Math.max(...mu) - mu[a];
    t++;
    curve.push([t, regret]);
  }
  function run() {
    if (running) return;
    running = true;
    timer = setInterval(() => {
      for (let i = 0; i < 6 && t < PULLS; i++) pull();
      draw(); readout();
      if (t >= PULLS) { clearInterval(timer); timer = null; running = false; draw(); readout(); }
    }, 18);
  }
  function draw() {
    paint((ctx, w, h) => {
      const ymax = Math.max(4, Math.ceil((regret + 1) / 4) * 4);
      const c = api.chart(ctx, w, h, {
        pad: { l: 52, r: 16, t: 34, b: 38 },
        xDomain: [0, PULLS], yDomain: [0, Math.max(8, ymax)],
        xLabel: "pulls", yLabel: "cumulative regret", xTicks: 6, yTicks: 4,
      });
      c.axes();
      // linear-regret reference, the slope a forgetful learner pays
      if (t > 0) {
        const slope = Math.max(...mu) - mu.reduce((s, x) => s + x, 0) / ARMS;
        c.line([[0, 0], [PULLS, slope * PULLS]], { color: "rgba(245,239,226,.14)", width: 1, dash: [3, 5] });
      }
      c.line(api.compress(curve, 240).map(([x, y]) => [x, y]), { color: "#e0705a", width: 2.2 });
      if (t > 0) {
        const last = curve[curve.length - 1];
        c.dots([[last[0], last[1]]], { color: "#d8b25c", size: 3, ring: true });
      }
      const names = ["ε-greedy", "UCB1", "Thompson"];
      c.legend([{ label: names[algo], color: "#e0705a" }]);
      c.note("dashed: a learner that never stops exploring", 16, h - 12, { color: "rgba(245,239,226,.32)" });
    });
  }
  function readout() {
    const shares = totals.map((x) => (x[0] ? x[0] / Math.max(1, t) : 0));
    ui.set({
      title: "ledger",
      rows: [
        ["pulls", t + " / " + PULLS],
        ["regret", fmt(regret, 2)],
        ["best-arm share", pct(bestPulls / Math.max(1, t), 0)],
        ["estimated means", totals.map((x) => x[0] ? (x[1] / x[0]).toFixed(2) : "—").join(" / ")],
        ["true means", mu.map((x) => x.toFixed(2)).join(" / ")],
      ],
      note: "A good curve bends. A straight line means the learner is paying the same tuition forever.",
    });
  }

  ui.chips(["ε-greedy", "UCB1", "Thompson"], { value: 0, onChange: (i) => { algo = i; reset(); } });
  ui.range({ label: "gap between arms", min: 0.03, max: 0.4, step: 0.01, value: gap,
    format: (x) => x.toFixed(2), onInput: (x) => { gap = x; reset(); } });
  ui.range({ label: "ε (for ε-greedy)", min: 0, max: 0.6, step: 0.01, value: eps,
    format: (x) => x.toFixed(2), onInput: (x) => { eps = x; reset(); } });
  ui.buttons([
    { label: "run", onClick: run },
    { label: "reset", ghost: true, onClick: reset },
  ]);
  onResize(draw);
  reset();
});

/* Laboratory 3 · The Value of a Message
   A binary state, an own signal, a teammate's signal, and a price to read it.
   The value shown is expected decision value, not a single lucky draw. */
ManyAsOne.register("message", (api) => {
  const { ui, paint, onResize, clamp, fmt, pct } = api;
  let p = 0.8, q = 0.5, cost = 0.02, available = true;

  const post = (prior, positive) => {
    const num = positive ? prior * p : prior * (1 - p);
    const den = positive ? prior * p + (1 - prior) * (1 - p)
                         : prior * (1 - p) + (1 - prior) * p;
    return den > 0 ? num / den : prior;
  };
  const entropy = (x) => {
    if (x <= 0 || x >= 1) return 0;
    return -(x * Math.log2(x) + (1 - x) * Math.log2(1 - x));
  };
  function values() {
    const q1 = post(q, true);
    const qA = post(q1, true);
    const qD = post(q1, false);
    const py = q1 * p + (1 - q1) * (1 - p);
    const accOwn = Math.max(q1, 1 - q1);
    const accBoth = py * Math.max(qA, 1 - qA) + (1 - py) * Math.max(qD, 1 - qD);
    const evsi = available ? Math.max(0, accBoth - accOwn) : 0;
    const eBoth = py * entropy(qA) + (1 - py) * entropy(qD);
    return { q1, qA, qD, py, accOwn, accBoth, evsi, net: evsi - cost, eBoth,
      eOwn: entropy(q1), hPrior: entropy(q) };
  }

  function drawBars(ctx, x, y, w, h, vals) {
    const base = y + h - 26;
    const items = [
      { label: "prior", v: q, color: "rgba(245,239,226,.22)" },
      { label: "own", v: vals.q1, color: "#6d87c6" },
      { label: "agree", v: vals.qA, color: "#63b3a4" },
      { label: "conflict", v: vals.qD, color: "#e0705a" },
    ];
    const bw = Math.min(38, (w - 24) / items.length - 8);
    ctx.save();
    ctx.font = "9px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    items.forEach((it, i) => {
      const cx = x + 14 + i * ((w - 20) / items.length) + bw / 2;
      const bh = Math.max(1.5, it.v * (h - 58));
      ctx.fillStyle = it.color;
      ctx.fillRect(cx - bw / 2, base - bh, bw, bh);
      ctx.fillStyle = "rgba(245,239,226,.5)";
      ctx.fillText(it.v.toFixed(2), cx, base - bh - 9);
      ctx.fillStyle = "rgba(245,239,226,.34)";
      ctx.fillText(it.label, cx, base + 12);
    });
    ctx.strokeStyle = "rgba(245,239,226,.2)";
    ctx.beginPath(); ctx.moveTo(x + 6, base); ctx.lineTo(x + w - 6, base); ctx.stroke();
    ctx.fillStyle = "rgba(245,239,226,.42)";
    ctx.textAlign = "left";
    ctx.fillText("P(state = 1)", x + 8, y + 10);
    ctx.restore();
  }

  function draw() {
    const vals = values();
    paint((ctx, w, h) => {
      const leftW = Math.max(210, w * 0.40);
      drawBars(ctx, 14, 18, leftW - 22, h - 34, vals);
      const c = api.chart(ctx, w, h, {
        pad: { l: leftW + 44, r: 18, t: 30, b: 38 },
        xDomain: [0.5, 1], yDomain: [0, 0.35],
        xLabel: "signal reliability p", yLabel: "value of reading", xTicks: 5, yTicks: 4,
      });
      c.axes();
      const pts = [];
      for (let k = 0.5; k <= 1.0001; k += 0.01) {
        const saveP = p; p = k;
        const v = values().evsi;
        p = saveP;
        pts.push([k, v]);
      }
      c.line(pts, { color: "#63b3a4", width: 2 });
      c.line([[0.5, cost], [1, cost]], { color: "#e0705a", width: 1.3, dash: [4, 4] });
      c.dots([[p, vals.evsi]], { color: "#d8b25c", size: 3.4, ring: true });
      c.note("dashed: cost of reading", leftW + 50, 18, { color: "rgba(224,112,90,.75)" });
      const good = vals.net > 0;
      c.note(good ? "read" : "ignore", w - 18, 18, { color: good ? "#8fbf7f" : "#e0705a", align: "right" });
    });
  }
  function readout() {
    const v = values();
    ui.set({
      title: "reading decision",
      rows: [
        ["posterior after own", fmt(v.q1, 3)],
        ["accuracy without", pct(v.accOwn, 1)],
        ["accuracy with", pct(v.accBoth, 1)],
        ["value of information", fmt(v.evsi, 3)],
        ["cost of reading", fmt(cost, 3)],
        ["net value", fmt(v.net, 3)],
        ["entropy: own → both", fmt(v.eOwn, 2) + " → " + fmt(v.eBoth, 2) + " bits"],
      ],
      big: v.net > 0 ? "READ" : "IGNORE",
      note: v.net > 0 ? "The message earns more than it costs." : "The message is cheaper to skip. Its information does not change the choice enough.",
    });
  }

  ui.range({ label: "signal reliability p", min: 0.5, max: 1, step: 0.01, value: p,
    format: (x) => x.toFixed(2), onInput: (x) => { p = x; draw(); readout(); } });
  ui.range({ label: "prior P(state = 1)", min: 0.05, max: 0.95, step: 0.01, value: q,
    format: (x) => x.toFixed(2), onInput: (x) => { q = x; draw(); readout(); } });
  ui.range({ label: "cost of reading", min: 0, max: 0.3, step: 0.005, value: cost,
    format: (x) => x.toFixed(3), onInput: (x) => { cost = x; draw(); readout(); } });
  ui.toggle({ label: "a teammate's message exists", value: available,
    onChange: (v) => { available = v; draw(); readout(); } });
  onResize(() => { draw(); readout(); });
});

/* Laboratory 4 · The Credit Blender
   Two ledgers in one: the discount assigns a single reward across time, and
   three credit rules assign a team reward across agents, including a silent one. */
ManyAsOne.register("credit", (api) => {
  const { ui, paint, onResize, clamp, fmt, pct, mean } = api;
  const STEPS = 8, AGENTS = 5;
  let mode = 0;           // 0 = one mind, 1 = many minds
  let gamma = 0.9, baseline = 0.25, special = 0.6, scheme = 0;

  const tokens = [40, 30, 25, 20, 10];
  const contribBase = [0.46, 0.27, 0.17, 0.10, 0.0];
  function contributions() {
    const c = contribBase.map((v, i) => (1 - special) * (0.2 * (i === 4 ? 0 : 1)) + special * v);
    const s = c.reduce((a, b) => a + b, 0) || 1;
    return c.map((v) => v / s * (1 - 0.0));
  }
  function credits() {
    const c = contributions();
    if (scheme === 0) return c.map(() => 1 / AGENTS);
    if (scheme === 1) return tokens.map((t) => t / tokens.reduce((a, b) => a + b, 0));
    return c;
  }

  function drawTime(ctx, w, h) {
    const c = api.chart(ctx, w, h, {
      pad: { l: 48, r: 18, t: 28, b: 40 },
      xDomain: [0, STEPS], yDomain: [-1, 1],
      xLabel: "step", yLabel: "credit", xTicks: STEPS, yTicks: 4,
    });
    c.axes();
    const bars = [];
    for (let t = 0; t < STEPS; t++) {
      const G = Math.pow(gamma, STEPS - 1 - t);
      bars.push({ label: "" + (t + 1), value: G - baseline, color: G - baseline >= 0 ? "#6d87c6" : "#e0705a" });
    }
    c.bars(bars, { width: 0.55 });
    c.line([[0, 0], [STEPS, 0]], { color: "rgba(245,239,226,.28)", width: 1 });
    c.legend([{ label: "G − baseline", color: "#6d87c6" }, { label: "below baseline", color: "#e0705a" }]);
    c.note("γ = " + gamma.toFixed(2) + " · baseline = " + baseline.toFixed(2), 48, 14);
  }
  function drawTeam(ctx, w, h) {
    const c = api.chart(ctx, w, h, {
      pad: { l: 48, r: 18, t: 30, b: 48 },
      xDomain: [0, AGENTS], yDomain: [0, 0.5],
      xLabel: "agent", yLabel: "share of team reward", xTicks: AGENTS, yTicks: 4,
    });
    c.axes();
    const cs = credits();
    const names = ["A", "B", "C", "D", "silent"];
    const bars = cs.map((v, i) => ({ label: names[i], value: v, color: i === 4 ? "#e0705a" : "#63b3a4" }));
    c.bars(bars, { width: 0.5 });
    c.dots(contributions().map((v, i) => [i + 0.5, v]), { color: "#d8b25c", size: 2.6, ring: true });
    c.legend([{ label: "credit under rule", color: "#63b3a4" }, { label: "actual contribution", color: "#d8b25c" }]);
    const names2 = ["equal shares", "token-proportional", "counterfactual"];
    c.note(names2[scheme], 48, 14, { color: "rgba(245,239,226,.55)" });
  }
  function draw() {
    paint((ctx, w, h) => {
      if (mode === 0) drawTime(ctx, w, h);
      else drawTeam(ctx, w, h);
    });
  }
  function readout() {
    if (mode === 0) {
      const G0 = Math.pow(gamma, STEPS - 1);
      const sumAdv = Array.from({ length: STEPS }, (_, t) => Math.pow(gamma, STEPS - 1 - t) - baseline).reduce((a, b) => a + b, 0);
      const half = gamma > 0 ? Math.log(0.5) / Math.log(gamma) : 0;
      ui.set({
        title: "credit across time",
        rows: [
          ["discount γ", fmt(gamma, 2)],
          ["first-step credit", fmt(G0, 3)],
          ["last-step credit", fmt(1, 3)],
          ["half-life of credit", gamma >= 0.999 ? "never" : fmt(half, 1) + " steps"],
          ["sum of advantages", fmt(sumAdv, 3)],
        ],
        note: "The baseline shifts every bar; it does not change which step is blamed most. The discount does.",
      });
    } else {
      const cs = credits();
      const cf = contributions();
      const sd = api.std(cs);
      ui.set({
        title: "credit across agents",
        rows: [
          ["rule", ["equal shares", "token-proportional", "counterfactual"][scheme]],
          ["silent agent's share", pct(cs[4], 1)],
          ["its contribution", pct(cf[4], 1)],
          ["spread of credit (SD)", fmt(sd, 3)],
          ["largest recipient", pct(Math.max(...cs), 1)],
        ],
        note: "Equal shares pays the free rider. Counterfactual credit pays contribution but needs a world without the agent. Whole-team comparison needs neither.",
      });
    }
  }

  ui.chips(["one mind, many steps", "many minds, one reward"], { value: 0,
    onChange: (i) => { mode = i; draw(); readout(); } });
  ui.chips(["equal", "tokens", "counterfactual"], { value: 0,
    onChange: (i) => { scheme = i; draw(); readout(); } });
  ui.range({ label: "discount γ", min: 0.4, max: 0.99, step: 0.01, value: gamma,
    format: (x) => x.toFixed(2), onInput: (x) => { gamma = x; draw(); readout(); } });
  ui.range({ label: "baseline", min: 0, max: 0.9, step: 0.01, value: baseline,
    format: (x) => x.toFixed(2), onInput: (x) => { baseline = x; draw(); readout(); } });
  ui.range({ label: "specialisation of the team", min: 0, max: 1, step: 0.01, value: special,
    format: (x) => x.toFixed(2), onInput: (x) => { special = x; draw(); readout(); } });
  onResize(() => { draw(); readout(); });
});
