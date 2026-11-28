(async () => {
  const { fmt } = VA;
  const host = document.getElementById("act-stage");
  if (!host) return;

  let data;
  try { data = await VA.data("./data/neurons.json"); }
  catch (e) {
    document.getElementById("act-shell")?.insertAdjacentHTML("beforebegin",
      `<div class="note">neurons.json is missing — run <code>python3 scripts/build_neuron_lab.py</code>.</div>`);
    return;
  }

  const C = { conv1: "#1b6165", conv2: "#1f3fb8", conv3: "#56652f", conv4: "#a8451d", conv5: "#6a3d72" };
  const NS = "http://www.w3.org/2000/svg";
  const N = 224;
  const names = ["conv1", "conv2", "conv3", "conv4", "conv5"];
  const state = { x: 112, y: 112 };
  let current = data.images[0];

  const stage = document.getElementById("act-stage");
  const stageImg = document.getElementById("act-img");
  const stageSvg = document.getElementById("act-svg");
  const picker = document.getElementById("act-picker");
  const list = document.getElementById("act-list");
  const cardsHost = document.getElementById("act-cards");
  const xy = document.getElementById("act-xy");
  const caption = document.getElementById("act-caption");

  const pad = n => String(n).padStart(3, "0");
  const clamp = v => Math.max(0, Math.min(N, v));
  const mk = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };

  // ---- KPI row ------------------------------------------------------------
  function updateKpis() {
    const s = current.layers[current.strongest];
    document.getElementById("act-kpis").innerHTML = [
      { v: String(names.length), l: "conv layers" },
      { v: `ch${pad(s.unit)}`, l: `largest peak · ${current.strongest}` },
      { v: fmt.f(s.peak, 1), l: "peak activation" },
      { v: `${s.grid_n} × ${s.grid_n}`, l: "map grid" },
    ].map(k => `<div class="kpi"><div class="v">${k.v}</div><div class="l">${k.l}</div></div>`).join("");
  }

  // ---- image picker --------------------------------------------------------
  function buildPicker() {
    picker.replaceChildren();
    data.images.forEach(im => {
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

  function markPicker() {
    [...picker.querySelectorAll(".erf-thumb")].forEach((b, i) => {
      const on = data.images[i].id === current.id;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  // ---- side list: top channel per layer -----------------------------------
  function buildList() {
    list.replaceChildren();
    names.forEach(name => {
      const L = current.layers[name];
      const row = document.createElement("button");
      row.type = "button";
      row.className = "act-row";
      row.dataset.layer = name;
      row.title = `Jump the probe to the ${name} peak`;
      row.setAttribute("aria-label",
        `${name}, channel ${pad(L.unit)}, peak ${L.peak.toFixed(1)} at ${Math.round(L.peak_x)}, ${Math.round(L.peak_y)}. Jump to peak.`);
      row.innerHTML = `
        <span class="erf-dot" style="background:${C[name]}"></span>
        <span class="who"><b>${name}</b><span class="unit">ch${pad(L.unit)}</span><span class="peak">peak ${L.peak.toFixed(1)}</span></span>
        <span class="at">peak at ${Math.round(L.peak_x)},${Math.round(L.peak_y)} · ${L.map_w}×${L.map_h} map</span>`;
      row.addEventListener("click", () => {
        state.x = L.peak_x;
        state.y = L.peak_y;
        render();
      });
      list.appendChild(row);
    });
  }

  // ---- heatmap -------------------------------------------------------------
  const STOPS = [
    [0.00, 27, 97, 101, 0.00],
    [0.18, 27, 97, 101, 0.30],
    [0.45, 120, 140, 80, 0.50],
    [0.68, 217, 164, 65, 0.68],
    [0.86, 168, 69, 29, 0.85],
    [1.00, 90, 32, 16, 0.93],
  ];

  function ramp(t) {
    t = Math.max(0, Math.min(1, t));
    for (let i = 1; i < STOPS.length; i++) {
      if (t <= STOPS[i][0]) {
        const a = STOPS[i - 1], b = STOPS[i];
        const u = (t - a[0]) / Math.max(b[0] - a[0], 1e-9);
        return [
          Math.round(a[1] + (b[1] - a[1]) * u),
          Math.round(a[2] + (b[2] - a[2]) * u),
          Math.round(a[3] + (b[3] - a[3]) * u),
          a[4] + (b[4] - a[4]) * u,
        ];
      }
    }
    return [90, 32, 16, 0.93];
  }

  function drawMap(card) {
    const L = current.layers[card.name];
    const n = L.grid_n;
    const off = document.createElement("canvas");
    off.width = n; off.height = n;
    const octx = off.getContext("2d");
    const image = octx.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const [r, g, b, a] = ramp(L.grid[i] / 255);
      const j = i * 4;
      image.data[j] = r;
      image.data[j + 1] = g;
      image.data[j + 2] = b;
      image.data[j + 3] = Math.round(a * 255);
    }
    octx.putImageData(image, 0, 0);

    card.ctx.clearRect(0, 0, N, N);
    card.ctx.imageSmoothingEnabled = true;
    card.ctx.drawImage(off, 0, 0, n, n, 0, 0, N, N);

    card.head.textContent = `ch${pad(L.unit)} · ${L.peak.toFixed(1)}`;
    card.coord.textContent = `map ${L.map_w}×${L.map_h} · peak ${Math.round(L.peak_x)},${Math.round(L.peak_y)}`;
  }

  function sample(L, x, y) {
    const n = L.grid_n;
    const gx = Math.max(0, Math.min(n - 1, (x / N) * n - 0.5));
    const gy = Math.max(0, Math.min(n - 1, (y / N) * n - 0.5));
    const x0 = Math.floor(gx), y0 = Math.floor(gy);
    const x1 = Math.min(n - 1, x0 + 1), y1 = Math.min(n - 1, y0 + 1);
    const tx = gx - x0, ty = gy - y0;
    const g = L.grid;
    const top = g[y0 * n + x0] * (1 - tx) + g[y0 * n + x1] * tx;
    const bot = g[y1 * n + x0] * (1 - tx) + g[y1 * n + x1] * tx;
    return (top * (1 - ty) + bot * ty) / 255;
  }

  // ---- layer cards ---------------------------------------------------------
  const cards = names.map(name => {
    const d = document.createElement("div");
    d.className = "erf-card";
    d.dataset.layer = name;
    d.innerHTML = `
      <div class="erf-card-head">
        <span class="erf-dot" style="background:${C[name]}"></span>
        <b>${name}</b><span class="tiny"></span>
      </div>
      <div class="act-map" tabindex="0" role="application"
           aria-label="Activation map for ${name}. Drag or use arrow keys to move the probe.">
        <img alt="">
        <canvas width="${N}" height="${N}"></canvas>
        <svg viewBox="0 0 ${N} ${N}" aria-hidden="true"></svg>
      </div>
      <div class="erf-card-meta act-coord"></div>
      <div class="erf-card-meta act-probe"></div>`;
    cardsHost.appendChild(d);

    const map = d.querySelector(".act-map");
    const canvas = d.querySelector("canvas");
    const card = {
      name,
      root: d,
      map,
      img: d.querySelector("img"),
      ctx: canvas.getContext("2d"),
      svg: d.querySelector("svg"),
      head: d.querySelector(".erf-card-head .tiny"),
      coord: d.querySelector(".act-coord"),
      probe: d.querySelector(".act-probe"),
    };

    map.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      map.focus({ preventScroll: true });
      mapDrag = map;
      setFromMap(e, map);
      try { map.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    map.addEventListener("pointermove", e => { if (mapDrag === map) setFromMap(e, map); });
    const stop = e => {
      if (mapDrag !== map) return;
      mapDrag = null;
      try { map.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    map.addEventListener("pointerup", stop);
    map.addEventListener("pointercancel", stop);
    map.addEventListener("keydown", keyStep);
    return card;
  });

  let mapDrag = null;
  function setFromMap(e, map) {
    const r = map.getBoundingClientRect();
    state.x = clamp(((e.clientX - r.left) / r.width) * N);
    state.y = clamp(((e.clientY - r.top) / r.height) * N);
    render();
  }

  // ---- render --------------------------------------------------------------
  function peakRing(svg, L, color, r) {
    const e = mk("circle", {
      cx: L.peak_x, cy: L.peak_y, r,
      fill: "none", stroke: color, "stroke-opacity": 0.8,
      "stroke-width": 1.1, "stroke-dasharray": "2 3",
    });
    const t = mk("title");
    t.textContent = `peak ${Math.round(L.peak_x)},${Math.round(L.peak_y)}`;
    e.appendChild(t);
    svg.appendChild(e);
  }

  function render() {
    stageSvg.replaceChildren();
    stageSvg.appendChild(mk("line", { x1: 0, x2: N, y1: state.y, y2: state.y, stroke: "#14161c", "stroke-opacity": 0.35, "stroke-dasharray": "2 4" }));
    stageSvg.appendChild(mk("line", { x1: state.x, x2: state.x, y1: 0, y2: N, stroke: "#14161c", "stroke-opacity": 0.35, "stroke-dasharray": "2 4" }));

    const s = current.layers[current.strongest];
    peakRing(stageSvg, s, C[current.strongest], 9);
    stageSvg.appendChild(mk("circle", { cx: state.x, cy: state.y, r: 6.5, fill: "none", stroke: "#1b6165", "stroke-opacity": 0.55, "stroke-width": 1 }));
    stageSvg.appendChild(mk("circle", { cx: state.x, cy: state.y, r: 3.1, fill: "#faf8f2", stroke: "#14161c", "stroke-width": 1.1 }));

    for (const card of cards) {
      const L = current.layers[card.name];
      card.svg.replaceChildren();
      peakRing(card.svg, L, C[card.name], 5);
      card.svg.appendChild(mk("circle", { cx: state.x, cy: state.y, r: 5.2, fill: "none", stroke: "#faf8f2", "stroke-opacity": 0.8, "stroke-width": 1 }));
      card.svg.appendChild(mk("circle", { cx: state.x, cy: state.y, r: 3.1, fill: "#faf8f2", stroke: "#14161c", "stroke-width": 1.1 }));

      const rel = sample(L, state.x, state.y);
      card.probe.textContent = `probe ${(rel * L.peak).toFixed(1)}`;
      card.probe.title = `${Math.round(rel * 100)}% of this channel's peak`;
    }

    xy.textContent = `x ${Math.round(state.x)} · y ${Math.round(state.y)}`;
  }

  // ---- select image --------------------------------------------------------
  function select(im) {
    current = im;
    stageImg.src = im.src;
    stageImg.alt = `Selected image: ${im.label}`;
    cards.forEach(c => { c.img.src = im.src; });
    caption.textContent = `${im.domain} · ${im.label} · ${im.id}${im.split && im.split !== "local" ? ` (${im.split})` : ""}`;

    cards.forEach(drawMap);
    updateKpis();
    buildList();

    const s = im.layers[im.strongest];
    state.x = s.peak_x;
    state.y = s.peak_y;
    markPicker();
    render();
  }

  // ---- stage pointer + keyboard -------------------------------------------
  let dragging = false;
  function setFromStage(e) {
    const r = stage.getBoundingClientRect();
    state.x = clamp(((e.clientX - r.left) / r.width) * N);
    state.y = clamp(((e.clientY - r.top) / r.height) * N);
    render();
  }

  stage.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragging = true;
    stage.focus({ preventScroll: true });
    setFromStage(e);
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  stage.addEventListener("pointermove", e => { if (dragging) setFromStage(e); });
  const stopStage = e => {
    dragging = false;
    try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
  };
  stage.addEventListener("pointerup", stopStage);
  stage.addEventListener("pointercancel", stopStage);

  function keyStep(e) {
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
  }
  stage.addEventListener("keydown", keyStep);

  // ---- actions -------------------------------------------------------------
  document.getElementById("act-centre").addEventListener("click", () => {
    state.x = 112; state.y = 112; render();
  });
  document.getElementById("act-peak").addEventListener("click", () => {
    const s = current.layers[current.strongest];
    state.x = s.peak_x; state.y = s.peak_y; render();
  });

  // ---- boot ----------------------------------------------------------------
  document.getElementById("act-foot").textContent =
    `${data.images.length} corpus images · AlexNet IMAGENET1K_V1 · top-1 channel per layer · generated ${data.generated}`;
  buildPicker();
  select(current);
})();
