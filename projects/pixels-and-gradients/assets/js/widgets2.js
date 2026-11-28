/* ==========================================================================
   widgets2.js — adaptive methods, schedules, budgets, atlas, geometry.
   ========================================================================== */
(function (M) {
  "use strict";
  const U = M.ui;

  /* ------------------------------------------------------- Adam bias correction */

  M.widgets.adam = function (root, cfg) {
    U.head(root, cfg.title || "Bias correction, in one picture", cfg.hint || "constant gradient g = 1");
    const { canvas } = U.stage(root, 340);
    const r = U.readout(root);
    const st = Object.assign({ b1: 0.9, b2: 0.999, correction: true, steps: 14 }, cfg);
    let geom;

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(370, Math.max(280, pw * 0.46)));
      ctx.clearRect(0, 0, w, h);
      const box = { x: 52, y: 34, w: w - 78, h: h - 94 };
      geom = U.plot(ctx, box, [0, st.steps + 0.6], [0, 1.12], {
        nx: st.steps, ny: 4, xfmt: (v) => Math.round(v), yfmt: (v) => v.toFixed(1)
      });
      const m = [], v = [];
      let mt = 0, vt = 0;
      for (let t = 1; t <= st.steps; t++) {
        mt = st.b1 * mt + (1 - st.b1) * 1;
        vt = st.b2 * vt + (1 - st.b2) * 1;
        m.push(mt); v.push(vt);
      }
      const bw = box.w / (st.steps + 0.6) * 0.56;
      for (let t = 0; t < st.steps; t++) {
        const x = t + 1;
        const raw = m[t];
        const corr = raw / (1 - Math.pow(st.b1, t + 1));
        // raw bar
        ctx.fillStyle = "rgba(242,178,92,.35)";
        const y0 = geom.sy(0);
        ctx.fillRect(geom.sx(x) - bw / 2, geom.sy(raw), bw, y0 - geom.sy(raw));
        // corrected bar
        const val = st.correction ? corr : raw;
        ctx.fillStyle = st.correction ? "#63e3c3" : "#ff7d6b";
        ctx.fillRect(geom.sx(x) - bw / 2, geom.sy(val), bw, y0 - geom.sy(val));
        if (t < 5) {
          ctx.fillStyle = "rgba(223,229,236,.45)";
          ctx.font = "8.5px JetBrains Mono, monospace";
          ctx.fillText(U.fmt(val, 2), geom.sx(x) - 9, geom.sy(val) - 5);
        }
      }
      ctx.strokeStyle = "rgba(99,227,195,.5)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(box.x, geom.sy(1)); ctx.lineTo(box.x + box.w, geom.sy(1)); ctx.stroke();
      ctx.setLineDash([]);
      U.axisLabel(ctx, "m̂ (corrected)", box.x + 6, geom.sy(1) - 6, "rgba(99,227,195,.8)");
      U.axisLabel(ctx, "m (raw EMA)", box.x + 6, geom.sy(0.1) - 6, "rgba(242,178,92,.8)");
      U.axisLabel(ctx, "step t", box.x + box.w - 30, box.y + box.h + 26, "rgba(223,229,236,.45)");
      U.axisLabel(ctx, "EMA of a constant gradient of 1.0", box.x, box.y - 12, "rgba(242,178,92,.8)");

      const ratio = 1 / (1 - Math.pow(st.b1, 1));
      r.set(
        `<span>β₁ <b>${st.b1.toFixed(3)}</b></span>` +
        `<span>β₂ <b>${st.b2.toFixed(3)}</b></span>` +
        `<span>first step: raw <b>${(1 - st.b1).toFixed(3)}</b> vs corrected <b>1.000</b></span>` +
        `<span>step-size inflation <b class="ok">${ratio.toFixed(1)}×</b></span>` +
        `<span>correction <b>${st.correction ? "on" : "off"}</b></span>`
      );
    }

    U.controls(root, [
      { type: "range", key: "b1", label: "β₁ (first moment)", min: 0, max: 0.99, step: 0.005, value: st.b1, digits: 3 },
      { type: "range", key: "b2", label: "β₂ (second moment)", min: 0.5, max: 0.9999, step: 0.0005, value: st.b2, digits: 4 },
      { type: "buttons", key: "correction", label: "Bias correction", value: "on", options: [{ label: "On", value: "on" }, { label: "Off", value: "off" }] }
    ], (k, v) => {
      if (k === "correction") st.correction = v === "on";
      else st[k] = v;
      draw();
    });

    U.note(root, "Adam starts its moments at zero, so the first raw estimate is (1−β₁)g, not g. Dividing by 1−β₁ᵗ removes the initialisation bias exactly. Turn correction off to see the first steps become 10× too small at β₁=0.9 — a real effect when warmup is short or the model is trained for very few steps.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* --------------------------------------------------------- per-coordinate lr */

  M.widgets.adapt = function (root, cfg) {
    U.head(root, cfg.title || "One learning rate per parameter, learned from history", cfg.hint || "effective step size |Δθ| / |g|");
    const { canvas } = U.stage(root, 400);
    const r = U.readout(root);
    const st = Object.assign({ ratio: 100, b2: 0.999, lr: 0.1, steps: 80, methods: ["adagrad", "rmsprop", "adam"] }, cfg);
    const COL = { adagrad: "#82aaff", rmsprop: "#ff9ecd", adam: "#ff7d6b" };

    function simulate(method, a, steps, lr, b2) {
      let th = 1, s = 0, m = 0, v = 0;
      const out = [];
      for (let t = 1; t <= steps; t++) {
        const g = a * th;
        let step;
        if (method === "adagrad") {
          s += g * g;
          step = lr * g / (Math.sqrt(s) + 1e-8);
        } else if (method === "rmsprop") {
          s = b2 * s + (1 - b2) * g * g;
          step = lr * g / (Math.sqrt(s) + 1e-8);
        } else {
          m = 0.9 * m + 0.1 * g;
          v = b2 * v + (1 - b2) * g * g;
          const mh = m / (1 - Math.pow(0.9, t));
          const vh = v / (1 - Math.pow(b2, t));
          step = lr * mh / (Math.sqrt(vh) + 1e-8);
        }
        th -= step;
        out.push(Math.abs(step) / Math.max(1e-12, Math.abs(g)));
      }
      return out;
    }

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(430, Math.max(330, pw * 0.5)));
      ctx.clearRect(0, 0, w, h);
      const gap = 34, panW = (w - 94 - gap) / 2;
      const panels = [
        { title: "coordinate 1 · curvature a = κ", a: st.ratio, x: 56 },
        { title: "coordinate 2 · curvature a = 1", a: 1, x: 56 + panW + gap }
      ];
      panels.forEach((p) => {
        const box = { x: p.x, y: 42, w: panW, h: h - 108 };
        const g = U.plot(ctx, box, [1, st.steps], [0.002, 12], {
          nx: 4, ny: 0, grid: false, xfmt: (v) => Math.round(v)
        });
        // log y mapping manually
        const sy = (val) => box.y + box.h - (Math.log10(Math.max(0.002, Math.min(12, val))) - Math.log10(0.002)) / (Math.log10(12) - Math.log10(0.002)) * box.h;
        [0.003, 0.01, 0.03, 0.1, 0.3, 1, 3, 10].forEach((v) => {
          const yy = sy(v);
          ctx.strokeStyle = "rgba(255,255,255,.05)";
          ctx.beginPath(); ctx.moveTo(box.x, yy); ctx.lineTo(box.x + box.w, yy); ctx.stroke();
          ctx.fillStyle = "rgba(223,229,236,.35)";
          ctx.font = "8.5px JetBrains Mono, monospace";
          ctx.fillText(v >= 1 ? String(v) : v.toFixed(3), box.x + 3, yy - 3);
        });
        st.methods.forEach((method) => {
          const seq = simulate(method, p.a, st.steps, st.lr, st.b2);
          const pts = seq.map((v, i) => [i + 1, v]);
          U.line(ctx, pts, g.sx, sy, COL[method], 1.5);
        });
        U.axisLabel(ctx, p.title, box.x, box.y - 12, "rgba(242,178,92,.8)");
        U.axisLabel(ctx, "effective lr", box.x + 4, box.y + box.h + 30, "rgba(223,229,236,.35)");
      });
      U.axisLabel(ctx, "steps", w - 58, h - 12, "rgba(223,229,236,.4)");
      const finals = {};
      st.methods.forEach((method) => {
        const seq = simulate(method, st.ratio, st.steps, st.lr, st.b2);
        finals[method] = seq[seq.length - 1];
      });
      r.set(
        st.methods.map((m) => `<span><b style="color:${COL[m]}">${m}</b> high-curv. <b>${finals[m].toExponential(1)}</b></span>`).join("") +
        `<span>ratio <b>${st.ratio}:1</b></span>`
      );
    }

    U.controls(root, [
      { type: "log", key: "ratio", label: "curvature ratio", min: 2, max: 500, value: st.ratio, round: true },
      { type: "range", key: "b2", label: "β₂ (RMS/Adam)", min: 0.8, max: 0.9999, step: 0.0005, value: st.b2, digits: 4 },
      { type: "log", key: "lr", label: "base lr", min: 0.001, max: 1, value: st.lr },
      { type: "buttons", key: "methods", label: "Methods", value: "all", options: [{ label: "All", value: "all" }, { label: "AdaGrad", value: "adagrad" }, { label: "RMSProp", value: "rmsprop" }, { label: "Adam", value: "adam" }] }
    ], (k, v) => {
      if (k === "methods") st.methods = v === "all" ? ["adagrad", "rmsprop", "adam"] : [v];
      else st[k] = v;
      draw();
    });

    U.note(root, "The high-curvature coordinate receives a much smaller effective step under every adaptive method, so a single global learning rate can work across badly scaled parameters. AdaGrad's denominator only grows, so its steps shrink monotonically — early stopping becomes built in, whether you wanted it or not. RMSProp and Adam replace the sum with an exponential average and stay responsive.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* ---------------------------------------------------------- weight decay */

  M.widgets.wd = function (root, cfg) {
    U.head(root, cfg.title || "L2 is not weight decay (in Adam)", cfg.hint || "one parameter, task optimum at θ = 2");
    const { canvas } = U.stage(root, 340);
    const r = U.readout(root);
    const st = Object.assign({ wd: 0.1, lr: 0.05, steps: 200 }, cfg);
    let geom;

    function run(mode) {
      let th = 0, m = 0, v = 0;
      const out = [];
      const a = 1.0;
      for (let t = 1; t <= st.steps; t++) {
        const gTask = a * (th - 2);
        let g = gTask;
        if (mode === "l2") g = gTask + st.wd * th;
        m = 0.9 * m + 0.1 * g;
        v = 0.999 * v + 0.001 * g * g;
        const mh = m / (1 - Math.pow(0.9, t));
        const vh = v / (1 - Math.pow(0.999, t));
        th -= st.lr * mh / (Math.sqrt(vh) + 1e-8);
        if (mode === "decoupled") th -= st.lr * st.wd * th;
        out.push([t, th]);
      }
      return out;
    }

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(380, Math.max(280, pw * 0.46)));
      ctx.clearRect(0, 0, w, h);
      geom = U.plot(ctx, { x: 56, y: 30, w: w - 80, h: h - 82 }, [0, st.steps], [-0.2, 2.4], {
        nx: 4, ny: 4, xfmt: (v) => Math.round(v), yfmt: (v) => v.toFixed(1)
      });
      const plain = run("none"), l2 = run("l2"), dec = run("decoupled");
      U.line(ctx, plain, geom.sx, geom.sy, "rgba(223,229,236,.4)", 1.6, [4, 4]);
      U.line(ctx, l2, geom.sx, geom.sy, "#82aaff", 1.8);
      U.line(ctx, dec, geom.sx, geom.sy, "#63e3c3", 1.8);
      ctx.strokeStyle = "rgba(255,255,255,.12)";
      ctx.beginPath(); ctx.moveTo(geom.sx(0), geom.sy(2)); ctx.lineTo(geom.sx(st.steps), geom.sy(2)); ctx.stroke();
      U.axisLabel(ctx, "task optimum θ = 2", geom.sx(4), geom.sy(2) - 7, "rgba(223,229,236,.4)");
      U.axisLabel(ctx, "λ = " + st.wd.toFixed(3) + ", lr = " + st.lr.toFixed(3), 56, 18, "rgba(242,178,92,.8)");
      U.axisLabel(ctx, "parameter θ", w - 78, h - 12, "rgba(223,229,236,.4)");
      r.set(
        `<span>no reg. <b>${plain[plain.length - 1][1].toFixed(2)}</b></span>` +
        `<span style="color:#82aaff">Adam + L2 <b>${l2[l2.length - 1][1].toFixed(2)}</b></span>` +
        `<span style="color:#63e3c3">AdamW <b>${dec[dec.length - 1][1].toFixed(2)}</b></span>` +
        `<span>per-step decay <b>${(st.lr * st.wd).toExponential(1)}</b></span>`
      );
    }

    U.controls(root, [
      { type: "range", key: "wd", label: "weight decay λ", min: 0, max: 0.6, step: 0.005, value: st.wd, digits: 3 },
      { type: "range", key: "lr", label: "learning rate", min: 0.005, max: 0.3, step: 0.005, value: st.lr, digits: 3 }
    ], (k, v) => { st[k] = v; draw(); });
    U.note(root, "L2 adds λθ to the gradient before it enters Adam's moments, where it is then divided by √v̂ — a large-gradient parameter is decayed less, and the decay is entangled with the learning rate. AdamW subtracts lr·λθ directly from the parameter, so every parameter feels the same proportional pull. That is why AdamW is the default in modern vision and language training.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* -------------------------------------------------------------- schedules */

  M.widgets.schedule = function (root, cfg) {
    U.head(root, cfg.title || "Learning-rate schedules, and what warmup buys", cfg.hint || "fraction of peak lr");
    const { canvas } = U.stage(root, 330);
    const r = U.readout(root);
    const st = Object.assign({ shape: "cosine", warmup: 0.05, peak: 0.01, min: 0.02, total: 100 }, cfg);
    let geom;

    const SHAPES = {
      constant: { label: "constant", fn: () => 1 },
      step: { label: "step decay", fn: (p) => (p < 0.5 ? 1 : p < 0.75 ? 0.1 : 0.01) },
      cosine: { label: "cosine", fn: (p, min) => min + (1 - min) * 0.5 * (1 + Math.cos(Math.PI * p)) },
      linear: { label: "linear", fn: (p, min) => 1 - (1 - min) * p },
      onecycle: { label: "one-cycle", fn: (p, min) => (p < 0.3 ? 0.1 + 0.9 * p / 0.3 : min + (1 - min) * 0.5 * (1 + Math.cos(Math.PI * (p - 0.3) / 0.7))) },
      wsd: { label: "warmup–stable–decay", fn: (p, min) => (p < 0.7 ? 1 : min + (1 - min) * 0.5 * (1 + Math.cos(Math.PI * (p - 0.7) / 0.3))) }
    };

    function lrAt(step) {
      const total = st.total;
      const w = Math.max(0, Math.round(st.warmup * total));
      if (step < w) return st.peak * (step + 1) / Math.max(1, w);
      const p = Math.max(0, Math.min(1, (step - w) / Math.max(1, total - w)));
      return st.peak * SHAPES[st.shape].fn(p, st.min);
    }

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(370, Math.max(280, pw * 0.45)));
      ctx.clearRect(0, 0, w, h);
      const box = { x: 56, y: 28, w: w - 80, h: h - 78 };
      const maxLr = Math.max(st.peak, 0.001);
      geom = U.plot(ctx, box, [0, st.total], [0, maxLr * 1.15], {
        nx: 5, ny: 4, xfmt: (v) => Math.round(v), yfmt: (v) => U.fmt(v * 1000, 2) + "e-3"
      });
      const pts = [];
      for (let t = 0; t < st.total; t++) pts.push([t, lrAt(t)]);
      // area
      ctx.beginPath();
      ctx.moveTo(geom.sx(0), geom.sy(0));
      pts.forEach((p) => ctx.lineTo(geom.sx(p[0]), geom.sy(p[1])));
      ctx.lineTo(geom.sx(st.total - 1), geom.sy(0));
      ctx.closePath();
      const grd = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
      grd.addColorStop(0, "rgba(242,178,92,.30)");
      grd.addColorStop(1, "rgba(242,178,92,.02)");
      ctx.fillStyle = grd; ctx.fill();
      U.line(ctx, pts, geom.sx, geom.sy, "#f2b25c", 2);
      const wSteps = Math.round(st.warmup * st.total);
      if (wSteps > 0) {
        ctx.strokeStyle = "rgba(99,227,195,.6)"; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(geom.sx(wSteps), box.y); ctx.lineTo(geom.sx(wSteps), box.y + box.h); ctx.stroke();
        ctx.setLineDash([]);
        U.axisLabel(ctx, "warmup ends", geom.sx(wSteps) + 5, box.y + 12, "rgba(99,227,195,.8)");
      }
      const area = pts.reduce((a, p) => a + p[1], 0) / (st.peak * st.total);
      U.axisLabel(ctx, SHAPES[st.shape].label, box.x, box.y - 10, "rgba(242,178,92,.85)");
      U.axisLabel(ctx, "step", box.x + box.w - 24, box.y + box.h + 26, "rgba(223,229,236,.4)");
      r.set(
        `<span>peak <b>${st.peak.toFixed(4)}</b></span>` +
        `<span>final <b>${lrAt(st.total - 1).toExponential(2)}</b></span>` +
        `<span>warmup <b>${wSteps} steps</b></span>` +
        `<span>integral <b>${(area * 100).toFixed(0)}%</b> of constant peak</span>`
      );
    }

    U.controls(root, [
      { type: "select", key: "shape", label: "Schedule", value: st.shape, options: Object.entries(SHAPES).map(([k, v]) => ({ label: v.label, value: k })) },
      { type: "range", key: "warmup", label: "warmup", min: 0, max: 0.3, step: 0.01, value: st.warmup, fmt: (v) => (v * 100).toFixed(0) + "%" },
      { type: "log", key: "peak", label: "peak lr", min: 1e-5, max: 0.1, value: st.peak },
      { type: "range", key: "min", label: "final ratio", min: 0, max: 0.3, step: 0.005, value: st.min, fmt: (v) => (v * 100).toFixed(0) + "%" },
      { type: "range", key: "total", label: "total steps", min: 20, max: 400, step: 10, value: st.total, digits: 0 }
    ], (k, v) => { st[k] = v; draw(); });
    U.note(root, "The integral is the total distance the parameters can travel; two schedules with the same peak can differ by 2–5×. Warmup is not cosmetic: with adaptive moments still near zero it prevents a destructive first step, and with large batches it stops early training from overfitting the first few batches. Cosine and WSD both decay to near zero; WSD keeps a constant phase that is convenient when training is resumed or extended.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* ----------------------------------------------------------- memory budget */

  M.widgets.budget = function (root, cfg) {
    U.head(root, cfg.title || "Where the memory goes", cfg.hint || "training memory, not inference");
    const stage = U.el("div", "w-stage");
    root.appendChild(stage);
    const wrap = U.el("div", "tiles");
    stage.appendChild(wrap);
    const bar = U.el("div", "bar");
    bar.style.margin = "4px 4px 12px";
    bar.innerHTML = '<i style="width:0%"></i>';
    stage.appendChild(bar);
    const r = U.readout(root);
    const st = Object.assign({ params: 7, prec: "bf16", opt: "adam", act: 8, master: true }, cfg);

    const BYTES = { fp32: 4, bf16: 2, fp16: 2, int8: 1 };
    const STATE = { sgd: 0, momentum: 1, adam: 2, adamw: 2, lion: 1, adam8: 0.5, ada: 0.1 };

    function calc() {
      const p = st.params * 1e9;
      const wb = BYTES[st.prec];
      const weights = p * wb;
      const grads = p * wb;
      const states = p * STATE[st.opt] * 4;
      const master = st.master && st.prec !== "fp32" ? p * 4 : 0;
      const act = st.act * 1e9;
      const total = weights + grads + states + master + act;
      return { weights, grads, states, master, act, total };
    }

    function render() {
      const c = calc();
      const GB = (b) => (b / 1e9).toFixed(1);
      const parts = [
        ["weights", c.weights, "#f2b25c"],
        ["gradients", c.grads, "#63e3c3"],
        ["optimizer state", c.states, "#82aaff"],
        ["fp32 master", c.master, "#c3a6ff"],
        ["activations", c.act, "#ff7d6b"]
      ].filter((p) => p[1] > 0);
      wrap.innerHTML = parts.map(([k, v, col]) => `
        <div class="tile"><div class="k">${k}</div>
        <div class="v">${GB(v)} <small>GB</small></div>
        <div class="bar"><i style="width:${Math.min(100, v / c.total * 100)}%;background:${col}"></i></div></div>`).join("");
      bar.querySelector("i").style.width = "100%";
      const total = c.total / 1e9;
      const fits = [24, 40, 80, 141].filter((g) => g >= total);
      r.set(
        `<span>total <b class="${total > 80 ? "bad" : "ok"}">${total.toFixed(1)} GB</b></span>` +
        `<span>bytes / param <b>${(c.total / (st.params * 1e9)).toFixed(1)}</b></span>` +
        `<span>fits <b>${fits.length ? fits.join(" / ") + " GB" : "no single accelerator"}</b></span>` +
        `<span>optimizer <b>${st.opt}</b> · precision <b>${st.prec}</b></span>`
      );
    }

    U.controls(root, [
      { type: "log", key: "params", label: "parameters", min: 0.01, max: 1000, value: st.params, round: false, fmt: (v) => (v >= 1 ? v.toFixed(1) : (v * 1000).toFixed(0)) + (v >= 1 ? " B" : " M") },
      { type: "select", key: "prec", label: "weight precision", value: st.prec, options: [{ label: "fp32", value: "fp32" }, { label: "bf16", value: "bf16" }, { label: "fp16", value: "fp16" }, { label: "int8", value: "int8" }] },
      { type: "select", key: "opt", label: "optimizer state", value: st.opt, options: [{ label: "SGD", value: "sgd" }, { label: "SGD + momentum", value: "momentum" }, { label: "Adam / AdamW", value: "adam" }, { label: "Lion", value: "lion" }, { label: "8-bit Adam", value: "adam8" }, { label: "Adafactor", value: "ada" }] },
      { type: "range", key: "act", label: "activation memory (GB)", min: 0, max: 60, step: 1, value: st.act, digits: 0 }
    ], (k, v) => { st[k] = v; render(); });
    U.note(root, "Adam keeps two fp32 tensors per parameter; with fp32 weights and gradients that is 16 bytes per parameter before activations. A 7B model is therefore ≈112 GB of optimizer + parameter state — the reason ZeRO sharding, 8-bit states, low-rank adapters and activation checkpointing exist. Inference is far cheaper: weights only, in the deployment precision.");
    render();
    window.addEventListener("resize", render);
  };

  /* ---------------------------------------------------------------- atlas */

  M.widgets.atlas = function (root, cfg) {
    U.head(root, cfg.title || "The optimizer atlas", cfg.hint || "filter by family · 29 methods");
    const bar = U.el("div", "w-controls");
    root.appendChild(bar);
    const searchWrap = U.el("div", "ctrl");
    searchWrap.style.gridColumn = "span 2";
    searchWrap.appendChild(U.el("div", "ctrl-label", "<span>search</span>"));
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "name, year, keyword…";
    searchWrap.appendChild(input);
    const chips = U.el("div", "ctrl");
    chips.style.gridColumn = "span 2";
    chips.appendChild(U.el("div", "ctrl-label", "<span>family</span>"));
    const chipRow = U.el("div", "btn-row");
    chips.appendChild(chipRow);
    bar.appendChild(searchWrap); bar.appendChild(chips);

    const grid = U.el("div", "tiles");
    grid.style.gridTemplateColumns = "repeat(auto-fill, minmax(250px, 1fr))";
    grid.style.padding = "14px 16px 18px";
    root.appendChild(grid);
    const note = U.note(root, "Memory is the steady-state training cost per parameter relative to the weights, assuming fp32 states. “Adaptive” methods keep one or two second-moment estimates; “second-order” methods keep a matrix, which is why they are approximated.");

    const DATA = [
      { n: "SGD", y: 1951, f: "first-order", m: "1×", u: "θ ← θ − lr·g", s: "Unbiased, minimal memory, the strongest regulariser in the room.", w: "Extremely sensitive to lr and to curvature; crawls in canyons." },
      { n: "Momentum", y: 1964, f: "momentum", m: "2×", u: "v ← μv − lr·g; θ ← θ + v", s: "Cancels high-curvature oscillation; averages gradient noise.", w: "μ and lr interact: effective step ≈ lr/(1−μ)." },
      { n: "Nesterov", y: 1983, f: "momentum", m: "2×", u: "g at θ + μv; v ← μv − lr·g", s: "Looks ahead; often a small but free improvement on convex problems.", w: "In practice usually implemented with the equivalent change of variables." },
      { n: "AdaGrad", y: 2011, f: "adaptive", m: "2×", u: "θ ← θ − lr·g / √(Σg²)", s: "Per-coordinate scaling, no tuning of the scale.", w: "Accumulator only grows: lr decays to zero even far from a minimum." },
      { n: "RMSProp", y: 2012, f: "adaptive", m: "2×", u: "s ← βs + (1−β)g²; θ ← θ − lr·g/√s", s: "Fixes AdaGrad's stall with an exponential average.", w: "Still no momentum; β≈0.9–0.99 matters." },
      { n: "Adam", y: 2014, f: "adaptive", m: "3×", u: "θ ← θ − lr·m̂/(√v̂+ε)", s: "Momentum + per-coordinate scale + bias correction: robust default.", w: "Can generalise slightly worse than SGD; decouple weight decay." },
      { n: "AdamW", y: 2017, f: "adaptive", m: "3×", u: "Adam, then θ ← θ − lr·λθ", s: "Correct weight decay for adaptive methods; the modern default.", w: "Weight decay must be re-tuned when lr or batch changes." },
      { n: "AMSGrad", y: 2018, f: "adaptive", m: "3×", u: "v̂ ← max(v̂, v); θ ← θ − lr·m/√v̂", s: "Monotone second moment restores a convergence proof.", w: "Rarely helps in practice; can slow early progress." },
      { n: "Nadam", y: 2016, f: "adaptive", m: "3×", u: "Nesterov-style lookahead inside Adam", s: "Free acceleration in some vision workloads.", w: "Benefits are task-dependent; extra hyperparameter." },
      { n: "LAMB", y: 2019, f: "adaptive", m: "3×", u: "Adam rescaled by ‖θ‖/‖update‖ per layer", s: "Large-batch BERT training (76 min) without warmup fragility.", w: "Layer-wise trust ratio is another thing to tune." },
      { n: "LARS", y: 2017, f: "adaptive", m: "2×", u: "SGD with layer-wise trust ratio", s: "Very large batch ResNet training.", w: "Sensitive to the trust coefficient and batch size." },
      { n: "RAdam", y: 2019, f: "adaptive", m: "3×", u: "Rectifies Adam's variance early", s: "Removes the need for warmup in some settings.", w: "Warmup still helps; not a universal replacement." },
      { n: "Lookahead", y: 2019, f: "momentum", m: "2×", u: "k inner steps, then interpolate", s: "Stabilises any base optimizer; orthogonal to Adam.", w: "Two extra hyperparameters (k, α)." },
      { n: "Adafactor", y: 2018, f: "memory-efficient", m: "1.1×", u: "Factorised second moment (row × column)", s: "Trains billion-parameter models with O(√n) state.", w: "Approximation can be unstable at small batch." },
      { n: "8-bit Adam", y: 2021, f: "memory-efficient", m: "1.5×", u: "Quantised m and v with dynamic scaling", s: "4× less optimizer memory, near-lossless in practice.", w: "Quantisation blocks, paging and stability need care." },
      { n: "Lion", y: 2023, f: "adaptive", m: "2×", u: "θ ← θ − lr·sign(β₁m+(1−β₁)g)", s: "Discovered by symbolic search; uniform-magnitude updates, 2× memory of SGD.", w: "Needs smaller lr and larger weight decay than AdamW." },
      { n: "Sophia", y: 2023, f: "second-order", m: "3×", u: "Clipped Newton step with diagonal Hessian estimate", s: "~2× faster than Adam on LLM pretraining in the paper.", w: "Hessian estimator and clip threshold are extra moving parts." },
      { n: "Shampoo", y: 2018, f: "second-order", m: "4–8×", u: "Precondition by (GᵀG)^(1/4) per matrix", s: "Kronecker-factored curvature; strong at scale.", w: "Matrix roots, per-layer state and distributed sharding are expensive." },
      { n: "Adan", y: 2022, f: "adaptive", m: "4×", u: "Nesterov momentum on the gradient difference", s: "Faster convergence in vision and diffusion training.", w: "More state, more hyperparameters." },
      { n: "GaLore", y: 2024, f: "memory-efficient", m: "1.4×", u: "Project gradients to a low-rank subspace", s: "Full-parameter pretraining on consumer GPUs.", w: "Projection rank and refresh schedule need tuning." },
      { n: "Muon", y: 2024, f: "second-order", m: "2×", u: "Momentum, orthogonalised by Newton–Schulz", s: "Strong empirical gains on 2D weight matrices at LLM scale.", w: "Only defined for matrix parameters; needs a separate rule for embeddings and scalars." },
      { n: "Schedule-Free AdamW", y: 2024, f: "adaptive", m: "3×", u: "Interpolates iterate and average online", s: "Removes the LR schedule from the hyperparameter list.", w: "Evaluation protocol differs; still needs a stopping rule." },
      { n: "YellowFin", y: 2017, f: "momentum", m: "2×", u: "Online curvature estimates set lr and μ", s: "Automatic momentum and learning-rate tuning for SGD; no manual schedule.", w: "Assumes a local quadratic model; can misjudge non-stationary curvature." },
      { n: "AggMo", y: 2018, f: "momentum", m: "K×", u: "Average K velocity buffers with different β", s: "Passive damping stabilises momentum without tuning a single β.", w: "K× memory; the buffer list is another hyperparameter." },
      { n: "QHAdam", y: 2018, f: "adaptive", m: "3×", u: "Quasi-hyperbolic interpolation of moments and gradient", s: "Unifies Adam, Nadam and plain momentum in one update.", w: "Two interpolation coefficients ν₁, ν₂ to tune." },
      { n: "Demon", y: 2019, f: "momentum", m: "2×", u: "Decay μ from β_init to 0 over training", s: "A schedule on momentum instead of the learning rate; cheap and robust.", w: "Needs the total step count T in advance." },
      { n: "SGDP", y: 2020, f: "momentum", m: "2×", u: "Project the radial component out of the update", s: "Exploits scale invariance from normalisation layers.", w: "Only helps when the weight norm is genuinely irrelevant." },
      { n: "AdamP", y: 2021, f: "adaptive", m: "3×", u: "Adam with the radial component projected out", s: "Slows the norm growth of scale-invariant weights.", w: "Projection threshold and decay ratio need care." },
      { n: "SIRFShampoo", y: 2024, f: "second-order", m: "4–8×", u: "Root-free inverse second moment with Kronecker factors", s: "Avoids matrix roots; stable in bf16 and closer to a second-order step.", w: "Still carries matrix factors; implementation is young." }
    ];
    const families = ["all", "first-order", "momentum", "adaptive", "second-order", "memory-efficient"];
    let fam = "all", q = "";

    families.forEach((f) => {
      const b = U.el("button", "btn" + (f === "all" ? " on" : ""), f);
      b.type = "button";
      b.onclick = () => {
        fam = f;
        [...chipRow.children].forEach((c) => c.classList.toggle("on", c.textContent === f));
        render();
      };
      chipRow.appendChild(b);
    });
    input.addEventListener("input", () => { q = input.value.toLowerCase(); render(); });

    function render() {
      grid.innerHTML = "";
      const items = DATA.filter((d) =>
        (fam === "all" || d.f === fam) &&
        (!q || (d.n + " " + d.y + " " + d.f + " " + d.s + " " + d.w).toLowerCase().includes(q))
      );
      if (!items.length) {
        grid.innerHTML = '<p class="search-hint" style="grid-column:1/-1">No optimizer matches that filter.</p>';
        return;
      }
      items.forEach((d) => {
        const el = U.el("div", "card");
        el.innerHTML = `<h4>${d.n} · ${d.y} <span style="float:right;color:var(--muted)">${d.m}</span></h4>
          <p style="font-family:var(--mono);font-size:11.5px;color:#e8d9bf;margin-bottom:8px">${d.u}</p>
          <p><strong>Why:</strong> ${d.s}</p>
          <p style="margin-top:6px;color:var(--muted)"><strong>Watch out:</strong> ${d.w}</p>
          <p style="margin-top:8px;font-family:var(--mono);font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--amber)">${d.f}</p>`;
        grid.appendChild(el);
      });
    }
    render();
  };

  /* -------------------------------------------------------------- high dim */

  function logGamma(z) {
    const c = [676.5203681218851, -1259.1392167224028, 771.32342877765313,
      -176.61502916214059, 12.507343278686905, -0.13857109526572012,
      9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
    z -= 1;
    let x = 0.99999999999980993;
    for (let i = 0; i < c.length; i++) x += c[i] / (z + i + 1);
    const t = z + c.length - 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  M.widgets.highdim = function (root, cfg) {
    U.head(root, cfg.title || "Your intuition is 3-dimensional. Optimization is not.", cfg.hint || "drag the dimension");
    const { canvas } = U.stage(root, 380);
    const r = U.readout(root);
    const st = Object.assign({ d: 50 }, cfg);
    let hist = null, histD = 0;
    const N = 180;

    function distanceSample(d) {
      if (hist && histD === d) return hist;
      const rnd = mulberry32(1234 + d);
      const pts = [];
      for (let i = 0; i < N; i++) {
        const p = new Float64Array(d);
        for (let j = 0; j < d; j++) p[j] = rnd() * 2 - 1;
        pts.push(p);
      }
      let mn = Infinity, mx = 0;
      const ds = [];
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          let s = 0;
          for (let k = 0; k < d; k++) { const t = pts[i][k] - pts[j][k]; s += t * t; }
          const dd = Math.sqrt(s);
          ds.push(dd);
          if (dd < mn) mn = dd;
          if (dd > mx) mx = dd;
        }
      }
      hist = { ds, mn, mx, ratio: mx / mn };
      histD = d;
      return hist;
    }

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(420, Math.max(320, pw * 0.5)));
      ctx.clearRect(0, 0, w, h);
      const half = (w - 96) / 2;
      // left: volume ratio
      const boxL = { x: 58, y: 34, w: half, h: h - 96 };
      const gL = U.plot(ctx, boxL, [0, 200], [-8, 0], { nx: 4, ny: 4, xfmt: (v) => Math.round(v), yfmt: (v) => "1e" + Math.round(v) });
      const syL = (v) => boxL.y + boxL.h - (Math.log10(Math.max(1e-8, v)) + 8) / 8 * boxL.h;
      const pts = [];
      for (let d = 2; d <= 200; d++) {
        const logRatio = (d / 2) * Math.log(Math.PI / 4) - logGamma(d / 2 + 1);
        pts.push([d, Math.pow(10, logRatio)]);
      }
      U.line(ctx, pts.map((p) => [p[0], Math.log10(Math.max(1e-8, p[1]))]), gL.sx, gL.sy, "#63e3c3", 1.8);
      const cur = pts.find((p) => p[0] === Math.max(2, Math.min(200, st.d))) || pts[0];
      ctx.fillStyle = "#f2b25c";
      ctx.beginPath(); ctx.arc(gL.sx(cur[0]), syL(cur[1]), 3.5, 0, Math.PI * 2); ctx.fill();
      U.axisLabel(ctx, "BALL VOLUME / CUBE VOLUME", boxL.x, boxL.y - 14, "rgba(242,178,92,.85)");
      U.axisLabel(ctx, "dimension d", boxL.x + boxL.w - 64, boxL.y + boxL.h + 26, "rgba(223,229,236,.4)");

      // right: distance histogram
      const boxR = { x: 74 + half, y: 34, w: half, h: h - 96 };
      const hd = distanceSample(st.d);
      const bins = 26, maxD = hd.mx;
      const counts = new Array(bins).fill(0);
      hd.ds.forEach((d) => { counts[Math.min(bins - 1, Math.floor(d / maxD * bins))]++; });
      const maxC = Math.max(...counts);
      const bw = boxR.w / bins;
      counts.forEach((c, i) => {
        const bh = c / maxC * (boxR.h - 20);
        ctx.fillStyle = "rgba(130,170,255,.55)";
        ctx.fillRect(boxR.x + i * bw, boxR.y + boxR.h - bh, bw - 1, bh);
      });
      ctx.strokeStyle = "rgba(255,255,255,.12)";
      ctx.strokeRect(boxR.x, boxR.y, boxR.w, boxR.h);
      U.axisLabel(ctx, "PAIRWISE DISTANCES, 180 POINTS", boxR.x, boxR.y - 14, "rgba(242,178,92,.85)");
      U.axisLabel(ctx, "min " + hd.mn.toFixed(2) + "  ·  max " + hd.mx.toFixed(2) + "  ·  ratio " + hd.ratio.toFixed(2), boxR.x + 4, boxR.y + boxR.h + 16, "rgba(223,229,236,.5)");
      U.axisLabel(ctx, "distance", boxR.x + boxR.w - 48, boxR.y + boxR.h + 30, "rgba(223,229,236,.35)");

      const volRatio = Math.pow(10, (st.d / 2) * Math.log(Math.PI / 4) - logGamma(st.d / 2 + 1));
      const shell = 1 - Math.pow(0.9, st.d);
      r.set(
        `<span>d <b>${st.d}</b></span>` +
        `<span>ball / cube volume <b>${volRatio.toExponential(2)}</b></span>` +
        `<span>mass in outer 10% shell <b>${(shell * 100).toFixed(1)}%</b></span>` +
        `<span>corner / inscribed radius <b>√d = ${Math.sqrt(st.d).toFixed(1)}</b></span>` +
        `<span>max / min pair distance <b>${hd.ratio.toFixed(2)}</b></span>`
      );
    }

    U.controls(root, [
      { type: "log", key: "d", label: "dimension d", min: 2, max: 200, value: st.d, round: true }
    ], (k, v) => { st.d = Math.round(v); draw(); });
    U.note(root, "In 200 dimensions the inscribed ball holds about 10⁻⁷⁰ of the cube's volume: essentially all of the space is in the corners. Distances between random points concentrate (max/min → 1), so “nearest neighbour” loses meaning — the geometric intuitions behind 2-D contour plots do not transfer. The slide's r = √d − 1 is the gap between a corner and the inscribed sphere, and it exceeds 1 by d = 4.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* ----------------------------------------------------------------- rates */

  M.widgets.rates = function (root, cfg) {
    U.head(root, cfg.title || "Why acceleration is not a detail", cfg.hint || "loss gap vs iterations, log scale");
    const { canvas } = U.stage(root, 320);
    const r = U.readout(root);
    const st = Object.assign({ kappa: 90, K: 100 }, cfg);
    let geom;

    function draw() {
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(360, Math.max(270, pw * 0.44)));
      ctx.clearRect(0, 0, w, h);
      const box = { x: 66, y: 28, w: w - 92, h: h - 80 };
      geom = U.plot(ctx, box, [1, st.K], [-7, 0.2], {
        nx: 4, ny: 4, xfmt: (v) => Math.round(v), yfmt: (v) => "1e" + Math.round(v)
      });
      const sy = (v) => box.y + box.h - (Math.log10(Math.max(1e-7, v)) + 7) / 7.2 * box.h;
      const mk = (fn, color, label) => {
        const pts = [];
        for (let k = 1; k <= st.K; k++) pts.push([k, fn(k)]);
        U.line(ctx, pts, geom.sx, sy, color, 1.7);
        return pts;
      };
      const rhoG = (st.kappa - 1) / (st.kappa + 1);
      const rhoM = (Math.sqrt(st.kappa) - 1) / (Math.sqrt(st.kappa) + 1);
      const muStar = rhoM * rhoM;
      mk((k) => Math.pow(rhoG, k), "#f2b25c");
      mk((k) => 1 / (k * k), "#63e3c3");
      mk((k) => Math.pow(rhoM, k), "#c3a6ff");
      U.axisLabel(ctx, "GD: ρG^k", box.x + box.w - 72, box.y + 18, "#f2b25c");
      U.axisLabel(ctx, "accelerated: 1/k²", box.x + box.w - 112, box.y + 40, "#63e3c3");
      U.axisLabel(ctx, "heavy ball: ρ^k", box.x + box.w - 106, box.y + 62, "#c3a6ff");
      U.axisLabel(ctx, "iterations", box.x + box.w - 60, box.y + box.h + 26, "rgba(223,229,236,.4)");
      U.axisLabel(ctx, "loss − loss*", box.x + 4, box.y - 12, "rgba(242,178,92,.8)");
      const stepsTo = (fn) => {
        for (let k = 1; k <= 5000; k++) if (fn(k) < 1e-3) return k;
        return ">5000";
      };
      r.set(
        `<span>κ <b>${st.kappa}</b> · μ* <b>${muStar.toFixed(3)}</b></span>` +
        `<span>steps to 1e−3 — GD <b>${stepsTo((k) => Math.pow(rhoG, k))}</b></span>` +
        `<span>heavy ball <b>${stepsTo((k) => Math.pow(rhoM, k))}</b></span>` +
        `<span>accelerated <b>${stepsTo((k) => 1 / (k * k))}</b></span>`
      );
    }

    U.controls(root, [
      { type: "range", key: "kappa", label: "condition number κ", min: 2, max: 300, step: 1, value: st.kappa, digits: 0 },
      { type: "range", key: "K", label: "iterations shown", min: 20, max: 400, step: 10, value: st.K, digits: 0 }
    ], (k, v) => { st[k] = v; draw(); });
    U.note(root, "On a strongly convex quadratic with condition number κ, gradient descent's best factor is (κ−1)/(κ+1). Heavy ball with the optimal μ* = ((√κ−1)/(√κ+1))² achieves (√κ−1)/(√κ+1); Nesterov's O(1/k²) is optimal for smooth convex objectives. At κ=90 that is 0.978 versus 0.809 per step — about 308 steps versus 33 to a 1e−3 gap. This is the theory behind the canyon pictures: oscillation is the price of curvature, and momentum is how you stop paying it every step.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* -------------------------------------------------------------- spectrum */

  M.widgets.spectrum = function (root, cfg) {
    U.head(root, cfg.title || "The spectrum decides the speed",
      cfg.hint || "κ sets curvature · μ moves the roots");
    const { canvas } = U.stage(root, 390);
    const r = U.readout(root);
    const st = Object.assign({ kappa: 90, mu: 0.8, K: 90 }, cfg);

    function rootsFor(lam, eta, mu) {
      const b = 1 + mu - eta * lam;
      const disc = b * b - 4 * mu;
      if (disc >= 0) {
        const s = Math.sqrt(disc);
        return [{ re: (b + s) / 2, im: 0 }, { re: (b - s) / 2, im: 0 }];
      }
      const im = Math.sqrt(-disc) / 2;
      return [{ re: b / 2, im }, { re: b / 2, im: -im }];
    }

    function rhoAt(lam, eta, mu) {
      return Math.max(...rootsFor(lam, eta, mu).map((z) => Math.hypot(z.re, z.im)));
    }

    function steps(rho) {
      if (!(rho < 1)) return "∞";
      return Math.max(1, Math.ceil(Math.log(1e-6) / Math.log(rho)));
    }

    function draw() {
      const kappa = st.kappa;
      const eta = 4 / Math.pow(1 + Math.sqrt(kappa), 2);
      const rhoG = (kappa - 1) / (kappa + 1);
      const rhoM = Math.max(rhoAt(1, eta, st.mu), rhoAt(kappa, eta, st.mu));
      const muStar = Math.pow((Math.sqrt(kappa) - 1) / (Math.sqrt(kappa) + 1), 2);
      const rhoStar = Math.sqrt(muStar);
      const pw = canvas.parentElement.clientWidth || 700;
      const { w, h, ctx } = U.fit(canvas, Math.min(400, Math.max(310, pw * 0.52)));
      ctx.clearRect(0, 0, w, h);

      const left = { x: 58, y: 30, w: w * 0.52, h: h - 78 };
      const g = U.plot(ctx, left, [0, st.K], [-7, 0.2], {
        nx: 4, ny: 4,
        xfmt: (v) => Math.round(v),
        yfmt: (v) => "1e" + Math.round(v)
      });
      const sy = (v) => g.sy(Math.log10(Math.max(1e-7, v)));
      const mk = (rho, color, dash) => {
        const pts = [];
        for (let k = 0; k <= st.K; k++) pts.push([k, Math.pow(rho, k)]);
        U.line(ctx, pts, g.sx, sy, color, 1.7, dash ? [4, 4] : null);
      };
      mk(rhoG, "#f2b25c", false);
      mk(rhoM, "#c3a6ff", false);
      mk(rhoStar, "#63e3c3", true);

      U.axisLabel(ctx, "GD", left.x + 12, left.y + 16, "#f2b25c");
      U.axisLabel(ctx, "heavy ball (current μ)", left.x + 12, left.y + 32, "#c3a6ff");
      U.axisLabel(ctx, "optimal heavy ball", left.x + 12, left.y + 48, "#63e3c3");
      U.axisLabel(ctx, "iterations", left.x + left.w - 52, left.y + left.h + 25, "rgba(223,229,236,.45)");
      U.axisLabel(ctx, "error (log)", left.x + 2, left.y - 12, "rgba(242,178,92,.8)");

      // root locus
      const rx = left.x + left.w + 28;
      const rw = w - rx - 22;
      const cx = rx + rw / 2, cy = left.y + left.h / 2 - 4;
      const rad = Math.min(rw, left.h) * 0.40;
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,.16)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - rad - 8, cy); ctx.lineTo(cx + rad + 8, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - rad - 8); ctx.lineTo(cx, cy + rad + 8); ctx.stroke();
      ctx.fillStyle = "rgba(223,229,236,.45)";
      ctx.font = "10px ui-monospace, monospace";
      ctx.fillText("Re", cx + rad + 12, cy + 4);
      ctx.fillText("Im", cx - 4, cy - rad - 14);
      ctx.fillText("unit circle", cx - 28, cy - rad - 2);
      const dot = (z, color) => {
        ctx.beginPath();
        ctx.arc(cx + z.re * rad, cy - z.im * rad, 4, 0, Math.PI * 2);
        ctx.fillStyle = color; ctx.fill();
      };
      rootsFor(1, eta, st.mu).forEach((z) => dot(z, "#f2b25c"));
      rootsFor(kappa, eta, st.mu).forEach((z) => dot(z, "#63e3c3"));
      ctx.restore();

      r.set(
        `<span>κ <b>${kappa}</b> · η <b>${U.fmt(eta, 4)}</b></span>` +
        `<span>ρ<sub>GD</sub> <b>${U.fmt(rhoG, 3)}</b></span>` +
        `<span>ρ<sub>HB</sub> <b>${U.fmt(rhoM, 3)}</b></span>` +
        `<span>μ* <b>${U.fmt(muStar, 3)}</b></span>` +
        `<span>steps to 1e−6 <b>${steps(rhoM)}</b></span>`
      );
    }

    U.controls(root, [
      { type: "range", key: "kappa", label: "condition number κ", min: 2, max: 300, step: 1, value: st.kappa, digits: 0 },
      { type: "range", key: "mu", label: "momentum μ", min: 0, max: 0.99, step: 0.005, value: st.mu, digits: 3 },
      { type: "range", key: "K", label: "iterations shown", min: 20, max: 200, step: 10, value: st.K, digits: 0 }
    ], (k, v) => { st[k] = v; draw(); });
    U.note(root, "For each curvature λ the heavy-ball error obeys a two-term recurrence; its roots are the eigenvalues of a 2×2 iteration matrix. A method is stable only if every root lies inside the unit circle, and the slowest root sets the asymptotic rate. At the optimal parameters the roots are complex conjugates of modulus (√κ−1)/(√κ+1); GD's real root is (κ−1)/(κ+1). The curves are exact for the quadratic model, not fitted.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* -------------------------------------------------------------- diagnose */

  M.widgets.diagnose = function (root, cfg) {
    U.head(root, cfg.title || "Read the loss curve", cfg.hint || "click a curve");
    const wrap = U.el("div", "w-split");
    root.appendChild(wrap);
    const left = U.el("div", "");
    left.style.padding = "10px";
    left.style.borderRight = "1px solid var(--line)";
    left.style.display = "grid";
    left.style.gridTemplateColumns = "1fr 1fr";
    left.style.gap = "8px";
    const right = U.el("div", "");
    right.style.padding = "18px 20px";
    wrap.appendChild(left); wrap.appendChild(right);

    const CASES = [
      {
        id: "high", label: "A", title: "Loss falls, then explodes",
        train: "spike", diag: "<strong>Learning rate too high.</strong> Early steps survive, then a large-gradient batch pushes the parameters across a cliff. Oscillation turns into divergence.",
        fix: ["Lower the peak learning rate by 3–10×, or add warmup.", "Clip global gradient norm at 1.0.", "Check for a bad batch (corrupt labels, extreme values).", "If using Adam, inspect the ε and β₂ defaults before blaming the data."]
      },
      {
        id: "low", label: "B", title: "Almost flat, very slow",
        train: "flat", diag: "<strong>Learning rate too low, or a dead network.</strong> The loss decreases but the slope is tiny; after many epochs you are still near initialisation.",
        fix: ["Run a learning-rate range test: increase exponentially over 100 steps and pick the steepest region.", "Check that gradients are non-zero and not clipped to nothing.", "Verify the loss is the one you think it is (reduction, logits vs probabilities).", "Remove warmup if you added too much."]
      },
      {
        id: "over", label: "C", title: "Train ↓, validation ↑",
        train: "over", diag: "<strong>Overfitting.</strong> The gap opens while training loss keeps falling: the model is memorising nuisance structure. This is not always bad — it is the signal that regularisation or more data will help.",
        fix: ["Add augmentation, weight decay or dropout — one at a time.", "Early-stop on the validation metric, not the loss.", "Check for train/val leakage (duplicates, subject overlap, temporal leakage).", "More data, or a smaller model, if the gap is large."]
      },
      {
        id: "under", label: "D", title: "Both plateau high",
        train: "under", diag: "<strong>Underfitting or a bug.</strong> The model cannot represent the function, or the labels never reach the loss. A capacity problem and an implementation problem look identical from here.",
        fix: ["Overfit a batch of 8: if the loss does not go to ~0, the bug is in the pipeline.", "Check label mapping, input normalisation and train/eval mode.", "Increase capacity or train longer.", "Confirm the metric is computed on the same preprocessing as training."]
      }
    ];
    let selected = "high";

    function curve(kind, epoch, total, val) {
      let v;
      if (kind === "high") {
        const base = 0.9 * Math.exp(-epoch / 18) + 0.08;
        v = base + (epoch > total * 0.55 ? Math.pow((epoch - total * 0.55) / (total * 0.45), 2) * 1.4 : 0) + Math.sin(epoch * 0.9) * 0.015;
      } else if (kind === "low") {
        v = 0.95 - 0.08 * (epoch / total);
      } else if (kind === "over") {
        v = val ? 0.55 + 0.45 * (epoch / total) : 0.8 * Math.exp(-epoch / 22) + 0.05;
      } else {
        v = 0.72 - 0.03 * (epoch / total);
      }
      return Math.max(0.02, v);
    }

    function mini(c, kind) {
      const ctx = c.getContext("2d");
      const { w, h } = U.fit(c, 86);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,.015)";
      ctx.fillRect(0, 0, w, h);
      const drawCurve = (val, color) => {
        ctx.strokeStyle = color; ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let e = 0; e <= 60; e++) {
          const x = 6 + e / 60 * (w - 12);
          const y = h - 6 - Math.max(0, Math.min(1, curve(kind, e, 60, val))) * (h - 12);
          e ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      };
      drawCurve(false, "#f2b25c");
      if (kind === "over") drawCurve(true, "#ff7d6b");
      if (kind === "high") drawCurve(true, "#ff7d6b");
      ctx.strokeStyle = "rgba(255,255,255,.08)";
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
    }

    function render() {
      left.innerHTML = "";
      CASES.forEach((c) => {
        const b = U.el("button", "btn");
        b.style.padding = "6px";
        b.style.height = "auto";
        b.style.display = "flex"; b.style.flexDirection = "column"; b.style.gap = "4px";
        b.style.borderColor = selected === c.id ? "rgba(242,178,92,.55)" : "var(--line)";
        b.style.background = selected === c.id ? "rgba(242,178,92,.08)" : "transparent";
        b.type = "button";
        const cv = document.createElement("canvas");
        cv.style.width = "100%";
        b.appendChild(cv);
        const lab = U.el("span", null, `<span style="color:var(--amber);font-family:var(--mono)">${c.label}</span> ${c.title}`);
        lab.style.fontSize = "11px"; lab.style.textAlign = "left"; lab.style.textTransform = "none"; lab.style.letterSpacing = "0";
        lab.style.color = "var(--text-2)";
        b.appendChild(lab);
        b.onclick = () => { selected = c.id; render(); };
        left.appendChild(b);
        requestAnimationFrame(() => mini(cv, c.train));
      });
      const c = CASES.find((x) => x.id === selected);
      right.innerHTML = `<div class="box-label" style="color:var(--amber)">Diagnosis ${c.label}</div>
        <p style="font-family:var(--serif);font-size:24px;line-height:1.2;color:var(--text);margin:2px 0 12px">${c.title}</p>
        <p style="font-size:14px;color:var(--text-2)">${c.diag}</p>
        <div class="rail-label" style="margin-top:16px">What to do</div>
        <ul style="font-size:13px;color:var(--text-2);padding-left:18px;margin:0">${c.fix.map((f) => `<li style="margin:6px 0">${f}</li>`).join("")}</ul>`;
    }
    render();
  };

  /* --------------------------------------------------------------- conv math */

  M.widgets.convmath = function (root, cfg) {
    U.head(root, cfg.title || "One convolution, counted",
      cfg.hint || "geometry, channels and groups change the bill");
    const { canvas } = U.stage(root, 300);
    const r = U.readout(root);
    const st = Object.assign({ H: 56, cin: 64, cout: 64, K: 3, S: 1, P: 1, G: 1 }, cfg);

    function groupsFor(cin, cout, g) {
      let q = Math.min(cin, cout, Math.max(1, Math.round(g)));
      while (q > 1 && (cin % q !== 0 || cout % q !== 0)) q -= 1;
      return q;
    }

    function calc() {
      const g = groupsFor(st.cin, st.cout, st.G);
      const Ho = Math.floor((st.H + 2 * st.P - st.K) / st.S) + 1;
      const cinG = st.cin / g;
      const coutG = st.cout / g;
      const params = st.K * st.K * cinG * coutG * g + st.cout;
      const macs = Math.max(0, Ho) * Math.max(0, Ho) * st.cout * st.K * st.K * cinG;
      const stdMacs = Math.max(0, Ho) * Math.max(0, Ho) * st.cout * st.K * st.K * st.cin;
      return { g, Ho, params, macs, stdMacs, ratio: stdMacs ? macs / stdMacs : 0 };
    }

    function grid(ctx, x, y, n, cell, color, hi, label) {
      ctx.save();
      ctx.strokeStyle = "rgba(223,229,236,.18)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= n; i++) {
        ctx.beginPath(); ctx.moveTo(x + i * cell, y); ctx.lineTo(x + i * cell, y + n * cell); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y + i * cell); ctx.lineTo(x + n * cell, y + i * cell); ctx.stroke();
      }
      if (hi) {
        ctx.fillStyle = color; ctx.globalAlpha = 0.22;
        ctx.fillRect(x + hi[0] * cell, y + hi[1] * cell, hi[2] * cell, hi[2] * cell);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = color; ctx.lineWidth = 2;
        ctx.strokeRect(x + hi[0] * cell + 0.5, y + hi[1] * cell + 0.5, hi[2] * cell - 1, hi[2] * cell - 1);
      }
      ctx.fillStyle = "rgba(223,229,236,.5)";
      ctx.font = "10px ui-monospace, monospace";
      ctx.fillText(label, x, y + n * cell + 18);
      ctx.restore();
    }

    function draw() {
      const c = calc();
      const { w, h, ctx } = U.fit(canvas, 300);
      ctx.clearRect(0, 0, w, h);
      const n = 9, cell = Math.min(22, (h - 88) / n);
      const x0 = 36, y0 = 26;
      grid(ctx, x0, y0, n, cell, "#f2b25c", [3, 3, Math.min(n, Math.max(1, st.K))], `input ${st.H}×${st.H}×${st.cin}`);
      const x1 = w - x0 - n * cell;
      grid(ctx, x1, y0, n, cell, "#63e3c3", [4, 4, 1], `output ${c.Ho}×${c.Ho}×${st.cout}`);
      ctx.save();
      ctx.strokeStyle = "rgba(223,229,236,.45)";
      ctx.fillStyle = "rgba(223,229,236,.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x0 + n * cell + 12, y0 + n * cell / 2);
      ctx.lineTo(x1 - 16, y0 + n * cell / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1 - 22, y0 + n * cell / 2 - 5);
      ctx.lineTo(x1 - 14, y0 + n * cell / 2); ctx.lineTo(x1 - 22, y0 + n * cell / 2 + 5); ctx.fill();
      ctx.font = "10px ui-monospace, monospace";
      ctx.fillText(`K${st.K} · S${st.S} · P${st.P} · G${c.g}`, x0 + n * cell + 14, y0 + n * cell / 2 - 12);
      ctx.restore();
      const params = c.params >= 1e6 ? `${U.fmt(c.params / 1e6, 2)}M`
        : c.params >= 1e3 ? `${U.fmt(c.params / 1e3, 1)}k`
        : U.fmt(c.params, 0);
      r.set(
        `<span>output <b>${c.Ho}×${c.Ho}×${st.cout}</b></span>` +
        `<span>effective G <b>${c.g}</b></span>` +
        `<span>params <b>${params}</b></span>` +
        `<span>MACs <b>${U.fmt(c.macs / 1e6, 2)} M</b></span>` +
        `<span>vs ungrouped <b>${U.fmt(c.ratio * 100, 1)}%</b></span>`
      );
    }

    U.controls(root, [
      { type: "range", key: "H", label: "input H", min: 14, max: 224, step: 14, value: st.H, digits: 0 },
      { type: "range", key: "cin", label: "C in", min: 16, max: 512, step: 16, value: st.cin, digits: 0 },
      { type: "range", key: "cout", label: "C out", min: 16, max: 512, step: 16, value: st.cout, digits: 0 },
      { type: "select", key: "K", label: "kernel", value: st.K, options: [1, 3, 5, 7].map((v) => ({ label: `${v}×${v}`, value: v })) },
      { type: "select", key: "S", label: "stride", value: st.S, options: [1, 2].map((v) => ({ label: String(v), value: v })) },
      { type: "range", key: "P", label: "padding", min: 0, max: 3, step: 1, value: st.P, digits: 0 },
      { type: "select", key: "G", label: "groups", value: st.G, options: [1, 2, 4, 8, 16, 32].map((v) => ({ label: String(v), value: v })) }
    ], (k, v) => { st[k] = v; draw(); });
    U.note(root, "MACs count one multiply and one add. A standard convolution costs Hout×Wout×Cout×K²×Cin MACs; with G groups the cost is divided by G. If the selected G does not divide both channel counts, the widget reduces it to the largest valid divisor and reports the effective G. A depthwise convolution is G = Cin = Cout. FLOPs are usually quoted as 2×MACs, but the convention varies, so compare like with like.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  /* ---------------------------------------------------------------- blocks */

  M.widgets.blocks = function (root, cfg) {
    U.head(root, cfg.title || "What a block costs",
      cfg.hint || "same C and H · compare block families");
    const stage = U.el("div", "w-stage");
    root.appendChild(stage);
    const wrap = U.el("div", "tiles");
    stage.appendChild(wrap);
    const r = U.readout(root);
    const st = Object.assign({ C: 64, H: 56, G: 32, t: 6, r: 16 }, cfg);

    function calc() {
      const C = st.C, H = st.H, G = Math.min(st.G, C);
      const g = (() => { let q = G; while (q > 1 && C % q !== 0) q -= 1; return q; })();
      const stdP = 2 * 9 * C * C;
      const stdM = stdP * H * H;
      const hb = C / 4;
      const botP = C * hb + 9 * hb * hb + hb * C;
      const grpP = 9 * C * C / g;
      const dwP = 9 * C + C * C;
      const invP = 2 * st.t * C * C + 9 * st.t * C;
      const seP = 2 * C * C / st.r;
      return [
        { label: "standard", sub: "2× 3×3, full width", p: stdP, m: stdM, color: "#f2b25c" },
        { label: "bottleneck", sub: `1×1 → 3×3 (C/4) → 1×1`, p: botP, m: botP * H * H, color: "#63e3c3" },
        { label: "grouped", sub: `3×3, G=${g}`, p: grpP, m: grpP * H * H, color: "#82aaff" },
        { label: "depthwise", sub: "3×3 depthwise + 1×1", p: dwP, m: dwP * H * H, color: "#c3a6ff" },
        { label: "inverted", sub: `expand ${st.t}×, depthwise, project`, p: invP, m: invP * H * H, color: "#ff7d6b" },
        { label: "SE add-on", sub: `squeeze-excite, r=${st.r}`, p: seP, m: seP * H * H, color: "#e8d9bf" }
      ];
    }

    function render() {
      const rows = calc();
      const std = rows[0];
      const best = Math.min(...rows.slice(0, 5).map((d) => d.m));
      wrap.innerHTML = rows.map((d) => {
        const pr = d.p / std.p * 100, mr = d.m / std.m * 100;
        return `<div class="tile"><div class="k">${d.label}</div>
          <div class="v">${U.fmt(d.p / 1e3, 1)}k <small>params</small></div>
          <div class="bar"><i style="width:${Math.min(100, pr)}%;background:${d.color}"></i></div>
          <div class="v" style="font-size:12px;margin-top:8px">${U.fmt(d.m / 1e6, 1)}M <small>MACs · ${U.fmt(mr, 1)}%</small></div>
          <div class="bar"><i style="width:${Math.min(100, mr)}%;background:${d.color};opacity:.55"></i></div>
          <div class="k" style="margin-top:8px;text-transform:none;letter-spacing:0;font-size:10px">${d.sub}</div></div>`;
      }).join("");
      const winner = rows.find((d) => d.m === best);
      r.set(
        `<span>C <b>${st.C}</b> · H <b>${st.H}</b></span>` +
        `<span>standard <b>${U.fmt(std.m / 1e6, 1)}M MACs</b></span>` +
        `<span>cheapest <b>${winner.label}</b></span>` +
        `<span>SE overhead <b>${U.fmt(rows[5].p / std.p * 100, 2)}%</b></span>`
      );
    }

    U.controls(root, [
      { type: "select", key: "C", label: "channels C", value: st.C, options: [32, 64, 128, 256].map((v) => ({ label: String(v), value: v })) },
      { type: "range", key: "H", label: "spatial H", min: 14, max: 112, step: 14, value: st.H, digits: 0 },
      { type: "select", key: "G", label: "groups", value: st.G, options: [1, 2, 4, 8, 16, 32].map((v) => ({ label: String(v), value: v })) },
      { type: "range", key: "t", label: "expansion t", min: 2, max: 8, step: 1, value: st.t, digits: 0 },
      { type: "select", key: "r", label: "SE reduction", value: st.r, options: [4, 8, 16, 32].map((v) => ({ label: String(v), value: v })) }
    ], (k, v) => { st[k] = v; render(); });
    U.note(root, "The standard block is two full-width 3×3 convolutions. The bottleneck spends its 3×3 at C/4, then projects back to C; at C=256 it uses about 6% of the standard block's MACs. Grouped convolutions divide the 3×3 cost by G but lose cross-group mixing. Depthwise separable splits filtering from channel mixing. The inverted block expands first, which is why it is more expensive than a pure depthwise layer but still cheaper than a full 3×3 block. SE is a small add-on, not a block replacement.");
    render();
    window.addEventListener("resize", render);
  };

  /* --------------------------------------------------------------- scaling */

  M.widgets.scaling = function (root, cfg) {
    U.head(root, cfg.title || "Spend the budget on depth, width or resolution",
      cfg.hint || "φ grows the budget · α, β, γ decide how to spend it");
    const stage = U.el("div", "w-stage");
    root.appendChild(stage);
    const wrap = U.el("div", "tiles");
    stage.appendChild(wrap);
    const r = U.readout(root);
    const st = Object.assign({ phi: 3, alpha: 1.2, beta: 1.1, gamma: 1.15 }, cfg);

    function render() {
      const d = Math.pow(st.alpha, st.phi);
      const w = Math.pow(st.beta, st.phi);
      const res = Math.pow(st.gamma, st.phi);
      const product = st.alpha * st.beta * st.beta * st.gamma * st.gamma;
      const flops = d * w * w * res * res;
      const target = Math.pow(2, st.phi);
      const resolution = Math.round(224 * res / 32) * 32;
      const rows = [
        ["depth", d, "relative to B0", "#f2b25c"],
        ["width", w, "relative to B0", "#63e3c3"],
        ["resolution", resolution, "pixels", "#82aaff"],
        ["relative FLOPs", flops, "target 2^φ", "#c3a6ff"]
      ];
      wrap.innerHTML = rows.map(([k, v, sub, col]) => {
        const frac = k === "resolution" ? v / 600 : Math.min(1, v / Math.max(1, target));
        const shown = k === "resolution" ? `${v}` : `${U.fmt(v, 2)}×`;
        return `<div class="tile"><div class="k">${k}</div>
          <div class="v">${shown} <small>${sub}</small></div>
          <div class="bar"><i style="width:${Math.min(100, frac * 100)}%;background:${col}"></i></div></div>`;
      }).join("");
      const ok = Math.abs(product - 2) < 0.08;
      r.set(
        `<span>φ <b>${st.phi}</b> · target <b>2^φ = ${U.fmt(target, 2)}×</b></span>` +
        `<span>αβ²γ² <b class="${ok ? "ok" : "bad"}">${U.fmt(product, 3)}</b></span>` +
        `<span>actual <b>${U.fmt(flops, 2)}×</b></span>` +
        `<span>${ok ? "constraint satisfied" : "constraint violated"}</span>`
      );
    }

    U.controls(root, [
      { type: "range", key: "phi", label: "compound coefficient φ", min: 0, max: 7, step: 1, value: st.phi, digits: 0 },
      { type: "range", key: "alpha", label: "depth α", min: 1, max: 1.4, step: 0.01, value: st.alpha, digits: 2 },
      { type: "range", key: "beta", label: "width β", min: 1, max: 1.4, step: 0.01, value: st.beta, digits: 2 },
      { type: "range", key: "gamma", label: "resolution γ", min: 1, max: 1.4, step: 0.01, value: st.gamma, digits: 2 }
    ], (k, v) => { st[k] = v; render(); });
    U.note(root, "For a convolutional network, FLOPs scale as depth × width² × resolution². With d=α^φ, w=β^φ, r=γ^φ, that is (αβ²γ²)^φ. EfficientNet constrains αβ²γ²≈2, so each unit of φ roughly doubles the budget. The table in the chapter shows the real B0–B7 family; the widget lets you violate the constraint and watch the budget diverge. The rule is a heuristic, not a law: stem, head and rounding break the exact power law.");
    render();
    window.addEventListener("resize", render);
  };
})(window.ML4CV);
