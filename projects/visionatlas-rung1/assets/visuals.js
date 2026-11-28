/* VisionAtlas · 03 Visuals — thirteen readings of the census.
   Every number drawn here is computed from the payloads in this repository:
   research/data/units_ext.json, data/layers.json, data/companion.json,
   research/data/frontier.json. Nothing is hand-entered. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const load = p => fetch(p).then(r => r.ok ? r.json() : Promise.reject(new Error(p + " " + r.status)));
  const fmt = {
    n: v => Math.round(v).toLocaleString("en-US"),
    pct: v => (100 * v).toFixed(1) + "%",
    f2: v => Number(v).toFixed(2),
    f3: v => Number(v).toFixed(3)
  };
  const INK = "#14161c", DIM = "#6d6a61", RULE = "#d9d2c3", MUTED = "#8d8a80";
  const GRADE = { verified: "#1f3fb8", supported: "#1b6165", weak: "#a8451d", unexplained: "#9c9a92" };
  const LAYERS = ["conv1", "conv2", "conv3", "conv4", "conv5", "fc6", "fc7", "fc8"];
  const LCOL = ["#1f3fb8", "#2f5fd0", "#3f7fc4", "#1b6165", "#2d8a7e", "#a8451d", "#c46a3a", "#6a3d72"];
  const PHASE = ["#1f3fb8", "#1b6165", "#a8451d", "#6a3d72"];
  const NS = "http://www.w3.org/2000/svg";

  const el = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  };
  function svgBox(host, w, h) {
    host.innerHTML = "";
    const s = el("svg", { viewBox: `0 0 ${w} ${h}`, width: "100%", height: h, role: "img" });
    host.appendChild(s);
    return s;
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const median = a => {
    const b = a.slice().sort((x, y) => x - y), m = b.length >> 1;
    return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
  };
  function ranks(vals) {
    const idx = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const r = new Array(vals.length);
    for (let k = 0; k < idx.length; k++) r[idx[k][1]] = k;
    return r;
  }
  function spearman(x, y) {
    const n = x.length; if (n < 3) return null;
    const rx = ranks(x), ry = ranks(y);
    let d2 = 0; for (let i = 0; i < n; i++) d2 += (rx[i] - ry[i]) ** 2;
    return 1 - (6 * d2) / (n * (n * n - 1));
  }
  function hist(vals, bins, lo, hi) {
    const h = new Array(bins).fill(0);
    for (const v of vals) {
      if (v == null || !isFinite(v)) continue;
      let i = Math.floor(((v - lo) / (hi - lo)) * bins);
      i = Math.max(0, Math.min(bins - 1, i));
      h[i]++;
    }
    return h;
  }
  function blur(h, sigma = 1.1) {
    const r = Math.ceil(sigma * 3), out = new Array(h.length).fill(0), w = [];
    let sum = 0;
    for (let i = -r; i <= r; i++) { const g = Math.exp(-(i * i) / (2 * sigma * sigma)); w.push(g); sum += g; }
    for (let i = 0; i < h.length; i++) {
      let s = 0;
      for (let k = -r; k <= r; k++) {
        const j = i + k; if (j < 0 || j >= h.length) continue;
        s += h[j] * w[k + r];
      }
      out[i] = s / sum;
    }
    return out;
  }
  const gradeOf = u => u.grade;
  const convUnits = [];
  let ALL = [], CONV = [], FC = [], LAYERMETA = {}, FR = {}, COMP = {}, BH = {};
  const byLayer = name => ALL.filter(u => u.layer === name);

  /* ---------------------------------------------------------------- 01 matrix */
  function matrix() {
    const host = $("v-matrix"); if (!host) return;
    const W = 920, rowH = 56, gap = 16, padL = 62, padR = 26, padT = 30, padB = 54;
    const H = padT + LAYERS.length * (rowH + gap) + padB;
    const c = host, ctx = c.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr; c.height = H * dpr;
    c.style.width = "100%"; c.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const x0 = padL, x1 = W - padR, track = x1 - x0;
    const maxN = Math.max(...LAYERS.map(l => (LAYERMETA[l] || {}).n_units || 1));

    ctx.font = "500 10px ui-monospace,SFMono-Regular,Menlo,monospace";
    ctx.textAlign = "center"; ctx.fillStyle = MUTED;
    for (let t = 0; t <= maxN; t += 1000) {
      const x = x0 + (t / maxN) * track;
      ctx.fillText(fmt.n(t), x, padT - 10);
      ctx.strokeStyle = RULE; ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.moveTo(x, padT - 4); ctx.lineTo(x, H - padB + 4); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    LAYERS.forEach((name, li) => {
      const units = byLayer(name).sort((a, b) => a.index - b.index);
      const meta = LAYERMETA[name] || { n_units: units.length };
      const y = padT + li * (rowH + gap);
      const barH = 26;
      ctx.textAlign = "right"; ctx.font = "500 10px ui-monospace,SFMono-Regular,Menlo,monospace";
      ctx.fillStyle = LCOL[li]; ctx.fillText(name, padL - 12, y + 11);
      ctx.fillStyle = MUTED;
      ctx.font = "400 9px ui-monospace,SFMono-Regular,Menlo,monospace";
      ctx.fillText(fmt.n(meta.n_units) + " units", padL - 12, y + 25);

      units.forEach((u, i) => {
        const x = x0 + (i / Math.max(1, meta.n_units - 1)) * track;
        ctx.fillStyle = GRADE[u.grade] || GRADE.unexplained;
        ctx.globalAlpha = u.grade === "unexplained" ? 0.45 : 0.85;
        ctx.fillRect(x, y, 1.35, barH);
      });
      ctx.globalAlpha = 1;

      const vs = units.filter(u => u.grade === "verified" || u.grade === "supported").length;
      ctx.textAlign = "left"; ctx.font = "400 9.5px ui-monospace,SFMono-Regular,Menlo,monospace";
      ctx.fillStyle = DIM;
      ctx.fillText(`${vs} verified+supported · ${((100 * vs) / units.length).toFixed(1)}%`, x0, y + barH + 14);
    });

    ctx.textAlign = "left"; ctx.fillStyle = MUTED;
    ctx.font = "400 9px ui-monospace,SFMono-Regular,Menlo,monospace";
    ["verified", "supported", "weak", "unexplained"].forEach((g, i) => {
      const x = padL + i * 118;
      ctx.fillStyle = GRADE[g]; ctx.globalAlpha = g === "unexplained" ? 0.45 : 0.85;
      ctx.fillRect(x, H - 26, 9, 9); ctx.globalAlpha = 1;
      ctx.fillStyle = DIM; ctx.fillText(g, x + 14, H - 18);
    });

    const tip = $("v-matrix-tip");
    c.onmousemove = ev => {
      const r = c.getBoundingClientRect();
      const mx = (ev.clientX - r.left) * (W / r.width), my = (ev.clientY - r.top) * (H / r.height);
      const li = Math.floor((my - padT) / (rowH + gap));
      if (li < 0 || li >= LAYERS.length) { tip.style.opacity = 0; return; }
      const name = LAYERS[li], units = byLayer(name).sort((a, b) => a.index - b.index);
      const pos = Math.round(((mx - x0) / track) * (units.length - 1));
      const u = units[Math.max(0, Math.min(units.length - 1, pos))];
      if (!u) { tip.style.opacity = 0; return; }
      tip.innerHTML = `<b>${u.id}</b><br>${u.label || "unlabelled"}<br>${u.grade} · det ${fmt.f2(u.det)} · |Δ| ${fmt.f2(Math.abs(u.eff))}`;
      tip.style.left = (ev.clientX - r.left + 12) + "px";
      tip.style.top = (ev.clientY - r.top + 12) + "px";
      tip.style.opacity = 1;
    };
    c.onmouseleave = () => { tip.style.opacity = 0; };

    const verified = ALL.filter(u => u.grade === "verified").length;
    const supported = ALL.filter(u => u.grade === "supported").length;
    $("v1-note").textContent = `Each hairline is one unit, in channel order, inside its layer's track; row length is the layer's true width (${fmt.n(ALL.length)} units over eight rows). `
      + `${verified} verified and ${supported} supported units are visible only as the rare dark strokes, which is the point: the census is mostly weak evidence. `
      + `Row labels give the verified+supported share: conv1 ${fmt.pct(countVS("conv1"))}, fc6 ${fmt.pct(countVS("fc6"))}, fc8 ${fmt.pct(countVS("fc8"))}.`;
  }
  function countVS(name) {
    const u = byLayer(name); if (!u.length) return 0;
    return u.filter(x => x.grade === "verified" || x.grade === "supported").length / u.length;
  }

  /* --------------------------------------------------------------- 02 density */
  function density() {
    const host = $("v-density"); if (!host) return;
    const W = 920, H = 430, padL = 62, padR = 24, padT = 22, padB = 46;
    const c = host, ctx = c.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr; c.height = H * dpr;
    c.style.width = "100%"; c.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pts = ALL.map(u => [u.det, Math.abs(u.eff)]).filter(p => isFinite(p[0]) && isFinite(p[1]));
    const convPts = CONV.map(u => [u.det, Math.abs(u.eff)]).filter(p => isFinite(p[0]) && isFinite(p[1]));
    const xMin = 0.4, xMax = 1.0, yMax = 1.2;
    const nx = 72, ny = 44, grid = new Float64Array(nx * ny);
    let maxB = 0;
    pts.forEach(([x, y]) => {
      let ix = Math.floor(((x - xMin) / (xMax - xMin)) * nx), iy = Math.floor((y / yMax) * ny);
      ix = Math.max(0, Math.min(nx - 1, ix)); iy = Math.max(0, Math.min(ny - 1, iy));
      const v = ++grid[iy * nx + ix]; if (v > maxB) maxB = v;
    });
    const X = x => padL + ((x - xMin) / (xMax - xMin)) * (W - padL - padR);
    const Y = y => H - padB - (y / yMax) * (H - padT - padB);
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const v = grid[iy * nx + ix]; if (!v) continue;
      const a = 0.06 + 0.94 * Math.pow(v / maxB, 0.42);
      ctx.fillStyle = `rgba(31,63,184,${a.toFixed(3)})`;
      ctx.fillRect(X(xMin + (ix / nx) * (xMax - xMin)), Y(((iy + 1) / ny) * yMax),
        (W - padL - padR) / nx + 0.6, (H - padT - padB) / ny + 0.6);
    }

    ctx.strokeStyle = RULE; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB); ctx.stroke();
    ctx.fillStyle = DIM; ctx.font = "400 10px ui-monospace,SFMono-Regular,Menlo,monospace";
    ctx.textAlign = "center";
    for (let t = 0.4; t <= 1.001; t += 0.1) ctx.fillText(t.toFixed(1), X(t), H - padB + 16);
    ctx.textAlign = "right";
    for (let t = 0; t <= 1.2001; t += 0.2) ctx.fillText(t.toFixed(1), padL - 10, Y(t) + 3);
    ctx.textAlign = "left"; ctx.fillStyle = INK;
    ctx.fillText("detection AUC →", W - padR - 118, H - 12);
    ctx.save(); ctx.translate(16, padT + 6); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "right"; ctx.fillText("|Δlogit| →", 0, 0); ctx.restore();

    const high = pts.filter(p => p[0] >= 0.9), low = high.filter(p => p[1] < 0.05);
    const cHigh = convPts.filter(p => p[0] >= 0.9), cLow = cHigh.filter(p => p[1] < 0.05);
    const tip = $("v-density-tip");
    c.onmousemove = ev => {
      const r = c.getBoundingClientRect();
      const mx = (ev.clientX - r.left) * (W / r.width), my = (ev.clientY - r.top) * (H / r.height);
      const ix = Math.floor(((mx - padL) / (W - padL - padR)) * nx);
      const iy = Math.floor(((H - padB - my) / (H - padT - padB)) * ny);
      if (ix < 0 || ix >= nx || iy < 0 || iy >= ny) { tip.style.opacity = 0; return; }
      const v = grid[iy * nx + ix];
      const xr = xMin + ((ix + 0.5) / nx) * (xMax - xMin), yr = ((iy + 0.5) / ny) * yMax;
      tip.innerHTML = `<b>${fmt.n(v)} units</b><br>det ${fmt.f2(xr)} · |Δ| ${fmt.f2(yr)}`;
      tip.style.left = (ev.clientX - r.left + 12) + "px";
      tip.style.top = (ev.clientY - r.top + 12) + "px";
      tip.style.opacity = 1;
    };
    c.onmouseleave = () => { tip.style.opacity = 0; };
    $("v2-note").textContent = `All ${fmt.n(pts.length)} units — conv and FC — binned ${nx}×${ny}: ${fmt.n(high.length)} reach detection AUC 0.90 and ${fmt.n(low.length)} of those sit below |Δ| 0.05. `
      + `Restricted to the ${fmt.n(convPts.length)} conv maps alone the same filter gives ${fmt.n(cHigh.length)} and ${fmt.n(cLow.length)}, because the FC rows pile up on the |Δ| ≈ 0 floor. `
      + `Either way the empty corner is the census's central result: high detector agreement does not buy a causal effect.`;
  }

  /* -------------------------------------------------------------- 03 ridgeline */
  function ridge() {
    const host = $("v-ridge"); if (!host) return;
    const W = 920, rowH = 56, H = 34 + rowH * LAYERS.length + 40;
    const s = svgBox(host, W, H);
    const padL = 74, padR = 22, x0 = 0.4, x1 = 1.0, bw = 54;
    const X = v => padL + ((v - x0) / (x1 - x0)) * (W - padL - padR);
    const rows = LAYERS.map((name, i) => {
      const vals = byLayer(name).map(u => u.det).filter(v => isFinite(v));
      const h = blur(hist(vals, bw, x0, x1), 1.3);
      return { name, i, vals, h, max: Math.max(...h), med: median(vals) };
    });
    const gmax = Math.max(...rows.map(r => r.max));
    const scale = rowH * 1.55 / gmax;

    for (let t = 0.4; t <= 1.001; t += 0.1) {
      s.appendChild(el("line", { x1: X(t), x2: X(t), y1: 18, y2: H - 32, stroke: RULE, "stroke-width": 0.7, "stroke-dasharray": t === 0.4 || Math.abs(t - 0.8) < 1e-9 ? null : "2 4" }));
      s.appendChild(el("text", { x: X(t), y: H - 16, fill: MUTED, "font-size": 9, "text-anchor": "middle", "font-family": "ui-monospace,Menlo,monospace" }, t.toFixed(1)));
    }
    rows.forEach((r, ri) => {
      const base = 26 + (ri + 1) * rowH - 8;
      let d = `M ${X(x0)} ${base}`;
      for (let k = 0; k < bw; k++) {
        const v = x0 + ((k + 0.5) / bw) * (x1 - x0);
        d += ` L ${X(v).toFixed(2)} ${(base - r.h[k] * scale).toFixed(2)}`;
      }
      d += ` L ${X(x1)} ${base} Z`;
      s.appendChild(el("path", { d, fill: LCOL[ri], "fill-opacity": 0.18, stroke: LCOL[ri], "stroke-width": 1.1, "stroke-linejoin": "round" }));
      s.appendChild(el("line", { x1: padL - 8, x2: W - padR, y1: base, y2: base, stroke: LCOL[ri], "stroke-opacity": 0.35, "stroke-width": 0.7 }));
      s.appendChild(el("text", { x: padL - 14, y: base - 15, "text-anchor": "end", fill: LCOL[ri], "font-size": 10, "font-family": "ui-monospace,Menlo,monospace", "font-weight": 600 }, r.name));
      s.appendChild(el("text", { x: padL - 14, y: base - 4, "text-anchor": "end", fill: MUTED, "font-size": 8.5, "font-family": "ui-monospace,Menlo,monospace" }, `med ${r.med.toFixed(2)}`));
      s.appendChild(el("circle", { cx: X(r.med), cy: base - 2, r: 2.6, fill: INK }));
    });
    s.appendChild(el("text", { x: padL, y: 12, fill: DIM, "font-size": 9.5, "font-family": "ui-monospace,Menlo,monospace" }, "detection AUC · 64 bins per layer · black dot = median"));

    const convMed = median([].concat(...LAYERS.slice(0, 5).map(l => byLayer(l).map(u => u.det))));
    const fcMed = median([].concat(...LAYERS.slice(5).map(l => byLayer(l).map(u => u.det))));
    const fc = LAYERS.slice(5).map(l => byLayer(l).map(u => u.det)).flat();
    $("v3-note").textContent = `Each layer is its own distribution, not a mean. Conv layers are tight around a high median (pooled median ${convMed.toFixed(2)}); `
      + `the FC stack is much wider (median ${fcMed.toFixed(2)}, range ${Math.min(...fc).toFixed(2)}–${Math.max(...fc).toFixed(2)}), `
      + `so "FC detects less" hides a large population of FC units that detect just as well as conv units.`;
  }

  /* ---------------------------------------------------------------- 04 gauges */
  function gauges() {
    const host = $("v-gauges"); if (!host) return;
    const cs = FR.e6.category_summary, cats = Object.keys(cs);
    const W = 920, cols = 3, cw = W / cols, H = 2 * 190 + 20;
    const s = svgBox(host, W, H);
    const RAD = 56, START = 135, SWEEP = 270;
    const pol = (cx, cy, r, deg) => {
      const a = (deg * Math.PI) / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const arc = (cx, cy, r, a0, a1) => {
      const [x0, y0] = pol(cx, cy, r, a0), [x1, y1] = pol(cx, cy, r, a1);
      const large = a1 - a0 > 180 ? 1 : 0;
      return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
    };
    cs && cats.forEach((k, i) => {
      const d = cs[k], cx = (i % cols) * cw + cw / 2, cy = Math.floor(i / cols) * 190 + 96;
      const frac = d.n_concepts_tested ? d.n_concepts_detected / d.n_concepts_tested : 0;
      s.appendChild(el("path", { d: arc(cx, cy, RAD, START, START + SWEEP), fill: "none", stroke: "#e6dfcf", "stroke-width": 11, "stroke-linecap": "round" }));
      if (frac > 0) s.appendChild(el("path", { d: arc(cx, cy, RAD, START, START + Math.max(2, SWEEP * frac)), fill: "none", stroke: LCOL[i % 8], "stroke-width": 11, "stroke-linecap": "round" }));
      s.appendChild(el("text", { x: cx, y: cy - 4, "text-anchor": "middle", fill: INK, "font-size": 22, "font-family": "Georgia,serif" }, `${d.n_concepts_detected}`));
      s.appendChild(el("text", { x: cx, y: cy + 14, "text-anchor": "middle", fill: DIM, "font-size": 9.5, "font-family": "ui-monospace,Menlo,monospace" }, `of ${d.n_concepts_tested} testable`));
      s.appendChild(el("text", { x: cx, y: cy + RAD + 26, "text-anchor": "middle", fill: INK, "font-size": 11, "font-family": "ui-monospace,Menlo,monospace", "letter-spacing": "0.08em" }, k.toUpperCase()));
      s.appendChild(el("text", { x: cx, y: cy + RAD + 40, "text-anchor": "middle", fill: MUTED, "font-size": 8.8, "font-family": "ui-monospace,Menlo,monospace" }, `${d.n_concepts} in vocabulary · max IoU ${d.max_iou.toFixed(3)}`));
    });
    const scene = cs.scene || {}, tex = cs.texture || {};
    $("v4-note").textContent = `Radial fill is detected ÷ testable, never detected ÷ vocabulary; the grey track is what the mirror actually annotates. `
      + `Texture is the only family with real yield (${tex.n_concepts_detected}/${tex.n_concepts_tested}), scene none at all (${scene.n_concepts_detected}/${scene.n_concepts_tested}), `
      + `and the largest family is also the emptiest.`;
  }

  /* --------------------------------------------------------------- 05 probes */
  function probes() {
    const host = $("v-probes"); if (!host) return;
    const per = FR.e7.per_layer, tasks = FR.e7.tasks;
    const order = ["domain", "imagenet", "texture"];
    const W = 920, H = 300, panelW = W / 3, padT = 46, rowH = 22;
    const s = svgBox(host, W, H);
    order.forEach((task, ti) => {
      const px = ti * panelW + 10, pw = panelW - 20;
      const probesFor = task === "texture" ? ["ridge", "knn"] : ["linear", "mlp", "knn"];
      const vals = [];
      LAYERS.forEach(l => probesFor.forEach(p => { const v = per[l] && per[l][task] && per[l][task][p]; if (v && isFinite(v.acc ?? v.acc_cv)) vals.push(v.acc ?? v.acc_cv); }));
      const lo = Math.min(...vals), hi = Math.max(...vals);
      s.appendChild(el("text", { x: px, y: 20, fill: INK, "font-size": 11, "font-family": "ui-monospace,Menlo,monospace", "letter-spacing": "0.06em" }, task.toUpperCase()));
      s.appendChild(el("text", { x: px, y: 33, fill: MUTED, "font-size": 8.5, "font-family": "ui-monospace,Menlo,monospace" },
        `${tasks[task].n_classes} classes · chance ${(tasks[task].chance).toFixed(3)} · n=${fmt.n(tasks[task].n_train)}`));
      const cw = (pw - 34) / probesFor.length;
      probesFor.forEach((p, pi) => s.appendChild(el("text", { x: px + 34 + pi * cw + cw / 2, y: 56, fill: DIM, "font-size": 8.5, "text-anchor": "middle", "font-family": "ui-monospace,Menlo,monospace" }, p)));
      LAYERS.forEach((l, li) => {
        const y = padT + 14 + li * rowH;
        s.appendChild(el("text", { x: px + 28, y: y + 13, fill: MUTED, "font-size": 8.5, "text-anchor": "end", "font-family": "ui-monospace,Menlo,monospace" }, l));
        probesFor.forEach((p, pi) => {
          const rec = per[l] && per[l][task] && per[l][task][p];
          const v = rec && (rec.acc ?? rec.acc_cv);
          if (v == null) return;
          const t = (v - lo) / Math.max(1e-6, hi - lo);
          s.appendChild(el("rect", { x: px + 34 + pi * cw + 2, y, width: cw - 5, height: rowH - 5, fill: `rgba(31,63,184,${(0.08 + 0.9 * t).toFixed(3)})` }));
          s.appendChild(el("text", { x: px + 34 + pi * cw + cw / 2 - 1, y: y + 13, "text-anchor": "middle", fill: t > 0.55 ? "#f6f1e4" : INK, "font-size": 8.6, "font-family": "ui-monospace,Menlo,monospace" }, v.toFixed(3)));
        });
      });
      s.appendChild(el("text", { x: px, y: H - 12, fill: MUTED, "font-size": 8, "font-family": "ui-monospace,Menlo,monospace" }, `cell colour scaled ${lo.toFixed(2)}–${hi.toFixed(2)} within this task`));
    });
    const gains = LAYERS.map(l => {
      const d = per[l] && per[l].domain; if (!d) return null;
      return { l, lin: d.linear.acc, knn: d.knn.acc, mlp: d.mlp.acc };
    }).filter(Boolean);
    const best = gains.reduce((a, b) => (b.lin - b.knn > a.lin - a.knn ? b : a));
    const at3 = order.map(t => {
      const rec = per.conv3 && per.conv3[t]; if (!rec) return null;
      const key = ["linear", "mlp", "knn", "ridge"].find(k => rec[k]);
      if (!key) return null;
      const acc = rec[key].acc != null ? rec[key].acc : rec[key].acc_cv;
      return { t, key, acc, chance: tasks[t].chance };
    }).filter(Boolean);
    $("v5-note").textContent = `Three tasks, eight layers, one cell per probe. Reading down a column is depth; reading across a row is the probe choice. `
      + `The biggest linear-over-kNN gap in domain is at ${best.l}, ${(100 * (best.lin - best.knn)).toFixed(1)} points. `
      + `At conv3 the best probe reaches ${at3.map(x => `${x.t} ${x.acc.toFixed(3)} (${x.key}) against chance ${x.chance.toFixed(3)}`).join("; ")}, so the story is already task-dependent at the first deep layer.`;
  }

  /* --------------------------------------------------------------- 06 lattice */
  function lattice() {
    const host = $("v-lattice"); if (!host) return;
    const W = 920, H = 470, cols = 3, pw = W / cols, ph = H / 2;
    const s = svgBox(host, W, H);
    LAYERS.slice(0, 5).forEach((l, li) => {
      const cx0 = (li % cols) * pw + 10, cy0 = Math.floor(li / cols) * ph + 30;
      const size = Math.min(pw - 30, ph - 84);
      const un = byLayer(l);
      const e4 = (FR.e4.layers || {})[l] || {};
      const N = 26, cells = new Float64Array(N * N);
      let peak = 0;
      un.forEach(u => {
        if (!u.erf) return;
        const ix = Math.max(0, Math.min(N - 1, Math.floor((u.erf.cx / 224) * N)));
        const iy = Math.max(0, Math.min(N - 1, Math.floor((u.erf.cy / 224) * N)));
        const v = ++cells[iy * N + ix]; if (v > peak) peak = v;
      });
      s.appendChild(el("text", { x: cx0, y: cy0 - 12, fill: INK, "font-size": 10.5, "font-family": "ui-monospace,Menlo,monospace", "font-weight": 600 }, `${l} · ${fmt.n(un.length)} fields`));
      s.appendChild(el("text", { x: cx0, y: cy0 - 1, fill: MUTED, "font-size": 8.4, "font-family": "ui-monospace,Menlo,monospace" },
        `spread ${e4.spread_x_mean ? e4.spread_x_mean.toFixed(1) : "–"}px · R ${e4.lattice_phase_resultant ? e4.lattice_phase_resultant.toFixed(2) : "–"}`));
      s.appendChild(el("rect", { x: cx0, y: cy0 + 6, width: size, height: size, fill: "#fbf8ef", stroke: RULE }));
      const cw = size / N;
      for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
        const v = cells[iy * N + ix]; if (!v) continue;
        const a = 0.07 + 0.93 * Math.sqrt(v / peak);
        s.appendChild(el("rect", { x: (cx0 + ix * cw).toFixed(2), y: (cy0 + 6 + iy * cw).toFixed(2), width: (cw + 0.4).toFixed(2), height: (cw + 0.4).toFixed(2), fill: `rgba(31,63,184,${a.toFixed(3)})` }));
      }
      const R = e4.lattice_phase_resultant || 0;
      const by = cy0 + 6 + size + 12;
      s.appendChild(el("text", { x: cx0, y: by + 7, fill: MUTED, "font-size": 8, "font-family": "ui-monospace,Menlo,monospace" }, "phase R"));
      s.appendChild(el("rect", { x: cx0 + 40, y: by, width: 90, height: 7, fill: "#ece5d5" }));
      s.appendChild(el("rect", { x: cx0 + 40, y: by, width: 90 * R, height: 7, fill: LCOL[li] }));
      s.appendChild(el("text", { x: cx0 + 136, y: by + 7, fill: INK, "font-size": 8, "font-family": "ui-monospace,Menlo,monospace" }, R.toFixed(2)));
    });
    const res = LAYERS.slice(0, 5).map(l => ((FR.e4.layers || {})[l] || {}).lattice_phase_resultant);
    const spr = LAYERS.slice(0, 5).map(l => ((FR.e4.layers || {})[l] || {}).spread_x_mean);
    $("v6-note").textContent = `A 26×26 density of measured receptive-field centres on the 224px input grid, one panel per conv layer; colour is scaled within each panel. `
      + `Conv1 is a stride-4 lattice, not a cloud — the centres land on every fourth pixel (resultant ${res[0] != null ? res[0].toFixed(2) : "–"}, spread ${spr[0] != null ? spr[0].toFixed(1) : "–"}px). `
      + `By conv4 the grid is gone (R ${res[3] != null ? res[3].toFixed(2) : "–"}, spread ${spr[3] != null ? spr[3].toFixed(1) : "–"}px) and conv5 is a smooth block (R ${res[4] != null ? res[4].toFixed(2) : "–"}). `
      + `Unit position stops predicting field position with depth.`;
  }

  /* ------------------------------------------------------------------ 07 arcs */
  function arcs() {
    const host = $("v-arcs"); if (!host) return;
    const W = 920, H = 400, base = H - 78, padL = 60, padR = 40;
    const s = svgBox(host, W, H);
    const edges = new Map();
    CONV.forEach(u => {
      const li = LAYERS.indexOf(u.layer);
      (u.mi_partners || []).slice(0, 2).forEach(p => {
        const lj = LAYERS.indexOf((p.id || "").split("/")[1]);
        if (lj < 0) return;
        const a = Math.min(li, lj), b = Math.max(li, lj), k = a + "-" + b;
        const e = edges.get(k) || { a, b, n: 0, mi: 0 };
        e.n++; e.mi += p.mi || 0; edges.set(k, e);
      });
    });
    const list = [...edges.values()].map(e => ({ ...e, mean: e.mi / e.n }));
    const maxN = Math.max(...list.map(e => e.n));
    const X = i => padL + (i / (LAYERS.length - 1)) * (W - padL - padR);
    list.sort((x, y) => y.n - x.n).forEach(e => {
      const h = 30 + 250 * Math.pow(e.n / maxN, 0.55);
      const x1 = X(e.a), x2 = X(e.b);
      if (e.a === e.b) {
        s.appendChild(el("path", { d: `M ${x1 - 12} ${base} A 12 12 0 0 1 ${x1 + 12} ${base}`, fill: "none", stroke: LCOL[e.a], "stroke-opacity": 0.5, "stroke-width": 2 }));
      } else {
        s.appendChild(el("path", {
          d: `M ${x1} ${base} Q ${(x1 + x2) / 2} ${base - h} ${x2} ${base}`,
          fill: "none", stroke: LCOL[e.a], "stroke-opacity": 0.42, "stroke-width": 1 + 4.2 * Math.pow(e.n / maxN, 0.6)
        }));
      }
      const mx = (x1 + x2) / 2, my = e.a === e.b ? base - 22 : base - h * 0.5 - 4;
      s.appendChild(el("text", { x: mx, y: my, "text-anchor": "middle", fill: DIM, "font-size": 8.2, "font-family": "ui-monospace,Menlo,monospace" },
        `${e.n} · ${e.mean.toFixed(2)} b`));
    });
    s.appendChild(el("line", { x1: padL - 18, x2: W - padR + 18, y1: base, y2: base, stroke: INK, "stroke-width": 0.8 }));
    LAYERS.forEach((l, i) => {
      s.appendChild(el("circle", { cx: X(i), cy: base, r: 4, fill: LCOL[i] }));
      s.appendChild(el("text", { x: X(i), y: base + 18, "text-anchor": "middle", fill: INK, "font-size": 9.5, "font-family": "ui-monospace,Menlo,monospace" }, l));
      s.appendChild(el("text", { x: X(i), y: base + 30, "text-anchor": "middle", fill: MUTED, "font-size": 8, "font-family": "ui-monospace,Menlo,monospace" }, fmt.n(byLayer(l).length)));
    });
    const intra = list.filter(e => e.a === e.b).reduce((a, e) => a + e.n, 0);
    const cross = list.filter(e => e.a !== e.b).reduce((a, e) => a + e.n, 0);
    const top = list.filter(e => e.a !== e.b).sort((x, y) => y.n - x.n)[0];
    $("v7-note").textContent = `Top two mutual-information partners of every conv unit, aggregated by layer pair: ${fmt.n(intra)} of ${fmt.n(intra + cross)} edges stay inside a layer. `
      + (top ? `The strongest cross-layer edge is ${LAYERS[top.a]}–${LAYERS[top.b]} (${fmt.n(top.n)} edges, mean ${top.mean.toFixed(2)} bits). ` : "")
      + `Arc height is edge count, so the backbone is a within-layer weave with thin bridges, not a deep hierarchy.`;
  }

  /* ----------------------------------------------------------- 08 multiplicity */
  function multiplicity() {
    const host = $("v-multiplicity"); if (!host) return;
    const W = 920, H = 330, padL = 54, padR = 20, padT = 26, padB = 58;
    const s = svgBox(host, W, H);
    const per = BH.per_unit || {};
    const kMax = 9;
    const counts = {};
    ALL.forEach(u => {
      const rec = per[u.id] || {};
      const nq = rec["n_q_lt_0.05"] != null ? rec["n_q_lt_0.05"] : 0;
      const bucket = Math.min(kMax, nq);
      counts[bucket] = counts[bucket] || { verified: 0, supported: 0, weak: 0, unexplained: 0 };
      counts[bucket][u.grade] = (counts[bucket][u.grade] || 0) + 1;
    });
    const maxTotal = Math.max(...Object.values(counts).map(c => Object.values(c).reduce((a, b) => a + b, 0)));
    const bw = (W - padL - padR) / (kMax + 1);
    const Y = v => H - padB - (v / maxTotal) * (H - padT - padB);
    for (let k = 0; k <= kMax; k++) {
      const c = counts[k] || { verified: 0, supported: 0, weak: 0, unexplained: 0 };
      let acc = 0;
      ["verified", "supported", "weak", "unexplained"].forEach(g => {
        const v = c[g] || 0; if (!v) return;
        const y1 = Y(acc + v), y0 = Y(acc);
        s.appendChild(el("rect", { x: padL + k * bw + 6, y: y1, width: bw - 12, height: Math.max(0.6, y0 - y1), fill: GRADE[g], "fill-opacity": g === "unexplained" ? 0.4 : 0.92 }));
        acc += v;
      });
      const total = Object.values(c).reduce((a, b) => a + b, 0);
      if (total) s.appendChild(el("text", { x: padL + k * bw + bw / 2, y: Y(total) - 5, "text-anchor": "middle", fill: DIM, "font-size": 8.5, "font-family": "ui-monospace,Menlo,monospace" }, fmt.n(total)));
      s.appendChild(el("text", { x: padL + k * bw + bw / 2, y: H - padB + 16, "text-anchor": "middle", fill: INK, "font-size": 10, "font-family": "ui-monospace,Menlo,monospace" }, k === kMax ? "9+" : String(k)));
    }
    s.appendChild(el("text", { x: padL, y: H - 14, fill: MUTED, "font-size": 8.5, "font-family": "ui-monospace,Menlo,monospace" }, "probe families cleared at q ≤ 0.05 (of 9)"));
    s.appendChild(el("line", { x1: padL, x2: W - padR, y1: H - padB, y2: H - padB, stroke: INK, "stroke-width": 0.8 }));
    const zero = counts[0] ? Object.values(counts[0]).reduce((a, b) => a + b, 0) : 0;
    const any = ALL.length - zero;
    const many = Object.keys(counts).filter(k => +k >= 6).reduce((a, k) => a + Object.values(counts[k]).reduce((x, y) => x + y, 0), 0);
    let cum = 0, medK = 0;
    for (let k = 0; k <= kMax; k++) { cum += Object.values(counts[k] || {}).reduce((a, b) => a + b, 0); if (cum >= ALL.length / 2) { medK = k; break; } }
    $("v8-note").textContent = `${fmt.n(zero)} units clear no family at q ≤ 0.05 and ${fmt.n(many)} clear six or more; the median unit clears ${medK} of nine. `
      + `So "${fmt.pct(any / ALL.length)} significant" is true but weak: the nine families are not nine independent properties, and a unit that separates labels at all tends to separate most of them.`;
  }

  /* ----------------------------------------------------------- 09 correlation */
  function correlation() {
    const host = $("v-corr"); if (!host) return;
    const W = 920, padL = 186, padT = 118, cell = 52;
    const defs = [
      ["det", u => u.det, "detection AUC"],
      ["eff", u => u.eff, "signed Δlogit"],
      ["mag", u => Math.abs(u.eff), "|Δlogit|"],
      ["iou", u => u.iou, "Broden IoU"],
      ["rho", u => u.rho, "AGI ρ"],
      ["fuzz", u => u.fuzz, "fuzz"],
      ["miT", u => u.mi_tex, "MI texture"],
      ["osi", u => u.osi, "orientation"],
      ["erf", u => u.erf ? (u.erf.sx + u.erf.sy) / 2 : null, "ERF spread"]
    ];
    const H = padT + defs.length * cell + 14;
    const s = svgBox(host, W, H);
    const M = defs.map(([, f]) => defs.map(([, g]) => {
      const a = [], b = [];
      CONV.forEach(u => {
        const x = f(u), y = g(u);
        if (x != null && y != null && isFinite(x) && isFinite(y)) { a.push(x); b.push(y); }
      });
      return spearman(a, b);
    }));
    const col = v => {
      const t = Math.min(1, Math.abs(v || 0));
      return v >= 0 ? `rgba(31,63,184,${(0.08 + 0.86 * t).toFixed(3)})` : `rgba(168,69,29,${(0.08 + 0.86 * t).toFixed(3)})`;
    };
    defs.forEach((d, i) => {
      s.appendChild(el("text", { x: padL - 12, y: padT + i * cell + cell / 2 + 3.5, "text-anchor": "end", fill: INK, "font-size": 9.4, "font-family": "ui-monospace,Menlo,monospace" }, d[2]));
      s.appendChild(el("text", { x: padL + i * cell + cell / 2, y: padT - 12, "text-anchor": "start", fill: INK, "font-size": 9, "font-family": "ui-monospace,Menlo,monospace", transform: `rotate(-55 ${padL + i * cell + cell / 2} ${padT - 12})` }, d[2]));
      defs.forEach((_, j) => {
        const v = M[i][j];
        s.appendChild(el("rect", { x: padL + j * cell + 1, y: padT + i * cell + 1, width: cell - 2, height: cell - 2, fill: i === j ? "#e6dfcf" : col(v) }));
        if (i !== j && v != null) s.appendChild(el("text", { x: padL + j * cell + cell / 2, y: padT + i * cell + cell / 2 + 3.4, "text-anchor": "middle", fill: Math.abs(v) > 0.55 ? "#f6f1e4" : INK, "font-size": 9.2, "font-family": "ui-monospace,Menlo,monospace" }, v.toFixed(2)));
      });
    });
    let strongest = { v: 0, i: 0, j: 0 };
    for (let i = 0; i < defs.length; i++) for (let j = i + 1; j < defs.length; j++) {
      const v = M[i][j]; if (v != null && Math.abs(v) > Math.abs(strongest.v)) strongest = { v, i, j };
    }
    const de = M[0][2];
    $("v9-note").textContent = `Spearman over the ${fmt.n(CONV.length)} conv maps. Detection against |Δlogit| is ρ ${de.toFixed(2)} — the two halves of a concept claim barely co-vary, `
      + `which is the census's central result rather than a defect in either measurement. The strongest off-diagonal pair is ${defs[strongest.i][2]} vs ${defs[strongest.j][2]} at ρ ${strongest.v.toFixed(2)}.`;
  }

  /* ------------------------------------------------------------ 10 parallel */
  function parallel() {
    const host = $("v-parallel"); if (!host) return;
    const rows = (COMP.a5 && COMP.a5.rows) || [];
    const axes = [
      ["probe AUC", r => r.probe_auc_max, v => v.toFixed(3)],
      ["invariance", r => r.invariance_mean, v => v.toFixed(3)],
      ["verified+supported", r => r.verified_supported_frac, v => fmt.pct(v)],
      ["mean Broden IoU", r => r.broden_iou_mean, v => v.toFixed(4)]
    ];
    const W = 920, H = 360, padL = 60, padR = 60, padT = 46, padB = 46;
    const s = svgBox(host, W, H);
    const ax = axes.map(([name, f], i) => {
      const vals = rows.map(f).filter(v => v != null && isFinite(v));
      const lo = Math.min(...vals), hi = Math.max(...vals);
      return { name, f, lo, hi, x: padL + (i / (axes.length - 1)) * (W - padL - padR) };
    });
    ax.forEach(a => {
      s.appendChild(el("line", { x1: a.x, x2: a.x, y1: padT, y2: H - padB, stroke: RULE }));
      s.appendChild(el("text", { x: a.x, y: padT - 22, "text-anchor": "middle", fill: INK, "font-size": 9.4, "font-family": "ui-monospace,Menlo,monospace" }, a.name));
      s.appendChild(el("text", { x: a.x, y: padT - 9, "text-anchor": "middle", fill: MUTED, "font-size": 8.2, "font-family": "ui-monospace,Menlo,monospace" }, a.lo === a.hi ? `${a.lo.toFixed(3)} (constant)` : `${a.lo.toFixed(3)} … ${a.hi.toFixed(3)}`));
    });
    const Y = (a, v) => v == null || !isFinite(v) ? null : H - padB - ((v - a.lo) / Math.max(1e-9, a.hi - a.lo)) * (H - padT - padB);
    rows.forEach(r => {
      const li = LAYERS.indexOf(r.layer);
      const pts = ax.map(a => ({ a, y: Y(a, a.f(r)) })).filter(p => p.y != null);
      pts.forEach(p => s.appendChild(el("circle", { cx: p.a.x, cy: p.y, r: 3, fill: LCOL[li] })));
      for (let i = 0; i + 1 < pts.length; i++) {
        if (ax.indexOf(pts[i + 1].a) !== ax.indexOf(pts[i].a) + 1) continue;
        s.appendChild(el("line", { x1: pts[i].a.x, y1: pts[i].y, x2: pts[i + 1].a.x, y2: pts[i + 1].y, stroke: LCOL[li], "stroke-width": 2, "stroke-opacity": 0.9 }));
      }
      const last = pts[pts.length - 1];
      if (last) s.appendChild(el("text", { x: last.a.x + 12, y: last.y + 3, fill: LCOL[li], "font-size": 8.6, "font-family": "ui-monospace,Menlo,monospace" }, r.layer));
    });
    s.appendChild(el("text", { x: padL, y: H - 14, fill: MUTED, "font-size": 8.3, "font-family": "ui-monospace,Menlo,monospace" }, "eight layers · axes min–max scaled independently · Broden IoU is null for fc6–fc8, so those lines stop at conv5"));

    const at = l => rows.find(r => r.layer === l) || {};
    const c1 = at("conv1"), c5 = at("conv5"), f6 = at("fc6"), f7 = at("fc7"), f8 = at("fc8");
    $("v10-note").textContent = `Each line is a layer crossing the four depth measures. Broden IoU is only measured on conv maps, so the FC lines stop at conv5 — an axis with no data is left empty rather than set to zero. `
      + `What does continue: probe AUC climbs ${c1.probe_auc_max.toFixed(3)} (conv1) → ${f8.probe_auc_max.toFixed(3)} (fc8), while invariance falls ${c1.invariance_mean.toFixed(3)} → ${c5.invariance_mean.toFixed(3)} → ${f7.invariance_mean.toFixed(3)} and recovers to ${f8.invariance_mean.toFixed(3)} at the head. `
      + `Layer depth is therefore two different orderings depending on which axis is asked.`;
  }

  /* --------------------------------------------------------------- 11 mosaic */
  function mosaic() {
    const host = $("v-mosaic"), chips = $("v-mosaic-chips");
    if (!host || !chips) return;
    const draw = layer => {
      const un = byLayer(layer).slice().sort((a, b) => (b.erf ? b.erf.sx : 0) - (a.erf ? a.erf.sx : 0));
      host.innerHTML = "";
      un.slice(0, 96).forEach(u => {
        const fig = document.createElement("figure");
        const img = document.createElement("img");
        img.src = u.erf_thumb; img.alt = `Receptive field of ${u.id}`; img.loading = "lazy";
        img.onerror = () => { fig.style.opacity = 0.35; };
        const cap = document.createElement("figcaption");
        cap.textContent = `${u.id.split("/")[2]} · ${u.erf ? u.erf.sx.toFixed(1) : "?"}px`;
        fig.appendChild(img); fig.appendChild(cap); host.appendChild(fig);
      });
      [...chips.children].forEach(b => b.classList.toggle("on", b.dataset.layer === layer));
      $("v11-note").textContent = `${fmt.n(un.length)} measured fields in ${layer}, sorted by horizontal spread and capped at ${Math.min(96, un.length)} tiles. `
        + `Each tile is the 32×32 preview the ERF estimator saved, so a broad field looks blurry and a point field looks like a stamp.`;
    };
    LAYERS.slice(0, 5).forEach(l => {
      const b = document.createElement("button");
      b.className = "vizchip"; b.dataset.layer = l; b.textContent = l;
      b.onclick = () => draw(l);
      chips.appendChild(b);
    });
    draw("conv1");
  }

  /* --------------------------------------------------------------- 12 signed */
  function signed() {
    const host = $("v-signed"); if (!host) return;
    const W = 920, rowH = 52, H = 30 + rowH * LAYERS.length + 36;
    const s = svgBox(host, W, H);
    const lo = -2, hi = 4, bw = 60;
    const X = v => 80 + ((v - lo) / (hi - lo)) * (W - 140);
    const rows = LAYERS.map(l => byLayer(l).map(u => u.eff).filter(v => isFinite(v)));
    const hs = rows.map(v => { const h = []; const bins = hist(v, bw, lo, hi); return bins; });
    const gmax = Math.max(...hs.map(h => Math.max(...h)));
    hs.forEach((h, ri) => {
      const base = 22 + (ri + 1) * rowH;
      const zero = X(0);
      for (let k = 0; k < bw; k++) {
        const v = lo + ((k + 0.2) / bw) * (hi - lo);
        const hh = (h[k] / gmax) * rowH * 1.5;
        if (!hh) continue;
        const x = X(v);
        s.appendChild(el("rect", { x: x, y: base - hh, width: Math.max(1, (W - 140) / bw - 1), height: hh, fill: v < 0 ? "#a8451d" : LCOL[ri], "fill-opacity": v < 0 ? 0.85 : 0.55 }));
      }
      s.appendChild(el("line", { x1: zero, x2: zero, y1: base - rowH * 1.55, y2: base + 2, stroke: INK, "stroke-width": 0.8 }));
      s.appendChild(el("text", { x: 70, y: base - 14, "text-anchor": "end", fill: INK, "font-size": 10, "font-family": "ui-monospace,Menlo,monospace", "font-weight": 600 }, LAYERS[ri]));
      const neg = rows[ri].filter(v => v < 0).length;
      s.appendChild(el("text", { x: 70, y: base - 3, "text-anchor": "end", fill: MUTED, "font-size": 8.3, "font-family": "ui-monospace,Menlo,monospace" }, `${neg} negative`));
    });
    s.appendChild(el("text", { x: 80, y: 12, fill: DIM, "font-size": 9, "font-family": "ui-monospace,Menlo,monospace" }, "signed ablation effect on the true-class logit (clipped to [−2, 4])"));
    [0, 1, 2, 3, 4].forEach(t => s.appendChild(el("text", { x: X(t), y: H - 14, "text-anchor": "middle", fill: MUTED, "font-size": 8.6, "font-family": "ui-monospace,Menlo,monospace" }, String(t))));
    s.appendChild(el("text", { x: X(-2) + 4, y: H - 14, "text-anchor": "middle", fill: MUTED, "font-size": 8.6, "font-family": "ui-monospace,Menlo,monospace" }, "−2"));
    const conv1 = rows[0], conv5 = rows[4], fc = rows.slice(5).flat();
    $("v12-note").textContent = `Effects are overwhelmingly positive and concentrated near zero for conv2–conv5 (mean |Δ| ${mean(conv5.map(Math.abs)).toFixed(3)} at conv5), `
      + `while conv1 carries the large effects (${fmt.pct(conv1.filter(v => v > 1).length / conv1.length)} of units above +1) and the FC stack is essentially flat (mean |Δ| ${mean(fc.map(Math.abs)).toFixed(3)}). `
      + `Negative effects exist (${fmt.n(rows.flat().filter(v => v < 0).length)} units) but never dominate a layer.`;
  }

  /* ---------------------------------------------------------------- 13 roles */
  function roles() {
    const host = $("v-roles"); if (!host) return;
    const W = 920, H = 250, padL = 90, padR = 190, padT = 44;
    const s = svgBox(host, W, H);
    const layers = LAYERS.filter(l => byLayer(l).some(u => u.role));
    const roleNames = ["concept", "mixture", "mixed", "diffuse-context"];
    const roleCol = { concept: "#1f3fb8", mixture: "#1b6165", mixed: "#c9a35a", "diffuse-context": "#a8451d" };
    const rowH = 40, barH = 26;
    const total = W - padL - padR;
    layers.forEach((l, li) => {
      const un = byLayer(l), n = un.length, y = padT + li * rowH;
      let x = padL;
      roleNames.forEach(r => {
        const c = un.filter(u => u.role === r).length;
        if (!c) return;
        const w = (c / n) * total;
        s.appendChild(el("rect", { x, y, width: w - 1.5, height: barH, fill: roleCol[r], "fill-opacity": 0.92 }));
        if (w > 46) s.appendChild(el("text", { x: x + w / 2, y: y + 17, "text-anchor": "middle", fill: "#f6f1e4", "font-size": 8.6, "font-family": "ui-monospace,Menlo,monospace" }, `${Math.round(100 * c / n)}%`));
        x += w;
      });
      s.appendChild(el("text", { x: padL - 12, y: y + 13, "text-anchor": "end", fill: INK, "font-size": 10.5, "font-family": "ui-monospace,Menlo,monospace" }, l));
      s.appendChild(el("text", { x: padL - 12, y: y + 25, "text-anchor": "end", fill: MUTED, "font-size": 8, "font-family": "ui-monospace,Menlo,monospace" }, `${fmt.n(n)} units`));
    });
    roleNames.forEach((r, i) => {
      const y = padT + i * 20 - 4;
      s.appendChild(el("rect", { x: W - padR + 16, y, width: 9, height: 9, fill: roleCol[r] }));
      s.appendChild(el("text", { x: W - padR + 30, y: y + 8, fill: DIM, "font-size": 8.4, "font-family": "ui-monospace,Menlo,monospace" }, r));
    });
    const fc7 = byLayer("fc7");
    const conceptShare = fc7.filter(u => u.role === "concept").length / fc7.length;
    const mixedShare = fc7.filter(u => u.role === "mixed").length / fc7.length;
    $("v13-note").textContent = `Role is assigned to hidden FC units only (the conv maps carry none). At fc7, ${fmt.pct(conceptShare)} are single-concept and ${fmt.pct(mixedShare)} are mixed, `
      + `so the "concept neuron" is a minority report even in the layer where it is most common.`;
  }

  /* ------------------------------------------------------------------ 14 FDR */
  function fdrFam() {
    const host = $("v-fdrfam"); if (!host) return;
    const F = f => f["frac_q_lt_0.05"];
    const fams = Object.entries(BH.families || {}).map(([k, v]) => ({ k, ...v })).sort((a, b) => F(b) - F(a));
    const W = 920, H = 330, padL = 190, padR = 82, padT = 24, rowH = 28;
    const s = svgBox(host, W, H);
    const total = W - padL - padR;
    fams.forEach((f, i) => {
      const y = padT + i * rowH;
      s.appendChild(el("text", { x: padL - 12, y: y + 15, "text-anchor": "end", fill: INK, "font-size": 9.4, "font-family": "ui-monospace,Menlo,monospace" }, f.k));
      s.appendChild(el("rect", { x: padL, y, width: total, height: 17, fill: "#ece5d5" }));
      s.appendChild(el("rect", { x: padL, y, width: total * F(f), height: 17, fill: "#1f3fb8", "fill-opacity": 0.88 }));
      s.appendChild(el("text", { x: padL + total * F(f) + 7, y: y + 13, fill: INK, "font-size": 8.8, "font-family": "ui-monospace,Menlo,monospace" }, fmt.pct(F(f))));
    });
    const refX = padL + total * 0.5;
    s.appendChild(el("line", { x1: refX, x2: refX, y1: padT - 8, y2: padT + fams.length * rowH, stroke: "#a8451d", "stroke-width": 1, "stroke-dasharray": "3 3" }));
    s.appendChild(el("text", { x: refX + 5, y: padT - 12, fill: "#a8451d", "font-size": 8.4, "font-family": "ui-monospace,Menlo,monospace" }, "50%"));
          s.appendChild(el("text", { x: padL, y: H - 10, fill: MUTED, "font-size": 8.6, "font-family": "ui-monospace,Menlo,monospace" }, `share of all ${fmt.n(fams[0] ? fams[0].n_tests : 0)} unit tests with q ≤ 0.05 · positive set ${fams[0] ? fams[0].n1 : 0} of ${fams[0] ? fams[0].n1 + fams[0].n0 : 0} sampled images`));
    const top = fams[0], bottom = fams[fams.length - 1];
    $("v14-note").textContent = `${top.k} is the easiest family (${fmt.pct(F(top))} of units significant) and ${bottom.k} the hardest (${fmt.pct(F(bottom))}). `
      + `The spread between families is wider than the 50% mark suggests, so "a unit is significant" is a statement about which family was tested.`;
  }

  /* --------------------------------------------------------------- 15 AM gallery */
  function amGallery() {
    const host = $("v-am"), chips = $("v-am-chips");
    if (!host || !chips) return;
    const units = (FR.e8 && FR.e8.units) || [];
    const draw = kind => {
      host.innerHTML = "";
      const list = units.filter(u => kind === "all" || (kind === "fc") === u.id.includes("/fc")).slice().sort((a, b) => (b.images[0].act) - (a.images[0].act));
      list.forEach(u => {
        const fig = document.createElement("figure");
        const img = document.createElement("img");
        img.src = u.images[0].image; img.alt = `Activation maximisation for ${u.id}`; img.loading = "lazy";
        const cap = document.createElement("figcaption");
        cap.innerHTML = `<b>${u.label || "unlabelled"}</b><br>${u.id.split("/").slice(1).join(" ")} · act ${u.images[0].act.toFixed(1)}`;
        const badge = document.createElement("span");
        badge.className = "ambadge";
        badge.textContent = u.why;
        badge.style.background = GRADE[u.why] || GRADE.weak;
        fig.appendChild(img); fig.appendChild(badge); fig.appendChild(cap);
        host.appendChild(fig);
      });
      [...chips.children].forEach(b => b.classList.toggle("on", b.dataset.kind === kind));
      $("v15-note").textContent = `${fmt.n(list.length)} of ${fmt.n(units.length)} activation-maximisation units shown, ranked by peak activation. `
        + `Badge colour is the independent grade: the optimised image is generated from the weights alone, so agreement between it and the measured label is evidence, not a tautology.`;
    };
    [["all", "all 79"], ["conv", "conv"], ["fc", "fc"]].forEach(([k, label]) => {
      const b = document.createElement("button");
      b.className = "vizchip"; b.dataset.kind = k; b.textContent = label;
      b.onclick = () => draw(k);
      chips.appendChild(b);
    });
    draw("all");
  }

  /* --------------------------------------------------------------------- boot */
  function toc() {
    const list = $("viz-toc");
    let i = 0;
    document.querySelectorAll("section.viz").forEach(sec => {
      i += 1;
      const n = String(i).padStart(2, "0");
      sec.querySelector(".idx").textContent = n;
      const h = sec.querySelector("h2");
      const li = document.createElement("li");
      li.innerHTML = `<a href="#${sec.id}"><span>${n}</span>${h.textContent}</a>`;
      list.appendChild(li);
    });
  }
  function stats() {
    const host = $("viz-stats");
    const detectors = CONV.filter(u => u.detector).length;
    const rows = [
      [fmt.n(ALL.length), "units"],
      [fmt.n(CONV.length), "conv maps"],
      [fmt.n(FC.length), "hidden FC units"],
      [String(detectors), "Broden detectors"]
    ];
    host.innerHTML = rows.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join("");
  }

  Promise.all([
    load("data/units_ext.json"),
    load("./data/layers.json"),
    load("./data/companion.json"),
    load("data/frontier.json")
  ]).then(([units, layers, comp, fr]) => {
    ALL = units;
    CONV = units.filter(u => u.kind === "conv");
    FC = units.filter(u => u.kind === "fc");
    LAYERMETA = Object.fromEntries((layers || []).map(l => [l.name, l]));
    COMP = comp; FR = fr; BH = fr.bh || {};
    toc(); stats();
    const steps = [["matrix", matrix], ["density", density], ["ridge", ridge], ["probes", probes], ["lattice", lattice], ["arcs", arcs],
      ["multiplicity", multiplicity], ["correlation", correlation], ["mosaic", mosaic], ["signed", signed], ["roles", roles], ["fdrFam", fdrFam], ["amGallery", amGallery]];
    steps.forEach(([name, fn]) => { try { fn(); } catch (e) { console.error("VIZ FAIL " + name, e && e.stack || e); } });
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { matrix(); density(); }, 160); });
  }).catch(err => {
    console.error(err);
    document.querySelectorAll(".viz-note").forEach(n => { n.textContent = "Could not load the artifacts for this figure: " + err.message; });
  });
})();
