(async function () {
  const s = await VA.init("crossrung");
  if (!s) return;
  const d = await VA.data("d2");
  const profiles = d.profiles || {};
  const meta = d.meta || {};
  const shorts = Object.keys(profiles);
  const colors = { dino: "#b8f24a", clip: "#d7a4ff", vit: "#f0b45e" };
  const names = { dino: "DINOv2 ViT-L/14", clip: "CLIP ViT-L/14", vit: "ViT-B/16 supervised" };
  document.getElementById("d2-n").textContent = d.n_images ?? "—";

  const hasClip = shorts.includes("clip"), hasVit = shorts.includes("vit");
  const clean = (d.pairs || []).find((p) => (p.a === "clip" && p.b === "dino") || (p.a === "dino" && p.b === "clip"));
  const kp = [
    [shorts.length, "poles measured", shorts.map((x) => names[x] || x).join(" · ")],
    [hasClip ? "yes" : "no", "clean L/L pair", hasClip ? "CLIP vs DINOv2" : "CLIP absent in this artifact"],
    [hasVit ? "yes" : "no", "block-matched ViT", hasVit ? "12 vs 24 blocks" : "ViT absent in this artifact"],
    [clean ? VA.fmt(clean.corr?.head_cls_mass, 2) : "—", "CLS-mass ρ", "clean pair, 24 blocks"],
  ];
  document.getElementById("d2-kpis").innerHTML = kp.map(([v, k, n]) => `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`).join("");
  document.getElementById("d2-note").textContent = `${shorts.length} pole${shorts.length === 1 ? "" : "s"} measured on ${d.n_images || "—"} images. ${d.limits?.[0] || ""}`;

  document.getElementById("poles").innerHTML = shorts.map((k) => {
    const p = profiles[k] || {};
    const active = (p.neuron_active || []).filter(Number.isFinite);
    const ent = (p.neuron_entropy || []).filter(Number.isFinite);
    return `<div class="panel"><div class="ph"><h3>${names[k] || k}</h3><span class="cap">${meta[k]?.depth || "—"} blocks</span></div>
      <div class="mini" style="grid-template-columns:1fr 1fr">
        <div class="m"><div class="k">mean active</div><div class="v">${active.length ? VA.fmt(active.reduce((a, b) => a + b, 0) / active.length, 3) : "—"}</div></div>
        <div class="m"><div class="k">mean entropy</div><div class="v">${ent.length ? VA.fmt(ent.reduce((a, b) => a + b, 0) / ent.length, 2) : "—"}</div></div>
      </div>
      <div class="cap" style="margin-top:10px">${meta[k]?.name || names[k] || k}</div></div>`;
  }).join("");

  const metrics = [
    ["neuron_active", "neuron active fraction"], ["neuron_entropy", "neuron entropy"],
    ["neuron_mean", "mean neuron value"], ["head_entropy", "head entropy"],
    ["head_cls_mass", "head CLS mass"], ["head_local", "head local mass"], ["head_sink", "head sink mass"],
  ];
  document.getElementById("profiles").innerHTML = metrics.map(([key, label]) => `<div class="panel"><div class="ph"><h3>${label}</h3><span class="cap">by block</span></div><div id="p-${key}"></div></div>`).join("");
  metrics.forEach(([key]) => {
    const series = shorts.map((k) => ({
      name: names[k] || k, color: colors[k] || "#8b8f9c",
      points: (profiles[k]?.[key] || []).map((v, i) => ({ x: i, y: v })).filter((p) => Number.isFinite(p.y)),
    })).filter((x) => x.points.length);
    VA.lineChart(document.getElementById(`p-${key}`), series, { height: 180, zero: key === "neuron_mean", xLabel: "block", yDigits: 3, legend: true });
  });

  // ---------------------------------------------------------------- roles
  // Heads and neurons are clustered separately: their feature blocks are
  // disjoint, so one pooled k-means only recovers the population split.
  const roles = d.roles || {};
  const roleHost = document.getElementById("roles");
  const roleCols = ["#b8f24a", "#63d9c4", "#f0b45e", "#d7a4ff"];
  const roleKeys = Object.keys(roles);
  const roleShown = roleKeys.filter((k) => roles[k] && roles[k].head);
  if (roleShown.length) {
    const bars = roleShown.map((k) => {
      const r = roles[k];
      const st = (d.role_stability || {})[k] || {};
      const row = (label, arr) => {
        const total = arr.reduce((a, b) => a + b, 0) || 1;
        return `<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:4px"><span class="cap">${names[k] || k} · ${label}</span><span class="cap">${arr.join(" / ")}</span></div>
          <div class="rolebar">${arr.map((v, i) => `<i style="width:${v / total * 100}%;background:${roleCols[i % 4]}" title="cluster ${i}: ${v} units"></i>`).join("")}</div></div>`;
      };
      return `<div style="margin-bottom:18px">${row("heads", r.head || [])}${row("neurons", r.neuron || [])}
        <div class="cap">reproducibility, mean ARI across 8 seeds: heads ${VA.fmt(st.head, 2)} · neurons ${VA.fmt(st.neuron, 2)}</div></div>`;
    }).join("");
    const dropped = roleShown.map((k) => {
      const c = (d.role_columns || {})[k] || {};
      const dH = (c.head?.dropped || []), dN = (c.neuron?.dropped || []);
      return (dH.length || dN.length)
        ? `<div class="cap">${names[k] || k}: dropped because the column was missing or constant in the artifact — heads ${dH.join(", ") || "none"}; neurons ${dN.join(", ") || "none"}.</div>`
        : "";
    }).join("");
    const absent = roleKeys.filter((k) => !(roles[k] && roles[k].head));
    roleHost.innerHTML = bars + `<div class="legend-inline">${["cluster 0", "cluster 1", "cluster 2", "cluster 3"].map((l, i) => `<span><i style="background:${roleCols[i]}"></i>${l}</span>`).join("")}</div>
      <div class="cap" style="margin-top:8px">Cluster ids are arbitrary and fitted separately inside each pole. A JS divergence between these vectors is a distribution comparison, not a role ontology.</div>
      ${dropped}
      ${absent.length ? `<div class="cap" style="margin-top:6px">No role histogram for ${absent.map((k) => names[k] || k).join(" and ")}: the pole's unit table was not exported by this run.</div>` : ""}`;
  } else roleHost.innerHTML = `<div class="no-data">No role clustering in this artifact.</div>`;

  // ---------------------------------------------------------------- pairs
  const pairs = d.pairs || [];
  // the payload labels the pair by argument order; the CLIP/DINO pair is the
  // only shape-matched one whichever way round it was emitted
  const noteOf = (p) => ([p.a, p.b].sort().join("-") === "clip-dino" ? "shape-matched" : (p.note || ""));
  document.querySelector("#pairs tbody").innerHTML = pairs.map((p) => `<tr><td>${p.a} ↔ ${p.b}</td><td>${VA.esc(noteOf(p))}</td><td class="n" title="${VA.esc(p.role_reason || "")}">${p.js_roles == null ? "—" : VA.fmt(p.js_roles, 3)}</td><td class="n">${VA.fmt(p.corr?.neuron_active, 3)}</td><td class="n">${VA.fmt(p.corr?.head_entropy, 3)}</td><td class="n">${VA.fmt(p.corr?.head_cls_mass, 3)}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">No pair measured: at least two poles are required.</td></tr>`;
  document.getElementById("missing").innerHTML = !hasClip || !hasVit
    ? `<b>Missing poles, reported not faked.</b><br>The clean CLIP-L vs DINOv2-L pair ${hasClip ? "is present" : "was not measured in this artifact"}, and the supervised ViT-B/16 pole ${hasVit ? "is present" : "was not measured"}. The page renders the poles that exist and leaves the rest empty. Install <code>open_clip_torch</code> (CLIP) or torchvision (ViT) and re-run D2 to populate them.`
    : `<b>All three poles present.</b><br>The L/L pair is shape-matched; ViT-B/16 is block-matched and its correlations are labelled as approximations.`;
})();
