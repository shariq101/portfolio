(async function () {
  const s = await VA.init("census");
  if (!s) return;
  const h = s.headline;
  const census = s.census || {};
  const cards = await VA.loadCards();
  let ck = "reg";
  let rows = [];
  let filtered = [];
  let page = 0;
  const pageSize = 60;
  let sortKey = "ef";

  const kpis = [
    [VA.fmt(h.units, 0), "units", "heads + neurons"],
    [VA.fmt(h.heads, 0), "heads", `${s.meta.depth} blocks × ${s.meta.width ? Math.round(h.heads / s.meta.depth) : 16} heads`],
    [VA.fmt(h.neurons, 0), "neurons", `${s.meta.depth} blocks × ${VA.fmt(s.meta.width, 0)}`],
    [VA.fmt(h.census_images, 0), "census images", `${VA.fmt(h.base_images, 0)} base`],
  ];
  document.getElementById("census-kpis").innerHTML = kpis.map(([v, k, n]) =>
    `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`).join("");

  // ---------------------------------------------------------------- curves
  function drawCurves() {
    const c = (ck === "base" ? s.census_base : census) || {};
    const cur = c.curves || {};
    const series = (arr, name, color) => ({ name, color, points: (arr || []).map((v, i) => ({ x: i, y: v })) });
    const common = { height: 160, xLabel: "block", yDigits: 3, xTicks: 6, onClick: (b) => { document.getElementById("block").value = String(b); filter(); document.getElementById("units-table").scrollIntoView({ behavior: "smooth", block: "center" }); } };
    VA.lineChart(document.getElementById("c-active"), [series(cur.active, "active fraction", "#b8f24a")], { ...common, yLabel: "fraction" });
    VA.lineChart(document.getElementById("c-cls"), [series(cur.cls_share, "CLS share", "#d7a4ff"), { name: "1.0", color: "#646a78", points: (cur.cls_share || []).map((v, i) => ({ x: i, y: 1 })) }], { ...common, yLabel: "ratio", legend: false });
    VA.lineChart(document.getElementById("c-conc"), [series(cur.concentration, "max / mean", "#63d9c4")], { ...common, yLabel: "ratio" });
    VA.lineChart(document.getElementById("c-norm"), [series(cur.head_norm, "head norm", "#f0b45e")], { ...common, yLabel: "norm" });
    document.getElementById("curve-note").textContent = c.n_images ? `${c.n_images} discovery images · ${ck} checkpoint` : "census summary missing";
  }
  document.querySelectorAll("#ckpt button").forEach((b) => b.addEventListener("click", () => {
    ck = b.dataset.ck;
    document.querySelectorAll("#ckpt button").forEach((x) => x.classList.toggle("on", x === b));
    drawCurves();
  }));
  drawCurves();

  // ---------------------------------------------------------------- table
  const tbody = document.querySelector("#units-table tbody");
  const count = document.getElementById("count");
  const info = document.getElementById("page-info");
  const bar = document.getElementById("loadbar");

  function applyFilters() {
    const q = document.getElementById("q").value.trim().toLowerCase();
    const pop = document.getElementById("pop").value;
    const gr = document.getElementById("grade").value;
    const bl = document.getElementById("block").value;
    filtered = rows.filter((r) => {
      if (pop && r.p !== pop) return false;
      if (gr !== "" && String(r.gr) !== gr) return false;
      if (bl !== "" && String(r.b) !== bl) return false;
      if (q && !(r.i.toLowerCase().includes(q) || String(r.co || "").toLowerCase().includes(q))) return false;
      return true;
    });
    filtered.sort((a, b) => {
      if (sortKey === "i") return a.i.localeCompare(b.i);
      return Number(b[sortKey] ?? -Infinity) - Number(a[sortKey] ?? -Infinity);
    });
    page = 0;
    renderTable();
  }

  function renderTable() {
    const n = filtered.length;
    const pages = Math.max(1, Math.ceil(n / pageSize));
    page = Math.min(page, pages - 1);
    const part = filtered.slice(page * pageSize, (page + 1) * pageSize);
    tbody.innerHTML = part.map((r) => `<tr class="row" data-id="${r.i}">
      <td class="name">${r.i}</td><td>${r.p}</td><td class="num">${r.b}</td>
      <td class="num">${VA.fmt(r.act, 3)}</td><td class="num">${VA.fmt(r.cs, 3)}</td>
      <td class="num">${VA.fmt(r.ent, 2)}</td><td class="num">${VA.fmt(r.au, 3)}</td>
      <td class="num">${VA.fmt(r.ef, 4)}</td><td class="num">${VA.fmt(r.z, 2)}</td>
      <td>${VA.grade(r.gr)}</td><td>${VA.esc(r.co || "—")}</td></tr>`).join("");
    tbody.querySelectorAll("tr").forEach((tr) => tr.addEventListener("click", () => VA.unitDrawer(tr.dataset.id)));
    count.textContent = `${VA.fmt(n, 0)} units${rows.length ? ` · ${VA.fmt(rows.length, 0)} loaded` : ""}`;
    info.textContent = `page ${page + 1} / ${pages} · ${pageSize} per page`;
  }

  function reset() {
    ["q", "pop", "grade", "block"].forEach((id) => document.getElementById(id).value = "");
    document.getElementById("sort").value = "ef"; sortKey = "ef";
    applyFilters();
  }
  document.getElementById("q").addEventListener("input", () => applyFilters());
  ["pop", "grade", "block"].forEach((id) => document.getElementById(id).addEventListener("change", applyFilters));
  document.getElementById("sort").addEventListener("change", (e) => { sortKey = e.target.value; applyFilters(); });
  document.getElementById("reset").addEventListener("click", reset);
  document.getElementById("prev").addEventListener("click", () => { page = Math.max(0, page - 1); renderTable(); });
  document.getElementById("next").addEventListener("click", () => { page = Math.min(Math.ceil(filtered.length / pageSize) - 1, page + 1); renderTable(); });

  VA.loadUnits((n, frac) => {
    bar.style.width = `${Math.round(frac * 100)}%`;
    count.textContent = `${VA.fmt(n, 0)} units loaded…`;
    if (!document.getElementById("block").options.length) {
      const depth = Number(s.meta.depth || 24);
      document.getElementById("block").innerHTML = `<option value="">all blocks</option>` + Array.from({ length: depth }, (_, b) => `<option value="${b}">block ${b}</option>`).join("");
    }
  }).then((u) => {
    rows = u;
    bar.style.width = "100%";
    applyFilters();
    drawScatter();
  }).catch((e) => {
    console.error(e);
    count.textContent = "units.jsonl could not be loaded";
    tbody.innerHTML = `<tr><td colspan="11" class="muted">Run the export stage to produce units.jsonl.</td></tr>`;
  });

  // ---------------------------------------------------------------- scatter
  function drawScatter() {
    if (!rows.length) return;
    const step = Math.max(1, Math.floor(rows.length / 2200));
    const pts = rows.filter((_, i) => i % step === 0).map((r) => ({
      x: Number(r.act), y: Number(r.cs), label: r.i, id: r.i, color: r.p === "head" ? "#d7a4ff" : "#63d9c4",
      meta: r,
    }));
    VA.scatter(document.getElementById("scatter"), pts, {
      height: 330, xLabel: "activation fraction", yLabel: "CLS share", xMin: 0, xMax: 1, yMin: 0, yMax: 1,
      tip: (p) => `<b>${p.id}</b><br>activation ${VA.fmt(p.x, 3)}<br>CLS share ${VA.fmt(p.y, 3)}<br>effect ${VA.fmt(p.meta.ef, 4)}`,
      onClick: (p) => VA.unitDrawer(p.id),
      legend: [{ label: "head", color: "#d7a4ff" }, { label: "neuron", color: "#63d9c4" }],
    });
  }

  // ---------------------------------------------------------------- stimuli
  const gallery = document.getElementById("stim-gallery");
  const withTop = (cards.cards || []).filter((c) => (c.top || []).length).slice(0, 6);
  gallery.innerHTML = withTop.map((c) => {
    const imgs = c.top.map((t) => {
      const p = Number(t.tok ?? 0);
      const row = Math.floor(p / 16), col = p % 16;
      return `<figure class="imgcell" style="aspect-ratio:1"><img src="${VA.imageUrl(t.img)}" alt="${VA.esc(t.label || "")}" loading="lazy">
        <span class="cell" style="left:${col / 16 * 100}%;top:${row / 16 * 100}%;width:${6.25}%;height:${6.25}%"></span>
        <span class="lbl">${VA.esc(t.img)}</span></figure>`;
    }).join("");
    return `<div class="map-card"><div class="mc-head"><button class="unit-link" data-unit="${c.i}">${c.i}</button><span class="cap">${VA.grade(c.grade)} · block ${c.b}</span></div>
      <div class="map-row">${imgs}</div>
      <div class="cap" style="margin-top:8px">entropy ${VA.fmt(c.ent, 2)} · CLS share ${VA.fmt(c.cshare, 2)} · effect ${VA.fmt(c.eff, 4)}</div></div>`;
  }).join("") || `<div class="no-data">No curated cards with top stimuli.</div>`;
  VA.bindUnitLinks(gallery);
})();
