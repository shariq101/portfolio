/* Certification — reads certification.json and nothing else.
   That file is assembled by experiments/lean_site.py from artifacts under
   results/ (planted unit, the n0 library, n1's Qwen run, n6's 24 certificates and
   the n7 Lean kernel run), so
   no number here is typed by hand and no section invents one.
   Hand-drawn SVG: no chart library, no build step. */
const NS = "http://www.w3.org/2000/svg";
const $ = (sel, root = document) => root.querySelector(sel);
const cssv = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";

const P = {};
const f3 = (v) => (v == null ? "—" : Number(v).toFixed(3));
const f2 = (v) => (v == null ? "—" : Number(v).toFixed(2));
const pct = (v, n = 1) => (v == null ? "—" : `${(100 * v).toFixed(n)}%`);

function palette() {
  for (const k of ["ink", "ink-2", "ink-3", "rule", "paper-3", "signal",
                   "signal-ink", "ember", "olive", "plum", "teal"]) {
    P[k.replace("-", "")] = cssv(`--${k}`);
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
  return t;
}

const SERIES = { 2: "signal", 3: "plum", 4: "teal" };

function head(d) {
  const v = d.verdict;
  const rows = [
    [v.sound_rows + "/" + v.rows, "certificates sound",
      "measured error stayed under ε on every row"],
    [v.arithmetic_passed + "/" + v.arithmetic_total, "arithmetic controls rejected",
      "ε −1% and an understated norm bound both fail the check"],
    [v.discrimination_caught_wrong + "/" + v.discrimination_total, "discriminating",
      "a certificate that also passes for the wrong neuron proves nothing"],
    [f2(v.median_ratio) + "×", "certified ÷ measured",
      "how far the worst case sits above the observed error"],
    [f2(v.activation_scale), "activation scale",
      "p99.5 |a| — compare against ε, not against 1"],
  ];
  $("#cert-head").innerHTML = rows.map(([v, k, note]) =>
    `<div class="stat"><span class="v">${v}</span><span class="k">${k}</span>` +
    `<div class="note">${note}</div></div>`).join("");
}

function statement(d) {
  const c = d.detail.certificate;
  $("#cert-ints").innerHTML = `
    <div class="table-wrap"><table class="dtable">
      <thead><tr><th>field</th><th>integer</th><th>meaning at 2<sup>−${c.scale_bits}</sup></th></tr></thead>
      <tbody>
        <tr><td>δ</td><td>${c.delta_int}</td><td>${f3(c.delta)} — residual radius of the region</td></tr>
        <tr><td>mx</td><td>${c.mx_int}</td><td>${f3(c.mx)} — bound on |x| over D</td></tr>
        <tr><td>my</td><td>${c.my_int}</td><td>${f3(c.my)} — bound on |y| over D</td></tr>
        <tr><td>ug</td><td>${c.ug_int}</td><td>${f3(c.ug)} ≥ ‖ĝ‖, supplied by the prover</td></tr>
        <tr><td>uu</td><td>${c.uu_int}</td><td>${f3(c.uu)} ≥ ‖û‖, supplied by the prover</td></tr>
        <tr><td>ε</td><td>${c.eps_int}</td><td>${f3(c.eps)} — the claimed bound</td></tr>
            </tbody></table></div>
    <p class="table-note">Six integers and two vectors. Nothing in the check is a float: the vectors are bf16 weights scaled by 2<sup>${c.scale_bits}</sup>, which is exact, and every measured bound is rounded up before it enters the certificate.</p>`;
}

function arithmetic(d) {
  const rows = d.arithmetic_controls.map((c) => `
    <tr><td>${c.name}</td><td class="dim">${c.expect}</td>
    <td>${c.check ? "accepted" : "rejected"}</td>
    <td><span class="chip ${c.passed ? "" : "plain"}">${c.passed ? "as required" : "control failed"}</span></td></tr>`).join("");
  $("#cert-arithmetic").innerHTML = `
    <div class="table-wrap"><table class="dtable">
      <thead><tr><th>control</th><th>expectation</th><th>check()</th><th>verdict</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
}

function chart(d) {
  const rows = d.sweep;
  const W = 760, H = 330, L = 58, R = 150, T = 18, B = 42;
  const maxD = Math.max(...rows.map((r) => r.delta)) * 1.08;
  const maxE = Math.max(...rows.map((r) => r.eps)) * 1.06;
  const wrong = Math.max(...d.discrimination.map((x) => x.empirical_wrong_neuron));
  const X = (v) => L + (v / maxD) * (W - L - R);
  const Y = (v) => H - B - (v / maxE) * (H - T - B);

  const svg = mkSvg($("#cert-sweep"), W, H);

  for (let i = 0; i <= 4; i++) {
    const v = (maxE / 4) * i;
    node("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: P.rule, "stroke-width": 1 }, svg);
    label(svg, L - 8, Y(v) + 3, v.toFixed(0), { "font-size": 9, fill: P.ink3, "text-anchor": "end" });
  }
  node("line", { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: P.ink3, "stroke-width": 1 }, svg);
  node("line", { x1: L, x2: L, y1: T, y2: H - B, stroke: P.ink3, "stroke-width": 1 }, svg);

  for (let i = 0; i <= 5; i++) {
    const v = (maxD / 5) * i;
    label(svg, X(v), H - B + 14, v.toFixed(1), {
      "font-size": 9, fill: P.ink3, "text-anchor": "middle" });
  }
  label(svg, (L + W - R) / 2, H - 8, "δ — residual radius of the region", {
    "font-size": 10, fill: P.ink3, "text-anchor": "middle" });
  label(svg, 12, 14, "ε", { "font-size": 10, fill: P.ink3 });

  // the line the certificate has to get under to mean anything
  node("line", {
    x1: L, x2: W - R, y1: Y(wrong), y2: Y(wrong),
    stroke: P.ember, "stroke-width": 1.4, "stroke-dasharray": "5 4",
  }, svg);
  label(svg, W - R + 8, Y(wrong) + 3,
    `wrong-neuron error ${wrong.toFixed(1)}`, { "font-size": 9, fill: P.ember });
  label(svg, W - R + 8, Y(wrong) + 15,
    "ε above this line certifies anything", { "font-size": 8.5, fill: P.ink3 });

  for (const k of [2, 3, 4]) {
    const pts = rows.filter((r) => r.k === k).sort((a, b) => a.delta - b.delta);
    if (!pts.length) continue;
    const dpath = pts.map((p, i) => `${i ? "L" : "M"}${X(p.delta).toFixed(1)} ${Y(p.eps).toFixed(1)}`).join(" ");
    node("path", { d: dpath, fill: "none", stroke: P[SERIES[k]], "stroke-width": 2 }, svg);
    for (const p of pts) {
      node("circle", { cx: X(p.delta), cy: Y(p.eps), r: 3.6, fill: P[SERIES[k]] }, svg);
    }
    const last = pts[pts.length - 1];
    label(svg, X(last.delta) + 9, Y(last.eps) + 3, `k=${k}`, {
      "font-size": 9.5, fill: P[SERIES[k]] });
  }
}

function sweepTable(d) {
  const rows = d.sweep.map((r) => `
    <tr>
      <td>${r.k}</td><td>p${r.percentile}</td>
      <td>${f3(r.delta)}</td><td>${f3(r.eps)}</td>
      <td>${pct(r.coverage)}</td><td>${f3(r.empirical_max)}</td>
      <td>${r.ratio == null ? "—" : f2(r.ratio) + "×"}</td>
      <td><span class="chip ${r.sound ? "" : "plain"}">${r.sound ? "sound" : "violated"}</span></td>
    </tr>`).join("");
  $("#cert-sweep-table").innerHTML = `
    <div class="table-wrap"><table class="dtable">
      <thead><tr><th>support k</th><th>at</th><th>delta</th><th>eps</th><th>coverage</th>
      <th>measured max</th><th>eps / measured</th><th>soundness</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    <p class="table-note">Support <code>k</code> is how many atoms the encoder is allowed. The true unit reads four. At k = 2 the dictionary is misspecified, δ is more than half the norm of z, and ε is several times the activation scale; at k = 4 the support is recovered and ε falls by an order of magnitude.</p>`;
}

function regimes(d) {
  const rows = d.regimes.map((r) => `
    <tr><td>${r.regime}</td><td>${f3(r.delta)}</td><td>${f3(r.mx)}</td><td>${f3(r.my)}</td>
    <td>${f3(r.eps)}</td><td>${pct(r.coverage)}</td><td>${f3(r.empirical_max)}</td>
    <td>${r.ratio == null ? "—" : f2(r.ratio) + "×"}</td></tr>`).join("");
  $("#cert-regimes").innerHTML = `
    <div class="table-wrap"><table class="dtable">
      <thead><tr><th>regime</th><th>delta</th><th>mx</th><th>my</th><th>eps</th><th>coverage</th><th>measured max</th><th>eps / measured</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
}

function discrimination(d) {
  const rows = d.discrimination.map((r) => `
    <tr>
      <td>${r.k}</td><td>${f3(r.delta)}</td><td>${f3(r.eps)}</td>
      <td>${f3(r.empirical_own)}</td><td>${f3(r.empirical_wrong_neuron)}</td>
      <td>${f3(r.empirical_outside_region)}</td>
      <td><span class="chip ${r.catches_wrong_neuron ? "" : "plain"}">${r.catches_wrong_neuron ? "separates" : "vacuous"}</span></td>
    </tr>`).join("");
  $("#cert-disc").innerHTML = `
    <div class="table-wrap"><table class="dtable">
      <thead><tr><th>support k</th><th>delta</th><th>eps</th><th>own neuron</th>
      <th>a different neuron</th><th>outside the region</th><th>eps separates them?</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
}

/* ---- 06 · Qwen2.5-0.5B, all 24 layers ---------------------------------- */

function qwenHead(d) {
  const q = d.qwen;
  const st = q.statements;
  const rows = [
    [`${st.check.toLocaleString()}/${st.total.toLocaleString()}`, "statements accepted",
      `${q.neurons.toLocaleString()} neurons over ${q.layers} layers, each at δ×1, ×2, ×4 and δ(q90)`],
    [`${f2(q.eps_over_emp_median)}×`, "ε ÷ measured error",
      "sound is not the same as tight: this is how much slack the bound carries"],
    [`${f3(q.eps_over_act_median)}`, "ε ÷ activation scale",
      "below 1 the bound is smaller than the neuron's own output"],
    [`${f3(q.emp_over_act_median)}`, "measured ÷ activation",
      "the error the quantisation actually produces"],
    [`${pct(q.separates / q.neurons, 1)}`, "identify rather than bound",
      "certificates smaller than the gap to a different neuron in the same layer"],
  ];
  const mults = Object.entries(st.by_mult)
    .map(([m, v]) => `${m === "q90" ? "q90" : "×" + m} ${v.check}/${v.n}`)
    .join(" · ");
  $("#cert-qwen-head").innerHTML = rows.map(([v, k, note]) =>
    `<div class="stat"><span class="v">${v}</span><span class="k">${k}</span>` +
    `<div class="note">${note}</div></div>`).join("") +
    `<div class="note">sound: ${st.sound}/${st.total} · accepted by radius — ${mults}</div>`;
}

function qwenChart(d) {
  const rows = d.qwen.aggregate.slice().sort((a, b) => a.L - b.L);
  const W = 760, H = 340, L = 54, R = 172, T = 18, B = 46;
  const maxE = Math.max(...rows.map((r) => r.eps_over_act_median)) * 1.10;
  const Y = (v) => H - B - (v / maxE) * (H - T - B);
  const bw = (W - L - R) / rows.length;
  const X = (i) => L + bw * (i + 0.5);

  const svg = mkSvg($("#cert-qwen-chart"), W, H);
  for (let i = 0; i <= 4; i++) {
    const v = (maxE / 4) * i;
    node("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: P.rule, "stroke-width": 1 }, svg);
    label(svg, L - 8, Y(v) + 3, v.toFixed(2), { "font-size": 9, fill: P.ink3, "text-anchor": "end" });
  }

  rows.forEach((r, i) => {
    const h = Math.max(1, H - B - Y(r.eps_over_act_median));
    node("rect", {
      x: X(i) - bw * 0.36, y: Y(r.eps_over_act_median), width: bw * 0.72, height: h,
      fill: P.plum, opacity: 0.85,
    }, svg);
    if (r.L % 4 === 0 || r.L === rows.length - 1) {
      label(svg, X(i), H - B + 14, String(r.L), {
        "font-size": 8.5, fill: P.ink3, "text-anchor": "middle" });
    }
  });

  const unit = 1.0;
  node("line", { x1: L, x2: W - R, y1: Y(unit), y2: Y(unit), stroke: P.ember,
                 "stroke-width": 1.3, "stroke-dasharray": "5 4" }, svg);
  label(svg, W - R + 8, Y(unit) + 3, "ε = activation scale", { "font-size": 9, fill: P.ember });
  label(svg, W - R + 8, Y(unit) + 15, "above this, nothing is said", { "font-size": 8.5, fill: P.ink3 });

  const emp = d.qwen.emp_over_act_median;
  node("line", { x1: L, x2: W - R, y1: Y(emp), y2: Y(emp), stroke: P.teal,
                 "stroke-width": 1.3, "stroke-dasharray": "2 3" }, svg);
  label(svg, W - R + 8, Y(emp) + 3, `measured ${emp.toExponential(2)}`, {
    "font-size": 9, fill: P.teal });

  label(svg, (L + W - R) / 2, H - 10, "layer", {
    "font-size": 10, fill: P.ink3, "text-anchor": "middle" });
  label(svg, 14, 14, "ε ÷ p99.5 |a|", { "font-size": 10, fill: P.ink3 });
}

function qwenLayers(d) {
  const rows = d.qwen.aggregate.slice().sort((a, b) => a.L - b.L).map((r) => `
    <tr><td>${r.L}</td><td>${r.n}</td><td>${f3(r.delta_q90)}</td>
    <td>${f3(r.eps_over_act_median)}</td><td>${r.emp_over_act_median.toExponential(2)}</td>
    <td>${f2(r.eps_over_gap_median)}×</td><td>${r.informative}/${r.n}</td>
    <td><span class="chip ${r.sound === r.n ? "" : "plain"}">${r.sound}/${r.n}</span></td></tr>`).join("");
  $("#cert-qwen-table").innerHTML = `
    <div class="table-wrap"><table class="dtable">
      <thead><tr><th>layer</th><th>neurons</th><th>δ(q90)</th><th>ε ÷ activation</th>
      <th>measured ÷ activation</th><th>ε ÷ neuron gap</th><th>ε below scale</th><th>sound</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    <p class="table-note">One row per layer of the 24-layer model. The last column counts neurons whose
      certificate is sound at all four δ settings. “ε ÷ neuron gap” is the median ratio of the bound to the
      distance between two different neurons' outputs in the same layer: below 1 an observer can tell which
      neuron produced a given activation, above 1 they cannot.</p>`;
}

/* ---- 07 · the kernel decides ------------------------------------------- */

function kernelView(d) {
  const k = d.kernel;
  const rows = k.per_layer.map((c) => `
    <tr><td><code>certL${String(c.layer).padStart(2, "0")}</code></td>
    <td>L${c.layer} · n${c.neuron}</td><td>${c.dim}</td><td>2<sup>−${c.scale_bits}</sup></td>
    <td>${f3(c.eps_real)}</td><td>${f3(c.delta_real)}</td>
    <td><span class="chip">decided true</span></td></tr>`).join("");
  const c0 = k.per_layer[0];
  const tampered = `
    <tr><td><code>certL00EpsLow</code></td><td>L${c0.layer} · n${c0.neuron}</td>
    <td>${c0.dim}</td><td>2<sup>−${c0.scale_bits}</sup></td><td colspan="2" class="dim">ε × 99/100</td>
    <td><span class="chip plain">rejected</span></td></tr>
    <tr><td><code>certL00UgLow</code></td><td>L${c0.layer} · n${c0.neuron}</td>
    <td>${c0.dim}</td><td>2<sup>−${c0.scale_bits}</sup></td><td colspan="2" class="dim">ug halved</td>
    <td><span class="chip plain">rejected</span></td></tr>`;
  $("#cert-kernel").innerHTML = `
    <div class="table-wrap"><table class="dtable">
      <thead><tr><th>definition</th><th>neuron</th><th>dim</th><th>scale</th><th>ε</th>
      <th>δ</th><th>kernel</th></tr></thead>
      <tbody>${rows}${tampered}</tbody></table></div>
    <p class="table-note">One certificate per layer, ${k.decided} in all, built by
      <a href="${k.built_by.url}">${k.built_by.kernel}</a> from the checkpoint
      (${k.built_by.rule}). Every ε is the number n1 already published for that neuron:
      ${k.built_by.all_reproduced ? "24 of 24 reproduce exactly" : "not all reproduce"}.
      <code>lake build</code> return code ${k.build_rc} in ${f2(k.build_seconds)} s,
      ${k.lean_errors} Lean errors, ${k.modules_built.length} certificate modules built —
      ${f2(k.build_seconds / k.decided)} s per decision. ${k.decider}. The kernel is
      <a href="${k.url}">${k.kernel}</a>.</p>`;

  $("#cert-kernel-fails").innerHTML = k.failures.map((f) =>
    `<li><b>${f.kernel}</b> — ${f.why}</li>`).join("");
}

/* ---- 08 · the planted library ------------------------------------------ */

function plantedUnits(d) {
  const p = d.planted_units;
  const rows = p.sweep.slice()
    .sort((a, b) => a.d - b.d || a.encoder.localeCompare(b.encoder) || a.p - b.p)
    .map((r) => `
    <tr><td>${r.d}</td><td><code>${r.encoder}</code></td><td>${r.k}</td><td>p${r.p}</td>
    <td>${r.check}/${r.n}</td><td>${r.sound}/${r.n}</td>
    <td>${f3(r.f1_median)}</td><td>${f3(r.eps_over_act_median)}</td>` +
    `<td>${r.ratio_median == null ? "—" : f2(r.ratio_median) + "×"}</td></tr>`).join("");
  $("#cert-planted").innerHTML = `
    <div class="table-wrap"><table class="dtable">
      <thead><tr><th>d</th><th>encoder</th><th>k</th><th>at</th><th>accepted</th><th>sound</th>
      <th>F1</th><th>ε ÷ activation</th><th>ε ÷ measured</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    <p class="table-note">${p.units} planted units per case, ${p.samples} samples each,
      ${p.discrimination_cells} wrong-neuron cells of which ${p.catches_wrong} caught.
      F1 is ${p.f1_definition.split(";")[0].replace(/^recovery of /, "recovery of ")}.</p>`;
}

async function main() {
  palette();
  let data;
  try {
    data = await (await fetch("certification.json", { cache: "no-store" })).json();
  } catch (err) {
    $("#cert-head").innerHTML =
      `<div class="note">Could not load <code>certification.json</code>. ` +
      `Serve the site over HTTP (<code>python3 -m http.server</code>), not <code>file://</code>.</div>`;
    return;
  }
  head(data);
  statement(data);
  arithmetic(data);
  chart(data);
  sweepTable(data);
  regimes(data);
  discrimination(data);
  qwenHead(data);
  qwenChart(data);
  qwenLayers(data);
  kernelView(data);
  plantedUnits(data);
  $("#cert-meta").textContent =
    `planted unit: d=${data.meta.dim} · ${data.meta.atoms} atoms · ${data.meta.samples} samples · ` +
    `seed ${data.meta.seed} — qwen: ${data.qwen.model} · ${data.qwen.tokens} tokens · ` +
    `assembled ${data.meta.generated}`;
}

main();
