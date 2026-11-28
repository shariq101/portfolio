(async () => {
  const { fmt } = VA;
  const host = document.getElementById("erf-stage");
  if (!host) return;

  let data;
  try { data = await VA.data("./data/erf.json"); }
  catch (e) {
    document.getElementById("erf-shell")?.insertAdjacentHTML("beforebegin",
      `<div class="note">erf.json is missing — run <code>python3 scripts/build_erf_lab.py</code>.</div>`);
    return;
  }

  const C = { conv1: "#1b6165", conv2: "#1f3fb8", conv3: "#56652f", conv4: "#a8451d", conv5: "#6a3d72" };
  const NS = "http://www.w3.org/2000/svg";
  const CROP = 180, HALF = CROP / 2;
  const layers = data.layers;
  const state = { x: 112, y: 112, mode: "measured" };

  const stage = document.getElementById("erf-stage");
  const stageImg = document.getElementById("erf-img");
  const stageSvg = document.getElementById("erf-svg");
  const picker = document.getElementById("erf-picker");
  const legend = document.getElementById("erf-legend");
  const modeNote = document.getElementById("erf-mode-note");
  const xy = document.getElementById("erf-xy");
  const caption = document.getElementById("erf-caption");
  const layersHost = document.getElementById("erf-layers");
  const fileInput = document.getElementById("erf-file");

  let custom = null;
  let current = data.images[0];

  // ---- KPI row ------------------------------------------------------------
  const total = layers.reduce((a, l) => a + l.n_units, 0);
  document.getElementById("erf-kpis").innerHTML = [
    { v: String(layers.length), l: "conv layers" },
    { v: fmt.n(total), l: "maps measured" },
    { v: `${layers[0].spread_x.toFixed(2)} → ${layers[layers.length - 1].spread_x.toFixed(2)}`, l: "mean σ, conv1 → conv5" },
    { v: `${layers[layers.length - 1].rf} px`, l: "analytic RF, conv5" },
  ].map(k => `<div class="kpi"><div class="v">${k.v}</div><div class="l">${k.l}</div></div>`).join("");

  // ---- picker -------------------------------------------------------------
  function pickerItems() { return custom ? [custom, ...data.images] : data.images; }

  function buildPicker() {
    picker.replaceChildren();
    pickerItems().forEach(im => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "erf-thumb" + (im.id === current.id ? " on" : "");
      b.setAttribute("aria-pressed", im.id === current.id ? "true" : "false");
      b.title = `${im.domain} · ${im.label}`;
      b.innerHTML = `<img src="${im.src}" alt="${im.label}"><span>${im.domain}</span>`;
      b.addEventListener("click", () => select(im));
      picker.appendChild(b);
    });
  }

  function select(im) {
    current = im;
    stageImg.src = im.src;
    stageImg.alt = `Selected image: ${im.label}`;
    cards.forEach(c => { c.img.src = im.src; });
    caption.textContent = `${im.domain} · ${im.label} · ${im.id}${im.split && im.split !== "local" ? ` (${im.split})` : ""}`;
    [...picker.querySelectorAll(".erf-thumb")].forEach((b, i) => {
      const on = pickerItems()[i].id === im.id;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  // ---- legend -------------------------------------------------------------
  legend.innerHTML = layers.map(l => `
    <div class="erf-leg">
      <span class="erf-dot" style="background:${C[l.name]}"></span>
      <b>${l.name}</b>
      <span class="mono">σ ${l.spread_x.toFixed(2)} · 2σ ${(2 * l.spread_x).toFixed(1)} · RF ${l.rf} px · s${l.stride}</span>
    </div>`).join("");

  // ---- layer cards --------------------------------------------------------
  const cards = layers.map(l => {
    const d = document.createElement("div");
    d.className = "erf-card";
    d.dataset.layer = l.name;
    d.innerHTML = `
      <div class="erf-card-head">
        <span class="erf-dot" style="background:${C[l.name]}"></span>
        <b>${l.name}</b><span class="tiny">${l.n_units} maps</span>
      </div>
      <div class="erf-crop">
        <img alt="">
        <svg viewBox="0 0 ${CROP} ${CROP}" aria-hidden="true"></svg>
      </div>
      <div class="erf-card-meta">σ ${l.spread_x.toFixed(2)} × ${l.spread_y.toFixed(2)} px</div>
      <div class="erf-card-meta">2σ ${(2 * l.spread_x).toFixed(1)} px · RF ${l.rf} px</div>`;
    layersHost.appendChild(d);
    return { l, img: d.querySelector("img"), svg: d.querySelector("svg") };
  });

  function clamp(v) { return Math.max(0, Math.min(224, v)); }

  // ---- render -------------------------------------------------------------
  function ring(svg, cx, cy, l, strokeWidth) {
    const e = document.createElementNS(NS, "ellipse");
    const rx = state.mode === "measured" ? 2 * l.spread_x : l.rf / 2;
    const ry = state.mode === "measured" ? 2 * l.spread_y : l.rf / 2;
    e.setAttribute("cx", cx); e.setAttribute("cy", cy);
    e.setAttribute("rx", rx.toFixed(2)); e.setAttribute("ry", ry.toFixed(2));
    e.dataset.layer = l.name;
    e.setAttribute("fill", C[l.name]); e.setAttribute("fill-opacity", "0.045");
    e.setAttribute("stroke", C[l.name]); e.setAttribute("stroke-width", strokeWidth);
    if (state.mode === "analytic") e.setAttribute("stroke-dasharray", "3 3");
    const t = document.createElementNS(NS, "title");
    t.textContent = `${l.name} · ${state.mode === "measured" ? `2σ ${(2 * l.spread_x).toFixed(1)} px` : `RF/2 ${(l.rf / 2).toFixed(1)} px`}`;
    e.appendChild(t);
    svg.appendChild(e);
  }

  function render() {
    // main stage: largest first so small fields stay visible
    stageSvg.replaceChildren();
    [...layers].sort((a, b) => b.rf - a.rf).forEach(l => ring(stageSvg, state.x, state.y, l, 1.05));

    const mk = (tag, attrs) => {
      const n = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    stageSvg.appendChild(mk("line", { x1: 0, x2: 224, y1: state.y, y2: state.y, stroke: "#14161c", "stroke-opacity": 0.35, "stroke-dasharray": "2 4" }));
    stageSvg.appendChild(mk("line", { x1: state.x, x2: state.x, y1: 0, y2: 224, stroke: "#14161c", "stroke-opacity": 0.35, "stroke-dasharray": "2 4" }));
    stageSvg.appendChild(mk("circle", { cx: state.x, cy: state.y, r: 6.5, fill: "none", stroke: "#1b6165", "stroke-opacity": 0.55, "stroke-width": 1 }));
    stageSvg.appendChild(mk("circle", { cx: state.x, cy: state.y, r: 3.1, fill: "#faf8f2", stroke: "#14161c", "stroke-width": 1.1 }));

    // layer crops: the selected point is held at the centre
    for (const c of cards) {
      c.img.style.width = `${(224 / CROP) * 100}%`;
      c.img.style.left = `${(-(state.x - HALF) / CROP) * 100}%`;
      c.img.style.top = `${(-(state.y - HALF) / CROP) * 100}%`;

      c.svg.replaceChildren();
      ring(c.svg, HALF, HALF, c.l, 1.2);
      c.svg.appendChild(mk("circle", { cx: HALF, cy: HALF, r: 2, fill: "#14161c" }));
    }

    xy.textContent = `x ${Math.round(state.x)} · y ${Math.round(state.y)}`;
  }

  // ---- pointer + keyboard -------------------------------------------------
  let dragging = false;
  function setFromEvent(e) {
    const r = stage.getBoundingClientRect();
    state.x = clamp(((e.clientX - r.left) / r.width) * 224);
    state.y = clamp(((e.clientY - r.top) / r.height) * 224);
    render();
  }

  stage.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragging = true;
    stage.focus({ preventScroll: true });
    setFromEvent(e);
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  stage.addEventListener("pointermove", e => { if (dragging) setFromEvent(e); });
  const stop = e => {
    dragging = false;
    try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
  };
  stage.addEventListener("pointerup", stop);
  stage.addEventListener("pointercancel", stop);

  stage.addEventListener("keydown", e => {
    const step = e.shiftKey ? 10 : 2;
    let dx = 0, dy = 0;
    if (e.key === "ArrowLeft") dx = -step;
    else if (e.key === "ArrowRight") dx = step;
    else if (e.key === "ArrowUp") dy = -step;
    else if (e.key === "ArrowDown") dy = step;
    else if (e.key === "Home") { state.x = 112; state.y = 112; }
    if (!dx && !dy && e.key !== "Home") return;
    e.preventDefault();
    state.x = clamp(state.x + dx);
    state.y = clamp(state.y + dy);
    render();
  });

  // ---- modes --------------------------------------------------------------
  const notes = {
    measured: "Rings are 2× the layer's mean gradient spread (E4f). This is the measured effective field, not a hard boundary.",
    analytic: "Rings are half the layer's theoretical receptive-field size. At depth the analytic field is much larger than the measured one.",
  };
  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll(".erf-mode").forEach(b => {
      const on = b.dataset.mode === mode;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    modeNote.textContent = notes[mode];
    render();
  }
  document.querySelectorAll(".erf-mode[data-mode]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
  document.getElementById("erf-centre")?.addEventListener("click", () => {
    state.x = 112; state.y = 112; render();
  });

  // ---- local image --------------------------------------------------------
  fileInput?.addEventListener("change", async e => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const bmp = await createImageBitmap(f);
      const c = document.createElement("canvas");
      c.width = 224; c.height = 224;
      const ctx = c.getContext("2d");
      const s = Math.min(bmp.width, bmp.height);
      ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 224, 224);
      custom = { id: `local/${f.name}`, src: c.toDataURL("image/jpeg", 0.9), domain: "local", label: f.name, split: "local" };
      buildPicker();
      select(custom);
    } catch (err) {
      caption.textContent = "That file could not be read as an image.";
    } finally {
      e.target.value = "";
    }
  });

  // ---- boot ---------------------------------------------------------------
  document.getElementById("erf-foot").textContent =
    `${data.images.length} corpus images · layer means from E4f · generated ${data.generated}`;
  buildPicker();
  select(current);
  setMode("measured");
})();
