/* Dictionary & clamps — reads data/dictionary.json (session 3) and nothing else.
   Every number is written by experiments/build.py from results/run3.
   Hand-drawn SVG: no chart library, no build step. */
const NS = "http://www.w3.org/2000/svg";
const $ = (sel, root = document) => root.querySelector(sel);
const css = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";

let D = null;
const P = {};
const TASK_COLOR = {};

const pct = (v, n = 1) => (v == null ? "—" : `${(v * 100).toFixed(n)}%`);
const f3 = (v) => (v == null ? "—" : Number(v).toFixed(3));
const f2 = (v) => (v == null ? "—" : Number(v).toFixed(2));

function palette() {
  for (const k of ["ink", "ink-2", "ink-3", "rule", "paper-3", "signal",
                   "signal-ink", "ember", "olive", "plum", "teal"]) {
    P[k.replace("-", "")] = css(`--${k}`);
  }
  const tasks = [...new Set(D.explain.neurons.map((r) => r.task))].sort();
  const colors = [P.signal, P.ember, P.olive, P.plum, P.teal,
                  P.signalink, "#9a6b1f", "#4a6f8a", "#8a4a5c", "#5c6b2f"];
  tasks.forEach((t, i) => (TASK_COLOR[t] = colors[i % colors.length]));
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
  return node("line", {
    x1, y1, x2, y2,
    stroke: extra.stroke || P.rule,
    "stroke-width": extra.w || 1,
    "stroke-dasharray": extra.dash || "",
  }, parent);
}
function tip(el, text) {
  const t = document.createElementNS(NS, "title");
  t.textContent = text;
  el.appendChild(t);
}

/* ------------------------------------------------------------- 1. gates */
function renderGates() {
  const host = $("#dict-gates");
  host.innerHTML = "";
  for (const row of D.sae.layers) {
    const block = document.createElement("div");
    block.className = "sae-layer";
    block.innerHTML = `<div class="sae-head"><b>L${row.layer}</b>
      <span>FVE ${f3(row.fve)} · L0 ${row.l0_mean.toFixed(1)} · ${pct(row.dead_fraction, 0)} dead features</span></div>`;
    const bars = [
      { k: "Variance explained", v: row.fve, max: 1, fmt: f3(row.fve), tone: "signal" },
      { k: "Live features", v: 1 - row.dead_fraction, max: 1, fmt: pct(1 - row.dead_fraction, 0), tone: "olive" },
      { k: "Spliced KL ÷ MLP-ablation KL", v: row.ratio, max: 1, fmt: f3(row.ratio), tone: "ember" },
    ];
    for (const b of bars) {
      const r = document.createElement("div");
      r.className = "sae-row";
      r.innerHTML = `<span class="k">${b.k}</span>
        <span class="track"><span class="fill ${b.tone}" style="width:${Math.max(0, Math.min(1, b.v / b.max)) * 100}%"></span></span>
        <span class="v">${b.fmt}</span>`;
      block.appendChild(r);
    }
    const note = document.createElement("p");
    note.className = "sae-note";
    note.textContent = `${row.width.toLocaleString()} features (${row.width_mult}× d_mlp), k = ${row.k}, ` +
      `${row.n_tokens.toLocaleString()} heldout tokens. Median ${row.n_for_half_median} features carry half a neuron's ` +
      `write variance; top-5 share ${row.top5_mean.toFixed(2)}.`;
    block.appendChild(note);
    host.appendChild(block);
  }
  $("#dict-gates-legend").innerHTML =
    `<span><i style="background:${P.signal}"></i>share of variance explained (1.0 = perfect)</span>` +
    `<span><i style="background:${P.olive}"></i>features that ever fire (1.0 = none dead)</span>` +
    `<span><i style="background:${P.ember}"></i>KL ratio (0 = perfect dictionary, 1 = as bad as deleting the layer)</span>`;
}

/* ---------------------------------------------------------- 2. spectrum */
let spectrumLayer = null;
function renderSpectrumChips() {
  const host = $("#dict-spectrum-layers");
  const layers = Object.keys(D.sae.spectrum);
  if (!spectrumLayer) spectrumLayer = layers[0];
  host.innerHTML = layers
    .map((l) => `<button type="button" data-l="${l}" aria-pressed="${l === spectrumLayer}">Layer ${l}</button>`)
    .join("");
  host.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      spectrumLayer = b.dataset.l;
      renderSpectrumChips();
      renderSpectrum();
    })
  );
}

function renderSpectrum() {
  const spec = D.sae.spectrum[spectrumLayer];
  const other = Object.keys(D.sae.spectrum).find((l) => l !== spectrumLayer);
  const W = 720, H = 280, ml = 46, mr = 14, mt = 18, mb = 46;
  const svg = mkSvg($("#dict-spectrum"), W, H);
  const bins = spec.counts.length;
  const totals = [spec.n, other ? D.sae.spectrum[other].n : 1];
  const peak = Math.max(...spec.counts.map((c) => c / totals[0]),
                         ...(other ? D.sae.spectrum[other].counts.map((c) => c / totals[1]) : [0]));
  const x = (i) => ml + (i * (W - ml - mr)) / bins;
  const bw = (W - ml - mr) / bins;
  const y = (v) => H - mb - (v / peak) * (H - mt - mb);

  for (let g = 0; g <= 4; g++) {
    const gy = H - mb - (g / 4) * (H - mt - mb);
    line(svg, ml, gy, W - mr, gy, { stroke: P.rule, dash: g ? "2 3" : "" });
    label(svg, ml - 6, gy + 3, pct((peak * g) / 4, 1), { anchor: "end" });
  }
  const bars = other ? spec.counts.map((c, i) => [i, c / totals[0]]) : [];
  const obars = other
    ? D.sae.spectrum[other].counts.map((c, i) => [i, c / totals[1]])
    : [];
  const w = other ? bw * 0.36 : bw * 0.6;
  for (const [i, v] of obars) {
    const r = node("rect", {
      x: x(i) + bw * 0.08, y: y(v), width: w, height: H - mb - y(v),
      fill: P.ink3, opacity: 0.35,
    }, svg);
    tip(r, `Layer ${other}: ${pct(v, 1)} of neurons`);
  }
  for (const [i, v] of bars) {
    const r = node("rect", {
      x: x(i) + bw * (other ? 0.46 : 0.2), y: y(v), width: w, height: H - mb - y(v),
      fill: P.signal, opacity: 0.85,
    }, svg);
    tip(r, `Layer ${spectrumLayer}: ${pct(v, 1)} of neurons`);
  }
  const edges = spec.edges;
  [0, 3, 5, 7, 9, 11, 13, 15, 17].forEach((i) => {
    if (i >= bins) return;
    const lo = edges[i], hi = edges[i + 1] - 1;
    label(svg, x(i) + bw / 2, H - mb + 13,
          lo === hi ? `${lo}` : `${lo}–${hi}`, { anchor: "middle", size: 8.5 });
  });
  label(svg, (W + ml - mr) / 2, H - 8,
        "dictionary features needed for 50% of a neuron's write variance",
        { anchor: "middle", size: 9 });
  label(svg, ml - 34, mt + 4, "share of neurons", { size: 9 });
  const cap = $("#dict-spectrum-cap");
  cap.textContent =
    `Layer ${spectrumLayer}: median ${spec.median} features, ${pct(spec.le5, 1)} of neurons need ≤ 5. ` +
    (other ? `Layer ${other}: median ${D.sae.spectrum[other].median}, ${pct(D.sae.spectrum[other].le5, 2)} need ≤ 5.` : "");
}

/* ------------------------------------------------------------ 3. explain */
function renderExplain() {
  // NaN scores are serialised as null (a neuron with no positive snippet has no
  // detection AUC); those dots are skipped rather than plotted at zero.
  const ns = D.explain.neurons.filter(
    (r) => r.simulation_rho != null && r.detection_auc != null
  );
  const W = 760, H = 340, ml = 52, mr = 16, mt = 16, mb = 48;
  const svg = mkSvg($("#dict-explain"), W, H);
  const xs = ns.map((r) => r.simulation_rho);
  const xlo = Math.min(-0.2, Math.floor(Math.min(...xs) * 10) / 10) - 0.05;
  const xhi = Math.max(0.2, Math.ceil(Math.max(...xs) * 10) / 10) + 0.05;
  const X = (v) => ml + ((v - xlo) / (xhi - xlo)) * (W - ml - mr);
  const Y = (v) => H - mb - v * (H - mt - mb);

  for (let g = 0; g <= 1.0001; g += 0.25) {
    line(svg, ml, Y(g), W - mr, Y(g), { stroke: P.rule, dash: g ? "2 3" : "" });
    label(svg, ml - 6, Y(g) + 3, g.toFixed(2), { anchor: "end" });
  }
  line(svg, X(0), mt, X(0), H - mb, { stroke: P.rule2, w: 1.2 });
  line(svg, ml, Y(0.5), W - mr, Y(0.5), { stroke: P.ember, w: 1.2, dash: "5 4" });
  label(svg, W - mr - 4, Y(0.5) - 5, "AUC 0.5 — chance", { anchor: "end", fill: P.ember });
  label(svg, X(0) + 5, mt + 10, "ρ = 0", { fill: P.ink3 });
  label(svg, ml - 40, mt + 6, "detection AUC", { size: 9 });
  label(svg, (W + ml - mr) / 2, H - 10, "simulation Spearman ρ (predicted vs real activation)", { anchor: "middle", size: 9 });
  for (let v = Math.ceil(xlo * 5) / 5; v <= xhi; v += 0.2) {
    label(svg, X(v), H - mb + 14, v.toFixed(1), { anchor: "middle", size: 8.5 });
  }

  const note = $("#dict-explain-note");
  for (const r of ns) {
    const c = node("circle", {
      cx: X(r.simulation_rho), cy: Y(r.detection_auc), r: 3.1,
      fill: TASK_COLOR[r.task] || P.ink3, opacity: 0.82,
      stroke: P.paper2 || P.paper3, "stroke-width": 0.6,
      style: "cursor:pointer",
    }, svg);
    tip(c, `${r.task} · L${r.layer} n${r.neuron}\nρ ${r.simulation_rho.toFixed(3)} · AUC ${r.detection_auc.toFixed(2)} · fuzz ${f2(r.fuzzing_acc)}`);
    c.addEventListener("click", () => {
      note.innerHTML = `<b>${r.task} · L${r.layer} · neuron ${r.neuron}</b> — description: “${(r.description || "—").trim()}” · ` +
        `ρ ${r.simulation_rho.toFixed(3)}, AUC ${r.detection_auc.toFixed(2)}, fuzz ${f2(r.fuzzing_acc)}.`;
    });
  }
  // medians
  const med = (a) => {
    const s = [...a].sort((p, q) => p - q);
    return s[Math.floor(s.length / 2)];
  };
  const mx = med(ns.map((r) => r.simulation_rho));
  const my = med(ns.map((r) => r.detection_auc));
  node("path", {
    d: `M${X(mx) - 8} ${Y(my)}H${X(mx) + 8}M${X(mx)} ${Y(my) - 8}V${Y(my) + 8}`,
    stroke: P.ink, "stroke-width": 1.4,
  }, svg);
  label(svg, X(mx) + 12, Y(my) - 8, `median ρ ${mx.toFixed(2)} · AUC ${my.toFixed(2)}`, { fill: P.ink });
  $("#dict-explain-median").textContent =
    `${ns.length} of ${D.explain.neurons.length} neurons plotted · median ρ ${D.explain.median_rho.toFixed(3)} · ` +
    `median AUC ${D.explain.median_auc.toFixed(2)} · median fuzz ${f2(D.explain.median_fuzz)} · ` +
    `backend “${D.explain.backend}”`;
  // legend
  const legend = document.createElement("div");
  legend.className = "task-legend";
  legend.innerHTML = Object.entries(TASK_COLOR)
    .map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join("");
  $("#dict-explain").appendChild(legend);
}

/* ------------------------------------------------------------- 4. causal */
function renderCausal() {
  const ns = D.causal.neurons.filter(
    (r) => r.attribution != null && r.ablate_mean && r.ablate_mean.mean != null
  );
  const W = 760, H = 340, ml = 60, mr = 18, mt = 16, mb = 48;
  const svg = mkSvg($("#dict-causal"), W, H);
  const xa = ns.map((r) => r.attribution);
  const ya = ns.map((r) => r.ablate_mean.mean);
  const lim = (arr) => {
    const m = Math.max(...arr.map(Math.abs));
    return Math.ceil(m * 10) / 10;
  };
  const xl = lim(xa), yl = lim(ya);
  const X = (v) => ml + ((v + xl) / (2 * xl)) * (W - ml - mr);
  const Y = (v) => H - mb - ((v + yl) / (2 * yl)) * (H - mt - mb);
  const step = 0.2;
  for (let v = -xl; v <= xl + 1e-9; v += step) {
    line(svg, X(v), mt, X(v), H - mb, { stroke: P.rule, dash: v ? "2 3" : "" });
    if (Math.abs(v) < 1e-9) line(svg, X(0), mt, X(0), H - mb, { stroke: P.rule2, w: 1.2 });
    label(svg, X(v), H - mb + 14, v.toFixed(1), { anchor: "middle", size: 8.5 });
  }
  for (let v = -yl; v <= yl + 1e-9; v += step) {
    line(svg, ml, Y(v), W - mr, Y(v), { stroke: P.rule, dash: Math.abs(v) < 1e-9 ? "" : "2 3" });
    if (Math.abs(v) < 1e-9) line(svg, ml, Y(0), W - mr, Y(0), { stroke: P.rule2, w: 1.2 });
    label(svg, ml - 6, Y(v) + 3, v.toFixed(1), { anchor: "end" });
  }
  // anti-diagonal y = -x, scaled into the same box
  const k = yl / xl;
  line(svg, X(-xl), Y(k * xl), X(xl), Y(-k * xl), { stroke: P.signal, w: 1.1, dash: "6 4" });
  label(svg, ml - 52, mt + 6, "mean-ablation Δ metric", { size: 9 });
  label(svg, (W + ml - mr) / 2, H - 10, "signed attribution score", { anchor: "middle", size: 9 });

  for (const r of ns) {
    const passed = !!r.verified;
    const c = node("circle", {
      cx: X(r.attribution), cy: Y(r.ablate_mean.mean), r: 3.2,
      fill: passed ? P.signal : "none",
      stroke: passed ? P.signal : P.ink3,
      "stroke-width": passed ? 0.8 : 1,
      opacity: passed ? 0.85 : 0.65,
    }, svg);
    tip(c, `${r.task} · L${r.layer} n${r.neuron}\nattr ${r.attribution.toFixed(3)} · ablate ${r.ablate_mean.mean.toFixed(3)} ` +
      `[${f2(r.ablate_mean.lo)}, ${f2(r.ablate_mean.hi)}]\n` +
      `clamp ${f3(r.clamp_hi && r.clamp_hi.mean)} · ${passed ? "verified" : "not verified"}`);
  }
  const n = D.causal.n;
  $("#dict-causal-note").textContent =
    `${n} neurons · verified ${D.causal.verified} (${pct(D.causal.verified / n, 1)}, ` +
    `95% CI ${pct(D.evaluate.causal_summary.wilson_lo, 1)}–${pct(D.evaluate.causal_summary.wilson_hi, 1)}) · ` +
    `ablate pass ${D.causal.ablate_pass} · clamp pass ${D.causal.clamp_pass} · ` +
    `mean/zero sign agreement ${D.causal.sign_stable}/${n}. Filled = passes at least one directional test; ` +
    `the dashed line is the anti-diagonal the attribution predicts.`;
}

/* ------------------------------------------------------------- 5. ledger */
function renderLedger() {
  const ev = D.evaluate;
  const rows = [
    {
      h: "H1 coverage", v: ev.coverage_overall, bar: ev.coverage_overall,
      barMax: 1, barMark: 0.85, fmt: ev.coverage_overall.toFixed(4),
      verdict: ev.coverage_overall >= 0.85 ? "pass" : "miss",
      note: "share of 396,288 neurons material at τ = 1%; bar 0.85",
    },
    {
      h: "H5 polysemy", v: ev.polysemy_attrib.median_loadings, bar: ev.polysemy_attrib.median_loadings,
      barMax: 3, barMark: 2, fmt: `${ev.polysemy_attrib.median_loadings} loadings`,
      verdict: ev.polysemy_attrib.median_loadings >= 1.5 ? "pass" : "miss",
      note: `bar median ≥ 2 task loadings; ${pct(ev.polysemy_attrib.frac_gt1, 1)} of ` +
            `${ev.polysemy_attrib.n_neurons.toLocaleString()} shortlisted neurons load on > 1 task`,
    },
    {
      h: "H6 causal", v: ev.causal_summary.rate, bar: ev.causal_summary.rate,
      barMax: 1, barMark: 0.5, fmt: pct(ev.causal_summary.rate, 1),
      verdict: "at bar",
      note: `bar ≥ 50% of described neurons pass a directional test; ` +
            `95% CI ${pct(ev.causal_summary.wilson_lo, 1)}–${pct(ev.causal_summary.wilson_hi, 1)}`,
    },
    {
      h: "H7 dictionary, ≤5 features", v: ev.sae_summary.frac_neurons_le5_median,
      bar: ev.sae_summary.frac_neurons_le5_median, barMax: 1, barMark: 0.5,
      fmt: pct(ev.sae_summary.frac_neurons_le5_median, 1),
      verdict: ev.sae_summary.frac_neurons_le5_median >= 0.5 ? "pass" : "miss",
      note: "bar ≥ 50% of neurons with ≤ 5 features explaining half their variance (median over layers)",
    },
    {
      h: "H7 dictionary, spliced KL", v: ev.sae_summary.spliced_ratio_median,
      bar: ev.sae_summary.spliced_ratio_median, barMax: 1, barMark: 0.1,
      fmt: pct(ev.sae_summary.spliced_ratio_median, 1),
      verdict: ev.sae_summary.spliced_ratio_median <= 0.1 ? "pass" : "miss",
      note: "bar < 10% of the whole-MLP ablation KL; lower is better",
    },
  ];
  $("#dict-ledger").innerHTML = rows
    .map((r) => {
      const w = Math.max(0, Math.min(1, r.bar / r.barMax)) * 100;
      const m = Math.max(0, Math.min(1, r.barMark / r.barMax)) * 100;
      return `<div class="gate-row">
        <span class="h">${r.h}</span>
        <span class="track"><span class="fill ${r.verdict === "miss" ? "ember" : "signal"}" style="width:${w}%"></span><span class="mark" style="left:${m}%"></span></span>
        <span class="v">${r.fmt}</span>
        <span class="verdict ${r.verdict.replace(" ", "-")}">${r.verdict}</span>
        <span class="note">${r.note}</span>
      </div>`;
    })
    .join("");
}

async function main() {
  const res = await fetch("data/dictionary.json", { cache: "no-store" });
  if (!res.ok) {
    document.querySelectorAll(".chart").forEach((c) => (c.textContent = "data/dictionary.json missing"));
    return;
  }
  D = await res.json();
  if (!D.available) return;
  palette();
  renderGates();
  renderSpectrumChips();
  renderSpectrum();
  if (D.explain) renderExplain();
  if (D.causal) renderCausal();
  if (D.evaluate) renderLedger();
}
main();
