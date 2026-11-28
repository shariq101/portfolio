/* Spatial explorer: stride-scaled footprint, corpus density, ERF, stimuli. */
(async () => {
  const [units, spatial, erf, r3, stim] = await Promise.all([
    A.jsonl("data/units.jsonl"), A.json("data/spatial.json"),
    A.json("data/erf.json"), A.json("data/r3.json"), A.json("data/stimuli.json")]);
  const by = new Map(units.map(u => [u.u, u]));
  const r3m = new Map(r3.units.map(u => [u.u, u]));
  const keys = Object.keys(spatial).sort((a, b) => {
    const A1 = by.get(a), B1 = by.get(b);
    return A1.s - B1.s || A1.b.localeCompare(B1.b) || A1.c - B1.c;
  });
  const sel = document.querySelector("#unit");
  keys.forEach(k => { const o = document.createElement("option"); o.value = k; o.textContent = k; sel.appendChild(o); });

  const W = 250;
  function footprint(u, svgHost) {
    const n = u.grid, px = W / n;
    const cell = u.s === 0 ? [Math.floor(n / 2), Math.floor(n / 2)] : [Math.floor(n * .45), Math.floor(n * .45)];
    let lines = "";
    for (let i = 0; i <= n; i++) {
      lines += `<line x1="${i * px}" y1="0" x2="${i * px}" y2="${W}" stroke="#20252d" stroke-width="${i % 7 === 0 ? 1 : .4}"/>`;
      lines += `<line x1="0" y1="${i * px}" x2="${W}" y2="${i * px}" stroke="#20252d" stroke-width="${i % 7 === 0 ? 1 : .4}"/>`;
    }
    svgHost.innerHTML = `<svg viewBox="-8 -8 ${W + 16} ${W + 16}" class="chart" style="max-width:${W + 20}px">
      <rect x="-8" y="-8" width="${W + 16}" height="${W + 16}" fill="#0a0c0f" stroke="#2c323c"/>
      ${lines}
      <rect x="${cell[0] * px}" y="${cell[1] * px}" width="${px}" height="${px}" fill="rgba(217,255,75,.35)" stroke="#d9ff4b"/>
      <text x="${W / 2}" y="${W + 14}" text-anchor="middle">input ${256}px · ${n}×${n} cells · ${u.stride}px/cell</text>
    </svg>`;
  }

  function render(k) {
    const u = by.get(k), d = spatial[k], e = erf[k], m = r3m.get(k);
    document.querySelector("#facts").textContent =
      `${u.b} · channel ${u.c} · stage ${u.s} · ${A.fmt(u.mean, 2)} mean · ${A.pct(u.act)} active`;
    A.heat(document.querySelector("#heat"), d, {cell: 30, tip: v => `density ${v.toFixed(3)}`});
    document.querySelector("#gridlab").textContent = `${u.grid}×${u.grid} · stride ${u.stride}`;
    footprint(u, document.querySelector("#footprint"));
    document.querySelector("#bm").innerHTML =
      `<span class="chip ${u.border > .5 ? "no" : "desc"}">border ${A.fmt(u.border, 2)}</span>`;
    document.querySelector("#borderv").textContent = A.fmt(u.border, 3);
    document.querySelector("#ringv").textContent = m ? A.fmt(m.ring_share, 3) : "—";
    document.querySelector("#erfv").textContent = e?.area_frac != null ? A.fmt(e.area_frac, 4) : "not sampled";
    document.querySelector("#aliasv").textContent = m?.alias_z != null ? A.fmt(m.alias_z, 2) : "—";
    const s = stim[k] || [];
    document.querySelector("#stim").innerHTML = s.length ? s.slice(0, 4).map(x => `
      <figure><img src="assets/${x.path}" style="width:100%;display:block;border:1px solid var(--line)">
      <figcaption class="tiny muted" style="margin-top:5px">${x.side} · act ${A.fmt(x.act, 1)} · cell ${x.row},${x.col}</figcaption></figure>`).join("")
      : '<p class="tiny muted">No saved crops: this unit was outside the top-k stimulus sample.</p>';
    if (e?.map14) {
      A.heat(document.querySelector("#erf"), e.map14, {
        cell: 15, color: t => `rgba(110,231,183,${(.04 + t * .96).toFixed(3)})`,
        tip: v => `ERF energy ${v.toFixed(2)}`});
    } else {
      document.querySelector("#erf").innerHTML =
        '<p class="tiny muted">No ERF for this unit: it was outside the eight-units-per-block gradient sample, or it is a global head unit.</p>';
    }
  }

  sel.addEventListener("change", e => render(e.target.value));
  const start = keys.find(k => erf[k] && (stim[k] || []).length) || keys[0];
  if (start) { sel.value = start; render(start); }
})();
