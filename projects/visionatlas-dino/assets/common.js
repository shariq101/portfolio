/* VisionAtlas · DINOv2 rung — shared instrumentation.
   Every value comes from a payload under data/.  Charts are drawn from those
   arrays; there is no synthetic fallback and no hand-written number. */
const VA = (() => {
  const cache = new Map();
  let site = null;
  let cards = null;
  let units = null;
  let unitsPromise = null;

  const NUM = new Intl.NumberFormat("en-US");
  const fmt = (n, d = 2) => {
    if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
    const x = Number(n);
    if (Math.abs(x) >= 1000) return NUM.format(Math.round(x));
    if (Math.abs(x) >= 100) return x.toFixed(0);
    return x.toFixed(d);
  };
  const pct = (n, d = 1, digits = true) => {
    if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
    return `${(Number(n) * 100).toFixed(d)}${digits ? "%" : ""}`;
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const el = (tag, attrs = {}, html = "") => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (k === "style") n.setAttribute("style", v);
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined) n.setAttribute(k, v);
    }
    n.innerHTML = html;
    return n;
  };
  const qs = (s, root = document) => root.querySelector(s);
  const qsa = (s, root = document) => Array.from(root.querySelectorAll(s));

  async function data(name) {
    if (!cache.has(name)) {
      cache.set(name, fetch(`data/${name}.json`, { cache: "no-store" }).then((r) => {
        if (!r.ok) throw new Error(`${name}.json: HTTP ${r.status}`);
        return r.json();
      }));
    }
    return cache.get(name);
  }

  async function loadSite() {
    if (site) return site;
    site = await data("site");
    return site;
  }

  async function loadCards() {
    if (cards) return cards;
    cards = await data("cards");
    return cards;
  }

  function loadUnits(onProgress) {
    if (units) return Promise.resolve(units);
    if (!unitsPromise) {
      unitsPromise = (async () => {
        const res = await fetch("data/units.jsonl", { cache: "no-store" });
        if (!res.ok) throw new Error(`units.jsonl: HTTP ${res.status}`);
        const total = Number(res.headers.get("content-length") || 0);
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "", got = 0, out = [];
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          got += value.length;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i).trim();
            buf = buf.slice(i + 1);
            if (line) {
              try { out.push(JSON.parse(line)); } catch (_) {}
            }
            if (out.length % 2000 === 0 && onProgress) onProgress(out.length, total ? got / total : 0);
          }
          if (onProgress) onProgress(out.length, total ? got / total : 0);
        }
        if (buf.trim()) { try { out.push(JSON.parse(buf)); } catch (_) {} }
        units = out;
        return out;
      })();
    }
    return unitsPromise;
  }

  function status(s) {
    const map = { supported: ["ok", "supported"], "not supported": ["no", "not supported"], underpowered: ["under", "underpowered"] };
    const [cls, label] = map[s] || ["note", s || "—"];
    return `<span class="status ${cls}">${esc(label)}</span>`;
  }
  function grade(g) {
    const labels = { 3: "verified", 2: "supported", 1: "weak", 0: "quiet" };
    const v = Number(g);
    return `<span class="grade g${v}">${labels[v] || "—"}</span>`;
  }
  const popChip = (p) => `<span class="pill ${p === "head" ? "head" : "neuron"}">${p}</span>`;
  const unitId = (p, b, x) => `dino/b${String(b).padStart(2, "0")}/${p === "head" ? "h" : "n"}${String(x).padStart(4, "0")}`;
  const imageUrl = (id) => `assets/img/${id}.jpg`;
  const panel = (title, cap, body, cls = "") => `<div class="panel ${cls}"><div class="ph"><h3>${title}</h3>${cap ? `<span class="cap">${cap}</span>` : ""}</div>${body}</div>`;

  // ---------------------------------------------------------------- tooltip
  let tipEl = null;
  function tip() {
    if (!tipEl) {
      tipEl = el("div", { class: "tip", id: "va-tip" });
      document.body.appendChild(tipEl);
    }
    return tipEl;
  }
  function showTip(html, x, y) {
    const t = tip();
    t.innerHTML = html;
    t.classList.add("on");
    const w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = `${Math.min(window.innerWidth - w - 10, x + 14)}px`;
    t.style.top = `${Math.min(window.innerHeight - h - 10, y + 14)}px`;
  }
  function hideTip() { if (tipEl) tipEl.classList.remove("on"); }

  // ---------------------------------------------------------------- colors
  const dark = (t) => {
    t = Math.max(0, Math.min(1, t));
    const stops = [[10, 13, 20], [30, 58, 66], [32, 130, 122], [117, 214, 120], [230, 255, 130]];
    const k = t * (stops.length - 1), i = Math.floor(k), f = k - i;
    const a = stops[Math.min(i, stops.length - 1)], b = stops[Math.min(i + 1, stops.length - 1)];
    return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(",")})`;
  };
  const div = (t) => Math.max(0, Math.min(1, (t + 1) / 2));
  const popColor = (p) => p === "head" ? "#d7a4ff" : "#63d9c4";
  const blockColor = (b, depth = 24) => {
    const t = depth <= 1 ? 0 : b / (depth - 1);
    return `hsl(${78 - 55 * t} 88% ${52 + 8 * Math.sin(t * Math.PI)}%)`;
  };

  // ---------------------------------------------------------------- line chart
  function lineChart(host, series, opts = {}) {
    host.innerHTML = "";
    const W = 640, H = opts.height || 210, M = { l: 46, r: 16, t: 16, b: 30 };
    const all = series.flatMap((s) => s.points.filter((p) => p && Number.isFinite(p.y)));
    if (!all.length) { host.innerHTML = `<div class="no-data">no data</div>`; return; }
    let xmin = Math.min(...all.map((p) => p.x)), xmax = Math.max(...all.map((p) => p.x));
    if (opts.xMin !== undefined) xmin = opts.xMin;
    if (opts.xMax !== undefined) xmax = opts.xMax;
    if (xmin === xmax) { xmin -= 1; xmax += 1; }
    let ymin = Math.min(...all.map((p) => p.y)), ymax = Math.max(...all.map((p) => p.y));
    if (opts.yMin !== undefined) ymin = opts.yMin;
    if (opts.yMax !== undefined) ymax = opts.yMax;
    if (opts.zero) { ymin = Math.min(0, ymin); ymax = Math.max(0, ymax); }
    const pad = (ymax - ymin) * 0.08 || Math.abs(ymax || 1) * 0.1;
    if (opts.yMin === undefined) ymin -= pad;
    if (opts.yMax === undefined) ymax += pad;
    const X = (x) => M.l + ((x - xmin) / (xmax - xmin)) * (W - M.l - M.r);
    const Y = (y) => H - M.b - ((y - ymin) / (ymax - ymin)) * (H - M.t - M.b);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "chart");
    const add = (tag, attrs, html) => {
      const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      if (html !== undefined) n.textContent = html;
      svg.appendChild(n); return n;
    };
    for (let i = 0; i <= 4; i++) {
      const y = ymin + (i / 4) * (ymax - ymin);
      add("line", { x1: M.l, x2: W - M.r, y1: Y(y), y2: Y(y), class: "gridline" });
      add("text", { x: M.l - 7, y: Y(y) + 3, "text-anchor": "end", class: "axis" }, fmt(y, opts.yDigits ?? 2));
    }
    const xticks = opts.xTicks || 6;
    for (let i = 0; i <= xticks; i++) {
      const x = xmin + (i / xticks) * (xmax - xmin);
      add("text", { x: X(x), y: H - 8, "text-anchor": "middle", class: "axis" }, opts.xFormat ? opts.xFormat(x) : fmt(x, 0));
      if (opts.xGrid) add("line", { x1: X(x), x2: X(x), y1: M.t, y2: H - M.b, class: "gridline" });
    }
    add("line", { x1: M.l, x2: M.l, y1: M.t, y2: H - M.b, class: "axis" });
    add("line", { x1: M.l, x2: W - M.r, y1: H - M.b, y2: H - M.b, class: "axis" });
    if (opts.yLabel) add("text", { x: 10, y: M.t + 4, class: "axis", transform: `rotate(-90 10 ${M.t + 4})` }, opts.yLabel);
    if (opts.xLabel) add("text", { x: W - M.r, y: H - 8, class: "axis", "text-anchor": "end" }, opts.xLabel);
    if (opts.band) {
      const [lo, hi] = opts.band;
      add("rect", { x: M.l, y: Y(hi), width: W - M.l - M.r, height: Math.max(0, Y(lo) - Y(hi)), fill: "rgba(184,242,74,.05)" });
    }
    if (opts.chance !== undefined) {
      add("line", { x1: M.l, x2: W - M.r, y1: Y(opts.chance), y2: Y(opts.chance), stroke: "#f0b45e", "stroke-dasharray": "4 4", "stroke-width": 1 });
      add("text", { x: W - M.r - 3, y: Y(opts.chance) - 4, "text-anchor": "end", class: "axis", fill: "#f0b45e" }, `chance ${fmt(opts.chance, 2)}`);
    }
    series.forEach((s, si) => {
      const pts = s.points.filter((p) => p && Number.isFinite(p.y)).sort((a, b) => a.x - b.x);
      if (!pts.length) return;
      const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
      add("path", { d, fill: "none", stroke: s.color || "#b8f24a", "stroke-width": s.width || 1.8, opacity: s.opacity ?? 1, "stroke-linejoin": "round" });
      if (opts.dots !== false && pts.length <= 32) {
        pts.forEach((p) => add("circle", { cx: X(p.x), cy: Y(p.y), r: 2.1, fill: s.color || "#b8f24a", stroke: "#0a0c11", "stroke-width": 1 }));
      }
      if (opts.best !== undefined && si === 0) {
        const p = pts.find((q) => q.x === opts.best);
        if (p) add("circle", { cx: X(p.x), cy: Y(p.y), r: 5, fill: "none", stroke: "#f0b45e", "stroke-width": 1.5 });
      }
    });
    const cross = add("line", { x1: 0, x2: 0, y1: M.t, y2: H - M.b, stroke: "#b8f24a", "stroke-width": 1, opacity: 0, "pointer-events": "none" });
    const hit = add("rect", { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b, fill: "transparent", style: "cursor:crosshair" });
    hit.addEventListener("mousemove", (ev) => {
      const r = svg.getBoundingClientRect();
      const px = (ev.clientX - r.left) / r.width * W;
      const xv = xmin + ((px - M.l) / (W - M.l - M.r)) * (xmax - xmin);
      let best = null;
      series.forEach((s) => s.points.forEach((p) => {
        if (!p || !Number.isFinite(p.y)) return;
        if (!best || Math.abs(p.x - xv) < Math.abs(best.p.x - xv)) best = { s, p };
      }));
      if (!best) return;
      cross.setAttribute("x1", X(best.p.x)); cross.setAttribute("x2", X(best.p.x)); cross.setAttribute("opacity", .55);
      showTip(`<b>${esc(opts.xFormat ? opts.xFormat(best.p.x) : best.p.x)}</b><br>` +
        series.map((s) => {
          const p = s.points.find((q) => q && q.x === best.p.x);
          return p && Number.isFinite(p.y) ? `${esc(s.name)} <b style="color:${s.color || "#b8f24a"}">${fmt(p.y, opts.yDigits ?? 3)}</b>` : "";
        }).filter(Boolean).join("<br>"), ev.clientX, ev.clientY);
    });
    hit.addEventListener("mouseleave", () => { cross.setAttribute("opacity", 0); hideTip(); });
    if (opts.onClick) hit.addEventListener("click", (ev) => {
      const r = svg.getBoundingClientRect();
      const px = (ev.clientX - r.left) / r.width * W;
      const xv = xmin + ((px - M.l) / (W - M.l - M.r)) * (xmax - xmin);
      opts.onClick(Math.round(xv));
    });
    host.appendChild(svg);
    if (opts.legend !== false && series.length > 1) {
      const lg = el("div", { class: "legend-inline" }, series.map((s) => `<span><i style="background:${s.color || "#b8f24a"}"></i>${esc(s.name)}</span>`).join(""));
      host.appendChild(lg);
    }
  }

  // ---------------------------------------------------------------- bars
  function barChart(host, items, opts = {}) {
    host.innerHTML = "";
    const max = Math.max(...items.map((i) => Math.abs(i.value || 0)), 1e-9);
    const wrap = el("div", { style: "display:grid;gap:7px" });
    items.forEach((it) => {
      const row = el("div", { style: "display:grid;grid-template-columns:minmax(90px,1.1fr) 1fr auto;gap:9px;align-items:center;cursor:" + (opts.onClick ? "pointer" : "default") });
      const lab = el("div", { style: "font-family:var(--mono);font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis" }, esc(it.label));
      const bar = el("div", { style: "height:6px;background:#161a21;position:relative" });
      const fill = el("i", { style: `position:absolute;left:0;top:0;bottom:0;width:${Math.max(1, Math.abs(it.value || 0) / max * 100)}%;background:${it.color || "var(--signal)"};opacity:.9` });
      bar.appendChild(fill);
      const val = el("div", { style: "font-family:var(--mono);font-size:10px;color:var(--paper-2);text-align:right;min-width:44px" }, fmt(it.value, opts.digits ?? 3));
      row.append(lab, bar, val);
      row.addEventListener("mouseenter", (e) => showTip(`<b>${esc(it.label)}</b>${it.note ? `<br>${esc(it.note)}` : ""}<br>${fmt(it.value, opts.digits ?? 4)}`, e.clientX, e.clientY));
      row.addEventListener("mouseleave", hideTip);
      if (opts.onClick) row.addEventListener("click", () => opts.onClick(it));
      wrap.appendChild(row);
    });
    host.appendChild(wrap);
  }

  // ---------------------------------------------------------------- heatmap
  function heatmap(host, opts) {
    host.innerHTML = "";
    const rows = opts.rows, cols = opts.cols, vals = opts.values;
    const flat = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = vals[r] ? vals[r][c] : null;
      if (v !== null && v !== undefined && Number.isFinite(Number(v))) flat.push(Number(v));
    }
    if (!flat.length) { host.innerHTML = `<div class="no-data">no matrix</div>`; return; }
    const lo = opts.min ?? Math.min(...flat), hi = opts.max ?? Math.max(...flat);
    const span = hi - lo || 1;
    const grid = el("div", { style: `display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:${opts.gap ?? 1}px;background:var(--rule);border:1px solid var(--rule);padding:1px;overflow:auto` });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = vals[r] ? vals[r][c] : null;
      const ok = v !== null && v !== undefined && Number.isFinite(Number(v));
      const t = ok ? (Number(v) - lo) / span : 0;
      const cell = el("div", {
        style: `background:${ok ? dark(t) : "#0d1016"};aspect-ratio:${opts.aspect || "0.42"};min-height:${opts.cellH || 8}px;cursor:${opts.onClick || opts.onHover ? "pointer" : "default"};opacity:${ok ? 1 : .4}`,
      });
      cell.dataset.r = r; cell.dataset.c = c;
      const title = `${opts.rowLabel ? opts.rowLabel(r) : "row " + r} · ${opts.colLabel ? opts.colLabel(c) : "col " + c}: ${ok ? fmt(v, opts.digits ?? 3) : "—"}`;
      cell.addEventListener("mousemove", (e) => {
        showTip(esc(title), e.clientX, e.clientY);
        if (opts.onHover) opts.onHover(r, c, v, e);
      });
      cell.addEventListener("mouseleave", () => { hideTip(); if (opts.onHover) opts.onHover(null); });
      if (opts.onClick) cell.addEventListener("click", () => opts.onClick(r, c, v));
      grid.appendChild(cell);
    }
    host.appendChild(grid);
    if (opts.rowLabels) {
      const labs = el("div", { style: `display:grid;grid-template-columns:repeat(${cols},1fr);gap:1px;margin-top:3px` });
      if (cols <= 8) for (let c = 0; c < cols; c++) labs.appendChild(el("div", { style: "font-family:var(--mono);font-size:8px;color:var(--faint);text-align:center" }, esc(opts.colLabel ? opts.colLabel(c) : c)));
      host.appendChild(labs);
    }
    if (opts.legend !== false) {
      const lg = el("div", { class: "legend-inline" }, `<span>low</span><span style="width:90px;height:7px;background:linear-gradient(90deg,${dark(0)},${dark(.3)},${dark(.6)},${dark(1)})"></span><span>high</span><span style="margin-left:auto">${fmt(lo, 2)} → ${fmt(hi, 2)}</span>`);
      host.appendChild(lg);
    }
  }

  // ---------------------------------------------------------------- scatter
  function scatter(host, points, opts = {}) {
    host.innerHTML = "";
    if (!points || !points.length) { host.innerHTML = `<div class="no-data">no data</div>`; return; }
    const W = 660, H = opts.height || 330, M = { l: 48, r: 16, t: 18, b: 38 };
    const cv = el("canvas");
    cv.width = W * 2; cv.height = H * 2;
    cv.style.width = "100%"; cv.style.height = "auto";
    const box = el("div", { style: "position:relative" }); box.appendChild(cv); host.appendChild(box);
    const ctx = cv.getContext("2d");
    let xmin = Math.min(...points.map((p) => p.x)), xmax = Math.max(...points.map((p) => p.x));
    let ymin = Math.min(...points.map((p) => p.y)), ymax = Math.max(...points.map((p) => p.y));
    if (opts.xMin !== undefined) xmin = opts.xMin; if (opts.xMax !== undefined) xmax = opts.xMax;
    if (opts.yMin !== undefined) ymin = opts.yMin; if (opts.yMax !== undefined) ymax = opts.yMax;
    if (xmin === xmax) { xmin -= 1; xmax += 1; } if (ymin === ymax) { ymin -= 1; ymax += 1; }
    const xp = (xmax - xmin) * .06 || 1, yp = (ymax - ymin) * .08 || 1;
    if (opts.xMin === undefined) { xmin -= xp; xmax += xp; } if (opts.yMin === undefined) { ymin -= yp; ymax += yp; }
    const X = (x) => M.l + (x - xmin) / (xmax - xmin) * (W - M.l - M.r);
    const Y = (y) => H - M.b - (y - ymin) / (ymax - ymin) * (H - M.t - M.b);
    let hi = null;
    const draw = () => {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.font = "9px ui-monospace, monospace"; ctx.fillStyle = "#646a78";
      for (let i = 0; i <= 4; i++) {
        const y = ymin + (i / 4) * (ymax - ymin), yy = Y(y);
        ctx.strokeStyle = "#171b21"; ctx.beginPath(); ctx.moveTo(M.l, yy); ctx.lineTo(W - M.r, yy); ctx.stroke();
        ctx.fillText(fmt(y, opts.yDigits ?? 2), 4, yy + 3);
      }
      for (let i = 0; i <= 5; i++) {
        const x = xmin + (i / 5) * (xmax - xmin), xx = X(x);
        ctx.strokeStyle = "#171b21"; ctx.beginPath(); ctx.moveTo(xx, M.t); ctx.lineTo(xx, H - M.b); ctx.stroke();
        ctx.fillText(opts.xFormat ? opts.xFormat(x) : fmt(x, 2), xx - 10, H - 12);
      }
      if (xmin < 0 && xmax > 0) { ctx.strokeStyle = "#2c323c"; ctx.beginPath(); ctx.moveTo(X(0), M.t); ctx.lineTo(X(0), H - M.b); ctx.stroke(); }
      if (ymin < 0 && ymax > 0) { ctx.strokeStyle = "#2c323c"; ctx.beginPath(); ctx.moveTo(M.l, Y(0)); ctx.lineTo(W - M.r, Y(0)); ctx.stroke(); }
      if (opts.diagonal) {
        const lo = Math.max(xmin, ymin), hi2 = Math.min(xmax, ymax);
        ctx.strokeStyle = "rgba(184,242,74,.28)"; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(X(lo), Y(lo)); ctx.lineTo(X(hi2), Y(hi2)); ctx.stroke(); ctx.setLineDash([]);
      }
      points.forEach((p, i) => {
        const color = opts.color ? opts.color(p) : (p.color || "#b8f24a");
        ctx.fillStyle = color; ctx.globalAlpha = p.alpha ?? .72;
        const r = (p.r || opts.r || 2.2) * (hi === p ? 1.8 : 1);
        ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), r, 0, 7); ctx.fill();
        if (hi === p) { ctx.globalAlpha = 1; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2; ctx.stroke(); }
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#646a78";
      if (opts.xLabel) ctx.fillText(opts.xLabel, W - M.r - 20, H - 2);
      if (opts.yLabel) { ctx.save(); ctx.translate(7, M.t + 6); ctx.rotate(-Math.PI / 2); ctx.fillText(opts.yLabel, 0, 0); ctx.restore(); }
    };
    draw();
    const nearest = (ev) => {
      const r = cv.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width * W, y = (ev.clientY - r.top) / r.height * H;
      let best = null, d = 14 * 14;
      points.forEach((p) => { const dx = X(p.x) - x, dy = Y(p.y) - y, dd = dx * dx + dy * dy; if (dd < d) { d = dd; best = p; } });
      return best;
    };
    cv.addEventListener("mousemove", (ev) => {
      const p = nearest(ev);
      if (p !== hi) { hi = p; draw(); }
      if (p) showTip(opts.tip ? opts.tip(p) : `<b>${esc(p.label || "")}</b><br>x ${fmt(p.x, 3)} · y ${fmt(p.y, 3)}`, ev.clientX, ev.clientY);
      else hideTip();
    });
    cv.addEventListener("mouseleave", () => { hi = null; draw(); hideTip(); });
    if (opts.onClick) cv.addEventListener("click", (ev) => { const p = nearest(ev); if (p) opts.onClick(p); });
    const lg = el("div", { class: "legend-inline" });
    (opts.legend || []).forEach((l) => lg.appendChild(el("span", { html: `<i style="background:${l.color}"></i>${esc(l.label)}` })));
    if ((opts.legend || []).length) host.appendChild(lg);
  }

  // ---------------------------------------------------------------- token grid
  function tokenGrid(host, values, opts = {}) {
    host.innerHTML = "";
    const grid = el("div", { class: "tokgrid" });
    const n = Math.min(256, values.length);
    const flat = values.slice(0, 256).filter((v) => Number.isFinite(Number(v)));
    const lo = Math.min(...flat), hi = Math.max(...flat), span = hi - lo || 1;
    for (let i = 0; i < 256; i++) {
      const v = values[i];
      const b = el("button", { class: (opts.outliers || []).includes(i) ? "outlier" : "", title: `${opts.label || "patch"} ${i} · r${Math.floor(i / 16)} c${i % 16} · ${fmt(v, 3)}` });
      b.style.background = Number.isFinite(Number(v)) ? dark((Number(v) - lo) / span) : "#0c0f14";
      if (opts.selected === i) b.classList.add("on");
      b.addEventListener("click", () => opts.onPick ? opts.onPick(i) : null);
      b.addEventListener("mousemove", (e) => showTip(`<b>patch ${i}</b> · r${Math.floor(i / 16)} c${i % 16}<br>norm ${fmt(v, 4)}`, e.clientX, e.clientY));
      b.addEventListener("mouseleave", hideTip);
      grid.appendChild(b);
    }
    host.appendChild(grid);
  }

  function mapTile(values, opts = {}) {
    const vals = Array.isArray(values) ? values : (values.v || []);
    const flat = vals.filter((v) => Number.isFinite(Number(v)));
    const lo = opts.min ?? Math.min(...flat), hi = opts.max ?? Math.max(...flat), span = hi - lo || 1;
    const g = el("div", { class: "mapgrid", style: opts.size ? `width:${opts.size}px` : "" });
    for (let i = 0; i < 256; i++) {
      const v = vals[i];
      const c = el("i");
      c.style.background = Number.isFinite(Number(v)) ? dark((Number(v) - lo) / span) : "#0b0e12";
      c.title = `${fmt(v, 3)}`;
      g.appendChild(c);
    }
    return g;
  }

  function tokenLabel(block, token, reg) {
    if (token === 0) return "CLS";
    if (reg && token < 1 + reg) return `REG ${token}`;
    const p = token - 1 - (reg || 0);
    return `patch ${p} · r${Math.floor(p / 16)} c${p % 16}`;
  }

  // ---------------------------------------------------------------- drawer
  let drawer = null;
  function ensureDrawer() {
    if (!drawer) {
      drawer = el("div", { class: "drawer", id: "va-drawer" });
      drawer.innerHTML = `<div class="drawer-in"><button class="close" id="va-close">×</button><div id="va-drawer-body"></div></div>`;
      document.body.appendChild(drawer);
      drawer.addEventListener("click", (e) => { if (e.target === drawer) closeDrawer(); });
      qs("#va-close", drawer).addEventListener("click", closeDrawer);
    }
    return drawer;
  }
  function openDrawer(html) {
    const d = ensureDrawer();
    qs("#va-drawer-body", d).innerHTML = html;
    d.classList.add("on");
    document.body.style.overflow = "hidden";
  }
  function closeDrawer() {
    if (drawer) drawer.classList.remove("on");
    document.body.style.overflow = "";
  }

  async function unitDrawer(id) {
    const c = await loadCards();
    const card = (c.cards || []).find((x) => x.i === id);
    if (!card) { openDrawer(`<h3>${esc(id)}</h3><p class="muted">No curated card for this unit in this run.</p>`); return; }
    const top = (card.top || []).map((t) => {
      const row = Math.floor((t.tok ?? 0) / 16), col = (t.tok ?? 0) % 16;
      return `<figure class="imgcell" style="aspect-ratio:1">
        <img src="${imageUrl(t.img)}" alt="${esc(t.label || "")}" loading="lazy">
        <span class="cell" style="left:${col / 16 * 100}%;top:${row / 16 * 100}%;width:${100 / 16}%;height:${100 / 16}%"></span>
        <span class="lbl">${esc(t.img)} · ${esc(t.label || "")}</span></figure>`;
    }).join("");
    openDrawer(`
      <h3>${esc(card.i)}</h3>
      <div class="sub">${esc(card.p)} · block ${card.b} · index ${card.x} · ${grade(card.grade)}</div>
      <div class="mini">
        <div class="m"><div class="k">activation</div><div class="v">${fmt(card.act, 3)}</div></div>
        <div class="m"><div class="k">entropy</div><div class="v">${fmt(card.ent, 2)}</div></div>
        <div class="m"><div class="k">detect AUC</div><div class="v">${fmt(card.auc, 3)}</div></div>
        <div class="m"><div class="k">surrogate effect</div><div class="v">${fmt(card.eff, 4)}</div></div>
        <div class="m"><div class="k">exact effect</div><div class="v">${fmt(card.exact, 4)}</div></div>
        <div class="m"><div class="k">concept IoU</div><div class="v">${fmt(card.iou, 3)}</div></div>
      </div>
      <div class="cap" style="margin:14px 0 6px">patch map · final-block normalised activation</div>
      ${mapTile(card.map || { v: [] }).outerHTML}
      <div class="cap" style="margin:14px 0 6px">top stimuli</div>
      <div class="stimrow">${top || `<div class="no-data">no stimuli recorded</div>`}</div>
      <div class="callout" style="margin-top:14px">${card.gl === "verified" ? "This unit passed every probe: detect, write, concept and exact ablation." : "The card is a summary; open the experiment pages to see the tests behind its grade."} Flags: ${(card.flags || []).map((f) => `<span class="chip tiny">${esc(f)}</span>`).join(" ") || "none"}.</div>
    `);
  }

  function bindUnitLinks(root = document) {
    root.querySelectorAll("[data-unit]").forEach((a) => {
      if (a.dataset.bound) return;
      a.dataset.bound = "1";
      a.addEventListener("click", (e) => { e.preventDefault(); unitDrawer(a.dataset.unit); });
    });
  }

  const NAV = [
    ["index", "Overview"], ["census", "Census"], ["tokens", "Tokens"], ["spatial", "Spatial"],
    ["probes", "Probes"], ["causal", "Causal"], ["concepts", "Concepts"],
    ["experiments", "Experiments"], ["crossrung", "Cross-rung"], ["methods", "Methods"],
  ];
  function nav(page) {
    const host = qs("[data-va-nav]");
    if (!host) return;
    host.className = "nav";
    host.innerHTML = `<div class="nav-in">
      <a class="brand plain" href="index.html"><span class="mark">VisionAtlas</span><span class="rung">rung 7 · DINOv2 ViT-L/14</span></a>
      <div class="nav-links">${NAV.map(([k, l]) => `<a href="${k}.html" data-page="${k}" class="${k === page ? "on" : ""}">${l}</a>`).join("")}</div>
      <div class="nav-meta" id="nav-meta">loading…</div></div>`;
  }
  function footer() {
    const host = qs("[data-va-foot]");
    if (!host) return;
    host.className = "wrap";
    host.innerHTML = `<div>VisionAtlas rung 7 · DINOv2 ViT-L/14 base + registers · every figure generated by <code>vision_atlas/</code> from an artifact in the run manifest.</div>
      <div style="margin-top:8px"><a href="methods.html">Methods &amp; limits</a> · <a href="experiments.html">Pre-registration</a> · <a href="data/units.jsonl" download>units.jsonl</a> · <a href="data/cards.json" download>cards.json</a></div>`;
  }

  async function init(page) {
    document.body.dataset.page = page;
    nav(page);
    footer();
    try {
      const s = await loadSite();
      qsa("[data-page]").forEach((a) => a.classList.toggle("on", a.dataset.page === page));
      const nm = qs("#nav-meta");
      if (nm) nm.textContent = `${fmt(s.headline.units, 0)} units`;
      qsa("[data-run]").forEach((n) => n.textContent = s.meta.generated || "—");
      qsa("[data-corpus]").forEach((n) => n.textContent = `${fmt(s.meta.n_images, 0)} images · ${Object.keys(s.meta.split || {}).join(" / ")}`);
      qsa("[data-model]").forEach((n) => n.textContent = s.meta.name || "DINOv2 ViT-L/14");
      qsa("[data-rung]").forEach((n) => n.textContent = `rung ${s.meta.rung || 7}`);
      document.querySelectorAll("[data-site-key]").forEach((n) => {
        const path = n.dataset.siteKey.split(".");
        let v = s;
        for (const k of path) v = v?.[k];
        n.textContent = typeof v === "number" ? fmt(v, n.dataset.digits ? Number(n.dataset.digits) : 2) : (v ?? "—");
      });
      return s;
    } catch (e) {
      console.error(e);
      const nm = qs("#nav-meta");
      if (nm) nm.textContent = "data missing";
      return null;
    }
  }

  return {
    fmt, pct, esc, el, qs, qsa, data, loadSite, loadCards, loadUnits, imageUrl, unitId,
    status, grade, popChip, panel, lineChart, barChart, heatmap, scatter, tokenGrid, mapTile,
    tokenLabel, openDrawer, closeDrawer, unitDrawer, bindUnitLinks, init, nav, footer, showTip, hideTip,
    dark, popColor, blockColor, tip,
  };
})();
window.VA = VA;
