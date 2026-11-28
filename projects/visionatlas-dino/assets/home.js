(async function () {
  const s = await VA.init("index");
  if (!s) return;
  const h = s.headline;
  const tokens = await VA.data("tokens");
  const exp = await VA.data("experiments");

  const head = [
    [VA.fmt(h.units, 0), "units", `${VA.fmt(h.heads, 0)} heads + ${VA.fmt(h.neurons, 0)} neurons`],
    ["261", "token positions", "CLS + 4 registers + 256 patches"],
    [VA.fmt(h.census_images, 0), "census images", `${VA.fmt(h.base_images, 0)} on the base checkpoint`],
    [h.probe_best == null ? "—" : VA.fmt(h.probe_best, 3), "best photo probe", h.probe_block == null ? "held-out accuracy" : `block ${h.probe_block}`],
    [VA.fmt(h.exact_units, 0), "exact ablations", `${VA.fmt(h.surrogate_units, 0)} first-order`],
    [((h.outliers_reg ?? 0) - (h.outliers_base ?? 0)).toFixed(2), "outlier Δ", "reg minus base per image"],
  ];
  document.getElementById("stats").innerHTML = head.map(([v, k, n]) =>
    `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div><div class="n">${n}</div></div>`).join("");

  const supported = h.supported_h ?? "—", nulls = h.null_h ?? "—", under = h.underpowered_h ?? "—";
  document.getElementById("abstract").innerHTML = `The base checkpoint exposes <em>${VA.fmt(h.units, 0)}</em> units over a 16×16 patch grid. The register checkpoint adds four learned tokens and changes the grammar, not the weights. This pass measures both, grades each unit on four tiers, and publishes every null beside every claim. Of ${h.hypotheses ?? "—"} pre-registered hypotheses, <em>${supported}</em> are supported, <em>${nulls}</em> are not, and <em>${under}</em> are underpowered.`;
  document.getElementById("abstract-note").textContent = `Corpus: ${VA.fmt(s.meta.n_images, 0)} images across ${Object.keys(s.corpus?.by_domain || {}).join(", ") || "the measured domains"}. Run: ${s.meta.generated || "—"}. Device: ${s.meta.device || "—"}.`;

  // ---------------------------------------------------------------- token viewer
  const samples = tokens.sample || [];
  const sample = samples[0];
  let ck = "reg";
  const depth = (tokens.curves?.reg?.cls || tokens.curves?.reg?.patch_median || []).length || 24;
  let block = depth - 1;
  let selected = 0;
  const grid = document.getElementById("hero-grid");
  const label = document.getElementById("tok-block-label");
  const cap = document.getElementById("tok-cap");
  const slider = document.getElementById("tok-block");

  function renderTokens() {
    if (!sample) { grid.innerHTML = `<div class="no-data">token sample missing</div>`; return; }
    const norms = ck === "base" && sample.norms_base ? sample.norms_base : sample.norms;
    const blockNorms = (norms && norms[block]) ? norms[block].slice(0, 256) : [];
    const reg = ck === "reg" ? 4 : 0;
    const outs = ck === "reg" ? (sample.outliers || []) : [];
    VA.tokenGrid(grid, blockNorms, {
      selected, outliers: outs,
      onPick: (i) => { selected = i; renderTokens(); },
    });
    document.getElementById("tok-block-label").textContent = `${block} / ${depth - 1}`;
    cap.textContent = `block ${block} · ${ck === "reg" ? "register" : "base"} checkpoint`;
    document.getElementById("tok-sel").textContent = `patch ${selected}`;
    document.getElementById("tok-norm").textContent = VA.fmt(blockNorms[selected], 3);
    document.getElementById("tok-out").textContent = `${outs.length} flagged`;
    slider.value = block;
  }
  slider.max = Math.max(0, depth - 1);
  slider.addEventListener("input", () => { block = Number(slider.value); renderTokens(); });
  document.querySelectorAll("#tok-ckpt button").forEach((b) => b.addEventListener("click", () => {
    ck = b.dataset.ck;
    document.querySelectorAll("#tok-ckpt button").forEach((x) => x.classList.toggle("on", x === b));
    renderTokens();
  }));
  renderTokens();

  // ---------------------------------------------------------------- register curve
  const regs = tokens.registers || {};
  const cosCls = regs.cos_to_cls || [], cosAcross = regs.cos_across_images || [];
  const toSeries = (arr, name, color) => ({
    name, color, points: (arr || []).map((v, i) => ({ x: i, y: typeof v === "number" ? v : (Array.isArray(v) ? v[0] : null) })).filter((p) => Number.isFinite(p.y)),
  });
  VA.lineChart(document.getElementById("reg-curve"), [
    toSeries(cosCls, "register ↔ CLS", "#d7a4ff"),
    toSeries(cosAcross, "register ↔ register (across images)", "#63d9c4"),
  ], { height: 190, yDigits: 2, zero: false, xLabel: "block", yLabel: "cosine", legend: false });

  // ---------------------------------------------------------------- findings
  const findings = (s.findings || []).slice(0, 6);
  document.getElementById("findings").innerHTML = findings.length ? findings.map((f) => `
    <div class="finding">
      <div class="fid">${VA.esc(f.id)}</div>
      <h3>${VA.esc(f.title)}</h3>
      <div class="ev">${VA.esc(f.evidence)}${f.n != null ? ` · n = ${VA.fmt(f.n, 0)}` : ""}</div>
      ${VA.status(f.status)}
    </div>`).join("") : `<div class="no-data">No findings payload.</div>`;

  // ---------------------------------------------------------------- doors
  const doors = [
    ["01", "Census", "98,688 units with top stimuli and spatial maps.", "census.html"],
    ["02", "Token laboratory", "Registers, outliers, ablation and sink heads.", "tokens.html"],
    ["03", "Spatial correspondence", "D3 and D4: same-class maps and copy detection.", "spatial.html"],
    ["04", "Probes & geometry", "Tasks, MI matrix, detection, atlas and transforms.", "probes.html"],
    ["05", "Causal census", "Exact ablation against a calibrated surrogate.", "causal.html"],
    ["06", "Broden concepts", "42 concepts at native and upsampled grids.", "concepts.html"],
    ["07", "Pre-registration", "Every hypothesis and its verdict.", "experiments.html"],
    ["08", "Cross-rung", "DINOv2 against CLIP and supervised ViT.", "crossrung.html"],
  ];
  document.getElementById("doors").innerHTML = doors.map(([n, t, d, href]) =>
    `<a class="door" href="${href}"><div class="n">${n}</div><h3>${t}</h3><p>${d}</p></a>`).join("");

  // ---------------------------------------------------------------- programme
  const st = exp.counts || {};
  document.getElementById("programme").innerHTML = (exp.experiments || []).map((e) => {
    const ok = (e.hypotheses || []).filter((h) => h.status === "supported").length;
    const no = (e.hypotheses || []).filter((h) => h.status === "not supported").length;
    return `<a class="exp-card" href="experiments.html#${e.id}" style="display:block;border:0">
      <div class="top"><span class="eid">${e.id}</span><h3 style="font-size:18px">${VA.esc(e.title)}</h3><span style="margin-left:auto" class="cap">${ok} ✓ / ${no} ✕</span></div>
      <div class="verdict" style="border:0;padding:0;margin-top:6px">${VA.esc(e.scope || "")}</div>
    </a>`;
  }).join("");
  const note = document.createElement("div");
  note.className = "cap";
  note.style.marginTop = "12px";
  note.textContent = `${exp.n_experiments} cards · ${exp.n_hypotheses} hypotheses · ${st.supported || 0} supported · ${st.not_supported || 0} null · ${st.underpowered || 0} underpowered`;
  document.getElementById("programme").after(note);
})();
