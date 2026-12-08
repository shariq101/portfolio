// charts.js — tiny learning-curve chart on canvas. No dependencies.

class Chart {
  constructor(canvas, series, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.series = series; // [{ key, label, color, data: [] }]
    this.maxPoints = opts.maxPoints || 600;
    this.color = opts.color || "#ff2a2a";
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = r.width * dpr;
    this.canvas.height = r.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = r.width;
    this.h = r.height;
    this.draw();
  }

  push(values) {
    for (const s of this.series) {
      const v = values[s.key];
      if (v === undefined || v === null || !isFinite(v)) continue;
      s.data.push(v);
      if (s.data.length > this.maxPoints) s.data.shift();
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.fillStyle = "#0c0e0f";
    ctx.fillRect(0, 0, this.w, this.h);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      const y = (this.h / 4) * i;
      ctx.moveTo(0, y); ctx.lineTo(this.w, y);
    }
    ctx.stroke();

    // collect global range across series
    let min = Infinity, max = -Infinity;
    for (const s of this.series) {
      for (const v of s.data) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    if (!isFinite(min) || !isFinite(max)) {
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.fillText("collecting samples…", 8, this.h / 2);
      return;
    }
    if (max - min < 1e-9) { max += 1; min -= 1; }
    const pad = (max - min) * 0.08;
    min -= pad; max += pad;

    const n = Math.max(...this.series.map((s) => s.data.length));
    const px = (i, nPts) => (i / Math.max(1, nPts - 1)) * (this.w - 2) + 1;
    const py = (v) => this.h - 1 - ((v - min) / (max - min)) * (this.h - 2);

    for (const s of this.series) {
      if (s.data.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 1.2;
      ctx.beginPath();
      for (let i = 0; i < s.data.length; i++) {
        const x = px(i, n);
        const y = py(s.data[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // range labels
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.font = "9px ui-monospace, Menlo, monospace";
    ctx.fillText(fmtNum(max), 4, 11);
    ctx.fillText(fmtNum(min), 4, this.h - 4);
  }

  clear() {
    for (const s of this.series) s.data = [];
    this.draw();
  }
}

function fmtNum(v) {
  const a = Math.abs(v);
  if (a >= 1000) return (v / 1000).toFixed(1) + "k";
  if (a >= 10) return v.toFixed(0);
  if (a >= 1) return v.toFixed(2);
  return v.toFixed(3);
}
