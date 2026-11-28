/* Shared instrumentation for the ResNet-50 Lab Atlas. No framework, no build step. */
const A = (() => {
  const fmt = (n, d = 0) => (n === null || n === undefined || Number.isNaN(n))
    ? "—" : Number(n).toLocaleString("en-US", {maximumFractionDigits: d, minimumFractionDigits: d});
  const sci = (n, d = 2) => {
    if (n === null || n === undefined || Number.isNaN(n)) return "—";
    const a = Math.abs(n);
    if (a === 0) return "0";
    if (a >= 0.01 && a < 1000) return fmt(n, d);
    return Number(n).toExponential(1).replace("e", "e");
  };
  const pct = (n, d = 1) => (n === null || n === undefined) ? "—" : fmt(n * 100, d) + "%";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const stageColor = s => ["#d9ff4b", "#6ee7b7", "#7cc4ff", "#a78bfa", "#ff9d6b"][+s] || "#8a8780";
  const roleColor = r => ({template: "#6ee7b7", mixture: "#ff9d6b", "global_context": "#7cc4ff", subtractive: "#a78bfa"}[r] || "#8a8780");
  const tip = () => {
    let el = document.querySelector(".tooltip");
    if (!el) { el = document.createElement("div"); el.className = "tooltip"; document.body.appendChild(el); }
    return el;
  };
  const bindTips = (root = document) => {
    root.querySelectorAll("[data-tip]").forEach(n => {
      n.addEventListener("mousemove", e => {
        const t = tip(); t.textContent = n.dataset.tip; t.style.display = "block";
        t.style.left = Math.min(e.clientX + 12, innerWidth - t.offsetWidth - 8) + "px";
        t.style.top = (e.clientY + 14) + "px";
      });
      n.addEventListener("mouseleave", () => tip().style.display = "none");
    });
  };
  const json = async p => (await fetch(p, {cache: "no-store"})).json();
  const jsonl = async p => (await fetch(p, {cache: "no-store"})).text()
    .then(t => t.split("\n").filter(Boolean).map(l => JSON.parse(l)));

  // ---- SVG helpers ---------------------------------------------------------
  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (w, h) => {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", `0 0 ${w} ${h}`);
    s.setAttribute("class", "chart");
    s.setAttribute("preserveAspectRatio", "xMidYMid meet");
    return s;
  };
  const mk = (tag, attrs = {}, text = null) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text !== null) n.textContent = text;
    return n;
  };
  const niceTicks = (lo, hi, n = 4) => {
    if (!(hi > lo)) { hi = lo + 1; }
    const span = hi - lo, step0 = Math.pow(10, Math.floor(Math.log10(span / n)));
    const err = span / n / step0;
    const step = step0 * (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1);
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  };
  const axes = (svg, box, xs, ys, o = {}) => {
    const {l = 48, r = 14, t = 14, b = 34} = o;
    const x0 = box.x ?? l, y0 = box.y ?? t;
    const w = box.w ?? (box.W - l - r), h = box.h ?? (box.H - t - b);
    svg.appendChild(mk("rect", {x: x0, y: y0, width: w, height: h, fill: "none", class: "axis"}));
    const xt = o.xTicks || niceTicks(xs[0], xs[1], o.xN || 5);
    const yt = o.yTicks || niceTicks(ys[0], ys[1], o.yN || 4);
    xt.forEach(v => {
      const px = x0 + (v - xs[0]) / (xs[1] - xs[0] || 1) * w;
      svg.appendChild(mk("line", {x1: px, y1: y0, x2: px, y2: y0 + h, class: "gridline"}));
      svg.appendChild(mk("text", {x: px, y: y0 + h + 14, "text-anchor": "middle"},
        o.xFmt ? o.xFmt(v) : fmt(v)));
    });
    yt.forEach(v => {
      const py = y0 + h - (v - ys[0]) / (ys[1] - ys[0] || 1) * h;
      svg.appendChild(mk("line", {x1: x0, y1: py, x2: x0 + w, y2: py, class: "gridline"}));
      svg.appendChild(mk("text", {x: x0 - 8, y: py + 3, "text-anchor": "end"},
        o.yFmt ? o.yFmt(v) : fmt(v)));
    });
    if (o.xLabel) svg.appendChild(mk("text", {x: x0 + w / 2, y: y0 + h + 28, "text-anchor": "middle"}, o.xLabel));
    if (o.yLabel) {
      const tx = mk("text", {x: 12, y: y0 + h / 2, "text-anchor": "middle",
        transform: `rotate(-90 12 ${y0 + h / 2})`}, o.yLabel);
      svg.appendChild(tx);
    }
    return {x0, y0, w, h, X: v => x0 + (v - xs[0]) / (xs[1] - xs[0] || 1) * w,
      Y: v => y0 + h - (v - ys[0]) / (ys[1] - ys[0] || 1) * h};
  };

  const scatter = (host, pts, o = {}) => {
    const W = o.W || 760, H = o.H || 330;
    const svg = svgEl(W, H); host.innerHTML = ""; host.appendChild(svg);
    const tx = v => o.xLog ? Math.log10(Math.max(v, 1e-9)) : v;
    const ty = v => o.yLog ? Math.log10(Math.max(v, 1e-9)) : v;
    if (o.xLog) o = {...o, xFmt: o.xFmt || (v => A.fmt(Math.pow(10, v), v < 0 ? 2 : 0))};
    const xs = [o.xMin ?? Math.min(...pts.map(p => tx(p.x))), o.xMax ?? Math.max(...pts.map(p => tx(p.x)))];
    const ys = [o.yMin ?? Math.min(...pts.map(p => ty(p.y))), o.yMax ?? Math.max(...pts.map(p => ty(p.y)))];
    const pad = (v, d) => v === 0 ? d : Math.abs(v) * 0.05 + d;
    const xs2 = [xs[0] - pad(xs[0], (xs[1] - xs[0]) * .03 || 1), xs[1] + pad(xs[1], (xs[1] - xs[0]) * .03 || 1)];
    const ys2 = [ys[0] - pad(ys[0], (ys[1] - ys[0]) * .05 || 1), ys[1] + pad(ys[1], (ys[1] - ys[0]) * .05 || 1)];
    const ax = axes(svg, {W, H}, xs2, ys2, o);
    pts.forEach(p => {
      const c = mk("circle", {cx: ax.X(tx(p.x)), cy: ax.Y(ty(p.y)), r: (p.r || o.r || 2.2),
        fill: p.c || o.c || "#d9ff4b", opacity: p.o ?? o.opacity ?? .65, class: "pt"});
      if (p.tip || o.tip) c.setAttribute("data-tip", p.tip || o.tip(p));
      svg.appendChild(c);
    });
    if (o.refLine !== undefined) {
      const y = ax.Y(o.refLine);
      svg.appendChild(mk("line", {x1: ax.x0, y1: y, x2: ax.x0 + ax.w, y2: y,
        stroke: "#ff7a59", "stroke-dasharray": "4 4", opacity: .55}));
    }
    bindTips(host);
    return svg;
  };

  const hist = (host, values, o = {}) => {
    const W = o.W || 760, H = o.H || 260;
    const svg = svgEl(W, H); host.innerHTML = ""; host.appendChild(svg);
    const v = values.filter(x => x !== null && x !== undefined && Number.isFinite(x));
    if (!v.length) return svg;
    const lo = o.xMin ?? Math.min(...v), hi = o.xMax ?? Math.max(...v);
    const nb = o.bins || 36;
    const bins = Array(nb).fill(0);
    v.forEach(x => { const i = Math.min(nb - 1, Math.floor((x - lo) / (hi - lo || 1) * nb)); bins[i]++; });
    const ax = axes(svg, {W, H}, [lo, hi], [0, Math.max(...bins) * 1.08],
      {...o, yN: 3, yFmt: t => fmt(t)});
    const bw = ax.w / nb;
    bins.forEach((n, i) => {
      if (!n) return;
      const r = mk("rect", {x: ax.x0 + i * bw + .5, y: ax.Y(n), width: Math.max(1, bw - 1),
        height: ax.Y(0) - ax.Y(n), fill: o.color || "#d9ff4b", opacity: .55, class: "pt"});
      svg.appendChild(r);
    });
    bindTips(host);
    return svg;
  };

  const hbar = (host, rows, o = {}) => {
    const W = o.W || 760, rowH = o.rowH || 24, H = rows.length * rowH + 20;
    const svg = svgEl(W, H); host.innerHTML = ""; host.appendChild(svg);
    const max = o.max || Math.max(...rows.map(r => r.v), 1e-9);
    const labelW = o.labelW || 190, x0 = labelW, w = W - labelW - 74;
    rows.forEach((r, i) => {
      const y = i * rowH + 8;
      svg.appendChild(mk("text", {x: 0, y: y + 8}, r.k));
      svg.appendChild(mk("rect", {x: x0, y: y, width: w, height: 8, fill: "#171b21"}));
      svg.appendChild(mk("rect", {x: x0, y: y, width: Math.max(0, r.v / max * w), height: 8,
        fill: r.c || o.color || "#d9ff4b", opacity: .85}));
      svg.appendChild(mk("text", {x: x0 + w + 8, y: y + 8}, o.fmt ? o.fmt(r.v) : fmt(r.v, 3)));
    });
    return svg;
  };

  const heat = (host, grid, o = {}) => {
    // CSS grid heatmap (crisp, scalable, no canvas)
    const flat = grid.flat();
    const lo = o.min ?? Math.min(...flat), hi = o.max ?? Math.max(...flat);
    const n = grid.length, m = grid[0].length;
    host.innerHTML = "";
    const g = document.createElement("div");
    g.className = "heat";
    g.style.gridTemplateColumns = `repeat(${m}, ${o.cell || 20}px)`;
    flat.forEach(v => {
      const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
      const c = o.color ? o.color(t) : `rgba(217,255,75,${(0.04 + t * 0.96).toFixed(3)})`;
      const i = document.createElement("i");
      i.style.background = c;
      if (o.tip) i.dataset.tip = o.tip(v);
      g.appendChild(i);
    });
    host.appendChild(g);
    bindTips(host);
    return g;
  };

  const line = (host, series, o = {}) => {
    const W = o.W || 760, H = o.H || 300;
    const svg = svgEl(W, H); host.innerHTML = ""; host.appendChild(svg);
    const allX = series.flatMap(s => s.pts.map(p => p.x));
    const allY = series.flatMap(s => s.pts.map(p => p.y));
    const ax = axes(svg, {W, H}, [Math.min(...allX), Math.max(...allX)],
      [o.yMin ?? Math.min(...allY, 0), o.yMax ?? Math.max(...allY) * 1.05],
      {...o, yN: 4});
    series.forEach(s => {
      const d = s.pts.map((p, i) => `${i ? "L" : "M"}${ax.X(p.x).toFixed(1)},${ax.Y(p.y).toFixed(1)}`).join(" ");
      svg.appendChild(mk("path", {d, fill: "none", stroke: s.c || "#d9ff4b",
        "stroke-width": s.w || 1.8, opacity: .9}));
      s.pts.forEach(p => svg.appendChild(mk("circle", {cx: ax.X(p.x), cy: ax.Y(p.y), r: 2.4,
        fill: s.c || "#d9ff4b", class: "pt"})));
    });
    return svg;
  };

  return {fmt, sci, pct, esc, json, jsonl, scatter, hist, hbar, heat, line,
    bindTips, stageColor, roleColor, niceTicks};
})();
