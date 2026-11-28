/* Laboratory 13 · The s³ Machine
   One update, four stages. Eight teams, four agents, token counts, rewards,
   advantages. The colour of a token is the sign of its team's advantage. */
ManyAsOne.register("machine", (api) => {
  const { ui, paint, onResize, fmt, mean, std, rng } = api;
  const G = 8, N = 4;
  const rand = rng(43);
  let p = 0.5, lambda = 0.25, stage = 0, teams = [];

  function sample() {
    teams = [];
    for (let g = 0; g < G; g++) {
      const success = rand() < p ? 1 : 0;
      const tokens = Array.from({ length: N }, () => 0.25 + rand() * 0.75);
      const frac = Math.min(1, tokens.reduce((a, b) => a + b, 0) / N);
      const reward = success * (1 - lambda * frac);
      teams.push({ success, tokens, frac, reward, adv: 0 });
    }
    const rs = teams.map((t) => t.reward);
    const m = mean(rs), s = std(rs);
    teams.forEach((t) => { t.adv = s > 1e-9 ? (t.reward - m) / s : 0; });
    stage = 0;
    draw(); readout();
  }
  function next() {
    stage = (stage + 1) % 4;
    draw(); readout();
  }
  function draw() {
    paint((ctx, w, h) => {
      const left = 54, top = 40, rowH = (h - top - 26) / G;
      const blockW = Math.min(46, (w - left - 210) / N);
      ctx.font = "9px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(245,239,226,.42)";
      ctx.fillText("TEAM", 12, 14);
      ctx.fillText("GENERATED TOKENS  →", left, 14);
      ctx.textAlign = "right";
      ctx.fillText("REWARD", w - 108, 14);
      ctx.fillText("ADVANTAGE", w - 18, 14);
      teams.forEach((t, g) => {
        const y = top + g * rowH;
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(245,239,226,.5)";
        ctx.font = "10px ui-monospace, Menlo, monospace";
        ctx.fillText("g" + (g + 1), left - 10, y + rowH / 2);
        for (let i = 0; i < N; i++) {
          const bw = blockW * t.tokens[i];
          const x = left + i * blockW;
          let color = "rgba(245,239,226,.14)";
          if (stage >= 2) color = t.adv > 1e-9 ? "rgba(99,179,164,.75)" : t.adv < -1e-9 ? "rgba(224,112,90,.65)" : "rgba(245,239,226,.16)";
          ctx.fillStyle = color;
          ctx.fillRect(x + 2, y + 4, Math.max(2, bw - 4), rowH - 9);
          ctx.strokeStyle = "rgba(245,239,226,.12)";
          ctx.strokeRect(x + 2, y + 4, Math.max(2, bw - 4), rowH - 9);
        }
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillStyle = stage >= 1 ? "rgba(245,239,226,.82)" : "rgba(245,239,226,.16)";
        ctx.font = "11px ui-monospace, Menlo, monospace";
        ctx.fillText(stage >= 1 ? t.reward.toFixed(3) : "—", w - 108, y + rowH / 2);
        ctx.fillStyle = stage >= 2 ? (t.adv > 0 ? "#63b3a4" : t.adv < 0 ? "#e0705a" : "rgba(245,239,226,.4)") : "rgba(245,239,226,.16)";
        ctx.fillText(stage >= 2 ? (t.adv >= 0 ? "+" : "") + t.adv.toFixed(2) : "—", w - 18, y + rowH / 2);
      });
      // stage label
      const labels = ["1 · SAMPLE TEAMS", "2 · SCORE EACH TEAM", "3 · NORMALISE WITHIN THE GROUP", "4 · REINFORCE TOKENS BY SIGN"];
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "#d8b25c";
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.fillText(labels[stage], left, h - 18);
      ctx.fillStyle = "rgba(245,239,226,.3)";
      ctx.fillText("success p = " + p.toFixed(2) + " · λ = " + lambda.toFixed(2), w - 220, h - 18);
    });
  }
  function readout() {
    const rs = teams.map((t) => t.reward);
    const m = mean(rs), s = std(rs);
    const pos = teams.filter((t) => t.adv > 1e-9).length;
    const neg = teams.filter((t) => t.adv < -1e-9).length;
    const stages = ["sample", "score", "advantage", "update"];
    ui.set({
      title: "one s³ update",
      rows: [
        ["stage", stages[stage]],
        ["teams × agents", G + " × " + N],
        ["group mean", fmt(m, 3)],
        ["group std", fmt(s, 3)],
        ["positive / negative", pos + " / " + neg],
        ["tied teams", G - pos - neg],
        ["tokens this update", fmt(teams.reduce((a, t) => a + t.tokens.reduce((x, y) => x + y, 0), 0), 1) + " agent-allowances"],
      ],
      big: s < 1e-9 ? "SILENT" : pos + " ↑",
      note: s < 1e-9 ? "Every team tied. The group has no information; the update is zero." : "A team's colour is its advantage. Every token in the team shares it.",
    });
  }
  ui.range({ label: "team success probability", min: 0, max: 1, step: 0.01, value: p,
    format: (x) => x.toFixed(2), onInput: (x) => { p = x; sample(); } });
  ui.range({ label: "token cost λ", min: 0, max: 0.6, step: 0.01, value: lambda,
    format: (x) => x.toFixed(2), onInput: (x) => { lambda = x; sample(); } });
  ui.buttons([
    { label: "next stage", onClick: next },
    { label: "new sample", onClick: sample, ghost: true },
  ]);
  onResize(() => { draw(); readout(); });
  sample();
});
