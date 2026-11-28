/* Family map: all channels on canvas (15k SVG nodes would crawl), plus R2/R4 panels. */
(async () => {
  const [units, r2, r4] = await Promise.all([
    A.jsonl("data/units.jsonl"), A.json("data/r2.json"), A.json("data/r4.json")]);
  const blocks = [...new Set(units.map(u => u.b))];
  const bidx = new Map(blocks.map((b, i) => [b, i]));
  const count = {}; units.forEach(u => count[u.b] = (count[u.b] || 0) + 1);

  const host = document.querySelector("#family");
  const W = 1180, H = 400, dpr = Math.min(2, devicePixelRatio || 1);
  const cv = document.createElement("canvas");
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.width = "100%"; cv.style.display = "block";
  host.appendChild(cv);
  const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
  const pad = {l: 52, r: 16, t: 16, b: 42};
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const ys = units.map(u => u.sur ?? 0);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const ym = (y1 - y0) * .04; y0 -= ym; y1 += ym;
  const X = u => pad.l + (bidx.get(u.b) + (u.c + .5) / count[u.b]) / blocks.length * iw;
  const Y = v => pad.t + ih - (v - y0) / (y1 - y0) * ih;

  function axes() {
    ctx.clearRect(0, 0, W, H);
    ctx.font = "9px ui-monospace, Menlo, monospace"; ctx.fillStyle = "#7d7a73";
    ctx.strokeStyle = "#20252d"; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const v = y0 + (y1 - y0) * i / 4, y = Y(v);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
      ctx.fillText(v.toFixed(3), 6, y + 3);
    }
    ctx.strokeStyle = "#2c323c"; ctx.beginPath();
    ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, pad.t + ih); ctx.lineTo(W - pad.r, pad.t + ih); ctx.stroke();
    ctx.fillStyle = "#7d7a73";
    blocks.forEach((b, i) => {
      if (i % 2) return;
      ctx.save(); ctx.translate(pad.l + (i + .5) / blocks.length * iw, H - 14);
      ctx.rotate(-Math.PI / 5); ctx.textAlign = "right"; ctx.fillText(b, 0, 0); ctx.restore();
    });
  }
  function draw() {
    axes();
    ctx.globalAlpha = .3;
    units.forEach(u => {
      ctx.fillStyle = A.stageColor(u.s);
      ctx.fillRect(X(u), Y(u.sur ?? 0), 1.6, 1.6);
    });
    ctx.globalAlpha = 1;
    // zero line
    if (y0 < 0 && y1 > 0) {
      ctx.strokeStyle = "#ff7a59"; ctx.setLineDash([4, 4]); ctx.globalAlpha = .5;
      ctx.beginPath(); ctx.moveTo(pad.l, Y(0)); ctx.lineTo(W - pad.r, Y(0)); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    // block medians
    ctx.strokeStyle = "#e9e6df"; ctx.lineWidth = 1.4; ctx.beginPath();
    blocks.forEach((b, i) => {
      const q = units.filter(u => u.b === b).map(u => u.sur ?? 0).sort((a, c) => a - c);
      const med = q[Math.floor(q.length / 2)] ?? 0;
      const x = pad.l + (i + .5) / blocks.length * iw;
      i ? ctx.lineTo(x, Y(med)) : ctx.moveTo(x, Y(med));
    });
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  draw();

  // nearest-point hover
  const tip = document.createElement("div"); tip.className = "tooltip"; document.body.appendChild(tip);
  cv.addEventListener("mousemove", e => {
    const r = cv.getBoundingClientRect();
    const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
    let best = null, bd = 100;
    for (const u of units) {
      const dx = X(u) - mx, dy = Y(u.sur ?? 0) - my, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = u; }
    }
    if (best && bd < 80) {
      tip.style.display = "block";
      tip.innerHTML = `${best.u} · ${best.b}<br>surrogate ${A.fmt(best.sur, 4)}${best.abl?.whole_map ? ` · exact ${A.fmt(best.abl.whole_map.e, 4)}` : ""}`;
      tip.style.left = Math.min(e.clientX + 12, innerWidth - 220) + "px";
      tip.style.top = (e.clientY + 12) + "px";
    } else tip.style.display = "none";
  });
  cv.addEventListener("mouseleave", () => tip.style.display = "none");

  document.querySelector("#r2n").textContent = `${A.fmt(r2.summary?.n)} weights`;
  const pts = r2.points || [];
  const stages = [...new Set(pts.map(p => p.stage))].sort((a, b) => a - b);
  A.hbar(document.querySelector("#prstage"), stages.map(s => {
    const q = pts.filter(p => p.stage === s).map(p => p.pr).sort((a, b) => a - b);
    return {k: `stage ${s}`, v: q[Math.floor(q.length / 2)] ?? 0, c: A.stageColor(s)};
  }), {labelW: 62, W: 360, rowH: 24, fmt: v => A.fmt(v, 1)});

  const comp = (r2.compression || []).slice(0, 16);
  A.hbar(document.querySelector("#compress"), comp.map(c => ({
    k: c.block, v: c.compression, c: c.kind === "reduce" ? "#7cc4ff" : "#ff9d6b"})),
    {labelW: 90, W: 360, rowH: 15, fmt: v => A.fmt(v, 1) + "×"});

  const pc = r4.profile_counts || {};
  A.hbar(document.querySelector("#profiles"), Object.entries(pc).map(([k, v], i) => ({
    k: k.replace(/_/g, " "), v, c: ["#6ee7b7", "#ff9d6b", "#7cc4ff"][i % 3]})),
    {labelW: 120, W: 360, rowH: 26, fmt: v => A.fmt(v)});
})();
