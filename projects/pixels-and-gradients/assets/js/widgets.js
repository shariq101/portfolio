/* ==========================================================================
   widgets.js — shared UI helpers + the first set of instruments.
   ========================================================================== */
(function (M) {
  "use strict";
  M = M || (window.ML4CV = {});
  const U = (M.ui = {});
  M.widgets = M.widgets || {};

  /* --------------------------------------------------------------- helpers */

  U.el = function (tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  U.fmt = function (v, d) {
    if (!isFinite(v)) return v > 0 ? "∞" : "−∞";
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-3 || a >= 1e5)) return v.toExponential(2);
    let s = v.toFixed(d == null ? 3 : d);
    if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s || "0";
  };

  U.pct = (v, d) => (100 * v).toFixed(d == null ? 1 : d) + "%";

  U.canvas = function (parent, height) {
    const c = document.createElement("canvas");
    parent.appendChild(c);
    const size = M.fitCanvas(c, height);
    return c;
  };

  U.fit = function (canvas, height) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, rect.width || canvas.parentElement.clientWidth || 600);
    const h = height || Math.round(w * 0.58);
    canvas.style.height = h + "px";
    canvas.style.width = "100%";
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h, ctx, dpr };
  };

  U.head = function (root, title, hint) {
    const head = U.el("div", "w-head");
    head.appendChild(U.el("div", "w-title", title));
    if (hint) head.appendChild(U.el("div", "w-hint", hint));
    root.appendChild(head);
  };

  U.stage = function (root, height) {
    const stage = U.el("div", "w-stage");
    root.appendChild(stage);
    const canvas = U.canvas(stage, height);
    return { stage, canvas };
  };

  U.controls = function (root, spec, onChange) {
    const wrap = U.el("div", "w-controls");
    root.appendChild(wrap);
    const api = { values: {}, set(key, val) { if (this.inputs[key]) this.inputs[key].value = val; } , inputs: {} };
    spec.forEach((s) => {
      if (s.type === "buttons") {
        const ctrl = U.el("div", "ctrl");
        ctrl.style.gridColumn = "1 / -1";
        if (s.label) ctrl.appendChild(U.el("div", "ctrl-label", `<span>${s.label}</span>`));
        const row = U.el("div", "btn-row");
        const buttons = {};
        s.options.forEach((o) => {
          const b = U.el("button", "btn" + (o.value === s.value ? " on" : ""), o.label);
          b.type = "button";
          b.onclick = () => {
            Object.entries(buttons).forEach(([k, bb]) => bb.classList.toggle("on", k === o.value));
            api.values[s.key] = o.value;
            onChange(s.key, o.value);
          };
          buttons[o.value] = b;
          row.appendChild(b);
        });
        ctrl.appendChild(row);
        wrap.appendChild(ctrl);
        api.values[s.key] = s.value;
        api.inputs[s.key] = { set: (v) => buttons[v] && buttons[v].click() };
        return;
      }
      const ctrl = U.el("div", "ctrl");
      const lab = U.el("div", "ctrl-label");
      lab.appendChild(U.el("span", null, s.label));
      const val = U.el("span", "ctrl-val");
      lab.appendChild(val);
      ctrl.appendChild(lab);
      let input;
      if (s.type === "select") {
        input = U.el("select");
        s.options.forEach((o) => {
          const opt = U.el("option", null, o.label);
          opt.value = o.value;
          if (o.value === s.value) opt.selected = true;
          input.appendChild(opt);
        });
      } else {
        input = document.createElement("input");
        input.type = "range";
        input.min = s.type === "log" ? 0 : s.min;
        input.max = s.type === "log" ? 1 : s.max;
        input.step = s.type === "log" ? 0.001 : (s.step || 0.01);
        if (s.type === "log") {
          const v = s.value != null ? s.value : s.min;
          input.value = Math.log(v / s.min) / Math.log(s.max / s.min);
        } else {
          input.value = s.value;
        }
      }
      ctrl.appendChild(input);
      wrap.appendChild(ctrl);
      api.inputs[s.key] = input;

      const read = () => {
        let v;
        if (s.type === "log") {
          const f = parseFloat(input.value);
          v = M.logRange(f, s.min, s.max);
          if (s.round) v = Math.round(v);
        } else if (s.type === "select") {
          v = input.value;
        } else {
          v = parseFloat(input.value);
        }
        api.values[s.key] = v;
        val.textContent = s.type === "select"
          ? (s.options.find((o) => o.value === v) || {}).label || v
          : (s.fmt ? s.fmt(v) : U.fmt(v, s.digits != null ? s.digits : 3));
        return v;
      };
      input.addEventListener("input", () => { read(); onChange(s.key, api.values[s.key]); });
      read();
      if (s.value != null) api.values[s.key] = s.type === "log" ? api.values[s.key] : s.value;
    });
    return api;
  };

  U.readout = function (root) {
    const r = U.el("div", "w-readout");
    root.appendChild(r);
    return {
      el: r,
      set(html) { r.innerHTML = html; },
      add(html) { const s = U.el("span", null, html); r.appendChild(s); return s; }
    };
  };

  U.note = function (root, text) {
    const p = U.el("p", "w-note", text);
    root.appendChild(p);
    return p;
  };

  U.legend = function (root, items) {
    const l = U.el("div", "legend");
    items.forEach((it) => {
      const s = U.el("span");
      s.innerHTML = `<i style="background:${it.color}"></i>${it.label}`;
      l.appendChild(s);
    });
    root.appendChild(l);
    return l;
  };

  U.plot = function (ctx, box, xr, yr, opts) {
    opts = opts || {};
    const { x, y, w, h } = box;
    ctx.save();
    ctx.fillStyle = opts.bg || "rgba(255,255,255,.012)";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    const sx = (v) => x + (v - xr[0]) / (xr[1] - xr[0]) * w;
    const sy = (v) => y + h - (v - yr[0]) / (yr[1] - yr[0]) * h;
    if (opts.grid !== false) {
      ctx.strokeStyle = "rgba(255,255,255,.045)";
      ctx.fillStyle = "rgba(223,229,236,.4)";
      ctx.font = "9px JetBrains Mono, monospace";
      const nx = opts.nx || 4, ny = opts.ny || 4;
      for (let i = 0; i <= nx; i++) {
        const gx = x + (i / nx) * w;
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke();
        if (opts.xfmt) ctx.fillText(opts.xfmt(xr[0] + (i / nx) * (xr[1] - xr[0])), gx - 8, y + h + 12);
      }
      for (let j = 0; j <= ny; j++) {
        const gy = y + h - (j / ny) * h;
        ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
        if (opts.yfmt) ctx.fillText(opts.yfmt(yr[0] + (j / ny) * (yr[1] - yr[0])), x + 4, gy - 3);
      }
    }
    ctx.restore();
    return { sx, sy, box };
  };

  U.line = function (ctx, pts, sx, sy, color, width, dash) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width || 1.6; ctx.lineJoin = "round";
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const px = sx(p[0]), py = sy(p[1]);
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  };

  U.axisLabel = function (ctx, text, x, y, color, align) {
    ctx.save();
    ctx.fillStyle = color || "rgba(223,229,236,.5)";
    ctx.font = "9.5px JetBrains Mono, monospace";
    ctx.textAlign = align || "left";
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  U.debounceResize = function (canvas, draw, heightFn) {
    let lastW = 0;
    const ro = new ResizeObserver(() => {
      const w = canvas.parentElement.clientWidth;
      if (Math.abs(w - lastW) < 3) return;
      lastW = w;
      U.fit(canvas, heightFn ? heightFn(w) : undefined);
      draw();
    });
    ro.observe(canvas.parentElement);
    return ro;
  };

  U.reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------ scene paint */

  // Normalised vector scene, reused by the tensor inspector and the task layers.
  function paintScene(ctx, W, H, opts) {
    opts = opts || {};
    const depth = opts.depth;
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    if (depth) {
      g.addColorStop(0, "rgb(18,22,28)");
      g.addColorStop(1, "rgb(92,92,92)");
    } else {
      g.addColorStop(0, "#1b3450");
      g.addColorStop(0.55, "#6e5a63");
      g.addColorStop(1, "#e8a15c");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H * 0.62);

    // sun
    const sx = W * 0.74, sy = H * 0.27, sr = W * 0.055;
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 3.4);
    halo.addColorStop(0, depth ? "rgba(255,255,255,.55)" : "rgba(255,224,168,.55)");
    halo.addColorStop(1, "rgba(255,220,160,0)");
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(sx, sy, sr * 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = depth ? "#ddd" : "#ffe6b8";
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();

    // far hills
    const horizon = H * 0.62;
    ctx.fillStyle = depth ? "#5a5a5a" : "#243b47";
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const y = horizon - (Math.sin(t * 5.2 + 0.6) * 0.035 + Math.sin(t * 11) * 0.012) * H;
      ctx.lineTo(t * W, y);
    }
    ctx.lineTo(W, horizon); ctx.closePath(); ctx.fill();

    // ground
    const gg = ctx.createLinearGradient(0, horizon, 0, H);
    if (depth) { gg.addColorStop(0, "#777"); gg.addColorStop(1, "#1a1a1a"); }
    else { gg.addColorStop(0, "#3c3a30"); gg.addColorStop(1, "#151713"); }
    ctx.fillStyle = gg;
    ctx.fillRect(0, horizon, W, H - horizon);

    // path (trapezoid)
    ctx.fillStyle = depth ? "#9a9a9a" : "#6d5f47";
    ctx.beginPath();
    ctx.moveTo(W * 0.36, H); ctx.lineTo(W * 0.68, H);
    ctx.lineTo(W * 0.545, horizon); ctx.lineTo(W * 0.515, horizon);
    ctx.closePath(); ctx.fill();

    // house
    const hx = W * 0.19, hy = H * 0.47, hw = W * 0.19, hh = H * 0.17;
    ctx.fillStyle = depth ? "#8a8a8a" : "#cbbda2";
    ctx.fillRect(hx, hy, hw, hh);
    ctx.fillStyle = depth ? "#6f6f6f" : "#8d5c46";
    ctx.beginPath();
    ctx.moveTo(hx - W * 0.015, hy); ctx.lineTo(hx + hw * 0.5, hy - H * 0.10);
    ctx.lineTo(hx + hw + W * 0.015, hy); ctx.closePath(); ctx.fill();
    // windows
    const lit = depth ? "#eee" : "#ffd489";
    [0.18, 0.58].forEach((f) => {
      ctx.fillStyle = lit;
      ctx.fillRect(hx + hw * f, hy + hh * 0.32, hw * 0.17, hh * 0.28);
    });
    ctx.fillStyle = depth ? "#555" : "#6b4a3d";
    ctx.fillRect(hx + hw * 0.44, hy + hh * 0.6, hw * 0.16, hh * 0.4);

    // tree
    const tx = W * 0.82, ty = H * 0.52;
    ctx.fillStyle = depth ? "#4a4a4a" : "#4a3a2c";
    ctx.fillRect(tx - W * 0.008, ty, W * 0.016, H * 0.21);
    ctx.fillStyle = depth ? "#666" : "#2f5a3e";
    [[0, -0.045, 0.055], [-0.036, -0.012, 0.042], [0.036, -0.014, 0.044]].forEach(([dx, dy, rr]) => {
      ctx.beginPath(); ctx.arc(tx + W * dx, ty + H * dy, W * rr, 0, Math.PI * 2); ctx.fill();
    });

    // a small figure on the path
    const px = W * 0.57, py = H * 0.83;
    ctx.fillStyle = depth ? "#333" : "#1b1d1a";
    ctx.beginPath(); ctx.arc(px, py - H * 0.075, W * 0.014, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px - W * 0.017, py - H * 0.052); ctx.lineTo(px + W * 0.017, py - H * 0.052);
    ctx.lineTo(px + W * 0.010, py); ctx.lineTo(px - W * 0.010, py); ctx.closePath(); ctx.fill();

    if (opts.grid) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,.12)";
      ctx.lineWidth = 1;
      const step = W / 24;
      for (let x = 0; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.restore();
    }
  }
  M.paintScene = paintScene;

  function sceneRaster(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    paintScene(ctx, w, h);
    return ctx.getImageData(0, 0, w, h);
  }

  /* ------------------------------------------------------------------ hero */

  M.register = function (name, fn) { M.widgets[name] = fn; };

  M.widgets.hero = function (root, cfg) {
    root.innerHTML = "";
    root.style.position = "absolute";
    root.style.inset = "0";
    const canvas = document.createElement("canvas");
    canvas.style.width = "100%"; canvas.style.height = "100%"; canvas.style.display = "block";
    root.appendChild(canvas);
    const obj = M.objective("rotated", { a: 46, b: 1.6, angle: -0.62 });
    const view = { x: [0.2, 7.6], y: [2.4, 10.2] };
    let paths = [];
    const specs = [
      { id: "sgd", lr: 0.008, color: "#f2b25c" },
      { id: "momentum", lr: 0.004, mu: 0.9, color: "#63e3c3" },
      { id: "adam", lr: 0.06, color: "#c3a6ff" }
    ];
    specs.forEach((s) => {
      const tr = M.makeTrajectory(obj, s.id, [1.5, 9.5], {
        lr: s.lr, mu: s.mu, maxSteps: 420, tol: 1e-10, color: s.color, name: s.id.toUpperCase()
      });
      for (let i = 0; i < 420; i++) tr.step();
      paths.push(tr);
    });

    let geom = null;
    function draw(reveal) {
      const { w, h, ctx } = U.fit(canvas, window.innerHeight > 720 ? 520 : 460);
      geom = M.drawContours(canvas, obj, view, { pad: 0, axes: false });
      ctx.globalCompositeOperation = "source-over";
      paths.forEach((tr, idx) => {
        const n = Math.max(2, Math.floor(tr.path.length * reveal));
        M.drawPath(ctx, tr.path.slice(0, n), geom.sx, geom.sy, specs[idx].color, { width: 1.5, alpha: 0.9 });
        const p = tr.path[Math.min(n - 1, tr.path.length - 1)];
        M.dot(ctx, p, geom.sx, geom.sy, specs[idx].color, 2.6);
      });
      ctx.save();
      const labels = [["SGD", 0.14, 0.2], ["Momentum", 0.15, 0.27], ["Adam", 0.13, 0.34]];
      labels.forEach(([t, x, y], i) => {
        ctx.fillStyle = specs[i].color;
        ctx.font = "10px JetBrains Mono, monospace";
        ctx.fillText(t, w * x, h * y);
      });
      const mx = geom.sx(obj.min[0]), my = geom.sy(obj.min[1]);
      ctx.strokeStyle = "rgba(99,227,195,.85)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(mx, my, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    let t0 = performance.now();
    const reduced = U.reducedMotion();
    function frame(now) {
      const phase = reduced ? 1 : ((now - t0) % 9000) / 6500;
      draw(Math.min(1, phase));
      if (!reduced) requestAnimationFrame(frame);
    }
    U.debounceResize(canvas, () => draw(1));
    requestAnimationFrame(frame);
  };

  /* ---------------------------------------------------------------- tensor */

  M.widgets.tensor = function (root, cfg) {
    U.head(root, cfg.title || "An image is a tensor, not a picture", cfg.hint || "move the cursor over the image");
    const { canvas } = U.stage(root, 400);
    const data = sceneRaster(240, 135);
    let channel = "rgb";
    let hover = null;
    let geom;

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(430, Math.max(330, pw * 0.58)));
      ctx.clearRect(0, 0, w, h);
      const imgW = w * 0.62, imgH = imgW * (135 / 240);
      const ox = 0, oy = (h - imgH) / 2;
      const tmp = document.createElement("canvas");
      tmp.width = 240; tmp.height = 135;
      const tctx = tmp.getContext("2d");
      if (channel === "rgb") {
        tctx.putImageData(data, 0, 0);
      } else {
        const copy = new ImageData(new Uint8ClampedArray(data.data), 240, 135);
        const ci = { r: 0, g: 1, b: 2 }[channel];
        for (let i = 0; i < copy.data.length; i += 4) {
          const v = copy.data[i + ci];
          copy.data[i] = copy.data[i + 1] = copy.data[i + 2] = v;
        }
        tctx.putImageData(copy, 0, 0);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tmp, ox, oy, imgW, imgH);
      ctx.strokeStyle = "rgba(255,255,255,.18)";
      ctx.strokeRect(ox + 0.5, oy + 0.5, imgW - 1, imgH - 1);
      U.axisLabel(ctx, "240 × 135 × 3 = 97,200 numbers", ox, oy + imgH + 16, "rgba(223,229,236,.45)");

      // right panel
      const px = imgW + 26, panelW = w - px - 4;
      U.axisLabel(ctx, "PIXEL READOUT", px, 22, "rgba(242,178,92,.9)");
      if (hover) {
        const ix = Math.max(0, Math.min(239, hover.ix));
        const iy = Math.max(0, Math.min(134, hover.iy));
        const off = (iy * 240 + ix) * 4;
        const rgb = [data.data[off], data.data[off + 1], data.data[off + 2]];
        ctx.font = "11px JetBrains Mono, monospace";
        ctx.fillStyle = "rgba(223,229,236,.9)";
        ctx.fillText(`x=${ix}  y=${iy}`, px, 44);
        ctx.fillStyle = "rgba(223,229,236,.55)";
        ctx.fillText(`value I(y,x) ∈ R³`, px, 60);
        rgb.forEach((v, i) => {
          const col = ["#ff8f8f", "#8fffb4", "#8fb8ff"][i];
          ctx.fillStyle = col;
          ctx.fillText(`${["R", "G", "B"][i]}  ${String(v).padStart(3, " ")}`, px, 86 + i * 18);
        });

        // 7x7 patch
        const gx = px, gy = 150, cell = Math.min(22, (panelW - 8) / 7);
        for (let j = 0; j < 7; j++) {
          for (let i = 0; i < 7; i++) {
            const sx2 = Math.max(0, Math.min(239, ix - 3 + i));
            const sy2 = Math.max(0, Math.min(134, iy - 3 + j));
            const o = (sy2 * 240 + sx2) * 4;
            ctx.fillStyle = `rgb(${data.data[o]},${data.data[o + 1]},${data.data[o + 2]})`;
            ctx.fillRect(gx + i * cell, gy + j * cell, cell - 1, cell - 1);
          }
        }
        ctx.strokeStyle = "rgba(99,227,195,.95)";
        ctx.lineWidth = 1;
        ctx.strokeRect(gx + 3 * cell - 0.5, gy + 3 * cell - 0.5, cell, cell);
        U.axisLabel(ctx, "7×7 neighbourhood", gx, gy + 7 * cell + 14, "rgba(223,229,236,.45)");
        U.axisLabel(ctx, "a convolution sees only this", gx, gy + 7 * cell + 28, "rgba(223,229,236,.45)");
      } else {
        ctx.font = "11px JetBrains Mono, monospace";
        ctx.fillStyle = "rgba(223,229,236,.4)";
        ctx.fillText("hover the image →", px, 48);
        ctx.fillText("inspect one pixel", px, 64);
        ctx.fillText("and its neighbourhood", px, 80);
      }

      // channel swatches
      const sw = [["rgb", "#dfe5ec"], ["r", "#ff8f8f"], ["g", "#8fffb4"], ["b", "#8fb8ff"]];
      sw.forEach(([key, col], i) => {
        const bx = px + i * 46, by = h - 26;
        ctx.fillStyle = channel === key ? col : "rgba(255,255,255,.15)";
        ctx.fillRect(bx, by, 34, 14);
        ctx.fillStyle = channel === key ? "#0b0f16" : "rgba(223,229,236,.5)";
        ctx.font = "9px JetBrains Mono, monospace";
        ctx.fillText(key.toUpperCase(), bx + 8, by + 10);
      });
    }

    canvas.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const imgW = r.width * 0.62, imgH = imgW * (135 / 240);
      const oy = (r.height - imgH) / 2;
      if (x < imgW && y > oy && y < oy + imgH) {
        hover = { ix: Math.floor(x / imgW * 240), iy: Math.floor((y - oy) / imgH * 135) };
      } else hover = null;
      draw();
    });
    canvas.addEventListener("pointerleave", () => { hover = null; draw(); });
    canvas.addEventListener("click", () => {
      channel = { rgb: "r", r: "g", g: "b", b: "rgb" }[channel];
      draw();
    });

    U.controls(root, [{
      type: "buttons", key: "ch", label: "Channel view", value: "rgb",
      options: [{ label: "RGB", value: "rgb" }, { label: "R", value: "r" }, { label: "G", value: "g" }, { label: "B", value: "b" }]
    }], (k, v) => { channel = v; draw(); });
    U.note(root, "The scene is generated procedurally: no image file, no library. Every number above is computed in the browser. A colour image is a function <code>I : ℕ² → [0,255]³</code>; a batch is a fourth dimension.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* ---------------------------------------------------------------- layers */

  M.widgets.layers = function (root, cfg) {
    U.head(root, cfg.title || "What does an image tell you?", cfg.hint || "switch the question being asked");
    const { canvas } = U.stage(root, 400);
    let mode = cfg.start || "objects";
    const desc = U.note(root, "");

    const MESSAGES = {
      geometry: ["Geometry", "Vanishing lines, a horizon and repeated structure. Before any learning, the projective camera model already constrains where things can be."],
      objects: ["Objects", "Localise and name: the bounding boxes are the output of detection, the labels come from a classifier."],
      boundaries: ["Boundaries", "Pixels where appearance changes abruptly. Edges are the raw material of segmentation and of classical feature pipelines."],
      depth: ["Depth", "Ordering along the optical axis. Monocular depth is ambiguous in scale, yet relative ordering is recoverable."],
      names: ["Entities", "Grounding language in pixels: the same region can be 'a house', 'the left building', or 'a 1970s villa'."],
      story: ["Story", "Composition, intention and affect. The caption is not a property of pixels; it is a hypothesis about the world that produced them."]
    };

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(430, Math.max(320, pw * 0.56)));
      ctx.clearRect(0, 0, w, h);
      paintScene(ctx, w, h, { depth: mode === "depth" });
      ctx.save();
      if (mode === "geometry") {
        ctx.strokeStyle = "rgba(99,227,195,.55)"; ctx.setLineDash([5, 5]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, h * 0.62); ctx.lineTo(w, h * 0.62); ctx.stroke();
        ctx.setLineDash([]);
        const vp = [w * 0.53, h * 0.62];
        [[0, h], [w * 0.36, h], [w * 0.68, h], [w, h], [w * 0.19, h * 0.64], [w * 0.82, h * 0.52]].forEach((p) => {
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(vp[0], vp[1]); ctx.strokeStyle = "rgba(242,178,92,.18)"; ctx.stroke();
        });
        ctx.fillStyle = "#63e3c3";
        ctx.beginPath(); ctx.arc(vp[0], vp[1], 3, 0, Math.PI * 2); ctx.fill();
        U.axisLabel(ctx, "vanishing point", vp[0] + 7, vp[1] - 7, "rgba(99,227,195,.9)");
      }
      if (mode === "objects" || mode === "names") {
        const boxes = [
          [0.16, 0.35, 0.22, 0.30, "house"],
          [0.76, 0.30, 0.14, 0.36, "tree"],
          [0.68, 0.15, 0.12, 0.16, "sun"],
          [0.53, 0.72, 0.07, 0.16, "person"]
        ];
        boxes.forEach(([x, y, bw, bh, label], i) => {
          const col = ["#f2b25c", "#63e3c3", "#ffd166", "#82aaff"][i];
          ctx.strokeStyle = col; ctx.lineWidth = 1.4;
          ctx.strokeRect(x * w, y * h, bw * w, bh * h);
          ctx.fillStyle = "rgba(8,10,15,.78)";
          const tw = 9 + label.length * 6.2;
          ctx.fillRect(x * w, y * h - 15, tw, 15);
          ctx.fillStyle = col; ctx.font = "10px JetBrains Mono, monospace";
          ctx.fillText(label, x * w + 4, y * h - 4.5);
          if (mode === "names") {
            ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x * w + bw * w / 2, y * h + bh * h / 2, 2.5, 0, Math.PI * 2); ctx.fill();
          }
        });
      }
      if (mode === "boundaries") {
        ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.rect(w * 0.19, h * 0.47, w * 0.19, h * 0.17); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w * 0.175, h * 0.47); ctx.lineTo(w * 0.285, h * 0.37); ctx.lineTo(w * 0.395, h * 0.47); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(w * 0.36, h); ctx.lineTo(w * 0.515, h * 0.62); ctx.lineTo(w * 0.545, h * 0.62); ctx.lineTo(w * 0.68, h); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = "10px JetBrains Mono, monospace";
        ctx.fillText("discontinuities", 14, 20);
      }
      if (mode === "depth") {
        ctx.fillStyle = "rgba(8,10,15,.72)"; ctx.fillRect(12, h - 34, 160, 22);
        ctx.fillStyle = "#dfe5ec"; ctx.font = "10px JetBrains Mono, monospace";
        ctx.fillText("near ▮▮▮▮▮ far", 20, h - 19);
      }
      if (mode === "story") {
        ctx.fillStyle = "rgba(8,10,15,.72)";
        ctx.fillRect(0, h - 54, w, 54);
        ctx.fillStyle = "#f4f0e8"; ctx.font = "italic 17px Instrument Serif, Georgia, serif";
        ctx.fillText("A figure walks home at dusk. Nothing in the pixels says “home”.", 18, h - 23);
      }
      ctx.restore();
    }

    U.controls(root, [{
      type: "buttons", key: "mode", label: "Question", value: mode,
      options: [
        { label: "Geometry", value: "geometry" }, { label: "Objects", value: "objects" },
        { label: "Boundaries", value: "boundaries" }, { label: "Depth", value: "depth" },
        { label: "Entities", value: "names" }, { label: "Story", value: "story" }
      ]
    }], (k, v) => {
      mode = v;
      draw();
      desc.innerHTML = `<strong>${MESSAGES[mode][0]}.</strong> ${MESSAGES[mode][1]}`;
    });
    desc.innerHTML = `<strong>${MESSAGES[mode][0]}.</strong> ${MESSAGES[mode][1]}`;
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* --------------------------------------------------------------- metrics */

  function erf(x) {
    const s = Math.sign(x); x = Math.abs(x);
    const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    const t = 1 / (1 + p * x);
    const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
    return s * y;
  }
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

  M.widgets.metrics = function (root, cfg) {
    U.head(root, cfg.title || "A threshold turns scores into a confusion matrix", cfg.hint || "drag the threshold");
    const { canvas } = U.stage(root, 440);
    const r = U.readout(root);
    const st = { t: 0.4, prev: 0.2, dprime: 2.2 };
    const colors = { pos: "#63e3c3", neg: "#ff7d6b" };

    function stats(t, prev, d) {
      const pos = prev, neg = 1 - prev;
      const tpr = 1 - Phi(t - d), fpr = 1 - Phi(t);
      const tp = pos * tpr, fp = neg * fpr, fn = pos * (1 - tpr), tn = neg * (1 - fpr);
      const prec = tp / Math.max(1e-9, tp + fp);
      const rec = tp / Math.max(1e-9, tp + fn);
      const acc = (tp + tn) / Math.max(1e-9, pos + neg);
      const iou = tp / Math.max(1e-9, tp + fp + fn);
      return { tp, fp, fn, tn, prec, rec, acc, iou, f1: 2 * prec * rec / Math.max(1e-9, prec + rec), tpr, fpr };
    }

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(500, Math.max(390, pw * 0.62)));
      ctx.clearRect(0, 0, w, h);
      const s = stats(st.t, st.prev, st.dprime);
      const topH = h * 0.44;
      const box = { x: 54, y: 26, w: w - 78, h: topH - 48 };
      const xr = [-4, 5], yr = [0, 0.9];
      const g = U.plot(ctx, box, xr, yr, { nx: 6, ny: 3, yfmt: (v) => v.toFixed(1), xfmt: (v) => v.toFixed(0) });
      const dens = (x, mu) => Math.exp(-0.5 * (x - mu) * (x - mu)) / Math.sqrt(2 * Math.PI);

      // fill negative region to the right of threshold (false positives)
      const fill = (mu, from, to, col) => {
        ctx.beginPath();
        ctx.moveTo(g.sx(from), g.sy(0));
        for (let x = from; x <= to; x += 0.03) ctx.lineTo(g.sx(x), g.sy(dens(x, mu)));
        ctx.lineTo(g.sx(to), g.sy(0));
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
      };
      fill(0, st.t, 5, "rgba(255,125,107,.30)");
      fill(st.dprime, st.t, 5, "rgba(99,227,195,.28)");
      fill(st.dprime, -4, st.t, "rgba(99,227,195,.10)");
      fill(0, -4, st.t, "rgba(255,125,107,.12)");

      const pts = [];
      for (let x = -4; x <= 5; x += 0.04) pts.push([x, dens(x, st.dprime)]);
      U.line(ctx, pts, g.sx, g.sy, colors.pos, 1.8);
      const pts2 = [];
      for (let x = -4; x <= 5; x += 0.04) pts2.push([x, dens(x, 0)]);
      U.line(ctx, pts2, g.sx, g.sy, colors.neg, 1.8);

      ctx.strokeStyle = "#f2b25c"; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(g.sx(st.t), box.y); ctx.lineTo(g.sx(st.t), box.y + box.h); ctx.stroke();
      ctx.setLineDash([]);
      U.axisLabel(ctx, "threshold", g.sx(st.t) + 5, box.y + 11, "#f2b25c");
      U.axisLabel(ctx, "negative scores", g.sx(0) - 6, box.y + box.h - 8, colors.neg, "right");
      U.axisLabel(ctx, "positive scores", g.sx(st.dprime) + 6, box.y + box.h - 8, colors.pos);
      U.axisLabel(ctx, "DENSITY OF SCORES", box.x, box.y - 9, "rgba(242,178,92,.8)");

      // PR curve
      const pr = { x: 54, y: topH + 34, w: w * 0.46, h: h - topH - 78 };
      const pg = U.plot(ctx, pr, [0, 1], [0, 1.02], { nx: 4, ny: 4, xfmt: (v) => v.toFixed(1), yfmt: (v) => v.toFixed(1) });
      const curve = [];
      for (let i = 0; i <= 200; i++) {
        const t = -4 + 9 * i / 200;
        const ss = stats(t, st.prev, st.dprime);
        curve.push([ss.rec, ss.prec]);
      }
      U.line(ctx, curve, pg.sx, pg.sy, "#63e3c3", 1.5);
      ctx.fillStyle = "#f2b25c";
      ctx.beginPath(); ctx.arc(pg.sx(s.rec), pg.sy(s.prec), 3.5, 0, Math.PI * 2); ctx.fill();
      U.axisLabel(ctx, "recall →", pr.x + pr.w - 44, pr.y + pr.h + 13, "rgba(223,229,236,.45)");
      U.axisLabel(ctx, "precision", pr.x + 4, pr.y - 8, "rgba(223,229,236,.45)");
      U.axisLabel(ctx, "PRECISION–RECALL", pr.x, pr.y - 22, "rgba(242,178,92,.8)");

      // confusion matrix
      const mx = w * 0.60, my = topH + 34, mw = w - mx - 22, mh = h - topH - 78;
      const cellW = mw / 2, cellH = mh / 2;
      const cells = [
        ["TP", s.tp, "#63e3c3", 0, 0], ["FN", s.fn, "#ff7d6b", 1, 0],
        ["FP", s.fp, "#ff7d6b", 0, 1], ["TN", s.tn, "#63e3c3", 1, 1]
      ];
      U.axisLabel(ctx, "CONFUSION MATRIX", mx, my - 22, "rgba(242,178,92,.8)");
      cells.forEach(([lab, v, col, cx, cy]) => {
        const X = mx + cx * cellW, Y = my + cy * cellH;
        ctx.fillStyle = col + "1f";
        ctx.fillRect(X + 1, Y + 1, cellW - 2, cellH - 2);
        ctx.strokeStyle = "rgba(255,255,255,.10)";
        ctx.strokeRect(X + 1.5, Y + 1.5, cellW - 3, cellH - 3);
        ctx.fillStyle = col; ctx.font = "9px JetBrains Mono, monospace";
        ctx.fillText(lab, X + 7, Y + 14);
        ctx.fillStyle = "#dfe5ec"; ctx.font = "15px JetBrains Mono, monospace";
        ctx.fillText(U.fmt(v, 2), X + 7, Y + 34);
      });
      ctx.fillStyle = "rgba(223,229,236,.4)"; ctx.font = "9px JetBrains Mono, monospace";
      ctx.fillText("predicted +", mx + 4, my + mh + 13);
      ctx.fillText("predicted −", mx + cellW + 4, my + mh + 13);

      r.set(
        `<span>precision <b class="ok">${U.pct(s.prec)}</b></span>` +
        `<span>recall <b class="ok">${U.pct(s.rec)}</b></span>` +
        `<span>F1 <b>${U.fmt(s.f1, 3)}</b></span>` +
        `<span>IoU <b>${U.fmt(s.iou, 3)}</b></span>` +
        `<span>accuracy <b>${U.pct(s.acc)}</b></span>` +
        `<span>base rate <b>${U.pct(st.prev, 0)}</b></span>`
      );
    }

    U.controls(root, [
      { type: "range", key: "t", label: "threshold", min: -4, max: 5, step: 0.02, value: st.t, digits: 2 },
      { type: "range", key: "prev", label: "positive prevalence", min: 0.01, max: 0.9, step: 0.01, value: st.prev, fmt: (v) => U.pct(v, 0) },
      { type: "range", key: "dprime", label: "class separation d′", min: 0.5, max: 4, step: 0.05, value: st.dprime, digits: 2 }
    ], (k, v) => { st[k] = v; draw(); });

    U.note(root, "Scores are modelled as two Gaussians, so every number is exact. At 10% prevalence and 90% accuracy, a trivial ‘all negative’ classifier already scores 90%: accuracy is a poor headline metric under imbalance. IoU is the detection/segmentation workhorse; precision–recall separates the two error types.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* ---------------------------------------------------------------- newton */

  M.widgets.newton = function (root, cfg) {
    U.head(root, cfg.title || "Newton fits a parabola; gradient descent follows the slope", cfg.hint || "click the curve to move the start");
    const { canvas } = U.stage(root, 400);
    const r = U.readout(root);
    const st = { fn: "quartic", x: 0.6, lr: 0.05, mode: "newton", step: 0, path: [] };
    const FNS = {
      quadratic: { f: (x) => (x - 3) * (x - 3), d1: (x) => 2 * (x - 3), d2: () => 2, label: "(x−3)²" },
      quartic: { f: (x) => 0.25 * Math.pow(x - 3, 4) + 0.5 * (x - 3) * (x - 3), d1: (x) => Math.pow(x - 3, 3) + (x - 3), d2: (x) => 3 * (x - 3) * (x - 3) + 1, label: "0.25(x−3)⁴ + 0.5(x−3)²" },
      well: { f: (x) => 1 - Math.exp(-0.7 * (x - 3) * (x - 3)), d1: (x) => 1.4 * (x - 3) * Math.exp(-0.7 * (x - 3) * (x - 3)), d2: (x) => Math.exp(-0.7 * (x - 3) * (x - 3)) * (1.4 - 1.96 * (x - 3) * (x - 3)), label: "1 − exp(−0.7(x−3)²)" }
    };
    let geom;

    function reset() { st.step = 0; st.path = [st.x]; }

    function draw() {
      const fn = FNS[st.fn];
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(430, Math.max(320, pw * 0.56)));
      ctx.clearRect(0, 0, w, h);
      geom = U.plot(ctx, { x: 52, y: 24, w: w - 74, h: h - 76 }, [-1, 7], [-0.3, 5], {
        nx: 4, ny: 4, xfmt: (v) => v.toFixed(0), yfmt: (v) => v.toFixed(1)
      });

      const curve = [];
      for (let x = -1; x <= 7; x += 0.02) curve.push([x, Math.max(-0.3, Math.min(5, fn.f(x)))]);
      U.line(ctx, curve, geom.sx, geom.sy, "rgba(223,229,236,.55)", 1.8);

      const x = st.x, fx = fn.f(x), d1 = fn.d1(x), d2 = fn.d2(x);
      // tangent parabola
      if (st.mode === "newton" && Math.abs(d2) > 1e-6) {
        const par = [];
        for (let t = -2; t <= 2; t += 0.02) {
          const xx = x + t;
          if (xx < -1 || xx > 7) continue;
          par.push([xx, fx + d1 * t + 0.5 * d2 * t * t]);
        }
        U.line(ctx, par, geom.sx, geom.sy, "rgba(195,166,255,.55)", 1.2, [5, 4]);
        const xNew = x - d1 / d2;
        if (xNew >= -1 && xNew <= 7) {
          ctx.strokeStyle = "#f2b25c"; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(geom.sx(x), geom.sy(fx)); ctx.lineTo(geom.sx(xNew), geom.sy(fn.f(xNew))); ctx.stroke();
          ctx.fillStyle = "#f2b25c";
          ctx.beginPath(); ctx.arc(geom.sx(xNew), geom.sy(fn.f(xNew)), 3.4, 0, Math.PI * 2); ctx.fill();
        }
      }
      // path
      if (st.path.length > 1) {
        const p = st.path.map((xx) => [xx, Math.max(-0.3, Math.min(5, fn.f(xx)))]);
        U.line(ctx, p, geom.sx, geom.sy, "rgba(99,227,195,.55)", 1.2);
      }
      ctx.fillStyle = "#63e3c3";
      ctx.beginPath(); ctx.arc(geom.sx(x), geom.sy(Math.max(-0.3, Math.min(5, fx))), 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.stroke();

      U.axisLabel(ctx, fn.label, 54, 16, "rgba(223,229,236,.5)");
      U.axisLabel(ctx, st.mode === "newton" ? "dashed = local parabola; jump to its minimum" : "steps follow −lr·f′(x)", 54, h - 54, "rgba(223,229,236,.4)");

      r.set(
        `<span>x <b>${U.fmt(x, 4)}</b></span>` +
        `<span>f(x) <b>${U.fmt(fx, 4)}</b></span>` +
        `<span>f′ <b>${U.fmt(d1, 3)}</b></span>` +
        `<span>f″ <b>${U.fmt(d2, 3)}</b></span>` +
        `<span>Newton step <b>${Math.abs(d2) > 1e-9 ? U.fmt(-d1 / d2, 3) : "—"}</b></span>` +
        `<span>iterations <b>${st.step}</b></span>`
      );
    }

    function step() {
      const fn = FNS[st.fn];
      const d1 = fn.d1(st.x);
      if (st.mode === "newton") {
        const d2 = fn.d2(st.x);
        if (Math.abs(d2) < 1e-9) return;
        st.x = Math.max(-1, Math.min(7, st.x - d1 / d2));
      } else {
        st.x = Math.max(-1, Math.min(7, st.x - st.lr * d1));
      }
      st.step++;
      st.path.push(st.x);
      draw();
    }

    canvas.addEventListener("click", (e) => {
      const rct = canvas.getBoundingClientRect();
      const x = -1 + ((e.clientX - rct.left) - 52) / (rct.width - 74) * 8;
      if (x >= -1 && x <= 7) { st.x = x; reset(); draw(); }
    });

    U.controls(root, [
      { type: "buttons", key: "mode", label: "Method", value: st.mode, options: [{ label: "Newton", value: "newton" }, { label: "Gradient descent", value: "gd" }] },
      { type: "select", key: "fn", label: "Function", value: st.fn, options: [{ label: "quartic", value: "quartic" }, { label: "quadratic", value: "quadratic" }, { label: "well", value: "well" }] },
      { type: "range", key: "lr", label: "learning rate (GD)", min: 0.001, max: 0.4, step: 0.001, value: st.lr, digits: 3 }
    ], (k, v) => {
      if (k === "mode") { st.mode = v; reset(); }
      if (k === "fn") { st.fn = v; reset(); }
      if (k === "lr") st.lr = v;
      draw();
    });
    const btnRow = U.el("div", "w-foot");
    const row = U.el("div", "btn-row");
    const bStep = U.el("button", "btn primary", "step"); bStep.onclick = step;
    const bRun = U.el("button", "btn", "run 12"); bRun.onclick = () => { for (let i = 0; i < 12; i++) step(); };
    const bReset = U.el("button", "btn", "reset"); bReset.onclick = () => { st.x = 0.6; reset(); draw(); };
    [bStep, bRun, bReset].forEach((b) => { b.type = "button"; row.appendChild(b); });
    btnRow.appendChild(row); root.appendChild(btnRow);

    U.note(root, "On a quadratic, Newton reaches the minimum in one step from anywhere — which is exactly why it is useless as a general recipe: you do not have the Hessian, and fitting a paraboloid to a non-quadratic surface can send you uphill.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* ------------------------------------------------------------- landscape */

  M.widgets.landscape = function (root, cfg) {
    cfg = Object.assign({
      objective: "canyon", optimizers: ["sgd"], lr: 0.01, mu: 0.9,
      start: [2, 9], height: 430, steps: 500, scale: {}
    }, cfg);

    U.head(root, cfg.title || "The optimizer race", cfg.hint || "drag the start point · toggle methods");

    const stage = U.el("div", "w-stage");
    root.appendChild(stage);
    const canvas = U.canvas(stage, cfg.height);
    const legend = U.legend(root, []);
    const readout = U.readout(root);

    const st = {
      objId: cfg.objective,
      lr: cfg.lr,
      mu: cfg.mu,
      noise: cfg.noise || 0,
      batch: 1,
      angle: cfg.angle != null ? cfg.angle : null,
      cond: cfg.cond != null ? cfg.cond : 90,
      start: cfg.start.slice(),
      active: new Set(cfg.optimizers),
      running: false,
      runs: [],
      maxSteps: cfg.steps
    };
    let geom = null, raf = null, acc = 0;

    function obj() {
      const extra = {};
      if (cfg.condition) { extra.a = 2 * st.cond; extra.b = 2; }
      if (cfg.rotation) { extra.a = 2 * st.cond; extra.b = 2; extra.angle = st.angle; }
      if (st.objId === "rotated") extra.angle = st.angle != null ? st.angle : -0.55;
      return M.objective(st.objId, extra);
    }

    function reset(precompute) {
      st.running = false;
      cancelAnimationFrame(raf);
      st.runs = [...st.active].map((id) => {
        const scale = (cfg.scale && cfg.scale[id]) || 1;
        const run = M.makeTrajectory(obj(), id, st.start, {
          lr: st.lr * scale, mu: st.mu, maxSteps: st.maxSteps, tol: 1e-9,
          noise: st.noise, batch: st.batch
        });
        // Show a readable partial descent on first paint; pressing run continues it.
        if (precompute !== false) for (let i = 0; i < Math.min(80, st.maxSteps); i++) run.step();
        return run;
      });
      updateButtons();
      draw();
    }

    function ensureRuns() {
      // keep existing progress when toggling optimizers
      const ids = [...st.active];
      st.runs = ids.map((id) => {
        const found = st.runs.find((r) => r.id === id);
        if (found) return found;
        const scale = (cfg.scale && cfg.scale[id]) || 1;
        return M.makeTrajectory(obj(), id, st.start, {
          lr: st.lr * scale, mu: st.mu, maxSteps: st.maxSteps, tol: 1e-9, noise: st.noise, batch: st.batch
        });
      });
    }

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(cfg.height + 30, Math.max(300, pw * 0.58)));
      const o = obj();
      const view = M.VIEWS[st.objId] || { x: [0, 7], y: [3, 10] };
      const localView = cfg.zoom && view.x[1] - view.x[0] < 8 ? view : view;
      geom = M.drawContours(canvas, o, localView, { pad: 10 });
      ctx.save();
      // start marker
      ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(geom.sx(st.start[0]), geom.sy(st.start[1]), 4, 0, Math.PI * 2); ctx.stroke();
      U.axisLabel(ctx, "start", geom.sx(st.start[0]) + 7, geom.sy(st.start[1]) - 7, "rgba(255,255,255,.55)");

      st.runs.forEach((run) => {
        M.drawPath(ctx, run.path, geom.sx, geom.sy, run.color, { width: 1.6, alpha: 0.95 });
        const last = run.path[run.path.length - 1];
        M.dot(ctx, last, geom.sx, geom.sy, run.color, 3.2);
      });
      if (o.min) {
        const mx = geom.sx(o.min[0]), my = geom.sy(o.min[1]);
        if (mx > 0 && mx < w && my > 0 && my < h) {
          ctx.strokeStyle = "rgba(99,227,195,.9)";
          ctx.beginPath(); ctx.moveTo(mx - 6, my); ctx.lineTo(mx + 6, my); ctx.moveTo(mx, my - 6); ctx.lineTo(mx, my + 6); ctx.stroke();
          U.axisLabel(ctx, "minimum", mx + 8, my + 12, "rgba(99,227,195,.8)");
        }
      }
      // condition-number annotation
      if (cfg.condition || cfg.rotation) {
        U.axisLabel(ctx, `κ = ${U.fmt(st.cond, 0)} : 1`, 14, 18, "rgba(242,178,92,.75)");
      }
      if (st.noise > 0) U.axisLabel(ctx, "noisy gradients", 14, 32, "rgba(255,125,107,.8)");
      ctx.restore();
      updateReadout();
    }

    function updateReadout() {
      readout.set(st.runs.map((run) => {
        const loss = run.losses[run.losses.length - 1];
        const status = run.diverged ? '<b class="bad">diverged</b>' : run.done ? '<b class="ok">converged</b>' : `${run.steps} steps`;
        return `<span><b style="color:${run.color}">${run.name}</b> · loss ${U.fmt(loss, 4)} · ${status}</span>`;
      }).join("") + `<span class="tiny">lr ${U.fmt(st.lr, 4)}${Object.keys(cfg.scale || {}).length ? " (scaled per method)" : ""}</span>`);
      legend.innerHTML = "";
      st.runs.forEach((run) => {
        const s = U.el("span");
        s.innerHTML = `<i style="background:${run.color}"></i>${run.name}`;
        legend.appendChild(s);
      });
    }

    function frame() {
      if (!st.running) return;
      let any = false;
      for (let i = 0; i < 2; i++) {
        st.runs.forEach((run) => { if (!run.done) { run.step(); any = true; } });
      }
      draw();
      if (any) raf = requestAnimationFrame(frame);
      else { st.running = false; updateButtons(); }
    }

    function toggleRun(force) {
      const target = force != null ? force : !st.running;
      if (target) {
        if (st.runs.every((r) => r.done)) reset(false);
        st.running = true;
        raf = requestAnimationFrame(frame);
      } else {
        st.running = false;
        cancelAnimationFrame(raf);
      }
      updateButtons();
    }

    function updateButtons() {
      if (btnRun) {
        btnRun.textContent = st.running ? "pause" : "run";
        btnRun.classList.toggle("primary", !st.running);
      }
    }

    canvas.addEventListener("pointerdown", (e) => {
      if (!cfg.draggable) return;
      const rct = canvas.getBoundingClientRect();
      const view = M.VIEWS[st.objId];
      const x = view.x[0] + ((e.clientX - rct.left - 10) / (rct.width - 20)) * (view.x[1] - view.x[0]);
      const y = view.y[1] - ((e.clientY - rct.top - 10) / (rct.height - 20)) * (view.y[1] - view.y[0]);
      st.start = [x, y];
      reset();
    });

    // controls
    const spec = [];
    if (cfg.objectiveSelect) {
      spec.push({
        type: "select", key: "objId", label: "Objective", value: st.objId,
        options: [
          { label: "sphere", value: "sphere" }, { label: "canyon (90:1)", value: "canyon" },
          { label: "rotated canyon", value: "rotated" }, { label: "tilted valley", value: "tilted" },
          { label: "saddle", value: "saddle" }, { label: "Rosenbrock", value: "rosenbrock" }
        ]
      });
    }
    spec.push({ type: "log", key: "lr", label: "learning rate", min: 0.0005, max: 0.5, value: st.lr, round: false });
    if (cfg.momentumCtrl !== false) spec.push({ type: "range", key: "mu", label: "momentum μ", min: 0, max: 0.99, step: 0.01, value: st.mu, digits: 2 });
    if (cfg.condition) spec.push({ type: "log", key: "cond", label: "condition number κ", min: 1, max: 300, value: st.cond, round: true });
    if (cfg.rotation) spec.push({ type: "range", key: "angle", label: "eigenvector angle", min: -1.5, max: 1.5, step: 0.02, value: st.angle != null ? st.angle : -0.55, fmt: (v) => (v * 180 / Math.PI).toFixed(0) + "°" });
    if (cfg.noiseCtrl) spec.push({ type: "range", key: "noise", label: "gradient noise σ", min: 0, max: 2, step: 0.02, value: st.noise, digits: 2 });
    if (cfg.batchCtrl) spec.push({ type: "range", key: "batch", label: "batch size B", min: 1, max: 256, step: 1, value: st.batch, digits: 0 });

    const ctrls = U.controls(root, spec, (k, v) => {
      if (k === "lr") st.lr = v;
      if (k === "mu") st.mu = v;
      if (k === "cond") st.cond = v;
      if (k === "angle") st.angle = v;
      if (k === "noise") st.noise = v;
      if (k === "batch") st.batch = v;
      if (k === "objId") { st.objId = v; st.start = (M.VIEWS[v] || M.VIEWS.canyon).x.map((_, i) => i ? 9 : 2); }
      reset();
    });
    // optimizer toggles
    const foot = U.el("div", "w-foot");
    const row = U.el("div", "btn-row");
    const optBtns = {};
    (cfg.choices || M.OPT_LIST.filter((id) => id !== "newton")).forEach((id) => {
      const b = U.el("button", "btn" + (st.active.has(id) ? " on" : ""), M.optimizers[id].name);
      b.type = "button";
      b.onclick = () => {
        if (st.active.has(id)) { if (st.active.size > 1) st.active.delete(id); }
        else st.active.add(id);
        b.classList.toggle("on", st.active.has(id));
        ensureRuns();
        draw();
      };
      optBtns[id] = b;
      row.appendChild(b);
    });
    const sep = U.el("span", null, ""); sep.style.width = "8px";
    row.appendChild(sep);
    const btnRun = U.el("button", "btn primary", "run");
    btnRun.type = "button"; btnRun.onclick = () => toggleRun();
    const btnStep = U.el("button", "btn", "step"); btnStep.type = "button";
    btnStep.onclick = () => { st.runs.forEach((r) => { if (!r.done) r.step(); }); draw(); };
    const btnReset = U.el("button", "btn", "reset"); btnReset.type = "button";
    btnReset.onclick = () => reset(false);
    row.appendChild(btnRun); row.appendChild(btnStep); row.appendChild(btnReset);
    foot.appendChild(row);
    root.appendChild(foot);

    U.note(root, cfg.note || "Paths are integrated from the objective's exact gradient. Notice the scale: the canyon forces a learning rate so small that progress along the valley floor is glacial — the oscillation problem is really a step-size problem.");
    reset();
    U.debounceResize(canvas, draw);
    window.addEventListener("resize", draw);
    return { reset };
  };
})(window.ML4CV);
