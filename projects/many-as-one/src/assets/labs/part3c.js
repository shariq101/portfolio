/* Laboratory 12 · The Async Orchestra
   A discrete-event Gantt chart. Agents work in slots; one discovery travels
   with latency. The chart is the argument: time is a resource like any other. */
ManyAsOne.register("orchestra", (api) => {
  const { ui, paint, onResize, fmt, pct } = api;
  const W = 12;
  let N = 8, slots = 3, latency = 0, messaging = true;
  let rows = [], makespan = 0, totalWork = 0, saved = 0;

  function simulate() {
    const progress = Array(N).fill(0);
    const start = Array(N).fill(-1);
    const finish = Array(N).fill(null);
    const messageAt = Array(N).fill(null);
    const received = Array(N).fill(false);
    let t = 0;
    const discoverer = Math.floor(N / 2);
    while (progress.some((p) => p < W) && t < 500) {
      // schedule the discovery when the discoverer reaches the halfway point
      if (messaging && messageAt[discoverer] === null && progress[discoverer] >= W / 2) {
        messageAt[discoverer] = t + latency;
      }
      // deliver messages
      for (let i = 0; i < N; i++) {
        if (messageAt[i] !== null && t >= messageAt[i] && !received[i]) {
          received[i] = true;
          for (let j = 0; j < N; j++) {
            if (j !== i && finish[j] === null && progress[j] > W / 2) {
              progress[j] = Math.min(W, progress[j] + 2);
              saved += 2;
            }
          }
        }
      }
      // choose up to `slots` unfinished agents and advance them
      let active = 0;
      for (let i = 0; i < N && active < slots; i++) {
        if (finish[i] !== null) continue;
        if (start[i] < 0) start[i] = t;
        progress[i]++;
        active++;
        if (progress[i] >= W) finish[i] = t + 1;
      }
      t++;
    }
    rows = progress.map((p, i) => ({
      start: start[i] < 0 ? 0 : start[i],
      finish: finish[i] === null ? t : finish[i],
      done: finish[i] !== null,
    }));
    makespan = Math.max(...rows.map((r) => r.finish));
    totalWork = rows.reduce((s, r) => s + (r.finish - r.start), 0);
    draw(); readout();
  }
  function draw() {
    paint((ctx, w, h) => {
      const pad = { l: 58, r: 22, t: 34, b: 36 };
      const tw = w - pad.l - pad.r;
      const rowH = Math.min(24, (h - pad.t - pad.b) / N);
      const maxT = Math.max(10, makespan);
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("agent", 12, 12);
      ctx.textAlign = "right";
      ctx.fillText("time →", w - 20, 12);
      for (let i = 0; i < N; i++) {
        const y = pad.t + i * rowH;
        const r = rows[i];
        ctx.fillStyle = "rgba(245,239,226,.04)";
        ctx.fillRect(pad.l, y, tw, rowH - 3);
        const x0 = pad.l + (r.start / maxT) * tw;
        const x1 = pad.l + (r.finish / maxT) * tw;
        ctx.fillStyle = i === Math.floor(N / 2) ? "rgba(216,178,92,.75)" : "rgba(109,135,198,.65)";
        ctx.fillRect(x0, y + 1, Math.max(1, x1 - x0), rowH - 5);
        ctx.fillStyle = "rgba(245,239,226,.55)";
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText("" + (i + 1), pad.l - 10, y + rowH / 2);
      }
      // ticks
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (let k = 0; k <= 4; k++) {
        const x = pad.l + (k / 4) * tw;
        ctx.strokeStyle = "rgba(245,239,226,.12)";
        ctx.beginPath(); ctx.moveTo(x, pad.t - 4); ctx.lineTo(x, pad.t + N * rowH); ctx.stroke();
        ctx.fillStyle = "rgba(245,239,226,.35)";
        ctx.fillText("" + Math.round((k / 4) * maxT), x, pad.t + N * rowH + 4);
      }
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText((messaging ? "one discovery" : "no messages") + " · latency " + latency +
        " · " + slots + " slot" + (slots > 1 ? "s" : ""), pad.l, 12);
    });
  }
  function readout() {
    const util = totalWork / Math.max(1, makespan * slots);
    ui.set({
      title: "schedule",
      rows: [
        ["agents", N],
        ["server slots", slots],
        ["message latency", latency],
        ["makespan", makespan + " ticks"],
        ["work saved", saved + " units"],
        ["slot utilisation", pct(util, 0)],
        ["serial baseline", N * W + " ticks"],
      ],
      big: makespan + "t",
      note: messaging ? "The message is worth its latency only if it arrives before the recipients finish." : "No channel: nothing to wait for, and nothing to save.",
    });
  }
  ui.range({ label: "agents", min: 2, max: 12, step: 1, value: N,
    format: (x) => x.toFixed(0), onInput: (x) => { N = x; simulate(); } });
  ui.range({ label: "server slots", min: 1, max: 6, step: 1, value: slots,
    format: (x) => x.toFixed(0), onInput: (x) => { slots = x; simulate(); } });
  ui.range({ label: "message latency", min: 0, max: 24, step: 1, value: latency,
    format: (x) => x.toFixed(0), onInput: (x) => { latency = x; simulate(); } });
  ui.toggle({ label: "a discovery is shared", value: messaging,
    onChange: (v) => { messaging = v; simulate(); } });
  onResize(simulate);
  simulate();
});
