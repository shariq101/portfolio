/* ==========================================================================
   MANY AS ONE — laboratory engine
   No dependencies. Every lab registers itself under the name used in the
   book's markup, builds its own controls, and draws on a canvas that survives
   resizing. The charts are deliberately plain: this is a book, not a dashboard.
   ========================================================================== */
(() => {
  "use strict";

  const registry = new Map();
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const fmt = (x, d = 2) => (Number.isFinite(x) ? Number(x).toFixed(d) : "—");
  const pct = (x, d = 0) => (Number.isFinite(x) ? (100 * x).toFixed(d) + "%" : "—");
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  const std = (a) => {
    if (a.length < 2) return 0;
    const m = mean(a);
    return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length);
  };
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const median = (a) => {
    if (!a.length) return 0;
    const b = [...a].sort((x, y) => x - y);
    const k = Math.floor(b.length / 2);
    return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2;
  };

  function rng(seed = 1) {
    let s = (seed >>> 0) || 1;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function gauss(rnd) {
    let u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function shuffle(a, rnd) {
    const b = [...a];
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  }
  function compress(list, n = 120) {
    if (list.length <= n) return list.map((y, i) => [i, y]);
    const out = [];
    const stride = list.length / n;
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * stride), b = Math.floor((i + 1) * stride);
      let s = 0;
      for (let j = a; j < b; j++) s += list[j];
      out.push([a, s / Math.max(1, b - a)]);
    }
    return out;
  }

  const COL = {
    paper: "#f5efe2", ink: "#191510", muted: "#8c8170", grid: "rgba(245,239,226,.14)",
    axis: "rgba(245,239,226,.34)", cream: "#f5efe2", indigo: "#6d87c6", vermilion: "#e0705a",
    gold: "#d8b25c", teal: "#63b3a4", white: "#ffffff", dim: "rgba(245,239,226,.5)",
    green: "#8fbf7f", violet: "#b79ae0",
  };

  function resize(canvas) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function niceNum(x) {
    if (!Number.isFinite(x)) return "—";
    const ax = Math.abs(x);
    if (ax >= 1e6) return (x / 1e6).toFixed(ax >= 1e7 ? 0 : 1) + "M";
    if (ax >= 1e4) return Math.round(x / 1e3) + "k";
    if (ax >= 1000) return (x / 1000).toFixed(1) + "k";
    if (ax >= 100) return Math.round(x).toString();
    if (ax >= 10) return x.toFixed(0);
    if (ax >= 1) return x.toFixed(1);
    if (ax === 0) return "0";
    return x.toFixed(2);
  }

  class Chart {
    constructor(ctx, w, h, opts = {}) {
      this.ctx = ctx;
      this.w = w;
      this.h = h;
      this.pad = Object.assign({ l: 46, r: 14, t: 16, b: 34 }, opts.pad || {});
      this.xDomain = opts.xDomain || [0, 1];
      this.yDomain = opts.yDomain || [0, 1];
      this.xLabel = opts.xLabel || "";
      this.yLabel = opts.yLabel || "";
      this.xTicks = opts.xTicks || 5;
      this.yTicks = opts.yTicks || 4;
      this.ctx.font = "10px ui-monospace, Menlo, monospace";
      this.ctx.textBaseline = "middle";
    }
    setX(d) { this.xDomain = d; return this; }
    setY(d) { this.yDomain = d; return this; }
    sx(x) {
      const [a, b] = this.xDomain;
      return this.pad.l + ((x - a) / (b - a || 1)) * (this.w - this.pad.l - this.pad.r);
    }
    sy(y) {
      const [a, b] = this.yDomain;
      return this.h - this.pad.b - ((y - a) / (b - a || 1)) * (this.h - this.pad.t - this.pad.b);
    }
    clear() { this.ctx.clearRect(0, 0, this.w, this.h); return this; }
    axes() {
      const c = this.ctx, { l, r, t, b } = this.pad;
      const W = this.w, H = this.h;
      c.save();
      c.strokeStyle = COL.grid;
      c.lineWidth = 1;
      c.font = "10px ui-monospace, Menlo, monospace";
      c.fillStyle = COL.dim;
      for (let i = 0; i <= this.yTicks; i++) {
        const v = lerp(this.yDomain[0], this.yDomain[1], i / this.yTicks);
        const y = this.sy(v);
        c.beginPath(); c.moveTo(l, y); c.lineTo(W - r, y); c.stroke();
        c.textAlign = "right"; c.textBaseline = "middle";
        c.fillText(niceNum(v), l - 7, y);
      }
      for (let i = 0; i <= this.xTicks; i++) {
        const v = lerp(this.xDomain[0], this.xDomain[1], i / this.xTicks);
        const x = this.sx(v);
        c.beginPath(); c.moveTo(x, t); c.lineTo(x, H - b); c.stroke();
        c.textAlign = "center"; c.textBaseline = "top";
        c.fillText(niceNum(v), x, H - b + 7);
      }
      c.strokeStyle = COL.axis;
      c.beginPath(); c.moveTo(l, t); c.lineTo(l, H - b); c.lineTo(W - r, H - b); c.stroke();
      c.fillStyle = COL.dim;
      c.textAlign = "center"; c.textBaseline = "bottom";
      if (this.xLabel) c.fillText(this.xLabel, l + (W - l - r) / 2, H - 8);
      if (this.yLabel) {
        c.save();
        c.translate(12, t + (H - t - b) / 2);
        c.rotate(-Math.PI / 2);
        c.textAlign = "center"; c.textBaseline = "top";
        c.fillText(this.yLabel, 0, 0);
        c.restore();
      }
      c.restore();
      return this;
    }
    line(points, { color = COL.cream, width = 2, dash = null, alpha = 1, step = false } = {}) {
      if (!points || points.length < 2) return this;
      const c = this.ctx;
      c.save();
      c.globalAlpha = alpha;
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineJoin = "round";
      c.lineCap = "round";
      if (dash) c.setLineDash(dash);
      c.beginPath();
      points.forEach(([x, y], i) => {
        const px = this.sx(x), py = this.sy(y);
        if (i === 0) c.moveTo(px, py);
        else if (step && i > 0) {
          const prev = points[i - 1];
          c.lineTo(px, this.sy(prev[1]));
          c.lineTo(px, py);
        } else c.lineTo(px, py);
      });
      c.stroke();
      c.restore();
      return this;
    }
    area(points, { color = "rgba(109,135,198,.18)" } = {}) {
      if (points.length < 2) return this;
      const c = this.ctx;
      c.save();
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(this.sx(points[0][0]), this.sy(this.yDomain[0]));
      points.forEach(([x, y]) => c.lineTo(this.sx(x), this.sy(y)));
      c.lineTo(this.sx(points[points.length - 1][0]), this.sy(this.yDomain[0]));
      c.closePath();
      c.fill();
      c.restore();
      return this;
    }
    dots(points, { color = COL.gold, size = 3, alpha = 1, ring = false } = {}) {
      const c = this.ctx;
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = color;
      points.forEach(([x, y]) => {
        c.beginPath(); c.arc(this.sx(x), this.sy(y), size, 0, Math.PI * 2); c.fill();
        if (ring) {
          c.strokeStyle = color; c.lineWidth = 1.2;
          c.beginPath(); c.arc(this.sx(x), this.sy(y), size + 3, 0, Math.PI * 2); c.stroke();
        }
      });
      c.restore();
      return this;
    }
    bars(items, { color = COL.indigo, color2 = COL.vermilion, width = 0.6, labels = true } = {}) {
      const c = this.ctx;
      const [a, b] = this.xDomain;
      const step = (this.w - this.pad.l - this.pad.r) / Math.max(1, items.length);
      const bw = Math.min(step * width, 46);
      items.forEach((it, i) => {
        const x = this.sx(a) + step * i + step / 2 - bw / 2;
        const y0 = this.sy(0);
        const y1 = this.sy(it.value);
        c.fillStyle = it.color || color;
        c.fillRect(x, Math.min(y0, y1), bw, Math.abs(y0 - y1));
        if (labels) {
          c.fillStyle = COL.dim;
          c.font = "9px ui-monospace, Menlo, monospace";
          c.textAlign = "center"; c.textBaseline = "top";
          c.fillText(it.label || "", x + bw / 2, this.h - this.pad.b + 7);
        }
      });
      return this;
    }
    legend(items, { x = null, y = 16 } = {}) {
      const c = this.ctx;
      const startX = x == null ? this.pad.l + 8 : x;
      let cx = startX, cy = y;
      c.save();
      c.font = "9.5px ui-sans-serif, system-ui, sans-serif";
      c.textAlign = "left"; c.textBaseline = "middle";
      items.forEach((it) => {
        c.fillStyle = it.color;
        c.fillRect(cx, cy - 2, 12, 3);
        c.fillStyle = COL.dim;
        const tw = c.measureText(it.label).width;
        c.fillText(it.label, cx + 17, cy);
        cx += 17 + tw + 18;
        if (cx > this.w - 90 && items.length > 3) { cx = startX; cy += 15; }
      });
      c.restore();
      return this;
    }
    note(text, x, y, { color = COL.dim, align = "left", font = "10px ui-monospace, Menlo, monospace" } = {}) {
      const c = this.ctx;
      c.save();
      c.fillStyle = color; c.font = font; c.textAlign = align; c.textBaseline = "top";
      c.fillText(text, x, y);
      c.restore();
      return this;
    }
  }

  class UI {
    constructor(root) {
      this.root = root;
      this.controls = root.querySelector(".lab-controls");
      this.readout = root.querySelector(".lab-readout");
    }
    _head(label, valueText) {
      const head = document.createElement("div");
      head.className = "chead";
      const l = document.createElement("span");
      l.className = "clabel"; l.textContent = label;
      const v = document.createElement("span");
      v.className = "cval"; v.textContent = valueText;
      head.append(l, v);
      return { head, v };
    }
    range({ label, min, max, step = 1, value, format = (x) => x, onInput = () => {} }) {
      const wrap = document.createElement("label");
      wrap.className = "ctrl";
      const { head, v } = this._head(label, format(value));
      const input = document.createElement("input");
      input.type = "range"; input.min = min; input.max = max; input.step = step; input.value = value;
      input.setAttribute("aria-label", label);
      input.addEventListener("input", () => {
        const x = +input.value;
        v.textContent = format(x);
        onInput(x);
      });
      wrap.append(head, input);
      this.controls.append(wrap);
      return input;
    }
    toggle({ label, value = false, onChange = () => {} }) {
      const wrap = document.createElement("label");
      wrap.className = "switch";
      const input = document.createElement("input");
      input.type = "checkbox"; input.checked = value;
      const span = document.createElement("span"); span.textContent = label;
      input.addEventListener("change", () => onChange(input.checked));
      wrap.append(input, span);
      this.controls.append(wrap);
      return input;
    }
    buttons(items) {
      const row = document.createElement("div");
      row.className = "btnrow";
      items.forEach(({ label, onClick, ghost = false }) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "btn" + (ghost ? " ghost" : "");
        b.textContent = label;
        b.addEventListener("click", onClick);
        row.append(b);
      });
      this.controls.append(row);
      return row;
    }
    chips(items, { value = 0, onChange = () => {} } = {}) {
      const row = document.createElement("div");
      row.className = "chiprow";
      const btns = [];
      items.forEach((label, i) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "chip" + (i === value ? " on" : "");
        b.textContent = label;
        b.addEventListener("click", () => {
          btns.forEach((x) => x.classList.remove("on"));
          b.classList.add("on");
          onChange(i);
        });
        btns.push(b); row.append(b);
      });
      this.controls.append(row);
      return { row, buttons: btns };
    }
    out() { return this.readout; }
    row(label, value, big = false) {
      const r = document.createElement("div");
      r.className = "row";
      const a = document.createElement("span"); a.textContent = label;
      const b = document.createElement("b"); b.textContent = value;
      r.append(a, b);
      if (big) { b.className = "big"; }
      return r;
    }
    set(rows) {
      if (!this.readout) return;
      this.readout.innerHTML = "";
      if (rows.title) {
        const h = document.createElement("p");
        h.className = "rhead"; h.textContent = rows.title;
        this.readout.append(h);
      }
      (rows.rows || []).forEach(([a, b]) => this.readout.append(this.row(a, b)));
      if (rows.big != null) {
        const d = document.createElement("div");
        d.className = "big"; d.textContent = rows.big;
        this.readout.append(d);
      }
      if (rows.note) {
        const p = document.createElement("p");
        p.style.cssText = "margin:6px 0 0;font-size:11px;line-height:1.5;color:#6f6453";
        p.textContent = rows.note;
        this.readout.append(p);
      }
    }
  }

  function mount(root) {
    const name = root.dataset.lab;
    const fn = registry.get(name);
    const canvas = root.querySelector("canvas");
    if (!canvas) return;
    if (!fn) {
      console.warn("[labs] no laboratory registered as", name);
      const c = canvas.getContext("2d");
      c.fillStyle = "#0e1622"; c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = "#e0705a"; c.font = "12px monospace";
      c.fillText("laboratory not found: " + name, 18, 28);
      return;
    }
    const api = {
      root, canvas,
      ui: new UI(root),
      paint(draw) {
        const { ctx, w, h } = resize(canvas);
        ctx.clearRect(0, 0, w, h);
        draw(ctx, w, h);
      },
      onResize(draw) {
        let pending = false;
        const ro = new ResizeObserver(() => {
          if (pending) return;
          pending = true;
          requestAnimationFrame(() => { pending = false; draw(); });
        });
        ro.observe(canvas);
        draw();
      },
      loop(step) {
        let raf = 0, last = performance.now(), stopped = false;
        const tick = (t) => {
          if (stopped) return;
          const dt = Math.min(60, t - last); last = t;
          if (!document.hidden) step(dt);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => { stopped = true; cancelAnimationFrame(raf); };
      },
      chart(ctx, w, h, opts) { return new Chart(ctx, w, h, opts); },
      // shared maths
      clamp, lerp, fmt, pct, mean, std, sum, median, rng, gauss, shuffle, compress,
      COL,
    };
    try {
      fn(api);
    } catch (err) {
      console.error("[labs] " + name + " failed:", err);
      const c = canvas.getContext("2d");
      c.fillStyle = "#0e1622"; c.fillRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = "#e0705a"; c.font = "12px monospace";
      c.fillText("laboratory error: " + err.message, 18, 28);
    }
  }

  function init() {
    document.querySelectorAll("[data-lab]").forEach(mount);
  }

  window.ManyAsOne = {
    register(name, fn) { registry.set(name, fn); },
    init,
    labs: registry,
    chart: Chart,
    colors: COL,
    utils: { clamp, lerp, fmt, pct, mean, std, sum, median, rng, gauss, shuffle, compress },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
