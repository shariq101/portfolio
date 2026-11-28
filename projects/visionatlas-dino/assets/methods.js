(async function () {
  const s = await VA.init("methods");
  if (!s) return;
  const d = await VA.data("experiments");
  const site = s.site || {};
  const meta = site.meta || {};
  const exps = d.experiments || [];
  const get = (o, path) => path.split(".").reduce((a, k) => a?.[k], o);
  document.querySelectorAll("[data-site-key]").forEach((n) => {
    const v = get(site, n.dataset.siteKey);
    if (v !== undefined) n.textContent = v;
  });

  document.getElementById("me-kpis").innerHTML = [
    [meta.params ? (meta.params / 1e6).toFixed(0) + "M" : "—", "parameters", "ViT-L/14"],
    [meta.units ? VA.fmt(meta.units, 0) : "98,688", "units in census", "24 × (16 + 4096)"],
    [meta.n_images ?? "—", "images", "five domains"],
    [d.n_hypotheses ?? "—", "hypotheses", "pre-registered"],
  ].map(([v, k, n]) => `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`).join("");

  // ---------------------------------------------------------------- checkpoints
  const ck = [
    { id: "base", label: "DINOv2 ViT-L/14", tokens: 257, regs: 0, off: 0.1, aa: false, note: "The original release. CLS + 256 patches." },
    { id: "reg", label: "DINOv2 ViT-L/14 + registers", tokens: 261, regs: 4, off: 0.0, aa: true, note: "Four register tokens inserted after CLS, before patches." },
  ];
  let active = "base";
  function drawCk() {
    document.getElementById("ckpts").innerHTML = ck.map((c) => `<button class="ck ${active === c.id ? "on" : ""}" data-id="${c.id}">
      <span class="cap">${c.id}</span><b>${c.tokens}</b><span class="cap">tokens</span></button>`).join("");
    const c = ck.find((x) => x.id === active);
    document.getElementById("ckpt-detail").innerHTML = `<div class="mini" style="grid-template-columns:1fr 1fr">
      <div class="m"><div class="k">registers</div><div class="v">${c.regs}</div></div>
      <div class="m"><div class="k">tokens</div><div class="v">${c.tokens}</div></div>
      <div class="m"><div class="k">interp offset</div><div class="v">${c.off}</div></div>
      <div class="m"><div class="k">antialias</div><div class="v">${c.aa ? "true" : "false"}</div></div>
    </div><div class="cap" style="margin-top:8px">${c.note}</div>`;
    document.querySelectorAll(".ck").forEach((b) => b.addEventListener("click", () => { active = b.dataset.id; drawCk(); }));
  }
  drawCk();

  // ---------------------------------------------------------------- corpus
  const dom = site.corpus?.by_domain || { photo: 600, texture: 230, face: 120, graphics: 80, text: 60 };
  const domOrder = ["photo", "texture", "face", "graphics", "text"];
  const domColor = { photo: "#b8f24a", texture: "#63d9c4", face: "#f0b45e", graphics: "#d7a4ff", text: "#ef7d7d" };
  VA.barChart(document.getElementById("corpus-bars"), domOrder.filter((k) => dom[k] != null).map((k) => ({
    label: k, value: dom[k], color: domColor[k] || "#63d9c4",
  })), { digits: 0 });

  // ---------------------------------------------------------------- instruments
  document.getElementById("instruments").innerHTML = exps.map((e) => `<article class="exp-card">
    <div class="top"><span class="eid">${VA.esc(e.id)}</span><h3>${VA.esc(e.title)}</h3><span class="cap" style="margin-left:auto">${VA.esc(e.scope || "")}</span></div>
    <div class="q">${VA.esc(e.question || "")}</div>
    <div class="cap">${(e.hypotheses || []).map((h) => `<span class="pill">${h.id}</span>`).join(" ")}</div>
  </article>`).join("");

  // ---------------------------------------------------------------- stages
  const stages = meta.stages || [];
  document.getElementById("stages").innerHTML = stages.map((st) => `<div class="stage-row"><span>${VA.esc(st.name)}</span><span class="cap">${VA.fmt(st.seconds, 1)} s</span><span>${st.ok ? "<span class=\"dot ok\"></span>" : "<span class=\"dot bad\"></span>"}</span></div>`).join("") || `<div class="no-data">No stage ledger.</div>`;

  // ---------------------------------------------------------------- hashes
  const hashes = meta.hashes || {};
  const rows = Object.entries(hashes);
  document.getElementById("hashes").innerHTML = rows.length ? rows.map(([k, v]) => `<tr><td>${VA.esc(k)}</td><td class="mono" style="font-size:11px">${VA.esc(String(v))}</td><td class="n">—</td></tr>`).join("") : `<tr><td colspan="3" class="muted">Hashes are written by the Kaggle export stage; this local artifact carries an empty ledger.</td></tr>`;
})();
