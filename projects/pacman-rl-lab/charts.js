/* A small canvas chart engine. No build step, no chart library. */
(function () {
  "use strict";

  const PALETTE = {
    yellow: "#ffdd57",
    cyan: "#5ce1e6",
    pink: "#ff5c8a",
    violet: "#9788ff",
    green: "#7bf1a8",
    blue: "#4f8cff",
    muted: "#657390",
    grid: "rgba(89, 112, 151, .13)",
    axis: "#263652",
  };

  function fmt(v, digits = 1) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "—";
    const n = Number(v);
    if (Math.abs(n) >= 1000000) return (n / 1000000).toFixed(1) + "M";
    if (Math.abs(n) >= 10000) return (n / 1000).toFixed(1) + "k";
    if (Math.abs(n) >= 100) return n.toFixed(0);
    if (Math.abs(n) >= 10) return n.toFixed(digits > 0 ? 1 : 0);
    if (Math.abs(n) < 0.01 && n !== 0) return n.toExponential(1);
    return n.toFixed(digits);
  }

  function smoothPoints(points, window) {
    if (!window || window <= 1 || points.length < 3) return points;
    const out = [];
    for (let i = 0; i < points.length; i++) {
      let sum = 0, n = 0;
      for (let j = Math.max(0, i - Math.floor(window / 2)); j <= Math.min(points.length - 1, i + Math.floor(window / 2)); j++) {
        sum += points[j].y; n++;
      }
      out.push({ x: points[i].x, y: sum / n });
    }
    return out;
  }

  function niceRange(min, max) {
    if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
    if (min === max) { min -= 1; max += 1; }
    const spread = max - min;
    const rough = spread / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(rough || 1)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) || pow * 10;
    return [Math.floor(min / step) * step, Math.ceil(max / step) * step, step];
  }

  class NeonChart {
    constructor(canvas, tooltip, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.tooltip = tooltip;
      this.options = Object.assign({
        series: [],
        xKey: "step",
        rightAxis: false,
        smooth: 0,
        height: 0,
        yFormat: (v) => fmt(v, 1),
        xFormat: (v) => fmt(v, 0),
        empty: "Waiting for data",
        showDots: true,
        onHover: null,
      }, options);
      this.rows = [];
      this.hoverX = null;
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas.parentElement);
      canvas.addEventListener("mousemove", (e) => this.onMouseMove(e));
      canvas.addEventListener("mouseleave", () => { this.hoverX = null; this.hideTooltip(); this.draw(); });
      this.resize();
    }

    setData(rows) {
      this.rows = Array.isArray(rows) ? rows : [];
      this.draw();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width < 2) return;
      const dpr = window.devicePixelRatio || 1;
      this.canvas.width = Math.round(rect.width * dpr);
      this.canvas.height = Math.round(rect.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.w = rect.width;
      this.h = rect.height;
      this.draw();
    }

    _extract(series) {
      const pts = [];
      for (const row of this.rows) {
        const y = row[series.key];
        const x = row[this.options.xKey];
        if (y === null || y === undefined || !Number.isFinite(Number(y)) || !Number.isFinite(Number(x))) continue;
        pts.push({ x: Number(x), y: Number(y), row });
      }
      return series.smooth ? smoothPoints(pts, series.smooth) : pts;
    }

    draw() {
      const ctx = this.ctx;
      if (!ctx || !this.w || !this.h) return;
      const W = this.w, H = this.h;
      const m = { top: 12, right: this.options.rightAxis ? 47 : 18, bottom: 25, left: 45 };
      const iw = Math.max(10, W - m.left - m.right);
      const ih = Math.max(10, H - m.top - m.bottom);
      ctx.clearRect(0, 0, W, H);

      const seriesPoints = this.options.series.map((s) => ({ s, pts: this._extract(s), axis: s.axis || "left" }));
      const allX = seriesPoints.flatMap((sp) => sp.pts.map((p) => p.x));
      if (!allX.length) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = '11px "SFMono-Regular", Menlo, monospace';
        ctx.fillText(this.options.empty, m.left, m.top + ih / 2);
        return;
      }
      const xmin = Math.min(...allX), xmax = Math.max(...allX);
      const leftPts = seriesPoints.filter((sp) => sp.axis !== "right").flatMap((sp) => sp.pts.map((p) => p.y));
      const rightPts = seriesPoints.filter((sp) => sp.axis === "right").flatMap((sp) => sp.pts.map((p) => p.y));
      let ymin = Math.min(0, ...leftPts), ymax = Math.max(1, ...leftPts);
      if (ymax === ymin) ymax = ymin + 1;
      const leftPad = (ymax - ymin) * .08;
      ymin -= leftPad; ymax += leftPad;
      const leftRange = niceRange(ymin, ymax);
      ymin = leftRange[0]; ymax = leftRange[1]; const ystep = leftRange[2];
      let rmin = Math.min(0, ...rightPts), rmax = Math.max(1, ...rightPts);
      if (rightPts.length) {
        const rp = (rmax - rmin) * .08;
        rmin -= rp; rmax += rp;
        const rr = niceRange(rmin, rmax);
        rmin = rr[0]; rmax = rr[1];
      }
      const xpad = (xmax - xmin) * .015 || 1;
      const x0 = xmin - xpad, x1 = xmax + xpad;
      const X = (v) => m.left + ((v - x0) / (x1 - x0)) * iw;
      const Y = (v) => m.top + ih - ((v - ymin) / (ymax - ymin)) * ih;
      const YR = (v) => m.top + ih - ((v - rmin) / (rmax - rmin)) * ih;

      // grid + labels
      ctx.font = '9px "SFMono-Regular", Menlo, monospace';
      ctx.textBaseline = "middle";
      for (let i = 0; i <= 4; i++) {
        const y = m.top + (ih * i) / 4;
        ctx.strokeStyle = PALETTE.grid;
        ctx.beginPath(); ctx.moveTo(m.left, y); ctx.lineTo(m.left + iw, y); ctx.stroke();
        ctx.fillStyle = PALETTE.muted;
        ctx.textAlign = "right";
        ctx.fillText(fmt(ymax - ((ymax - ymin) * i) / 4, 1), m.left - 7, y);
        if (rightPts.length) {
          ctx.textAlign = "left";
          ctx.fillStyle = "#4b5c7b";
          ctx.fillText(fmt(rmax - ((rmax - rmin) * i) / 4, 1), m.left + iw + 7, y);
        }
      }
      ctx.textBaseline = "top";
      ctx.textAlign = "center";
      for (let i = 0; i <= 4; i++) {
        const x = m.left + (iw * i) / 4;
        ctx.strokeStyle = PALETTE.grid;
        ctx.beginPath(); ctx.moveTo(x, m.top); ctx.lineTo(x, m.top + ih); ctx.stroke();
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(this.options.xFormat(x0 + ((x1 - x0) * i) / 4), x, m.top + ih + 7);
      }

      // draw fills and lines
      for (const sp of seriesPoints) {
        if (!sp.pts.length) continue;
        const yfn = sp.axis === "right" ? YR : Y;
        const color = sp.s.color || PALETTE.yellow;
        if (sp.s.fill && sp.pts.length > 1) {
          const grad = ctx.createLinearGradient(0, m.top, 0, m.top + ih);
          grad.addColorStop(0, this.hexAlpha(color, 0.24));
          grad.addColorStop(1, this.hexAlpha(color, 0.01));
          ctx.beginPath();
          ctx.moveTo(X(sp.pts[0].x), m.top + ih);
          for (const p of sp.pts) ctx.lineTo(X(p.x), yfn(p.y));
          ctx.lineTo(X(sp.pts[sp.pts.length - 1].x), m.top + ih);
          ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
        }
        ctx.beginPath();
        sp.pts.forEach((p, i) => { const xx = X(p.x), yy = yfn(p.y); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
        ctx.strokeStyle = color;
        ctx.lineWidth = sp.s.width || 1.6;
        if (sp.s.dashed) ctx.setLineDash([3, 3]); else ctx.setLineDash([]);
        ctx.globalAlpha = sp.s.alpha || 1;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        if (sp.s.dots && this.options.showDots) {
          for (const p of sp.pts) {
            ctx.beginPath(); ctx.arc(X(p.x), yfn(p.y), 2.4, 0, Math.PI * 2);
            ctx.fillStyle = color; ctx.fill();
            ctx.strokeStyle = "#080c15"; ctx.lineWidth = 1.2; ctx.stroke();
          }
        }
      }

      // last values dots
      for (const sp of seriesPoints) {
        if (!sp.pts.length || sp.s.dots) continue;
        const p = sp.pts[sp.pts.length - 1];
        const x = X(p.x), y = (sp.axis === "right" ? YR : Y)(p.y);
        ctx.beginPath(); ctx.arc(x, y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = sp.s.color || PALETTE.yellow; ctx.fill();
      }

      // hover
      if (this.hoverX !== null) {
        const hx = Math.min(m.left + iw, Math.max(m.left, this.hoverX));
        const value = x0 + ((hx - m.left) / iw) * (x1 - x0);
        ctx.strokeStyle = "rgba(220,235,255,.22)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(hx, m.top); ctx.lineTo(hx, m.top + ih); ctx.stroke();
        let nearest = null;
        for (const sp of seriesPoints) {
          for (const p of sp.pts) {
            if (!nearest || Math.abs(p.x - value) < Math.abs(nearest.x - value)) nearest = p;
          }
        }
        if (nearest) {
          this.showTooltip(nearest.row, hx, W);
          for (const sp of seriesPoints) {
            if (!sp.pts.length) continue;
            let best = sp.pts[0];
            for (const p of sp.pts) if (Math.abs(p.x - nearest.x) < Math.abs(best.x - nearest.x)) best = p;
            if (Math.abs(best.x - nearest.x) > Math.max((x1 - x0) * .03, 1)) continue;
            ctx.beginPath(); ctx.arc(X(best.x), (sp.axis === "right" ? YR : Y)(best.y), 3.3, 0, Math.PI * 2);
            ctx.fillStyle = sp.s.color || PALETTE.yellow; ctx.fill();
            ctx.strokeStyle = "#080c15"; ctx.lineWidth = 1.5; ctx.stroke();
          }
        }
      }
    }

    hexAlpha(hex, alpha) {
      if (!hex.startsWith("#")) return hex;
      const h = hex.slice(1);
      const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
    }

    showTooltip(row, x, W) {
      if (!this.tooltip || !row) { this.hideTooltip(); return; }
      const step = row[this.options.xKey];
      let html = `<div class="tt-title">STEP ${fmt(step, 0)}</div>`;
      for (const s of this.options.series) {
        const v = row[s.key];
        if (v === null || v === undefined) continue;
        html += `<div class="tt-row"><span style="color:${s.color || PALETTE.yellow}">${s.label}</span><strong>${this.options.yFormat(v)}</strong></div>`;
      }
      this.tooltip.innerHTML = html;
      this.tooltip.style.display = "block";
      const tw = this.tooltip.offsetWidth || 130;
      const left = Math.min(W - tw - 4, Math.max(4, x + 12));
      this.tooltip.style.left = left + "px";
      this.tooltip.style.top = "8px";
    }

    hideTooltip() { if (this.tooltip) this.tooltip.style.display = "none"; }

    onMouseMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      this.hoverX = e.clientX - rect.left;
      this.draw();
    }

    destroy() { this.resizeObserver.disconnect(); }
  }

  window.NeonChart = NeonChart;
  window.chartFormat = fmt;
})();
