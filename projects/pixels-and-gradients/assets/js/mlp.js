/* ==========================================================================
   mlp.js — live A/B training of a tiny MLP in the browser.
   Same initialisation, same mini-batches, different optimizers.
   ========================================================================== */
(function (M) {
  "use strict";
  const U = M.ui;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function makeData(kind, n, seed) {
    const rnd = mulberry32(seed);
    const pts = [];
    const gauss = () => {
      let u = 0, v = 0;
      while (!u) u = rnd();
      while (!v) v = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    if (kind === "moons") {
      for (let i = 0; i < n; i++) {
        const c = i % 2;
        const a = rnd() * Math.PI;
        let x = Math.cos(a) * 0.85, y = Math.sin(a) * 0.85 - 0.18;
        if (c === 0) { x = Math.cos(a) * 0.85 - 0.35; y = Math.sin(a) * 0.85 - 0.12; }
        else { x = Math.cos(a + Math.PI) * 0.85 + 0.35; y = Math.sin(a + Math.PI) * 0.85 + 0.12; }
        pts.push({ x: x + gauss() * 0.075, y: y + gauss() * 0.075, y0: c });
      }
    } else if (kind === "circles") {
      for (let i = 0; i < n; i++) {
        const c = i % 2;
        const a = rnd() * Math.PI * 2;
        const r = c === 0 ? 0.35 + gauss() * 0.06 : 0.9 + gauss() * 0.06;
        pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, y0: c });
      }
    } else if (kind === "xor") {
      for (let i = 0; i < n; i++) {
        const x = rnd() * 2 - 1, y = rnd() * 2 - 1;
        const c = (x > 0) !== (y > 0) ? 1 : 0;
        pts.push({ x, y, y0: c });
      }
    } else {
      for (let i = 0; i < n; i++) {
        const c = i % 2;
        const t = (i / n) * 2.2;
        const r = 0.15 + t * 0.34;
        const a = t * 3.4 + (c ? Math.PI : 0);
        pts.push({ x: Math.cos(a) * r + gauss() * 0.05, y: Math.sin(a) * r + gauss() * 0.05, y0: c });
      }
    }
    return pts;
  }

  const OPTIONS = [
    { label: "SGD", value: "sgd" }, { label: "Momentum", value: "momentum" },
    { label: "Nesterov", value: "nesterov" }, { label: "Adam", value: "adam" },
    { label: "AdamW", value: "adamw" }
  ];
  const DEFAULT_LR = { sgd: 0.6, momentum: 0.25, nesterov: 0.25, adam: 0.03, adamw: 0.03 };

  class Net {
    constructor(h, seed) {
      this.h = h;
      this.n = 2 * h + h + h * h + h + h + 1;
      this.theta = new Float64Array(this.n);
      this.grad = new Float64Array(this.n);
      const rnd = mulberry32(seed);
      for (let i = 0; i < this.n; i++) this.theta[i] = (rnd() * 2 - 1) * 0.7;
      this.state = null;
    }
    forward(x, y) {
      const h = this.h, t = this.theta;
      const o1 = 0, ob1 = 2 * h, o2 = ob1 + h, ob2 = o2 + h * h, o3 = ob2 + h, ob3 = o3 + h;
      const h1 = new Float64Array(h), h2 = new Float64Array(h);
      for (let i = 0; i < h; i++) h1[i] = Math.tanh(t[o1 + 2 * i] * x + t[o1 + 2 * i + 1] * y + t[ob1 + i]);
      for (let j = 0; j < h; j++) {
        let s = 0;
        for (let i = 0; i < h; i++) s += t[o2 + j * h + i] * h1[i];
        h2[j] = Math.tanh(s + t[ob2 + j]);
      }
      let logit = t[ob3];
      for (let j = 0; j < h; j++) logit += t[o3 + j] * h2[j];
      return { h1, h2, p: 1 / (1 + Math.exp(-logit)), logit };
    }
    predict(x, y) { return this.forward(x, y).p; }
    backward(x, y, label, scale) {
      const h = this.h, t = this.theta, g = this.grad;
      const o1 = 0, ob1 = 2 * h, o2 = ob1 + h, ob2 = o2 + h * h, o3 = ob2 + h, ob3 = o3 + h;
      const { h1, h2, p } = this.forward(x, y);
      const dlogit = (p - label) * scale;
      g[ob3] += dlogit;
      for (let j = 0; j < h; j++) g[o3 + j] += dlogit * h2[j];
      const dh2 = new Float64Array(h);
      for (let j = 0; j < h; j++) {
        dh2[j] = dlogit * t[o3 + j] * (1 - h2[j] * h2[j]);
        g[ob2 + j] += dh2[j];
        for (let i = 0; i < h; i++) g[o2 + j * h + i] += dh2[j] * h1[i];
      }
      for (let i = 0; i < h; i++) {
        let s = 0;
        for (let j = 0; j < h; j++) s += t[o2 + j * h + i] * dh2[j];
        const dh1 = s * (1 - h1[i] * h1[i]);
        g[ob1 + i] += dh1;
        g[o1 + 2 * i] += dh1 * x;
        g[o1 + 2 * i + 1] += dh1 * y;
      }
    }
    zeroGrad() { this.grad.fill(0); }
    loss(pts) {
      let s = 0;
      for (const p of pts) {
        const q = Math.min(1 - 1e-7, Math.max(1e-7, this.predict(p.x, p.y)));
        s += -(p.y0 * Math.log(q) + (1 - p.y0) * Math.log(1 - q));
      }
      return s / pts.length;
    }
    accuracy(pts) {
      let ok = 0;
      for (const p of pts) if ((this.predict(p.x, p.y) > 0.5 ? 1 : 0) === p.y0) ok++;
      return ok / pts.length;
    }
  }

  function makeOpt(kind, n, wd) {
    const state = {
      kind, wd,
      v: new Float64Array(n), s: new Float64Array(n), m: new Float64Array(n), t: 0
    };
    return state;
  }

  function update(net, kind, st, lr) {
    const th = net.theta, g = net.grad, n = net.n;
    const b1 = 0.9, b2 = 0.999, eps = 1e-8;
    if (kind === "adam" || kind === "adamw") st.t++;
    for (let i = 0; i < n; i++) {
      if (kind === "sgd") {
        th[i] -= lr * (g[i] + st.wd * th[i]);
      } else if (kind === "momentum") {
        st.v[i] = 0.9 * st.v[i] + g[i];
        th[i] -= lr * st.v[i];
        th[i] -= lr * st.wd * th[i];
      } else if (kind === "nesterov") {
        const prev = st.v[i];
        st.v[i] = 0.9 * st.v[i] + g[i];
        th[i] -= lr * (g[i] + 0.9 * st.v[i]);
        th[i] -= lr * st.wd * th[i];
      } else {
        st.m[i] = b1 * st.m[i] + (1 - b1) * g[i];
        st.s[i] = b2 * st.s[i] + (1 - b2) * g[i] * g[i];
        const mh = st.m[i] / (1 - Math.pow(b1, st.t));
        const vh = st.s[i] / (1 - Math.pow(b2, st.t));
        if (kind === "adamw") th[i] -= lr * st.wd * th[i];
        th[i] -= lr * mh / (Math.sqrt(vh) + eps);
      }
    }
  }

  M.widgets.mlp = function (root, cfg) {
    cfg = cfg || {};
    U.head(root, cfg.title || "Train two networks, side by side",
      cfg.hint || "same seed · same batches · different optimizer");
    const stage = U.el("div", "w-stage");
    root.appendChild(stage);
    const canvas = U.canvas(stage, 470);
    const readout = U.readout(root);

    const st = {
      data: "moons", seed: 7, n: 240,
      a: "adam", b: "sgd", lrA: DEFAULT_LR.adam, lrB: DEFAULT_LR.sgd,
      batch: 64, wd: 0, running: false, step: 0, speed: 3
    };
    let A, B, optA, optB, pts, histA = [], histB = [], lastDraw = 0, raf = null;

    function reset() {
      st.running = false;
      cancelAnimationFrame(raf);
      pts = makeData(st.data, st.n, 11);
      A = new Net(14, 3);
      B = new Net(14, 3);
      optA = makeOpt(st.a, A.n, st.wd);
      optB = makeOpt(st.b, B.n, st.wd);
      st.step = 0;
      histA = [[0, A.loss(pts)]]; histB = [[0, B.loss(pts)]];
      draw();
    }

    function trainStep() {
      const bs = Math.min(st.batch, pts.length);
      const idx = new Int32Array(bs);
      for (let i = 0; i < bs; i++) idx[i] = Math.floor(Math.random() * pts.length);
      [A, B].forEach((net) => {
        net.zeroGrad();
        for (let i = 0; i < bs; i++) {
          const p = pts[idx[i]];
          net.backward(p.x, p.y, p.y0, 1 / bs);
        }
      });
      update(A, st.a, optA, st.lrA);
      update(B, st.b, optB, st.lrB);
      st.step++;
      if (st.step % 2 === 0) {
        histA.push([st.step, A.loss(pts)]);
        histB.push([st.step, B.loss(pts)]);
        if (histA.length > 900) { histA.shift(); histB.shift(); }
      }
    }

    function drawPanel(ctx, x, y, w, h, net, optName, lr, color, hist) {
      const rnd = -1.25, rmax = 1.25;
      const sx = (v) => x + (v - rnd) / (rmax - rnd) * w;
      const sy = (v) => y + h - (v - rnd) / (rmax - rnd) * h;
      // decision field
      const gw = 46, gh = 36;
      const off = document.createElement("canvas");
      off.width = gw; off.height = gh;
      const octx = off.getContext("2d");
      const img = octx.createImageData(gw, gh);
      for (let j = 0; j < gh; j++) {
        const wy = rmax - (j + 0.5) / gh * (rmax - rnd);
        for (let i = 0; i < gw; i++) {
          const wx = rnd + (i + 0.5) / gw * (rmax - rnd);
          const p = net.predict(wx, wy);
          const k = (j * gw + i) * 4;
          // class 0 = amber, class 1 = mint
          img.data[k] = Math.round(242 * (1 - p) + 60 * p);
          img.data[k + 1] = Math.round(178 * (1 - p) + 210 * p);
          img.data[k + 2] = Math.round(92 * (1 - p) + 170 * p);
          img.data[k + 3] = 58;
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, x, y, w, h);
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      pts.forEach((p) => {
        ctx.beginPath();
        ctx.arc(sx(p.x), sy(p.y), 2.2, 0, Math.PI * 2);
        ctx.fillStyle = p.y0 ? "#63e3c3" : "#f2b25c";
        ctx.fill();
        ctx.strokeStyle = "rgba(8,10,15,.65)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      });
      ctx.restore();

      ctx.fillStyle = color;
      ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText(`${optName.toUpperCase()} · lr ${lr}`, x + 7, y - 8);
      ctx.fillStyle = "rgba(223,229,236,.55)";
      ctx.textAlign = "right";
      ctx.fillText(`loss ${net.loss(pts).toFixed(3)} · acc ${(net.accuracy(pts) * 100).toFixed(0)}%`, x + w - 7, y - 8);
      ctx.textAlign = "left";
    }

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(520, Math.max(380, pw * 0.62)));
      ctx.clearRect(0, 0, w, h);
      const gap = 16;
      const pw2 = (w - gap) / 2;
      const top = 26;
      const ph = Math.min(pw2 * 0.82, h * 0.58);
      drawPanel(ctx, 0, top, pw2, ph, A, st.a, st.lrA, "#f2b25c", histA);
      drawPanel(ctx, pw2 + gap, top, pw2, ph, B, st.b, st.lrB, "#63e3c3", histB);

      // loss chart
      const cy = top + ph + 34;
      const ch = h - cy - 20;
      const box = { x: 46, y: cy, w: w - 58, h: ch };
      const maxStep = Math.max(10, st.step);
      const g = U.plot(ctx, box, [0, maxStep], [0.02, 0.8], {
        nx: 5, ny: 0, grid: false, xfmt: (v) => Math.round(v)
      });
      const sy = (v) => box.y + box.h - (Math.log10(Math.max(0.02, Math.min(0.8, v))) - Math.log10(0.02)) / (Math.log10(0.8) - Math.log10(0.02)) * box.h;
      [0.02, 0.05, 0.1, 0.2, 0.4, 0.8].forEach((v) => {
        const yy = sy(v);
        ctx.strokeStyle = "rgba(255,255,255,.05)";
        ctx.beginPath(); ctx.moveTo(box.x, yy); ctx.lineTo(box.x + box.w, yy); ctx.stroke();
        ctx.fillStyle = "rgba(223,229,236,.35)";
        ctx.font = "8.5px JetBrains Mono, monospace";
        ctx.fillText(v.toFixed(2), box.x + 3, yy - 3);
      });
      U.line(ctx, histA, g.sx, sy, "#f2b25c", 1.4);
      U.line(ctx, histB, g.sx, sy, "#63e3c3", 1.4);
      U.axisLabel(ctx, "training loss (log)", box.x + 4, box.y - 9, "rgba(223,229,236,.4)");
      U.axisLabel(ctx, "optimizer steps", box.x + box.w - 74, box.y + box.h + 26, "rgba(223,229,236,.4)");

      readout.set(
        `<span>A · ${st.a} · loss <b>${A.loss(pts).toFixed(3)}</b> · acc <b>${(A.accuracy(pts) * 100).toFixed(0)}%</b></span>` +
        `<span>B · ${st.b} · loss <b>${B.loss(pts).toFixed(3)}</b> · acc <b>${(B.accuracy(pts) * 100).toFixed(0)}%</b></span>` +
        `<span>step <b>${st.step}</b> · batch <b>${st.batch}</b> · ${A.n} parameters</span>`
      );
    }

    function loop(t) {
      if (!st.running) return;
      if (t - lastDraw > 42) {
        for (let i = 0; i < st.speed; i++) trainStep();
        draw();
        lastDraw = t;
      }
      raf = requestAnimationFrame(loop);
    }

    function toggle(force) {
      const target = force != null ? force : !st.running;
      if (target) {
        st.running = true;
        lastDraw = 0;
        raf = requestAnimationFrame(loop);
      } else {
        st.running = false;
        cancelAnimationFrame(raf);
      }
      btnRun.textContent = st.running ? "pause" : "run";
      btnRun.classList.toggle("primary", !st.running);
    }

    const head = U.el("div", "w-controls");
    root.insertBefore(head, root.querySelector(".w-stage"));
    const c1 = U.el("div", "ctrl");
    c1.appendChild(U.el("div", "ctrl-label", "<span>Dataset</span>"));
    const ds = U.el("select");
    [["moons", "two moons"], ["circles", "concentric"], ["xor", "XOR"], ["spiral", "spiral"]].forEach(([v, l]) => {
      const o = U.el("option", null, l); o.value = v; if (v === st.data) o.selected = true; ds.appendChild(o);
    });
    c1.appendChild(ds); head.appendChild(c1);

    const ca = U.el("div", "ctrl"); ca.appendChild(U.el("div", "ctrl-label", "<span>A · optimizer</span>"));
    const selA = U.el("select"); OPTIONS.forEach((o) => { const e = U.el("option", null, o.label); e.value = o.value; if (o.value === st.a) e.selected = true; selA.appendChild(e); });
    ca.appendChild(selA); head.appendChild(ca);

    const cb = U.el("div", "ctrl"); cb.appendChild(U.el("div", "ctrl-label", "<span>B · optimizer</span>"));
    const selB = U.el("select"); OPTIONS.forEach((o) => { const e = U.el("option", null, o.label); e.value = o.value; if (o.value === st.b) e.selected = true; selB.appendChild(e); });
    cb.appendChild(selB); head.appendChild(cb);

    function slider(parent, label, min, max, val, step, fmt, cb) {
      const c = U.el("div", "ctrl");
      const l = U.el("div", "ctrl-label");
      l.appendChild(U.el("span", null, label));
      const out = U.el("span", "ctrl-val", fmt(val));
      l.appendChild(out); c.appendChild(l);
      const inp = document.createElement("input");
      inp.type = "range"; inp.min = min; inp.max = max; inp.step = step; inp.value = val;
      c.appendChild(inp); parent.appendChild(c);
      inp.addEventListener("input", () => { const v = parseFloat(inp.value); out.textContent = fmt(v); cb(v); });
      return { inp, set(v) { inp.value = v; out.textContent = fmt(v); } };
    }

    head.style.gridTemplateColumns = "repeat(auto-fit, minmax(130px, 1fr))";
    const lrA = slider(head, "A · learning rate", 0.001, 1, st.lrA, 0.001, (v) => U.fmt(v, 3), (v) => { st.lrA = v; if (!st.running) draw(); });
    const lrB = slider(head, "B · learning rate", 0.001, 1, st.lrB, 0.001, (v) => U.fmt(v, 3), (v) => { st.lrB = v; if (!st.running) draw(); });
    slider(head, "batch size", 8, 240, st.batch, 8, (v) => v.toFixed(0), (v) => { st.batch = v; });
    slider(head, "weight decay", 0, 0.05, 0, 0.001, (v) => v.toFixed(3), (v) => { st.wd = v; if (optA) optA.wd = v; if (optB) optB.wd = v; });

    ds.onchange = () => { st.data = ds.value; reset(); };
    selA.onchange = () => {
      st.a = selA.value; st.lrA = DEFAULT_LR[st.a]; lrA.set(st.lrA);
      if (optA) optA = makeOpt(st.a, A.n, st.wd); reset();
    };
    selB.onchange = () => {
      st.b = selB.value; st.lrB = DEFAULT_LR[st.b]; lrB.set(st.lrB);
      if (optB) optB = makeOpt(st.b, B.n, st.wd); reset();
    };

    const foot = U.el("div", "w-foot");
    const row = U.el("div", "btn-row");
    const btnRun = U.el("button", "btn primary", "run"); btnRun.type = "button";
    btnRun.onclick = () => toggle();
    const btnStep = U.el("button", "btn", "step ×10"); btnStep.type = "button";
    btnStep.onclick = () => { for (let i = 0; i < 10; i++) trainStep(); draw(); };
    const btnReset = U.el("button", "btn", "reset"); btnReset.type = "button";
    btnReset.onclick = () => reset();
    row.appendChild(btnRun); row.appendChild(btnStep); row.appendChild(btnReset);
    const speed = U.el("div", "btn-row");
    [1, 3, 8].forEach((s) => {
      const b = U.el("button", "btn" + (s === st.speed ? " on" : ""), `${s}× steps/frame`);
      b.type = "button";
      b.onclick = () => { st.speed = s; [...speed.children].forEach((c) => c.classList.toggle("on", c === b)); };
      speed.appendChild(b);
    });
    foot.appendChild(row); foot.appendChild(speed); root.appendChild(foot);

    U.note(root, "A = 14×14 tanh MLP, binary cross-entropy, 240 points. Both networks start from identical weights and see identical mini-batches. Watch how SGD needs a large learning rate to move at all, Adam moves in confident uniform steps, and momentum overshoots before settling. Change the data to XOR to see what a 2-layer network can and cannot separate.");
    U.debounceResize(canvas, () => { draw(); });
    window.addEventListener("resize", draw);
    reset();
  };
})(window.ML4CV);
