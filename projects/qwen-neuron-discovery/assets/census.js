/* Census — reads data/census.json (session 1) and nothing else.
   Every number comes from results/run1 via experiments/build.py.
   No chart library: canvas for the dense grid, inline SVG for the rest. */
const NS = "http://www.w3.org/2000/svg";
const $ = (sel, root = document) => root.querySelector(sel);

const cssVar = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";
const hex = (h) => {
  const s = h.trim().replace("#", "");
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
};
const mix = (a, b, t) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;

const pct = (v, n = 1) => (v == null ? "—" : `${(v * 100).toFixed(n)}%`);
const num = (v) => (v == null ? "—" : Number(v).toLocaleString());

let C = null;
let PAL = null;
let HEAT = null;
const state = { metric: "repl", layer: 31, tau: "0.01" };

const METRICS = {
  repl: {
    label: "Replicated share",
    val: (l, d) => C.domain.repl[l][d],
    fmt: (v) => pct(v, 1),
    cap: "Share of the layer's neurons whose association survives unseen carrier phrasings.",
  },
  assoc: {
    label: "Association share",
    val: (l, d) => C.domain.assoc[l][d],
    fmt: (v) => pct(v, 1),
    cap: "Share of the layer's neurons with AUC ≥ 0.75 and BH significance on the discovery split.",
  },
  rate: {
    label: "Replication rate",
    val: (l, d) => C.domain.rate[l][d],
    fmt: (v) => pct(v, 0),
    cap: "Of the neurons associated on the discovery split, the share that replicate. High is reassuring about the association, not about its base rate.",
  },
  auc: {
    label: "Median held-out AUC",
    val: (l, d) => C.domain.auc_med[l][d],
    fmt: (v) => (v == null ? "—" : v.toFixed(3)),
    cap: "Median held-out AUC among the replicating neurons of that cell. 0.5 is chance.",
  },
};

function mkSvg(host, w, h) {
  if (!host) return null;
  host.innerHTML = "";
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", `0 0 ${w} ${h}`);
  s.setAttribute("role", "img");
  host.appendChild(s);
  return s;
}
function node(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
function text(parent, x, y, str, extra = {}) {
  const t = node("text", { x, y, ...extra }, parent);
  t.textContent = str;
  t.setAttribute("font-family", "ui-monospace, SFMono-Regular, Menlo, monospace");
  t.setAttribute("font-size", extra.size || 9.5);
  t.setAttribute("fill", extra.fill || PAL.ink3);
  return t;
}
function tipFor(parent, title) {
  const t = node("title", {}, parent);
  t.textContent = title;
}

/* ---------------------------------------------------------------- metrics */
function renderMetrics() {
  const host = $("#cen-metrics");
  host.innerHTML = Object.entries(METRICS)
    .map(
      ([k, m]) =>
        `<button type="button" data-m="${k}" aria-pressed="${k === state.metric}">${m.label}</button>`
    )
    .join("");
  host.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      state.metric = b.dataset.m;
      host.querySelectorAll("button").forEach((x) =>
        x.setAttribute("aria-pressed", x.dataset.m === state.metric)
      );
      drawHeat();
      renderInspector();
    })
  );
}

function metricRange(m) {
  const vals = [];
  for (let l = 0; l < C.layers.length; l++)
    for (let d = 0; d < C.labels.length; d++) {
      const v = m.val(l, d);
      if (v != null) vals.push(v);
    }
  if (state.metric === "auc") return { lo: 0.5, hi: 1 };
  if (state.metric === "rate") return { lo: Math.min(...vals), hi: Math.max(...vals) };
  return { lo: 0, hi: Math.max(...vals) };
}

/* ------------------------------------------------------------------ heat */
function drawHeat() {
  const c = $("#cen-heat");
  if (!c || !C) return;
  const W = c.clientWidth || 680;
  const H = c.clientHeight || 430;
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  const ctx = c.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const m = METRICS[state.metric];
  const { lo, hi } = metricRange(m);
  const rows = C.layers.length;
  const cols = C.labels.length;
  const pad = { l: 36, r: 6, t: 42, b: 14 };
  const cw = (W - pad.l - pad.r) / cols;
  const ch = (H - pad.t - pad.b) / rows;
  const target = hex(PAL.signal);
  const base = hex(PAL.paper);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = "8.4px ui-monospace, Menlo, monospace";
  ctx.fillStyle = PAL.ink3;
  C.labels.forEach((lab, d) => {
    ctx.save();
    ctx.translate(pad.l + (d + 0.5) * cw, pad.t - 6);
    ctx.rotate(-Math.PI / 4);
    ctx.textAlign = "right";
    ctx.fillText(lab, 0, 0);
    ctx.restore();
  });

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = "9px ui-monospace, Menlo, monospace";
  for (let l = 0; l < rows; l++) {
    if (l % 4 === 0 || l === rows - 1) ctx.fillText(`L${l}`, pad.l - 6, pad.t + (l + 0.5) * ch);
    for (let d = 0; d < cols; d++) {
      const v = m.val(l, d);
      if (v == null) {
        ctx.fillStyle = PAL.rule;
      } else {
        const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
        ctx.fillStyle = mix(base, target, Math.pow(t, 0.75));
      }
      ctx.fillRect(pad.l + d * cw, pad.t + l * ch, Math.ceil(cw) + 0.5, Math.ceil(ch) + 0.5);
    }
  }

  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad.l, pad.t + state.layer * ch, W - pad.l - pad.r, ch);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(pad.l - 0.5, pad.t - 0.5, W - pad.l - pad.r + 1, H - pad.t - pad.b + 1);

  HEAT = { pad, cw, ch, rows, cols };
  $("#cen-heat-legend").innerHTML =
    `<span>${m.fmt(lo)}</span><span class="grad"></span><span>${m.fmt(hi)}</span>`;
  $("#cen-heat-cap").textContent = m.cap;
}

function heatPick(evt) {
  if (!HEAT) return null;
  const r = $("#cen-heat").getBoundingClientRect();
  const x = evt.clientX - r.left;
  const y = evt.clientY - r.top;
  const { pad, cw, ch, cols, rows } = HEAT;
  const d = Math.floor((x - pad.l) / cw);
  const l = Math.floor((y - pad.t) / ch);
  if (d < 0 || l < 0 || d >= cols || l >= rows) return null;
  return { l, d, x, y };
}

function bindHeat() {
  const c = $("#cen-heat");
  const tip = $("#cen-heat-tip");
  const wrap = $("#cen-heat-wrap");
  c.addEventListener("mousemove", (e) => {
    const hit = heatPick(e);
    if (!hit) {
      tip.hidden = true;
      return;
    }
    tip.hidden = false;
    tip.innerHTML =
      `<b>L${hit.l} · ${C.labels[hit.d]}</b>` +
      `<span>repl ${pct(C.domain.repl[hit.l][hit.d])}</span>` +
      `<span>assoc ${pct(C.domain.assoc[hit.l][hit.d])}</span>` +
      `<span>rate ${pct(C.domain.rate[hit.l][hit.d], 0)}</span>`;
    const wr = wrap.getBoundingClientRect();
    tip.style.left = `${Math.min(hit.x + 14, wr.width - 250)}px`;
    tip.style.top = `${Math.max(4, hit.y + 14)}px`;
  });
  c.addEventListener("mouseleave", () => (tip.hidden = true));
  c.addEventListener("click", (e) => {
    const hit = heatPick(e);
    if (!hit) return;
    setLayer(hit.l);
  });
}

/* ------------------------------------------------------------- inspector */
function setLayer(l) {
  state.layer = Math.max(0, Math.min(C.layers.length - 1, l));
  const jump = $("#cen-layer-jump");
  if (jump) jump.value = state.layer;
  drawHeat();
  renderInspector();
  drawCounts();
}

function renderInspector() {
  const l = state.layer;
  const m = METRICS[state.metric];
  const vals = C.labels.map((_, d) => m.val(l, d));
  const peak = Math.max(...vals.filter((v) => v != null).map(Math.abs), 1e-9);
  $("#cen-layer-title").textContent = `Layer ${l}`;
  const hist = C.n_labels_hist[l];
  const meanLabels = hist.reduce((acc, s, k) => acc + s * k, 0);
  $("#cen-layer-cap").textContent =
    `${pct(C.domain.repl[l].reduce((a, b) => a + b, 0) / C.labels.length)} mean replicated share · ` +
    `${meanLabels.toFixed(2)} labels per neuron on average.`;

  $("#cen-layer-bars").innerHTML = C.labels
    .map((lab, d) => {
      const v = vals[d];
      const w = v == null ? 0 : (Math.abs(v) / peak) * 100;
      return `<div class="atlas-bar"><span>${lab}</span>
        <span class="track"><span class="fill" style="left:0;width:${w.toFixed(1)}%"></span></span>
        <span class="v">${m.fmt(v)}</span></div>`;
    })
    .join("");

  renderBest();
}

function renderBest() {
  const rows = (C.best[String(state.layer)] || []).slice(0, 40);
  const host = $("#cen-best");
  if (!rows.length) {
    host.innerHTML = '<p class="empty">No probe artifacts for this layer.</p>';
    return;
  }
  host.innerHTML = rows
    .map(
      (r) => `<div class="cen-row" title="discovery AUC ${r.auc_discovery} · held-out AUC ${r.auc_heldout}">
        <span class="id">n${r.neuron}</span>
        <span class="dom">${r.domain}${r.replicated ? "" : " *"}</span>
        <span class="track"><span class="fill" style="width:${(r.auc_heldout * 100).toFixed(1)}%"></span></span>
        <span class="v">${Number(r.auc_heldout).toFixed(3)}</span>
        <span class="v dim">${Number(r.auc_discovery).toFixed(3)}</span>
      </div>`
    )
    .join("");
  $("#cen-layer-count").textContent =
    `${rows.length} of ${(C.best[String(state.layer)] || []).length} shown · left value held-out AUC, right discovery AUC · * not replicated`;
}

/* -------------------------------------------------------------- material */
function renderTaus() {
  const host = $("#cen-taus");
  host.innerHTML = C.material.taus
    .map(
      (t) =>
        `<button type="button" data-t="${t}" aria-pressed="${String(t) === state.tau}">τ = ${pct(t, t < 0.01 ? 1 : 0)}</button>`
    )
    .join("");
  host.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      state.tau = b.dataset.t;
      host.querySelectorAll("button").forEach((x) =>
        x.setAttribute("aria-pressed", x.dataset.t === state.tau)
      );
      drawMaterial();
    })
  );
}

function drawMaterial() {
  const host = $("#cen-material");
  const share = C.material.share[state.tau];
  const w = 780;
  const h = 250;
  const pad = { l: 42, r: 14, t: 18, b: 34 };
  const s = mkSvg(host, w, h);
  const Y = (v) => h - pad.b - v * (h - pad.t - pad.b);
  const bw = (w - pad.l - pad.r) / share.length;
  const med = [...share].sort((a, b) => a - b)[Math.floor(share.length / 2)];

  [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
    node("line", { x1: pad.l, x2: w - pad.r, y1: Y(v), y2: Y(v), stroke: PAL.rule }, s);
    text(s, pad.l - 7, Y(v) + 3, `${Math.round(v * 100)}%`, { "text-anchor": "end" });
  });
  node("line", {
    x1: pad.l, x2: w - pad.r, y1: Y(0.85), y2: Y(0.85),
    stroke: PAL.ember, "stroke-width": 1.2, "stroke-dasharray": "4 3",
  }, s);
  text(s, w - pad.r, Y(0.85) - 5, "H1 bar · 85%", { "text-anchor": "end", size: 9, fill: PAL.ember });

  share.forEach((v, i) => {
    const g = node("g", { class: "atlas-pt" }, s);
    node("rect", {
      x: pad.l + i * bw + 1, y: Y(v), width: Math.max(1, bw - 2), height: Y(0) - Y(v),
      fill: v >= 0.85 ? PAL.signal : PAL.olive,
    }, g);
    tipFor(g, `layer ${i}: ${pct(v, 1)} material at τ ${state.tau}`);
    if (i % 6 === 0) text(s, pad.l + (i + 0.5) * bw, h - pad.b + 14, `L${i}`, { "text-anchor": "middle" });
  });
  text(s, pad.l, 10, "share of the layer's neurons material at the chosen τ", { size: 9 });
  text(s, w - pad.r, 10, `median ${pct(med, 1)}`, { "text-anchor": "end", size: 9, fill: PAL.signal });

  const under = share.filter((v) => v < 0.85).length;
  $("#cen-material-meta").innerHTML =
    `<span>median <b>${pct(med, 1)}</b></span>` +
    `<span>min <b>${pct(Math.min(...share), 1)}</b> (L${share.indexOf(Math.min(...share))})</span>` +
    `<span>layers below the bar <b>${under} / ${share.length}</b></span>` +
    `<span>τ <b>${state.tau}</b></span>`;
}

/* ---------------------------------------------------------------- counts */
function drawCounts() {
  const host = $("#cen-counts");
  const hist = C.n_labels_hist[state.layer];
  const w = 780;
  const h = 230;
  const pad = { l: 42, r: 14, t: 18, b: 34 };
  const s = mkSvg(host, w, h);
  const Y = (v) => h - pad.b - v * (h - pad.t - pad.b);
  const bw = (w - pad.l - pad.r) / hist.length;
  const top = Math.max(...hist, 0.01);

  [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
    node("line", { x1: pad.l, x2: w - pad.r, y1: Y(v), y2: Y(v), stroke: PAL.rule }, s);
    text(s, pad.l - 7, Y(v) + 3, `${Math.round(v * 100)}%`, { "text-anchor": "end" });
  });
  hist.forEach((v, k) => {
    const g = node("g", { class: "atlas-pt" }, s);
    node("rect", {
      x: pad.l + k * bw + 2, y: Y(v), width: Math.max(1, bw - 4),
      height: Y(0) - Y(v), fill: k >= 2 ? PAL.ember : PAL.signal,
      "fill-opacity": k >= 2 ? 0.85 : 0.7,
    }, g);
    tipFor(g, `${pct(v, 2)} of layer ${state.layer} neurons carry ${k} associated labels`);
    text(s, pad.l + (k + 0.5) * bw, h - pad.b + 14, String(k), { "text-anchor": "middle" });
    if (v > top * 0.12)
      text(s, pad.l + (k + 0.5) * bw, Y(v) - 4, `${(v * 100).toFixed(1)}`, {
        "text-anchor": "middle", size: 8.4,
      });
  });
  text(s, pad.l, 10, `layer ${state.layer} · share of 11,008 neurons by number of associated labels`, { size: 9 });
  const mean = hist.reduce((a, s2, k) => a + s2 * k, 0);
  text(s, w - pad.r, 10, `mean ${mean.toFixed(2)} · ≥2 labels ${pct(hist.slice(2).reduce((a, b) => a + b, 0), 1)}`, {
    "text-anchor": "end", size: 9, fill: PAL.ember,
  });
}

/* ------------------------------------------------------------ attributed */
function drawAttributed() {
  const host = $("#cen-attributed");
  const A = C.attributed;
  if (!A || !A.tasks.length) {
    host.innerHTML = '<p class="empty">No session-2 artifacts.</p>';
    return;
  }
  const tasks = A.tasks;
  const labels = C.labels;
  const w = 780;
  const h = 34 + tasks.length * 30;
  const pad = { l: 92, r: 12, t: 28, b: 8 };
  const s = mkSvg(host, w, h);
  const cw = (w - pad.l - pad.r) / labels.length;
  const ch = (h - pad.t - pad.b) / tasks.length;
  const base = hex(PAL.paper);
  const target = hex(PAL.signal);
  let peak = 0.05;
  tasks.forEach((t) => (peak = Math.max(peak, ...A.by_label[t])));

  labels.forEach((lab, d) => {
    const t = text(s, pad.l + (d + 0.5) * cw, pad.t - 8, lab.slice(0, 8), { "text-anchor": "middle", size: 8.4 });
    t.setAttribute("fill", PAL.ink3);
  });

  tasks.forEach((task, i) => {
    text(s, pad.l - 8, pad.t + (i + 0.5) * ch + 3, task, { "text-anchor": "end", size: 9.4 });
    labels.forEach((lab, d) => {
      const v = A.by_label[task][d];
      const g = node("g", {}, s);
      node("rect", {
        x: pad.l + d * cw, y: pad.t + i * ch,
        width: Math.ceil(cw) - 1, height: ch - 1,
        fill: mix(base, target, Math.pow(Math.min(1, v / peak), 0.8)),
        stroke: PAL.rule, "stroke-width": 0.4,
      }, g);
      tipFor(g, `${task} · ${lab}: ${pct(v, 1)} of its 50 top neurons replicate this label`);
      if (v > peak * 0.28)
        text(s, pad.l + d * cw + cw / 2, pad.t + i * ch + ch / 2 + 3,
          `${Math.round(v * 100)}`, { "text-anchor": "middle", size: 8, fill: PAL.paper });
    });
  });

  $("#cen-attr-meta").innerHTML =
    `<span>top 50 per task × 12 labels</span>` +
    `<span>overall replicated share <b>${pct(A.overall, 1)}</b></span>` +
    `<span>brightest cell <b>${pct(peak, 1)}</b></span>` +
    `<span>bank base rate <b>${pct(C.headline.repl_share_median, 1)}</b></span>`;
}

/* ------------------------------------------------------------------ boot */
async function boot() {
  if (!$("#cen-heat")) return;
  PAL = {
    ink: cssVar("--ink"),
    ink2: cssVar("--ink-2"),
    ink3: cssVar("--ink-3"),
    paper: cssVar("--paper"),
    paper2: cssVar("--paper-2"),
    rule: cssVar("--rule"),
    signal: cssVar("--signal"),
    ember: cssVar("--ember"),
    olive: cssVar("--olive"),
  };
  try {
    const res = await fetch("data/census.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`census.json: ${res.status}`);
    C = await res.json();
  } catch (err) {
    $("#cen-heat-cap").textContent =
      `Census data not found (${err.message}). Run experiments/build.py and serve over HTTP.`;
    return;
  }
  if (!C.available) {
    $("#cen-heat-cap").textContent = "No session-1 probe artifacts.";
    return;
  }
  state.layer = C.layers.length - 1;
  const jump = $("#cen-layer-jump");
  if (jump) {
    jump.max = String(C.layers.length - 1);
    jump.value = String(state.layer);
    jump.addEventListener("change", () => setLayer(parseInt(jump.value, 10) || 0));
  }

  renderMetrics();
  renderTaus();
  renderInspector();
  bindHeat();
  drawHeat();
  drawMaterial();
  drawCounts();
  drawAttributed();

  let t = null;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      drawHeat();
      drawMaterial();
      drawCounts();
      drawAttributed();
    }, 140);
  });
}

document.addEventListener("DOMContentLoaded", boot);
