/* Laboratory 10 · The Three-Armed Student
   REINFORCE on a softmax bandit. The left panel is the policy; the right panel
   is what the policy has earned. The baseline is a switch, not a detail. */
ManyAsOne.register("policy", (api) => {
  const { ui, paint, onResize, fmt, pct, rng, mean } = api;
  const MU = [0.2, 0.5, 0.8];
  const rand = rng(37);
  let logits = [0, 0, 0], lr = 0.12, temp = 1, baseline = true;
  let pulls = 0, total = 0, bestPulls = 0, window = [], curve = [[0, 0]];
  let running = false, timer = null;

  const softmax = (z) => {
    const m = Math.max(...z);
    const e = z.map((x) => Math.exp((x - m) / temp));
    const s = e.reduce((a, b) => a + b, 0);
    return e.map((x) => x / s);
  };
  function reset() {
    if (timer) clearInterval(timer);
    timer = null; running = false;
    logits = [0, 0, 0]; pulls = 0; total = 0; bestPulls = 0; window = []; curve = [[0, 0]];
    draw(); readout();
  }
  function step() {
    const p = softmax(logits);
    let r = rand(), a = 0;
    for (let i = 0; i < 3; i++) { r -= p[i]; if (r <= 0) { a = i; break; } }
    const reward = rand() < MU[a] ? 1 : 0;
    const b = baseline ? (pulls ? total / pulls : 0) : 0;
    const adv = reward - b;
    for (let j = 0; j < 3; j++) {
      logits[j] += lr * adv * ((j === a ? 1 : 0) - p[j]);
    }
    pulls++; total += reward;
    if (a === 2) bestPulls++;
    window.push(reward); if (window.length > 50) window.shift();
    if (pulls % 5 === 0) {
      curve.push([pulls, mean(window)]);
      if (curve.length > 400) curve.shift();
    }
  }
  function run(n) {
    if (running) return;
    running = true;
    let done = 0;
    timer = setInterval(() => {
      for (let i = 0; i < 4; i++) step();
      done += 4;
      draw(); readout();
      if (done >= n) { clearInterval(timer); timer = null; running = false; draw(); readout(); }
    }, 24);
  }
  function draw() {
    const p = softmax(logits);
    paint((ctx, w, h) => {
      const leftW = Math.max(220, w * 0.38);
      const base = h - 52, top = 44;
      const bw = Math.min(56, (leftW - 60) / 3 - 14);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.fillText("POLICY π(a)", 16, 14);
      ["A", "B", "C"].forEach((name, i) => {
        const cx = 40 + i * ((leftW - 50) / 3) + bw / 2;
        const ph = p[i] * (base - top - 18);
        ctx.fillStyle = i === 2 ? "rgba(143,191,127,.55)" : "rgba(109,135,198,.55)";
        ctx.fillRect(cx - bw / 2, base - ph, bw, ph);
        ctx.strokeStyle = "rgba(245,239,226,.25)";
        ctx.strokeRect(cx - bw / 2, base - ph, bw, ph);
        ctx.fillStyle = "#f5efe2";
        ctx.font = "12px ui-monospace, Menlo, monospace";
        ctx.fillText(pct(p[i], 1), cx, base - ph - 10);
        ctx.fillStyle = "rgba(245,239,226,.45)";
        ctx.font = "9px ui-monospace, Menlo, monospace";
        ctx.fillText(name, cx, base + 13);
        // true mean marker
        const my = base - MU[i] * (base - top - 18);
        ctx.strokeStyle = "rgba(216,178,92,.7)";
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(cx - bw / 2 - 4, my); ctx.lineTo(cx + bw / 2 + 4, my); ctx.stroke();
        ctx.setLineDash([]);
      });
      ctx.fillStyle = "rgba(216,178,92,.65)";
      ctx.font = "8.5px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.fillText("dashed: true mean of each arm", 16, h - 18);

      const c = api.chart(ctx, w, h, {
        pad: { l: leftW + 50, r: 18, t: 36, b: 40 },
        xDomain: [0, Math.max(100, pulls)], yDomain: [0, 1],
        xLabel: "pulls", yLabel: "recent reward", xTicks: 4, yTicks: 4,
      });
      c.axes();
      c.line([[0, 0.8], [Math.max(100, pulls), 0.8]], { color: "rgba(216,178,92,.5)", width: 1, dash: [4, 4] });
      c.line(curve.map(([x, y]) => [x, y]), { color: "#e0705a", width: 2 });
      c.legend([{ label: "window of 50", color: "#e0705a" }, { label: "best arm", color: "#d8b25c" }]);
      ctx.fillStyle = "rgba(245,239,226,.4)";
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.fillText(baseline ? "baseline: running mean" : "baseline: none", leftW + 52, 18);
    });
  }
  function readout() {
    const p = softmax(logits);
    const ent = -p.reduce((s, x) => s + (x > 0 ? x * Math.log2(x) : 0), 0);
    ui.set({
      title: "student ledger",
      rows: [
        ["pulls", pulls],
        ["mean reward", pulls ? fmt(total / pulls, 3) : "—"],
        ["best-arm share", pct(bestPulls / Math.max(1, pulls), 1)],
        ["P(best arm)", pct(p[2], 1)],
        ["policy entropy", fmt(ent, 2) + " bits"],
        ["baseline", baseline ? "running mean" : "none"],
        ["logits", logits.map((z) => z.toFixed(2)).join(" / ")],
      ],
      big: pulls ? fmt(total / pulls, 2) : "0.00",
      note: baseline ? "The baseline subtracts a prediction; the policy moves on surprise." : "Without a baseline, the same reward produces a much noisier step.",
    });
  }

  ui.range({ label: "learning rate", min: 0.01, max: 0.6, step: 0.01, value: lr,
    format: (x) => x.toFixed(2), onInput: (x) => { lr = x; } });
  ui.range({ label: "temperature", min: 0.2, max: 3, step: 0.05, value: temp,
    format: (x) => x.toFixed(2), onInput: (x) => { temp = x; draw(); readout(); } });
  ui.toggle({ label: "use a running-mean baseline", value: baseline,
    onChange: (v) => { baseline = v; draw(); readout(); } });
  ui.buttons([
    { label: "step", onClick: () => { step(); draw(); readout(); } },
    { label: "run 200", onClick: () => run(200) },
    { label: "reset", ghost: true, onClick: reset },
  ]);
  onResize(() => { draw(); readout(); });
});
