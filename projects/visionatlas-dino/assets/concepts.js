(async function () {
  const s = await VA.init("concepts");
  if (!s) return;
  const co = await VA.data("concepts");
  const sum = co.summary || {};
  const concepts = co.concepts || [];
  const units = co.units || [];
  const mat = co.iou_matrix || [];
  const nativeMat = co.native_matrix || [];
  let concept = concepts[0]?.name;

  const hUnits = document.getElementById("hero-units");
  if (hUnits && co.n_units) hUnits.textContent = co.n_units;
  const hConcepts = document.getElementById("hero-concepts");
  if (hConcepts && co.n_concepts) hConcepts.textContent = co.n_concepts;
  const kp = [
    [VA.fmt(sum.mean_iou, 3), "mean best IoU", `${units.length} sampled units`],
    [VA.fmt(sum.random_control, 3), "random control", "matched random units"],
    [VA.fmt(sum.best_iou, 3), "best IoU", sum.best_unit?.best || "—"],
    [VA.fmt(sum.upsampled_vs_native, 2), "upsampled / native", "grid artefact ratio"],
  ];
  document.getElementById("co-kpis").innerHTML = kp.map(([v, k, n]) => `<div class="kpi"><div class="v">${v}</div><div class="k">${k}</div><div class="cap" style="margin-top:5px">${n}</div></div>`).join("");

  const cats = sum.by_category || {};
  const catNames = Object.keys(cats);
  VA.barChart(document.getElementById("cat-bars"), catNames.map((k) => ({
    label: k, value: cats[k].mean, color: ["#b8f24a", "#63d9c4", "#f0b45e", "#d7a4ff"][catNames.indexOf(k) % 4],
    note: `native ${VA.fmt(cats[k].native, 3)}`,
  })), { digits: 3 });
  const catTable = document.createElement("div");
  catTable.className = "legend-inline";
  catTable.innerHTML = catNames.map((k) => `<span>${k}: <b>${VA.fmt(cats[k].mean, 3)}</b> / native ${VA.fmt(cats[k].native, 3)}</span>`).join("");
  document.getElementById("cat-bars").appendChild(catTable);

  if (mat.length) {
    const pts = units.map((u) => ({
      x: Number(u.native), y: Number(u.iou), color: u.pop === "head" ? "#d7a4ff" : "#63d9c4",
      label: `${u.best} (native best: ${u.native_best || "—"})`,
    }));
    VA.scatter(document.getElementById("native-scatter"), pts, {
      height: 300, xLabel: "native 16×16 IoU", yLabel: "upsampled IoU", diagonal: true,
      xMin: 0, xMax: 1, yMin: 0, yMax: 1,
      tip: (p) => `best concept: ${p.label}<br>native ${VA.fmt(p.x, 3)} · upsampled ${VA.fmt(p.y, 3)}`,
      legend: [{ label: "head", color: "#d7a4ff" }, { label: "neuron", color: "#63d9c4" }],
    });
  } else document.getElementById("native-scatter").innerHTML = `<div class="no-data">No native matrix.</div>`;

  // ---------------------------------------------------------------- concept explorer
  const sel = document.getElementById("concept");
  sel.innerHTML = concepts.map((c) => `<option value="${c.name}">${c.name} · ${c.category}</option>`).join("");
  sel.addEventListener("change", () => { concept = sel.value; drawConcept(); });
  const examples = co.examples || [];

  // ---------------------------------------------------------------- media
  const media = await VA.data("concept_media").catch(() => null);
  const gallery = media?.gallery || [];
  const maskCache = new Map();
  function decodeMask(b64) {
    if (maskCache.has(b64)) return maskCache.get(b64);
    const bin = atob(b64);
    const out = new Uint8Array(112 * 112);
    for (let i = 0; i < out.length; i++) out[i] = (bin.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
    maskCache.set(b64, out);
    return out;
  }
  const galleryHost = document.getElementById("gallery");
  if (galleryHost && gallery.length) {
    galleryHost.innerHTML = gallery.map((g) =>
      `<button class="gal" data-n="${VA.esc(g.n)}" title="${VA.esc(g.n)} · ${VA.esc(g.cat || "")} · coverage ${VA.pct(g.cov, 1)}"><img src="${encodeURI(g.img)}" alt="${VA.esc(g.n)}" loading="lazy"><span>${VA.esc(g.n)}</span></button>`).join("");
    galleryHost.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => selectConcept(b.dataset.n)));
  }
  function markGallery(name) {
    if (!galleryHost) return;
    galleryHost.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.n === name));
    const on = galleryHost.querySelector("button.on");
    if (on) on.scrollIntoView({ block: "nearest" });
  }
  function drawConcept() {
    const c = concepts.find((x) => x.name === concept) || {};
    const ei = concepts.findIndex((x) => x.name === concept);
    document.getElementById("concept-meta").textContent = `${c.category} · ${c.n || 0} images · coverage ${VA.pct(c.coverage, 1)}`;
    document.getElementById("example-name").textContent = concept;
    // Every concept now has a picture: the Broden first image for that concept,
    // with its 112x112 label map. The old six-example array is only a fallback.
    const gal = gallery.find((g) => g.n === concept);
    const ex = examples.find((e) => e.concept === concept);
    const host = document.getElementById("example");
    host.innerHTML = "";
    const imgSrc = gal ? gal.img : (ex && ex.image);
    const maskArr = gal ? decodeMask(gal.mask) : (ex && ex.mask ? ex.mask.v : null);
    if (imgSrc && maskArr) {
      const cv = document.createElement("canvas");
      cv.width = 112; cv.height = 112;
      cv.style.width = "100%"; cv.style.imageRendering = "pixelated"; cv.style.border = "1px solid var(--rule)";
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      const capEl = VA.el("div", { class: "cap", style: "margin-top:6px" }, "mask drawing…");
      host.appendChild(cv);
      host.appendChild(capEl);
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, 112, 112);
        const id = ctx.getImageData(0, 0, 112, 112);
        let on = 0;
        for (let i = 0; i < 112 * 112; i++) {
          if (maskArr[i] > 0.5) {
            on++;
            id.data[i * 4] = Math.min(255, id.data[i * 4] * .3 + 180);
            id.data[i * 4 + 1] = Math.min(255, id.data[i * 4 + 1] * .5 + 210);
            id.data[i * 4 + 2] = Math.min(255, id.data[i * 4 + 2] * .3 + 60);
          }
        }
        ctx.putImageData(id, 0, 0);
        capEl.textContent = `${on} mask pixels · ${VA.pct(on / (112 * 112), 1)} of the frame · amber overlay`;
      };
      img.onerror = () => { capEl.textContent = "picture missing from the export"; };
      img.src = imgSrc;
    } else {
      host.innerHTML = `<div class="no-data">This concept has no local picture in the exported slice. The matrix and per-unit rows still carry its IoU.</div>`;
    }
    markGallery(concept);
    const rows = units.map((u, i) => ({ ...u, i, iou: Number(mat[i]?.[ei] ?? -1), nat: Number(nativeMat[i]?.[ei] ?? -1) }))
      .filter((u) => u.iou >= 0).sort((a, b) => b.iou - a.iou).slice(0, 20);
    document.getElementById("concept-units").innerHTML = rows.map((u) => `<tr class="row"><td><button class="unit-link" data-unit="${u.pop === "head" ? VA.unitId("head", u.block, u.index) : VA.unitId("neuron", u.block, u.index)}">${u.pop === "head" ? "h" : "n"}${u.index}</button></td><td>${u.pop}</td><td class="n">${u.block}</td><td class="n">${VA.fmt(u.iou, 3)}</td><td class="n">${VA.fmt(u.nat, 3)}</td></tr>`).join("");
    VA.bindUnitLinks(document.getElementById("concept-units"));
    // Rebuilding 31,248 cells on every concept change is wasteful: draw the
    // matrix once and move the selection outline instead.
    if (!document.querySelector("#heat div[data-c]")) drawMatrix();
    highlightColumn(ei);
  }

  function selectConcept(name) {
    if (!name) return;
    concept = name;
    sel.value = name;
    drawConcept();
  }

  // One overlay element marks the selected column, so selecting is O(1) rather
  // than one style write per cell.
  function highlightColumn(ci) {
    const box = document.querySelector("#heat > div");
    if (!box || !matrixView) return;
    let ov = box.querySelector(".col-marker");
    if (!ov) {
      ov = document.createElement("div");
      ov.className = "col-marker";
      ov.style.cssText = "position:absolute;pointer-events:none;background:rgba(184,242,74,.18);box-shadow:inset 0 0 0 1px var(--signal);display:none";
      box.appendChild(ov);
    }
    if (ci < 0) { ov.style.display = "none"; return; }
    ov.style.left = `${ci * matrixView.CELL + 1}px`;
    ov.style.top = "1px";
    ov.style.width = `${matrixView.CELL - 2}px`;
    ov.style.height = `${matrixView.order.length * matrixView.CELL - 2}px`;
    ov.style.display = "block";
  }

  // ---------------------------------------------------------------- layer drag
  const lv = media?.layer || null;
  if (lv && document.getElementById("lv-image")) {
    const imgSel = document.getElementById("lv-image");
    const slider = document.getElementById("lv-layer");
    const readout = document.getElementById("lv-readout");
    const strip = document.getElementById("lv-strip");
    const topHost = document.getElementById("lv-top");
    const unitsHost = document.getElementById("lv-units");
    const curveHost = document.getElementById("lv-curve");
    const noteHost = document.getElementById("lv-note");
    slider.max = String(lv.blocks - 1);
    imgSel.innerHTML = lv.images.map((im, i) =>
      `<option value="${i}">${VA.esc(im.dom)} · ${VA.esc(im.lab)} · ${VA.esc(im.id)}</option>`).join("");

    // decode the quantised per-block vectors once
    lv.images.forEach((im) => {
      const bin = atob(im.vec);
      const q = new Int8Array(bin.length);
      for (let i = 0; i < bin.length; i++) { const c = bin.charCodeAt(i); q[i] = c > 127 ? c - 256 : c; }
      im._q = q;
      im._n = q.length / lv.blocks;
    });

    const cvs = document.createElement("canvas");
    cvs.width = lv.dim; cvs.height = 48;
    strip.innerHTML = "";
    strip.appendChild(cvs);
    const ctx = cvs.getContext("2d");

    const cc = document.createElement("canvas");
    cc.width = 640; cc.height = 90;
    curveHost.innerHTML = "";
    curveHost.appendChild(cc);
    const cx = cc.getContext("2d");

    function drawStrip(im, b) {
      const off = b * im._n;
      ctx.fillStyle = "#0b0e13";
      ctx.fillRect(0, 0, lv.dim, 48);
      for (let d = 0; d < im._n; d++) {
        const v = im._q[off + d] / 127;
        const a = Math.abs(v);
        if (a < 0.03) continue;
        const h = Math.round(3 + 44 * a);
        ctx.fillStyle = v >= 0 ? `rgba(184,242,74,${0.22 + 0.78 * a})` : `rgba(96,146,255,${0.22 + 0.78 * a})`;
        ctx.fillRect(d, v >= 0 ? 48 - h : 0, 1, h);
      }
    }

    function drawCurve(im, b) {
      const W = 640, H = 90, M = 8;
      cx.clearRect(0, 0, W, H);
      const mx = Math.max(...im.norms) || 1;
      cx.strokeStyle = "rgba(184,242,74,.8)";
      cx.lineWidth = 2;
      cx.beginPath();
      im.norms.forEach((v, i) => {
        const x = M + (i / (im.norms.length - 1)) * (W - 2 * M);
        const y = H - M - (v / mx) * (H - 2 * M);
        i ? cx.lineTo(x, y) : cx.moveTo(x, y);
      });
      cx.stroke();
      const x = M + (b / (im.norms.length - 1)) * (W - 2 * M);
      const y = H - M - (im.norms[b] / mx) * (H - 2 * M);
      cx.fillStyle = "#b8f24a";
      cx.beginPath(); cx.arc(x, y, 4, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = "rgba(233,236,242,.55)";
      cx.font = "10px ui-monospace,monospace";
      cx.fillText(`L2 max ${mx.toFixed(1)} · block ${b}`, M, 12);
    }

    function render() {
      const im = lv.images[Number(imgSel.value)] || lv.images[0];
      const b = Number(slider.value);
      drawStrip(im, b);
      drawCurve(im, b);
      const rows = im.top[b] || [];
      topHost.innerHTML = `<div class="lv-dims">${rows.map(([d, v]) =>
        `<span style="color:${v >= 0 ? "var(--signal)" : "#93b6ff"}">d${d} ${v > 0 ? "+" : ""}${v.toFixed(2)}</span>`).join("")}</div>`;
      const all = (lv.units[im.id] || []).filter((u) => u[0] === b).sort((a, z) => a[3] - z[3]);
      unitsHost.innerHTML = all.slice(0, 24).map(([blk, pop, idx, rank]) =>
        `<tr class="row"><td><button class="unit-link" data-unit="${VA.unitId(pop, blk, idx)}">${pop === "head" ? "h" : "n"}${idx}</button></td><td>${pop}</td><td class="n">${blk}</td><td class="n">${rank + 1}</td></tr>`).join("")
        || `<tr><td colspan="4" class="muted">No unit puts this image in its top four at this block.</td></tr>`;
      VA.bindUnitLinks(unitsHost);
      document.getElementById("lv-units-cap").textContent = `${all.length} units at block ${b} · ${all.filter((u) => u[1] === "head").length} heads`;
      document.getElementById("lv-strip-cap").textContent = `${lv.dim} dimensions · green up, blue down · scale ±${im.scale[b]}`;
      readout.textContent = `block ${b} / ${lv.blocks - 1} · L2 ${im.norms[b].toFixed(1)}`;
    }

    imgSel.addEventListener("change", render);
    slider.addEventListener("input", render);
    noteHost.innerHTML = (media.notes || []).map((n) => `<div class="cap">${VA.esc(n)}</div>`).join("")
      + `<div class="cap" style="margin-top:6px">${lv.images.length} images are offered here; the per-layer cache covers all 1,090 corpus images, but only this subset is shipped with the page.</div>`;
    render();
  }

  // ---------------------------------------------------------------- matrix
  let matrixView = null;
  let tipEl = null;
  function heatColor(t) {
    const g = Math.pow(Math.max(0, Math.min(1, t)), 0.7);
    const mix = (a, b) => Math.round(a + g * (b - a));
    return `rgb(${mix(11, 184)},${mix(14, 242)},${mix(19, 74)})`;
  }
  function showTip(html, x, y) {
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.style.cssText = "position:fixed;pointer-events:none;z-index:80;background:#12161d;border:1px solid var(--rule);padding:5px 7px;font-family:var(--mono);font-size:10px;color:var(--paper);border-radius:2px;display:none";
      document.body.appendChild(tipEl);
    }
    tipEl.innerHTML = html;
    tipEl.style.display = "block";
    tipEl.style.left = `${Math.min(x + 12, window.innerWidth - tipEl.offsetWidth - 8)}px`;
    tipEl.style.top = `${Math.max(8, y - tipEl.offsetHeight - 10)}px`;
  }
  function hideTip() { if (tipEl) tipEl.style.display = "none"; }

  function drawMatrix(highlight = 0) {
    if (!mat.length) { document.getElementById("heat").innerHTML = `<div class="no-data">No IoU matrix.</div>`; return; }
    const sort = document.getElementById("sort").value;
    let order = units.map((u, i) => ({ ...u, i }));
    if (sort === "block") order.sort((a, b) => a.block - b.block || a.pop.localeCompare(b.pop));
    if (sort === "pop") order.sort((a, b) => a.pop.localeCompare(b.pop) || a.block - b.block);
    if (sort === "best") order.sort((a, b) => b.iou - a.iou);

    const host = document.getElementById("heat");
    host.innerHTML = "";
    // Canvas, not 31,248 DOM cells: the DOM grid took seconds to build, froze
    // the main thread for over ten seconds on every sort change, and with the
    // old aspect-ratio of 0.2 measured 1,138 x 97,583 px on a desktop viewport.
    const CELL = 13;
    const W = concepts.length * CELL;
    const H = order.length * CELL;
    const box = document.createElement("div");
    box.style.cssText = `position:relative;max-width:${W + 2}px;max-height:min(68vh,720px);overflow:auto;border:1px solid var(--rule)`;
    host.appendChild(box);
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    cv.style.cssText = `display:block;width:${W}px;height:${H}px;cursor:pointer`;
    box.appendChild(cv);
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#0b0e13";
    ctx.fillRect(0, 0, W, H);
    for (let r = 0; r < order.length; r++) {
      const row = mat[order[r].i] || [];
      for (let c = 0; c < concepts.length; c++) {
        const v = Number(row[c]);
        if (!Number.isFinite(v)) continue;
        ctx.fillStyle = heatColor(v / 0.5);
        ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
      }
    }
    matrixView = { order, CELL };
    const pick = (e) => {
      const rect = cv.getBoundingClientRect();
      const c = Math.floor((e.clientX - rect.left) / CELL);
      const r = Math.floor((e.clientY - rect.top) / CELL);
      if (r < 0 || r >= order.length || c < 0 || c >= concepts.length) return null;
      return { r, c };
    };
    cv.addEventListener("mousemove", (e) => {
      const p = pick(e);
      if (!p) { hideTip(); return; }
      const u = order[p.r];
      const v = Number(mat[u.i]?.[p.c]);
      showTip(`${VA.esc(u.pop)} b${u.block} #${u.index} · ${VA.esc(concepts[p.c].name)}: ${Number.isFinite(v) ? v.toFixed(3) : "—"}`, e.clientX, e.clientY);
    });
    cv.addEventListener("mouseleave", hideTip);
    cv.addEventListener("click", (e) => {
      const p = pick(e);
      if (p) selectConcept(concepts[p.c]?.name);
    });

    // 42 columns cannot carry labels inside the grid, so the column order is
    // reproduced underneath as clickable chips. Without this the page asked the
    // reader to click a column that could not be identified.
    const legend = document.createElement("div");
    legend.className = "legend-inline";
    legend.style.cssText = "flex-wrap:wrap;gap:4px 8px;margin-top:10px;max-width:900px";
    legend.innerHTML = concepts.map((c, i) =>
      `<button data-ci="${i}" title="${VA.esc(c.name)} · ${VA.esc(c.category)} · ${c.n || 0} images" style="background:transparent;border:1px solid var(--rule);border-radius:2px;padding:2px 5px;font-family:var(--mono);font-size:9px;color:var(--muted);cursor:pointer">${i + 1} ${VA.esc(c.name)}</button>`).join("");
    legend.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => selectConcept(concepts[Number(b.dataset.ci)]?.name)));
    host.appendChild(legend);

    const nHead = order.filter((u) => u.pop === "head").length;
    const cap = document.createElement("div");
    cap.className = "cap";
    cap.style.marginTop = "8px";
    cap.textContent = `${order.length} rows (${nHead} heads, ${order.length - nHead} neurons) × ${concepts.length} concepts, sorted by ${sort}. Colour scale 0 → 0.5 IoU; the green band marks the selected concept.`;
    host.appendChild(cap);

    highlightColumn(concepts.findIndex((c) => c.name === concept));
    document.getElementById("matrix-note").textContent = `${units.length} units × ${concepts.length} concepts · sorted by ${sort}`;
  }
  document.getElementById("sort").addEventListener("change", () => drawMatrix());
  drawConcept();
})();
