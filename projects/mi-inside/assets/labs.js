/* Interactive plates: attention explorer, superposition sweep, dictionary
   threshold, circuit ablation and lens depth. Each demo builds its own DOM
   inside .demo[data-demo] and reads its colours from the page palette. */
(() => {
  const seed = document.querySelectorAll("[data-demo]");
  if (!seed.length) return;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const NS = "http://www.w3.org/2000/svg";
  const svg = (tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const norm = (arr) => {
    const s = arr.reduce((a, b) => a + b, 0) || 1;
    return arr.map((v) => v / s);
  };
  const mix = (w) => `color-mix(in srgb, var(--accent) ${Math.round(w * 100)}%, transparent)`;

  function slider(root, label, min, max, step, value, fmt, onInput) {
    const wrap = el("label", "demo-slider");
    const head = el("span", "demo-slider-label");
    head.append(el("span", null, label), el("b", null, fmt(value)));
    const input = el("input");
    input.type = "range";
    input.min = min;
    input.max = max;
    input.step = step;
    input.value = value;
    input.setAttribute("aria-label", label);
    input.addEventListener("input", () => {
      head.lastChild.textContent = fmt(+input.value);
      onInput(+input.value);
    });
    wrap.append(head, input);
    root.append(wrap);
    return input;
  }

  /* ---------------------------------------------------------- attention */
  function attention(root) {
    const tokens = ["The", "cat", "sat", "on", "the", "mat", ".", "The", "cat", "sat"];
    const heads = { previous: "previous token", induction: "induction", content: "content words" };
    let head = "induction";
    let pinned = 5;

    const controls = el("div", "demo-controls");
    const seg = el("div", "demo-seg");
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", "Attention head");
    const readout = el("p", "demo-readout");
    controls.append(seg, readout);
    root.append(controls);

    const grid = el("div", "att-grid");
    grid.style.gridTemplateColumns = `82px repeat(${tokens.length}, minmax(0, 1fr))`;
    const colHeads = [], rowHeads = [], cells = [];

    grid.append(el("div", "att-corner", "query \u2193  key \u2192"));
    tokens.forEach((t) => {
      const c = el("div", "att-col", t);
      c.title = t;
      colHeads.push(c);
      grid.append(c);
    });
    tokens.forEach((t, i) => {
      const r = el("div", "att-row", t);
      rowHeads.push(r);
      grid.append(r);
      const row = [];
      tokens.forEach((k, j) => {
        const cell = el("button", "att-cell");
        cell.type = "button";
        cell.innerHTML = "<i></i>";
        cell.setAttribute("aria-label", `query ${t}, key ${k}`);
        cell.addEventListener("mouseenter", () => show(i, j));
        cell.addEventListener("focus", () => show(i, j));
        cell.addEventListener("click", () => { pinned = i; paint(); });
        grid.append(cell);
        row.push(cell);
      });
      cells.push(row);
    });
    root.append(grid);

    const legend = el("p", "demo-legend", "Hover a cell to read one query-key weight; click to pin the query. Width is the attention weight after the row is normalised.");
    root.append(legend);

    function weights() {
      const n = tokens.length;
      const m = tokens.map(() => Array(n).fill(0));
      for (let i = 0; i < n; i++) {
        if (head === "previous") {
          if (i > 0) m[i][i - 1] = 1;
          m[i][i] = Math.max(m[i][i], 0.08);
        } else if (head === "induction") {
          let prev = -1;
          for (let k = i - 2; k >= 0; k--) if (tokens[k] === tokens[i - 1]) { prev = k; break; }
          const j = prev >= 0 ? prev + 1 : i;
          m[i][j] = 1;
          m[i][i] = Math.max(m[i][i], 0.12);
        } else {
          const nouns = new Set([1, 3, 5]);
          for (let j = 0; j < n; j++) if (nouns.has(j)) m[i][j] = 1;
          m[i][i] = Math.max(m[i][i], 0.25);
        }
        m[i] = norm(m[i]);
      }
      return m;
    }

    function paint() {
      const m = weights();
      cells.forEach((row, i) => row.forEach((cell, j) => {
        const w = m[i][j];
        cell.firstChild.style.opacity = String(w);
        cell.classList.toggle("on", i === pinned);
        cell.title = `${tokens[i]} \u2192 ${tokens[j]}: ${w.toFixed(2)}`;
      }));
      rowHeads.forEach((r, i) => r.classList.toggle("on", i === pinned));
      readout.textContent = `pinned query: ${tokens[pinned]} \u00b7 ${heads[head]}`;
    }

    function show(i, j) {
      const m = weights();
      const w = m[i][j];
      cells.forEach((row, a) => row.forEach((cell, b) => {
        cell.classList.toggle("hl", a === i || b === j);
      }));
      readout.textContent = `${tokens[i]} attends to ${tokens[j]} \u00b7 weight ${w.toFixed(2)} \u00b7 ${heads[head]}`;
    }

    Object.entries(heads).forEach(([id, label]) => {
      const b = el("button", null, label);
      b.type = "button";
      b.setAttribute("aria-pressed", String(id === head));
      b.addEventListener("click", () => {
        head = id;
        [...seg.children].forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
        paint();
      });
      seg.append(b);
    });

    grid.addEventListener("mouseleave", () => {
      cells.forEach((row) => row.forEach((c) => c.classList.remove("hl")));
      paint();
    });
    paint();
  }

  /* ------------------------------------------------------- superposition */
  function superposition(root) {
    const controls = el("div", "demo-controls");
    const readout = el("p", "demo-readout");
    const stage = el("div", "demo-canvas");
    root.append(controls, readout, stage, el("p", "demo-legend",
      "Five features in two dimensions. As the sparsity penalty rises, the directions spread apart and interference falls. Loss is interpolated from the measured sweep (0.099 to 0.004)."));
    const s = svg("svg", { viewBox: "0 0 400 300", role: "img", "aria-label": "Five feature directions in a two-dimensional plane" });
    s.classList.add("demo-svg");
    const defs = svg("defs");
    const marker = svg("marker", { id: "demo-arrow", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse" });
    const mp = svg("path", { d: "M0 0 L10 5 L0 10 z" });
    mp.setAttribute("class", "d-fill-acc");
    marker.append(mp);
    defs.append(marker);
    s.append(defs);
    stage.append(s);

    const cx = 200, cy = 150, R = 96;
    s.append(svg("circle", { cx, cy, r: R, class: "d-plot", fill: "none" }));
    s.append(svg("line", { x1: cx - R - 12, y1: cy, x2: cx + R + 12, y2: cy, class: "d-rule-faint" }));
    s.append(svg("line", { x1: cx, y1: cy - R - 12, x2: cx, y2: cy + R + 12, class: "d-rule-faint" }));
    const vec = svg("g");
    s.append(vec);

    let lam = 0.35;
    const losses = [0.099, 0.06, 0.03, 0.012, 0.004];

    function draw() {
      vec.replaceChildren();
      const spread = 72 * (0.34 + 0.66 * lam);
      let worst = 0;
      const angs = [];
      for (let i = 0; i < 5; i++) {
        const a = (-90 + i * spread) * Math.PI / 180;
        angs.push(a);
        const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
        const line = svg("line", { x1: cx, y1: cy, x2: x, y2: y, class: "d-edge-acc" });
        line.style.color = "var(--accent)";
        line.setAttribute("marker-end", "url(#demo-arrow)");
        line.setAttribute("stroke-width", "1.4");
        vec.append(line);
        vec.append(svg("circle", { cx: x, cy: y, r: 3.4, class: "d-fill-acc" }));
        const tx = cx + (R + 14) * Math.cos(a), ty = cy + (R + 14) * Math.sin(a);
        const label = svg("text", { x: tx, y: ty + 3, class: "d-mono", "text-anchor": Math.abs(Math.cos(a)) < 0.35 ? "middle" : (Math.cos(a) > 0 ? "start" : "end") }, `f${i + 1}`);
        vec.append(label);
      }
      for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
        worst = Math.max(worst, Math.abs(Math.cos(angs[i] - angs[j])));
      }
      const t = clamp(lam, 0, 1);
      const p = t * (losses.length - 1);
      const k = Math.min(losses.length - 2, Math.floor(p));
      const loss = lerp(losses[k], losses[k + 1], p - k);
      readout.textContent = `sparsity ${t.toFixed(2)} \u00b7 interference ${worst.toFixed(2)} \u00b7 loss ${loss.toFixed(3)}`;
    }

    slider(controls, "sparsity penalty", 0, 1, 0.01, lam, (v) => v.toFixed(2), (v) => { lam = v; draw(); });
    draw();
  }

  /* ----------------------------------------------------------- dictionary */
  function dictionary(root) {
    const controls = el("div", "demo-controls");
    const readout = el("p", "demo-readout");
    root.append(controls, readout);
    const bars = el("div", "demo-bars");
    root.append(bars, el("p", "demo-legend",
      "Measured on a 60-feature dictionary: reconstruction stays near 1.00 while recovery falls and dead features rise as the code is made sparser."));

    const rows = [
      { name: "reconstruction R\u00b2", value: 1.0, note: "1.00", max: 1 },
      { name: "dead features", value: 16, note: "16 / 60", max: 60 },
      { name: "recovered features", value: 12, note: "12 / 20", max: 20 },
    ];

    function render(l0) {
      const t = clamp((l0 - 6.7) / (16.4 - 6.7), 0, 1);
      const dead = Math.round(lerp(16, 37, t));
      const rec = Math.round(lerp(12, 7, t));
      rows[1].value = dead; rows[1].note = `${dead} / 60`;
      rows[2].value = rec; rows[2].note = `${rec} / 20`;
      bars.replaceChildren();
      rows.forEach((r) => {
        const row = el("div", "demo-bar");
        row.append(el("span", "demo-bar-label", r.name));
        const track = el("div", "demo-bar-track");
        const fill = el("div", "demo-bar-fill");
        fill.style.width = `${(r.value / r.max) * 100}%`;
        track.append(fill);
        row.append(track, el("b", "demo-bar-value", r.note));
        bars.append(row);
      });
      readout.textContent = `L0 ${l0.toFixed(1)} \u00b7 active features ${Math.max(1, Math.round(l0))} \u00b7 dead ${dead} \u00b7 recovered ${rec} of 20`;
    }

    slider(controls, "target L0", 6.7, 16.4, 0.1, 11.0, (v) => v.toFixed(1), render);
    render(11.0);
  }

  /* -------------------------------------------------------------- circuit */
  function circuit(root) {
    const parts = [
      { id: "name", label: "name movers", w: 0.62 },
      { id: "induct", label: "induction heads", w: 0.18 },
      { id: "dup", label: "duplicate tokens", w: 0.12 },
      { id: "mlp", label: "MLP", w: 0.08 },
      { id: "neg", label: "negative movers", w: -0.14 },
    ];
    const on = { name: true, induct: true, dup: true, mlp: true, neg: true };
    const controls = el("div", "demo-controls");
    const readout = el("p", "demo-readout");
    const stage = el("div", "demo-canvas");
    root.append(controls, readout, stage, el("p", "demo-legend",
      "An additive toy, not a model run: toggle a head class and watch the metric move. The backup path is why ablation of the name movers does not zero the behaviour."));

    parts.forEach((p) => {
      const b = el("button", "demo-toggle", p.label);
      b.type = "button";
      b.dataset.part = p.id;
      b.setAttribute("aria-pressed", "true");
      b.addEventListener("click", () => {
        on[p.id] = !on[p.id];
        b.setAttribute("aria-pressed", String(on[p.id]));
        render();
      });
      controls.append(b);
    });

    const s = svg("svg", { viewBox: "0 0 520 150", role: "img", "aria-label": "Logit difference under ablation" });
    s.classList.add("demo-svg");
    stage.append(s);
    const base = 0.86;

    function render() {
      let total = 0;
      parts.forEach((p) => {
        if (!on[p.id]) return;
        let w = p.w;
        if (p.id === "induct" && !on.name) w *= 2;
        total += w;
      });
      s.replaceChildren();
      const x = 40, y = 54, w = 420, h = 30;
      s.append(svg("rect", { x, y, width: w, height: h, rx: 4, class: "d-track" }));
      s.append(svg("rect", { x, y, width: Math.max(0, w * clamp(total / 1.1, 0, 1)), height: h, rx: 4, class: "d-bar-acc" }));
      s.append(svg("text", { x, y: y - 16, class: "d-mono" }, `logit difference ${total.toFixed(2)}`));
      s.append(svg("text", { x, y: y + h + 22, class: "d-mono" }, `baseline ${base.toFixed(2)}`));
      s.append(svg("line", { x1: x + w * (base / 1.1), y1: y - 6, x2: x + w * (base / 1.1), y2: y + h + 6, class: "d-axis" }));
      readout.textContent = total < 0.1 ? "behaviour mostly gone" : (on.name ? "all paths active" : "backup path engaged \u2014 the metric falls, but does not fail");
    }
    render();
  }

  /* ----------------------------------------------------------------- lens */
  function lens(root) {
    const controls = el("div", "demo-controls");
    const readout = el("p", "demo-readout");
    const list = el("div", "demo-bars");
    root.append(controls, readout, list, el("p", "demo-legend",
      "Illustrative logit-lens ranking for \u201cThe capital of France is\u201d. Decodability rises with depth; the readout tracks the measured lens accuracy (0.502 to 1.0)."));

    let layer = 6;
    function probs(t) {
      return norm([0.02 + 0.58 * t, 0.34 * (1 - t) + 0.04, 0.12 * (1 - t) + 0.01, 0.30 * (1 - t) + 0.02]);
    }
    function render() {
      const t = layer / 12;
      const cands = ["Paris", "France", "London", "the"].map((tok, i) => ({ tok, p: probs(t)[i] })).sort((a, b) => b.p - a.p);
      list.replaceChildren();
      cands.forEach((c) => {
        const row = el("div", "demo-bar");
        row.append(el("span", "demo-bar-label", c.tok));
        const track = el("div", "demo-bar-track");
        const fill = el("div", "demo-bar-fill");
        fill.style.width = `${Math.round(c.p * 100)}%`;
        track.append(fill);
        row.append(track, el("b", "demo-bar-value", c.p.toFixed(2)));
        list.append(row);
      });
      readout.textContent = `layer ${layer} of 12 \u00b7 lens accuracy ${(0.502 + 0.498 * t).toFixed(3)}`;
    }
    slider(controls, "layer", 0, 12, 1, layer, (v) => String(v), (v) => { layer = v; render(); });
    render();
  }

  const demos = { attention, superposition, dictionary, circuit, lens };
  document.querySelectorAll("[data-demo]").forEach((node) => {
    const fn = demos[node.dataset.demo];
    const stage = node.querySelector(".demo-stage");
    if (fn && stage) fn(stage);
  });
})();
