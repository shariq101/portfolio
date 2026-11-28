(async function () {
  const s = await VA.init("causal");
  if (!s) return;
  const c = await VA.data("causal");
  const h = s.headline;
  const cal = c.calibration || {}, q = c.quadrants || {}, ex = c.exact || {}, su = c.surrogate || {};
  let rankMode = "ef";

  const kp = [
    [VA.fmt(ex.n_units_measured, 0), "exact ablations", `${ex.n_images || "—"} held-out photos`],
    [cal.spearman == null ? "—" : VA.fmt(cal.spearman, 3), "surrogate ρ", `n = ${cal.n ?? "—"}`],
    [VA.fmt(q.both, 0), "detect &amp; write", `thresholds ${q.detect_thr} / ${q.effect_thr}`],
    [VA.fmt(ex.mean_abs, 4), "mean |exact|", "probe-margin change"],
  ];
  document.getElementById("ca-kpis").innerHTML = kp.map(([v, k, n]) => `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`).join("");

  // ---------------------------------------------------------------- calibration scatter
  const pts = (c.scatter || []).map((p) => ({
    x: Number(p.s), y: Number(p.e), id: p.id, p: p.p, color: p.p === "h" ? "#d7a4ff" : "#63d9c4",
  }));
  VA.scatter(document.getElementById("scatter"), pts, {
    height: 330, xLabel: "first-order surrogate", yLabel: "exact ablation", diagonal: true,
    xMin: -0.1, xMax: Math.max(1, ...pts.map((p) => p.x)), yMin: -0.1, yMax: Math.max(1, ...pts.map((p) => p.y)),
    tip: (p) => `<b>${p.id}</b><br>surrogate ${VA.fmt(p.x, 4)}<br>exact ${VA.fmt(p.y, 4)}`,
    onClick: (p) => VA.unitDrawer(p.id),
  });
  document.getElementById("scatter-cap").textContent = `${pts.length} units measured both ways`;
  VA.barChart(document.getElementById("cal-block"), (cal.by_block || []).map((b) => ({
    label: `block ${b.block}`, value: b.spearman, color: b.spearman >= 0 ? "#b8f24a" : "#ef7d7d", note: `n ${b.n}`,
  })), { digits: 3 });
  document.getElementById("rho").textContent = VA.fmt(cal.spearman, 3);
  document.getElementById("cal-n").textContent = VA.fmt(cal.n, 0);
  document.getElementById("cal-note").innerHTML = cal.spearman == null ? "No calibration artifact." :
    `The surrogate is a ranking instrument, not a replacement. At ρ = ${VA.fmt(cal.spearman, 3)}, a top-ranked unit still needs its exact check before it is called causal.`;

  // ---------------------------------------------------------------- quadrants
  const qitems = [
    { label: "detect only", value: q.detect_only, color: "#d7a4ff" },
    { label: "write only", value: q.write_only, color: "#f0b45e" },
    { label: "both", value: q.both, color: "#b8f24a" },
    { label: "neither", value: q.neither, color: "#646a78" },
  ].filter((x) => x.value != null);
  VA.barChart(document.getElementById("quad-bars"), qitems, { digits: 0 });
  const total = qitems.reduce((a, b) => a + b.value, 0) || 1;
  document.getElementById("quad-copy").innerHTML = `<p class="small muted"><b>detect only</b> — the unit carries the class in its response, but zeroing it does not move the probe. <b>write only</b> — the probe reads it, but the class is not linearly detectable from its own response. <b>both</b> — the strongest causal candidates. <b>neither</b> — no evidence at these thresholds.</p>
    <div class="rolebar" style="margin-top:12px">${qitems.map((x) => `<i style="width:${x.value / total * 100}%;background:${x.color}" title="${x.label}: ${x.value}"></i>`).join("")}</div>`;
  document.getElementById("quad-thr").textContent = `detect AUC > ${q.detect_thr} · write effect > ${q.effect_thr} · n = ${VA.fmt(q.n, 0)}`;

  // ---------------------------------------------------------------- top table
  const exactMap = new Map(pts.map((p) => [p.id, p.y]));
  function drawTop() {
    const tbody = document.querySelector("#top tbody");
    if (rankMode === "ef") {
      const rows = (c.top || []).slice().sort((a, b) => Math.abs(b.ef || 0) - Math.abs(a.ef || 0)).slice(0, 50);
      tbody.innerHTML = rows.map((r) => `<tr class="row"><td><button class="unit-link" data-unit="${r.i}">${r.i}</button></td><td>${r.p}</td><td class="num">${r.b}</td>
        <td class="num">${VA.fmt(r.ef, 4)}</td><td class="num">${exactMap.has(r.i) ? VA.fmt(exactMap.get(r.i), 4) : "—"}</td><td class="num">${VA.fmt(r.au, 3)}</td><td>${VA.grade(r.gr)}</td><td>${VA.esc(r.co || "—")}</td></tr>`).join("");
      document.getElementById("rank-note").textContent = `${rows.length} rows · sorted by |surrogate|`;
    } else {
      const rows = pts.slice().sort((a, b) => Math.abs(b.y) - Math.abs(a.y)).slice(0, 50);
      tbody.innerHTML = rows.map((r) => `<tr class="row"><td><button class="unit-link" data-unit="${r.id}">${r.id}</button></td><td>${r.p === "h" ? "head" : "neuron"}</td><td class="num">—</td>
        <td class="num">${VA.fmt(r.x, 4)}</td><td class="num">${VA.fmt(r.y, 4)}</td><td class="num">—</td><td>—</td><td>—</td></tr>`).join("");
      document.getElementById("rank-note").textContent = `${rows.length} exact units · sorted by |exact|`;
    }
    VA.bindUnitLinks(tbody);
  }
  document.querySelectorAll("#rank button").forEach((b) => b.addEventListener("click", () => {
    rankMode = b.dataset.r;
    document.querySelectorAll("#rank button").forEach((x) => x.classList.toggle("on", x === b));
    drawTop();
  }));
  drawTop();

  // ---------------------------------------------------------------- dose
  const dose = c.dose || {};
  const doses = dose.curves || [];
  const sel = document.getElementById("dose-unit");
  sel.innerHTML = (dose.unit_ids || doses.map((_, i) => `unit ${i}`)).map((id, i) => `<option value="${i}">${id}</option>`).join("");
  function drawDose() {
    const i = Number(sel.value || 0);
    const curve = doses[i] || [];
    VA.lineChart(document.getElementById("dose"), [{ name: "margin drop", color: "#b8f24a", points: curve.map((v, j) => ({ x: dose.gains?.[j] ?? j, y: v })) }], {
      height: 230, zero: true, xLabel: "mask gain", yLabel: "margin drop", yDigits: 3,
    });
  }
  sel.addEventListener("change", drawDose); drawDose();

  // ---------------------------------------------------------------- histogram
  if (c.hist) {
    const counts = c.hist.counts || [], edges = c.hist.edges || [];
    const points = counts.map((v, i) => ({ x: (edges[i] + edges[i + 1]) / 2, y: v }));
    VA.lineChart(document.getElementById("hist"), [{ name: "units", color: "#63d9c4", points }], { height: 230, zero: true, xLabel: "surrogate effect", yLabel: "count", yDigits: 0, xTicks: 5 });
  } else document.getElementById("hist").innerHTML = `<div class="no-data">No surrogate histogram.</div>`;

  // ---------------------------------------------------------------- controls
  function conditions(obj) {
    const cond = obj?.conditions || {};
    return Object.entries(cond).filter(([k]) => k !== "baseline").map(([k, v]) => ({
      label: k.replace(/_/g, " "),
      value: v.margin_delta != null ? v.margin_delta : (v.cos_to_base != null ? v.cos_to_base - 1 : null),
      color: k.includes("outlier") || k.includes("register") ? "#f0b45e" : "#63d9c4",
      note: `cos ${VA.fmt(v.cos_to_base, 5)} · acc ${VA.fmt(v.accuracy, 3)}`,
    })).filter((x) => x.value != null);
  }
  const rz = conditions(c.register_zero), oz = conditions(c.outlier_zero);
  if (rz.length) VA.barChart(document.getElementById("regzero"), rz, { digits: 4, zero: true });
  else document.getElementById("regzero").innerHTML = `<div class="no-data">No register-zero artifact.</div>`;
  if (oz.length) VA.barChart(document.getElementById("outzero"), oz, { digits: 4, zero: true });
  else document.getElementById("outzero").innerHTML = `<div class="no-data">No matched outlier control: the 6-SD threshold found too few high-norm patches on this slice.</div>`;
})();
