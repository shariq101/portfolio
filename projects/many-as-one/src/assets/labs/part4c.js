/* Laboratory 17 · The Protocol Observatory
   A schematic model of the paper's reported associations. Success rates and
   failure mixes are calibrated to Appendix E/Table 11, not re-simulated from
   a language model. The point is the shape of the trade-off, not a new result. */
ManyAsOne.register("protocol", (api) => {
  const { ui, paint, onResize, pct } = api;
  const patterns = ["silent", "conversation", "repeated broadcast", "one broadcast"];
  const success = {
    team: [0.08, 0.55, 0.78, 0.93],
    individual: [0.06, 0.25, 0.31, 0.38],
  };
  // failure causes among failures: withheld, sent-never-read, had-all-wrong, dropped/duplicated
  const causes = {
    team: [
      [72, 4, 14, 10],
      [28, 8, 52, 12],
      [12, 4, 76, 8],
      [10, 1, 85, 4],
    ],
    individual: [
      [80, 3, 7, 10],
      [55, 10, 25, 10],
      [45, 8, 38, 9],
      [40, 6, 45, 9],
    ],
  };
  const causeNames = ["withheld", "sent, not read", "had all, wrong", "dropped / dup"];
  const causeColors = ["#e0705a", "#d8b25c", "#6d87c6", "#63b3a4"];
  let pat = 3, reward = 0, N = 4;

  function draw() {
    paint((ctx, w, h) => {
      const left = 26, right = w - 26;
      const top = 32, mid = h * 0.52;
      const step = (right - left) / 4;
      const bw = Math.min(58, step * 0.52);
      const key = reward === 0 ? "team" : "individual";
      const rates = success[key];
      ctx.font = "9.5px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(245,239,226,.45)";
      ctx.fillText("TEAM SUCCESS BY PROTOCOL", left, 10);
      ctx.textAlign = "right";
      ctx.fillText((reward === 0 ? "TEAM REWARD" : "INDIVIDUAL REWARD") + " · N = " + N, right, 10);
      const base = mid - 28;
      for (let i = 0; i < 4; i++) {
        const x = left + step * i + step / 2 - bw / 2;
        const y = base - (base - top - 18) * rates[i];
        ctx.fillStyle = i === pat ? (reward === 0 ? "rgba(99,179,164,.85)" : "rgba(216,178,92,.8)") : "rgba(109,135,198,.28)";
        ctx.fillRect(x, y, bw, base - y);
        ctx.strokeStyle = i === pat ? "rgba(245,239,226,.5)" : "rgba(245,239,226,.12)";
        ctx.strokeRect(x + 0.5, y + 0.5, bw, base - y);
        ctx.fillStyle = "rgba(245,239,226,.82)";
        ctx.font = "11px ui-monospace, Menlo, monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        ctx.fillText(pct(rates[i], 0), x + bw / 2, y - 4);
        ctx.fillStyle = i === pat ? "rgba(245,239,226,.7)" : "rgba(245,239,226,.3)";
        ctx.font = "8.5px ui-monospace, Menlo, monospace";
        ctx.textBaseline = "top";
        patterns[i].split(" ").forEach((word, j) => ctx.fillText(word, x + bw / 2, mid - 22 + j * 10));
      }
      // stacked failure bar for the selected pattern
      const y = mid + 34, bh = 30;
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(245,239,226,.45)";
      ctx.font = "9.5px ui-monospace, Menlo, monospace";
      ctx.fillText("WHY THE FAILURES FAIL · " + patterns[pat].toUpperCase(), left, mid + 12);
      const c = causes[key][pat];
      let x = left;
      const total = c.reduce((a, b) => a + b, 0);
      for (let i = 0; i < 4; i++) {
        const wid = ((right - left) * c[i]) / total;
        ctx.fillStyle = causeColors[i];
        ctx.globalAlpha = 0.78;
        ctx.fillRect(x, y, wid, bh);
        ctx.globalAlpha = 1;
        if (wid > 34) {
          ctx.fillStyle = "#0e1622";
          ctx.font = "10px ui-monospace, Menlo, monospace";
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(c[i] + "%", x + wid / 2, y + bh / 2);
        }
        x += wid;
      }
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.font = "9px ui-monospace, Menlo, monospace";
      let lx = left;
      causeNames.forEach((name, i) => {
        ctx.fillStyle = causeColors[i];
        ctx.fillRect(lx, y + bh + 14, 9, 3);
        ctx.fillStyle = "rgba(245,239,226,.55)";
        ctx.fillText(name, lx + 14, y + bh + 10);
        lx += 14 + ctx.measureText(name).width + 18;
        if (lx > right - 90) { lx = left; }
      });
      ctx.fillStyle = "rgba(245,239,226,.28)";
      ctx.textAlign = "right";
      ctx.fillText("schematic · calibrated to reported associations", right, h - 14);
    });
  }
  function readout() {
    const key = reward === 0 ? "team" : "individual";
    const rate = success[key][pat];
    const c = causes[key][pat];
    let dom = 0;
    for (let i = 1; i < 4; i++) if (c[i] > c[dom]) dom = i;
    const msgs = pat === 0 ? 0 : pat === 1 ? Math.round(N * 1.2) : pat === 2 ? N * (N - 1) : N;
    ui.set({
      title: "protocol ledger",
      rows: [
        ["protocol", patterns[pat]],
        ["reward", reward === 0 ? "team" : "individual"],
        ["agents", N],
        ["estimated success", pct(rate, 0)],
        ["messages per team", msgs],
        ["dominant failure", causeNames[dom] + " · " + c[dom] + "%"],
        ["had all, wrong", c[2] + "% of failures"],
      ],
      big: pct(rate, 0),
      note: dom === 2 ? "The protocol works; the arithmetic does not. Fix the last mile, not the channel." : dom === 0 ? "Someone is still holding a number. The protocol is incomplete." : dom === 1 ? "Messages are sent but not read before submission. The protocol is badly timed." : "Numbers are being dropped or duplicated. Track ownership.",
    });
  }
  ui.chips(patterns, { value: pat, onChange: (i) => { pat = i; draw(); readout(); } });
  ui.chips(["team reward", "individual reward"], { value: 0, onChange: (i) => { reward = i; draw(); readout(); } });
  ui.range({ label: "agents N", min: 2, max: 8, step: 1, value: N,
    format: (x) => x.toFixed(0), onInput: (x) => { N = x; draw(); readout(); } });
  onResize(() => { draw(); readout(); });
});
