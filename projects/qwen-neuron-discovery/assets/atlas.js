/* Interactive atlas — reads data/atlas.json and data/results.json.
   Every value is computed from results/run2/attrib/attr_*.npz by experiments/build.py.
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

const sig = (v) => {
  if (v == null || Number.isNaN(v)) return "—";
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 0.01) return Number(v).toFixed(3);
  return Number(v).toExponential(1);
};
const axisFmt = (v) =>
  Math.abs(v) >= 0.01 ? Number(v).toFixed(2) : v === 0 ? "0" : Number(v).toExponential(1);

const state = { task: "ioi", layer: 31, group: "5" };
let A = null;
let R = null;
let PAL = null;
let HEAT = null; // canvas geometry for hit-testing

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

const taskRow = (id) => A.tasks.find((t) => t.id === id);

/* ------------------------------------------------------------------ tasks */
function renderTasks() {
  const host = $("#atlas-tasks");
  host.innerHTML = A.tasks
    .map(
      (t) =>
        `<button type="button" data-task="${t.id}" aria-pressed="${t.id === state.task}">${t.id}${
          t.rho == null ? "" : ` · ρ ${t.rho.toFixed(2)}`
        }</button>`
    )
    .join("");
  host.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => setTask(b.dataset.task))
  );
}

function renderMeta() {
  const t = taskRow(state.task);
  if (!t) return;
  $("#atlas-taskmeta").innerHTML = `
    <span>gap <b>${t.gap > 0 ? "+" : ""}${t.gap.toFixed(2)}</b></span>
    <span>clean ${t.clean.toFixed(2)} / corrupt ${t.corrupt.toFixed(2)}</span>
    <span>ρ <b>${t.rho.toFixed(3)}</b></span>
    <span>top restore ${sig(t.restore_top)} vs random ${sig(t.restore_random)}</span>
    <span>${t.n_neurons} neurons patched</span>
    <span>${t.valid ? "valid battery" : "invalid battery"}</span>`;
}

function setTask(id) {
  state.task = id;
  renderTasks();
  renderMeta();
  renderLayer();
  drawHeat();
  drawCurve();
  drawScatter();
}

/* ------------------------------------------------------------------- heat */
function drawHeat() {
  const c = $("#atlas-heat");
  if (!c || !A) return;
  const W = c.clientWidth || 640;
  const H = c.clientHeight || 420;
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  const ctx = c.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const pad = { l: 34, r: 6, t: 10, b: 16 };
  const rows = A.layers.length;
  const cols = A.bins;
  const cw = (W - pad.l - pad.r) / cols;
  const ch = (H - pad.t - pad.b) / rows;
  const mat = A.heat[state.task];
  const scale = A.heat_scale[state.task] || 1;
  const pos = hex(PAL.signal);
  const neg = hex(PAL.ember);
  const base = hex(PAL.paper);

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = "9px ui-monospace, Menlo, monospace";
  ctx.fillStyle = PAL.ink3;
  for (let l = 0; l < rows; l++) {
    if (l % 4 === 0 || l === rows - 1) ctx.fillText(`L${l}`, pad.l - 6, pad.t + (l + 0.5) * ch);
    for (let b = 0; b < cols; b++) {
      const v = mat[l][b];
      const t = Math.min(1, Math.abs(v) / scale);
      ctx.fillStyle = v >= 0 ? mix(base, pos, Math.pow(t, 0.7)) : mix(base, neg, Math.pow(t, 0.7));
      ctx.fillRect(pad.l + b * cw, pad.t + l * ch, Math.ceil(cw) + 0.5, Math.ceil(ch) + 0.5);
    }
  }

  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad.l, pad.t + state.layer * ch, W - pad.l - pad.r, ch);
  ctx.strokeStyle = PAL.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(pad.l - 0.5, pad.t - 0.5, W - pad.l - pad.r + 1, H - pad.t - pad.b + 1);

  HEAT = { pad, cw, ch, rows, cols, W, H };

  const legend = $("#atlas-heat-legend");
  legend.innerHTML = `<span>−${sig(scale)}</span><span class="grad"></span><span>0</span><span class="grad"></span><span>+${sig(scale)}</span>`;
}

function heatPick(evt) {
  if (!HEAT) return null;
  const c = $("#atlas-heat");
  const r = c.getBoundingClientRect();
  const x = evt.clientX - r.left;
  const y = evt.clientY - r.top;
  const { pad, cw, ch, cols, rows } = HEAT;
  const b = Math.floor((x - pad.l) / cw);
  const l = Math.floor((y - pad.t) / ch);
  if (b < 0 || l < 0 || b >= cols || l >= rows) return null;
  return { l, b, x, y };
}

function bindHeat() {
  const c = $("#atlas-heat");
  const tip = $("#atlas-heat-tip");
  const wrap = $("#atlas-heat-wrap");
  c.addEventListener("mousemove", (e) => {
    const hit = heatPick(e);
    if (!hit) {
      tip.hidden = true;
      return;
    }
    const v = A.heat[state.task][hit.l][hit.b];
    const n0 = Math.round((hit.b * A.d_mlp) / A.bins);
    const n1 = Math.round(((hit.b + 1) * A.d_mlp) / A.bins) - 1;
    tip.hidden = false;
    tip.innerHTML = `<b>L${hit.l} · n${n0}–${n1}</b><span>${sig(v)}</span>`;
    const wr = wrap.getBoundingClientRect();
    tip.style.left = `${Math.min(hit.x + 14, wr.width - 170)}px`;
    tip.style.top = `${Math.max(4, hit.y + 14)}px`;
  });
  c.addEventListener("mouseleave", () => (tip.hidden = true));
  c.addEventListener("click", (e) => {
    const hit = heatPick(e);
    if (!hit) return;
    state.layer = hit.l;
    renderLayer();
    drawHeat();
    drawCurve();
  });
}

/* ------------------------------------------------------------- layer panel */
function renderLayer() {
  const rows = (A.layer_top[state.task] || {})[state.layer] || [];
  $("#atlas-layer-title").textContent = `Layer ${state.layer} · top ${rows.length} neurons`;
  const peak = Math.max(...rows.map((r) => Math.abs(r.attr)), 1e-9);
  $("#atlas-layer-bars").innerHTML = rows
    .map((r) => {
      const w = (Math.abs(r.attr) / peak) * 50;
      const style = r.attr >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`;
      return `<div class="atlas-bar"><span>n${r.neuron}</span>
        <span class="track"><span class="mid"></span><span class="fill ${r.attr < 0 ? "neg" : ""}" style="${style}"></span></span>
        <span class="v">${sig(r.attr)}</span></div>`;
    })
    .join("");
  $("#atlas-layer-cap").textContent =
    `Signed attribution for the strongest neurons in layer ${state.layer} of ${state.task}. ` +
    `The task's 99th-percentile |score| is ${sig(A.heat_scale[state.task])}.`;
}

/* ------------------------------------------------------------------ curve */
function drawCurve() {
  const host = $("#atlas-curve");
  if (!host) return;
  const w = 780;
  const h = 150;
  const pad = { l: 46, r: 14, t: 14, b: 26 };
  const s = mkSvg(host, w, h);
  const vals = A.layer_max[state.task] || [];
  const max = Math.max(...vals) * 1.1 || 1;
  const X = (l) => pad.l + (l / Math.max(1, vals.length - 1)) * (w - pad.l - pad.r);
  const Y = (v) => h - pad.b - (v / max) * (h - pad.t - pad.b);

  [0, max / 2, max].forEach((v) => {
    node("line", { x1: pad.l, x2: w - pad.r, y1: Y(v), y2: Y(v), stroke: PAL.rule, "stroke-width": 1 }, s);
    text(s, pad.l - 6, Y(v) + 3, axisFmt(v), { "text-anchor": "end" });
  });

  let d = "";
  vals.forEach((v, l) => {
    d += `${l ? "L" : "M"}${X(l).toFixed(1)},${Y(v).toFixed(1)}`;
  });
  node("path", { d, fill: "none", stroke: PAL.signal, "stroke-width": 1.6 }, s);

  vals.forEach((v, l) => {
    const g = node("g", { class: "atlas-pt" }, s);
    node("rect", { x: X(l) - 5, y: pad.t, width: 10, height: h - pad.t - pad.b, fill: "transparent" }, g);
    node(
      "circle",
      {
        cx: X(l),
        cy: Y(v),
        r: l === state.layer ? 4.2 : 2.4,
        fill: l === state.layer ? PAL.ember : PAL.signal,
        stroke: PAL.paper,
        "stroke-width": l === state.layer ? 1.4 : 0.6,
      },
      g
    );
    tipFor(g, `layer ${l} · peak |attr| ${sig(v)}`);
    g.addEventListener("click", () => {
      state.layer = l;
      renderLayer();
      drawHeat();
      drawCurve();
    });
    if (l % 6 === 0) text(s, X(l), h - pad.b + 13, `L${l}`, { "text-anchor": "middle" });
  });
  text(s, pad.l, 10, `peak |attribution| · ${state.task}`, { size: 9, fill: PAL.ink3 });
}

/* ---------------------------------------------------------------- scatter */
function drawScatter() {
  const host = $("#atlas-scatter");
  if (!host) return;
  const w = 780;
  const h = 330;
  const pad = { l: 58, r: 18, t: 18, b: 42 };
  const s = mkSvg(host, w, h);
  const vals = A.tasks.map((t) => t.restore_top);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(...vals);
  const X = (r) => pad.l + Math.max(0, Math.min(1, r)) * (w - pad.l - pad.r);
  const Y = (v) => h - pad.b - ((v - lo) / (hi - lo || 1)) * (h - pad.t - pad.b);

  for (let i = 0; i <= 4; i++) {
    const r = i / 4;
    node("line", { x1: X(r), x2: X(r), y1: pad.t, y2: h - pad.b, stroke: PAL.rule, "stroke-dasharray": i === 2 ? "3 3" : "0" }, s);
    text(s, X(r), h - pad.b + 15, r.toFixed(2), { "text-anchor": "middle" });
  }
  text(s, (pad.l + w - pad.r) / 2, h - 8, "Spearman ρ · attribution vs real patching", { "text-anchor": "middle" });

  [lo, lo / 2, 0, hi / 2, hi].forEach((v) => {
    const y = Y(v);
    node("line", { x1: pad.l, x2: w - pad.r, y1: y, y2: y, stroke: v === 0 ? PAL.ink3 : PAL.rule, "stroke-width": v === 0 ? 1 : 0.8 }, s);
    text(s, pad.l - 7, y + 3, axisFmt(v), { "text-anchor": "end" });
  });
  text(s, pad.l - 7, pad.t, "top restore", { "text-anchor": "end", size: 9 });
  text(s, X(0.5), pad.t + 4, "ρ 0.5 bar", { "text-anchor": "middle", size: 9, fill: PAL.ember });

  A.tasks.forEach((t) => {
    const g = node("g", { class: "atlas-pt" }, s);
    const r = 4 + 7 * Math.sqrt(Math.max(0, t.gap) / 22);
    node(
      "circle",
      {
        cx: X(t.rho),
        cy: Y(t.restore_top),
        r,
        fill: t.rho >= 0.5 ? PAL.signal : PAL.ember,
        "fill-opacity": t.id === state.task ? 0.95 : 0.55,
        stroke: t.id === state.task ? PAL.ink : PAL.paper,
        "stroke-width": t.id === state.task ? 1.8 : 1,
      },
      g
    );
    const right = X(t.rho) < w - 130;
    text(s, X(t.rho) + (right ? r + 5 : -r - 5), Y(t.restore_top) + 3, t.id, {
      "text-anchor": right ? "start" : "end",
      size: 9,
      fill: PAL.ink2,
    });
    tipFor(g, `${t.id}: ρ ${t.rho.toFixed(3)} · top ${sig(t.restore_top)} · random ${sig(t.restore_random)} · gap ${t.gap.toFixed(2)}`);
    g.addEventListener("click", () => setTask(t.id));
  });
}

/* ----------------------------------------------------------------- groups */
function drawGroups() {
  const host = $("#atlas-groups");
  if (!host) return;
  const key = state.group === "5" ? "group5" : "group2";
  const rows = A.tasks.filter((t) => t[key]);
  const w = 780;
  const rowH = 30;
  const pad = { l: 100, r: 62, t: 30, b: 34 };
  const h = pad.t + rows.length * rowH + pad.b;
  const s = mkSvg(host, w, h);
  const nums = [];
  rows.forEach((t) => {
    const g = t[key];
    nums.push(g.lo, g.hi, g.random, g.sum_singles, g.mean);
  });
  let lo = Math.min(...nums);
  let hi = Math.max(...nums);
  const span = (hi - lo) || 1;
  lo -= span * 0.08;
  hi += span * 0.08;
  const X = (v) => pad.l + ((v - lo) / (hi - lo)) * (w - pad.l - pad.r);
  const Y = (i) => pad.t + i * rowH + rowH / 2;

  [lo, lo / 2, 0, hi / 2, hi].forEach((v) => {
    node("line", { x1: X(v), x2: X(v), y1: pad.t - 6, y2: h - pad.b + 4, stroke: v === 0 ? PAL.ink3 : PAL.rule }, s);
    text(s, X(v), h - pad.b + 18, axisFmt(v), { "text-anchor": "middle" });
  });
  text(s, pad.l, h - 6, `${state.group}-way mean ablation effect on the task metric`, { size: 9 });

  rows.forEach((t, i) => {
    const g = t[key];
    const y = Y(i);
    text(s, pad.l - 10, y + 3, t.id, { "text-anchor": "end", size: 9.5, fill: PAL.ink2 });
    node("line", { x1: X(g.lo), x2: X(g.hi), y1: y, y2: y, stroke: PAL.signal, "stroke-width": 2.4, "stroke-opacity": 0.75 }, s);
    node("line", { x1: X(g.lo), x2: X(g.lo), y1: y - 4, y2: y + 4, stroke: PAL.signal, "stroke-width": 1.4 }, s);
    node("line", { x1: X(g.hi), x2: X(g.hi), y1: y - 4, y2: y + 4, stroke: PAL.signal, "stroke-width": 1.4 }, s);
    node("line", { x1: X(g.sum_singles), x2: X(g.sum_singles), y1: y - 5, y2: y + 5, stroke: PAL.olive, "stroke-width": 1.6 }, s);
    node("circle", { cx: X(g.mean), cy: y, r: 4, fill: g.mean >= 0 ? PAL.signal : PAL.ember, stroke: PAL.paper, "stroke-width": 1 }, s);
    node("circle", { cx: X(g.random), cy: y, r: 2.2, fill: PAL.ink3 }, s);
    const excl = g.lo > 0 || g.hi < 0;
    text(s, w - pad.r + 8, y + 3, `${excl ? "" : "~"}${g.mean >= 0 ? "+" : ""}${g.mean.toFixed(3)}`, {
      "text-anchor": "start",
      size: 9,
      fill: excl ? PAL.ink2 : PAL.ink3,
    });
    const gg = node("g", {}, s);
    node("rect", { x: pad.l, y: y - rowH / 2, width: w - pad.l - pad.r, height: rowH, fill: "transparent" }, gg);
    tipFor(gg, `${t.id}: group ${g.mean.toFixed(4)} [${g.lo.toFixed(3)}, ${g.hi.toFixed(3)}] · singles ${g.sum_singles.toFixed(4)} · superadd ${g.superadditivity.toFixed(2)} · random ${g.random.toExponential(1)}`);
  });

  text(s, pad.l, 12, `● group mean   — 95% CI   | sum of singles   · random group   ( ~ = CI includes 0 )`, { size: 9 });
}

/* ---------------------------------------------------------------- overlap */
function drawOverlap() {
  const host = $("#atlas-overlap");
  if (!host) return;
  const tasks = A.overlap.tasks;
  const cell = 42;
  const left = 92;
  const top = 66;
  const w = left + tasks.length * cell + 8;
  const h = top + tasks.length * cell + 8;
  const s = mkSvg(host, w, h);
  const m = A.overlap.matrix;

  tasks.forEach((t, j) => {
    const x = left + j * cell + cell / 2;
    const lab = text(s, x, top - 10, t, { "text-anchor": "start", size: 9 });
    lab.setAttribute("transform", `rotate(-45 ${x} ${top - 10})`);
    text(s, left - 8, top + j * cell + cell / 2 + 3, t, { "text-anchor": "end", size: 9.5, fill: PAL.ink2 });
  });

  m.forEach((row, i) => {
    row.forEach((v, j) => {
      const g = node("g", { class: "atlas-pt" }, s);
      const x = left + j * cell;
      const y = top + i * cell;
      const t = v / 100;
      node("rect", {
        x,
        y,
        width: cell - 2,
        height: cell - 2,
        fill: v === 0 ? PAL.paper : PAL.signal,
        "fill-opacity": v === 0 ? 1 : 0.08 + 0.88 * Math.pow(t, 0.6),
        stroke: PAL.rule,
        "stroke-width": 0.6,
      }, g);
      if (v > 0) {
        text(s, x + (cell - 2) / 2, y + cell / 2 + 3, String(v), {
          "text-anchor": "middle",
          size: 8.5,
          fill: t > 0.45 ? PAL.paper : PAL.ink2,
        });
      }
      tipFor(g, `${tasks[i]} ∩ ${tasks[j]}: ${v} of the top 100 shared`);
      g.addEventListener("click", () => setTask(tasks[i]));
    });
  });
  text(s, left, 12, "shared neurons in the top-100 shortlist", { size: 9 });
}

/* ---------------------------------------------------------------- neurons */
function drawNeurons() {
  const host = $("#atlas-neurons");
  if (!host) return;
  const q = ($("#atlas-search").value || "").trim().toLowerCase();
  const rows = A.neurons.filter((c) => {
    if (!q) return true;
    return (
      String(c.neuron).includes(q) ||
      String(c.layer) === q ||
      `l${c.layer}` === q ||
      `layer ${c.layer}` === q
    );
  });
  $("#atlas-ncount").textContent = `${rows.length} of ${A.neurons.length} neurons`;

  const tasks = A.overlap.tasks;
  const cell = 42;
  const rowH = 18;
  const left = 108;
  const top = 60;
  const w = left + tasks.length * cell + 10;
  const h = top + Math.max(1, rows.length) * rowH + 10;
  const s = mkSvg(host, w, h);

  tasks.forEach((t, j) => {
    const x = left + j * cell + cell / 2;
    const lab = text(s, x, top - 8, t, { "text-anchor": "end", size: 8.5 });
    lab.setAttribute("transform", `rotate(-45 ${x} ${top - 8})`);
  });

  if (!rows.length) {
    text(s, left, top + 14, "no neuron matches that filter", { size: 11, fill: PAL.ink3 });
    return;
  }

  rows.forEach((c, i) => {
    const y = top + i * rowH;
    text(s, left - 8, y + 12, `L${c.layer}·${c.neuron}`, { "text-anchor": "end", size: 8.8, fill: PAL.ink2 });
    const peak = Math.max(...tasks.map((t) => Math.abs(c.values[t] || 0)), 1e-9);
    tasks.forEach((t, j) => {
      const v = c.values[t];
      const x = left + j * cell;
      const g = node("g", {}, s);
      if (v == null) {
        text(s, x + cell / 2 - 1, y + 12, "·", { "text-anchor": "middle", size: 9, fill: PAL.rule });
        return;
      }
      const a = Math.abs(v) / peak;
      node("rect", {
        x,
        y: y + 1,
        width: cell - 2,
        height: rowH - 3,
        fill: v >= 0 ? PAL.signal : PAL.ember,
        "fill-opacity": 0.05 + 0.9 * Math.pow(a, 0.6),
        stroke: PAL.rule,
        "stroke-width": 0.5,
      }, g);
      tipFor(g, `L${c.layer} n${c.neuron} · ${t} · ${sig(v)} (${Math.round((v / peak) * 100)}% of this neuron's peak)`);
    });
  });
  text(s, left, 12, "row-normalised signed attribution · union of each task's top six", { size: 9 });
}

/* ------------------------------------------------------------ selectivity */
function drawSelectivity() {
  const host = $("#atlas-selectivity");
  if (!host) return;
  const r1 = R && R.run1;
  if (!r1 || !r1.available) {
    host.innerHTML = '<p class="empty">No session-1 probe artifacts.</p>';
    return;
  }
  const layers = r1.layers;
  const w = 780;
  const h = 250;
  const pad = { l: 46, r: 16, t: 18, b: 34 };
  const s = mkSvg(host, w, h);
  const X = (i) => pad.l + (i / Math.max(1, layers.length - 1)) * (w - pad.l - pad.r);
  const Y = (v) => h - pad.b - v * (h - pad.t - pad.b);

  node("rect", {
    x: pad.l,
    y: Y(0.35),
    width: w - pad.l - pad.r,
    height: Y(0.1) - Y(0.35),
    fill: PAL.olive,
    "fill-opacity": 0.12,
  }, s);
  text(s, pad.l + 6, Y(0.35) - 5, "predicted 10–35%", { size: 9, fill: PAL.olive });

  [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
    node("line", { x1: pad.l, x2: w - pad.r, y1: Y(v), y2: Y(v), stroke: PAL.rule }, s);
    text(s, pad.l - 7, Y(v) + 3, `${Math.round(v * 100)}%`, { "text-anchor": "end" });
  });

  let d = "";
  layers.forEach((r, i) => {
    d += `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(r.selective).toFixed(1)}`;
  });
  node("path", { d, fill: "none", stroke: PAL.signal, "stroke-width": 1.7 }, s);

  layers.forEach((r, i) => {
    const g = node("g", { class: "atlas-pt" }, s);
    node("rect", { x: X(i) - 5, y: pad.t, width: 10, height: h - pad.t - pad.b, fill: "transparent" }, g);
    node("circle", { cx: X(i), cy: Y(r.selective), r: 2.6, fill: PAL.signal, stroke: PAL.paper, "stroke-width": 0.6 }, g);
    tipFor(g, `layer ${r.layer}: ${(r.selective * 100).toFixed(1)}% selective · ${r.assoc.toLocaleString()} assoc pairs · ${r.replicated.toLocaleString()} replicated`);
    if (i % 6 === 0) text(s, X(i), h - pad.b + 14, `L${r.layer}`, { "text-anchor": "middle" });
  });

  text(s, pad.l, 10, `share of ${r1.d_mlp.toLocaleString()} neurons with a replicated label association`, { size: 9 });
  text(s, w - pad.r, 10, `median ${(r1.selective_median * 100).toFixed(1)}% · max ${(r1.selective_max * 100).toFixed(1)}%`, {
    "text-anchor": "end",
    size: 9,
    fill: PAL.ember,
  });
}

/* ------------------------------------------------------------------- boot */
async function boot() {
  if (!$("#atlas-heat")) return;
  const grab = async (p) => {
    const res = await fetch(p, { cache: "no-store" });
    if (!res.ok) throw new Error(`${p}: ${res.status}`);
    return res.json();
  };
  try {
    [A, R] = await Promise.all([grab("data/atlas.json"), grab("data/results.json")]);
  } catch (err) {
    $("#atlas-taskmeta").textContent = `Atlas data not found (${err.message}). Run experiments/build.py and serve over HTTP.`;
    return;
  }
  if (!A.available) {
    $("#atlas-taskmeta").textContent = "No session-2 artifacts yet.";
    return;
  }
  PAL = {
    ink: cssVar("--ink"),
    ink2: cssVar("--ink-2"),
    ink3: cssVar("--ink-3"),
    paper: cssVar("--paper"),
    rule: cssVar("--rule"),
    signal: cssVar("--signal"),
    ember: cssVar("--ember"),
    olive: cssVar("--olive"),
  };

  renderTasks();
  renderMeta();
  renderLayer();
  bindHeat();
  drawHeat();
  drawCurve();
  drawScatter();

  const toggle = $("#atlas-group-toggle");
  toggle.innerHTML = ["2", "5"]
    .map((k) => `<button type="button" data-g="${k}" aria-pressed="${state.group === k}">${k}-way</button>`)
    .join("");
  toggle.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      state.group = b.dataset.g;
      toggle.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.g === state.group));
      drawGroups();
    })
  );
  drawGroups();
  drawOverlap();
  drawNeurons();
  drawSelectivity();

  $("#atlas-search").addEventListener("input", drawNeurons);

  let t = null;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      drawHeat();
      drawCurve();
      drawScatter();
      drawGroups();
      drawOverlap();
      drawNeurons();
      drawSelectivity();
    }, 140);
  });
}

document.addEventListener("DOMContentLoaded", boot);
