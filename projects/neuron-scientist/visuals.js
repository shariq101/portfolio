/* Neuron Scientist — layer instrument.
   Every mark is computed at load time from two artifacts:
     public/data/deepseek-moe.json   verified per-layer counts
     public/data/moe-flow.json       per-neuron structure aggregated by script
   No framework, no chart library, hand-built SVG.

   The figures are ordered as an argument, not as a gallery:
     01  the two axes of evidence (tuned vs necessary) over depth
     02  where the causal load sits inside the expert pool
     03  which prompt kinds are load-bearing at which depth
     04  what clears the tuning gate vs what survives conjunction
     05  the ledger itself, every hypothesis accounted for
     06  what the measurement cost and what is still queued
*/
const MOE_URL = "public/data/deepseek-moe.json";
const FLOW_URL = "public/data/moe-flow.json";
const QUEUE_URL = "kaggle/queue-state.json";

const INK = "#17150f";
const RUST = "#a8402a";
const BLUE = "#2f4f6b";
const MOSS = "#5b6b42";
const SAND = "#b08a52";
const GREY = "#7c7568";
const RULE = "rgba(23,21,15,.13)";
const RULE_SOFT = "rgba(23,21,15,.07)";
const MOE_LAYERS_TOTAL = 26;

const nf = new Intl.NumberFormat("en-US");
const num = (n) => (n == null ? "—" : nf.format(Math.round(n)));
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* A single-hue ramp keeps the figures comparable: paper → ink. */
function ramp(t, to = [34, 64, 90], from = [250, 247, 239]) {
  const f = Math.max(0, Math.min(1, t));
  return `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * f)).join(",")})`;
}

let MOE = null;
let FLOW = null;
let QUEUE = null;

init();

async function init() {
  try {
    const [moe, flow, queue] = await Promise.all([
      getJSON(MOE_URL, "no-cache"),
      getJSON(FLOW_URL, "no-cache"),
      getJSON(QUEUE_URL, "no-store").catch(() => null),
    ]);
    MOE = moe;
    FLOW = flow;
    QUEUE = queue;
    paint();
  } catch (err) {
    document.getElementById("viz-body").innerHTML =
      `<section class="section shell"><div class="viz-panel"><div class="viz-head"><span class="viz-title">The artifact did not load</span></div>
       <p>Serve <code>web/</code> and reload: <code>python3 -m http.server 8843 --directory web</code></p>
       <p class="mono">${esc(err.message || err)}</p></div></section>`;
  }
}

async function getJSON(url, cache) {
  const r = await fetch(url, { cache });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText} on ${url}`);
  return r.json();
}

/* ---------------------------------------------------------------- page */

function paint() {
  const rows = FLOW.rows;
  const n = rows.length;
  const gpuSeconds = rows.reduce((s, r) => s + (r.gpu.seconds || 0), 0);
  const peak = Math.max(...rows.map((r) => r.gpu.peak_gib || 0));
  const supported = rows.reduce((s, r) => s + r.joint.supported, 0);
  const sharedSupported = rows.reduce((s, r) => s + r.experts.shared.supported, 0);

  document.getElementById("head-meta").textContent =
    `${n} layers · ${num(FLOW.totals.neurons)} units · ${num(supported)} supported`;
  document.getElementById("foot-counts").textContent =
    `${n} layers · ${num(FLOW.totals.neurons)} neurons`;
  document.title = `Layer instrument — ${n} MoE layers — Neuron Scientist`;

  document.getElementById("statband").innerHTML = [
    ["Verified layers", `${n} <em>/ ${MOE_LAYERS_TOTAL}</em>`, `layers ${rows[0].layer}–${rows[n - 1].layer}`],
    ["Neurons audited", num(FLOW.totals.neurons), `${num(rows[0].neurons)} per layer`],
    ["Hypotheses tested", num(FLOW.totals.hypotheses), "six claims per neuron"],
    ["Jointly supported", num(supported), `${pct(supported / FLOW.totals.neurons, 2)} of audited units`],
    ["GPU time", `${(gpuSeconds / 3600).toFixed(1)} h`, `${peak.toFixed(1)} GiB peak`],
  ].map(([label, value, note]) =>
    `<div class="stat"><span class="mono">${esc(label)}</span><strong>${value}</strong><span>${esc(note)}</span></div>`).join("");

  document.getElementById("viz-body").innerHTML = `
    ${readSection(rows, supported, sharedSupported)}
    <div class="shell">${necessitySection(rows)}</div>
    <div class="shell">${expertSection(rows)}</div>
    <div class="shell">${kindDepthSection(rows)}</div>
    <div class="shell">${gateSection(rows)}</div>
    <div class="shell">${ledgerSection()}</div>
    <div class="shell viz-grid">
      ${computeSection(rows)}
      ${queueSection(rows)}
    </div>
    ${sourceSection()}`;

  bindHover();
}

/* ---------------------------------------------------------------- shell */

function figure(kicker, title, lede, body, caption) {
  return `<section class="section viz-fig">
    <div class="section-head">
      <div><div class="kicker">${esc(kicker)}</div></div>
      <div><h2>${title}</h2>${lede ? `<p class="section-lede">${lede}</p>` : ""}</div>
    </div>
    ${body}
    ${caption ? `<p class="viz-cap">${caption}</p>` : ""}
  </section>`;
}

function frame(title, hint, svg, legend = "") {
  return `<div class="viz-panel">
    <div class="viz-head"><span class="viz-title">${esc(title)}</span><span class="viz-hint">${esc(hint)}</span></div>
    <div class="viz-body">${svg}</div>
    ${legend ? `<div class="viz-legend">${legend}</div>` : ""}
  </div>`;
}

function key(color, label, opts = {}) {
  const style = `background:${color}${opts.hollow ? ";background:transparent;border:1px solid " + color : ""}`;
  return `<span class="viz-key"><i style="${style}"></i>${esc(label)}</span>`;
}

function dot(x, y, r, color, tip, extra = "") {
  return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${color}"
    ${extra}${tip ? ` data-tip="${esc(tip)}"` : ""}></circle>`;
}

/* ------------------------------------------------------- 00 reading notes */

function readSection(rows, supported, sharedSupported) {
  const zeroCounts = rows.map((r) => r.experts.h2_share.filter((v) => v === 0).length);
  const sharedShare = FLOW.shared_width / rows[0].neurons;
  return `<section class="section shell viz-read">
    <div>
      <span class="mono">01 · the question</span>
      <p>For every MLP neuron in a layer, six pre-registered claims were tested. Nothing is sampled: ${num(FLOW.totals.neurons)} neurons and ${num(FLOW.totals.hypotheses)} hypotheses appear in the record, including the ones that failed.</p>
    </div>
    <div>
      <span class="mono">02 · the finding</span>
      <p>Tuning is common and grows with depth (${pct(Math.min(...rows.map((r) => r.h1_share)))}–${pct(Math.max(...rows.map((r) => r.h1_share)))} of neurons). Single-neuron necessity is not: H2 uses a within-layer rank null with a 5% boundary, so its own chance rate is 5%, and every layer sits at or just under it.</p>
    </div>
    <div>
      <span class="mono">03 · where the load is</span>
      <p>The shared expert block is ${pct(sharedShare)} of a layer's units and holds ${pct(sharedSupported / supported, 0)} of all ${num(supported)} jointly supported neurons. Between ${Math.min(...zeroCounts)} and ${Math.max(...zeroCounts)} of the 64 routed experts per layer contain no causally accepted neuron at all.</p>
    </div>
  </section>`;
}

/* --------------------------------------------- 01 two axes over depth */

function necessitySection(rows) {
  const n = rows.length;
  const W = 1200, H = 410, P = { l: 84, r: 252 };
  const yTop = 26, shareH = 140, yTop2 = 236, supH = 132;
  const iw = W - P.l - P.r;
  const x = (i) => P.l + (n === 1 ? iw / 2 : (iw * i) / (n - 1));
  const SHARE_MAX = 0.5;
  const ys = (v) => yTop + shareH * (1 - v / SHARE_MAX);
  const maxSup = Math.ceil(Math.max(...rows.map((r) => r.joint.supported)) / 50) * 50;
  const yc = (v) => yTop2 + supH * (1 - v / maxSup);

  const shareTicks = [0, 0.1, 0.2, 0.3, 0.4, 0.5].map((v) =>
    `<line x1="${P.l}" x2="${W - P.r}" y1="${ys(v).toFixed(1)}" y2="${ys(v).toFixed(1)}" stroke="${v === 0 ? RULE : RULE_SOFT}"></line>
     <text x="${P.l - 10}" y="${(ys(v) + 3).toFixed(1)}" text-anchor="end" class="viz-axis">${(v * 100).toFixed(0)}%</text>`).join("");

  const supTicks = [0, maxSup / 2, maxSup].map((v) =>
    `<line x1="${P.l}" x2="${W - P.r}" y1="${yc(v).toFixed(1)}" y2="${yc(v).toFixed(1)}" stroke="${v === 0 ? RULE : RULE_SOFT}"></line>
     <text x="${P.l - 10}" y="${(yc(v) + 3).toFixed(1)}" text-anchor="end" class="viz-axis">${num(v)}</text>`).join("");

  const line = (vals, yf) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${yf(v).toFixed(1)}`).join(" ");

  const h1 = rows.map((r) => r.h1_share);
  const h2 = rows.map((r) => r.h2_share);
  const sup = rows.map((r) => r.joint.supported);

  const h1Dots = rows.map((r, i) => dot(x(i), ys(r.h1_share), 2.7, RUST,
    `layer ${r.layer} · H1 tuned|${num(r.tests.h1.accepted)} neurons · ${pct(r.h1_share)}|mean rank AUC ${r.mean_auc}`)).join("");
  const h2Dots = rows.map((r, i) => dot(x(i), ys(r.h2_share), 2.4, BLUE,
    `layer ${r.layer} · H2 causal|${num(r.tests.h2.accepted)} neurons · ${pct(r.h2_share, 2)}|mean |Δp| ${r.mean_dprob} · boundary 5%`)).join("");
  const supDots = rows.map((r, i) => dot(x(i), yc(r.joint.supported), 3, MOSS,
    `layer ${r.layer} · jointly supported|${num(r.joint.supported)} neurons · ${pct(r.supported_share, 3)}|of ${num(r.neurons)} neurons`)).join("");

  const stems = rows.map((r, i) =>
    `<line x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${(yTop2 + supH).toFixed(1)}" y2="${yc(r.joint.supported).toFixed(1)}" stroke="${MOSS}" stroke-width="1" opacity=".45"></line>`).join("");

  const peakI = sup.indexOf(Math.max(...sup));
  const boundaryY = ys(FLOW.h2_boundary || 0.05);

  const ticks = rows.map((r, i) =>
    `<text x="${x(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" class="viz-axis">${r.layer}</text>`).join("");

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="viz-svg" role="img"
      aria-label="Two panels sharing a depth axis: H1 tuning share and H2 causal share per layer, then the count of jointly supported neurons per layer.">
      ${shareTicks}
      <line x1="${P.l}" x2="${W - P.r}" y1="${boundaryY.toFixed(1)}" y2="${boundaryY.toFixed(1)}"
        stroke="${BLUE}" stroke-width="1" stroke-dasharray="4 3" opacity=".55"></line>
      <path d="${line(h1, ys)}" fill="none" stroke="${RUST}" stroke-width="1.7"></path>
      <path d="${line(h2, ys)}" fill="none" stroke="${BLUE}" stroke-width="1.7"></path>
      ${h1Dots}${h2Dots}
      <text x="${W - P.r + 10}" y="${(ys(h1[n - 1]) - 6).toFixed(1)}" class="viz-strong" fill="${RUST}">H1 tuned</text>
      <text x="${W - P.r + 10}" y="${(ys(h1[n - 1]) + 8).toFixed(1)}" class="viz-axis">${pct(h1[n - 1])} at L${rows[n - 1].layer}</text>
      <text x="${W - P.r + 10}" y="${(ys(h2[n - 1]) - 6).toFixed(1)}" class="viz-strong" fill="${BLUE}">H2 causal</text>
      <text x="${W - P.r + 10}" y="${(ys(h2[n - 1]) + 8).toFixed(1)}" class="viz-axis">${pct(h2[n - 1], 2)} · on the 5% boundary</text>
      <text x="6" y="${yTop - 10}" class="viz-axis">share of neurons</text>

      ${supTicks}${stems}${supDots}
      <line x1="${P.l}" x2="${W - P.r}" y1="${yTop2 + supH}" y2="${yTop2 + supH}" stroke="${RULE}"></line>
      <text x="${W - P.r + 10}" y="${(yc(sup[peakI]) - 6).toFixed(1)}" class="viz-strong" fill="${MOSS}">joint supported</text>
      <text x="${W - P.r + 10}" y="${(yc(sup[peakI]) + 8).toFixed(1)}" class="viz-axis">peak ${num(sup[peakI])} · L${rows[peakI].layer}</text>
      <text x="6" y="${yTop2 - 10}" class="viz-axis">joint supported neurons</text>
      ${ticks}
    </svg>`;

  return figure(
    "01 · the two axes",
    "Reads a kind is not the same as moves the readout.",
    `H1 asks whether a neuron prefers one controlled kind of prompt; H2 asks whether zeroing it alone moves the base answer. Both are plotted on the same depth axis, so the distance between the two lines is the result: selectivity accumulates with depth, while single-neuron necessity does not.`,
    frame("Per-layer share of 92,928 neurons · H1 / H2", "hover a point", svg,
      `${key(RUST, "H1 · tuned to a kind")}${key(BLUE, "H2 · causal under zeroing")}${key(MOSS, "joint supported")}`),
    `H2 is scored against a <em>within-layer rank null</em>: p ≤ .05 and |Δp| ≥ .002. A 5% clearance rate is therefore what the boundary itself admits, and layers ${rows[0].layer}–${rows[n - 1].layer} sit at ${pct(Math.min(...h2), 2)}–${pct(Math.max(...h2), 2)}. The count is not the evidence; the structure is (figures 02 and 03).`
  );
}

/* --------------------------------------- 02 load inside the expert pool */

function expertSection(rows) {
  const n = rows.length;
  const W = 1200, left = 40, rowH = 15.4, top = 44;
  const cellW = 9.4, gap = 1.5, step = cellW + gap;
  const routedW = FLOW.routed_experts * step;
  const sharedX = left + routedW + 26;
  const rightX = sharedX + 2 * step + 16;
  const H = top + n * rowH + 54;
  const ceiling = Math.max(...rows.flatMap((r) => [...r.experts.h2_share, r.experts.shared.h2_share]));

  let cells = "", rowLabels = "", notes = "";
  rows.forEach((r, ri) => {
    const y = top + ri * rowH;
    rowLabels += `<text x="${left - 8}" y="${(y + 10.5).toFixed(1)}" text-anchor="end" class="viz-axis">${r.layer}</text>`;
    r.experts.h2_share.forEach((v, ei) => {
      const x = left + ei * step;
      const zero = v === 0;
      cells += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cellW}" height="${cellW + 4}"
        fill="${ramp(Math.sqrt(v / ceiling), [34, 64, 90])}"
        stroke="${zero ? "rgba(23,21,15,.22)" : "none"}" stroke-width="${zero ? 0.7 : 0}"
        data-tip="${esc(`layer ${r.layer} · routed expert ${ei}|${num(r.experts.supported[ei])} supported neurons|H2 accepted ${pct(v, 1)} of ${num(r.experts.width)}`)}"></rect>`;
    });
    const sv = r.experts.shared.h2_share;
    for (let k = 0; k < 2; k += 1) {
      cells += `<rect x="${(sharedX + k * step).toFixed(1)}" y="${y.toFixed(1)}" width="${cellW}" height="${cellW + 4}"
        fill="${ramp(Math.sqrt(sv / ceiling), [168, 64, 34])}"
        data-tip="${esc(`layer ${r.layer} · shared experts|${num(r.experts.shared.supported)} supported neurons|H2 accepted ${pct(sv, 1)} of ${num(r.experts.shared.width)}`)}"></rect>`;
    }
    const zeros = r.experts.h2_share.filter((v) => v === 0).length;
    notes += `<text x="${rightX.toFixed(1)}" y="${(y + 10.5).toFixed(1)}" class="viz-label">shared ${pct(sv, 0)}</text>
      <text x="${(rightX + 84).toFixed(1)}" y="${(y + 10.5).toFixed(1)}" class="viz-axis">${zeros}/64 experts empty</text>`;
  });

  const ticks = [0, 16, 32, 48, 63].map((e) =>
    `<text x="${(left + e * step + cellW / 2).toFixed(1)}" y="${top - 10}" text-anchor="middle" class="viz-axis">${e}</text>`).join("");

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="viz-svg" role="img"
      aria-label="Grid of 64 routed experts and the shared block for each layer, shaded by the share of each expert's neurons whose causal claim was accepted.">
      ${ticks}
      <text x="${(left + routedW / 2).toFixed(0)}" y="${top - 24}" text-anchor="middle" class="viz-axis">64 routed experts →</text>
      <text x="${(sharedX + step).toFixed(0)}" y="${top - 24}" text-anchor="middle" class="viz-axis">shared</text>
      <line x1="${(sharedX - 13).toFixed(1)}" x2="${(sharedX - 13).toFixed(1)}" y1="${top - 6}" y2="${(top + n * rowH - 2).toFixed(1)}" stroke="${RULE}"></line>
      ${cells}${rowLabels}${notes}
      <text x="${left - 8}" y="${top - 24}" text-anchor="end" class="viz-axis">layer</text>
      <text x="${left}" y="${H - 22}" class="viz-axis">cell = one expert · shade = share of its ${num(FLOW.expert_width)} neurons with an accepted H2 claim · outlined cells are exactly zero</text>
    </svg>`;

  const sharedSup = rows.reduce((s, r) => s + r.experts.shared.supported, 0);
  const allSup = rows.reduce((s, r) => s + r.joint.supported, 0);
  const empties = rows.map((r) => r.experts.h2_share.filter((v) => v === 0).length);

  return figure(
    "02 · the route",
    "The load is not spread across the pool.",
    `A MoE layer routes each token to a few of 64 experts, plus two shared experts that every token passes through. Colouring each expert by how much of it survives ablation shows where the layer's causal weight actually sits — and the answer is lopsided.`,
    frame("H2 acceptance per expert, layer by layer", "hover a cell", svg,
      `${key(ramp(0.15, [34, 64, 90]), "routed · low")}${key(ramp(0.6, [34, 64, 90]), "routed · high")}${key(ramp(0.92, [168, 64, 34]), "shared block")}`),
    `The shared block is ${pct(FLOW.shared_width / rows[0].neurons)} of a layer's neurons and carries ${pct(sharedSup / allSup, 0)} of every supported unit in the tranche (${num(sharedSup)} of ${num(allSup)}), reaching ${pct(Math.max(...rows.map((r) => r.experts.shared.h2_share)))} H2 acceptance against a 5% chance rate. Meanwhile ${Math.min(...empties)}–${Math.max(...empties)} of 64 routed experts per layer have <em>no</em> causally accepted neuron. This is the atlas's central asymmetry: most routed capacity is not individually necessary for this battery, and the units that are sit in the path every token takes.`
  );
}

/* ------------------------------------------- 03 prompt kinds by depth */

function kindDepthSection(rows) {
  const kinds = FLOW.kinds;
  const peaks = FLOW.kind_peak_layer;
  const order = kinds.slice().sort((a, b) => peaks[a] - peaks[b]);
  const W = 1200, left = 116, right = 236, top = 30;
  const cw = (W - left - right) / rows.length;
  const ch = 40;
  const H = top + order.length * ch + 44;
  const maxShare = Math.max(...rows.flatMap((r) => r.kind_share));
  const darkest = [34, 64, 90];

  const colLabels = rows.map((r, i) =>
    `<text x="${(left + i * cw + cw / 2).toFixed(1)}" y="${top - 10}" text-anchor="middle" class="viz-axis">L${r.layer}</text>`).join("");

  let cells = "", labels = "", notes = "";
  order.forEach((kind, ri) => {
    const ki = kinds.indexOf(kind);
    const y = top + ri * ch;
    labels += `<text x="${left - 10}" y="${(y + ch / 2 + 3).toFixed(1)}" text-anchor="end" class="viz-label">${esc(cap(kind))}</text>`;
    rows.forEach((r, i) => {
      const v = r.kind_share[ki];
      cells += `<rect x="${(left + i * cw + 1).toFixed(1)}" y="${(y + 1).toFixed(1)}"
        width="${(cw - 2).toFixed(1)}" height="${(ch - 2).toFixed(1)}"
        fill="${ramp(Math.pow(v / maxShare, 0.75), darkest)}"
        data-tip="${esc(`layer ${r.layer} · ${kind}|${pct(v)} of this kind's causal mass|mass ${r.kind_mass[ki]} · peak at L${peaks[kind]}`)}"></rect>`;
    });
    const peakI = rows.findIndex((r) => r.layer === peaks[kind]);
    if (peakI >= 0) {
      cells += `<line x1="${(left + peakI * cw + 3).toFixed(1)}" x2="${(left + (peakI + 1) * cw - 3).toFixed(1)}"
        y1="${(y + ch - 3).toFixed(1)}" y2="${(y + ch - 3).toFixed(1)}" stroke="${RUST}" stroke-width="2"></line>`;
    }
    notes += `<text x="${W - right + 14}" y="${(y + ch / 2 + 3).toFixed(1)}" class="viz-axis">peak L${peaks[kind]} · ${pct(Math.max(...rows.map((r) => r.kind_share[ki])), 1)}</text>`;
  });

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="viz-svg" role="img"
      aria-label="Heat matrix of where each prompt kind's causal mass sits across the measured layers, sorted by peak layer.">
      ${colLabels}${cells}${labels}${notes}
      <text x="${left}" y="${H - 16}" class="viz-axis">share of that kind's total ablation effect, across layers ${rows[0].layer}–${rows[rows.length - 1].layer} · red mark = peak layer</text>
    </svg>`;

  const chain = order.map((k) => `${k} L${peaks[k]}`).join(" → ");

  return figure(
    "03 · the depth ordering",
    "Each kind of prompt is load-bearing at its own depth.",
    `The 24 prompts fall into eight kinds, three exemplars each. For one kind, sum the absolute ablation effect of every neuron in a layer; then ask which layer holds the largest share. Sorting the rows by that peak turns the matrix into a staircase.`,
    frame("Where each kind's causal mass peaks", "hover a cell", svg,
      `${key(ramp(0.02, [34, 64, 90]), "little of the kind's mass")}${key(ramp(0.55, [34, 64, 90]), "much of it")}`),
    `Reading top to bottom: ${esc(chain)}. The ordering is not imposed on the data — it is the argmax per row — and it lines up with what the model must do with each input: token-level regularities resolved early, syntax-shaped kinds mid-stack, factual and conversational material later. Shares are normalised within the ${rows.length} measured layers, so this is a statement about <em>this tranche</em>, not about all 26 layers. A neuron that is not load-bearing anywhere contributes nothing to any column; that absence is part of the result.`
  );
}

/* ----------------------------------- 04 gate cleared vs conjunction kept */

function gateSection(rows) {
  const kinds = FLOW.kinds;
  const tuned = kinds.map((_, i) => rows.reduce((s, r) => s + r.kind_tuned[i], 0));
  const supported = kinds.map((_, i) => rows.reduce((s, r) => s + r.kind_supported[i], 0));
  const tunedTotal = tuned.reduce((a, b) => a + b, 0);
  const supportedTotal = supported.reduce((a, b) => a + b, 0);
  const tunedShare = tuned.map((v) => v / tunedTotal);
  const supportedShare = supported.map((v) => v / supportedTotal);

  const W = 1200, H = 330, left = 96, bottom = 56, top = 34;
  const span = (W - left - 40) / kinds.length;
  const maxV = Math.max(...tunedShare);
  const plotH = H - top - bottom;
  const y = (v) => top + plotH * (1 - v / maxV);
  const bw = 22;

  let bars = "", labels = "", values = "";
  kinds.forEach((kind, i) => {
    const cx = left + span * i + span / 2;
    labels += `<text x="${cx.toFixed(1)}" y="${H - bottom + 18}" text-anchor="middle" class="viz-axis">${esc(kind)}</text>`;
    const barsFor = [
      { v: tunedShare[i], c: SAND, label: "tuned", dx: -bw - 3, raw: tuned[i] },
      { v: supportedShare[i], c: RUST, label: "supported", dx: 3, raw: supported[i] },
    ];
    barsFor.forEach((b) => {
      const h = plotH * (b.v / maxV);
      bars += `<rect x="${(cx + b.dx).toFixed(1)}" y="${(top + plotH - h).toFixed(1)}" width="${bw}" height="${Math.max(h, 0.6).toFixed(1)}"
        fill="${b.c}" data-tip="${esc(`${b.label} · ${kind}|${num(b.raw)} neurons|${pct(b.v)} of the ${b.label} set`)}"></rect>`;
      values += `<text x="${(cx + b.dx + bw / 2).toFixed(1)}" y="${(top + plotH - h - 5).toFixed(1)}" text-anchor="middle" class="viz-axis">${(b.v * 100).toFixed(b.v > 0.1 ? 0 : 1)}</text>`;
    });
  });

  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const v = maxV * f;
    return `<line x1="${left}" x2="${W - 40}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${f === 0 ? RULE : RULE_SOFT}"></line>
      <text x="${left - 10}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" class="viz-axis">${(v * 100).toFixed(0)}%</text>`;
  }).join("");

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="viz-svg" role="img"
      aria-label="Paired bars per prompt kind: share of all H1-accepted neurons, and share of all jointly supported neurons.">
      ${grid}${bars}${values}${labels}
      <text x="${left - 10}" y="${top - 12}" text-anchor="end" class="viz-axis">share of set</text>
    </svg>`;

  const topTuned = kinds[tunedShare.indexOf(Math.max(...tunedShare))];
  const topSup = kinds[supportedShare.indexOf(Math.max(...supportedShare))];
  const secondSup = kinds.slice().sort((a, b) => supportedShare[kinds.indexOf(b)] - supportedShare[kinds.indexOf(a)])[1];

  return figure(
    "04 · the gate",
    "What clears the tuning gate is not what survives.",
    `Two populations, same eight kinds. Left bar: the kind each H1-accepted neuron was tuned to. Right bar: the kind each jointly supported neuron was tuned to, once all six claims had to hold at once.`,
    frame("Composition of the tuned set vs the supported set", "hover a bar", svg,
      `${key(SAND, `all H1-accepted · ${num(tunedTotal)}`)}${key(RUST, `jointly supported · ${num(supportedTotal)}`)}`),
    `${cap(topTuned)} supplies ${pct(tunedShare[kinds.indexOf(topTuned)], 0)} of the ${num(tunedTotal)} neurons that clear H1 — high-activation responses to off-distribution prompts are easy to certify as "tuned". After conjunction the picture inverts: ${cap(topSup)} (${pct(supportedShare[kinds.indexOf(topSup)], 0)}) and ${secondSup} (${pct(supportedShare[kinds.indexOf(secondSup)], 0)}) dominate the ${num(supportedTotal)} survivors, and the kind that dominated tuning drops to ${pct(supportedShare[kinds.indexOf(topTuned)], 0)}. A tuning statistic alone would have pointed at the wrong units.`
  );
}

/* ------------------------------------------------ 05 the ledger */

function ledgerSection() {
  const layers = MOE.layers.slice().sort((a, b) => a.layer - b.layer);
  const n = layers.length;
  const W = 1200, left = 44, right = 288, top = 32, rowH = 14;
  const H = top + n * rowH + 56;
  const iw = W - left - right;
  const series = [
    { k: "accepted", c: MOSS, label: "accepted" },
    { k: "inconclusive", c: SAND, label: "inconclusive" },
    { k: "rejected", c: RUST, label: "rejected" },
  ];

  let rows = "", labels = "", notes = "";
  layers.forEach((l, i) => {
    const y = top + i * rowH;
    const total = l.overall.accepted + l.overall.rejected + l.overall.inconclusive;
    let x = left;
    labels += `<text x="${left - 8}" y="${(y + 9).toFixed(1)}" text-anchor="end" class="viz-axis">${l.layer}</text>`;
    series.forEach((s) => {
      const v = l.overall[s.k];
      const w = (v / total) * iw;
      rows += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(w, 0.5).toFixed(1)}" height="${rowH - 4}"
        fill="${s.c}" data-tip="${esc(`layer ${l.layer} · ${s.label}|${num(v)} of ${num(total)} hypotheses|${pct(v / total)}`)}"></rect>`;
      x += w;
    });
    notes += `<text x="${W - right + 12}" y="${(y + 9).toFixed(1)}" class="viz-axis">${pct(l.overall.accepted / total, 0)} accepted · ${num(l.joint.supported)} supported</text>`;
  });

  const totals = MOE.totals.overall;
  const all = totals.accepted + totals.rejected + totals.inconclusive;

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="viz-svg" role="img"
      aria-label="Stacked composition of accepted, inconclusive and rejected verdicts for each layer, as a share of that layer's hypotheses.">
      ${rows}${labels}${notes}
      <text x="${left}" y="${H - 18}" class="viz-axis">each row = ${num(layers[0].hypotheses)} hypotheses, 100% · every hypothesis is in the ledger, including rejected and inconclusive ones</text>
    </svg>`;

  return figure(
    "05 · the denominator",
    "The ledger, layer by layer.",
    `An atlas is only exhaustive if the failed claims stay in it. Each row is one layer's ${num(layers[0].hypotheses)} hypotheses across the six tests, split by verdict.`,
    frame("Six-test verdict composition per layer", "hover a segment", svg,
      series.map((s) => key(s.c, `${s.label} · ${num(totals[s.k])}`)).join("")),
    `Pooled: ${num(totals.accepted)} accepted, ${num(totals.rejected)} rejected, ${num(totals.inconclusive)} inconclusive over ${num(all)} hypotheses. Inconclusive is the largest band in most layers, which is the honest shape of a 24-prompt battery: many units answer the battery without separating cleanly from the null.`
  );
}

/* ------------------------------------------------ 06 cost and queue */

function computeSection(rows) {
  const n = rows.length;
  const W = 560, H = 300, P = { l: 48, r: 48, t: 26, b: 44 };
  const iw = W - P.l - P.r, ih = H - P.t - P.b;
  const maxS = Math.max(...rows.map((r) => r.gpu.seconds));
  const maxMem = Math.ceil(Math.max(...rows.map((r) => r.gpu.peak_gib)));
  const bw = iw / n;
  const yS = (v) => P.t + ih * (1 - v / maxS);
  const yM = (v) => P.t + ih * (1 - v / maxMem);

  let bars = "", ticks = "", pts = "";
  rows.forEach((r, i) => {
    const x = P.l + bw * i;
    const h = ih * (r.gpu.seconds / maxS);
    const l40 = /l40/i.test(r.gpu.device || "");
    bars += `<rect x="${(x + bw * 0.18).toFixed(1)}" y="${(P.t + ih - h).toFixed(1)}"
      width="${(bw * 0.64).toFixed(1)}" height="${h.toFixed(1)}" fill="${l40 ? BLUE : MOSS}" opacity=".85"
      data-tip="${esc(`layer ${r.layer} · ${r.gpu.device}|${num(r.gpu.seconds)} s · ${(r.gpu.seconds / 3600).toFixed(2)} h|peak ${r.gpu.peak_gib.toFixed(2)} GiB|mass ${num(r.mass_total)}`)}"></rect>`;
    pts += dot(x + bw / 2, yM(r.gpu.peak_gib), 2.4, RUST,
      `layer ${r.layer} · peak ${r.gpu.peak_gib.toFixed(2)} GiB on ${r.gpu.device}`);
    if (r.layer % 2 === 1) {
      ticks += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 26}" text-anchor="middle" class="viz-axis">${r.layer}</text>`;
    }
  });

  const line = rows.map((r, i) => `${i ? "L" : "M"}${(P.l + bw * i + bw / 2).toFixed(1)},${yM(r.gpu.peak_gib).toFixed(1)}`).join(" ");
  const grid = [0, 0.5, 1].map((f) =>
    `<line x1="${P.l}" x2="${W - P.r}" y1="${(P.t + ih * (1 - f)).toFixed(1)}" y2="${(P.t + ih * (1 - f)).toFixed(1)}" stroke="${f === 0 ? RULE : RULE_SOFT}"></line>`).join("");

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="viz-svg" role="img"
      aria-label="GPU seconds per layer as bars, with peak resident memory as a line.">
      ${grid}${bars}
      <path d="${line}" fill="none" stroke="${RUST}" stroke-width="1.2" opacity=".85"></path>
      ${pts}${ticks}
      <text x="${P.l - 8}" y="${P.t - 10}" text-anchor="end" class="viz-axis">gpu s</text>
      <text x="${W - P.r + 8}" y="${P.t - 10}" class="viz-axis">GiB</text>
      <text x="${W - P.r + 8}" y="${(P.t + ih + 3).toFixed(1)}" class="viz-axis">0</text>
      <text x="${W - P.r + 8}" y="${(P.t + 3).toFixed(1)}" class="viz-axis">${maxMem}</text>
      <text x="${W - P.r}" y="${H - 8}" text-anchor="end" class="viz-axis">layer →</text>
    </svg>`;

  const totalS = rows.reduce((s, r) => s + r.gpu.seconds, 0);
  return figure(
    "06 · cost",
    "What a layer costs.",
    `Bars are wall-clock GPU seconds per run; the line is peak resident memory on a 2×T4 Kaggle session.`,
    frame("GPU seconds and peak GiB", "hover", svg,
      `${key(MOSS, "Kaggle T4")}${key(BLUE, "Modal L40S")}${key(RUST, "peak GiB")}`),
    `${num(totalS)} GPU seconds (${(totalS / 3600).toFixed(1)} h) for ${num(rows.length * 92928)} neurons. Memory, not time, is the binding constraint: the deepest layers only fit once weights are sharded in fp16.`
  );
}

function queueSection(rows) {
  const measured = new Set(rows.map((r) => r.layer));
  const entries = (QUEUE && QUEUE.layers) || {};
  const W = 560, cols = 13, cell = 34, gap = 5;
  const H = 44 + Math.ceil(MOE_LAYERS_TOTAL / cols) * (cell + gap) + 22;

  let marks = "";
  const counts = { verified: 0, running: 0, queued: 0, other: 0 };
  for (let layer = 1; layer <= MOE_LAYERS_TOTAL; layer += 1) {
    const idx = layer - 1;
    const cx = 18 + (idx % cols) * (cell + gap);
    const cy = 34 + Math.floor(idx / cols) * (cell + gap);
    const q = entries[String(layer)] || {};
    const state = measured.has(layer) ? "verified" : (q.state || "other");
    counts[counts[state] == null ? "other" : state] += 1;
    const fill = state === "verified" ? MOSS : state === "running" ? SAND : "transparent";
    const stroke = state === "verified" ? MOSS : state === "running" ? SAND : RULE;
    const tip = `layer ${layer} · ${state}` +
      (q.note ? `|${q.note}` : "") +
      (measured.has(layer) ? `|merged into the summary` : "");
    marks += `<rect x="${cx}" y="${cy}" width="${cell}" height="${cell}"
      fill="${fill}" fill-opacity="${state === "verified" ? 0.9 : 1}"
      stroke="${stroke}" stroke-width="1" ${state === "queued" ? 'stroke-dasharray="3 3"' : ""}
      data-tip="${esc(tip)}"></rect>
      <text x="${cx + cell / 2}" y="${cy + cell / 2 + 4}" text-anchor="middle"
        class="viz-queue-num ${state === "other" ? "is-faint" : ""}">${layer}</text>`;
  }

  const svg = `<svg viewBox="0 0 ${W} ${H}" class="viz-svg" role="img"
      aria-label="Grid of the 26 MoE layers by state: verified, running, queued or not staged.">
      ${marks}
      <text x="18" y="${H - 6}" class="viz-axis">${MOE_LAYERS_TOTAL} MoE layers · state from queue-state.json</text>
    </svg>`;

  return figure(
    "07 · the campaign",
    "How much of the stack is measured.",
    `Filled cells have a verified export merged into this page. The rest is read from the queue file — nothing is drawn as measured until its export passes the verifier.`,
    frame("Layer state", `${counts.verified} verified · ${counts.running} running`, svg,
      `${key(MOSS, `verified ${counts.verified}`)}${key(SAND, `running ${counts.running}`)}${key(RULE, `not run ${counts.other}`, { hollow: true })}`),
    `Updated ${esc(QUEUE?.updated || "unknown")}. Layers 18 and 19 are in flight; nothing they produce is on this page yet.`
  );
}

/* ---------------------------------------------------------------- sources */

function sourceSection() {
  return `<section class="section shell">
    <div class="viz-sources">
      <span class="mono">Sources and how to check them</span>
      <p>Counts: <code>public/data/deepseek-moe.json</code> (schema <code>${esc(MOE.schema)}</code>, generated <code>${esc(MOE.generated)}</code>), rebuilt by <code>scripts/build_moe.py</code> from ${MOE.layers.length} verified exports and re-derived by <code>scripts/verify_moe.py</code>. Structure: <code>public/data/moe-flow.json</code> (schema <code>${esc(FLOW.schema)}</code>), built by <code>scripts/build_visuals.py</code> from the per-neuron records and re-derived by <code>scripts/verify_visuals.py</code>. Queue: <code>kaggle/queue-state.json</code>. Rendered client-side by <code>web/visuals.js</code>; no framework and no chart library.</p>
      <p class="viz-caveat"><strong>What these figures do not claim.</strong> "Travel" here means where a unit's ablation is load-bearing for the base answer token, aggregated by layer and prompt kind. No path patching was run between layers, so figure 03 is a depth profile of necessity, not a measured signal route. Ablation is zeroing, so necessity is tested, sufficiency is not. The 24-prompt battery is a controlled scope, not a benchmark, and kind shares are normalised within layers ${MOE.layers[0].layer}–${MOE.layers[MOE.layers.length - 1].layer} only.</p>
    </div>
  </section>`;
}

/* ---------------------------------------------------------------- hover */

function bindHover() {
  const tip = document.getElementById("viz-tip");
  document.addEventListener("mousemove", (e) => {
    const t = e.target.closest ? e.target.closest("[data-tip]") : null;
    if (!t) { tip.hidden = true; return; }
    const lines = t.getAttribute("data-tip").split("|");
    tip.innerHTML = `<strong>${esc(lines[0])}</strong>` +
      lines.slice(1).map((l) => `<span>${esc(l)}</span>`).join("");
    tip.hidden = false;
    const pad = 14;
    const r = tip.getBoundingClientRect();
    let x = e.clientX + pad, y = e.clientY + pad;
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - pad;
    tip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
  });
  document.addEventListener("mouseleave", () => { tip.hidden = true; });
  window.addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });
}
