/* ==========================================================================
   optim.js — objectives, optimizers, contour rendering, trajectory engine.
   Everything is analytic where possible so the trajectories are exact, not
   illustrative. Exposed on window.ML4CV.
   ========================================================================== */
(function (M) {
  "use strict";
  M = M || (window.ML4CV = {});

  const COLORS = {
    sgd: "#f2b25c",
    momentum: "#63e3c3",
    nesterov: "#c3a6ff",
    adagrad: "#82aaff",
    rmsprop: "#ff9ecd",
    adam: "#ff7d6b",
    adamw: "#ffd166",
    lion: "#9ee37d",
    newton: "#f4f0e8",
    lookahead: "rgba(195,166,255,.45)"
  };
  M.COLORS = COLORS;

  /* ------------------------------------------------------------ objectives */
  // Quadratic f = 0.5 * (a*dx^2 + b*dy^2), optionally rotated.
  function quadratic(center, a, b, angle) {
    const c = Math.cos(angle || 0), s = Math.sin(angle || 0);
    return {
      label: "quadratic",
      min: center.slice(),
      f(x, y) {
        const dx = x - center[0], dy = y - center[1];
        const u = c * dx + s * dy, v = -s * dx + c * dy;
        return 0.5 * (a * u * u + b * v * v);
      },
      grad(x, y, out) {
        const dx = x - center[0], dy = y - center[1];
        const u = c * dx + s * dy, v = -s * dx + c * dy;
        const gu = a * u, gv = b * v;
        out[0] = c * gu - s * gv;
        out[1] = s * gu + c * gv;
        return out;
      },
      hess() {
        // R^T diag(a,b) R
        const aa = a * c * c + b * s * s;
        const bb = a * s * s + b * c * c;
        const ab = (a - b) * c * s;
        return [aa, ab, ab, bb];
      }
    };
  }

  M.OBJECTIVES = {
    sphere: Object.assign(quadratic([3, 5], 2, 2, 0), {
      label: "sphere",
      note: "L = (w₁−3)² + (w₂−5)² — equally curved in every direction"
    }),
    canyon: Object.assign(quadratic([3, 5], 180, 2, 0), {
      label: "canyon",
      note: "L = 90(w₁−3)² + (w₂−5)² — curvature ratio 90:1"
    }),
    rotated: Object.assign(quadratic([3, 5], 60, 2, -0.55), {
      label: "rotated canyon",
      note: "same eigenvalues, eigenvectors rotated — adaptive methods lose their axis-aligned advantage"
    }),
    tilted: Object.assign(quadratic([3, 5], 18, 0.4, 0.32), {
      label: "tilted valley",
      note: "condition number 45, off-diagonal coupling"
    }),
    saddle: {
      label: "saddle",
      min: null,
      f: (x, y) => x * x - y * y,
      grad: (x, y, out) => { out[0] = 2 * x; out[1] = -2 * y; return out; },
      hess: () => [2, 0, 0, -2],
      note: "L = w₁² − w₂² — the origin is a saddle, not a minimum"
    },
    beale: {
      label: "Beale",
      min: [3, 0.5],
      f(x, y) {
        const a = 1.5 - x + x * y, b = 2.25 - x + x * y * y, c = 2.625 - x + x * y * y * y;
        return a * a + b * b + c * c;
      },
      grad(x, y, out) {
        const a = 1.5 - x + x * y, b = 2.25 - x + x * y * y, c = 2.625 - x + x * y * y * y;
        const da = y - 1, db = y * y - 1, dc = y * y * y - 1;
        const dax = x, dbx = x * 2 * y, dcx = x * 3 * y * y;
        out[0] = 2 * (a * da + b * db + c * dc);
        out[1] = 2 * (a * dax + b * dbx + c * dcx);
        return out;
      },
      note: "a classic non-convex test function with a narrow curved valley"
    },
    rosenbrock: {
      label: "Rosenbrock",
      min: [1, 1],
      f: (x, y) => (1 - x) * (1 - x) + 100 * (y - x * x) * (y - x * x),
      grad(x, y, out) {
        out[0] = -2 * (1 - x) + 400 * x * (x * x - y);
        out[1] = 200 * (y - x * x);
        return out;
      },
      note: "banana valley: gradient descent crawls along a curved floor"
    }
  };

  const VIEWS = {
    sphere: { x: [0, 7], y: [3, 10] },
    canyon: { x: [0, 7], y: [3, 10] },
    rotated: { x: [0, 7], y: [3, 10] },
    tilted: { x: [0, 7], y: [3, 10] },
    saddle: { x: [-2.2, 2.2], y: [-2.2, 2.2] },
    beale: { x: [-4.5, 4.5], y: [-4.5, 4.5] },
    rosenbrock: { x: [-2, 2], y: [-1, 3] }
  };
  M.VIEWS = VIEWS;

  M.objective = function (id, cfg) {
    cfg = cfg || {};
    if (["sphere", "canyon", "rotated", "tilted"].includes(id)) {
      const base = M.OBJECTIVES[id];
      const a = cfg.a != null ? cfg.a : (id === "sphere" ? 2 : id === "canyon" ? 180 : id === "rotated" ? 60 : 18);
      const b = cfg.b != null ? cfg.b : (id === "sphere" ? 2 : 2);
      const angle = cfg.angle != null ? cfg.angle : (id === "rotated" ? -0.55 : id === "tilted" ? 0.32 : 0);
      const q = quadratic(base.min, a, b, angle);
      q.label = base.label; q.note = base.note;
      return q;
    }
    return M.OBJECTIVES[id] || M.OBJECTIVES.sphere;
  };

  /* ------------------------------------------------------------ optimizers */

  // Every optimizer exposes init(state), and step(theta, grad, t, lr) mutating
  // theta in place. `lookahead` returns a point at which the gradient is taken.
  M.optimizers = {
    sgd: {
      name: "SGD",
      lr: 0.01,
      make() {
        return {
          step(th, g, t, lr) { th[0] -= lr * g[0]; th[1] -= lr * g[1]; }
        };
      }
    },
    momentum: {
      name: "Momentum",
      lr: 0.01, mu: 0.9,
      make(cfg) {
        const mu = cfg.mu != null ? cfg.mu : 0.9;
        let v = [0, 0];
        return {
          step(th, g, t, lr) {
            v[0] = mu * v[0] - lr * g[0];
            v[1] = mu * v[1] - lr * g[1];
            th[0] += v[0]; th[1] += v[1];
          }
        };
      }
    },
    nesterov: {
      name: "Nesterov",
      lr: 0.01, mu: 0.9,
      make(cfg) {
        const mu = cfg.mu != null ? cfg.mu : 0.9;
        let v = [0, 0];
        return {
          lookahead(th, lr) { return [th[0] + mu * v[0], th[1] + mu * v[1]]; },
          step(th, g, t, lr) {
            v[0] = mu * v[0] - lr * g[0];
            v[1] = mu * v[1] - lr * g[1];
            th[0] += v[0]; th[1] += v[1];
          }
        };
      }
    },
    adagrad: {
      name: "AdaGrad",
      lr: 0.1,
      make(cfg) {
        const eps = cfg.eps != null ? cfg.eps : 1e-8;
        let s = [0, 0];
        return {
          step(th, g, t, lr) {
            s[0] += g[0] * g[0]; s[1] += g[1] * g[1];
            th[0] -= lr * g[0] / (Math.sqrt(s[0]) + eps);
            th[1] -= lr * g[1] / (Math.sqrt(s[1]) + eps);
          }
        };
      }
    },
    rmsprop: {
      name: "RMSProp",
      lr: 0.01, beta2: 0.999,
      make(cfg) {
        const b2 = cfg.beta2 != null ? cfg.beta2 : 0.999;
        const eps = cfg.eps != null ? cfg.eps : 1e-8;
        let s = [0, 0];
        return {
          step(th, g, t, lr) {
            s[0] = b2 * s[0] + (1 - b2) * g[0] * g[0];
            s[1] = b2 * s[1] + (1 - b2) * g[1] * g[1];
            th[0] -= lr * g[0] / (Math.sqrt(s[0]) + eps);
            th[1] -= lr * g[1] / (Math.sqrt(s[1]) + eps);
          }
        };
      }
    },
    adam: {
      name: "Adam",
      lr: 0.1, beta1: 0.9, beta2: 0.999,
      make(cfg) {
        const b1 = cfg.beta1 != null ? cfg.beta1 : 0.9;
        const b2 = cfg.beta2 != null ? cfg.beta2 : 0.999;
        const eps = cfg.eps != null ? cfg.eps : 1e-8;
        let m = [0, 0], s = [0, 0], t = 0;
        return {
          step(th, g, tNow, lr) {
            t += 1;
            for (let i = 0; i < 2; i++) {
              m[i] = b1 * m[i] + (1 - b1) * g[i];
              s[i] = b2 * s[i] + (1 - b2) * g[i] * g[i];
            }
            const c1 = 1 - Math.pow(b1, t), c2 = 1 - Math.pow(b2, t);
            th[0] -= lr * (m[0] / c1) / (Math.sqrt(s[0] / c2) + eps);
            th[1] -= lr * (m[1] / c1) / (Math.sqrt(s[1] / c2) + eps);
          }
        };
      }
    },
    adamw: {
      name: "AdamW",
      lr: 0.1, beta1: 0.9, beta2: 0.999, wd: 0.1,
      make(cfg) {
        const b1 = cfg.beta1 != null ? cfg.beta1 : 0.9;
        const b2 = cfg.beta2 != null ? cfg.beta2 : 0.999;
        const wd = cfg.wd != null ? cfg.wd : 0.1;
        const eps = 1e-8;
        let m = [0, 0], s = [0, 0], t = 0;
        return {
          step(th, g, tNow, lr) {
            t += 1;
            for (let i = 0; i < 2; i++) {
              m[i] = b1 * m[i] + (1 - b1) * g[i];
              s[i] = b2 * s[i] + (1 - b2) * g[i] * g[i];
            }
            const c1 = 1 - Math.pow(b1, t), c2 = 1 - Math.pow(b2, t);
            for (let i = 0; i < 2; i++) {
              th[i] -= lr * wd * th[i];
              th[i] -= lr * (m[i] / c1) / (Math.sqrt(s[i] / c2) + eps);
            }
          }
        };
      }
    },
    lion: {
      name: "Lion",
      lr: 0.01, beta1: 0.9, beta2: 0.99,
      make(cfg) {
        const b1 = cfg.beta1 != null ? cfg.beta1 : 0.9;
        const b2 = cfg.beta2 != null ? cfg.beta2 : 0.99;
        let m = [0, 0];
        return {
          step(th, g, tNow, lr) {
            for (let i = 0; i < 2; i++) {
              const c = b1 * m[i] + (1 - b1) * g[i];
              th[i] -= lr * Math.sign(c);
              m[i] = b2 * m[i] + (1 - b2) * g[i];
            }
          }
        };
      }
    },
    newton: {
      name: "Newton",
      lr: 1,
      make() {
        return {
          step(th, g, t, lr) { /* replaced by the engine, which has the Hessian */ }
        };
      }
    }
  };
  M.OPT_LIST = ["sgd", "momentum", "nesterov", "adagrad", "rmsprop", "adam", "adamw", "lion", "newton"];

  /* ------------------------------------------------------- trajectory engine */

  function gradAt(obj, p, out) {
    obj.grad(p[0], p[1], out);
    return out;
  }

  function hessian(obj, x, y) {
    if (obj.hess) return obj.hess(x, y);
    const h = 1e-4;
    const f = obj.f;
    const fxx = (f(x + h, y) - 2 * f(x, y) + f(x - h, y)) / (h * h);
    const fyy = (f(x, y + h) - 2 * f(x, y) + f(x, y - h)) / (h * h);
    const fxy = (f(x + h, y + h) - f(x + h, y - h) - f(x - h, y + h) + f(x - h, y - h)) / (4 * h * h);
    return [fxx, fxy, fxy, fyy];
  }

  M.makeTrajectory = function (obj, optimizerId, start, opts) {
    opts = opts || {};
    const optDef = M.optimizers[optimizerId];
    if (!optDef) throw new Error("unknown optimizer " + optimizerId);
    const opt = optDef.make(opts);
    const th = [start[0], start[1]];
    const g = [0, 0], gl = [0, 0];
    const lr = opts.lr != null ? opts.lr : optDef.lr;
    const noise = opts.noise || 0;
    const path = [[th[0], th[1]]];
    const losses = [obj.f(th[0], th[1])];
    return {
      id: optimizerId,
      color: opts.color || COLORS[optimizerId] || "#fff",
      name: opts.name || optDef.name,
      th, path, losses, done: false, diverged: false, steps: 0,
      step() {
        if (this.done) return false;
        let px = th[0], py = th[1];
        if (opt.lookahead) { const la = opt.lookahead(th, lr); px = la[0]; py = la[1]; }
        gradAt(obj, [px, py], g);
        if (noise > 0) {
          const s = noise * (Math.hypot(g[0], g[1]) + 1e-9) / Math.sqrt(opts.batch || 1);
          g[0] += s * gauss(); g[1] += s * gauss();
        }
        if (optimizerId === "newton") {
          const [a, b, c, d] = hessian(obj, th[0], th[1]);
          const det = a * d - b * c;
          if (Math.abs(det) < 1e-14) { this.done = true; return false; }
          const ix = (d * g[0] - b * g[1]) / det;
          const iy = (-c * g[0] + a * g[1]) / det;
          th[0] -= lr * ix;
          th[1] -= lr * iy;
        } else {
          opt.step(th, g, this.steps, lr);
        }
        this.steps += 1;
        if (!isFinite(th[0]) || !isFinite(th[1]) || Math.hypot(th[0], th[1]) > 1e7) {
          this.diverged = true; this.done = true;
        }
        path.push([th[0], th[1]]);
        const l = obj.f(th[0], th[1]);
        losses.push(l);
        gradAt(obj, th, gl);
        if (Math.hypot(gl[0], gl[1]) < (opts.tol || 1e-7)) this.done = true;
        if (this.steps >= (opts.maxSteps || 1200)) this.done = true;
        return !this.done;
      }
    };
  };

  let spare = null;
  function gauss() {
    if (spare != null) { const v = spare; spare = null; return v; }
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  }

  /* ------------------------------------------------------------- rendering */

  const RAMP = [
    [8, 13, 22], [11, 20, 32], [14, 30, 46], [17, 43, 62],
    [22, 59, 78], [28, 78, 90], [36, 100, 100], [48, 123, 108],
    [66, 146, 113], [92, 168, 116], [128, 186, 118], [172, 199, 122]
  ];

  function ramp(t) {
    t = Math.max(0, Math.min(0.9999, t));
    const x = t * (RAMP.length - 1);
    const i = Math.floor(x), f = x - i;
    const a = RAMP[i], b = RAMP[Math.min(RAMP.length - 1, i + 1)];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  M.ramp = ramp;

  M.drawContours = function (canvas, obj, view, opts) {
    const ctx = canvas.getContext("2d");
    const dpr = canvas.width / (canvas.clientWidth || canvas.width);
    const W = canvas.width / dpr, H = canvas.height / dpr;
    const pad = opts.pad != null ? opts.pad : 6;
    const iw = W - pad * 2, ih = H - pad * 2;
    const { x: xr, y: yr } = view;
    const NX = Math.max(80, Math.floor(iw / 2)), NY = Math.max(60, Math.floor(ih / 2));

    const off = document.createElement("canvas");
    off.width = NX; off.height = NY;
    const octx = off.getContext("2d");
    const img = octx.createImageData(NX, NY);
    const vals = new Float64Array(NX * NY);
    let min = Infinity, samples = [];
    for (let j = 0; j < NY; j++) {
      const wy = yr[1] - (j + 0.5) / NY * (yr[1] - yr[0]);
      for (let i = 0; i < NX; i++) {
        const wx = xr[0] + (i + 0.5) / NX * (xr[1] - xr[0]);
        const v = obj.f(wx, wy);
        vals[j * NX + i] = v;
        if (isFinite(v)) {
          if (v < min) min = v;
          if (samples.length < 4000) samples.push(v);
        }
      }
    }
    samples.sort((a, b) => a - b);
    const p95 = samples.length ? samples[Math.floor(samples.length * 0.97)] : min + 1;
    const span = Math.max(1e-9, Math.log1p(p95 - min));
    const bands = 15;
    const idx = new Uint8Array(NX * NY);
    for (let k = 0; k < NX * NY; k++) {
      const v = vals[k];
      let t = isFinite(v) ? Math.log1p(Math.max(0, v - min)) / span : 1;
      t = Math.max(0, Math.min(1, t));
      const b = Math.min(bands - 1, Math.floor(t * bands));
      idx[k] = b;
      const c = ramp(0.06 + 0.86 * (b / (bands - 1)));
      const o = k * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    // contour edges
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const k = j * NX + i;
        const b = idx[k];
        const right = i + 1 < NX ? idx[k + 1] : b;
        const down = j + 1 < NY ? idx[k + NX] : b;
        if (b !== right || b !== down) {
          const o = k * 4;
          img.data[o] *= 0.55; img.data[o + 1] *= 0.55; img.data[o + 2] *= 0.55;
        }
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(off, 0, 0, NX, NY, pad, pad, iw, ih);

    const sx = (x) => pad + (x - xr[0]) / (xr[1] - xr[0]) * iw;
    const sy = (y) => pad + (yr[1] - y) / (yr[1] - yr[0]) * ih;

    if (opts.axes !== false) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.fillStyle = "rgba(223,229,236,.42)";
      ctx.font = "9px JetBrains Mono, monospace";
      ctx.lineWidth = 1;
      const ticks = 5;
      for (let i = 0; i <= ticks; i++) {
        const wx = xr[0] + (xr[1] - xr[0]) * i / ticks;
        const px = sx(wx);
        ctx.beginPath(); ctx.moveTo(px, H - pad); ctx.lineTo(px, H - pad - 3); ctx.stroke();
        ctx.fillText(fmtTick(wx), px - 7, H - pad - 6);
      }
      for (let j = 0; j <= ticks; j++) {
        const wy = yr[0] + (yr[1] - yr[0]) * j / ticks;
        const py = sy(wy);
        ctx.beginPath(); ctx.moveTo(pad, py); ctx.lineTo(pad + 3, py); ctx.stroke();
        ctx.fillText(fmtTick(wy), pad + 6, py + 3);
      }
      ctx.fillText("w₁", W / 2 - 5, H - 1);
      ctx.save();
      ctx.translate(9, H / 2 + 7); ctx.rotate(-Math.PI / 2); ctx.fillText("w₂", 0, 0);
      ctx.restore();
      ctx.restore();
    }

    if (obj.min) {
      const mx = sx(obj.min[0]), my = sy(obj.min[1]);
      if (mx > pad && mx < W - pad && my > pad && my < H - pad) {
        ctx.save();
        ctx.strokeStyle = "rgba(99,227,195,.9)";
        ctx.fillStyle = "rgba(99,227,195,.9)";
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(mx, my, 3.4, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx - 7, my); ctx.lineTo(mx - 4.5, my); ctx.moveTo(mx + 4.5, my); ctx.lineTo(mx + 7, my);
        ctx.moveTo(mx, my - 7); ctx.lineTo(mx, my - 4.5); ctx.moveTo(mx, my + 4.5); ctx.lineTo(mx, my + 7); ctx.stroke();
        ctx.restore();
      }
    }
    return { sx, sy, pad, iw, ih, W, H, view, min };
  };

  function fmtTick(v) {
    const a = Math.abs(v);
    if (a >= 100) return v.toFixed(0);
    if (a >= 10) return v.toFixed(1).replace(/\.0$/, "");
    if (a >= 1) return v.toFixed(1).replace(/\.0$/, "");
    return v.toFixed(2).replace(/\.?0+$/, "");
  }

  M.drawPath = function (ctx, path, sx, sy, color, opts) {
    opts = opts || {};
    if (!path.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = opts.width || 1.7;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.globalAlpha = opts.alpha != null ? opts.alpha : 0.95;
    if (opts.dash) ctx.setLineDash(opts.dash);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < path.length; i++) {
      const px = sx(path[i][0]), py = sy(path[i][1]);
      if (!isFinite(px) || !isFinite(py) || Math.abs(px) > 1e5 || Math.abs(py) > 1e5) { started = false; continue; }
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  };

  M.dot = function (ctx, p, sx, sy, color, r) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(sx(p[0]), sy(p[1]), r || 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  };

  /* ------------------------------------------------------------- utilities */

  M.fitCanvas = function (canvas, cssHeight) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width || canvas.parentElement.clientWidth);
    const h = cssHeight || Math.round(w * 0.6);
    canvas.style.height = h + "px";
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h, dpr, ctx };
  };

  M.logRange = function (fraction, lo, hi) {
    return lo * Math.pow(hi / lo, fraction);
  };
})(window.ML4CV);
