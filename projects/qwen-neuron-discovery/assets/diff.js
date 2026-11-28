/* Base vs Instruct — reads data/diff.json (session 4, E7.1) and nothing else.
   Every number is written by experiments/build.py from results/run4.
   Hand-drawn SVG: no chart library, no build step. */
const NS = "http://www.w3.org/2000/svg";
const $ = (sel, root = document) => root.querySelector(sel);
const css = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";

let D = null;
const P = {};

const pct = (v, n = 2) => (v == null ? "—" : `${(v * 100).toFixed(n)}%`);
const f3 = (v) => (v == null ? "—" : Number(v).toFixed(3));
const f2 = (v) => (v == null ? "—" : Number(v).toFixed(2));
const num = (v) => (v == null ? "—" : Number(v).toLocaleString("en-US"));

function palette() {
  for (const k of ["ink", "ink-2", "ink-3", "rule", "paper-3", "signal",
                   "signal-ink", "ember", "olive", "plum", "teal"]) {
    P[k.replace("-", "")] = css(`--${k}`);
  }
}
function mkSvg(host, w, h) {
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
function label(parent, x, y, str, extra = {}) {
  const t = node("text", { x, y, ...extra }, parent);
  t.textContent = str;
  t.setAttribute("font-family", "ui-monospace, SFMono-Regular, Menlo, monospace");
  t.setAttribute("font-size", extra.size || 9.5);
  t.setAttribute("fill", extra.fill || P.ink3);
  if (extra.anchor) t.setAttribute("text-anchor", extra.anchor);
  return t;
}
function line(parent, x1, y1, x2, y2, extra = {}) {
  return node("line", { x1, y1, x2, y2, stroke: extra.stroke || P.rule,
    "stroke-width": extra.w || 1, "stroke-dasharray": extra.dash || "" }, parent);
}
function tip(el, text) {
  const t = document.createElementNS(NS, "title");
  t.textContent = text;
  el.appendChild(t);
}
function chip(host, text, kind) {
  const s = document.createElement("span");
  s.className = `chip ${kind || ""}`.trim();
  s.textContent = text;
  host.appendChild(s);
  return s;
}

/* -------------------------------------------------------------- headline */
function renderHead() {
  const host = $("#diff-head");
  host.innerHTML = "";
  const top = D.per_layer.reduce((a, r) => (r.n_diff > a.n_diff ? r : a), D.per_layer[0] || {});
  const cards = [
    ["diff neurons", num(D.n_diff_neurons), `${pct(D.frac_diff_neurons, 3)} of all neurons`],
    ["strongest layer", top.layer == null ? "—" : `L${top.layer}`,
      `${num(top.n_diff)} diff neurons`],
    ["not gain-explained", pct(D.frac_not_gain_explained, 0),
      "of the reported diffs"],
    ["paired prompts", num(D.n_prompts), `${num(D.tokens)} tokens`],
  ];
  for (const [k, v, note] of cards) {
    const c = document.createElement("div");
    c.className = "stat";
    c.innerHTML = `<span class="k">${k}</span><span class="v">${v}</span>` +
      `<span class="note">${note}</span>`;
    host.appendChild(c);
  }
  const g = $("#diff-verdict");
  g.innerHTML = "";
  chip(g, `E7.1 gate: ${D.gate.verdict || "—"}`,
    D.gate.verdict === "pass" ? "olive" : D.gate.verdict === "weak" ? "" : "ember");
  chip(g, `base ${D.model_base.split("/").pop()} → ${D.model_instruct.split("/").pop()}`, "");
  chip(g, `${num(D.n_layers)} layers · max len ${D.max_length}`, "");
}

/* ------------------------------------------------------- per-layer bars */
function renderLayers() {
  const host = $("#diff-layers");
  const rows = D.per_layer;
  const W = Math.max(560, rows.length * 22 + 90), H = 260;
  const s = mkSvg(host, W, H);
  const pad = { l: 54, r: 54, t: 26, b: 40 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const maxN = Math.max(1, ...rows.map((r) => r.n_diff));
  const gains = rows.map((r) => r.gain ?? 1);
  const gMin = Math.min(...gains, 1), gMax = Math.max(...gains, 1);
  const gw = (v) => pad.l + (iw * (v - gMin)) / Math.max(gMax - gMin, 1e-6);
  const bw = iw / rows.length;

  label(s, pad.l - 12, pad.t - 10, "diff neurons", { anchor: "end", size: 9 });
  label(s, W - pad.r + 12, pad.t - 10, "residual gain", { size: 9, fill: P.signal });

  for (let i = 1; i <= 4; i++) {
    const y = pad.t + ih - (ih * i) / 4;
    line(s, pad.l, y, pad.l + iw, y, { dash: "2 4" });
    label(s, pad.l - 6, y + 3, String(Math.round((maxN * i) / 4)), { anchor: "end" });
  }
  rows.forEach((r, i) => {
    const hgt = Math.max(1, (ih * r.n_diff) / maxN);
    const x = pad.l + i * bw + 1.5;
    const rect = node("rect", {
      x, y: pad.t + ih - hgt, width: Math.max(2, bw - 3), height: hgt,
      fill: r.strict_diff > 0 ? P.signal : P.paper3 || "#ccc",
      opacity: r.n_diff ? 0.95 : 0.5,
    }, s);
    tip(rect, `L${r.layer}: ${r.n_diff} diff neurons, ${r.strict_diff} strict, ` +
      `null ${f3(r.null_threshold)}, gain ${f2(r.gain)}`);
    if (i % 3 === 0 || rows.length <= 12) {
      label(s, x + bw / 2 - 1.5, H - pad.b + 14, String(r.layer), { anchor: "middle" });
    }
  });
  const pts = rows.map((r, i) => [pad.l + i * bw + bw / 2, pad.t + ih - ((r.gain - gMin) / Math.max(gMax - gMin, 1e-6)) * ih]);
  node("path", {
    d: pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(""),
    fill: "none", stroke: P.signal, "stroke-width": 1.6, "stroke-linejoin": "round",
  }, s);
  label(s, pad.l, H - 6, `layers 0–${rows[rows.length - 1].layer}`, {});
  label(s, W - pad.r, H - 6, "bar = diff neurons · line = residual gain", { anchor: "end" });
  const cap = document.getElementById("diff-layers-cap");
  if (cap) {
    const worst = rows.reduce((a, r) => (r.n_diff > a.n_diff ? r : a), rows[0]);
    cap.textContent = `Strongest layer: L${worst.layer} with ${num(worst.n_diff)} diff neurons ` +
      `(${pct(worst.frac_diff, 1)} of its neurons, gain ${f2(worst.gain)}). ` +
      `Total ${num(D.n_diff_neurons)}; ${num(D.per_layer.reduce((a, r) => a + r.strict_diff, 0))} of those are not gain-explained.`;
  }
}

/* -------------------------------------------------------- top neurons */
function renderTop() {
  const host = $("#diff-top");
  host.innerHTML = "";
  if (!D.top_neurons.length) {
    host.textContent = "No neuron passed the paired null and the split-half check.";
    return;
  }
  const tbl = document.createElement("table");
  tbl.className = "dtable";
  tbl.innerHTML = `<thead><tr><th>neuron</th><th>base</th><th>instruct</th>
    <th>Δ density</th><th>task</th><th>gain?</th></tr></thead>`;
  const tb = document.createElement("tbody");
  for (const r of D.top_neurons.slice(0, 18)) {
    const tr = document.createElement("tr");
    tr.className = "clickable";
    tr.innerHTML = `<td class="mono">L${r.layer} · ${r.neuron}</td>` +
      `<td class="mono">${f3(r.base)}</td><td class="mono">${f3(r.instruct)}</td>` +
      `<td class="mono">${r.delta > 0 ? "+" : ""}${f3(r.delta)}</td>` +
      `<td>${r.task || "—"}${r.task_share == null ? "" : ` <span class="dim">${pct(r.task_share, 0)}</span>`}</td>` +
      `<td>${r.not_gain_explained ? "not gain" : "gain"}</td>`;
    tr.addEventListener("click", () => showDetail(r));
    tb.appendChild(tr);
  }
  tbl.appendChild(tb);
  host.appendChild(tbl);
  showDetail(D.top_neurons[0]);
}

function showDetail(r) {
  const host = $("#diff-detail");
  host.innerHTML = "";
  const h = document.createElement("h3");
  h.textContent = `L${r.layer} · neuron ${r.neuron}`;
  host.appendChild(h);
  const meta = document.createElement("p");
  meta.className = "dim";
  meta.textContent = `firing density ${f3(r.base)} → ${f3(r.instruct)} · ` +
    (r.task ? `largest task shift on ${r.task}${r.task_share == null ? "" : ` (${pct(r.task_share, 0)} of its total)`} · ` : "") +
    (r.not_gain_explained ? "the growth is not a layer-norm gain change" : "consistent with a gain change");
  host.appendChild(meta);
  for (const ex of r.examples || []) {
    const box = document.createElement("div");
    box.className = "ex";
    const pre = document.createElement("pre");
    pre.textContent = ex.prompt;
    const tag = document.createElement("span");
    tag.className = "mono dim";
    tag.textContent = `base ${f3(ex.base)} → instruct ${f3(ex.instruct)}`;
    box.appendChild(pre);
    box.appendChild(tag);
    host.appendChild(box);
  }
  if (!(r.examples || []).length) {
    const p = document.createElement("p");
    p.className = "dim";
    p.textContent = "No prompt-level example was exported for this neuron.";
    host.appendChild(p);
  }
}

/* --------------------------------------------------------- task shift */
function renderTasks() {
  const host = $("#diff-tasks");
  host.innerHTML = "";
  if (!D.task_shift.length) {
    host.textContent = "No task-conditional shift was exported.";
    return;
  }
  for (const blk of D.task_shift) {
    const wrap = document.createElement("div");
    wrap.className = "taskblock";
    const h = document.createElement("h3");
    h.textContent = `Layer ${blk.layer}`;
    wrap.appendChild(h);
    const s = mkSvg(wrap, 520, 30 + blk.tasks.length * 20);
    const max = Math.max(...blk.tasks.map((t) => t.mean_abs_delta), 1e-6);
    blk.tasks.forEach((t, i) => {
      const y = 18 + i * 20;
      const w = (360 * t.mean_abs_delta) / max;
      const rect = node("rect", { x: 108, y: y - 9, width: Math.max(1, w), height: 12,
        fill: P.signal, opacity: 0.85 }, s);
      tip(rect, `${t.task}: mean |Δ| ${f3(t.mean_abs_delta)}, ` +
        `${pct(t.frac_neurons_moved_05, 1)} of neurons moved > 0.05`);
      label(s, 100, y, t.task, { anchor: "end", size: 9 });
      label(s, 116 + Math.max(1, w), y, `${f3(t.mean_abs_delta)}`, { size: 9 });
    });
    host.appendChild(wrap);
  }
}

/* ------------------------------------------------------------- ledger */
function renderLedger() {
  const host = $("#diff-ledger");
  host.innerHTML = "";
  const rows = [
    ["E7.1 activation diff", "run", `${num(D.n_diff_neurons)} diff neurons, gate ${D.gate.verdict}`],
    ["E7.2 crosscoder", "not run", D.crosscoder.reason],
    ["refusal rows", "not measurable", D.refusal.reason],
  ];
  for (const [what, state, why] of rows) {
    const div = document.createElement("div");
    div.className = "lrow";
    const kind = state === "run" ? "olive" : "ember";
    div.innerHTML = `<div class="lhead"><span class="mono">${what}</span>` +
      `<span class="chip ${kind}">${state}</span></div><p>${why}</p>`;
    host.appendChild(div);
  }
}

async function main() {
  palette();
  D = await (await fetch("data/diff.json")).json();
  if (!D.available) {
    $("#diff-head").textContent = "No session-4 artifacts are present in this build.";
    return;
  }
  renderHead();
  renderLayers();
  renderTop();
  renderTasks();
  renderLedger();
}

main();
