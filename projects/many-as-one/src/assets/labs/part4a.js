/* Laboratory 15 · The Budget Matcher
   A budget of attempts, spent either on independent solo tries or on teams
   that share. The curves cross; the crossing is the paper's question. */
ManyAsOne.register("budget", (api) => {
  const { ui, paint, onResize, fmt, pct } = api;
  let budget = 64, p0 = 0.2, gain = 1.5, overhead = 0.1;

  function bestOfN() {
    return 1 - Math.pow(1 - p0, budget);
  }
  function swarmAt(n) {
    const costPerTeam = n * (1 + overhead);
    const teams = budget / costPerTeam;
    const pTeam = 1 - Math.pow(1 - Math.min(0.999, p0 * gain), n);
    return 1 - Math.pow(1 - pTeam, teams);
  }
  function draw() {
    paint((ctx, w, h) => {
      const c = api.chart(ctx, w, h, {
        pad: { l: 54, r: 22, t: 42, b: 40 },
        xDomain: [1, 16], yDomain: [0, 1],
        xLabel: "team size N", yLabel: "success at fixed budget", xTicks: 8, yTicks: 4,
      });
      c.axes();
      const bon = bestOfN();
      c.line([[1, bon], [16, bon]], { color: "#d8b25c", width: 1.6, dash: [5, 4] });
      const pts = [];
      let bestN = 1, bestV = -1;
      for (let n = 1; n <= 16; n++) {
        const v = swarmAt(n);
        pts.push([n, v]);
        if (v > bestV) { bestV = v; bestN = n; }
      }
      c.line(pts, { color: "#63b3a4", width: 2.2 });
      c.dots([[bestN, bestV]], { color: "#e0705a", size: 4, ring: true });
      c.legend([{ label: "best-of-N (independent)", color: "#d8b25c" }, { label: "swarm", color: "#63b3a4" }]);
      c.note("best N = " + bestN + " · " + pct(bestV, 1), c.pad.l + 8, 20, { color: "rgba(224,112,90,.85)" });
    });
  }
  function readout() {
    const bon = bestOfN();
    let bestN = 1, bestV = -1;
    for (let n = 1; n <= 16; n++) { const v = swarmAt(n); if (v > bestV) { bestV = v; bestN = n; } }
    const swarm = swarmAt(bestN);
    const cross = swarm > bon;
    ui.set({
      title: "the purse",
      rows: [
        ["budget (attempts)", budget],
        ["solo success per attempt", p0.toFixed(2)],
        ["communication gain", gain.toFixed(2) + "×"],
        ["message overhead", overhead.toFixed(2)],
        ["best-of-N success", pct(bon, 1)],
        ["best swarm size", bestN],
        ["swarm success", pct(swarm, 1)],
      ],
      big: cross ? "+" + ((swarm - bon) * 100).toFixed(1) + "pp" : "NO GAIN",
      note: cross ? "At this budget, coordination buys more than independence." : "At this budget and overhead, independence is the better buy.",
    });
  }
  ui.range({ label: "budget (attempts)", min: 8, max: 256, step: 8, value: budget,
    format: (x) => x.toFixed(0), onInput: (x) => { budget = x; draw(); readout(); } });
  ui.range({ label: "solo success per attempt", min: 0.02, max: 0.6, step: 0.01, value: p0,
    format: (x) => x.toFixed(2), onInput: (x) => { p0 = x; draw(); readout(); } });
  ui.range({ label: "communication gain", min: 1, max: 2.4, step: 0.05, value: gain,
    format: (x) => x.toFixed(2), onInput: (x) => { gain = x; draw(); readout(); } });
  ui.range({ label: "message overhead", min: 0, max: 0.8, step: 0.01, value: overhead,
    format: (x) => x.toFixed(2), onInput: (x) => { overhead = x; draw(); readout(); } });
  onResize(() => { draw(); readout(); });
});
