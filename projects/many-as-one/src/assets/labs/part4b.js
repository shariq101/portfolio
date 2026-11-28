/* Laboratory 16 · The Replication Desk
   A binomial evaluation, repeated. The histogram is the uncertainty that a
   point estimate hides. The ratio is clipped for display, not for inference. */
ManyAsOne.register("replication", (api) => {
  const { ui, paint, onResize, fmt, pct, mean, rng } = api;
  const rand = rng(53);
  let p1 = 0.52, p2 = 0.02, n = 192, reps = 1200;
  let ratios = [], diffs = [], bins = [];

  function binom(p, k) {
    let s = 0;
    for (let i = 0; i < k; i++) if (rand() < p) s++;
    return s / k;
  }
  function run() {
    ratios = []; diffs = [];
    for (let r = 0; r < reps; r++) {
      const a = binom(p1, n), b = binom(p2, n);
      diffs.push(a - b);
      ratios.push(b > 0 ? a / b : 60);
    }
    const maxR = 60;
    bins = Array.from({ length: 30 }, () => 0);
    ratios.forEach((x) => {
      const i = Math.min(29, Math.floor((Math.min(maxR, x) / maxR) * 30));
      bins[i]++;
    });
    draw(); readout();
  }
  function quantile(arr, q) {
    const a = [...arr].sort((x, y) => x - y);
    return a[Math.min(a.length - 1, Math.max(0, Math.floor(q * a.length)))];
  }
  function draw() {
    paint((ctx, w, h) => {
      const c = api.chart(ctx, w, h, {
        pad: { l: 54, r: 20, t: 38, b: 42 },
        xDomain: [0, 60], yDomain: [0, Math.max(1, ...bins)],
        xLabel: "observed ratio (clipped at 60)", yLabel: "replications", xTicks: 6, yTicks: 4,
      });
      c.axes();
      const step = (w - c.pad.l - c.pad.r) / bins.length;
      const bw = step * 0.86;
      bins.forEach((v, i) => {
        if (!v) return;
        const x = c.pad.l + i * step;
        const y = c.sy(v);
        ctx.fillStyle = i * 2 < 25 ? "rgba(224,112,90,.65)" : "rgba(99,179,164,.7)";
        ctx.fillRect(x + 1, y, bw, c.sy(0) - y);
      });
      const med = quantile(ratios, 0.5);
      c.line([[med, 0], [med, Math.max(1, ...bins)]], { color: "#d8b25c", width: 1.3, dash: [4, 4] });
      c.note("median " + fmt(med, 1) + "×", c.pad.l + 8, 16, { color: "rgba(216,178,92,.9)" });
      c.note("p₁ = " + p1.toFixed(2) + " · p₂ = " + p2.toFixed(2) + " · n = " + n, w - 20, 16,
        { color: "rgba(245,239,226,.4)", align: "right" });
    });
  }
  function readout() {
    const med = quantile(ratios, 0.5);
    const lo = quantile(ratios, 0.05), hi = quantile(ratios, 0.95);
    const dLo = quantile(diffs, 0.05), dHi = quantile(diffs, 0.95);
    const share = ratios.filter((x) => x >= 25).length / ratios.length;
    ui.set({
      title: "replication ledger",
      rows: [
        ["true ratio", fmt(p1 / p2, 1) + "×"],
        ["median observed", fmt(med, 1) + "×"],
        ["90% interval", fmt(lo, 1) + " – " + fmt(hi, 1) + "×"],
        ["P(ratio ≥ 25)", pct(share, 1)],
        ["mean difference", fmt(mean(diffs) * 100, 1) + " pp"],
        ["difference 90%", fmt(dLo * 100, 1) + " – " + fmt(dHi * 100, 1) + " pp"],
      ],
      big: fmt(med, 1) + "×",
      note: "The ratio is a ratio of small rates. The difference is what the task actually gained.",
    });
  }
  ui.range({ label: "swarm success p₁", min: 0.01, max: 0.99, step: 0.01, value: p1,
    format: (x) => x.toFixed(2), onInput: (x) => { p1 = x; run(); } });
  ui.range({ label: "baseline success p₂", min: 0.01, max: 0.99, step: 0.01, value: p2,
    format: (x) => x.toFixed(2), onInput: (x) => { p2 = x; run(); } });
  ui.range({ label: "attempts per evaluation", min: 32, max: 384, step: 32, value: n,
    format: (x) => x.toFixed(0), onInput: (x) => { n = x; run(); } });
  ui.buttons([
    { label: "replicate", onClick: run },
    { label: "reset", onClick: () => { p1 = 0.52; p2 = 0.02; n = 192; run(); }, ghost: true },
  ]);
  onResize(() => { draw(); readout(); });
  run();
});
