/* Laboratory 14 · The Sorting Swarm
   A protocol simulator, not a language model. Each protocol determines what
   an agent knows before it submits; unknown numbers are guesses. */
ManyAsOne.register("sorting", (api) => {
  const { ui, paint, onResize, pct, rng } = api;
  let seed = 47;
  let rand = rng(seed);
  const protocols = ["silent", "direct notes", "broadcast once", "read-before-send"];
  let N = 6, trials = 400, results = [];

  function sortedEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  function runTrial(proto) {
    const nums = Array.from({ length: N }, () => 1 + Math.floor(rand() * 99));
    const known = nums.map((n, i) => {
      const k = [n];
      if (proto === "broadcast once") {
        for (let j = 0; j < N; j++) if (j !== i) k.push(nums[j]);
      } else if (proto === "direct notes") {
        k.push(nums[(i + 1) % N]);
      } else if (proto === "read-before-send") {
        // a deadlock: each agent waits to read, so each sends only with prob 0.55
        if (rand() < 0.55) for (let j = 0; j < N; j++) if (j !== i) k.push(nums[j]);
      }
      return k;
    });
    let ok = false;
    for (let i = 0; i < N && !ok; i++) {
      const list = [...known[i]];
      while (list.length < N) list.push(1 + Math.floor(rand() * 99));
      list.sort((a, b) => a - b);
      if (sortedEqual(list, [...nums].sort((a, b) => a - b))) ok = true;
    }
    return ok;
  }
  function run() {
    results = protocols.map((p) => {
      let wins = 0;
      for (let t = 0; t < trials; t++) if (runTrial(p)) wins++;
      const msgs = p === "silent" ? 0 : p === "direct notes" ? N : p === "broadcast once" ? N * (N - 1) : Math.round(N * (N - 1) * 0.55);
      return { p, success: wins / trials, msgs };
    });
    draw(); readout();
  }
  function draw() {
    paint((ctx, w, h) => {
      const c = api.chart(ctx, w, h, {
        pad: { l: 52, r: 20, t: 38, b: 56 },
        xDomain: [0, 4], yDomain: [0, 1],
        xLabel: "protocol", yLabel: "team success", xTicks: 4, yTicks: 4,
      });
      c.axes();
      const step = (w - c.pad.l - c.pad.r) / 4;
      const bw = Math.min(74, step * 0.5);
      results.forEach((r, i) => {
        const x = c.pad.l + step * i + step / 2 - bw / 2;
        const y0 = c.sy(0), y1 = c.sy(r.success);
        ctx.fillStyle = i === 2 ? "rgba(99,179,164,.8)" : "rgba(109,135,198,.65)";
        ctx.fillRect(x, y1, bw, Math.abs(y0 - y1));
        ctx.fillStyle = "rgba(245,239,226,.82)";
        ctx.font = "11px ui-monospace, Menlo, monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        ctx.fillText(pct(r.success, 1), x + bw / 2, y1 - 5);
        ctx.fillStyle = "rgba(245,239,226,.45)";
        ctx.font = "8.5px ui-monospace, Menlo, monospace";
        ctx.textBaseline = "top";
        r.p.split(" ").forEach((word, j) => ctx.fillText(word, x + bw / 2, h - c.pad.b + 10 + j * 11));
        ctx.fillStyle = "rgba(245,239,226,.32)";
        ctx.fillText(r.msgs + " msg", x + bw / 2, y1 + 8);
      });
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(245,239,226,.45)";
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.fillText("N = " + N + " · " + trials + " teams per protocol · numbers 1–99", 16, 12);
      ctx.fillStyle = "rgba(245,239,226,.28)";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillText("unknown numbers are guessed", 16, 26);
    });
  }
  function readout() {
    const best = results.reduce((a, b) => (b.success > a.success ? b : a), results[0]);
    const efficient = results.slice().sort((a, b) => {
      const ea = a.success / Math.max(1, a.msgs), eb = b.success / Math.max(1, b.msgs);
      return eb - ea;
    })[0];
    ui.set({
      title: "protocol ledger",
      rows: results.map((r) => [r.p, pct(r.success, 1) + " · " + r.msgs + " msg"]),
      big: best ? best.p.toUpperCase() : "—",
      note: "Most effective: " + (best ? best.p : "—") + ". Most success per message: " + (efficient ? efficient.p : "—") + ". They need not be the same.",
    });
  }
  ui.range({ label: "agents N", min: 2, max: 9, step: 1, value: N,
    format: (x) => x.toFixed(0), onInput: (x) => { N = x; run(); } });
  ui.range({ label: "teams per protocol", min: 100, max: 1000, step: 100, value: trials,
    format: (x) => x.toFixed(0), onInput: (x) => { trials = x; run(); } });
  ui.buttons([
    { label: "run", onClick: run },
    { label: "new seed", onClick: () => { seed += 1; rand = rng(seed); run(); }, ghost: true },
  ]);
  onResize(() => { draw(); readout(); });
  run();
});
