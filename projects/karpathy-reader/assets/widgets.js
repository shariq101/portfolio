/* ==========================================================================
   widgets.js — instruments, part 1
   autograd · function · nll · softmax · bigram · bigram-nn · window · embed
   ========================================================================== */
(function () {
  "use strict";
  const KC = (window.KC = window.KC || {});
  const W = (KC.w = {});
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  W.num = (x, d = 2) => (Math.abs(x) >= 1e5 || (Math.abs(x) < 1e-3 && x !== 0) ? x.toExponential(2) : (+x).toFixed(d));
  W.clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  W.svg = (w, h, inner, cls) => '<svg viewBox="0 0 ' + w + " " + h + '" style="width:100%;height:auto" class="' + (cls || "") + '">' + inner + "</svg>";
  W.lerp = (a, b, t) => a + (b - a) * t;

  W.range = function (host, o) {
    const id = "w" + Math.random().toString(36).slice(2, 8);
    const el = document.createElement("label");
    el.className = "ctrl";
    const fmt = o.fmt || ((v) => v);
    el.innerHTML =
      '<span>' + o.label + '<b id="' + id + 'o">' + fmt(o.value) + "</b></span>" +
      '<input id="' + id + '" type="range" min="' + o.min + '" max="' + o.max + '" step="' + (o.step || 1) + '" value="' + o.value + '">';
    host.appendChild(el);
    const inp = el.querySelector("input"), out = el.querySelector("b");
    const get = () => parseFloat(inp.value);
    inp.addEventListener("input", () => {
      out.textContent = fmt(get());
      if (o.on) o.on(get());
    });
    return { el, input: inp, get, set(v) { inp.value = v; out.textContent = fmt(v); } };
  };

  W.pick = function (host, o) {
    const wrap = document.createElement("div");
    wrap.className = "ctrl";
    wrap.style.flex = "0 0 auto";
    wrap.innerHTML = "<span>" + o.label + "</span>";
    const seg = document.createElement("div");
    seg.className = "seg";
    o.options.forEach((op, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = op.label;
      if (i === (o.value || 0)) b.className = "on";
      b.addEventListener("click", () => {
        Array.from(seg.children).forEach((c) => c.classList.remove("on"));
        b.classList.add("on");
        o.on(op.value, i);
      });
      seg.appendChild(b);
    });
    wrap.appendChild(seg);
    host.appendChild(wrap);
    return seg;
  };

  W.btn = function (host, label, cls, on) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn sm " + (cls || "");
    b.textContent = label;
    b.addEventListener("click", on);
    host.appendChild(b);
    return b;
  };

  W.stat = (label, value, id) => '<div class="stat"><span>' + label + "</span><b" + (id ? ' id="' + id + '"' : "") + ">" + value + "</b></div>";

  /* =========================================================== 1. autograd */
  KC.registerWidget("autograd", function (host, cfg) {
    const compact = !!(cfg && cfg.compact);
    let A = 2, B = -3, C = 10, F = -2;
    let fstep = 7, bstep = 0, tab = "graph", hover = null;

    const nodes = [
      { id: "a", label: "a", x: 18, y: 16, op: "", prev: [] },
      { id: "b", label: "b", x: 18, y: 92, op: "", prev: [] },
      { id: "c", label: "c", x: 18, y: 168, op: "", prev: [] },
      { id: "f", label: "f", x: 18, y: 244, op: "", prev: [] },
      { id: "e", label: "e", x: 208, y: 54, op: "*", prev: ["a", "b"] },
      { id: "d", label: "d", x: 208, y: 162, op: "+", prev: ["e", "c"] },
      { id: "L", label: "L", x: 398, y: 108, op: "*", prev: ["d", "f"] },
    ];
    const pos = {};
    nodes.forEach((n) => (pos[n.id] = n));
    const fwd = ["a", "b", "e", "c", "d", "f", "L"];
    const bwd = ["L", "d", "f", "e", "c", "a", "b"];
    const NW = 96, NH = 46;

    function vals() {
      const e = A * B, d = e + C, L = d * F;
      return {
        a: { v: A, g: 0 }, b: { v: B, g: 0 }, c: { v: C, g: 0 }, f: { v: F, g: 0 },
        e: { v: e, g: 0, local: "de/da = b, de/db = a" },
        d: { v: d, g: 0, local: "dd/de = 1, dd/dc = 1" },
        L: { v: L, g: 0, local: "dL/dd = f, dL/df = d" },
      };
    }

    host.innerHTML =
      '<div class="wg-bar" id="agbar" style="padding:0 0 12px"></div>' +
      (compact ? "" :
        '<div class="seg" id="agTab" style="margin-bottom:12px"><button type="button" class="on" data-t="graph">graph</button>' +
        '<button type="button" data-t="objects">Value objects</button><button type="button" data-t="topo">topo order</button></div>') +
      '<div id="agviz"></div>' +
      '<div class="readout" id="agro" style="margin-top:11px"></div>' +
      '<div class="wg-note" id="agnote"></div>';

    const bar = host.querySelector("#agbar");
    if (!compact) {
      [["a", -5, 5, 0.5], ["b", -5, 5, 0.5], ["c", -10, 10, 0.5], ["f", -5, 5, 0.5]].forEach(([k, lo, hi, st]) => {
        W.range(bar, {
          label: k, min: lo, max: hi, step: st, value: { a: A, b: B, c: C, f: F }[k],
          fmt: (v) => v.toFixed(1),
          on: (v) => { if (k === "a") A = v; if (k === "b") B = v; if (k === "c") C = v; if (k === "f") F = v; fstep = 7; bstep = 0; draw(); },
        });
      });
    }
    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-left:auto";
    bar.appendChild(btns);
    W.btn(btns, "Forward →", "", () => { fstep = Math.min(fwd.length, fstep + 1); if (bstep) bstep = Math.min(bstep + 1, bwd.length); draw(); });
    W.btn(btns, "← Backward", "primary", () => { fstep = fwd.length; bstep = Math.min(bwd.length, bstep + 1); draw(); });
    W.btn(btns, "Reset", "ghost", () => { fstep = 7; bstep = 0; draw(); });

    if (!compact) {
      host.querySelectorAll("#agTab button").forEach((b) =>
        b.addEventListener("click", () => {
          host.querySelectorAll("#agTab button").forEach((x) => x.classList.remove("on"));
          b.classList.add("on");
          tab = b.dataset.t;
          draw();
        })
      );
    }

    function edgePath(a, b) {
      const p = pos[a], q = pos[b];
      const x1 = p.x + NW, y1 = p.y + NH / 2, x2 = q.x, y2 = q.y + NH / 2;
      const mx = (x1 + x2) / 2;
      return "M" + x1 + " " + y1 + " C" + mx + " " + y1 + " " + mx + " " + y2 + " " + x2 + " " + y2;
    }

    function drawGraph(V) {
      const revealed = new Set(fwd.slice(0, fstep));
      const back = new Set(bwd.slice(0, bstep));
      let edges = "";
      nodes.forEach((n) =>
        n.prev.forEach((p) => {
          const active = back.has(n.id) && back.has(p);
          edges += '<path d="' + edgePath(p, n.id) + '" fill="none" stroke="' + (active ? "var(--green)" : "var(--border)") + '" stroke-width="' + (active ? 2 : 1.3) + '"/>';
          const mid = { x: (pos[p].x + NW + pos[n.id].x) / 2, y: (pos[p].y + pos[n.id].y) / 2 + NH / 2 };
          edges += '<text x="' + mid.x + '" y="' + (mid.y - 5) + '" fill="var(--muted)" font-size="10" text-anchor="middle">' + n.op + "</text>";
        })
      );
      let g = "";
      nodes.forEach((n) => {
        const v = V[n.id];
        const on = revealed.has(n.id);
        const isBack = back.has(n.id);
        const isHover = hover === n.id;
        const opColor = n.id === "L" ? "var(--accent)" : "var(--violet)";
        g += '<g data-n="' + n.id + '" style="cursor:pointer">' +
          '<rect x="' + n.x + '" y="' + n.y + '" width="' + NW + '" height="' + NH + '" rx="2" fill="' + (isHover ? "var(--surface-3)" : "var(--surface)") + '" stroke="' + (isBack ? "var(--green)" : isHover ? "var(--accent)" : "var(--border)") + '" stroke-width="' + (isBack ? 1.4 : 1) + '"/>' +
          (n.op ? '<circle cx="' + (n.x + NW) + '" cy="' + (n.y + NH / 2) + '" r="9" fill="var(--bg)" stroke="var(--border)"/><text x="' + (n.x + NW) + '" y="' + (n.y + NH / 2 + 3.5) + '" text-anchor="middle" font-size="10" fill="' + opColor + '">' + n.op + "</text>" : "") +
          '<text x="' + (n.x + 10) + '" y="' + (n.y + 15) + '" font-size="10.5" font-weight="600" fill="var(--text)">' + n.label + "</text>" +
          '<text x="' + (n.x + 10) + '" y="' + (n.y + 28) + '" font-size="9.5" fill="var(--muted)">' + (on ? "data " + W.num(v.v, 1) : "data —") + "</text>" +
          '<text x="' + (n.x + 10) + '" y="' + (n.y + 40) + '" font-size="9.5" fill="' + (v.g ? "var(--green)" : "var(--faint)") + '">' + (isBack ? "grad " + W.num(v.g, 2) : "grad —") + "</text>" +
          "</g>";
      });
      return W.svg(510, 306, edges + g);
    }

    function drawObjects(V) {
      const order = ["a", "b", "c", "f", "e", "d", "L"];
      const opName = { a: "", b: "", c: "", f: "", e: "*", d: "+", L: "*" };
      const prev = { a: "()", b: "()", c: "()", f: "()", e: "{a,b}", d: "{e,c}", L: "{d,f}" };
      let rows = order.map((k) => {
        const revealed = fstep >= fwd.indexOf(k) + 1;
        return "<tr><td><code>" + k + "</code></td><td>" + (revealed ? W.num(V[k].v, 2) : "—") + "</td><td>" +
          (bstep >= bwd.indexOf(k) + 1 ? W.num(V[k].g, 3) : "0") + "</td><td><code>" + (opName[k] || "leaf") + "</code></td><td><code>" +
          prev[k] + "</code></td><td>" + (opName[k] ? "closure" : "<code>lambda: None</code>") + "</td></tr>";
      }).join("");
      return '<div class="tbl-wrap" style="margin:0"><table class="tbl"><thead><tr><th>Value</th><th>data</th><th>grad</th><th>_op</th><th>_prev</th><th>_backward</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    }

    function drawTopo(V) {
      const chips = fwd.map((k, i) =>
        '<span class="chip" style="' + (fstep > i ? "border-color:var(--accent);color:var(--accent)" : "") + '">' + (i + 1) + ". " + k + "</span>"
      ).join("");
      const backChips = bwd.map((k, i) =>
        '<span class="chip" style="' + (bstep > i ? "border-color:var(--green);color:var(--green)" : "") + '">' + k + "</span>"
      ).join("");
      return '<div style="padding:6px 0"><div class="kicker" style="margin-bottom:8px">build_topo() post-order — children before parents</div>' +
        '<div class="chips" style="margin-bottom:16px">' + chips + "</div>" +
        '<div class="kicker" style="margin-bottom:8px">reversed(topo) — apply _backward() leafward</div>' +
        '<div class="chips">' + backChips + "</div>" +
        '<div class="wg-note" style="margin-top:14px">This is exactly why <code>backward()</code> is three steps: walk the graph, order it so every node comes after everything that consumes it, then call the closures in reverse. No node sees a partial gradient from a sibling that has not run yet.</div></div>';
    }

    function draw() {
      const V = vals();
      // gradients
      V.L.g = 1;
      V.d.g = F;
      V.f.g = V.d.v;
      V.e.g = F;
      V.c.g = F;
      V.a.g = F * B;
      V.b.g = F * A;

      const viz = host.querySelector("#agviz");
      if (tab === "objects") viz.innerHTML = drawObjects(V);
      else if (tab === "topo") viz.innerHTML = drawTopo(V);
      else viz.innerHTML = drawGraph(V);
      if (tab === "graph") {
        viz.querySelectorAll("[data-n]").forEach((g) => {
          g.addEventListener("mouseenter", () => { hover = g.dataset.n; draw(); });
          g.addEventListener("mouseleave", () => { hover = null; draw(); });
        });
      }

      const lastF = fwd[Math.max(0, fstep - 1)];
      const lastB = bwd[Math.max(0, bstep - 1)];
      host.querySelector("#agro").innerHTML =
        W.stat("L = (a·b + c)·f", W.num(V.L.v, 2), "agL") +
        W.stat("dL/da = f·b", W.num(V.a.g, 2), "agda") +
        W.stat("dL/db = f·a", W.num(V.b.g, 2), "agdb") +
        W.stat("dL/dc = f", W.num(V.c.g, 2), "agdc") +
        W.stat("dL/df = d", W.num(V.f.g, 2), "agdf");

      const notes = {
        a: "A leaf. <code>_prev</code> is empty, so <code>_backward</code> stays <code>lambda: None</code>. Gradients accumulate here and nowhere else.",
        b: "Another leaf. Nothing in the engine special-cases inputs; every node is the same class.",
        c: "Leaf that only participates in the addition.",
        f: "Leaf that multiplies the whole upstream sum. Its gradient is <code>d = -2</code>: a large lever on the output.",
        e: "e = a·b. The closure has already captured <code>self</code>, <code>other</code> and <code>out</code>, so it can compute <code>other.data * out.grad</code> later without being told the values again.",
        d: "d = e + c. Addition's local derivative is 1, so both inputs receive <code>out.grad</code> unchanged. This is why <code>+</code> is a gradient router, not a gradient maker.",
        L: "The root. <code>backward()</code> seeds <code>self.grad = 1</code> because ∂L/∂L = 1, then walks in reverse topological order.",
      };
      const target = hover || (bstep ? lastB : lastF);
      host.querySelector("#agnote").innerHTML =
        (tab === "graph" ? "<b>" + target + "</b> — " + (notes[target] || "") : "Hover a node to inspect it. Click Forward/Backward to walk the graph.") +
        (tab === "graph" ? ' <span style="color:var(--faint)">Chain rule at ' + lastB + ": " + (V[lastB] && V[lastB].local ? V[lastB].local : "∂L/∂" + lastB + " = 1 (seed)") + ".</span>" : "");
    }
    draw();
  });

  /* =========================================================== 2. function */
  KC.registerWidget("function", function (host, cfg) {
    const FNS = {
      tanh: { label: "tanh", f: (x) => Math.tanh(x), d: (x) => 1 - Math.tanh(x) ** 2, lo: -3, hi: 3, note: "tanh saturates: at |x| > 2 the derivative is under 0.08, so a deep stack of tanh layers multiplies many small numbers together and the gradient vanishes." },
      exp: { label: "exp", f: (x) => Math.exp(x), d: (x) => Math.exp(x), lo: -2.5, hi: 2.5, note: "exp is its own derivative. That is convenient, and dangerous: the value and the gradient grow together, so logits must be shifted before exponentiating." },
      relu: { label: "ReLU", f: (x) => Math.max(0, x), d: (x) => (x > 0 ? 1 : 0), lo: -3, hi: 3, note: "ReLU's derivative is a hard switch: 1 or 0. A unit stuck on the wrong side of zero gets exactly zero gradient and stops learning — the dead-neuron problem." },
      sigmoid: { label: "sigmoid", f: (x) => 1 / (1 + Math.exp(-x)), d: (x) => { const s = 1 / (1 + Math.exp(-x)); return s * (1 - s); }, lo: -6, hi: 6, note: "Sigmoid's derivative peaks at 0.25. Stack ten of them and the best-case scale factor is 0.25¹⁰ ≈ 1e-6." },
      square: { label: "x²", f: (x) => x * x, d: (x) => 2 * x, lo: -3, hi: 3, note: "The simplest non-linearity with a non-constant derivative. At x = 3 the slope is 6; at x = 0 it is 0 — the minimum." },
    };
    let key = (cfg && cfg.fn) || "tanh";
    let x0 = 0.9;
    const W_ = 540, H_ = 250, PL = 42, PB = 30, PT = 14, PR = 16;

    host.innerHTML = '<div class="wg-bar" id="fnbar" style="padding:0 0 10px"></div><div id="fnviz"></div>' +
      '<div class="readout" id="fnro" style="margin-top:10px"></div><div class="wg-note" id="fnnote"></div>';
    const bar = host.querySelector("#fnbar");
    let seg;
    function buildSeg() {
      bar.innerHTML = "";
      seg = W.pick(bar, {
        label: "function", value: Object.keys(FNS).indexOf(key),
        options: Object.keys(FNS).map((k) => ({ label: FNS[k].label, value: k })),
        on: (v) => { key = v; draw(); },
      });
    }
    buildSeg();
    const ctl = W.range(bar, { label: "x", min: FNS[key].lo, max: FNS[key].hi, step: 0.05, value: x0, fmt: (v) => v.toFixed(2), on: (v) => { x0 = v; draw(); } });

    function draw() {
      const fn = FNS[key];
      ctl.input.min = fn.lo; ctl.input.max = fn.hi;
      const N = 220;
      let ys = [], ds = [];
      for (let i = 0; i <= N; i++) {
        const x = fn.lo + ((fn.hi - fn.lo) * i) / N;
        ys.push([x, fn.f(x)]); ds.push([x, fn.d(x)]);
      }
      const ymin = Math.min.apply(null, ys.map((p) => p[1]).concat(ds.map((p) => p[1])));
      const ymax = Math.max.apply(null, ys.map((p) => p[1]).concat(ds.map((p) => p[1])));
      const pad = (ymax - ymin) * 0.12 || 0.5;
      const lo = ymin - pad, hi = ymax + pad;
      const sx = (x) => PL + ((x - fn.lo) / (fn.hi - fn.lo)) * (W_ - PL - PR);
      const sy = (y) => PT + (1 - (y - lo) / (hi - lo)) * (H_ - PT - PB);
      const path = (pts) => pts.map((p, i) => (i ? "L" : "M") + sx(p[0]).toFixed(1) + " " + sy(p[1]).toFixed(1)).join(" ");
      let grid = "";
      for (let k = 0; k <= 4; k++) {
        const y = lo + ((hi - lo) * k) / 4;
        grid += '<line x1="' + PL + '" x2="' + (W_ - PR) + '" y1="' + sy(y) + '" y2="' + sy(y) + '" stroke="var(--border-soft)"/>' +
          '<text x="' + (PL - 6) + '" y="' + (sy(y) + 3) + '" text-anchor="end" font-size="9" fill="var(--faint)">' + W.num(y, 1) + "</text>";
      }
      [fn.lo, 0, fn.hi].forEach((x) => {
        grid += '<line x1="' + sx(x) + '" x2="' + sx(x) + '" y1="' + PT + '" y2="' + (H_ - PB) + '" stroke="' + (x === 0 ? "var(--border)" : "var(--border-soft)") + '"/>';
      });
      const fx = fn.f(x0), dx = fn.d(x0);
      const t = 1.2;
      const tangent = "M" + sx(x0 - t) + " " + sy(fx - dx * t) + " L" + sx(x0 + t) + " " + sy(fx + dx * t);
      const viz = host.querySelector("#fnviz");
      viz.innerHTML = W.svg(W_, H_, grid +
        '<path d="' + path(ys) + '" fill="none" stroke="var(--accent)" stroke-width="2"/>' +
        '<path d="' + path(ds) + '" fill="none" stroke="var(--green)" stroke-width="1.6" stroke-dasharray="5 4"/>' +
        '<path d="' + tangent + '" stroke="var(--violet)" stroke-width="1.4" opacity=".85"/>' +
        '<circle cx="' + sx(x0) + '" cy="' + sy(fx) + '" r="4.5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>' +
        '<circle cx="' + sx(x0) + '" cy="' + sy(dx) + '" r="3.5" fill="var(--green)"/>' +
        '<text x="' + (W_ - PR) + '" y="' + (PT + 12) + '" text-anchor="end" font-size="10" fill="var(--accent)">f(x)</text>' +
        '<text x="' + (W_ - PR) + '" y="' + (PT + 25) + '" text-anchor="end" font-size="10" fill="var(--green)">f′(x)</text>' +
        '<text x="' + (W_ - PR) + '" y="' + (PT + 38) + '" text-anchor="end" font-size="10" fill="var(--violet)">tangent</text>' +
        '<text x="' + sx(x0) + '" y="' + (H_ - 8) + '" text-anchor="middle" font-size="10" fill="var(--violet)">x = ' + x0.toFixed(2) + "</text>");

      host.querySelector("#fnro").innerHTML =
        W.stat("f(x)", W.num(fx, 4)) + W.stat("f′(x)", W.num(dx, 4)) + W.stat("Δy per Δx", W.num(dx, 3)) +
        W.stat("saturation", W.num(Math.abs(dx), 3));
      host.querySelector("#fnnote").innerHTML = fn.note;
    }
    draw();
  });

  /* ================================================================ 3. nll */
  KC.registerWidget("nll", function (host) {
    let p = 0.1;
    const W_ = 520, H_ = 210, PL = 40, PB = 28, PT = 12, PR = 14;
    host.innerHTML = '<div class="wg-bar" id="nllbar" style="padding:0 0 10px"></div><div id="nllviz"></div>' +
      '<div class="readout" id="nllro" style="margin-top:10px"></div><div class="wg-note" id="nllnote"></div>';
    const ctl = W.range(host.querySelector("#nllbar"), {
      label: "probability of the correct token", min: 0.005, max: 1, step: 0.005, value: p,
      fmt: (v) => (v * 100).toFixed(1) + "%", on: (v) => { p = v; draw(); },
    });
    W.btn(host.querySelector("#nllbar"), "p = 1/27 (uniform)", "ghost", () => { p = 1 / 27; ctl.set(p); draw(); });
    W.btn(host.querySelector("#nllbar"), "p = 0.9", "ghost", () => { p = 0.9; ctl.set(p); draw(); });

    function draw() {
      const sx = (x) => PL + (x - 0.005) / (1 - 0.005) * (W_ - PL - PR);
      const sy = (y) => PT + (1 - y / 6.7) * (H_ - PT - PB);
      const pts = [];
      for (let i = 0; i <= 240; i++) {
        const x = 0.005 + (i / 240) * 0.995;
        pts.push([x, -Math.log(x)]);
      }
      const d = pts.map((q, i) => (i ? "L" : "M") + sx(q[0]).toFixed(1) + " " + sy(Math.min(6.6, q[1])).toFixed(1)).join(" ");
      let grid = "";
      [0, 1, 2, 3, 4, 6].forEach((y) => {
        grid += '<line x1="' + PL + '" x2="' + (W_ - PR) + '" y1="' + sy(y) + '" y2="' + sy(y) + '" stroke="var(--border-soft)"/>' +
          '<text x="' + (PL - 5) + '" y="' + (sy(y) + 3) + '" text-anchor="end" font-size="9" fill="var(--faint)">' + y + "</text>";
      });
      [0.01, 0.25, 0.5, 0.75, 1].forEach((x) => {
        grid += '<text x="' + sx(x) + '" y="' + (H_ - 8) + '" text-anchor="middle" font-size="9" fill="var(--faint)">' + (x * 100).toFixed(0) + "%</text>";
      });
      const loss = -Math.log(p);
      host.querySelector("#nllviz").innerHTML = W.svg(W_, H_, grid +
        '<path d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="2"/>' +
        '<line x1="' + sx(p) + '" x2="' + sx(p) + '" y1="' + PT + '" y2="' + (H_ - PB) + '" stroke="var(--violet)" stroke-dasharray="3 3"/>' +
        '<circle cx="' + sx(p) + '" cy="' + sy(Math.min(6.6, loss)) + '" r="4.5" fill="var(--violet)"/>' +
        '<text x="' + (PL + 6) + '" y="' + (PT + 12) + '" font-size="10" fill="var(--muted)">−ln p</text>' +
        '<text x="' + (W_ - PR) + '" y="' + (PT + 12) + '" text-anchor="end" font-size="10" fill="var(--faint)">nats per token</text>');
      host.querySelector("#nllro").innerHTML =
        W.stat("loss = −ln p", W.num(loss, 3)) + W.stat("perplexity = 1/p", W.num(1 / p, 1)) +
        W.stat("dL/dp", W.num(-1 / p, 2)) + W.stat("bits", W.num(loss / Math.LN2, 2));
      host.querySelector("#nllnote").innerHTML =
        "Cross-entropy is just <code>−ln p</code> applied to the probability the model gave the correct next token. Getting it wrong at <b>1%</b> costs 4.6 nats; at <b>0.1%</b> it costs 6.9. The gradient <code>−1/p</code> grows without bound as p → 0, which is why confidently wrong predictions dominate the update — and why label smoothing and clipping exist.";
    }
    draw();
  });

  /* ============================================================= 4. softmax */
  KC.registerWidget("softmax", function (host) {
    let logits = [2, 1, 0.5, -1, 3];
    let sub = true;
    host.innerHTML = '<div class="wg-bar" id="smbar" style="padding:0 0 10px"><label class="ctrl" style="flex:2 1 260px"><span>logits (comma separated)</span>' +
      '<input type="text" id="smin" value="' + logits.join(", ") + '"></label></div>' +
      '<div class="seg" id="smseg" style="margin-bottom:12px"><button type="button" class="on" data-s="1">subtract max</button><button type="button" data-s="0">naive exp</button></div>' +
      '<div id="smviz"></div><div class="wg-note" id="smnote"></div>';
    const bar = host.querySelector("#smbar");
    const inp = host.querySelector("#smin");
    inp.addEventListener("input", () => {
      const v = inp.value.split(",").map((x) => parseFloat(x)).filter((x) => !isNaN(x));
      if (v.length >= 2) { logits = v.slice(0, 7); draw(); }
    });
    W.btn(bar, "+1000 to all", "ghost", () => { logits = logits.map((x) => x + 1000); inp.value = logits.join(", "); draw(); });
    W.btn(bar, "reset", "ghost", () => { logits = [2, 1, 0.5, -1, 3]; inp.value = logits.join(", "); draw(); });
    host.querySelectorAll("#smseg button").forEach((b) =>
      b.addEventListener("click", () => {
        host.querySelectorAll("#smseg button").forEach((x) => x.classList.remove("on"));
        b.classList.add("on"); sub = b.dataset.s === "1"; draw();
      })
    );

    function draw() {
      const m = Math.max.apply(null, logits);
      const ex = logits.map((z) => (sub ? Math.exp(z - m) : Math.exp(z)));
      const sum = ex.reduce((a, b) => a + b, 0);
      const ps = ex.map((e) => e / sum);
      const maxp = Math.max.apply(null, ps);
      let rows = "";
      logits.forEach((z, i) => {
        const p = ps[i];
        rows += '<tr><td><code>z' + (i + 1) + '</code></td><td>' + z.toFixed(1) + "</td><td>" +
          (Number.isFinite(ex[i]) ? ex[i].toExponential(2) : "<b style=\"color:var(--red)\">Infinity</b>") + "</td><td>" +
          (Number.isFinite(p) ? (p * 100).toFixed(1) + "%" : "—") + "</td>" +
          '<td style="width:130px"><div style="height:6px;border-radius:3px;background:var(--surface-3);overflow:hidden"><i style="display:block;height:100%;width:' +
          (Number.isFinite(p) ? (p / maxp) * 100 : 0) + "%;background:linear-gradient(90deg,var(--accent),var(--violet))\"></i></div></td></tr>";
      });
      const overflow = !sub && logits.some((z) => z > 709);
      host.querySelector("#smviz").innerHTML =
        '<div class="tbl-wrap" style="margin:0"><table class="tbl"><thead><tr><th></th><th>logit</th><th>exp</th><th>probability</th><th></th></tr></thead><tbody>' +
        rows + "</tbody></table></div>" +
        '<div class="readout" style="margin-top:10px">' + W.stat("Σ exp", Number.isFinite(sum) ? sum.toExponential(2) : "Infinity") +
        W.stat("Σ p", Number.isFinite(sum) ? "1.000" : "NaN") + W.stat("max logit", m.toFixed(1)) + "</div>";
      host.querySelector("#smnote").innerHTML = overflow
        ? '<b style="color:var(--red)">Overflow.</b> exp(1000) is <code>Infinity</code> in float64, so every probability becomes <code>NaN</code>. Subtracting the max changes nothing mathematically — it divides numerator and denominator by the same constant — but it keeps the largest exponent at <code>e⁰ = 1</code>.'
        : "Softmax is invariant to adding a constant to every logit: the factor cancels top and bottom. That is why shifting by the max is free, and why the <b>absolute</b> logit values never matter — only their differences.";
    }
    draw();
  });

  /* ============================================================== 5. bigram */
  KC.registerWidget("bigram", function (host) {
    const D = KC.namesData;
    if (!D) { host.innerHTML = '<div style="color:var(--red);font-size:12px">names data missing</div>'; return; }
    const chars = D.chars, C = D.counts, N = chars.length;
    let row = chars.indexOf(".");
    let norm = true;
    const CELL = 13, PADL = 16, PADT = 14, W_ = PADL + N * CELL + 4, H_ = PADT + N * CELL + 4;
    host.innerHTML =
      '<div style="display:flex;gap:18px;flex-wrap:wrap">' +
      '<div style="flex:1 1 330px;min-width:0"><div id="bgviz"></div>' +
      '<div class="legend" style="margin-top:8px"><span><i style="background:var(--accent);opacity:.85"></i>higher count</span><span><i style="background:var(--surface-3)"></i>zero</span><span>row = previous char</span></div></div>' +
      '<div style="flex:1 1 240px;min-width:220px" id="bgside"></div></div>' +
      '<div class="wg-bar" id="bgbar" style="padding:14px 0 0"></div>' +
      '<div class="wg-note">Real counts from makemore\'s <code>names.txt</code> (' + D.nNames.toLocaleString() + " names, " + D.total.toLocaleString() + " pairs). Every name is wrapped in <code>.</code> at both ends, so row <code>.</code> is the first-letter distribution and column <code>.</code> is the end-of-name distribution.</div>";

    const bar = host.querySelector("#bgbar");
    const rowSel = W.pick(bar, {
      label: "row", value: 0,
      options: [{ label: ".", value: "." }, { label: "a", value: "a" }, { label: "e", value: "e" }, { label: "j", value: "j" }, { label: "q", value: "q" }, { label: "z", value: "z" }],
      on: (v) => { row = chars.indexOf(v); draw(); },
    });
    W.btn(bar, "Sample 6 names", "primary", () => sampleNames(6));
    W.btn(bar, "Toggle P / counts", "ghost", () => { norm = !norm; draw(); });

    function maxOf(arr) { return Math.max.apply(null, arr); }

    function draw() {
      const maxC = Math.max.apply(null, C.flat());
      let cells = "";
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const c = C[i][j];
          const a = c ? 0.12 + 0.82 * (Math.log(1 + c) / Math.log(1 + maxC)) : 0;
          const sel = i === row;
          cells += '<rect data-i="' + i + '" data-j="' + j + '" x="' + (PADL + j * CELL) + '" y="' + (PADT + i * CELL) + '" width="' + (CELL - 1.5) + '" height="' + (CELL - 1.5) + '" rx="1.5" fill="' + (c ? "rgba(88,166,255," + a.toFixed(2) + ")" : "var(--surface-2)") + '" stroke="' + (sel ? "var(--accent)" : "none") + '" stroke-width=".7"/>';
        }
      }
      let labels = "";
      for (let j = 0; j < N; j++) labels += '<text x="' + (PADL + j * CELL + CELL / 2 - 1) + '" y="' + (PADT - 4) + '" text-anchor="middle" font-size="7.5" fill="var(--faint)">' + chars[j] + "</text>";
      for (let i = 0; i < N; i++) labels += '<text x="' + (PADL - 4) + '" y="' + (PADT + i * CELL + CELL / 2 + 2.5) + '" text-anchor="end" font-size="7.5" fill="var(--faint)">' + chars[i] + "</text>";
      host.querySelector("#bgviz").innerHTML =
        '<svg viewBox="0 0 ' + W_ + " " + H_ + '" style="width:100%;height:auto" id="bgmap">' + cells + labels + "</svg>";

      const rowSum = C[row].reduce((a, b) => a + b, 0);
      const tops = C[row].map((c, j) => ({ c, j, p: c / rowSum })).sort((a, b) => b.c - a.c).slice(0, 6);
      host.querySelector("#bgside").innerHTML =
        '<div class="kicker">next character after "' + chars[row] + '"</div>' +
        '<div style="margin:8px 0 12px">' + tops.map((t) =>
          '<div style="display:flex;align-items:center;gap:8px;margin:5px 0;font-size:11.5px"><code style="width:14px">' + chars[t.j] + "</code>" +
          '<div style="flex:1;height:6px;background:var(--surface-3);border-radius:3px;overflow:hidden"><i style="display:block;height:100%;width:' + (t.c / tops[0].c) * 100 + "%;background:var(--accent)\"></i></div>" +
          '<span style="width:70px;text-align:right;color:var(--muted);font-family:var(--mono)">' + (t.p * 100).toFixed(1) + "%</span></div>"
        ).join("") + "</div>" +
        '<div class="readout">' + W.stat("row total", rowSum.toLocaleString()) + W.stat("non-zero", C[row].filter((x) => x).length + "/27") + "</div>" +
        '<div id="bgsample" style="margin-top:12px"></div>';

      const map = host.querySelector("#bgmap");
      map.addEventListener("mousemove", (e) => {
        const t = e.target;
        if (t.tagName !== "rect") return;
        const i = +t.dataset.i, j = +t.dataset.j;
        t.setAttribute("stroke", "var(--violet)");
        t.setAttribute("stroke-width", "1.2");
      });
      map.addEventListener("mouseout", (e) => {
        if (e.target.tagName === "rect") e.target.setAttribute("stroke", +e.target.dataset.i === row ? "var(--accent)" : "none");
      });
      map.addEventListener("click", (e) => {
        if (e.target.tagName !== "rect") return;
        row = +e.target.dataset.i;
        draw();
      });
    }

    function sampleNames(k) {
      const out = [];
      for (let n = 0; n < k; n++) {
        let cur = 0, s = "";
        for (let step = 0; step < 24; step++) {
          const rs = C[cur].reduce((a, b) => a + b, 0);
          let r = Math.random() * rs, j = 0;
          for (; j < N; j++) { r -= C[cur][j]; if (r <= 0) break; }
          j = Math.min(j, N - 1);
          if (j === 0) break;
          s += chars[j];
          cur = j;
        }
        out.push(s || "—");
      }
      const el = host.querySelector("#bgsample");
      if (el) el.innerHTML = '<div class="kicker">sampled from P</div><div style="font-family:var(--mono);font-size:12px;line-height:1.8;margin-top:6px">' + out.map((x) => "<div>› " + esc(x) + "</div>").join("") + "</div>";
    }
    draw();
  });

  /* =========================================================== 6. bigram-nn */
  KC.registerWidget("bigram-nn", function (host) {
    const D = KC.namesData;
    if (!D) { host.innerHTML = '<div style="color:var(--red);font-size:12px">names data missing</div>'; return; }
    const N = 27, C = D.counts;
    let Wm = [], lr = 0.8, batch = 48, running = false, step = 0, losses = [], raf = null;
    const rowSum = C.map((r) => r.reduce((a, b) => a + b, 0));
    const rowCum = [];
    for (let i = 0; i < N; i++) {
      let acc = 0;
      rowCum[i] = C[i].map((c) => (acc += c));
    }
    const totalPairs = rowSum.reduce((a, b) => a + b, 0);
    const rowCdf = [];
    { let acc = 0; for (let i = 0; i < N; i++) rowCdf[i] = (acc += rowSum[i]); }

    function reset() {
      Wm = Array.from({ length: N }, () => new Array(N).fill(0));
      step = 0; losses = []; running = false;
      if (raf) cancelAnimationFrame(raf), (raf = null);
      draw();
      setBtn();
    }
    function softmaxRow(i) {
      let m = -Infinity;
      for (let j = 0; j < N; j++) if (Wm[i][j] > m) m = Wm[i][j];
      let s = 0;
      const e = new Array(N);
      for (let j = 0; j < N; j++) { e[j] = Math.exp(Wm[i][j] - m); s += e[j]; }
      for (let j = 0; j < N; j++) e[j] /= s;
      return e;
    }
    function fullLoss() {
      let L = 0;
      for (let i = 0; i < N; i++) {
        if (!rowSum[i]) continue;
        const p = softmaxRow(i);
        for (let j = 0; j < N; j++) if (C[i][j]) L -= C[i][j] * Math.log(Math.max(1e-12, p[j]));
      }
      return L / totalPairs;
    }
    function samplePair() {
      const r = Math.random() * totalPairs;
      let i = 0;
      while (i < N - 1 && rowCdf[i] < r) i++;
      const rr = Math.random() * rowSum[i];
      let j = 0;
      while (j < N - 1 && rowCum[i][j] < rr) j++;
      return [i, j];
    }
    function trainStep() {
      const g = Array.from({ length: N }, () => new Array(N).fill(0));
      for (let b = 0; b < batch; b++) {
        const [i, j] = samplePair();
        const p = softmaxRow(i);
        for (let k = 0; k < N; k++) g[i][k] += p[k] - (k === j ? 1 : 0);
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) Wm[i][j] -= (lr * g[i][j]) / batch;
      step++;
      if (step % 12 === 0 || step < 40) {
        losses.push([step, fullLoss()]);
        if (losses.length > 220) losses.shift();
      }
    }
    function loop() {
      if (!running) return;
      for (let k = 0; k < 4; k++) trainStep();
      draw();
      raf = requestAnimationFrame(loop);
    }

    host.innerHTML =
      '<div style="display:flex;gap:16px;flex-wrap:wrap">' +
      '<div style="flex:0 0 300px"><div class="kicker" style="margin-bottom:6px">weights W (27 × 27)</div><canvas id="bnW" width="300" height="300" style="width:100%;max-width:300px;border:1px solid var(--border);border-radius:6px"></canvas>' +
      '<div class="legend" style="margin-top:6px"><span><i style="background:#c79a63"></i>positive</span><span><i style="background:#b5675a"></i>negative</span></div></div>' +
      '<div style="flex:1 1 240px;min-width:220px"><div class="kicker" style="margin-bottom:6px">cross-entropy on all pairs</div>' +
      '<canvas id="bnL" width="360" height="150" style="width:100%;height:auto;border:1px solid var(--border);border-radius:6px"></canvas>' +
      '<div class="readout" style="margin-top:10px" id="bnro"></div>' +
      '<div class="wg-note" style="margin-top:10px">Start: W = 0 → uniform <code>1/27</code>, loss <code>ln 27 = 3.296</code>. Train long enough and each row becomes <code>log counts</code> up to a constant — gradient descent on a bigram <i>is</i> counting, written differently.</div></div></div>' +
      '<div class="wg-bar" id="bnbar" style="padding:14px 0 0"></div>';
    const bar = host.querySelector("#bnbar");
    const lrC = W.range(bar, { label: "learning rate", min: 0.05, max: 2.5, step: 0.05, value: lr, fmt: (v) => v.toFixed(2), on: (v) => (lr = v) });
    const bC = W.range(bar, { label: "batch", min: 1, max: 256, step: 1, value: batch, on: (v) => (batch = v) });
    let bBtn, sBtn;
    bBtn = W.btn(bar, "▶ Train", "primary", () => { running = !running; setBtn(); if (running) loop(); });
    sBtn = W.btn(bar, "Single step", "", () => { for (let i = 0; i < 20; i++) trainStep(); draw(); });
    W.btn(bar, "Reset", "ghost", reset);
    function setBtn() { if (bBtn) bBtn.textContent = running ? "⏸ Pause" : "▶ Train"; }

    function draw() {
      const cw = 300 / N;
      const ctx = host.querySelector("#bnW").getContext("2d");
      ctx.clearRect(0, 0, 300, 300);
      let mx = 1e-6;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) mx = Math.max(mx, Math.abs(Wm[i][j]));
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const v = Wm[i][j] / mx;
        const a = Math.min(1, Math.abs(v) * 1.25);
        ctx.fillStyle = v >= 0 ? "rgba(88,166,255," + a.toFixed(3) + ")" : "rgba(247,120,186," + a.toFixed(3) + ")";
        ctx.fillRect(j * cw, i * cw, cw - 0.6, cw - 0.6);
      }
      // loss chart
      const c2 = host.querySelector("#bnL").getContext("2d");
      c2.clearRect(0, 0, 360, 150);
      c2.strokeStyle = "rgba(255,255,255,.08)";
      c2.strokeRect(0.5, 0.5, 359, 149);
      if (losses.length > 1) {
        const maxS = Math.max(2.6, Math.max.apply(null, losses.map((l) => l[1])) * 1.02);
        c2.beginPath();
        losses.forEach(([s, l], i) => {
          const x = 6 + (i / Math.max(1, losses.length - 1)) * 348;
          const y = 144 - ((l - 1.8) / (maxS - 1.8)) * 132;
          if (i === 0) c2.moveTo(x, y); else c2.lineTo(x, y);
        });
        c2.strokeStyle = "#c79a63"; c2.lineWidth = 1.8; c2.stroke();
        const last = losses[losses.length - 1];
        c2.fillStyle = "#c79a63";
        c2.beginPath();
        c2.arc(6 + 348, 144 - ((last[1] - 1.8) / (maxS - 1.8)) * 132, 3, 0, 7);
        c2.fill();
      }
      const L = step ? fullLoss() : Math.log(27);
      host.querySelector("#bnro").innerHTML = W.stat("loss", L.toFixed(4)) + W.stat("perplexity", Math.exp(L).toFixed(2)) + W.stat("steps", step.toLocaleString());
    }
    reset();
  });

  /* ============================================================== 7. window */
  KC.registerWidget("window", function (host) {
    const D = KC.namesData;
    const names = (D ? D.names : ["emma", "olivia", "ava", "isabella", "sophia"]).map((n) => "." + n + ".");
    let bi = 0, block = 3, pos = 0;
    host.innerHTML = '<div id="wdviz"></div><div class="wg-bar" id="wdbar" style="padding:12px 0 0"></div><div id="wdro" class="readout" style="margin-top:10px"></div>' +
      '<div class="wg-note">The shift by one is the whole language-modeling trick: the same sequence, offset by a single token, becomes the labels. Shapes are what the code assumes — <code>X</code> is <code>(batch, block_size)</code>, <code>Y</code> is <code>(batch,)</code> per example.</div>';
    const bar = host.querySelector("#wdbar");
    const bC = W.range(bar, { label: "block size", min: 1, max: 6, step: 1, value: block, on: (v) => { block = v; pos = 0; draw(); } });
    W.btn(bar, "Next window →", "", () => { pos = (pos + 1) % Math.max(1, names[bi].length - block - 1); draw(); });
    W.btn(bar, "Another name", "ghost", () => { bi = (bi + 1) % names.length; pos = 0; draw(); });

    function chips(str, from, len, cls) {
      return str.split("").map((c, i) => {
        const inWin = i >= from && i < from + len;
        return '<span class="chip" style="' + (inWin ? "border-color:" + cls + ";color:" + cls + ";background:color-mix(in srgb," + cls + " 12%,transparent);border-radius:5px;padding:4px 8px;font-family:var(--mono)" : "opacity:.35;border-radius:5px;padding:4px 8px") + '">' + (c === "." ? "·" : c) + "</span>";
      }).join("");
    }
    function draw() {
      const name = names[bi];
      const maxPos = Math.max(0, name.length - block - 1);
      pos = Math.min(pos, maxPos);
      const ctx = name.slice(pos, pos + block);
      const tgt = name.slice(pos + 1, pos + block + 1);
      host.querySelector("#wdviz").innerHTML =
        '<div style="font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);margin-bottom:6px">corpus string</div>' +
        '<div style="display:flex;gap:3px;flex-wrap:wrap;margin-bottom:14px">' + chips(name, pos, block, "var(--accent)") + "</div>" +
        '<div style="font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);margin-bottom:6px">X — context (input)</div>' +
        '<div style="display:flex;gap:3px;margin-bottom:12px">' + ctx.split("").map((c) => '<span class="chip" style="font-family:var(--mono);border-radius:5px">' + c + "</span>").join("") + "</div>" +
        '<div style="font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);margin-bottom:6px">Y — target (the same string, shifted one)</div>' +
        '<div style="display:flex;gap:3px">' + tgt.split("").map((c) => '<span class="chip" style="font-family:var(--mono);border-radius:5px;border-color:var(--green);color:var(--green)">' + c + "</span>").join("") + "</div>";
      host.querySelector("#wdro").innerHTML =
        W.stat("X shape", "(" + block + ",)") + W.stat("Y shape", "(1,)") +
        W.stat("vocab", "27") + W.stat("examples here", Math.max(0, name.length - block));
    }
    draw();
  });

  /* =============================================================== 8. embed */
  KC.registerWidget("embed", function (host) {
    let d = 6, ch = "e";
    const chars = "abcdefghijklmnopqrstuvwxyz.";
    // deterministic pseudo-random table so the picture is stable across renders
    let seed = 42;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
    const C = Array.from({ length: 27 }, () => Array.from({ length: 12 }, () => rnd() * 1.4));
    host.innerHTML = '<div style="display:flex;gap:18px;flex-wrap:wrap">' +
      '<div style="flex:1 1 260px"><div class="kicker" style="margin-bottom:6px">one-hot (27)</div><div id="emoh"></div>' +
      '<div class="kicker" style="margin:14px 0 6px">embedding row C[ix] (' + "d" + ')</div><div id="emrow"></div></div>' +
      '<div style="flex:1 1 300px"><div class="kicker" style="margin-bottom:6px">table C — 27 × d</div><div id="emtab"></div></div></div>' +
      '<div class="wg-bar" id="embar" style="padding:12px 0 0"></div><div class="readout" id="emro" style="margin-top:10px"></div>' +
      '<div class="wg-note">A one-hot row is a selector in disguise. <code>one_hot(ix) @ C</code> does 27×d multiplies, all but d of them by zero. <code>C[ix]</code> is the same result as a single row lookup — which is what <code>nn.Embedding</code> actually does. Values above are random (seeded); what is being taught is the indexing and the parameter count.</div>';
    const bar = host.querySelector("#embar");
    W.range(bar, { label: "embedding dim d", min: 2, max: 12, step: 1, value: d, on: (v) => { d = v; draw(); } });
    W.pick(bar, { label: "character", value: 7, options: [{ label: "a", value: "a" }, { label: "e", value: "e" }, { label: "q", value: "q" }, { label: "z", value: "z" }, { label: ".", value: "." }], on: (v) => { ch = v; draw(); } });

    function draw() {
      const ix = chars.indexOf(ch);
      host.querySelector("#emoh").innerHTML = '<div style="display:flex;gap:2px;flex-wrap:wrap">' +
        chars.split("").map((c, i) => '<div title="' + c + '" style="width:11px;height:16px;border-radius:2px;background:' + (i === ix ? "var(--accent)" : "var(--surface-3)") + '"></div>').join("") +
        "</div>" + '<div style="font-size:10.5px;color:var(--faint);margin-top:4px">exactly one 1.0 — the rest zeros</div>';
      host.querySelector("#emrow").innerHTML = '<div style="display:flex;gap:3px;flex-wrap:wrap">' +
        C[ix].slice(0, d).map((v) => '<div style="font:10px var(--mono);padding:3px 4px;border-radius:3px;background:color-mix(in srgb,var(--violet) ' + (Math.abs(v) * 40) + '%,var(--surface-2));color:var(--text)">' + v.toFixed(2) + "</div>").join("") + "</div>";
      let g = "";
      const cw = 15, chh = 14;
      for (let i = 0; i < 27; i++) for (let j = 0; j < d; j++) {
        const v = C[i][j];
        const a = Math.min(0.95, Math.abs(v) * 0.8);
        g += '<rect x="' + (j * cw) + '" y="' + (i * chh) + '" width="' + (cw - 1.5) + '" height="' + (chh - 1.5) + '" rx="1.5" fill="' + (v >= 0 ? "rgba(188,140,255," + a + ")" : "rgba(247,120,186," + a + ")") + '" stroke="' + (i === ix ? "var(--accent)" : "none") + '" stroke-width="1"/>';
      }
      host.querySelector("#emtab").innerHTML = '<svg viewBox="0 0 ' + (d * cw) + " " + (27 * chh) + '" style="width:100%;max-width:' + (d * cw) + 'px">' + g + "</svg>";
      host.querySelector("#emro").innerHTML =
        W.stat("table params", (27 * d).toLocaleString()) + W.stat("one-hot dot product", "27 × d", "emcost") +
        W.stat("lookup", "d reads") + W.stat("rows", "27");
    }
    draw();
  });
})();
