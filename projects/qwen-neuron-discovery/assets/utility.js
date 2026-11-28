/* Utility — reads data/utility.json (session 5, E8.1-E8.3) and nothing else.
   Every number is written by experiments/build.py from results/run5.
   Hand-drawn SVG: no chart library, no build step. */
const NS = "http://www.w3.org/2000/svg";
const $ = (sel, root = document) => root.querySelector(sel);
const css = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";

let D = null;
const P = {};

const f3 = (v) => (v == null ? "—" : Number(v).toFixed(3));
const f2 = (v) => (v == null ? "—" : Number(v).toFixed(2));
const pct = (v, n = 1) => (v == null ? "—" : `${(100 * v).toFixed(n)}%`);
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

/* ------------------------------------------------------------- headline */
function renderHead() {
  const host = $("#util-head");
  host.innerHTML = "";
  const st = D.steering || { neurons: [], n: 0, n_beats_random: 0 };
  const un = D.unlearn || {};
  const pr = D.pruning || {};
  const cards = [
    ["steering beats random", `${st.n_beats_random}/${st.n}`,
      "verified neurons vs a norm-matched random neuron"],
    ["unlearning", un.decision ? (un.decision.met ? "met" : "not met") : "—",
      un.arms && un.arms.top5_attribution
        ? `${pct(un.arms.top5_attribution.suppression)} suppression, ` +
          `${f2(un.arms.top5_attribution.loss_delta_pct)}% loss` : "no fact arm"],
    ["prune 30%", pr.arms ? `${f2(pr.arms.score && pr.arms.score.delta_pct)}%` : "—",
      pr.arms ? `score arm vs ${f2(pr.arms.random && pr.arms.random.delta_pct)}% random` : ""],
    ["rule", "controls required", "every arm carries a size-matched random control"],
  ];
  for (const [k, v, note] of cards) {
    const c = document.createElement("div");
    c.className = "stat";
    c.innerHTML = `<span class="k">${k}</span><span class="v">${v}</span>` +
      `<span class="note">${note}</span>`;
    host.appendChild(c);
  }
}

/* ------------------------------------------------ steering dose curves */
function renderSteering() {
  const host = $("#util-steer");
  const rows = (D.steering && D.steering.neurons) || [];
  host.innerHTML = "";
  if (!rows.length) { host.textContent = "No steering rows were exported."; return; }
  for (const r of rows) {
    const wrap = document.createElement("div");
    wrap.className = "steer-row";
    const h = document.createElement("h3");
    h.textContent = `${r.task} · L${r.layer} neuron ${r.neuron}`;
    wrap.appendChild(h);
    const cur = r.curves || {};
    const own = cur.neuron || [], rnd = cur.random || [], lens = cur.lens || [];
    const n = Math.max(own.length, 1);
    const W = 460, H = 150, pad = { l: 40, r: 10, t: 14, b: 26 };
    const s = mkSvg(wrap, W, H);
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const vals = [...own, ...rnd, ...lens].filter((v) => v != null);
    const mx = Math.max(0.01, ...vals.map((v) => Math.abs(v))) * 1.15;
    const y0 = pad.t + ih / 2;
    line(s, pad.l, y0, pad.l + iw, y0, { stroke: P.rule, w: 1 });
    const xs = (i) => pad.l + (iw * i) / Math.max(n - 1, 1);
    const ys = (v) => y0 - (ih / 2) * (v / mx);
    // doses: +d, -d alternating
    const doses = (r.curves ? own.length / 2 : 4);
    for (let d = 0; d < doses; d++) {
      const x = xs(d * 2);
      line(s, x, pad.t, x, pad.t + ih, { dash: "2 5" });
    }
    const draw = (arr, color, w) => {
      const pts = arr.map((v, i) => (v == null ? null : [xs(i), ys(v)])).filter(Boolean);
      if (!pts.length) return;
      node("path", {
        d: pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(""),
        fill: "none", stroke: color, "stroke-width": w, "stroke-linejoin": "round",
      }, s);
    };
    draw(rnd, P.ink3, 1.2);
    draw(lens, P.plum, 1.3);
    draw(own, P.signal, 2);
    label(s, pad.l - 6, pad.t + 4, `+${f2(mx)}`, { anchor: "end", size: 8.5 });
    label(s, pad.l - 6, pad.t + ih, `-${f2(mx)}`, { anchor: "end", size: 8.5 });
    label(s, pad.l, H - 8, "dose 0.5 → 4 sd (each pair: +dose, −dose)", { size: 8.5 });
    const tag = document.createElement("p");
    tag.className = "caption";
    tag.textContent = `own ${f3(r.own)} [${f3(r.own_lo)}, ${f3(r.own_hi)}] · ` +
      `random ${f3(r.random)} · lens ${f3(r.lens)} · ` +
      (r.beats_random ? "beats random" : "does not beat random") + ", " +
      (r.beats_lens ? "beats lens" : "does not beat lens");
    wrap.appendChild(tag);
    host.appendChild(wrap);
  }
  const leg = document.createElement("p");
  leg.className = "caption";
  leg.innerHTML = `<span class="sw signal"></span> the verified neuron · ` +
    `<span class="sw plum"></span> lens-matched neuron · ` +
    `<span class="sw grey"></span> random neuron (same layer, same clamp magnitude)`;
  host.appendChild(leg);
}

/* --------------------------------------------------------- unlearn table */
function renderUnlearn() {
  const host = $("#util-unlearn");
  host.innerHTML = "";
  const un = D.unlearn;
  if (!un) { host.textContent = "The unlearning arm is absent from this build."; return; }
  const tbl = document.createElement("table");
  tbl.className = "dtable";
  tbl.innerHTML = `<thead><tr><th>arm</th><th>suppression</th><th>loss Δ</th>
    <th>capability Δ</th></tr></thead>`;
  const tb = document.createElement("tbody");
  for (const [k, v] of Object.entries(un.arms || {})) {
    const tr = document.createElement("tr");
    if (!v) {
      tr.innerHTML = `<td class="mono">${k}</td><td colspan="3" class="dim">not run</td>`;
    } else {
      tr.innerHTML = `<td class="mono">${k}</td>` +
        `<td class="mono">${pct(v.suppression)}</td>` +
        `<td class="mono">${f2(v.loss_delta_pct)}%</td>` +
        `<td class="mono">${f3(v.capability_mean_abs)}</td>`;
    }
    tb.appendChild(tr);
  }
  tbl.appendChild(tb);
  host.appendChild(tbl);
  const p = document.createElement("p");
  p.className = "caption";
  p.textContent = `Fact: ${un.task} over ${un.n_prompts} prompts, baseline margin ` +
    `${f2(un.baseline_margin)}, general loss on ${un.n_heldout} held-out texts. ` +
    `Preregistered rule: ${un.decision && un.decision.rule}. ` +
    `Verdict: ${un.decision && un.decision.met ? "met" : "not met"}.`;
  host.appendChild(p);
}

/* ---------------------------------------------------------- prune table */
function renderPruning() {
  const host = $("#util-prune");
  host.innerHTML = "";
  const pr = D.pruning;
  if (!pr) { host.textContent = "The pruning arm is absent from this build."; return; }
  const arms = pr.arms || {};
  const W = 520, H = 40 + Object.keys(arms).length * 30;
  const s = mkSvg(host, W, H);
  const vals = Object.values(arms).map((v) => v.delta_pct || 0);
  const mx = Math.max(0.5, ...vals.map((v) => Math.abs(v))) * 1.2;
  const zero = 200;
  line(s, zero, 12, zero, H - 18, { stroke: P.rule, w: 1 });
  Object.entries(arms).forEach(([k, v], i) => {
    const y = 22 + i * 30;
    const d = v.delta_pct || 0;
    const w = (140 * Math.abs(d)) / mx;
    const rect = node("rect", {
      x: d >= 0 ? zero : zero - w, y: y - 9, width: Math.max(1, w), height: 14,
      fill: d >= 0 ? P.ember : P.olive, opacity: 0.85,
    }, s);
    tip(rect, `${k}: held-out loss ${f2(d)}% vs clean`);
    label(s, 96, y + 3, k, { anchor: "end", size: 9 });
    label(s, d >= 0 ? zero + w + 6 : zero - w - 6, y + 3, `${f2(d)}%`,
      { anchor: d >= 0 ? "start" : "end", size: 9 });
  });
  label(s, 8, H - 4, "held-out loss change vs clean (negative = better than clean)", { size: 8.5 });
  const p = document.createElement("p");
  p.className = "caption";
  p.textContent = `Rate ${Math.round(100 * (pr.rate || 0))}% · ${num(pr.pruned)} neurons · ` +
    `score: ${pr.score}. Score minus random: ` +
    `${f2(pr.decision && pr.decision.score_minus_random_pp)} pp. ` +
    ((pr.decision && pr.decision.met) ? "Claim supported on this split." :
      "Claim not supported on this split.") +
    (pr.decision && pr.decision.note ? ` ${pr.decision.note}` : "");
  host.appendChild(p);
}

async function main() {
  palette();
  D = await (await fetch("data/utility.json")).json();
  if (!D.available) {
    $("#util-head").textContent = "No session-5 artifacts are present in this build.";
    return;
  }
  renderHead();
  renderSteering();
  renderUnlearn();
  renderPruning();
  const nr = $("#util-notrun");
  nr.innerHTML = "";
  const items = [
    ...(D.unlearn && D.unlearn.not_run ? D.unlearn.not_run : []),
    ...(D.pruning && D.pruning.not_run ? D.pruning.not_run : []),
  ];
  for (const t of items) {
    const li = document.createElement("li");
    li.textContent = t;
    nr.appendChild(li);
  }
}

main();
