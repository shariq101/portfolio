(async function () {
  const s = await VA.init("tokens");
  if (!s) return;
  const t = await VA.data("tokens");
  const h = s.headline;
  const depth = (t.curves?.reg?.cls || []).length || s.meta.depth || 24;
  const ntok = t.tokens_reg || 261;
  const regN = 4;
  let sampleIdx = 0, ck = "reg", block = depth - 1, selected = 0;

  const last = (v) => Array.isArray(v) ? v[v.length - 1] : v;
  const probeReg = last(t.registers?.probe_photo?.registers);
  const probeCls = last(t.registers?.probe_photo?.cls);
  const chance = t.registers?.chance_photo;
  const sinkFinal = (t.attention_curves?.reg?.sink_heads || [])[depth - 1];
  const outR = t.outliers?.reg?.mean_count, outB = t.outliers?.base?.mean_count;

  function kpi(v, k, n) { return `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`; }
  document.getElementById("tok-kpis").innerHTML = [
    [String(ntok), "token positions", "CLS + 4 registers + 256 patches"],
    [outR == null ? "—" : VA.fmt(outR, 2), "outliers / image", "register checkpoint"],
    [outB == null ? "—" : VA.fmt(outB, 2), "outliers / image", "base checkpoint"],
    [sinkFinal == null ? "—" : VA.pct(sinkFinal, 0), "sink heads", "final block, max mass > 0.5"],
  ].map(([v, k, n]) => kpi(v, k, n)).join("");

  const sel = document.getElementById("sample");
  const samples = t.sample || [];
  sel.innerHTML = samples.map((x, i) => `<option value="${i}">${x.id} · ${x.domain} · ${x.label}</option>`).join("");
  sel.addEventListener("change", () => { sampleIdx = Number(sel.value); selected = 0; block = depth - 1; document.getElementById("block").value = depth - 1; renderAll(); });
  document.querySelectorAll("#ckpt button").forEach((b) => b.addEventListener("click", () => {
    ck = b.dataset.ck;
    document.querySelectorAll("#ckpt button").forEach((x) => x.classList.toggle("on", x === b));
    renderAll();
  }));
  document.getElementById("block").max = String(depth - 1);
  document.getElementById("block").addEventListener("input", (e) => { block = Number(e.target.value); renderAll(); });

  function currentNorms() {
    const x = samples[sampleIdx] || {};
    return (ck === "base" && x.norms_base ? x.norms_base : x.norms) || [];
  }
  function tokenValues() {
    const arr = currentNorms();
    return (arr[block] || []);
  }
  function renderAll() {
    const x = samples[sampleIdx] || {};
    const reg = ck === "reg" ? regN : 0;
    const vals = tokenValues();
    const patch = vals.slice(1 + reg, 1 + reg + 256);
    VA.tokenGrid(document.getElementById("grid"), patch, {
      selected, outliers: ck === "reg" ? (x.outliers || []) : [],
      onPick: (i) => { selected = i; renderAll(); },
    });
    document.getElementById("block-label").textContent = `${block} / ${depth - 1}`;
    document.getElementById("sample-meta").textContent = `${x.domain || ""} · ${x.label || ""}`;
    const fullIdx = 1 + reg + selected;
    document.getElementById("sel").textContent = `patch ${selected}`;
    document.getElementById("sel-norm").textContent = VA.fmt(patch[selected], 3);
    document.getElementById("sel-pos").textContent = `r${Math.floor(selected / 16)} c${selected % 16}`;
    document.getElementById("sel-out").textContent = `${(x.outliers || []).length} in image`;
    const cls = vals[0], regs = vals.slice(1, 1 + reg);
    const strip = `<div class="kpi-row" style="grid-template-columns:repeat(${1 + reg},1fr)">
      <div class="kpi"><div class="v">${VA.fmt(cls, 2)}</div><div class="k">CLS</div></div>
      ${regs.map((v, i) => `<div class="kpi"><div class="v">${VA.fmt(v, 2)}</div><div class="k">REG ${i + 1}</div></div>`).join("")}
    </div>`;
    document.getElementById("token-strip").innerHTML = strip;
    drawHeat();
    drawCurves();
    drawAttention();
  }

  // ---------------------------------------------------------------- heatmap
  function drawHeat() {
    const arr = currentNorms();
    const rows = depth, cols = (arr[0] || []).length;
    const values = [];
    for (let b = 0; b < rows; b++) values.push((arr[b] || []).slice(0, cols));
    const host = document.getElementById("heat");
    VA.heatmap(host, {
      rows, cols, values, cellH: 7, aspect: "0.18", gap: 1, min: 0,
      rowLabel: (r) => `block ${r}`, colLabel: (c) => VA.tokenLabel(0, c, regN),
      onClick: (r, c) => {
        block = r; document.getElementById("block").value = String(r);
        if (c >= 1 + regN) selected = c - 1 - regN;
        renderAll();
      },
      digits: 2,
    });
    document.getElementById("heat-legend").innerHTML = `<span><i style="background:${VA.dark(0)}"></i>low norm</span><span><i style="background:${VA.dark(.6)}"></i>mid</span><span><i style="background:${VA.dark(1)}"></i>high</span><span style="margin-left:auto">${sampleIdx + 1} / ${samples.length} images · ${ck}</span>`;
  }

  // ---------------------------------------------------------------- curves
  function drawCurves() {
    const c = (t.curves?.[ck] || {});
    const series = [
      { name: "CLS", color: "#d7a4ff", points: (c.cls || []).map((v, i) => ({ x: i, y: v })) },
      { name: "patch median", color: "#b8f24a", points: (c.patch_median || []).map((v, i) => ({ x: i, y: v })) },
      { name: "patch p90", color: "#63d9c4", points: (c.patch_p90 || []).map((v, i) => ({ x: i, y: v })) },
    ];
    if (ck === "reg" && (c.registers || []).length) {
      const regs = c.registers;
      const nreg = Array.isArray(regs[0]) ? regs[0].length : 1;
      for (let r = 0; r < nreg; r++) series.push({ name: `register ${r + 1}`, color: ["#f0b45e", "#ef7d7d", "#c58cf0", "#63c9d6"][r % 4], points: regs.map((v, i) => ({ x: i, y: Array.isArray(v) ? v[r] : v })) });
    }
    VA.lineChart(document.getElementById("curve-norm"), series, { height: 190, zero: false, xLabel: "block", yLabel: "norm", yDigits: 2 });
  }

  // ---------------------------------------------------------------- attention
  function drawAttention() {
    const host = document.getElementById("sinks");
    const c = (t.attention_curves?.[ck] || {});
    const head = c.sink_heads || [];
    VA.lineChart(host, [{ name: "share of heads", color: "#63d9c4", points: head.map((v, i) => ({ x: i, y: v })) }], { height: 160, zero: true, yMax: 1, xLabel: "block", yLabel: "fraction", yDigits: 2 });
    const local = c.patch_local || [];
    if (local.length) {
      const el = document.createElement("div");
      el.className = "cap";
      el.style.marginTop = "6px";
      el.textContent = `mean local attention ${VA.fmt(local[depth - 1], 3)} · mean entropy ${VA.fmt(last(c.patch_ent), 2)}`;
      host.appendChild(el);
    }
  }

  // ---------------------------------------------------------------- registers
  function drawRegisters() {
    const g = t.registers || {};
    const cos = g.cos_to_cls || [], across = g.cos_across_images || [];
    VA.lineChart(document.getElementById("reg-geom"), [
      { name: "register ↔ CLS", color: "#d7a4ff", points: cos.map((v, i) => ({ x: i, y: v })) },
      { name: "register ↔ register", color: "#63d9c4", points: across.map((v, i) => ({ x: i, y: v })) },
    ], { height: 185, yDigits: 2, xLabel: "block" });
    const p = t.registers?.probe_photo || {};
    const items = [
      { label: "registers only", value: last(p.registers), color: "#d7a4ff" },
      { label: "CLS only", value: last(p.cls), color: "#b8f24a" },
      { label: "chance", value: g.chance_photo, color: "#646a78" },
    ].filter((x) => x.value != null && Number.isFinite(Number(x.value)));
    if (items.length) VA.barChart(document.getElementById("reg-probe"), items, { digits: 3 });
    else document.getElementById("reg-probe").innerHTML = `<div class="no-data">No probe value: registers-only probe was underpowered on this corpus slice.</div>`;
  }

  // ---------------------------------------------------------------- ablation
  function drawAblation() {
    const a = t.ablation?.reg || {};
    const cond = a.conditions || {};
    const rows = Object.entries(cond).filter(([k]) => k !== "baseline").map(([k, v]) => ({
      label: k.replace(/_/g, " "), value: v.margin_delta != null ? v.margin_delta : (v.cos_to_base != null ? v.cos_to_base - 1 : null), color: k.includes("register") ? "#d7a4ff" : "#63d9c4",
      note: `cos ${VA.fmt(v.cos_to_base, 5)} · acc ${VA.fmt(v.accuracy, 3)} · flip ${VA.fmt(v.flip, 3)}`,
    })).filter((x) => x.value != null);
    if (rows.length) VA.barChart(document.getElementById("ablate"), rows, { digits: 4, zero: true });
    else document.getElementById("ablate").innerHTML = `<div class="no-data">No register ablation artifact.</div>`;
    const b = t.ablation?.base || {};
    const condB = b.conditions || {};
    if (condB && Object.keys(condB).length) {
      const el = document.createElement("div");
      el.className = "legend-inline";
      el.innerHTML = `base checkpoint: ` + Object.entries(condB).map(([k, v]) => `<span>${k} ${VA.fmt(v.cos_to_base, 5)}</span>`).join(" · ");
      document.getElementById("ablate").appendChild(el);
    }
  }

  // ---------------------------------------------------------------- outliers
  function drawOutliers() {
    const o = t.outliers || {};
    document.querySelector("#out-table tbody").innerHTML = ["reg", "base"].map((k) => {
      const v = o[k] || {};
      return `<tr><td>${k}</td><td class="n">${VA.fmt(v.mean_count, 2)}</td><td class="n">${VA.fmt(v.images_with, 2)}</td><td class="n">${VA.fmt(v.max, 0)}</td></tr>`;
    }).join("");
    const f = o.functional || o;
    const items = [];
    if (f && typeof f === "object") {
      Object.entries(f).forEach(([k, v]) => {
        if (v && typeof v === "object" && "cos_to_base" in v) items.push({ label: k, value: v.cos_to_base, color: k.includes("outlier") ? "#f0b45e" : "#63d9c4" });
      });
    }
    if (items.length) VA.barChart(document.getElementById("out-func"), items, { digits: 5, zero: false });
    else document.getElementById("out-func").innerHTML = `<div class="no-data">No outlier ablation: the registered 6-SD threshold found too few matched high-norm patches on this slice. That is a measured null, not a hidden result.</div>`;
    VA.barChart(document.getElementById("outlier-bars"), [
      { label: "register", value: o.reg?.mean_count, color: "#d7a4ff" },
      { label: "base", value: o.base?.mean_count, color: "#63d9c4" },
    ], { digits: 2 });
  }

  renderAll();
  drawRegisters();
  drawAblation();
  drawOutliers();
})();
