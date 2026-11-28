(async function () {
  const s = await VA.init("probes");
  if (!s) return;
  const pr = await VA.data("probes");
  const aug = await VA.data("augment");
  const att = await VA.data("attention");
  const depth = Number(s.meta.depth || 24);
  const tasks = pr.tasks || {};
  let task = Object.keys(tasks)[0] || "photo10";
  let miSel = null;
  const atlasPoints = pr.atlas?.points || [];

  const bestLinear = Math.max(...Object.values(tasks).flatMap((t) => t.linear || []).filter((v) => Number.isFinite(v)), 0);
  const kp = [
    [bestLinear ? VA.fmt(bestLinear, 3) : "—", "best linear probe", "across five tasks"],
    [pr.detect?.share_075 != null ? VA.pct(pr.detect.share_075, 1) : "—", "detect > 0.75", `${pr.detect?.n_images || 0} held-out photos`],
    [atlasPoints.length ? VA.fmt(atlasPoints.length, 0) : "—", "atlas points", pr.atlas?.method || "—"],
    [aug.invariance?.hflip != null ? VA.fmt(aug.invariance.hflip, 3) : "—", "hflip cosine", `${aug.transforms?.length || 0} transforms`],
  ];
  document.getElementById("pr-kpis").innerHTML = kp.map(([v, k, n]) => `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`).join("");

  // ---------------------------------------------------------------- tabs
  document.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll(".tabpane").forEach((p) => p.hidden = p.id !== `pane-${b.dataset.tab}`);
  }));

  // ---------------------------------------------------------------- probe
  const taskSel = document.getElementById("task");
  taskSel.innerHTML = Object.keys(tasks).map((k) => `<option value="${k}">${k}</option>`).join("");
  taskSel.addEventListener("change", () => { task = taskSel.value; drawTask(); });
  function drawTask() {
    const t = tasks[task] || {};
    const lin = t.linear || [], knn = t.knn || [];
    const chance = pr.chance?.[task];
    VA.lineChart(document.getElementById("task-chart"), [
      { name: "linear", color: "#b8f24a", points: lin.map((v, i) => ({ x: i, y: v })) },
      { name: "kNN", color: "#63d9c4", points: knn.map((v, i) => ({ x: i, y: v })) },
    ], { height: 250, zero: false, yMin: 0, yMax: 1, chance, xLabel: "block", yLabel: "accuracy", yDigits: 2, best: lin.length ? lin.indexOf(Math.max(...lin)) : undefined });
    document.getElementById("task-meta").textContent = `chance ${VA.fmt(chance, 3)} · train ${pr.n_train?.[task] ?? "—"} · test ${pr.n_test?.[task] ?? "—"}`;
    document.querySelector("#task-table tbody").innerHTML = lin.map((v, i) => `<tr><td>block ${i}</td><td class="n">${VA.fmt(v, 3)}</td><td class="n">${VA.fmt(knn[i], 3)}</td></tr>`).join("");
  }
  drawTask();

  // ---------------------------------------------------------------- detect
  const blocks = pr.detect_blocks || [];
  VA.lineChart(document.getElementById("detect-chart"), [
    { name: "heads", color: "#d7a4ff", points: blocks.map((b) => ({ x: b.block, y: b.head })) },
    { name: "neurons", color: "#63d9c4", points: blocks.map((b) => ({ x: b.block, y: b.neuron })) },
  ], { height: 250, yMin: 0.4, yMax: 1, xLabel: "block", yLabel: "mean AUC", yDigits: 2 });
  VA.barChart(document.getElementById("detect-share"), [
    { label: "AUC > 0.75", value: pr.detect?.share_075, color: "#b8f24a" },
    { label: "AUC ≤ 0.75", value: pr.detect?.share_075 == null ? null : 1 - pr.detect.share_075, color: "#646a78" },
  ], { digits: 3 });
  document.getElementById("detect-meta").textContent = pr.detect ? `mean AUC ${VA.fmt(pr.detect.mean_auc, 3)} · ${pr.detect.labels?.length || 0} classes · ${pr.detect.n_images} images` : "No detect pass.";
  VA.heatmap(document.getElementById("detect-heat"), {
    rows: blocks.length, cols: 3, values: blocks.map((b) => [b.head, b.neuron, b.head - b.neuron]),
    min: -0.2, max: 0.5, cellH: 16, aspect: "1.8", gap: 2,
    rowLabel: (r) => `block ${blocks[r]?.block}`, colLabel: (c) => ["head", "neuron", "Δ"][c],
    onClick: (r) => { /* the line chart is the primary surface */ },
  });

  // ---------------------------------------------------------------- MI
  const mi = pr.mi || {};
  const mus = mi.units || [];
  const M = mi.mi || [];
  const perBlock = M[0] ? M[0].length : 0;
  const unitAt = (b, c) => mus.filter((u) => u.block === b)[c] || null;
  if (M.length) {
    VA.heatmap(document.getElementById("mi-heat"), {
      rows: M.length, cols: perBlock,
      values: M.map((row) => row.map((v) => Number(v))),
      min: 0, max: Math.max(...M.flat().map(Number).filter(Number.isFinite), 0.001),
      cellH: 7, aspect: "0.16", gap: 1,
      rowLabel: (r) => `block ${r}`,
      colLabel: (c) => { const u = unitAt(0, c); return u ? `b0/${u.kind[0]}${u.index}` : `unit ${c}`; },
      onClick: (r, c) => {
        miSel = { r, c, unit: unitAt(r, c) };
        drawMiProfile();
      },
      digits: 3,
    });
    drawMiTable();
  } else {
    document.getElementById("mi-heat").innerHTML = `<div class="no-data">No MI matrix in this run.</div>`;
  }
  function drawMiProfile() {
    if (!miSel) return;
    const prof = (mi.profile?.[miSel.r]?.[miSel.c] || []);
    const labels = mi.labels || [];
    document.getElementById("mi-sel").textContent = miSel.unit ? `block ${miSel.unit.block} · ${miSel.unit.kind} ${miSel.unit.index}` : "—";
    VA.barChart(document.getElementById("mi-profile"), labels.map((l, i) => ({ label: l, value: prof[i], color: "#63d9c4" })), { digits: 3 });
  }
  function drawMiTable() {
    const rows = [];
    for (let b = 0; b < M.length; b++) for (let c = 0; c < perBlock; c++) {
      const u = unitAt(b, c);
      if (u) rows.push({ ...u, b, c, mi: Number(M[b][c]) });
    }
    rows.sort((a, b) => b.mi - a.mi);
    document.getElementById("mi-table").innerHTML = rows.slice(0, 18).map((u) => `<tr class="row" data-b="${u.b}" data-c="${u.c}"><td>dino/b${String(u.b).padStart(2, "0")}/${u.kind === "head" ? "h" : "n"}${String(u.index).padStart(4, "0")}</td><td>${u.kind}</td><td class="n">${u.b}</td><td class="n">${VA.fmt(u.mi, 3)}</td></tr>`).join("");
    document.querySelectorAll("#mi-table .row").forEach((tr) => tr.addEventListener("click", () => {
      const b = Number(tr.dataset.b), c = Number(tr.dataset.c); miSel = { r: b, c, unit: unitAt(b, c) }; drawMiProfile();
    }));
  }
  drawMiProfile();

  // ---------------------------------------------------------------- atlas
  const domSel = document.getElementById("domain");
  const domains = [...new Set(atlasPoints.map((p) => p.domain))].sort();
  domSel.innerHTML += domains.map((d) => `<option value="${d}">${d}</option>`).join("");
  const splitSel = document.getElementById("split");
  function drawAtlas() {
    const d = domSel.value, sp = splitSel.value;
    const pts = atlasPoints.filter((p) => (!d || p.domain === d) && (!sp || p.split === sp));
    const palette = { photo: "#b8f24a", texture: "#63d9c4", face: "#f0b45e", graphics: "#d7a4ff", text: "#ef7d7d" };
    VA.scatter(document.getElementById("atlas"), pts.map((p) => ({ x: p.x, y: p.y, label: p.id, color: palette[p.domain] || "#8b8f9c", meta: p })), {
      height: 440, xLabel: "atlas 1", yLabel: "atlas 2", tip: (p) => `<b>${p.meta.id}</b><br>${p.meta.domain} · ${p.meta.label}<br>${p.meta.split}`,
      legend: domains.map((x) => ({ label: x, color: palette[x] || "#8b8f9c" })),
      onClick: (p) => {
        document.getElementById("atlas-card").innerHTML = `<figure class="imgcell" style="aspect-ratio:1;max-width:280px"><img src="${VA.imageUrl(p.meta.id)}" alt="${VA.esc(p.meta.label)}" loading="lazy"><span class="lbl">${VA.esc(p.meta.id)}</span></figure>
          <div class="mini" style="grid-template-columns:1fr 1fr"><div class="m"><div class="k">domain</div><div class="v">${VA.esc(p.meta.domain)}</div></div><div class="m"><div class="k">label</div><div class="v">${VA.esc(p.meta.label)}</div></div><div class="m"><div class="k">split</div><div class="v">${VA.esc(p.meta.split)}</div></div><div class="m"><div class="k">id</div><div class="v">${VA.esc(p.meta.id)}</div></div></div>`;
      },
    });
    document.getElementById("atlas-count").textContent = `${pts.length} images`;
    document.getElementById("atlas-method").textContent = pr.atlas?.method || "—";
  }
  domSel.addEventListener("change", drawAtlas); splitSel.addEventListener("change", drawAtlas);
  drawAtlas();

  // ---------------------------------------------------------------- transforms
  let metric = "feature_cosine";
  document.getElementById("metric").addEventListener("change", (e) => { metric = e.target.value; drawAug(); });
  function drawAug() {
    const table = aug[metric] || {};
    const transforms = aug.transforms || Object.keys(table);
    const final = depth - 1;
    const items = transforms.map((tr) => ({ label: tr, value: table[tr]?.[final], color: tr === "identity" ? "#646a78" : "#b8f24a" }));
    VA.barChart(document.getElementById("aug-bars"), items, { digits: 3 });
    const series = transforms.filter((tr) => tr !== "identity").slice(0, 7).map((tr, i) => ({
      name: tr, color: ["#b8f24a", "#63d9c4", "#f0b45e", "#d7a4ff", "#ef7d7d", "#9aa3b2", "#63c9d6"][i % 7],
      points: (table[tr] || []).map((v, b) => ({ x: b, y: v })),
    }));
    VA.lineChart(document.getElementById("aug-curve"), series, { height: 230, zero: false, yMin: 0, yMax: 1, xLabel: "block", yLabel: "cosine", yDigits: 2 });
    const vals = transforms.map((tr) => table[tr] || []);
    VA.heatmap(document.getElementById("aug-heat"), {
      rows: transforms.length, cols: depth, values: vals, min: 0, max: 1, cellH: 12, aspect: "1.2", gap: 1,
      rowLabel: (r) => transforms[r], colLabel: (c) => `b${c}`, onClick: (r) => { metric = document.getElementById("metric").value; },
    });
  }
  drawAug();

  // ---------------------------------------------------------------- attention
  VA.lineChart(document.getElementById("attn-reach"), [{ name: "reach", color: "#b8f24a", points: (att.block_reach || []).map((v, i) => ({ x: i, y: v })) }], { height: 190, zero: false, xLabel: "block", yLabel: "cells" });
  VA.lineChart(document.getElementById("attn-radius"), [{ name: "radius", color: "#63d9c4", points: (att.block_radius || []).map((v, i) => ({ x: i, y: v })) }], { height: 190, zero: false, xLabel: "block", yLabel: "cells" });
  const dec = att.decay || [];
  VA.lineChart(document.getElementById("attn-decay"), dec.map((row, b) => ({ name: `b${b}`, color: VA.blockColor(b, dec.length), points: (row || []).map((v, i) => ({ x: i + 1, y: v })) })).filter((_, i) => i % Math.max(1, Math.floor(dec.length / 6)) === 0), { height: 190, zero: false, xLabel: "distance (cells)", yLabel: "cosine", yDigits: 2 });
  const hr = att.head_reach || [];
  if (hr.length) {
    VA.heatmap(document.getElementById("head-heat"), {
      rows: hr.length, cols: hr[0].length, values: hr, cellH: 10, aspect: "0.8", gap: 1,
      rowLabel: (r) => `block ${r}`, colLabel: (c) => `head ${c}`, digits: 2,
    });
  } else document.getElementById("head-heat").innerHTML = `<div class="no-data">No per-head reach matrix.</div>`;
})();
