/* Laboratory 18 · Build Your Own Swarm
   A toy search over 40 doors with a fixed number of looks per agent. It is
   deliberately small enough to reason about: the point is the allocation of
   looks, not a language-model result. */
ManyAsOne.register("buildswarm", (api) => {
  const { ui, paint, onResize, fmt, pct, rng } = api;
  const D = 40;
  const rand = rng(59);
  let N = 4, T = 6, comms = true, reward = 0, trials = 600;

  function simulate(n, t, useComms, indiv) {
    let wins = 0, looks = 0, dup = 0;
    for (let e = 0; e < trials; e++) {
      const prize = Math.floor(rand() * D);
      const seen = new Set();
      let found = false;
      for (let i = 0; i < n && !found; i++) {
        let doors = [];
        if (useComms && !indiv) {
          // divide the doors: agent i takes every n-th door, up to t looks
          for (let k = 0; k < t; k++) doors.push((i + k * n) % D);
        } else {
          // independent (or individually rewarded) searchers choose at random
          const pool = Array.from({ length: D }, (_, d) => d);
          for (let k = 0; k < t; k++) {
            const j = Math.floor(rand() * pool.length);
            doors.push(pool.splice(j, 1)[0]);
          }
        }
        for (const d of doors) {
          if (seen.has(d)) dup++;
          seen.add(d); looks++;
          if (d === prize) { found = true; break; }
        }
        if (found) break;
      }
      if (found) wins++;
    }
    return { success: wins / trials, looks: looks / trials, dup: dup / trials };
  }
  function bestOfN(n, t) {
    return 1 - Math.pow(1 - t / D, n);
  }
  function curve(useComms, indiv) {
    return Array.from({ length: 8 }, (_, i) => [i + 1, simulate(i + 1, T, useComms, indiv).success]);
  }
  function draw() {
    paint((ctx, w, h) => {
      const c = api.chart(ctx, w, h, {
        pad: { l: 54, r: 20, t: 40, b: 40 },
        xDomain: [1, 8], yDomain: [0, 1],
        xLabel: "team size N", yLabel: "success", xTicks: 7, yTicks: 4,
      });
      c.axes();
      const pts = curve(comms, reward === 1);
      c.line(pts, { color: comms ? "#63b3a4" : "#e0705a", width: 2.2 });
      const bon = [[1, bestOfN(1, T)], [8, bestOfN(8, T)]];
      c.line(bon, { color: "#d8b25c", width: 1.4, dash: [5, 4] });
      const cur = simulate(N, T, comms, reward === 1);
      c.dots([[N, cur.success]], { color: "#f5efe2", size: 4, ring: true });
      c.legend([
        { label: comms ? "dividing swarm" : "independent", color: comms ? "#63b3a4" : "#e0705a" },
        { label: "best-of-N", color: "#d8b25c" },
      ]);
      c.note("T = " + T + " looks each · reward " + (reward ? "individual" : "team"), w - 20, 14,
        { color: "rgba(245,239,226,.38)", align: "right" });
    });
  }
  function readout() {
    const cur = simulate(N, T, comms, reward === 1);
    const bon = bestOfN(N, T);
    const looksPerSolve = cur.success > 0 ? cur.looks / cur.success : Infinity;
    ui.set({
      title: "the toy ledger",
      rows: [
        ["looks per agent", T],
        ["team size", N],
        ["channel", comms ? "on" : "off"],
        ["reward", reward ? "individual" : "team"],
        ["success", pct(cur.success, 1)],
        ["best-of-N success", pct(bon, 1)],
        ["looks per attempt", fmt(cur.looks, 1)],
        ["looks per solve", Number.isFinite(looksPerSolve) ? fmt(looksPerSolve, 1) : "—"],
        ["duplicate looks", fmt(cur.dup, 1)],
      ],
      big: pct(cur.success, 1),
      note: comms && reward === 0
        ? "The division covers distinct doors. When N·T ≥ 40, success is certain, but the team still pays for every look until the finder stops it."
        : "Independent searchers can duplicate doors. More agents buy more looks, not necessarily more coverage.",
    });
  }
  ui.range({ label: "agents N", min: 1, max: 8, step: 1, value: N,
    format: (x) => x.toFixed(0), onInput: (x) => { N = x; draw(); readout(); } });
  ui.range({ label: "looks per agent T", min: 2, max: 10, step: 1, value: T,
    format: (x) => x.toFixed(0), onInput: (x) => { T = x; draw(); readout(); } });
  ui.chips(["team reward", "individual reward"], { value: 0, onChange: (i) => { reward = i; draw(); readout(); } });
  ui.toggle({ label: "communication on", value: comms, onChange: (v) => { comms = v; draw(); readout(); } });
  ui.buttons([{ label: "run again", onClick: () => { draw(); readout(); } }]);
  onResize(() => { draw(); readout(); });
});
