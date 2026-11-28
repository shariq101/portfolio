/* Laboratory 11 · The Shared Prize
   Two tabular Q-learners in a tiny complementarity game. A must hold the
   switch; B must reach the goal while it is held. Shared vs individual reward. */
ManyAsOne.register("shared", (api) => {
  const { ui, paint, onResize, fmt, pct, rng } = api;
  const W = 6, H = 4;
  const A0 = [0, 0], B0 = [5, 3], SW = [2, 0], GOAL = [5, 0], DOOR = [5, 1];
  const acts = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const rand = rng(41);
  let shared = true, alpha = 0.25, gamma = 0.92, eps = 0.25;
  let QA, QB, ep = 0, success = 0, history = [], switchSteps = 0, totalSteps = 0;
  let A, B, switchOn, steps, done, lastEpisode = [], running = false, timer = null;
  let demo = [];

  const idxA = (a) => (a[1] * W + a[0]) * 4;
  const idxB = (b, on) => ((b[1] * W + b[0]) * 2 + (on ? 1 : 0)) * 4;
  function reset() {
    if (timer) clearInterval(timer);
    timer = null; running = false;
    QA = new Float32Array(W * H * 4);
    QB = new Float32Array(W * H * 2 * 4);
    ep = 0; success = 0; history = []; switchSteps = 0; totalSteps = 0; demo = [];
    A = [...A0]; B = [...B0]; switchOn = false; steps = 0; done = false;
    draw(); readout();
  }
  function pick(Q, base) {
    if (rand() < eps) return Math.floor(rand() * 4);
    let best = 0, bv = Q[base];
    for (let i = 1; i < 4; i++) if (Q[base + i] > bv) { bv = Q[base + i]; best = i; }
    return best;
  }
  function maxQ(Q, base) {
    let m = Q[base];
    for (let i = 1; i < 4; i++) m = Math.max(m, Q[base + i]);
    return m;
  }
  function move(pos, a, isB) {
    const nx = pos[0] + acts[a][0], ny = pos[1] + acts[a][1];
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) return [...pos];
    if (isB && nx === GOAL[0] && ny === GOAL[1] && !switchOn) return [...pos];
    return [nx, ny];
  }
  function episode(train = true) {
    A = [...A0]; B = [...B0]; switchOn = false; steps = 0; done = false;
    const trace = [];
    for (let t = 0; t < 16 && !done; t++) {
      const baseA = idxA(A), baseB = idxB(B, switchOn);
      const aA = pick(QA, baseA), aB = pick(QB, baseB);
      const oldA = [...A], oldB = [...B], wasOn = switchOn;
      A = move(A, aA, false);
      switchOn = A[0] === SW[0] && A[1] === SW[1];
      B = move(B, aB, true);
      steps++; totalSteps++;
      if (switchOn) switchSteps++;
      const reached = B[0] === GOAL[0] && B[1] === GOAL[1];
      const r = reached ? 1 : -0.01;
      const naA = idxA(A), naB = idxB(B, switchOn);
      const targetA = r + (reached ? 0 : gamma * maxQ(QA, naA));
      QA[baseA + aA] += alpha * (targetA - QA[baseA + aA]);
      const rB = shared || reached ? r : (reached ? 1 : -0.01);
      const targetB = rB + (reached ? 0 : gamma * maxQ(QB, naB));
      QB[baseB + aB] += alpha * (targetB - QB[baseB + aB]);
      trace.push({ A: [...A], B: [...B], on: switchOn });
      if (reached) { done = true; if (train) success++; }
    }
    if (train) {
      ep++;
      history.push(done ? 1 : 0);
      if (ep % 25 === 0) { draw(); readout(); }
    }
    demo = trace;
  }
  function train(n) {
    if (running) return;
    running = true;
    let doneN = 0;
    timer = setInterval(() => {
      for (let i = 0; i < 4; i++) { episode(true); eps = Math.max(0.05, eps * 0.999); }
      doneN += 4;
      if (doneN >= n) { clearInterval(timer); timer = null; running = false; episode(false); draw(); readout(); }
      else { draw(); readout(); }
    }, 20);
  }
  function drawGrid(ctx, x, y, w, h) {
    const cw = w / W, ch = h / H;
    ctx.fillStyle = "rgba(245,239,226,.03)";
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i <= W; i++) {
      ctx.strokeStyle = "rgba(245,239,226,.08)";
      ctx.beginPath(); ctx.moveTo(x + i * cw, y); ctx.lineTo(x + i * cw, y + h); ctx.stroke();
    }
    for (let j = 0; j <= H; j++) {
      ctx.strokeStyle = "rgba(245,239,226,.08)";
      ctx.beginPath(); ctx.moveTo(x, y + j * ch); ctx.lineTo(x + w, y + j * ch); ctx.stroke();
    }
    // switch
    ctx.fillStyle = "rgba(99,179,164,.35)";
    ctx.fillRect(x + SW[0] * cw + 3, y + SW[1] * ch + 3, cw - 6, ch - 6);
    ctx.fillStyle = "#63b3a4";
    ctx.font = "8px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("switch", x + SW[0] * cw + cw / 2, y + SW[1] * ch + ch / 2);
    // door
    ctx.strokeStyle = switchOn ? "rgba(143,191,127,.9)" : "rgba(224,112,90,.8)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + GOAL[0] * cw, y + GOAL[1] * ch + ch);
    ctx.lineTo(x + GOAL[0] * cw + cw, y + GOAL[1] * ch + ch);
    ctx.stroke();
    // goal
    ctx.fillStyle = "rgba(143,191,127,.25)";
    ctx.fillRect(x + GOAL[0] * cw + 3, y + GOAL[1] * ch + 3, cw - 6, ch - 6);
    ctx.fillStyle = "#8fbf7f";
    ctx.fillText("goal", x + GOAL[0] * cw + cw / 2, y + GOAL[1] * ch + ch / 2);
    // agents
    const cxA = x + A[0] * cw + cw / 2, cyA = y + A[1] * ch + ch / 2;
    const cxB = x + B[0] * cw + cw / 2, cyB = y + B[1] * ch + ch / 2;
    ctx.fillStyle = "#d8b25c";
    ctx.beginPath(); ctx.arc(cxA, cyA, Math.min(cw, ch) * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e0705a";
    ctx.beginPath(); ctx.arc(cxB, cyB, Math.min(cw, ch) * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(245,239,226,.55)";
    ctx.font = "9px ui-monospace, Menlo, monospace";
    ctx.fillText("A", cxA, cyA - 16);
    ctx.fillText("B", cxB, cyB - 16);
  }
  function draw() {
    paint((ctx, w, h) => {
      const gw = Math.min(w * 0.52, 360), gh = gw * H / W;
      drawGrid(ctx, 24, 40, gw, gh);
      ctx.fillStyle = "rgba(245,239,226,.4)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("A holds the switch · B crosses when it is held", 24, 16);
      const c = api.chart(ctx, w, h, {
        pad: { l: gw + 76, r: 18, t: 40, b: 40 },
        xDomain: [0, Math.max(100, ep)], yDomain: [0, 1],
        xLabel: "episodes", yLabel: "success (25-episode bins)", xTicks: 4, yTicks: 4,
      });
      c.axes();
      const bins = [];
      for (let i = 0; i < history.length; i += 25) {
        const chunk = history.slice(i, i + 25);
        bins.push([i + 12, chunk.reduce((a, b) => a + b, 0) / chunk.length]);
      }
      c.line(bins, { color: "#63b3a4", width: 2 });
      c.note("shared reward" + (shared ? "" : " off"), gw + 80, 18, { color: "rgba(245,239,226,.45)" });
    });
  }
  function readout() {
    const recent = history.slice(-100);
    const sr = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;
    ui.set({
      title: "team ledger",
      rows: [
        ["reward", shared ? "shared" : "individual"],
        ["episodes", ep],
        ["success (last 100)", pct(sr, 1)],
        ["switch held (all steps)", pct(switchSteps / Math.max(1, totalSteps), 1)],
        ["exploration ε", fmt(eps, 3)],
        ["switch position", "(" + SW[0] + "," + SW[1] + ")"],
      ],
      big: pct(sr, 0),
      note: shared ? "A is paid for a success it did not itself achieve. That is how the gradient reaches the switch." : "A is paid only for its own success, which it cannot achieve. The switch stays cold.",
    });
  }
  ui.chips(["shared reward", "individual reward"], { value: 0, onChange: (i) => { shared = i === 0; reset(); } });
  ui.range({ label: "learning rate α", min: 0.05, max: 0.6, step: 0.01, value: alpha,
    format: (x) => x.toFixed(2), onInput: (x) => { alpha = x; } });
  ui.range({ label: "exploration ε", min: 0.02, max: 0.5, step: 0.01, value: eps,
    format: (x) => x.toFixed(2), onInput: (x) => { eps = x; } });
  ui.buttons([
    { label: "train 600", onClick: () => train(600) },
    { label: "one episode", onClick: () => { episode(false); draw(); readout(); }, ghost: true },
    { label: "reset", onClick: reset, ghost: true },
  ]);
  reset();
  onResize(() => { draw(); readout(); });
});
