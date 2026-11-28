/* ------------------------------------------------------------------
   Style Vectors — figure layer.
   Every mark here is drawn from assets/data.json, which is written by
   the experiment pipeline. No numbers are typed into this file.
------------------------------------------------------------------- */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NF = new Intl.NumberFormat("en-US");

const C = {
  ink: "#17160f", soft: "#35332a", muted: "#787364", faint: "#a49e8c",
  rule: "#ddd5c2", ruleStrong: "#c4baa2", paper: "#f6f2e8", paper2: "#fbf8f1",
  teal: "#14635c", rust: "#a94c26", gold: "#a8811a", violet: "#5c5185",
};

const svgEl = (name, attrs = {}) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
const node = (tag, attrs = {}, kids = []) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c != null) e.append(c);
  return e;
};

/* ---------------------------------------------------------------- hover card */
const hc = $("#hovercard");
function bindHover(target, html) {
  const show = (ev) => {
    hc.innerHTML = html();
    hc.classList.add("on");
    const pad = 14;
    const r = hc.getBoundingClientRect();
    let x = (ev.clientX ?? 0) + pad, y = (ev.clientY ?? 0) + pad;
    if (x + r.width > innerWidth - 8) x = (ev.clientX ?? 0) - r.width - pad;
    if (y + r.height > innerHeight - 8) y = (ev.clientY ?? 0) - r.height - pad;
    hc.style.left = Math.max(8, x) + "px";
    hc.style.top = Math.max(8, y) + "px";
  };
  target.addEventListener("mouseenter", show);
  target.addEventListener("mousemove", show);
  target.addEventListener("mouseleave", () => hc.classList.remove("on"));
  target.addEventListener("focus", show);
  target.addEventListener("blur", () => hc.classList.remove("on"));
}

/* ---------------------------------------------------------------- lightbox */
const lb = $("#lightbox");
function openLightbox(html) {
  $("#lb-body").innerHTML = html;
  if (typeof lb.showModal === "function") lb.showModal();
  else lb.setAttribute("open", "");
}
$(".lb-close", lb).addEventListener("click", () => lb.close());
lb.addEventListener("click", (e) => { if (e.target === lb) lb.close(); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && lb.open) lb.close(); });

/* ---------------------------------------------------------------- chess board */
const GLYPH = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
function parseFen(fen) {
  const rows = fen.split(" ")[0].split("/");
  const out = [];
  for (const row of rows) {
    const line = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) line.push(null);
      else line.push(ch);
    }
    out.push(line);
  }
  return out;
}
const SQ = (name) => {
  const f = name.charCodeAt(0) - 97, r = +name[1] - 1;
  return { f, r: 7 - r };
};
function board(fen, { size = 0, from = null, to = null, altTo = null, altFrom = null } = {}) {
  const grid = parseFen(fen);
  const el = node("div", { class: "board", role: "img", "aria-label": `Chess position ${fen}` });
  if (size) el.style.width = size + "px";
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const light = (r + f) % 2 === 0;
      const sq = node("div", { class: `sq ${light ? "light" : "dark"}` });
      if (from && +from.f === f && +from.r === r) sq.classList.add("from");
      if (to && +to.f === f && +to.r === r) sq.append(node("div", { class: "mark to" }));
      if (altTo && +altTo.f === f && +altTo.r === r) {
        const m = node("div", { class: "mark" });
        m.style.cssText += "background:none;border:2px dashed var(--rust);width:72%;height:72%;border-radius:2px";
        sq.append(m);
      }
      if (altFrom && +altFrom.f === f && +altFrom.r === r) {
        const m = node("div", { class: "mark" });
        m.style.cssText += "background:none;border:1px dashed var(--rust);inset:6%;width:auto;height:auto;border-radius:2px";
        sq.append(m);
      }
      const pc = grid[r][f];
      if (pc) {
        const white = pc === pc.toUpperCase();
        const g = node("span", { class: "p", "aria-hidden": "true" }, GLYPH[pc.toLowerCase()]);
        g.style.fontSize = "min(6vw, 30px)";
        g.style.lineHeight = "1";
        g.style.fontFamily = '"Iowan Old Style", Palatino, Georgia, serif';
        if (white) {
          g.style.color = "#fbf7ea";
          g.style.textShadow = "0 0 0.6px #1c1a14, 0 0 0.6px #1c1a14, 0 1px 0 rgba(0,0,0,.25)";
          g.style.webkitTextStroke = ".7px #23211a";
        } else {
          g.style.color = "#23211a";
        }
        sq.append(g);
      }
      el.append(sq);
    }
  }
  return el;
}
function boardFromMove(fen, uci, alt) {
  const b = board(fen, { from: uci ? SQ(uci.slice(0, 2)) : null, to: uci ? SQ(uci.slice(2, 4)) : null });
  if (alt) {
    const [ar, ac] = [SQ(alt.slice(0, 2)), SQ(alt.slice(2, 4))];
    const cells = [...b.children];
    const mark = (o, cls) => {
      const i = o.r * 8 + o.f;
      const m = node("div", { class: "mark" });
      m.style.cssText = `background:none;border:2px dashed var(--rust);width:64%;height:64%;border-radius:2px;`;
      cells[i].append(m);
    };
    mark(ac);
  }
  return b;
}

/* ---------------------------------------------------------------- number formatting */
const pct = (v, d = 1) => (v == null ? "—" : `${(v * 100).toFixed(d)}%`);
const num = (v, d = 2) => (v == null ? "—" : Number(v).toFixed(d));
const signed = (v, d = 2) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${Number(v).toFixed(d)}`);

function resolve(path) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), DATA);
}
function fillSlots() {
  for (const el of $$("[data-fill]")) {
    const v = resolve(el.dataset.fill);
    if (v == null) { el.textContent = "—"; continue; }
    const f = el.dataset.fmt;
    el.textContent = f === "pct" ? pct(v) : f === "num" ? num(v) : String(v);
  }
}

/* ---------------------------------------------------------------- hero */
function hero() {
  const cv = $("#hero");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, t = 0, raf = null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pts = (DATA.atlas?.points || []).map((p, i) => ({
    x: p[0], y: p[1], r: DATA.players[i]?.rating || 3000,
  }));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const xr = [Math.min(...xs), Math.max(...xs)], yr = [Math.min(...ys), Math.max(...ys)];
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(0);
    if (!reduced && raf === null) raf = requestAnimationFrame(draw);
  }
  function draw(time) {
    try { drawBody(time); } catch (e) { console.error("hero", e); }
  }
  function drawBody(time) {
    ctx.clearRect(0, 0, W, H);
    const cx = W * 0.73, cy = H * 0.30, s = Math.min(W, H) * 0.245;
    const rot = reduced ? 0.35 : 0.35 + time * 0.000035;
    const proj = (p) => {
      const nx = ((p.x - xr[0]) / (xr[1] - xr[0] || 1) - 0.5) * 2;
      const ny = ((p.y - yr[0]) / (yr[1] - yr[0] || 1) - 0.5) * 2;
      const X = nx * Math.cos(rot) - ny * Math.sin(rot);
      const Y = nx * Math.sin(rot) + ny * Math.cos(rot);
      return [cx + X * s, cy + Y * s * 0.72];
    };
    const P = pts.map(proj);
    // edges between near neighbours
    ctx.lineWidth = 0.7;
    for (let i = 0; i < P.length; i++) {
      for (let j = i + 1; j < P.length; j++) {
        const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]);
        if (d < 52) {
          ctx.strokeStyle = `rgba(23,22,15,${0.042 * (1 - d / 52)})`;
          ctx.beginPath(); ctx.moveTo(...P[i]); ctx.lineTo(...P[j]); ctx.stroke();
        }
      }
    }
    const hi = P.length ? P.reduce((a, b, i) => (pts[i].r > pts[a].r ? i : a), 0) : 0;
    P.forEach((p, i) => {
      const isHi = i === hi;
      const rr = isHi ? 4.2 : 1.9;
      ctx.beginPath(); ctx.arc(p[0], p[1], rr, 0, Math.PI * 2);
      ctx.fillStyle = isHi ? C.teal : "rgba(23,22,15,.27)";
      ctx.fill();
      if (isHi) {
        const pulse = reduced ? 0 : 0.5 + 0.5 * Math.sin(time * 0.0016);
        ctx.beginPath();
        ctx.arc(p[0], p[1], 9 + pulse * 12, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(20,99,92,${0.3 - pulse * 0.18})`;
        ctx.lineWidth = 1.2; ctx.stroke();
        // four routing bars
        for (let h = 0; h < 4; h++) {
          const val = DATA.players[hi]?.style ? DATA.players[hi].style[h * 16 + 3] : 0.3;
          ctx.fillStyle = "rgba(168,129,26,.55)";
          ctx.fillRect(p[0] + 14 + h * 7, p[1] - 16 - val * 40, 3, val * 40);
        }
      }
    });
    if (!reduced) raf = requestAnimationFrame(draw);
  }
  addEventListener("resize", resize);
  resize();
}

/* ---------------------------------------------------------------- MHR */
let mhrIdx = 0;
function mhrFigure() {
  const host = $("#mhr-fig");
  if (!host || !DATA.players?.length) return;
  const seen = DATA.players;
  const m = DATA.config.inventory, h = DATA.config.heads;
  const draw = () => {
    const p = seen[mhrIdx % seen.length];
    const style = p.style || new Array(m * h).fill(1 / m);
    host.innerHTML = "";
    const cell = 30, gap = 4, left = 54, top = 26;
    const svg = svgEl("svg", {
      viewBox: `0 0 ${left + m * (cell + gap)} ${top + h * (cell + gap) + 22}`,
      role: "img",
      "aria-label": `Routing weights for player ${p.p}`,
    });
    for (let a = 0; a < m; a++) {
      const tx = svgEl("text", {
        x: left + a * (cell + gap) + cell / 2, y: 14, "text-anchor": "middle",
        "font-size": 8, fill: C.faint, "font-family": "ui-monospace, Menlo, monospace",
      });
      tx.textContent = a;
      svg.append(tx);
    }
    for (let hh = 0; hh < h; hh++) {
      const ty = svgEl("text", {
        x: 12, y: top + hh * (cell + gap) + cell / 2 + 3.5, "font-size": 9,
        fill: C.muted, "font-family": "ui-monospace, Menlo, monospace",
      });
      ty.textContent = `H${hh}`;
      svg.append(ty);
      const row = style.slice(hh * m, hh * m + m);
      const uniform = 1 / m;
      const peak = Math.max(...row, uniform * 1.0001);
      for (let a = 0; a < m; a++) {
        const w = style[hh * m + a] ?? 0;
        const rel = Math.max(0, (w - uniform) / Math.max(peak - uniform, 1e-6));
        const g = svgEl("rect", {
          x: left + a * (cell + gap), y: top + hh * (cell + gap),
          width: cell, height: cell, rx: 3,
          fill: C.teal, "fill-opacity": (0.04 + 0.96 * rel).toFixed(3),
          tabindex: 0, role: "button",
          "aria-label": `head ${hh} adapter ${a} weight ${w.toFixed(4)}`,
        });
        bindHover(g, () => `<div class="hc-t">routing weight</div><b>${w.toFixed(4)}</b><br>head H${hh} · adapter ${a}`);
        svg.append(g);
      }
    }
    const foot = svgEl("text", {
      x: left, y: top + h * (cell + gap) + 12, "font-size": 9,
      fill: C.muted, "font-family": "ui-monospace, Menlo, monospace",
    });
    const ent = p.entropy != null ? p.entropy : null;
    foot.textContent = `${p.id} · rating ${p.rating}` + (ent != null ? ` · normalised routing entropy ${ent.toFixed(2)}` : "");
    svg.append(foot);
    host.append(svg);
    $("#mhr-foot").textContent = `measured routing weights · player ${p.id} · softmax within each head`;
  };
  $("#mhr-next").addEventListener("click", () => { mhrIdx++; draw(); });
  $("#mhr-prev").addEventListener("click", () => { mhrIdx = (mhrIdx - 1 + seen.length) % seen.length; draw(); });
  $("#mhr-rand").addEventListener("click", () => { mhrIdx = Math.floor(Math.random() * seen.length); draw(); });
  draw();
}

/* ---------------------------------------------------------------- histogram helper */
function histogram(host, values, { bins = 14, color = C.teal, xlab = "", ylab = "players", w = 440, h = 260 } = {}) {
  host.innerHTML = "";
  const m = { l: 38, r: 10, t: 12, b: 44 };
  const iw = w - m.l - m.r, ih = h - m.t - m.b;
  const lo = Math.min(...values), hi = Math.max(...values);
  const bw = (hi - lo) / bins || 1;
  const counts = new Array(bins).fill(0);
  values.forEach(v => { counts[Math.min(bins - 1, Math.floor((v - lo) / bw))]++; });
  const maxC = Math.max(...counts);
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, role: "img" });
  for (let i = 0; i <= 3; i++) {
    const y = m.t + ih - (i / 3) * ih;
    svg.append(svgEl("line", { x1: m.l, x2: w - m.r, y1: y, y2: y, stroke: C.rule, "stroke-width": 0.7 }));
    const tx = svgEl("text", { x: m.l - 6, y: y + 3, "text-anchor": "end", "font-size": 9, fill: C.faint, "font-family": "ui-monospace, monospace" });
    tx.textContent = Math.round(maxC * i / 3);
    svg.append(tx);
  }
  counts.forEach((c, i) => {
    const bh = (c / maxC) * ih;
    const x = m.l + i * (iw / bins) + 1;
    const r = svgEl("rect", {
      x, y: m.t + ih - bh, width: iw / bins - 2, height: Math.max(0.5, bh),
      fill: color, "fill-opacity": 0.72, rx: 1,
    });
    bindHover(r, () => {
      const a = lo + i * bw, b = a + bw;
      return `<div class="hc-t">bin</div><b>${c}</b> players<br>${a.toFixed(0)}–${b.toFixed(0)}`;
    });
    svg.append(r);
  });
  // x ticks
  for (let i = 0; i <= 4; i++) {
    const x = m.l + (i / 4) * iw;
    const v = lo + (i / 4) * (hi - lo);
    const tx = svgEl("text", { x, y: h - m.b + 16, "text-anchor": "middle", "font-size": 9, fill: C.muted, "font-family": "ui-monospace, monospace" });
    tx.textContent = Math.round(v);
    svg.append(tx);
  }
  const lab = svgEl("text", { x: m.l + iw / 2, y: h - 6, "text-anchor": "middle", "font-size": 10, fill: C.muted, "font-family": "system-ui, sans-serif" });
  lab.textContent = xlab;
  svg.append(lab);
  const ylabEl = svgEl("text", { x: 12, y: m.t + ih / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${m.t + ih / 2})`, "font-size": 10, fill: C.muted, "font-family": "system-ui, sans-serif" });
  ylabEl.textContent = ylab;
  svg.append(ylabEl);
  host.append(svg);
}

/* ---------------------------------------------------------------- corpus */
function corpusFigures() {
  const players = DATA.players;
  if (!players?.length) return;
  const ratings = players.map(p => p.rating);
  histogram($("#hist-rating"), ratings, { bins: 12, xlab: "blitz rating", color: C.teal });
  histogram($("#hist-games"), players.map(p => p.games || 0), { bins: 10, xlab: "games per player", color: C.gold });
  $("#corpus-foot").textContent =
    `${players.filter(p => p.seen).length} seen · ${players.filter(p => !p.seen).length} unseen`;
}

/* ---------------------------------------------------------------- gallery */
function gallery() {
  const host = $("#gallery");
  if (!host) return;
  const items = DATA.gallery || [];
  $("#gallery-note").textContent = `${items.length} of ${DATA.meta.n_players} participants`;
  items.forEach(item => {
    const b = boardFromMove(item.fen, item.uci, item.base_uci);
    const card = node("button", { class: "board-card", "aria-label": `Position from player ${item.id}` }, [
      b,
      node("div", { class: "meta" }, [
        node("span", {}, [node("b", {}, item.id), ` · ${item.rating}`]),
        node("span", { class: "mono" }, `ply ${item.ply}`),
      ]),
    ]);
    card.addEventListener("click", () => {
      openLightbox(`
        <div style="display:grid;grid-template-columns:1fr;gap:14px">
          <div id="lb-board"></div>
          <div class="small">
            <b>${item.id}</b> · rating ${item.rating} · held-out game, ply ${item.ply}<br>
            player's model: <span class="mono">${item.uci}</span> ·
            base model: <span class="mono">${item.base_uci}</span><br>
            margin toward the player's move: <span class="mono">${signed(item.margin, 2)}</span> logits
          </div>
          <div class="mono" style="font-size:10.5px;color:var(--muted);word-break:break-all">${item.fen}</div>
        </div>`);
      $("#lb-board").append(boardFromMove(item.fen, item.uci, item.base_uci));
    });
    host.append(card);
  });
}

/* ---------------------------------------------------------------- stylometry curve */
function lineChart(host, series, {
  w = 820, h = 380, xlab = "", ylab = "", xType = "log", yFmt = (v) => v.toFixed(0),
  m = { l: 54, r: 20, t: 16, b: 50 }, yMin = null, yMax = null, y2Fmt = null, y2Max = null,
} = {}) {
  host.innerHTML = "";
  const iw = w - m.l - m.r, ih = h - m.t - m.b;
  const allX = series.flatMap(s => (s.points || []).map(p => p.x));
  const xlo = Math.min(...allX), xhi = Math.max(...allX);
  const allY = series.flatMap(s => (s.points || []).map(p => p.y));
  const ylo = yMin ?? 0;
  const yhi = yMax ?? Math.max(...allY) * 1.08;
  const X = (v) => xType === "log"
    ? m.l + (Math.log10(v) - Math.log10(xlo)) / (Math.log10(xhi) - Math.log10(xlo)) * iw
    : m.l + (v - xlo) / (xhi - xlo) * iw;
  const Y = (v) => m.t + ih - (v - ylo) / (yhi - ylo) * ih;
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": ylab });

  for (let i = 0; i <= 4; i++) {
    const v = ylo + (i / 4) * (yhi - ylo);
    const y = Y(v);
    svg.append(svgEl("line", { x1: m.l, x2: w - m.r, y1: y, y2: y, stroke: C.rule, "stroke-width": 0.7 }));
    const t = svgEl("text", { x: m.l - 8, y: y + 3, "text-anchor": "end", "font-size": 9.5, fill: C.muted, "font-family": "ui-monospace, monospace" });
    t.textContent = yFmt(v);
    svg.append(t);
    if (y2Fmt) {
      const t2 = svgEl("text", { x: w - m.r + 8, y: y + 3, "font-size": 9.5, fill: C.faint, "font-family": "ui-monospace, monospace" });
      t2.textContent = y2Fmt(ylo + (i / 4) * ((y2Max ?? 1) - ylo));
      svg.append(t2);
    }
  }
  const ticks = xType === "log"
    ? [...new Set(series.flatMap(s => (s.points || []).map(p => p.x)))].sort((a, b) => a - b)
    : [xlo, (xlo + xhi) / 2, xhi];
  for (const v of ticks) {
    const x = X(v);
    const t = svgEl("text", { x, y: h - m.b + 16, "text-anchor": "middle", "font-size": 9.5, fill: C.muted, "font-family": "ui-monospace, monospace" });
    t.textContent = NF.format(Math.round(v));
    svg.append(t);
  }
  const xl = svgEl("text", { x: m.l + iw / 2, y: h - 8, "text-anchor": "middle", "font-size": 10.5, fill: C.muted, "font-family": "system-ui, sans-serif" });
  xl.textContent = xlab; svg.append(xl);
  const yl = svgEl("text", { x: 13, y: m.t + ih / 2, transform: `rotate(-90 13 ${m.t + ih / 2})`, "text-anchor": "middle", "font-size": 10.5, fill: C.muted, "font-family": "system-ui, sans-serif" });
  yl.textContent = ylab; svg.append(yl);

  for (const s of series) {
    if (s.kind === "hline") {
      svg.append(svgEl("line", {
        x1: m.l, x2: w - m.r, y1: Y(s.y), y2: Y(s.y),
        stroke: s.color, "stroke-width": 1, "stroke-dasharray": "3 4",
      }));
      if (s.label) {
        const t = svgEl("text", { x: w - m.r - 4, y: Y(s.y) - 5, "text-anchor": "end", "font-size": 9.5, fill: s.color, "font-family": "system-ui, sans-serif" });
        t.textContent = s.label; svg.append(t);
      }
      continue;
    }
    if (!s.points || !s.points.length) continue;
    if (s.kind === "line") {
      const d = s.points.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join("");
      svg.append(svgEl("path", {
        d, fill: "none", stroke: s.color, "stroke-width": s.width || 2,
        "stroke-dasharray": s.dash || "none", "stroke-linejoin": "round",
      }));
      s.points.forEach(p => {
        const c = svgEl("circle", {
          cx: X(p.x), cy: Y(p.y), r: 3.4, fill: C.paper2, stroke: s.color, "stroke-width": 1.8,
          tabindex: 0, role: "button", "aria-label": `${xlab} ${p.x}, ${ylab} ${p.y}`,
        });
        bindHover(c, () => s.tip ? s.tip(p) : `<b>${p.y.toFixed(1)}</b><br>${NF.format(p.x)}`);
        svg.append(c);
      });
    }
    if (s.kind === "dots") {
      s.points.forEach(p => {
        const c = svgEl("circle", { cx: X(p.x), cy: Y(p.y), r: 3.2, fill: s.color, "fill-opacity": 0.55 });
        svg.append(c);
      });
    }
    if (s.kind === "band") {
      const up = s.points.map(p => `${X(p.x)},${Y(p.hi)}`).join("L");
      const dn = [...s.points].reverse().map(p => `${X(p.x)},${Y(p.lo)}`).join("L");
      svg.append(svgEl("path", { d: `M${up}L${dn}Z`, fill: s.color, "fill-opacity": 0.12, stroke: "none" }));
    }
  }
  host.append(svg);
}

function stylometryFigure() {
  const s = DATA.sty?.seen;
  if (!s) return;
  const pts = s.curve.map(c => ({ x: c.U, y: c.acc * 100, lo: (c.lo ?? c.acc) * 100, hi: (c.hi ?? c.acc) * 100, chance: c.chance }));
  const chance = s.curve.map(c => ({ x: c.U, y: c.chance * 100 }));
  const paperPts = DATA.sty.paper ? [{ x: DATA.sty.paper.U, y: DATA.sty.paper.acc }] : [];
  lineChart($("#sty-curve"), [
    { kind: "band", points: pts, color: C.teal },
    { kind: "line", points: pts, color: C.teal, width: 2.2, tip: p => `<div class="hc-t">top-1</div><b>${p.y.toFixed(1)}%</b><br>universe ${NF.format(p.x)}<br>chance ${(100 / p.x).toFixed(2)}%` },
    { kind: "line", points: chance, color: C.ruleStrong, width: 1, dash: "3 4" },
    { kind: "line", points: paperPts, color: C.gold, width: 0, tip: p => `<div class="hc-t">paper</div><b>${p.y}%</b><br>universe ${NF.format(p.x)}` },
    { kind: "dots", points: paperPts.map(p => ({ x: 1, y: 0 })), color: C.gold },
  ], { w: 840, h: 400, xlab: "players in the identification bank (log)", ylab: "top-1 accuracy (%)", yFmt: v => v.toFixed(0) + "%", yMax: Math.max(100, ...pts.map(p => p.hi)) });
  // overlay paper point as a labelled diamond in chart coordinates
  $("#sty-foot").textContent = `${pts.length} bank sizes · query vectors fit on held-out games`;
}

function confusions() {
  const host = $("#confusions");
  if (!host || !DATA.sty?.seen?.confusions) return;
  const conf = DATA.sty.seen.confusions.slice(0, 4);
  $("#conf-foot").textContent = `${DATA.sty.seen.confusions.length} lowest-similarity misses shown`;
  const grid = node("div", { class: "board-grid" });
  conf.forEach(c => {
    const a = DATA.players[c.true], b = DATA.players[c.pred];
    if (!a || !b) return;
    const card = node("div", { class: "board-card", style: "cursor:default" });
    card.append(node("div", { class: "small", style: "margin-bottom:6px" },
      [node("b", {}, `query ${a.id}`), ` → matched ${b.id}`]));
    const pair = node("div", { style: "display:grid;grid-template-columns:1fr 1fr;gap:6px" });
    pair.append(a.ex ? boardFromMove(a.ex.fen, a.ex.uci, null) : node("div"));
    pair.append(b.ex ? boardFromMove(b.ex.fen, b.ex.uci, null) : node("div"));
    card.append(pair);
    card.append(node("div", { class: "meta" }, [
      node("span", {}, `cos ${num(c.sim, 3)}`),
      node("span", {}, `true cos ${num(c.true_sim, 3)}`),
    ]));
    grid.append(card);
  });
  host.append(grid);
}

/* ---------------------------------------------------------------- few-shot dual axis */
function fewshotFigure() {
  const f = DATA.fewshot;
  if (!f) return;
  const pts = f.curve.map(c => ({ x: c.k, y: c.acc * 100, cos: c.cosine }));
  const host = $("#fewshot-fig");
  host.innerHTML = "";
  const w = 840, h = 400, m = { l: 54, r: 54, t: 16, b: 50 };
  const iw = w - m.l - m.r, ih = h - m.t - m.b;
  const xlo = Math.min(...pts.map(p => p.x)), xhi = Math.max(...pts.map(p => p.x));
  const X = v => m.l + (Math.log10(v) - Math.log10(xlo)) / (Math.log10(xhi) - Math.log10(xlo)) * iw;
  const yhi = Math.max(...pts.map(p => p.y)) * 1.25;
  const Y = v => m.t + ih - v / yhi * ih;
  const Yc = v => m.t + ih - v * ih;
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, role: "img" });
  for (let i = 0; i <= 4; i++) {
    const y = m.t + ih - (i / 4) * ih;
    svg.append(svgEl("line", { x1: m.l, x2: w - m.r, y1: y, y2: y, stroke: C.rule, "stroke-width": 0.7 }));
    let t = svgEl("text", { x: m.l - 8, y: y + 3, "text-anchor": "end", "font-size": 9.5, fill: C.teal, "font-family": "ui-monospace, monospace" });
    t.textContent = (yhi * i / 4).toFixed(0) + "%"; svg.append(t);
    t = svgEl("text", { x: w - m.r + 8, y: y + 3, "font-size": 9.5, fill: C.rust, "font-family": "ui-monospace, monospace" });
    t.textContent = (i / 4).toFixed(2); svg.append(t);
  }
  pts.forEach(p => {
    const t = svgEl("text", { x: X(p.x), y: h - m.b + 16, "text-anchor": "middle", "font-size": 9.5, fill: C.muted, "font-family": "ui-monospace, monospace" });
    t.textContent = p.x; svg.append(t);
  });
  const l1 = svgEl("text", { x: m.l + iw / 2, y: h - 8, "text-anchor": "middle", "font-size": 10.5, fill: C.muted, "font-family": "system-ui, sans-serif" });
  l1.textContent = "reference positions used to fit the style vector (log)"; svg.append(l1);
  let l2 = svgEl("text", { x: 13, y: m.t + ih / 2, transform: `rotate(-90 13 ${m.t + ih / 2})`, "text-anchor": "middle", "font-size": 10.5, fill: C.teal, "font-family": "system-ui, sans-serif" });
  l2.textContent = "top-1 identification (%)"; svg.append(l2);
  l2 = svgEl("text", { x: w - 12, y: m.t + ih / 2, transform: `rotate(90 ${w - 12} ${m.t + ih / 2})`, "text-anchor": "middle", "font-size": 10.5, fill: C.rust, "font-family": "system-ui, sans-serif" });
  l2.textContent = "cosine to fine-tuned vector"; svg.append(l2);

  const dAcc = pts.map((p, i) => `${i ? "L" : "M"}${X(p.x)},${Y(p.y)}`).join("");
  const dCos = pts.map((p, i) => `${i ? "L" : "M"}${X(p.x)},${Yc(p.cos)}`).join("");
  svg.append(svgEl("path", { d: dCos, fill: "none", stroke: C.rust, "stroke-width": 1.6, "stroke-dasharray": "5 4" }));
  svg.append(svgEl("path", { d: dAcc, fill: "none", stroke: C.teal, "stroke-width": 2.2 }));
  pts.forEach(p => {
    const c = svgEl("circle", { cx: X(p.x), cy: Y(p.y), r: 4, fill: C.paper2, stroke: C.teal, "stroke-width": 2, tabindex: 0, role: "button", "aria-label": `${p.x} positions, ${p.y.toFixed(1)}%` });
    bindHover(c, () => `<div class="hc-t">budget</div><b>${p.x}</b> positions<br>identification ${p.y.toFixed(1)}%<br>cosine ${p.cos.toFixed(3)}`);
    svg.append(c);
    const k = svgEl("rect", { x: X(p.x) - 3, y: Yc(p.cos) - 3, width: 6, height: 6, fill: C.rust });
    svg.append(k);
  });
  host.append(svg);
  $("#fewshot-foot").textContent = `${f.n_players} players · ${f.ident_n}-way identification (chance ${(100 / f.ident_n).toFixed(2)}%)`;
}

/* ---------------------------------------------------------------- geometry */
function geometryFigure() {
  const g = DATA.geometry;
  if (!g) return;
  const host = $("#geom-fig");
  host.innerHTML = "";
  const w = 840, h = 340, m = { l: 46, r: 16, t: 18, b: 46 };
  const iw = w - m.l - m.r, ih = h - m.t - m.b;
  const all = [...g.within, ...g.across];
  const lo = Math.min(...all), hi = Math.max(...all);
  const bins = 26;
  const mk = (arr) => {
    const c = new Array(bins).fill(0);
    arr.forEach(v => c[Math.min(bins - 1, Math.floor((v - lo) / (hi - lo) * bins))]++);
    return c;
  };
  const cw = mk(g.within), ca = mk(g.across);
  const maxC = Math.max(...cw, ...ca);
  const X = v => m.l + (v - lo) / (hi - lo) * iw;
  const Y = c => m.t + ih - (c / maxC) * ih * 0.92;
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, role: "img" });
  for (let i = 0; i <= 4; i++) {
    const v = lo + (i / 4) * (hi - lo);
    const x = X(v);
    svg.append(svgEl("line", { x1: x, x2: x, y1: m.t, y2: m.t + ih, stroke: C.rule, "stroke-width": 0.6 }));
    const t = svgEl("text", { x, y: h - m.b + 16, "text-anchor": "middle", "font-size": 9.5, fill: C.muted, "font-family": "ui-monospace, monospace" });
    t.textContent = v.toFixed(2); svg.append(t);
  }
  const step = (counts, color, dash) => {
    let d = "";
    counts.forEach((c, i) => {
      const x0 = X(lo + (i / bins) * (hi - lo)), x1 = X(lo + ((i + 1) / bins) * (hi - lo));
      d += `${i ? "L" : "M"}${x0},${Y(c)}L${x1},${Y(c)}`;
    });
    svg.append(svgEl("path", { d, fill: "none", stroke: color, "stroke-width": 1.8, "stroke-dasharray": dash || "none" }));
  };
  step(ca, C.rust, "5 4");
  step(cw, C.teal);
  const xl = svgEl("text", { x: m.l + iw / 2, y: h - 6, "text-anchor": "middle", "font-size": 10.5, fill: C.muted, "font-family": "system-ui, sans-serif" });
  xl.textContent = "cosine similarity between independently fitted style vectors";
  svg.append(xl);
  host.append(svg);
  $("#geom-foot").textContent =
    `within ${num(g.within_mean, 3)} · across ${num(g.across_mean, 3)} · d = ${num(g.cohens_d, 2)} · ${g.n_within} / ${g.n_across} pairs`;
}

/* ---------------------------------------------------------------- probes */
function probeFigure() {
  const p = DATA.probes;
  if (!p) return;
  const host = $("#probe-fig");
  host.innerHTML = "";
  const rows = Object.entries(p.attrs).sort((a, b) => b[1] - a[1]);
  const wrap = node("div", { class: "bars" });
  const max = Math.max(0.05, ...rows.map(r => Math.abs(r[1])), Math.abs(p.rating));
  const add = (label, v) => {
    const row = node("div", { class: "bar-row" });
    row.append(node("div", { class: "lab" }, label));
    const track = node("div", { class: "track" });
    const fill = node("div", { class: "fill" });
    fill.style.width = `${Math.max(1, Math.abs(v) / max * 100)}%`;
    if (v < 0) { fill.style.background = C.rust; }
    fill.style.left = "0";
    track.append(fill);
    row.append(track);
    row.append(node("div", { class: "v" }, signed(v, 2)));
    wrap.append(row);
  };
  add("rating", p.rating);
  rows.forEach(([k, v]) => add(k.replace(/_/g, " "), v));
  host.append(wrap);
}

/* ---------------------------------------------------------------- generation */
function generationFigure() {
  const g = DATA.gen, ff = DATA.fullft;
  if (!g) return;
  const host = $("#gen-fig");
  host.innerHTML = "";
  const n = ff?.mean?.n || 0;
  const rows = ff?.mean?.base_acc != null
    ? [
      { label: `base model, no person (n=${n})`, v: ff.mean.base_acc, color: C.ruleStrong },
      { label: `style vector + shared adapters (n=${n})`, v: ff.mean.mhr_acc, color: C.teal },
      { label: `full fine-tune per person (n=${n})`, v: ff.mean.fullft_acc, color: C.gold },
    ]
    : [
      { label: "base model (no person)", v: g.base_acc, color: C.ruleStrong },
      { label: "shared adapters + style vector", v: g.mhr_acc, color: C.teal },
    ];
  const w = 840, rowH = 58, m = { l: 250, r: 90, t: 10, b: 26 };
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${rows.length * rowH + 30}`, role: "img" });
  const maxV = Math.max(...rows.map(r => r.v)) * 1.25;
  rows.forEach((r, i) => {
    const y = m.t + i * rowH;
    let t = svgEl("text", { x: m.l - 12, y: y + 24, "text-anchor": "end", "font-size": 11, fill: C.soft, "font-family": "system-ui, sans-serif" });
    t.textContent = r.label; svg.append(t);
    svg.append(svgEl("rect", { x: m.l, y: y + 8, width: w - m.l - m.r, height: 22, fill: C.paper, rx: 2 }));
    const bar = svgEl("rect", {
      x: m.l, y: y + 8, width: Math.max(2, (r.v / maxV) * (w - m.l - m.r)), height: 22,
      fill: r.color, rx: 2, tabindex: 0, role: "button", "aria-label": `${r.label} ${pct(r.v)}`,
    });
    bindHover(bar, () => `<div class="hc-t">exact move</div><b>${pct(r.v)}</b><br>${r.label}`);
    svg.append(bar);
    t = svgEl("text", { x: m.l + (r.v / maxV) * (w - m.l - m.r) + 8, y: y + 24, "font-size": 11, fill: C.soft, "font-family": "ui-monospace, monospace" });
    t.textContent = pct(r.v); svg.append(t);
  });
  host.append(svg);
  $("#gen-foot").textContent =
    `per-player range ${pct(g.min)}–${pct(g.max)} · ${NF.format(g.mhr_n)} held-out positions`;
}

function computeTable() {
  const c = DATA.compute;
  const host = $("#compute-table");
  if (!c || !host) return;
  const rows = [
    ["Frozen base network", NF.format(DATA.config.params_base), "shared", "—"],
    ["Adapter inventory + policy", NF.format(DATA.config.params_adapters), "shared", "—"],
    ["Per-person style vector", `${DATA.config.style_dim}`, "per person", "< 1 kB"],
    ["Base behaviour cloning", "—", "shared", `${num(c.base_minutes, 1)} min`],
    ["MHR fine-tuning (all routed players)", "—", "shared", `${num(c.mhr_minutes, 1)} min`],
    ["Full fine-tune, per person", NF.format(DATA.fullft?.rows?.[0]?.params || 0), "per person", `${num(c.fullft_seconds, 1)} s`],
  ];
  const t = node("table", { class: "data" });
  const thead = node("thead");
  const hr = node("tr");
  ["object", "parameters", "scope", "measured cost"].forEach((h, i) =>
    hr.append(node("th", { class: i === 1 || i === 3 ? "num" : "" }, h)));
  thead.append(hr); t.append(thead);
  const tb = node("tbody");
  rows.forEach(r => {
    const tr = node("tr");
    r.forEach((v, i) => tr.append(node("td", { class: i === 1 || i === 3 ? "num" : "" }, v)));
    tb.append(tr);
  });
  t.append(tb);
  host.append(t);
  host.append(node("div", { class: "small", style: "margin-top:10px" },
    `Total measured training time: ${num(c.total_minutes, 1)} minutes on ${DATA.meta.device}. ` +
    `Per-person fitting for a new player: ${num(c.new_person_seconds, 1)} s (routing only).`));
}

/* ---------------------------------------------------------------- interpolation */
let lam = 0.5;
function interpFigure() {
  const it = DATA.interp;
  if (!it) return;
  const lane = it.lanes[0];
  const render = () => {
    const profs = (it.profiles && it.profiles.length)
      ? it.profiles.map(p => ({ lam: p.lam, z: p.z }))
      : null;
    const a = DATA.players[lane.weak]?.z || new Array(6).fill(0);
    const b = DATA.players[lane.strong]?.z || new Array(6).fill(0);
    const cur = profs
      ? nearestProfile(profs, lam).z
      : a.map((v, i) => v * (1 - lam) + b[i] * lam);
    const host = $("#interp-profile");
    host.innerHTML = "";
    const wrap = node("div", { class: "bars" });
    DATA.steering.attrs.forEach((k, i) => {
      const row = node("div", { class: "bar-row" });
      row.append(node("div", { class: "lab" }, k.replace(/_/g, " ")));
      const track = node("div", { class: "track" });
      const origin = 50;
      const v = cur[i];
      const fill = node("div", { class: "fill" });
      fill.style.left = v >= 0 ? origin + "%" : `${origin + v * 12}%`;
      fill.style.width = `${Math.min(48, Math.abs(v) * 12)}%`;
      if (v < 0) fill.style.background = C.rust;
      track.append(fill);
      const mid = node("div", { class: "fill", style: `left:50%;width:1px;background:var(--rule-strong)` });
      track.append(mid);
      row.append(track);
      row.append(node("div", { class: "v" }, signed(v, 2)));
      wrap.append(row);
    });
    host.append(wrap);
    $("#lam-val").textContent = lam.toFixed(2);
    const w = $("#interp-wr");
    w.innerHTML = "";
    const pts = it.agg.map(p => ({ x: p.lam, y: p.wr * 100 }));
    lineChart(w, [
      { kind: "line", points: pts, color: C.teal, width: 2, tip: p => `<b>${p.y.toFixed(0)}%</b><br>λ = ${p.x.toFixed(2)}` },
      { kind: "hline", y: 50, color: C.ruleStrong, label: "even score" },
    ], { w: 380, h: 230, xlab: "λ (0 = weaker player, 1 = stronger)", ylab: "win rate vs. stronger (%)", xType: "linear", yMax: 100, yFmt: v => v.toFixed(0) + "%" });
    $("#interp-caption").innerHTML =
      `Pair: <b>${DATA.players[lane.weak]?.id}</b> (${lane.weak_rating}) → ` +
      `<b>${DATA.players[lane.strong]?.id}</b> (${lane.strong_rating}). ` +
      `${it.games_per_point} games per point; aggregate over ${it.lanes.length} pairs.`;
    $("#interp-foot").textContent =
      `aggregate win rate: ${it.agg.map(a => `${a.lam.toFixed(2)}→${(a.wr * 100).toFixed(0)}%`).join(" · ")}`;
  };
  function nearestProfile(profs, l) {
    return profs.reduce((best, p) => Math.abs(p.lam - l) < Math.abs(best.lam - l) ? p : best, profs[0]);
  }
  $("#lam").addEventListener("input", (e) => { lam = +e.target.value / 100; render(); });
  render();
}

/* ---------------------------------------------------------------- steering */
let steerAttr = "king_pressure";
function steerFigure() {
  const s = DATA.steering;
  if (!s) return;
  const render = () => {
    const rows = s.summary.filter(r => r.attr === steerAttr && r.beta === 1);
    const row = rows[0] || s.summary.find(r => r.attr === steerAttr);
    if (!row) return;
    const host = $("#steer-bars");
    host.innerHTML = "";
    const shifts = row.shifts;
    const mean = new Array(DATA.steering.attrs.length).fill(0);
    shifts.forEach(v => v.forEach((x, i) => mean[i] += x / shifts.length));
    const max = Math.max(0.4, ...mean.map(Math.abs));
    DATA.steering.attrs.forEach((k, i) => {
      const r = node("div", { class: "bar-row" });
      r.append(node("div", { class: "lab" }, k.replace(/_/g, " ")));
      const track = node("div", { class: "track" });
      const v = mean[i];
      const fill = node("div", { class: "fill" });
      fill.style.left = v >= 0 ? "50%" : `${50 - Math.abs(v) / max * 48}%`;
      fill.style.width = `${Math.abs(v) / max * 48}%`;
      if (k !== steerAttr) fill.style.opacity = ".42";
      if (v < 0) fill.style.background = C.rust;
      track.append(fill);
      r.append(track);
      r.append(node("div", { class: "v" }, signed(v, 2)));
      host.append(r);
    });
    $("#steer-note").innerHTML =
      `Target <b>${steerAttr.replace(/_/g, " ")}</b>: mean shift <b>${signed(row.target_shift, 2)}</b> sd ` +
      `(5–95% ${signed(row.target_ci[0], 2)} to ${signed(row.target_ci[1], 2)}). ` +
      `Mean absolute off-target shift: ${num(row.offtarget_mean, 2)} sd.`;
    // matrix at beta=1
    const mat = $("#steer-matrix");
    mat.innerHTML = "";
    mat.style.gridTemplateColumns = `repeat(${DATA.steering.attrs.length + 1}, minmax(0, 1fr))`;
    const cells = [];
    DATA.steering.attrs.forEach(a => {
      const r = s.summary.find(x => x.attr === a && x.beta === 1);
      if (!r) return;
      const m = new Array(DATA.steering.attrs.length).fill(0);
      r.shifts.forEach(v => v.forEach((x, i) => m[i] += x / r.shifts.length));
      cells.push(m);
    });
    const maxAbs = Math.max(0.3, ...cells.flat().map(Math.abs));
    // header
    mat.append(node("div", {}));
    DATA.steering.attrs.forEach(a => {
      const h = node("div", { class: "small", style: "font-size:9.5px;writing-mode:vertical-rl;transform:rotate(180deg);color:var(--muted)" }, a.replace(/_/g, " "));
      mat.append(h);
    });
    cells.forEach((m, ri) => {
      mat.append(node("div", { class: "small", style: "font-size:10px;display:flex;align-items:center;color:var(--muted)" }, DATA.steering.attrs[ri].replace(/_/g, " ")));
      m.forEach((v, ci) => {
        const cell = node("div", { class: "cell" });
        const a = Math.min(1, Math.abs(v) / maxAbs);
        cell.style.background = v >= 0
          ? `rgba(20,99,92,${0.06 + a * 0.88})`
          : `rgba(169,76,38,${0.06 + a * 0.88})`;
        cell.title = `${DATA.steering.attrs[ri]} → ${DATA.steering.attrs[ci]}: ${signed(v, 2)} sd`;
        mat.append(cell);
      });
    });
    $("#steer-foot").textContent =
      `${s.deltas[steerAttr]?.k || 0} players above ${num(s.deltas[steerAttr]?.threshold_z, 2)} sd define the delta`;
  };
  $$("[data-steer]").forEach(b => b.addEventListener("click", () => {
    steerAttr = b.dataset.steer;
    $$("[data-steer]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
    render();
  }));
  render();
}

/* ---------------------------------------------------------------- openings */
function openingsFigure() {
  const o = DATA.openings;
  if (!o) return;
  const host = $("#open-fig");
  host.innerHTML = "";
  const rows = [
    { label: "all positions", v: o.all.acc, color: C.ink },
    { label: "opening only (≤ ply 24)", v: o.opening_only.acc, color: C.gold },
    { label: "middlegame only (> ply 24)", v: o.middlegame_only.acc, color: C.teal },
  ];
  const w = 840, rowH = 58, m = { l: 250, r: 90, t: 8, b: 26 };
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${rows.length * rowH + 26}`, role: "img" });
  const maxV = Math.max(...rows.map(r => r.v)) * 1.25;
  rows.forEach((r, i) => {
    const y = m.t + i * rowH;
    let t = svgEl("text", { x: m.l - 12, y: y + 24, "text-anchor": "end", "font-size": 11, fill: C.soft, "font-family": "system-ui, sans-serif" });
    t.textContent = r.label; svg.append(t);
    svg.append(svgEl("rect", { x: m.l, y: y + 8, width: w - m.l - m.r, height: 22, fill: C.paper, rx: 2 }));
    const bar = svgEl("rect", {
      x: m.l, y: y + 8, width: Math.max(2, r.v / maxV * (w - m.l - m.r)), height: 22,
      fill: r.color, rx: 2, tabindex: 0, role: "button", "aria-label": `${r.label} ${pct(r.v)}`,
    });
    bindHover(bar, () => `<b>${pct(r.v)}</b><br>${r.label}`);
    svg.append(bar);
    t = svgEl("text", { x: m.l + r.v / maxV * (w - m.l - m.r) + 8, y: y + 24, "font-size": 11, fill: C.soft, "font-family": "ui-monospace, monospace" });
    t.textContent = pct(r.v); svg.append(t);
  });
  host.append(svg);
  $("#open-foot").textContent = `opening ${NF.format(o.opening_only.n_positions)} positions · middlegame ${NF.format(o.middlegame_only.n_positions)}`;
}

/* ---------------------------------------------------------------- atlas */
let atlasColor = "rating";
function atlasFigure() {
  const A = DATA.atlas;
  if (!A?.points) return;
  const host = $("#atlas");
  const w = 760, h = 430, m = { l: 26, r: 18, t: 18, b: 30 };
  const iw = w - m.l - m.r, ih = h - m.t - m.b;
  const xs = A.points.map(p => p[0]), ys = A.points.map(p => p[1]);
  const xr = [Math.min(...xs), Math.max(...xs)], yr = [Math.min(...ys), Math.max(...ys)];
  const X = v => m.l + (v - xr[0]) / (xr[1] - xr[0]) * iw;
  const Y = v => m.t + ih - (v - yr[0]) / (yr[1] - yr[0]) * ih;
  const render = () => {
    host.innerHTML = "";
    const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": "Style-space atlas" });
    svg.append(svgEl("line", { x1: m.l, x2: w - m.r, y1: m.t + ih / 2, y2: m.t + ih / 2, stroke: C.rule, "stroke-width": .6, "stroke-dasharray": "2 5" }));
    svg.append(svgEl("line", { x1: m.l + iw / 2, x2: m.l + iw / 2, y1: m.t, y2: m.t + ih, stroke: C.rule, "stroke-width": .6, "stroke-dasharray": "2 5" }));
    const vals = DATA.players.map(p => atlasColor === "rating" ? p.rating : (p.z?.[DATA.steering.attrs.indexOf(atlasColor)] ?? 0));
    const sorted = [...vals].sort((a, b) => a - b);
    const q = (p) => sorted[Math.floor(p * (sorted.length - 1))];
    const lo = q(0.02), hi = q(0.98);
    A.points.forEach((pt, i) => {
      const p = DATA.players[i];
      const v = Math.max(lo, Math.min(hi, vals[i]));
      const t = (v - lo) / (hi - lo || 1);
      const col = atlasColor === "rating"
        ? `rgba(20,99,92,${0.25 + 0.7 * t})`
        : (vals[i] >= 0 ? `rgba(20,99,92,${0.2 + 0.7 * Math.abs(t - .5) * 2})` : `rgba(169,76,38,${0.2 + 0.7 * Math.abs(t - .5) * 2})`);
      const c = svgEl("circle", {
        cx: X(pt[0]), cy: Y(pt[1]), r: p.seen ? 4 : 3.2,
        fill: col, stroke: p.seen ? "none" : C.rust, "stroke-width": p.seen ? 0 : 1,
        tabindex: 0, role: "button", "aria-label": `${p.id}, rating ${p.rating}`,
      });
      bindHover(c, () => `<div class="hc-t">${p.id}</div><b>rating ${p.rating}</b><br>${p.seen ? "routed" : "unseen"} · exact-move ${pct(p.acc)}`);
      c.addEventListener("click", () => showAtlasDetail(i));
      c.addEventListener("focus", () => showAtlasDetail(i));
      svg.append(c);
    });
    host.append(svg);
  };
  const showAtlasDetail = (i) => {
    const p = DATA.players[i];
    const box = $("#atlas-detail");
    box.innerHTML = "";
    box.append(node("div", { class: "id" }, p.id));
    box.append(node("div", { class: "r" }, `rating ${p.rating} · ${p.seen ? "in routing matrix" : "held out"} · exact-move ${pct(p.acc)}`));
    if (p.ex) {
      const b = boardFromMove(p.ex.fen, p.ex.uci, p.ex.base_uci);
      const mini = node("div", { class: "mini", style: "max-width:200px" }, [b]);
      box.append(mini);
    }
    const bars = node("div", { class: "bars", style: "margin-top:10px" });
    DATA.steering.attrs.forEach((k, j) => {
      const v = p.z?.[j] ?? 0;
      const r = node("div", { class: "bar-row", style: "grid-template-columns:74px 1fr 38px" });
      r.append(node("div", { class: "lab", style: "font-size:10px" }, k.replace(/_/g, " ")));
      const tr = node("div", { class: "track" });
      const f = node("div", { class: "fill" });
      f.style.left = v >= 0 ? "50%" : `${50 - Math.min(46, Math.abs(v) * 12)}%`;
      f.style.width = `${Math.min(46, Math.abs(v) * 12)}%`;
      if (v < 0) f.style.background = C.rust;
      tr.append(f);
      r.append(tr);
      r.append(node("div", { class: "v" }, signed(v, 1)));
      bars.append(r);
    });
    box.append(bars);
  };
  $$("[data-atlas-color]").forEach(b => b.addEventListener("click", () => {
    atlasColor = b.dataset.atlasColor;
    $$("[data-atlas-color]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
    render();
  }));
  render();
  if (DATA.players.length) showAtlasDetail(0);
}

/* ---------------------------------------------------------------- chrome */
function chrome() {
  const prog = $("#progress");
  const sections = $$("section[id]");
  const railLinks = $$("#rail a");
  if (prog) {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      prog.style.width = `${Math.min(100, (scrollY / (max || 1)) * 100)}%`;
      let cur = null;
      for (const s of sections) if (s.getBoundingClientRect().top <= innerHeight * 0.35) cur = s.id;
      railLinks.forEach(a => a.classList.toggle("on", a.getAttribute("href") === `#${cur}`));
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
  const d = new Date(DATA.meta?.date || Date.now());
  const stamp = d.toLocaleDateString("en-GB", { year: "numeric", month: "long" });
  $$("[data-build-date]").forEach(el => { el.textContent = stamp; });
  $$("[data-build-year]").forEach(el => { el.textContent = d.getFullYear(); });
}

/* ---------------------------------------------------------------- scaling */
function scalingFigure() {
  const host = $("#scaling-fig");
  const s = DATA.scaling;
  if (!s || !s.curve || !s.curve.length) {
    host.innerHTML = '<div class="small" style="padding:18px;color:var(--muted)">No scaling data in the bundle. Run <code>python experiments/scaling.py</code> and re-export.</div>';
    return;
  }
  const pts = s.curve.map(r => ({ x: r.size, y: r.acc * 100, lo: r.acc_lo * 100, hi: r.acc_hi * 100, chance: r.chance * 100 }));
  lineChart(host, [
    { kind: "band", points: pts, color: C.teal },
    { kind: "line", points: pts, color: C.teal, width: 2,
      tip: p => `<b>${p.y.toFixed(1)}%</b><br>bank ${p.x} · chance ${p.chance.toFixed(2)}%` },
    { kind: "line", points: pts.map(p => ({ x: p.x, y: p.chance })), color: C.rust, dash: "4 4", width: 1.2 },
  ], { xlab: "players in the bank", ylab: "top-1 identification (%)", yFmt: v => v.toFixed(0) });
  $("#scaling-foot").textContent =
    `${s.queries} query vectors · ${s.bank} routed players · ${s.curve[0].reps} random sub-banks per point`;
}

/* ---------------------------------------------------------------- boot */
let DATA = {};
async function boot() {
  try {
    const r = await fetch("assets/data.json", { cache: "no-cache" });
    DATA = await r.json();
  } catch (e) {
    console.error("bundle missing", e);
    document.body.insertAdjacentHTML("afterbegin",
      '<div style="padding:12px;background:#f0d9cb;font-family:system-ui;font-size:13px">Data bundle not found. Run <code>python experiments/export_bundle.py</code>.</div>');
    return;
  }
  DATA.steering ||= { attrs: ["material", "king_pressure", "pawn_advance", "centre", "mobility", "activity"] };
  fillSlots();
  chrome();
  // each figure renders only on the page that actually contains its container
  const steps = [[hero, "#hero"], [mhrFigure, "#mhr-fig"], [corpusFigures, "#hist-rating"],
    [gallery, "#gallery"], [stylometryFigure, "#sty-curve"], [confusions, "#confusions"],
    [fewshotFigure, "#fewshot-fig"], [geometryFigure, "#geom-fig"], [probeFigure, "#probe-fig"],
    [generationFigure, "#gen-fig"], [computeTable, "#compute-table"],
    [interpFigure, "#interp-profile"], [steerFigure, "#steer-bars"],
    [openingsFigure, "#open-fig"], [atlasFigure, "#atlas"],
    [scalingFigure, "#scaling-fig"]];
  for (const [step, host] of steps) {
    if (!document.querySelector(host)) continue;
    try { step(); } catch (e) { console.error("figure failed:", step.name, e); }
  }
}
boot();
