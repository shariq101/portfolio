(async function () {
  const s = await VA.init("spatial");
  if (!s) return;
  const sp = await VA.data("spatial");
  const d3 = sp.d3 || {}, d4 = sp.d4 || {};
  let kind = "d3", pop = "", block = "";
  const state = () => kind === "d3" ? d3 : d4;
  const rosterKey = (r) => kind === "d3" ? r.score : r.score;

  const kp = [
    [d3.n_images ? VA.fmt(d3.n_images, 0) : "—", "D3 battery", `${d3.n_classes || "—"} photo classes`],
    [d3.n_units_screened ? VA.fmt(d3.n_units_screened, 0) : "—", "units screened", "heads + neurons"],
    [d3.roster?.[0] ? VA.fmt(d3.roster[0].score, 3) : "—", "top D3 score", "same − different"],
    [d4.overlap?.jaccard != null ? VA.pct(d4.overlap.jaccard, 1) : "—", "D3 ∩ D4", `${d4.overlap?.shared ?? "—"} shared roster units`],
  ];
  document.getElementById("sp-kpis").innerHTML = kp.map(([v, k, n]) => `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`).join("");

  const blockSel = document.getElementById("block");
  const depth = Number(s.meta.depth || 24);
  blockSel.innerHTML = `<option value="">all blocks</option>` + Array.from({ length: depth }, (_, b) => `<option value="${b}">block ${b}</option>`).join("");

  function filteredRoster() {
    return (state().roster || []).filter((r) => (!pop || r.pop === pop) && (block === "" || String(r.block) === block));
  }

  function updateHeaders() {
    document.getElementById("score-head").textContent = kind === "d3" ? "same − diff" : "dup − neg";
    document.getElementById("same-head").textContent = kind === "d3" ? "same" : "dup";
    document.getElementById("diff-head").textContent = kind === "d3" ? "diff" : "neg";
    document.getElementById("eq-head").textContent = kind === "d3" ? "equivariance" : "neg";
    document.getElementById("scatter-cap").textContent = kind === "d3"
      ? "x score · y flip equivariance"
      : "x score · y duplicate correlation";
    document.getElementById("count").textContent = `${filteredRoster().length} roster units`;
  }

  function drawScatter() {
    // d3 scatter: [score, equiv, block, pop]; d4 scatter: [score, dup, neg, block, pop]
    const bi = kind === "d3" ? 2 : 3, pi = kind === "d3" ? 3 : 4;
    const pts = (state().scatter || []).filter((p) => (!pop || (p[pi] === 0 ? "head" : "neuron") === pop) && (block === "" || String(p[bi]) === block)).map((p) => ({
      x: Number(p[0]), y: Number(p[1]), label: kind === "d3" ? "D3" : "D4",
      color: p[pi] === 0 ? "#d7a4ff" : "#63d9c4", block: p[bi], pop: p[pi] === 0 ? "head" : "neuron",
    }));
    VA.scatter(document.getElementById("scatter"), pts, {
      height: 300, xLabel: "score", yLabel: kind === "d3" ? "equivariance" : "duplicate correlation",
      xMin: -0.5, xMax: 1, yMin: kind === "d3" ? -0.2 : 0, yMax: 1,
      tip: (p) => `<b>block ${p.block} · ${p.pop}</b><br>score ${VA.fmt(p.x, 4)}<br>${kind === "d3" ? "equiv" : "dup"} ${VA.fmt(p.y, 3)}`,
      legend: [{ label: "head", color: "#d7a4ff" }, { label: "neuron", color: "#63d9c4" }],
    });
    const by = state().by_block || [];
    VA.barChart(document.getElementById("by-block"), by.map((x) => ({ label: `block ${x.block}`, value: x.score, color: "#b8f24a" })), { digits: 4 });
  }

  function drawRoster() {
    const rows = filteredRoster();
    const body = document.querySelector("#roster tbody");
    body.innerHTML = rows.map((r) => `<tr class="row"><td><button class="unit-link" data-unit="${r.id}">${r.id}</button></td>
      <td>${r.pop}</td><td class="num">${r.block}</td><td class="num">${VA.fmt(rosterKey(r), 4)}</td>
      <td class="num">${VA.fmt(kind === "d3" ? r.same : r.dup, 3)}</td><td class="num">${VA.fmt(kind === "d3" ? r.diff : r.neg, 3)}</td>
      <td class="num">${VA.fmt(kind === "d3" ? r.equiv : r.neg, 3)}</td></tr>`).join("");
    document.getElementById("roster-info").textContent = `${rows.length} rows · sorted by ${kind === "d3" ? "correspondence" : "copy"} score`;
    VA.bindUnitLinks(body);
    document.getElementById("count").textContent = `${rows.length} roster units`;
  }

  function drawTest() {
    const b = state().baseline || {};
    const lines = kind === "d3" ? [
      ["same-class correlation", b.same], ["different-class correlation", b.diff], ["score (same − diff)", b.score],
      ["smoothed same-class", b.smoothed], ["flip equivariance", b.equiv],
    ] : [
      ["duplicate correlation", b.dup], ["negative correlation", b.neg], ["score (dup − neg)", b.score],
    ];
    document.getElementById("test-copy").innerHTML = lines.map(([k, v]) =>
      `<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--rule)"><span class="small muted">${k}</span><span class="mono">${VA.fmt(v, 4)}</span></div>`).join("");
  }

  function drawGallery() {
    const examples = state().examples || [];
    const battery = kind === "d3" ? (d3.battery || []) : (d4.sources || []).map((id) => ({ img: id, label: "source" }));
    document.getElementById("gallery").innerHTML = examples.slice(0, 6).map((ex) => {
      const maps = ex.maps || [];
      return `<div class="map-card"><div class="mc-head"><button class="unit-link" data-unit="${ex.id}">${ex.id}</button><span class="cap">${kind.toUpperCase()} · 4 battery images</span></div>
        <div class="map-row">${maps.map((m, i) => `<figure>${VA.mapTile(m).outerHTML}<figcaption>${battery[i] ? VA.esc(battery[i].img) : "image " + (i + 1)}</figcaption></figure>`).join("")}</div>
        <div class="cap" style="margin-top:8px">quantised response · hover a cell for its value</div></div>`;
    }).join("") || `<div class="no-data">No D3/D4 map examples.</div>`;
    VA.bindUnitLinks(document.getElementById("gallery"));
  }

  function drawAblation() {
    if (kind === "d3") {
      const a = d3.ablation || {};
      const items = [
        { label: "dense base", value: a.dense_base?.similarity, color: "#646a78" },
        { label: "dense top 40", value: a.dense_top?.similarity, color: "#b8f24a" },
        { label: "dense random 40", value: a.dense_random?.similarity, color: "#63d9c4" },
        { label: "probe base", value: a.probe_base, color: "#646a78" },
        { label: "probe top 40", value: a.probe_top, color: "#b8f24a" },
        { label: "probe random 40", value: a.probe_random, color: "#63d9c4" },
      ].filter((x) => x.value != null);
      VA.barChart(document.getElementById("abl3"), items, { digits: 4 });
    } else {
      const a = d4.ablation || {};
      const items = [];
      ["base", "top", "random"].forEach((k) => {
        if (a[k]) {
          items.push({ label: `${k} · retrieval`, value: a[k].retrieval, color: k === "top" ? "#b8f24a" : k === "random" ? "#63d9c4" : "#646a78" });
          items.push({ label: `${k} · probe`, value: a[k].probe, color: k === "top" ? "#b8f24a" : k === "random" ? "#63d9c4" : "#646a78" });
        }
      });
      VA.barChart(document.getElementById("abl4"), items, { digits: 4 });
    }
  }

  function render() {
    updateHeaders(); drawScatter(); drawRoster(); drawTest(); drawGallery(); drawAblation();
  }

  document.querySelectorAll("#kind button").forEach((b) => b.addEventListener("click", () => {
    kind = b.dataset.k;
    document.querySelectorAll("#kind button").forEach((x) => x.classList.toggle("on", x === b));
    render();
  }));
  ["pop", "block"].forEach((id) => document.getElementById(id).addEventListener("change", (e) => {
    if (id === "pop") pop = e.target.value; else block = e.target.value;
    render();
  }));
  render();
})();
