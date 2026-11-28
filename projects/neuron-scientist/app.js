/* Neuron Scientist — static atlas reader.
   One JSON artifact, no framework, no build. All claims come from the data. */

const DATA_URL = new URL("public/data/atlas.json", import.meta.url).href;
const PYTHIA_URL = new URL("public/data/pythia.json", import.meta.url).href;
const MOE_URL = new URL("public/data/deepseek-moe.json", import.meta.url).href;
const QUEUE_URL = new URL("kaggle/queue-state.json", import.meta.url).href;
const MOE_LAYERS_TOTAL = 26;
const TEST_KEYS = ["h1", "h2", "h3", "h4", "h5", "h6"];

const KIND_LABEL = {
  vertical_edge: "vertical edges",
  horizontal_edge: "horizontal edges",
  diagonal_edge: "diagonal edges",
  circle: "circles",
  curve: "curves",
  colour_patch: "colour patches",
  checker: "checker textures",
  noise: "high-frequency noise",
};
const KIND_SHORT = {
  vertical_edge: "verticals",
  horizontal_edge: "horizontals",
  diagonal_edge: "diagonals",
  circle: "circles",
  curve: "curves",
  colour_patch: "colour",
  checker: "textures",
  noise: "high freq.",
};
const COLORS = {
  accepted: "#2f6b52",
  rejected: "#a33a27",
  inconclusive: "#a9853f",
  supported: "#2f6b52",
  refuted: "#a33a27",
  "shape only": "#345c8a",
  "causal only": "#6d5588",
  partial: "#a9853f",
};

let DATA = null;
let ROWS = null;
let MOE = null;
let MOE_QUEUE = null;
let MOE_QUEUE_ERROR = null;
let PYTHIA = null;
let PYTHIA_PROMISE = null;
let PYTHIA_ERROR = null;
let lastKey = "";

const atlasState = { color: "verdict", layer: "all", group: "all", q: "" };
const ledgerState = {
  status: "all", test: "all", layer: "all", group: "all",
  q: "", sort: "id", visible: 120,
};
const pythiaState = { status: "all", family: "all", layer: "all", q: "", visible: 120 };
let ledgerBound = false;
let ledgerObserver = null;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));
const num = (n) => (n == null ? "—" : Math.round(n).toLocaleString("en-US"));
const fmt = (x, d = 2) => {
  if (x == null || Number.isNaN(Number(x))) return "—";
  const v = Number(x);
  if (Math.abs(v) >= 100) return Math.round(v).toLocaleString("en-US");
  if (Math.abs(v) >= 10) return v.toFixed(1);
  return v.toFixed(d);
};
const pct = (x, d = 1) => (x == null ? "—" : `${(Number(x) * 100).toFixed(d)}%`);
const pval = (x) => {
  if (x == null) return "—";
  if (x === 0) return "0";
  if (x < 0.0001) return x.toExponential(1).replace("e-", "e−");
  return Number(x).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
};
const signed = (x, d = 2) => (x == null ? "—" : `${x >= 0 ? "+" : ""}${fmt(x, d)}`);
const slug = (v) => String(v).toLowerCase().replace(/\s+/g, "-");
const jointColor = (v) => COLORS[v] || "#8a8455";
const stimPath = (id) => `public/data/alexnet/stimuli/${id}.png`;
const layerName = (name) => (DATA.summary.layers.find((l) => l.name === name) || {}).name || name;
const channelById = (id) => DATA.channels.find((c) => c.id === id);

function pill(v) {
  return `<span class="pill status-${slug(v)}">${esc(v)}</span>`;
}
function bar(s, status) {
  return `<div class="bar status-${slug(status)}"><i style="width:${Math.max(0, Math.min(100, Number(s) * 100))}%"></i></div>`;
}
function sectionHead(kicker, title, lede) {
  return `<div class="section-head"><div><div class="kicker">${esc(kicker)}</div></div><div><h2>${title}</h2>${lede ? `<p class="section-lede">${lede}</p>` : ""}</div></div>`;
}
function kindImage(kind, v = 0) {
  return `<img src="${stimPath(`${kind}-${v}`)}" alt="${esc(KIND_LABEL[kind] || kind)} exemplar" loading="lazy">`;
}

/* ---------------------------------------------------------------- data */

async function boot() {
  try {
    const res = await fetch(DATA_URL, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    DATA = await res.json();
  } catch (err) {
    $("#view").innerHTML = `<div class="shell loading-state"><div class="kicker">Artifact unavailable</div><p>Could not load <code>${esc(DATA_URL)}</code>.</p><p class="mono">${esc(err)}</p><p>Serve the <code>web/</code> directory: <code>python3 -m http.server 4173 --directory web</code></p></div>`;
    return;
  }
  try {
    const moeRes = await fetch(MOE_URL, { cache: "no-cache" });
    if (moeRes.ok) MOE = await moeRes.json();
  } catch (err) {
    MOE = null;
  }
  try {
    const queueRes = await fetch(QUEUE_URL, { cache: "no-store" });
    if (queueRes.ok) MOE_QUEUE = await queueRes.json();
    else MOE_QUEUE_ERROR = `${queueRes.status} ${queueRes.statusText}`;
  } catch (err) {
    MOE_QUEUE = null;
    MOE_QUEUE_ERROR = String(err);
  }
  const s = DATA.summary;
  $("#head-meta").textContent = `${num(s.channels)} units · ${num(s.hypotheses)} claims`;
  window.addEventListener("hashchange", route);
  route();
}

function parseRoute() {
  const raw = location.hash || "#/";
  const [pathRaw, query = ""] = raw.slice(1).split("?");
  const parts = pathRaw.split("/").filter(Boolean);
  let name = parts[0] || "overview";
  if (name === "atlas") name = "overview";
  return {
    name,
    id: parts[1] ? decodeURIComponent(parts[1]) : null,
    params: new URLSearchParams(query),
  };
}

function navKey(name) {
  if (name === "neuron") return "overview";
  return name;
}

function route() {
  const r = parseRoute();
  if (r.name === "hypotheses") syncLedgerParams(r.params);
  render(r);
  const key = `${r.name}/${r.id || ""}`;
  if (key !== lastKey) {
    window.scrollTo(0, 0);
    lastKey = key;
  }
}

function render(r) {
  if (!DATA) return;
  const view = $("#view");
  if (r.name === "neuron" && r.id) view.innerHTML = renderNeuron(r.id);
  else if (r.name === "hypotheses") { view.innerHTML = renderLedger(); bindLedger(); }
  else if (r.name === "constellations") { view.innerHTML = renderConstellations(); bindConstellations(); }
  else if (r.name === "method") view.innerHTML = renderMethod();
  else if (r.name === "pythia") { view.innerHTML = renderPythia(); bindPythia(); }
  else if (r.name === "deepseek") view.innerHTML = renderDeepSeek();
  else view.innerHTML = renderOverview();

  $$(".site-nav a").forEach((a) => {
    a.classList.toggle("active", a.dataset.nav === navKey(r.name));
  });
  const titles = {
    overview: "Neuron Scientist — Every unit, on the record",
    hypotheses: "Hypotheses — Neuron Scientist",
    constellations: "Constellations — Neuron Scientist",
    method: "Method — Neuron Scientist",
    pythia: "Pythia-14M pilot — Neuron Scientist",
    deepseek: "DeepSeek-V2-Lite campaign — Neuron Scientist",
    neuron: `${r.id || "Unit"} — Neuron Scientist`,
  };
  document.title = titles[r.name] || titles.overview;
  if (r.name === "overview") bindOverview();
  $("#view").focus({ preventScroll: true });
}

/* ---------------------------------------------------------------- overview */

function renderOverview() {
  const s = DATA.summary;
  return `
  <section class="hero shell">
    <div class="hero-copy">
      <div class="kicker">Neuron Scientist · Atlas 01 · Vision</div>
      <h1>Every unit,<br><em>on the record.</em></h1>
      <p class="hero-lede">
        An exhaustive audit of AlexNet's <strong>1,152 convolutional units</strong>.
        Six falsifiable claims per unit, each with a null, a threshold, and a verdict:
        <strong>6,912 tests</strong>. No unit skipped. No failed claim hidden.
      </p>
      <div class="hero-actions">
        <a class="btn primary" href="#/hypotheses">Open the hypothesis ledger</a>
        <a class="text-link" href="#/method">Read the protocol</a>
      </div>
      <div class="hero-note mono">
        <span>measured 2026-11-14</span>
        <span>·</span>
        <span>verifier: 0 mismatches</span>
        <span>·</span>
        <span>conv1–conv5, all channels</span>
      </div>
    </div>
    ${plateHTML()}
  </section>

  <div class="shell">${statbandHTML()}</div>

  <section class="section shell">
    ${sectionHead("The argument", "A neuron atlas is only as good as its refusals.", "Three rules keep this from becoming a gallery of suggestive pictures: scope is counted, every claim has a null, and the artifact is re-derived by a verifier.")}
    <div class="argument-grid">
      <article class="argument">
        <div class="num">01 / Scope</div>
        <h3>Count what is in. Count what is out.</h3>
        <p>1,152 units in conv1–conv5 are audited. The 9,192 readout units in fc6–fc8 are counted, drawn, and explicitly marked unaudited. Coverage is a number, not a promise.</p>
        <a class="text-link" href="#/method">See the coverage accounting</a>
      </article>
      <article class="argument">
        <div class="num">02 / Falsifiability</div>
        <h3>Every claim has a null.</h3>
        <p>Six tests per unit: tuning, causality, brightness control, participation, exemplar consistency, specificity. Each has a pre-registered accept boundary, reject boundary, and an explicit <em>inconclusive</em> state.</p>
        <a class="text-link" href="#/method">Read the six tests</a>
      </article>
      <article class="argument">
        <div class="num">03 / Verification</div>
        <h3>The page cannot invent a number.</h3>
        <p><code>scripts/verify_atlas.py</code> re-derives every verdict and support score from the raw records. It fails loudly if the site and the evidence disagree. The current artifact has zero mismatches.</p>
        <a class="text-link" href="#/method">How verification works</a>
      </article>
    </div>
  </section>

  <section class="section shell">
    ${sectionHead("The battery", "Six questions, asked of every unit.", "The battery was fixed before the numbers were read. The counts below are the whole result over 1,152 units, not a curated subset.")}
    <div class="battery-grid">${DATA.battery.map(batteryCard).join("")}</div>
    <p class="section-note">H1 and H2 carry p-values and BH q-values. H3–H6 are threshold tests: they report a statistic and a decision boundary, not a sampling p-value. Every count on this page is recomputed by <a href="#/method">the verifier</a>.</p>
  </section>

  <section class="section shell" id="atlas">
    ${sectionHead("The atlas", "The whole layer, one cell at a time.", "Each cell is one convolutional unit. Colour encodes its joint verdict or its population. Click any cell to open the full six-claim record.")}
    <div class="atlas-toolbar">
      <div class="control"><span class="mono">Colour</span><div class="seg" id="color-seg">
        <button type="button" data-color="verdict" class="${atlasState.color === "verdict" ? "on" : ""}">Verdict</button>
        <button type="button" data-color="group" class="${atlasState.color === "group" ? "on" : ""}">Population</button>
      </div></div>
      <div class="control"><span class="mono">Layer</span><select id="layer-select">
        <option value="all"${atlasState.layer === "all" ? " selected" : ""}>all conv layers</option>
        ${DATA.summary.layers.filter((l) => l.analyzed).map((l) => `<option value="${l.name}"${atlasState.layer === l.name ? " selected" : ""}>${l.name} · ${num(l.channels)} units</option>`).join("")}
      </select></div>
      <div class="control"><span class="mono">Population</span><select id="group-select">
        <option value="all"${atlasState.group === "all" ? " selected" : ""}>all populations</option>
        ${DATA.groups.map((g) => `<option value="${g.id}"${atlasState.group === g.id ? " selected" : ""}>${esc(g.name)} · ${num(g.size)}</option>`).join("")}
      </select></div>
      <div class="control"><span class="mono">Find unit</span><input id="atlas-search" type="search" placeholder="conv3.42" value="${esc(atlasState.q)}" autocomplete="off"></div>
      <button class="chip" type="button" id="atlas-reset">Reset</button>
    </div>
    <div class="atlas-stage" id="atlas-stage">${atlasStageHTML()}</div>
    <div class="atlas-readout" id="atlas-readout"><span class="mono">readout</span><strong>hover a cell</strong><span class="readout-meta">click to open the unit record</span></div>
    <p class="section-note">Cell opacity follows the unit's mean evidence support across the six tests; it is not a probability. A dim cell is a unit with weaker or failed claims, not a unit that was skipped. The missing readout layers are in the coverage accounting, not on this grid.</p>
  </section>

  <section class="section shell">
    ${sectionHead("Coverage", "What the atlas reaches, and what it refuses to imply.", "The audit is exhaustive over its declared scope. The readout layers are counted and marked as a separate tranche, not silently folded into the map.")}
    ${archHTML()}
    <div class="coverage-grid">
      <div class="coverage-cell"><span class="mono">Audited</span><strong>${num(s.channels)} units</strong><p>Every conv channel in conv1–conv5. Six claims each: ${num(s.hypotheses)} tests.</p></div>
      <div class="coverage-cell"><span class="mono">Not audited</span><strong>${num(s.coverage.not_audited_units)} units</strong><p>fc6, fc7, and fc8 are in the architecture and the coverage table, but outside this tranche.</p></div>
      <div class="coverage-cell"><span class="mono">Declared scope</span><strong>${pct(s.coverage.scope_share, 1)} of all units</strong><p>100% of the declared conv scope. The distinction matters: coverage claims are scope claims.</p></div>
    </div>
    <div class="callout"><span class="mono">Unit, not metaphor</span><p>${esc(DATA.model.note)} The response here is the global-mean channel output, read at the conv module before the block's ReLU; H2 zeros that output and lets the rest of the block run.</p></div>
  </section>

  <section class="section shell">
    ${sectionHead("The result", "What survives, what fails, and what stays undecided.", "The joint verdict is a pre-registered combination of the six tests. The distribution is shown in full, including the 148 units whose joint claim is refuted.")}
    <div class="findings-grid">
      <div>
        <div class="verdict-stack">${verdictStackHTML()}</div>
        <div class="verdict-legend">${verdictLegendHTML()}</div>
        <p class="section-note">Joint rule: <b>supported</b> needs H1, H2, H4, H5 accepted and H3 not rejected; <b>refuted</b> means H1, H3, or H4 rejected; <b>shape only</b>, <b>causal only</b>, and <b>partial</b> cover the remaining combinations. Read the exact rule in <a href="#/method">the method</a>.</p>
      </div>
      <div>
        <div class="mono" style="color:var(--red);margin-bottom:9px">Acceptance rate by test</div>
        <div class="test-rates">${testRatesHTML()}</div>
      </div>
    </div>

    <div style="margin-top:34px;display:grid;grid-template-columns:1.05fr .95fr;gap:34px" class="findings-lists">
      <div>
        <div class="mono" style="color:var(--red);margin-bottom:8px">The ten supported units</div>
        <div class="supported-list">${DATA.exemplars.supported.slice(0, 10).map((id) => {
          const c = channelById(id);
          return c ? `<a class="supported-row" href="#/neuron/${encodeURIComponent(c.id)}"><span class="mono">${esc(c.id)}</span><span>${esc(c.group_name)}</span><b>${pct(c.joint_support, 0)}</b></a>` : "";
        }).join("")}</div>
        <p class="section-note">“Supported” is a claim about this battery: a controlled preference, a load-bearing ablation, live participation, exemplar agreement, and a brightness control. It is not a claim about natural-image semantics.</p>
      </div>
      <div>
        <div class="mono" style="color:var(--red);margin-bottom:8px">Examples that fail</div>
        <div class="supported-list">${DATA.exemplars.refuted.slice(0, 6).map((id) => {
          const c = channelById(id);
          if (!c) return "";
          const failed = TEST_KEYS.filter((k) => c.hypotheses[k].verdict === "rejected").map((k) => k.toUpperCase()).join(", ");
          return `<a class="supported-row" href="#/neuron/${encodeURIComponent(c.id)}"><span class="mono">${esc(c.id)}</span><span>${esc(c.group_name)} · rejected ${failed}</span><b>${pct(c.joint_support, 0)}</b></a>`;
        }).join("")}</div>
        <p class="section-note">A refuted unit still has a record. The failed test and its statistic are one click away; nothing is suppressed because the verdict is inconvenient.</p>
      </div>
    </div>
  </section>

  <section class="section shell">
    ${sectionHead("The rule", "Accepted is a boundary, not a mood.", "The atlas separates the verdict from the evidence score. A unit can sit close to acceptance and still be inconclusive; the site shows both numbers rather than smoothing the gap.")}
    <div class="callout"><span class="mono">The commitment</span><p>“Accepted” means the statistic cleared every acceptance criterion written before the number was read. “Rejected” means it hit a rejection boundary. “Inconclusive” means the test could not separate the claim from its null at this sample size — and it is reported as its own result.</p></div>
    <p style="margin-top:18px"><a class="btn" href="#/method">Read the full protocol</a></p>
  </section>

  <section class="campaign-hero">
    <div class="shell">
      <div class="kicker">Measured tranche · language</div>
      <h1 style="font-size:clamp(36px,4.8vw,60px)">10,944 neurons.<br><em>One dense layer. Every neuron.</em></h1>
      <p class="campaign-lede">The same six-state logic, ported to DeepSeek-V2-Lite. The truncated layer-0 model was measured on a free T4 in 182.5 s; every neuron and every claim is in the export. The H6 probe definition was corrected and rerun, and the invalid first export is archived rather than hidden.</p>
      <div class="campaign-stats">
        <div class="campaign-stat"><span class="mono">neurons</span><strong>10,944</strong><span>layer 0, dense MLP</span></div>
        <div class="campaign-stat"><span class="mono">claims</span><strong>65,664</strong><span>six per neuron</span></div>
        <div class="campaign-stat"><span class="mono">forward passes</span><strong>≈2,052</strong><span>batched, not 65,664</span></div>
        <div class="campaign-stat"><span class="mono">resident model</span><strong>≈1 GiB</strong><span>fp16, layer 0 only</span></div>
        <div class="campaign-stat"><span class="mono">status</span><strong>Measured</strong><span>Tesla T4 · 182.5 s</span></div>
      </div>
      <p style="margin-top:26px"><a class="btn" href="#/deepseek" style="border-color:#ff9b72;color:#ff9b72">Open the campaign</a></p>
    </div>
  </section>
  `;
}

function plateHTML() {
  const cells = DATA.channels.map((c) => {
    const o = (0.3 + 0.7 * Math.min(1, c.mean_support)).toFixed(2);
    return `<a class="plate-cell" tabindex="-1" aria-hidden="true" href="#/neuron/${encodeURIComponent(c.id)}" style="--cell:${jointColor(c.verdict)};--o:${o}" title="${esc(c.id)} · ${esc(c.verdict)} · ${pct(c.joint_support, 0)} support"></a>`;
  }).join("");
  return `<aside class="plate" aria-label="Contact sheet of all 1,152 audited units">
    <div class="plate-head"><span>alexnet / conv1–conv5</span><span>${num(DATA.summary.channels)} units</span></div>
    <div class="plate-grid">${cells}</div>
    <div class="plate-legend">
      <span><i style="background:${COLORS.accepted}"></i>accepted / supported</span>
      <span><i style="background:${COLORS.inconclusive}"></i>inconclusive / partial</span>
      <span><i style="background:${COLORS.rejected}"></i>rejected / refuted</span>
    </div>
    <div class="plate-foot"><span>one cell = one conv unit</span><span>click to open</span></div>
  </aside>`;
}

function statbandHTML() {
  const s = DATA.summary;
  return `<section class="statband" aria-label="Atlas statistics">
    <div class="stat"><span class="mono">Audited units</span><strong>${num(s.channels)}</strong><span>every conv channel</span></div>
    <div class="stat"><span class="mono">Falsifiable claims</span><strong>${num(s.hypotheses)}</strong><span>six per unit</span></div>
    <div class="stat"><span class="mono">Accepted</span><strong>${num(s.accepted)}</strong><span>${num(s.rejected)} rejected · ${num(s.inconclusive)} inconclusive</span></div>
    <div class="stat"><span class="mono">Joint supported</span><strong>${num(s.joint.supported || 0)}</strong><span>${num(s.joint.refuted || 0)} refuted</span></div>
    <div class="stat"><span class="mono">Declared scope</span><strong>${pct(s.coverage.scope_share, 1)}</strong><span>100% of conv1–conv5</span></div>
  </section>`;
}

function batteryCard(b) {
  const t = DATA.summary.tests[b.key];
  const total = (t.accepted || 0) + (t.rejected || 0) + (t.inconclusive || 0) || 1;
  const w = (n) => `${((n || 0) / total) * 100}%`;
  return `<article class="battery-card">
    <div class="battery-top"><span class="battery-id">${b.label}</span><span class="mono" style="color:var(--faint)">${b.name}</span></div>
    <div class="battery-name">${esc(b.question)}</div>
    <p class="battery-q">${esc(b.statement)}</p>
    <div class="battery-counts"><b>${num(t.accepted)}</b><span>accepted</span><b>${num(t.rejected)}</b><span>rejected</span><b>${num(t.inconclusive)}</b><span>inconclusive</span></div>
    <div class="battery-bar"><i style="width:${w(t.accepted)};background:${COLORS.accepted}"></i><i style="width:${w(t.inconclusive)};background:${COLORS.inconclusive}"></i><i style="width:${w(t.rejected)};background:${COLORS.rejected}"></i></div>
    <div class="battery-null"><b>Null</b>${esc(b.null)}</div>
  </article>`;
}

function verdictStackHTML() {
  const order = ["supported", "shape only", "causal only", "partial", "refuted"];
  const total = DATA.summary.channels;
  return order.map((k) => {
    const n = DATA.summary.joint[k] || 0;
    return `<i title="${esc(k)}: ${n} units" style="width:${(n / total) * 100}%;background:${jointColor(k)}"></i>`;
  }).join("");
}
function verdictLegendHTML() {
  const order = ["supported", "shape only", "causal only", "partial", "refuted"];
  return order.map((k) => {
    const n = DATA.summary.joint[k] || 0;
    return `<div class="verdict-row"><span><i style="display:inline-block;width:7px;height:7px;margin-right:6px;background:${jointColor(k)}"></i>${esc(k)}</span><b>${num(n)} · ${pct(n / DATA.summary.channels, 1)}</b></div>`;
  }).join("");
}
function testRatesHTML() {
  return DATA.battery.map((b) => {
    const t = DATA.summary.tests[b.key];
    const total = (t.accepted || 0) + (t.rejected || 0) + (t.inconclusive || 0) || 1;
    const w = (n) => `${((n || 0) / total) * 100}%`;
    return `<div class="test-rate"><span class="mono">${b.label}</span><div class="test-rate-track"><i style="width:${w(t.accepted)};background:${COLORS.accepted}"></i><i style="width:${w(t.inconclusive)};background:${COLORS.inconclusive}"></i><i style="width:${w(t.rejected)};background:${COLORS.rejected}"></i></div><span class="test-rate-n">${num(t.accepted)} / ${num(t.rejected)} / ${num(t.inconclusive)}</span></div>`;
  }).join("");
}

function archHTML() {
  const layers = DATA.summary.layers;
  const total = layers.reduce((a, l) => a + l.channels, 0);
  const segs = layers.map((l) => {
    const share = (l.channels / total) * 100;
    const label = l.analyzed ? `${l.name} · ${num(l.channels)}` : `${l.name} · ${num(l.channels)} unaudited`;
    return `<div class="arch-seg ${l.analyzed ? "conv" : "fc"}" style="flex:${l.channels} 1 0" title="${esc(label)}"><span>${esc(share > 8 ? label : l.name)}</span></div>`;
  }).join("");
  return `<div class="arch-bar" role="img" aria-label="Architecture coverage: conv1 to conv5 audited, fc6 to fc8 not audited">${segs}</div>
  <div class="arch-legend"><span><i style="background:var(--ink)"></i>audited · conv1–conv5</span><span><i style="background:repeating-linear-gradient(45deg,var(--paper-3),var(--paper-3) 3px,var(--paper-2) 3px,var(--paper-2) 6px);border:1px solid var(--line-2)"></i>counted, not audited · fc6–fc8</span></div>
  <table class="data-table" style="margin-top:18px">
    <thead><tr><th>Layer</th><th>Units</th><th>Audited</th><th>Claims</th><th>Joint verdicts</th></tr></thead>
    <tbody>${layers.map((l) => {
      const v = l.verdicts || {};
      const vs = Object.entries(v).map(([k, n]) => `${k} ${n}`).join(" · ") || "—";
      return `<tr><td class="mono">${esc(l.name)}</td><td>${num(l.channels)}</td><td>${l.analyzed ? "yes" : "no"}</td><td>${l.analyzed ? num(l.channels * 6) : "—"}</td><td>${esc(vs)}</td></tr>`;
    }).join("")}</tbody>
  </table>`;
}

/* ---------------------------------------------------------------- atlas */

function atlasStageHTML() {
  const layers = atlasState.layer === "all"
    ? DATA.summary.layers.filter((l) => l.analyzed)
    : DATA.summary.layers.filter((l) => l.name === atlasState.layer);
  const group = atlasState.group === "all" ? null : DATA.groups.find((g) => g.id === atlasState.group);
  const hint = group ? `${group.size} units lit · ${group.name}` : (atlasState.q ? `filter: “${atlasState.q}”` : "hover a cell for its record");
  return `<div class="atlas-stage-head"><span class="atlas-stage-title">architecture · ${atlasState.layer === "all" ? "conv1 → conv5" : atlasState.layer} · ${num(DATA.summary.channels)} units</span><span class="atlas-stage-hint">${esc(hint)}</span></div>
  <div class="atlas-columns" style="grid-template-columns:repeat(${layers.length},minmax(0,1fr))">${layers.map(atlasLayerHTML).join("")}</div>
  <div class="atlas-legend"><span><i style="background:${COLORS.accepted}"></i>accepted / supported</span><span><i style="background:${COLORS.inconclusive}"></i>inconclusive / partial</span><span><i style="background:${COLORS.rejected}"></i>rejected / refuted</span><span style="margin-left:auto">opacity = mean support</span></div>`;
}

function atlasLayerHTML(layer) {
  const chans = DATA.channels.filter((c) => c.layer === layer.name);
  const cells = chans.map((c) => {
    const g = DATA.groups.find((x) => x.id === c.group);
    const color = atlasState.color === "verdict" ? jointColor(c.verdict) : (g ? g.color : "#8a8455");
    const o = (0.32 + 0.68 * Math.min(1, c.mean_support)).toFixed(2);
    const dim = atlasState.group !== "all" && c.group !== atlasState.group;
    const hit = atlasState.q && c.id.toLowerCase().includes(atlasState.q.toLowerCase());
    return `<a class="atlas-cell${dim ? " dim" : ""}${hit ? " hit" : ""}" tabindex="-1" data-id="${esc(c.id)}" href="#/neuron/${encodeURIComponent(c.id)}" style="--cell:${color};--o:${o}" title="${esc(c.id)} · ${esc(c.verdict)} · ${pct(c.joint_support, 0)} support"></a>`;
  }).join("");
  return `<section class="atlas-col">
    <div class="atlas-col-head"><b>${esc(layer.name)}</b><span>${num(layer.channels)} · ${layer.spatial ? `${layer.spatial}²` : ""}</span></div>
    <div class="atlas-sheet" style="height:${atlasState.layer === "all" ? "154px" : "420px"}">${cells}</div>
    <div class="atlas-col-head" style="margin-top:5px"><span>${num(layer.channels)} units</span><span>${layer.verdicts ? `${num(layer.verdicts.supported || 0)} supported` : ""}</span></div>
  </section>`;
}

function bindOverview() {
  const colorSeg = $("#color-seg");
  const layerSel = $("#layer-select");
  const groupSel = $("#group-select");
  const search = $("#atlas-search");
  const reset = $("#atlas-reset");
  const stage = $("#atlas-stage");
  const readout = $("#atlas-readout");
  if (!stage) return;

  const update = () => {
    stage.innerHTML = atlasStageHTML();
    $$("#color-seg button").forEach((b) => b.classList.toggle("on", b.dataset.color === atlasState.color));
    readout.innerHTML = `<span class="mono">readout</span><strong>hover a cell</strong><span class="readout-meta">click to open the unit record</span>`;
  };

  colorSeg?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-color]");
    if (!b) return;
    atlasState.color = b.dataset.color;
    update();
  });
  layerSel?.addEventListener("change", (e) => { atlasState.layer = e.target.value; update(); });
  groupSel?.addEventListener("change", (e) => { atlasState.group = e.target.value; update(); });
  search?.addEventListener("input", (e) => { atlasState.q = e.target.value.trim(); update(); });
  reset?.addEventListener("click", () => {
    atlasState.color = "verdict"; atlasState.layer = "all"; atlasState.group = "all"; atlasState.q = "";
    if (layerSel) layerSel.value = "all";
    if (groupSel) groupSel.value = "all";
    if (search) search.value = "";
    update();
  });

  stage.addEventListener("mouseover", (e) => {
    const cell = e.target.closest(".atlas-cell");
    if (!cell) return;
    const c = channelById(cell.dataset.id);
    if (!c) return;
    showTip(channelTipHTML(c), e);
    if (readout) readout.innerHTML = `<span class="mono">${esc(c.id)}</span><strong>${esc(c.group_name)}</strong><span class="readout-meta">${esc(c.verdict)} · ${pct(c.joint_support, 0)} support · click to open</span>`;
  });
  stage.addEventListener("mousemove", (e) => {
    if (!$("#tip").hidden) positionTip(e);
  });
  stage.addEventListener("mouseleave", () => {
    hideTip();
    if (readout) readout.innerHTML = `<span class="mono">readout</span><strong>hover a cell</strong><span class="readout-meta">click to open the unit record</span>`;
  });
}

function channelTipHTML(c) {
  return `<div class="tip-id">${esc(c.id)}</div>
    <div class="tip-row"><span>population</span><b>${esc(c.group_name)}</b></div>
    <div class="tip-row"><span>top kind</span><b>${esc(KIND_LABEL[c.top_kind] || c.top_kind)}</b></div>
    <div class="tip-row"><span>selectivity AUC</span><b>${fmt(c.auc, 3)}</b></div>
    <div class="tip-row"><span>ablation |Δp|</span><b>${fmt(c.d_prob, 4)}</b></div>
    <div class="tip-row"><span>joint</span><b>${esc(c.verdict)}</b></div>
    <div class="tip-row"><span>support</span><b>${pct(c.joint_support, 0)}</b></div>
    <img src="${stimPath(c.top_stim)}" alt="">`;
}

/* ---------------------------------------------------------------- neuron */

function renderNeuron(id) {
  const idx = DATA.channels.findIndex((c) => c.id === id);
  if (idx < 0) {
    return `<div class="shell loading-state"><div class="kicker">Not in scope</div><p>No audited unit named <code>${esc(id)}</code>.</p><p><a class="text-link" href="#/hypotheses">Return to the ledger</a></p></div>`;
  }
  const c = DATA.channels[idx];
  const prev = DATA.channels[(idx - 1 + DATA.channels.length) % DATA.channels.length];
  const next = DATA.channels[(idx + 1) % DATA.channels.length];
  const group = DATA.groups.find((g) => g.id === c.group);
  const siblings = (group?.channels || []).filter((x) => x !== c.id).slice(0, 12);
  const topProp = c.profile;
  const maxAbs = Math.max(0.01, ...topProp.map((v) => Math.abs(v)));
  const probeMax = Math.max(1e-9, ...c.probe_delta);
  return `<article class="shell">
    <nav class="crumbs"><a href="#/">Atlas</a><span>/</span><a href="#/hypotheses?layer=${encodeURIComponent(c.layer)}">${esc(c.layer)}</a><span>/</span><span>${esc(c.id)}</span></nav>
    <header class="neuron-head">
      <div>
        <div class="kicker">Unit record · ${esc(c.layer)} · channel ${c.idx}</div>
        <h1>${esc(c.id)}</h1>
        <p class="neuron-sub">${esc(c.group_name)} · ${c.counts.accepted} accepted, ${c.counts.rejected} rejected, ${c.counts.inconclusive} inconclusive · top kind: ${esc(KIND_LABEL[c.top_kind] || c.top_kind)}</p>
      </div>
      <div class="seal status-${slug(c.verdict)}">
        <span class="mono">Joint verdict</span>
        <strong>${esc(c.verdict)}</strong>
        <span>${pct(c.joint_support, 0)} weakest-link support</span>
      </div>
    </header>

    <div class="neuron-layout">
      <aside class="neuron-evidence">
        <section class="card stim-card">
          <div class="card-title"><span>Top stimulus</span><span>highest response</span></div>
          <img src="${stimPath(c.top_stim)}" alt="Top stimulus for ${esc(c.id)}">
          <figcaption>${esc(c.top_stim)} · ${esc(KIND_LABEL[c.top_kind] || c.top_kind)}. This is the image with the highest channel response, not a semantic label.</figcaption>
        </section>

        <section class="card">
          <div class="card-title"><span>Response profile</span><span>z-score by kind</span></div>
          ${topProp.map((v, i) => {
            const w = (Math.abs(v) / maxAbs) * 50;
            const left = v >= 0 ? 50 : 50 - w;
            return `<div class="profile-row"><span class="plabel">${esc(KIND_SHORT[DATA.kinds[i]] || DATA.kinds[i])}</span><div class="divbar"><i style="left:${left}%;width:${w}%;background:${v >= 0 ? "var(--red)" : "var(--blue)"}"></i></div><b>${signed(v, 2)}</b></div>`;
          }).join("")}
          <p class="section-note" style="margin-top:9px">Raw mean response (before ReLU): ${c.act.map((v) => fmt(v, 3)).join(" · ")}</p>
        </section>

        <section class="card">
          <div class="card-title"><span>Causal probes</span><span>|Δp|</span></div>
          ${c.probe_delta.map((v, i) => {
            const k = DATA.probe_kinds[i] || `probe ${i + 1}`;
            return `<div class="probe-row"><span class="plabel">${esc(KIND_SHORT[k] || k)}</span><div class="probe-track"><i style="width:${(v / probeMax) * 100}%"></i></div><b>${fmt(v, 4)}</b></div>`;
          }).join("")}
          <p class="section-note" style="margin-top:9px">Zeroing the channel output; base-class probability re-read on six probes. Mean |Δp| = <b>${fmt(c.d_prob, 4)}</b>.</p>
        </section>

        <section class="card">
          <div class="card-title"><span>Measurements</span><span>all six tests</span></div>
          <div class="measure-grid">
            <div class="measure"><span class="mono">top kind</span><b>${esc(KIND_LABEL[c.top_kind] || c.top_kind)}</b></div>
            <div class="measure"><span class="mono">AUC</span><b>${fmt(c.auc, 3)}</b></div>
            <div class="measure"><span class="mono">|Δp|</span><b>${fmt(c.d_prob, 4)}</b></div>
            <div class="measure"><span class="mono">active</span><b>${pct(c.hypotheses.h4.stat, 0)}</b></div>
            <div class="measure"><span class="mono">spread</span><b>${fmt(c.hypotheses.h5.stat, 2)}</b></div>
            <div class="measure"><span class="mono">top share</span><b>${pct(c.hypotheses.h6.stat, 0)}</b></div>
            <div class="measure"><span class="mono">brightness r</span><b>${fmt(c.hypotheses.h3.aux, 2)}</b></div>
            <div class="measure"><span class="mono">joint support</span><b>${pct(c.joint_support, 0)}</b></div>
          </div>
        </section>

        <section class="card">
          <div class="card-title"><span>Population</span><span>descriptive cluster</span></div>
          <div class="measure-grid">
            <div class="measure" style="grid-column:1/-1"><span class="mono">name</span><b>${esc(c.group_name)}</b></div>
            <div class="measure"><span class="mono">members</span><b>${num(group?.size)}</b></div>
            <div class="measure"><span class="mono">mean AUC</span><b>${fmt(group?.mean_auc, 3)}</b></div>
            <div class="measure"><span class="mono">mean |Δp|</span><b>${fmt(group?.mean_d_prob, 4)}</b></div>
            <div class="measure"><span class="mono">mean support</span><b>${pct(group?.mean_support, 0)}</b></div>
          </div>
          <div class="sibling-strip">${siblings.map((x) => `<a href="#/neuron/${encodeURIComponent(x)}">${esc(x)}</a>`).join("")}</div>
        </section>

        <section class="card">
          <div class="card-title"><span>Provenance</span><span>measured</span></div>
          <div class="measure-grid">
            <div class="measure" style="grid-column:1/-1"><span class="mono">weights</span><b>${esc(DATA.model.weights)}</b></div>
            <div class="measure" style="grid-column:1/-1"><span class="mono">battery</span><b>${esc(DATA.model.battery)}</b></div>
            <div class="measure" style="grid-column:1/-1"><span class="mono">source</span><b>${esc(DATA.source.artifact)}</b></div>
            <div class="measure" style="grid-column:1/-1"><span class="mono">verifier</span><b>python3 scripts/verify_atlas.py</b></div>
          </div>
        </section>
      </aside>

      <main>
        <section class="claims-intro">
          <div class="kicker">The six claims</div>
          <h2>Accepted, rejected, inconclusive — all of it.</h2>
          <p>These six claims were written for every unit before its numbers were read. The record below is complete: a failed claim keeps its statistic, its null, and the boundary it missed.</p>
        </section>
        <ol class="claims">${TEST_KEYS.map((k) => claimHTML(c, k)).join("")}</ol>

        <section class="joint-rule">
          <div class="kicker">Joint verdict</div>
          <h3>${esc(c.verdict)} · ${pct(c.joint_support, 0)} weakest-link support</h3>
          <p>Joint support is the minimum of the six support scores, so a single failed gate cannot be averaged away. Mean support across the six tests is ${pct(c.mean_support, 0)}. The verdict itself follows the pre-registered rule below, not the score.</p>
          <div class="rule-grid">
            <div><b>supported</b> — H1, H2, H4, H5 accepted; H3 not rejected.</div>
            <div><b>refuted</b> — H1, H3, or H4 rejected.</div>
            <div><b>shape only</b> — H1 accepted, H2 rejected.</div>
            <div><b>causal only</b> — H2 accepted, H1 not accepted.</div>
            <div><b>partial</b> — every other combination.</div>
            <div><b>inconclusive per test</b> — between the accept and reject boundaries.</div>
          </div>
        </section>

        <nav class="prev-next">
          <a href="#/neuron/${encodeURIComponent(prev.id)}">← ${esc(prev.id)}</a>
          <a href="#/hypotheses?layer=${encodeURIComponent(c.layer)}">all ${esc(c.layer)} claims →</a>
          <a href="#/neuron/${encodeURIComponent(next.id)}">${esc(next.id)} →</a>
        </nav>
      </main>
    </div>
  </article>`;
}

function claimStatement(c, key, h) {
  if (key === "h1") return `${c.id} prefers ${KIND_LABEL[h.target] || h.target} over the other seven kinds.`;
  if (key === "h2") return `Zeroing ${c.id} moves the base-class probability more than same-layer channels typically do.`;
  if (key === "h3") return `The preference of ${c.id} survives removing mean pixel brightness.`;
  if (key === "h4") return `${c.id} is live across the battery, not silent.`;
  if (key === "h5") return `The three exemplars of ${KIND_LABEL[c.top_kind] || c.top_kind} for ${c.id} agree; one image does not carry the mean.`;
  return `The causal effect of ${c.id} is concentrated in particular probes, not smeared.`;
}

function observedLong(c, key, h) {
  if (key === "h1") return `AUC ${fmt(h.stat, 3)} · p ${pval(h.p)} · q ${pval(h.q)}`;
  if (key === "h2") return `|Δp| ${fmt(h.stat, 4)} · p ${pval(h.p)} · q ${pval(h.q)}`;
  if (key === "h3") return `residual AUC ${fmt(h.stat, 3)} · brightness r ${fmt(h.aux, 2)}`;
  if (key === "h4") return `active fraction ${fmt(h.stat, 2)} (${Math.round(h.stat * 24)}/24)`;
  if (key === "h5") return `relative spread ${fmt(h.stat, 2)}`;
  return `top-probe share ${pct(h.stat, 0)}`;
}

function claimHTML(c, key) {
  const b = DATA.battery.find((x) => x.key === key);
  const h = c.hypotheses[key];
  const statement = claimStatement(c, key, h);
  return `<li class="claim status-${slug(h.verdict)}">
    <div class="claim-rail">
      <span class="claim-id">${b.label}</span>
      <span class="claim-status">${esc(h.verdict)}</span>
      <div class="claim-support-mini"><i style="width:${h.support * 100}%"></i></div>
    </div>
    <div class="claim-body">
      <h3>${esc(statement)}</h3>
      <p class="claim-question">${esc(b.question)}</p>
      ${key === "h1" ? `<div class="claim-kind">${kindImage(h.target)}<span>target kind · ${esc(KIND_LABEL[h.target] || h.target)}</span></div>` : ""}
      <div class="claim-grid">
        <div><span>Null</span><p>${esc(b.null)}</p></div>
        <div><span>Statistic</span><p>${esc(b.statistic)}</p></div>
        <div><span>Observed</span><p class="claim-observed">${esc(observedLong(c, key, h))}</p></div>
        <div><span>Decision boundary</span><p>${esc(b.accept)} Reject: ${esc(b.reject)}</p></div>
      </div>
      <div class="claim-support"><span>Decision support</span>${bar(h.support, h.verdict)}<b>${pct(h.support, 0)}</b></div>
      <details>
        <summary>What this verdict licenses — and what it does not</summary>
        <p><b>Licenses.</b> ${esc(b.licenses)}</p>
        <p><b>Does not license.</b> ${esc(b.does_not)}</p>
        ${key === "h1" || key === "h2" ? `<p><b>Multiplicity.</b> p = ${pval(h.p)}; q = ${pval(h.q)} after Benjamini–Hochberg within the ${key === "h1" ? "kind scan" : "layer"}. The verdict uses the pre-registered p boundary, not q retrofitted after the fact.</p>` : `<p><b>No sampling p.</b> This is a threshold test on a measured statistic. The support score maps the rejection boundary to 0 and the acceptance boundary to 1; it is not a posterior probability.</p>`}
      </details>
    </div>
  </li>`;
}

/* ---------------------------------------------------------------- ledger */

function allRows() {
  if (ROWS) return ROWS;
  const battery = Object.fromEntries(DATA.battery.map((b) => [b.key, b]));
  ROWS = [];
  for (const c of DATA.channels) {
    for (const key of TEST_KEYS) {
      ROWS.push({ c, key, h: c.hypotheses[key], b: battery[key] });
    }
  }
  return ROWS;
}

function syncLedgerParams(params) {
  if (!params) return;
  const any = ["status", "test", "layer", "group", "q", "sort"].some((k) => params.has(k));
  if (!any) return;
  ledgerState.status = params.get("status") || "all";
  ledgerState.test = params.get("test") || "all";
  ledgerState.layer = params.get("layer") || "all";
  ledgerState.group = params.get("group") || "all";
  ledgerState.q = params.get("q") || "";
  ledgerState.sort = params.get("sort") || "id";
  ledgerState.visible = 120;
}

function filteredRows() {
  const q = ledgerState.q.trim().toLowerCase();
  const rows = allRows().filter((r) => {
    if (ledgerState.status !== "all" && r.h.verdict !== ledgerState.status) return false;
    if (ledgerState.test !== "all" && r.key !== ledgerState.test) return false;
    if (ledgerState.layer !== "all" && r.c.layer !== ledgerState.layer) return false;
    if (ledgerState.group !== "all" && r.c.group !== ledgerState.group) return false;
    if (!q) return true;
    const text = `${r.c.id} ${r.c.group_name} ${claimStatement(r.c, r.key, r.h)}`.toLowerCase();
    return text.includes(q);
  });
  const sorters = {
    id: (a, b) => a.c.id.localeCompare(b.c.id) || TEST_KEYS.indexOf(a.key) - TEST_KEYS.indexOf(b.key),
    layer: (a, b) => DATA.channels.indexOf(a.c) - DATA.channels.indexOf(b.c) || TEST_KEYS.indexOf(a.key) - TEST_KEYS.indexOf(b.key),
    "support-desc": (a, b) => b.h.support - a.h.support || a.c.id.localeCompare(b.c.id),
    "support-asc": (a, b) => a.h.support - b.h.support || a.c.id.localeCompare(b.c.id),
    "p-asc": (a, b) => (a.h.p ?? Infinity) - (b.h.p ?? Infinity) || a.c.id.localeCompare(b.c.id),
  };
  return rows.sort(sorters[ledgerState.sort] || sorters.id);
}

function renderLedger() {
  const s = DATA.summary;
  return `<section class="shell" style="padding-top:38px">
    <header class="ledger-head">
      <div class="kicker">Hypothesis ledger · exhaustive</div>
      <h1>Every claim.<br><em>Including the failures.</em></h1>
      <p>One row per hypothesis per unit. The default is the whole ledger: ${num(s.hypotheses)} claims, ${num(s.accepted)} accepted, ${num(s.rejected)} rejected, ${num(s.inconclusive)} inconclusive. Filter it, sort it, or download it. Nothing is withheld.</p>
    </header>
    <div class="ledger-summary">
      <div><b>${num(s.hypotheses)}</b><span>total claims</span></div>
      <div><b style="color:var(--ok)">${num(s.accepted)}</b><span>accepted</span></div>
      <div><b style="color:var(--bad)">${num(s.rejected)}</b><span>rejected</span></div>
      <div><b style="color:var(--mid)">${num(s.inconclusive)}</b><span>inconclusive</span></div>
    </div>
    <div class="ledger-toolbar">
      <div class="control"><span class="mono">Verdict</span><div class="chips" id="status-chips">
        ${["all", "accepted", "rejected", "inconclusive"].map((x) => `<button type="button" class="chip${ledgerState.status === x ? " on" : ""}" data-status="${x}">${x}<span class="n">${x === "all" ? num(s.hypotheses) : num(s[x] || 0)}</span></button>`).join("")}
      </div></div>
      <div class="control"><span class="mono">Test</span><select id="ledger-test">
        <option value="all">all six</option>${DATA.battery.map((b) => `<option value="${b.key}"${ledgerState.test === b.key ? " selected" : ""}>${b.label} · ${b.name}</option>`).join("")}
      </select></div>
      <div class="control"><span class="mono">Layer</span><select id="ledger-layer">
        <option value="all">all conv layers</option>${DATA.summary.layers.filter((l) => l.analyzed).map((l) => `<option value="${l.name}"${ledgerState.layer === l.name ? " selected" : ""}>${l.name}</option>`).join("")}
      </select></div>
      <div class="control"><span class="mono">Population</span><select id="ledger-group">
        <option value="all">all populations</option>${DATA.groups.map((g) => `<option value="${g.id}"${ledgerState.group === g.id ? " selected" : ""}>${esc(g.name)}</option>`).join("")}
      </select></div>
      <div class="control"><span class="mono">Search</span><input id="ledger-search" type="search" value="${esc(ledgerState.q)}" placeholder="unit, population, claim" autocomplete="off"></div>
      <div class="control"><span class="mono">Sort</span><select id="ledger-sort">
        <option value="id"${ledgerState.sort === "id" ? " selected" : ""}>unit id</option>
        <option value="layer"${ledgerState.sort === "layer" ? " selected" : ""}>layer order</option>
        <option value="support-desc"${ledgerState.sort === "support-desc" ? " selected" : ""}>support ↓</option>
        <option value="support-asc"${ledgerState.sort === "support-asc" ? " selected" : ""}>support ↑</option>
        <option value="p-asc"${ledgerState.sort === "p-asc" ? " selected" : ""}>p-value ↑</option>
      </select></div>
      <button class="chip" type="button" id="ledger-reset">Reset</button>
      <button class="chip" type="button" id="ledger-export">Download CSV</button>
    </div>
    <div class="ledger-meta"><span class="mono" id="ledger-count">—</span><span class="mono">one row = one claim · click a unit id to open its record</span></div>
    <div class="ledger-table-wrap">
      <table class="ledger-table">
        <thead><tr><th>Claim</th><th>Unit</th><th>Statement</th><th>Observed</th><th>Support</th><th>Verdict</th></tr></thead>
        <tbody id="ledger-body"></tbody>
      </table>
    </div>
    <div class="load-more" id="ledger-more" hidden><button type="button" id="ledger-more-btn">Show more claims</button></div>
    <div class="ledger-empty" id="ledger-empty" hidden>No claims match this filter. The filter is the only thing being excluded.</div>
    <p class="section-note" style="margin-top:18px">Support is the decision score defined in the method: 0 = at or past the rejection boundary, 1 = at or past the acceptance boundary. It is not a probability. The verdict is the pre-registered rule. H1/H2 have p- and q-values; H3–H6 are threshold tests.</p>
  </section>`;
}

function bindLedger() {
  const body = $("#ledger-body");
  if (!body) return;
  if (ledgerObserver) { ledgerObserver.disconnect(); ledgerObserver = null; }

  const refresh = (resetVisible = true) => {
    if (resetVisible) ledgerState.visible = 120;
    updateLedgerTable();
    $$("#status-chips .chip").forEach((c) => c.classList.toggle("on", c.dataset.status === ledgerState.status));
  };

  $("#status-chips")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-status]");
    if (!b) return;
    ledgerState.status = b.dataset.status;
    refresh();
  });
  $("#ledger-test")?.addEventListener("change", (e) => { ledgerState.test = e.target.value; refresh(); });
  $("#ledger-layer")?.addEventListener("change", (e) => { ledgerState.layer = e.target.value; refresh(); });
  $("#ledger-group")?.addEventListener("change", (e) => { ledgerState.group = e.target.value; refresh(); });
  $("#ledger-sort")?.addEventListener("change", (e) => { ledgerState.sort = e.target.value; refresh(); });
  $("#ledger-search")?.addEventListener("input", (e) => { ledgerState.q = e.target.value; refresh(); });
  $("#ledger-reset")?.addEventListener("click", () => {
    ledgerState.status = "all"; ledgerState.test = "all"; ledgerState.layer = "all";
    ledgerState.group = "all"; ledgerState.q = ""; ledgerState.sort = "id";
    const set = (id, v) => { const el = $(id); if (el) el.value = v; };
    set("#ledger-test", "all"); set("#ledger-layer", "all"); set("#ledger-group", "all");
    set("#ledger-sort", "id"); set("#ledger-search", "");
    refresh();
  });
  $("#ledger-more-btn")?.addEventListener("click", () => {
    ledgerState.visible += 120;
    updateLedgerTable();
  });
  $("#ledger-export")?.addEventListener("click", exportCsv);

  updateLedgerTable();
}

function updateLedgerTable() {
  const body = $("#ledger-body");
  if (!body) return;
  const rows = filteredRows();
  const show = rows.slice(0, ledgerState.visible);
  $("#ledger-count").textContent = `${num(rows.length)} matching claims · showing ${num(show.length)}`;
  $("#ledger-empty").hidden = rows.length !== 0;
  $("#ledger-more").hidden = rows.length <= ledgerState.visible;

  body.innerHTML = show.map((r) => {
    const statement = claimStatement(r.c, r.key, r.h);
    return `<tr>
      <td class="claim-cell">${r.b.label}</td>
      <td class="unit-cell"><a href="#/neuron/${encodeURIComponent(r.c.id)}">${esc(r.c.id)}</a></td>
      <td class="statement-cell">${esc(statement)}<div class="mono" style="color:var(--faint);font-size:7px;margin-top:2px;text-transform:none">${esc(r.c.group_name)}</div></td>
      <td class="obs-cell">${esc(observedShort(r.key, r.h))}</td>
      <td class="support-cell">${bar(r.h.support, r.h.verdict)}<b>${pct(r.h.support, 0)}</b></td>
      <td class="verdict-cell">${pill(r.h.verdict)}</td>
    </tr>`;
  }).join("");

  if (ledgerObserver) ledgerObserver.disconnect();
  if (rows.length > ledgerState.visible && "IntersectionObserver" in window) {
    const sentinel = $("#ledger-more");
    ledgerObserver = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        ledgerObserver.disconnect();
        ledgerState.visible += 120;
        updateLedgerTable();
      }
    }, { rootMargin: "400px" });
    ledgerObserver.observe(sentinel);
  }
}

function observedShort(key, h) {
  if (key === "h1") return `AUC ${fmt(h.stat, 3)} · p ${pval(h.p)}`;
  if (key === "h2") return `|Δp| ${fmt(h.stat, 4)} · p ${pval(h.p)}`;
  if (key === "h3") return `AUC′ ${fmt(h.stat, 3)} · r ${fmt(h.aux, 2)}`;
  if (key === "h4") return `${pct(h.stat, 0)} active`;
  if (key === "h5") return `spread ${fmt(h.stat, 2)}`;
  return `share ${pct(h.stat, 0)}`;
}

function exportCsv() {
  const rows = filteredRows();
  const head = ["unit", "layer", "population", "claim", "statement", "verdict", "support", "statistic", "p", "q", "aux"];
  const lines = [head.join(",")];
  for (const r of rows) {
    const h = r.h;
    const vals = [
      r.c.id, r.c.layer, r.c.group_name, r.key, claimStatement(r.c, r.key, h),
      h.verdict, h.support, h.stat, h.p ?? "", h.q ?? "", h.aux ?? "",
    ];
    lines.push(vals.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `neuron-scientist-hypotheses-${ledgerState.status}-${ledgerState.test}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------------------------------------------------------------- constellations */

function renderConstellations() {
  return `<section class="shell" style="padding-top:38px">
    <header class="ledger-head">
      <div class="kicker">Constellations · descriptive populations</div>
      <h1>Eight ways the units<br><em>cluster together.</em></h1>
      <p>Populations are k-means clusters over response shape and causal effect, then named from the modal preferred kind of their own members. They are a reading aid, not a discovered circuit. No group is called a mechanism.</p>
    </header>
    <div style="margin-top:22px" class="scatter-stage" id="scatter-stage">
      ${scatterSVG()}
    </div>
    <p class="section-note">The projection is PCA over ten measured features: the eight-kind response profile, selectivity AUC, and log causal effect. Distance is descriptive, not mechanism. Click a unit to open its record; click a population below to dim the others.</p>
    <div class="group-grid" id="group-grid">${DATA.groups.map(groupCard).join("")}</div>
    <div class="callout" style="margin-top:22px"><span class="mono">No group is a circuit</span><p>These populations were formed from the same profiles used for the tests. They help a reader navigate 1,152 records; they do not license a claim that a population is a functional module. Circuit claims need interventions on edges and paths, not clusters on response shape.</p></div>
  </section>`;
}

function scatterSVG() {
  const W = 920, H = 540, pad = 42;
  const sx = (x) => pad + ((x + 1) / 2) * (W - 2 * pad);
  const sy = (y) => H - pad - ((y + 1) / 2) * (H - 2 * pad);
  const grid = [-1, -0.5, 0, 0.5, 1].map((t) => `<line class="scatter-grid" x1="${sx(t)}" y1="${pad}" x2="${sx(t)}" y2="${H - pad}"></line><line class="scatter-grid" x1="${pad}" y1="${sy(t)}" x2="${W - pad}" y2="${sy(t)}"></line>`).join("");
  const points = DATA.channels.map((c) => {
    const g = DATA.groups.find((x) => x.id === c.group);
    const color = g ? g.color : "#8a8455";
    const r = 3 + 2.4 * Math.min(1, c.joint_support);
    return `<circle class="scatter-point" data-id="${esc(c.id)}" data-group="${esc(c.group)}" cx="${sx(c.x).toFixed(1)}" cy="${sy(c.y).toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" opacity=".62"><title>${esc(c.id)} · ${esc(c.group_name)} · ${esc(c.verdict)} · ${pct(c.joint_support, 0)} support</title></circle>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="PCA scatter of 1,152 audited units, coloured by population">
    <line class="scatter-axis" x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}"></line>
    <line class="scatter-axis" x1="${pad}" y1="${pad}" x2="${pad}" y2="${H - pad}"></line>
    ${grid}
    ${points}
    <text class="scatter-label" x="${W - pad}" y="${H - pad + 20}" text-anchor="end">PC 1 →</text>
    <text class="scatter-label" x="${pad - 10}" y="${pad + 4}" text-anchor="end">PC 2 ↑</text>
    <text class="scatter-label" x="${pad}" y="${H - 10}">descriptive projection · 1,152 units</text>
  </svg>`;
}

function groupCard(g) {
  const maxLayer = Math.max(1, ...Object.values(g.layers));
  return `<article class="group-card" data-group-card="${g.id}">
    <div class="group-card-head"><h3>${esc(g.name)}</h3><span class="group-swatch" style="background:${g.color}"></span></div>
    <div class="group-stats"><span>${num(g.size)} units</span><span>AUC ${fmt(g.mean_auc, 3)}</span><span>|Δp| ${fmt(g.mean_d_prob, 4)}</span><span>support ${pct(g.mean_support, 0)}</span></div>
    <div class="group-layers">${["conv1", "conv2", "conv3", "conv4", "conv5"].map((L) => `<span class="group-layer" title="${L}: ${g.layers[L] || 0}"><i style="width:${((g.layers[L] || 0) / maxLayer) * 100}%;background:${g.color}"></i></span>`).join("")}</div>
    <div class="group-stats" style="margin:0"><span>conv1 ${g.layers.conv1 || 0}</span><span>conv2 ${g.layers.conv2 || 0}</span><span>conv3 ${g.layers.conv3 || 0}</span><span>conv4 ${g.layers.conv4 || 0}</span><span>conv5 ${g.layers.conv5 || 0}</span></div>
    <div class="group-members">${g.channels.slice(0, 8).map((id) => `<a href="#/neuron/${encodeURIComponent(id)}">${esc(id)}</a>`).join("")}</div>
  </article>`;
}

function bindConstellations() {
  const stage = $("#scatter-stage");
  if (!stage) return;
  let active = null;
  const dim = (gid) => {
    $$(".scatter-point").forEach((p) => {
      p.style.opacity = gid && p.dataset.group !== gid ? ".07" : ".62";
    });
    $$("[data-group-card]").forEach((c) => {
      c.style.borderColor = gid && c.dataset.groupCard === gid ? "var(--ink)" : "var(--line)";
    });
  };
  $$("[data-group-card]").forEach((card) => {
    card.style.cursor = "pointer";
    card.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      active = active === card.dataset.groupCard ? null : card.dataset.groupCard;
      dim(active);
    });
  });
  stage.addEventListener("mouseover", (e) => {
    const p = e.target.closest(".scatter-point");
    if (!p) return;
    const c = channelById(p.dataset.id);
    if (c) showTip(channelTipHTML(c), e);
  });
  stage.addEventListener("mousemove", (e) => { if (!$("#tip").hidden) positionTip(e); });
  stage.addEventListener("mouseleave", hideTip);
  stage.addEventListener("click", (e) => {
    const p = e.target.closest(".scatter-point");
    if (!p) return;
    const c = channelById(p.dataset.id);
    if (c) location.hash = `#/neuron/${encodeURIComponent(c.id)}`;
  });
}

/* ---------------------------------------------------------------- method */

function renderMethod() {
  const w = channelById("conv1.0");
  const h = w?.hypotheses.h1;
  return `<section class="shell" style="padding-top:38px">
    <header class="ledger-head">
      <div class="kicker">Method · protocol before result</div>
      <h1>The protocol is<br><em>the product.</em></h1>
      <p>This atlas is not a collection of neuron pictures. It is a fixed battery of falsifiable claims, applied exhaustively to a declared scope, with every verdict recomputable from stored statistics. This page states exactly what was done, what the numbers mean, and what they do not.</p>
    </header>

    <div class="section" style="border-top:1px solid var(--line);margin-top:28px">
      <div class="prose">
        <h2>1. What is being claimed</h2>
        <p>A <em>unit</em> here is one convolutional channel: one learned filter and its whole feature map. The map's spatial positions share weights, so the audit measures the channel's global-mean output rather than treating each position as an independent neuron. The response is read at the conv module, <strong>before the block's ReLU</strong>; H2 zeros that output, after which the ReLU and pooling run normally. The DeepSeek tranche audits individual MLP neurons, where the unit is a scalar intermediate dimension.</p>
        <p>The atlas claims: on a controlled 24-image battery, this unit has (or lacks) a measurable preference, a causal effect on a readout, a brightness-controlled preference, live participation, exemplar agreement, and probe-specific concentration. Those are six separate claims. The joint verdict is a pre-registered combination of them, not a summary written after inspection.</p>
        <p>It does <strong>not</strong> claim that a channel is a natural-image concept, that a supported unit is necessary for the network's behaviour, that these populations are circuits, or that anything here transfers to another checkpoint without running the same battery.</p>

        <h2>2. Six tests, one null each</h2>
        <table class="test-table">
          <thead><tr><th>Test</th><th>Null</th><th>Statistic</th><th>Accept / reject</th></tr></thead>
          <tbody>${DATA.battery.map((b) => `<tr><td>${b.label} · ${b.name}</td><td>${esc(b.null)}</td><td>${esc(b.statistic)}</td><td>${esc(b.accept)}<br><span style="color:var(--muted)">Reject: ${esc(b.reject)}</span></td></tr>`).join("")}</tbody>
        </table>
        <p>The battery is fixed. H1 is an exact permutation test over all C(24,3) = 2,024 three-subsets of the 24 stimuli, with the resulting p multiplied by 8 for scanning the eight kinds. H2 uses a within-layer rank null over all channels of the same layer. H1 and H2 are the only tests with sampling p-values; the other four are threshold tests on measured statistics, and the site says so rather than inventing a p.</p>

        <h2>3. How a number becomes a verdict</h2>
        <p>Every test gets a <strong>decision support</strong> score from 0 to 1. Zero means the statistic is at or past the rejection boundary; one means it is at or past the acceptance boundary; values between are inconclusive. For threshold tests, this is a linear map. For H1 and H2, the score is the minimum of an effect-support and a significance-support term, so clearing one criterion cannot hide failure on the other.</p>
        <div class="formula">support = clip( (statistic − reject_boundary) / (accept_boundary − reject_boundary), 0, 1 )   [threshold tests]<br>support(H1) = min( effect_support(AUC), significance_support(p) )<br>joint_support = min( H1 … H6 support )   [weakest link]<br>mean_support = mean( H1 … H6 support )  [breadth, not joint confidence]</div>
        <p>Support is <strong>not a posterior probability</strong> and not a calibrated probability that the claim is true. It is a transparent position on the pre-registered decision scale. The verdict is the rule; support is how far the number traveled toward the boundary. The site reports both, because a unit can sit at 0.80 support and still be inconclusive when the acceptance boundary is 1.0.</p>
        ${w ? `<div class="callout"><span class="mono">Worked example · ${esc(w.id)}</span><p>H1 observed AUC ${fmt(h.stat, 3)}, p ${pval(h.p)}, q ${pval(h.q)}. The effect is strong, but p does not clear the 0.01 acceptance boundary, so H1 is <b>${esc(h.verdict)}</b> with support ${pct(h.support, 1)} — close to acceptance, not accepted. H2 has p ${pval(w.hypotheses.h2.p)} and |Δp| ${fmt(w.hypotheses.h2.stat, 4)}, so it is <b>${esc(w.hypotheses.h2.verdict)}</b> with support ${pct(w.hypotheses.h2.support, 1)}. H3 is rejected; the joint verdict is <b>${esc(w.verdict)}</b> because a rejected H3 is a refutation under the rule. This is exactly the distinction the atlas is built to preserve.</p></div>` : ""}

        <h2>4. Multiplicity and the three-state rule</h2>
        <p>H1 scans eight stimulus kinds, so the exact permutation p is multiplied by eight before the decision. H1 and H2 p-values are also corrected across all 1,152 channels with Benjamini–Hochberg; the q-value is reported next to p. The verdict uses the pre-registered p boundary, not a q-value selected after seeing the result. H3–H6 have no sampling p-values, so there is no honest BH correction to apply to them; their thresholds were fixed in advance and are applied uniformly.</p>
        <p>The three-state rule is deliberate. A binary accept/reject would force 564 H1 tests that sit between the boundaries into a claim the data cannot support. “Inconclusive” is the result of a test that could not separate the claim from its null at this sample size. It is not a soft rejection and not an almost-acceptance.</p>

        <h2>5. LLM-authored hypotheses, without post-hoc storytelling</h2>
        <p>The campaign pipeline supports LLM-authored hypotheses per neuron, but the protocol separates discovery from confirmation so the LLM cannot write a hypothesis after seeing the test outcome:</p>
        <ol class="protocol-list">
          <li><b>Discovery split.</b> Capture evidence on corpus A only: response statistics, concept selectivity, DLA, and exemplar contexts. Withhold the held-out battery B and all test statistics.</li>
          <li><b>Evidence card.</b> Give the model a compact, normalized card per neuron. The card contains measurements, not the causal outcomes.</li>
          <li><b>Hypothesis set.</b> The LLM writes N candidate hypotheses across families (concept detector, polysemantic, output promoter/suppressor, circuit member, redundant). Each must name a target, a prediction, and a falsifier; vague claims are rejected by schema.</li>
          <li><b>Freeze.</b> Deduplicate, hash the hypothesis set, and write it to the ledger before any B-split test runs. The hash is the pre-registration receipt.</li>
          <li><b>Confirm.</b> Evaluate the frozen set on battery B with the same support and verdict machinery. Every candidate is reported, including the rejected ones.</li>
          <li><b>No retrofitting.</b> A hypothesis that fails stays in the ledger. The site never displays only the survivors. The current AlexNet artifact uses the fixed six-test battery; LLM-authored claims are implemented in <code>neuronsci/hypotheses.py</code> and are a campaign stage, not a measured result shown here.</li>
        </ol>

        <h2>6. Threats to validity</h2>
        <ol class="threat-list">${DATA.threats.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>

        <h2>7. Related work</h2>
        <p>The atlas borrows methods, not conclusions. Circuit discovery, causal scrubbing, activation patching, DLA, sparse dictionary features, and the critique of post-hoc explanation each constrain a different part of the design.</p>
        <div class="ref-grid">${DATA.references.map((r) => `<article class="ref"><p class="ref-title">${esc(r.title)}</p><div class="ref-meta">${esc(r.authors)} · ${r.year} · ${esc(r.venue)}</div><p>${esc(r.use)} <a href="${esc(r.url)}" target="_blank" rel="noopener">source ↗</a></p></article>`).join("")}</div>

        <h2>8. Glossary</h2>
        <dl class="glossary">${DATA.glossary.map((g) => `<dt>${esc(g.term)}</dt><dd>${esc(g.def)}</dd>`).join("")}</dl>

        <h2 id="verify">9. Reproduce and verify</h2>
        <p>The site artifact is generated from the measured audit, not typed by hand. The builder computes only deterministic transforms (counts, support scores, PCA coordinates). The verifier re-derives every verdict, support score, count, group partition, and coverage number; it fails loudly on disagreement.</p>
        <div class="verify-box"><span class="mono">From the project root</span><code>python3 scripts/verify_alexnet.py
python3 scripts/verify_atlas.py
python3 -m http.server 4173 --directory web</code></div>
        <p>To rebuild the site artifact from the audit: <code>python3 scripts/build_atlas.py</code>. To regenerate the 24 stimuli exactly: <code>python3 scripts/build_stimuli.py</code>. Neither command loads a model or calls an API.</p>
      </div>
    </div>
  </section>`;
}

/* ---------------------------------------------------------------- deepseek */

function moeVisuals(moe) {
  const layers = moe.layers;
  const n = layers.length;
  const span = `${layers[0].layer}–${layers[n - 1].layer}`;
  const share = (value, total) => value / total;
  const h1 = layers.map((e) => share(e.tests.h1.accepted, e.neurons));
  const h6 = layers.map((e) => share(e.tests.h6.accepted, e.neurons));
  const h2 = layers.map((e) => share(e.tests.h2.accepted, e.neurons));
  const maxSupported = Math.max(...layers.map((e) => e.joint.supported));
  const supportedShare = share(moe.totals.joint.supported, moe.totals.neurons);
  const partialShare = share(moe.totals.joint.partial, moe.totals.neurons);
  const refutedShare = share(moe.totals.joint.refuted, moe.totals.neurons);
  const shapeShare = share(moe.totals.joint["shape only"], moe.totals.neurons);
  const heat = (v) => `rgba(47,107,82,${(0.06 + 0.78 * v).toFixed(3)})`;
  const heatInk = (v) => (v > 0.52 ? "#f4f0e7" : "#17150f");
  const testNames = { h1: "tuning", h2: "causality", h3: "not length", h4: "participation", h5: "consistency", h6: "specificity" };
  const W = 720, H = 270;
  const pad = { l: 48, r: 20, t: 20, b: 34 };
  const xFor = (i) => pad.l + i * ((W - pad.l - pad.r) / (n - 1));
  const yFor = (v) => pad.t + (1 - v) * (H - pad.t - pad.b);
  const line = (values) => values.map((v, i) => `${xFor(i)},${yFor(v)}`).join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const joints = [
    ["supported", "#2f6b52"],
    ["shape only", "#345c8a"],
    ["causal only", "#6d5588"],
    ["refuted", "#a33a27"],
    ["partial", "#a9853f"],
  ];

  return `<h3 class="moe-subhead">What the shape says</h3>
  <p class="section-note">The tables above answer “how many.” These views answer “where does the evidence land, and what would a raw total hide?” Every value is a ratio of the same measured counts; no new test is added.</p>

  <div class="moe-viz-grid">
    <div class="moe-panel">
      <div class="moe-panel-head"><span class="mono">accepted share</span><span class="mono">green = more accepted</span></div>
      <div class="moe-heat">
        <div class="heat-row heat-head"><span></span>${TEST_KEYS.map((k) => `<span class="mono">${k.toUpperCase()}<em>${testNames[k]}</em></span>`).join("")}</div>
        ${layers.map((e) => `<div class="heat-row"><span class="heat-label mono">L${e.layer}</span>${TEST_KEYS.map((k) => {
          const v = share(e.tests[k].accepted, e.neurons);
          return `<span class="heat-cell${k === "h2" ? " fixed" : ""}" style="background:${heat(v)};color:${heatInk(v)}" title="layer ${e.layer} · ${k.toUpperCase()} accepted ${num(e.tests[k].accepted)} of ${num(e.neurons)} (${pct(v, 1)})">${(v * 100).toFixed(1)}%</span>`;
        }).join("")}</div>`).join("")}
      </div>
      <p class="section-note">H2 is marked because its 5% acceptance share is fixed by the rank partition, not discovered at each depth. H6’s layer-${layers[1].layer} cell is the clear break: ${pct(h6[1], 1)} accepted versus ${pct(h6[0], 1)} on layer ${layers[0].layer} and ${pct(h6[2], 1)} on layer ${layers[2].layer}.</p>
    </div>

    <div class="moe-panel">
      <div class="moe-panel-head"><span class="mono">accepted share by depth</span><span class="mono">H1 / H6 / H2 baseline</span></div>
      <svg class="moe-trend" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="trend-title trend-desc">
        <title id="trend-title">Accepted share across MoE layers ${span}</title>
        <desc id="trend-desc">H1 rises from ${pct(h1[0], 1)} on layer ${layers[0].layer} to ${pct(h1[n - 1], 1)} on layer ${layers[n - 1].layer}. H6 is ${pct(h6[0], 1)} on layer ${layers[0].layer} but ${pct(h6[1], 1)} on layer ${layers[1].layer}. H2 stays at ${pct(h2[0], 1)} by construction.</desc>
        ${ticks.map((t) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yFor(t)}" y2="${yFor(t)}" stroke="#d8d0c0" stroke-width="1"/><text x="${pad.l - 8}" y="${yFor(t) + 3}" text-anchor="end" class="chart-label">${Math.round(t * 100)}%</text>`).join("")}
        ${layers.map((e, i) => `<text x="${xFor(i)}" y="${H - 10}" text-anchor="middle" class="chart-label">L${e.layer}</text>`).join("")}
        <polyline points="${line(h2)}" fill="none" stroke="#a9853f" stroke-width="1.5" stroke-dasharray="5 5"/>
        <polyline points="${line(h6)}" fill="none" stroke="#a33a27" stroke-width="2"/>
        <polyline points="${line(h1)}" fill="none" stroke="#2f6b52" stroke-width="2"/>
        ${layers.map((e, i) => `<g><circle cx="${xFor(i)}" cy="${yFor(h1[i])}" r="4" fill="#2f6b52"><title>H1 layer ${e.layer}: ${pct(h1[i], 1)} accepted</title></circle><circle cx="${xFor(i)}" cy="${yFor(h6[i])}" r="4" fill="#a33a27"><title>H6 layer ${e.layer}: ${pct(h6[i], 1)} accepted</title></circle></g>`).join("")}
        <text x="${xFor(0) + 8}" y="${yFor(h1[0]) - 8}" class="chart-label chart-green">H1 ${pct(h1[0], 1)}</text>
        <text x="${xFor(n - 1)}" y="${yFor(h1[n - 1]) - 10}" text-anchor="end" class="chart-label chart-green">H1 ${pct(h1[n - 1], 1)}</text>
        <text x="${xFor(0) + 8}" y="${yFor(h6[0]) - 8}" class="chart-label chart-red">H6 ${pct(h6[0], 1)}</text>
        <text x="${xFor(1) + 8}" y="${yFor(h6[1]) + 14}" class="chart-label chart-red">H6 ${pct(h6[1], 1)}</text>
      </svg>
      <p class="section-note">H1’s acceptance share rises across these ${n} layers, while H6 is not monotonic. The dashed H2 line is the fixed baseline, shown so it is not mistaken for a depth effect.</p>
    </div>
  </div>

  <div class="moe-viz-grid moe-viz-lower">
    <div class="moe-panel">
      <div class="moe-panel-head"><span class="mono">joint verdict composition</span><span class="mono">per layer · 100%</span></div>
      <div class="moe-comp">
        ${layers.map((e) => `<div class="comp-row"><span class="comp-label mono">L${e.layer}</span><div class="comp-bar">${joints.map(([label, color]) => `<i style="width:${(e.joint[label] / e.neurons) * 100}%;background:${color}" title="${esc(label)}: ${num(e.joint[label])} (${pct(e.joint[label] / e.neurons, 2)})"></i>`).join("")}</div><span class="comp-note mono">${pct(e.joint.supported / e.neurons, 2)} supported</span></div>`).join("")}
      </div>
      <div class="moe-legend">${joints.map(([label, color]) => `<span><i style="background:${color}"></i>${esc(label)}</span>`).join("")}</div>
      <p class="section-note">The tiny green sliver is the strict joint <code>supported</code> class. Across all ${n} layers it is ${num(moe.totals.joint.supported)} of ${num(moe.totals.neurons)} neurons (${pct(supportedShare, 2)}); <code>partial</code> is ${pct(partialShare, 1)} and <code>refuted</code> is ${pct(refutedShare, 1)}.</p>
    </div>

    <div class="moe-panel">
      <div class="moe-panel-head"><span class="mono">supported, rescaled</span><span class="mono">rare class · not a score</span></div>
      <div class="moe-support-plot">
        ${layers.map((e) => `<div class="support-row"><span class="mono">L${e.layer}</span><div class="support-track"><i style="width:${(e.joint.supported / maxSupported) * 100}%"></i></div><b class="mono">${num(e.joint.supported)}</b><span class="mono">${pct(e.joint.supported / e.neurons, 2)}</span></div>`).join("")}
      </div>
      <p class="section-note">The bars are rescaled to the largest layer count so the rare class is visible; the percentage is the true share of each layer. A strict <code>supported</code> verdict requires the joint rule, so it is not a quality ranking of layers.</p>
    </div>
  </div>

  <div class="pipeline-grid moe-reading">
    <article class="pipeline-step"><div class="stage">H1 · depth</div><h3>Acceptance rises, but only on this battery</h3><p>H1 accepted share moves from ${pct(h1[0], 1)} on layer ${layers[0].layer} to ${pct(h1[n - 1], 1)} on layer ${layers[n - 1].layer}. That is a measured shift across ${n} layers on the fixed 24-prompt battery; it is not evidence that deeper neurons are more interpretable in general.</p></article>
    <article class="pipeline-step"><div class="stage">H6 · break</div><h3>Layer ${layers[1].layer} is the outlier, not the trend</h3><p>H6 accepted share is ${pct(h6[0], 1)} on layer ${layers[0].layer}, ${pct(h6[1], 1)} on layer ${layers[1].layer}, and ${pct(Math.min(...h6.slice(2)), 1)}–${pct(Math.max(...h6.slice(2)), 1)} on layers ${layers[2].layer}–${layers[n - 1].layer}. Averaging all ${n} would erase a real layer-${layers[1].layer} difference in the concentration distribution.</p></article>
    <article class="pipeline-step"><div class="stage">joint · rarity</div><h3>Most neurons do not become “supported”</h3><p>Only ${num(moe.totals.joint.supported)} of ${num(moe.totals.neurons)} neurons (${pct(supportedShare, 2)}) reach strict support. ${pct(shapeShare, 1)} are shape only, ${pct(refutedShare, 1)} refuted, and ${pct(partialShare, 1)} partial. The strict class is a conjunction, not a headline score.</p></article>
    <article class="pipeline-step"><div class="stage">H2 · control</div><h3>The identical row is a ruler</h3><p>Every layer has ${pct(h2[0], 1)} H2 acceptance, 50% rejection, and 45% inconclusive because the within-layer rank partition fixes those boundaries. The identical counts are a protocol property, not ${n} independent discoveries.</p></article>
  </div>
  <p class="section-note">These are descriptive readings of the same six-test ledger. An accepted H1 is a preference on a controlled battery, not a semantic label; H3–H6 are threshold rules without sampling p-values. The plots do not add a test or upgrade a verdict.</p>`;
}

/* ------------------------------------------------------------- moe queue */

const QUEUE_LABEL = {
  running: "running", verified: "verified", queued: "queued", submitted: "pushed · waiting",
  complete: "complete",
  push_failed: "push failed", verify_failed: "verification failed",
  failed: "failed", timeout: "timed out", missing: "missing",
};
const QUEUE_PILL = {
  running: "status-inconclusive", verified: "status-accepted",
  queued: "status-inconclusive", submitted: "status-inconclusive", complete: "status-inconclusive",
  push_failed: "status-rejected",
  verify_failed: "status-rejected", failed: "status-rejected",
  timeout: "status-rejected", missing: "status-rejected",
};

function queueEntries(q) {
  if (!q || !q.layers) return [];
  return Object.keys(q.layers)
    .map((key) => ({ layer: Number(key), ...q.layers[key] }))
    .filter((entry) => Number.isFinite(entry.layer))
    .sort((a, b) => a.layer - b.layer);
}

function inFlight(q) {
  return queueEntries(q).filter((entry) => entry.state === "running");
}

function queuedLayers(q) {
  return queueEntries(q).filter((entry) => entry.state === "queued").map((entry) => `layer ${entry.layer}`);
}

function verifiedLayers(q) {
  return queueEntries(q).filter((entry) => entry.state === "verified");
}

function queueRows(q) {
  const entries = queueEntries(q);
  const rows = entries.map((entry) => {
    const state = entry.state || "unknown";
    const measured = state === "verified"
      ? "yes"
      : state === "running"
        ? "no — in flight"
        : state === "complete"
          ? "no — finished, awaits download + verify"
          : state === "submitted"
            ? "no — pushed, waiting for a GPU slot"
          : `no — waits for layer ${entry.layer - 1}`;
    return `<tr><td class="mono">layer ${entry.layer}</td><td><span class="pill ${QUEUE_PILL[state] || "status-inconclusive"}">${esc(QUEUE_LABEL[state] || state)}</span></td><td class="mono">${esc(entry.kernel || entry.run || "—")}</td><td>${esc(measured)}</td></tr>`;
  });
  const last = entries.length ? entries[entries.length - 1].layer : 4;
  if (last < MOE_LAYERS_TOTAL) {
    rows.push(`<tr><td class="mono">layers ${last + 1}–${MOE_LAYERS_TOTAL}</td><td>not staged</td><td class="mono">—</td><td>no</td></tr>`);
  }
  return rows;
}

function renderDeepSeek() {
  const c = DATA.campaign;
  const r = c.result;
  const moe = MOE;
  const moeQueue = MOE_QUEUE;
  const n = moe ? moe.layers.length : 0;
  const span = moe && n ? `${moe.layers[0].layer}–${moe.layers[n - 1].layer}` : "1–4";
  const nextLayers = moe ? moe.scope.moe_layers_total - moe.layers.length : 22;
  const nextNeurons = moe ? nextLayers * moe.scope.neurons_per_layer : 2044416;
  const nextClaims = nextNeurons * 6;
  const stack = Array.from({ length: 27 }, (_, i) => `<div class="stack-layer${i === 0 ? " on" : ""}" title="layer ${i}${i === 0 ? " · audited" : " · outside this tranche"}"></div>`).join("");
  const testNames = { h1: "tuning", h2: "causality", h3: "not length", h4: "participation", h5: "consistency", h6: "specificity" };
  const hwDevices = [...new Set((moe ? moe.layers : []).map((e) => String((e.gpu && e.gpu.device) || "").replace(/^NVIDIA /, "").replace(/^Tesla /, "")).filter(Boolean))];
  const hwLabel = hwDevices.length
    ? (hwDevices.length === 1 ? `one ${hwDevices[0]} per run` : `${hwDevices.join(" + ")} runs`)
    : "one GPU per run";
  const resultRows = r ? ["h1", "h2", "h3", "h4", "h5", "h6"].map((k) => `<tr><td>${k.toUpperCase()} · ${testNames[k]}</td><td class="mono">${num(r.tests[k].accepted)}</td><td class="mono">${num(r.tests[k].rejected)}</td><td class="mono">${num(r.tests[k].inconclusive)}</td></tr>`).join("") : "";
  return `<section class="campaign-hero">
    <div class="shell">
      <div class="kicker">Campaign · measured tranche</div>
      <h1>10,944 neurons.<br><em>Every one, not a sample.</em></h1>
      <p class="campaign-lede">DeepSeek-V2-Lite, layer 0. A truncated fp16 model, a batched ablation path, the same six falsifiable tests, and a ledger that resumes. The tranche was measured on a free Kaggle T4; the H6 probe definition was corrected and rerun. Every claim is in the export, including the rejected and inconclusive ones.</p>
      <div class="campaign-stats">
        <div class="campaign-stat"><span class="mono">scope</span><strong>10,944</strong><span>layer-0 dense neurons</span></div>
        <div class="campaign-stat"><span class="mono">claims</span><strong>65,664</strong><span>six per neuron</span></div>
        <div class="campaign-stat"><span class="mono">ablation forwards</span><strong>≈2,052</strong><span>32 probe-rows each</span></div>
        <div class="campaign-stat"><span class="mono">resident</span><strong>≈1 GiB</strong><span>fp16 truncated model</span></div>
        <div class="campaign-stat"><span class="mono">status</span><strong>Measured</strong><span>${r ? `${r.device} · ${r.seconds} s` : "run artifact"}</span></div>
      </div>
    </div>
  </section>

  <section class="section shell">
    ${sectionHead("The scope", "Why one layer is a legitimate tranche.", "Layer 0's activations depend only on the embedding and layer 0. A truncated model that keeps the embedding, layer 0, the final norm, and lm_head produces identical layer-0 activations. This is a scope change, not an approximation, for the layer it covers.")}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px" class="campaign-two">
      <div class="prose">
        <p>${esc(c.truncation)}</p>
        <p>${esc(c.why)}</p>
        <p>The scope is the full intermediate width of the dense layer: <strong>${num(c.scope.neurons)} neurons</strong>, <strong>${num(c.scope.hypotheses)} hypotheses</strong>. The routed-expert layers are a separate stage; they are not silently pooled into this claim.</p>
      </div>
      <div>
        <div class="stack-diagram">${stack}</div>
        <div class="stack-label">layer 0 · audited &nbsp;|&nbsp; layers 1–26 · outside this tranche</div>
        <p class="section-note">A 27-layer stack drawn to scale only in count, not in parameters. The highlighted layer is the only one instantiated in the truncated model.</p>
      </div>
    </div>
  </section>

  ${r ? `<section class="section shell">
    ${sectionHead("The result", "Every layer-0 neuron, every claim.", "The measured export has one record per dense layer-0 neuron and six verdicts per record. It is the canonical artifact; the site reads its counts, not a hand-written summary.")}
    <div class="campaign-stats">
      <div class="campaign-stat"><span class="mono">neurons</span><strong>${num(r.neurons)}</strong><span>complete layer-0 width</span></div>
      <div class="campaign-stat"><span class="mono">claims</span><strong>${num(r.hypotheses)}</strong><span>six per neuron</span></div>
      <div class="campaign-stat"><span class="mono">evidence coverage</span><strong>${pct(r.coverage, 0)}</strong><span>profiles + direct ablations</span></div>
      <div class="campaign-stat"><span class="mono">measured</span><strong>${r.seconds} s</strong><span>${r.device}, ${r.peak_gib} GiB peak</span></div>
    </div>
    <table class="data-table" style="margin-top:22px">
      <thead><tr><th>Test</th><th>Accepted</th><th>Rejected</th><th>Inconclusive</th></tr></thead>
      <tbody>${resultRows}</tbody>
    </table>
    <div class="status-note" style="margin-top:22px"><span class="mono">H6 correction</span><p>The first run applied a six-probe H6 boundary to all 24 prompts; the maximum possible top share is 1/24, so its H6 rejections were invalid. The corrected test uses six diagnostic prompts (one exemplar from six kinds) and the run was repeated. Top share is ${r.h6_top_share.min}–${r.h6_top_share.max}; all ${num(r.tests.h6.rejected)} H6 claims are rejected as diffuse. The invalid export is archived separately and is not counted here.</p></div>
    <p style="margin-top:18px" class="prose">Joint verdicts: <strong>${num(r.joint.supported)} supported</strong>, ${num(r.joint["shape only"])} shape only, ${num(r.joint["causal only"])} causal only, ${num(r.joint.refuted)} refuted, ${num(r.joint.partial)} partial.</p>
  </section>` : ""}

  ${moe ? `<section class="section shell" id="moe">
    ${sectionHead(`Measured tranche · layers ${span}`, `${n} MoE layers. ${num(moe.totals.neurons)} neurons on the record.`, `The routed-expert tranche is separate from the layer-0 checkout. Each layer is one GPU run over 64 routed experts and two shared experts; every one of the 92,928 neurons per layer has a profile, a direct-ablation delta, and six verdicts. The counts below are copied from the ${n} verified exports, not extrapolated from layer 0.`)}
    <div class="statband moe-band">
      <div class="stat"><span class="mono">measured layers</span><strong>${n} <em>/ 26</em></strong><span>MoE layers complete</span></div>
      <div class="stat"><span class="mono">neurons</span><strong>${num(moe.totals.neurons)}</strong><span>${num(moe.scope.neurons_per_layer)} per layer</span></div>
      <div class="stat"><span class="mono">claims</span><strong>${num(moe.totals.hypotheses)}</strong><span>six per neuron</span></div>
      <div class="stat"><span class="mono">GPU time</span><strong>${fmt(moe.totals.gpu_seconds / 3600, 2)} h</strong><span>${num(moe.totals.gpu_seconds)} s across ${n} runs</span></div>
      <div class="stat"><span class="mono">peak resident</span><strong>${fmt(moe.totals.peak_gib, 2)} GiB</strong><span>${hwLabel}</span></div>
    </div>
    <p class="section-note">Each layer covers <strong>64 routed experts × 1,408</strong> plus <strong>2 shared experts × 1,408</strong> = 92,928 neurons. The full exports are 100 MB each; the site reads the compact summary in <code>public/data/deepseek-moe.json</code>, not the per-neuron ledgers.</p>

    <div class="pipeline-grid moe-grid">
      ${moe.layers.map((e) => {
        const parts = [
          ["supported", e.joint.supported, "#2f6b52"],
          ["shape only", e.joint["shape only"], "#345c8a"],
          ["causal only", e.joint["causal only"], "#6d5588"],
          ["refuted", e.joint.refuted, "#a33a27"],
          ["partial", e.joint.partial, "#a9853f"],
        ];
        return `<article class="pipeline-step moe-card">
          <div class="stage">LAYER ${String(e.layer).padStart(2, "0")} · ${num(e.neurons)} neurons</div>
          <h3>${num(e.joint.supported)} supported <span class="moe-slash">/</span> ${num(e.joint.refuted)} refuted</h3>
          <div class="moe-bar" aria-label="Joint verdict distribution for layer ${e.layer}">${parts.map(([label, value, color]) => `<i title="${esc(label)}: ${num(value)}" style="width:${(value / e.neurons) * 100}%;background:${color}"></i>`).join("")}</div>
          <p class="moe-joint">${num(e.joint["shape only"])} shape only · ${num(e.joint["causal only"])} causal only · ${num(e.joint.partial)} partial</p>
          <p class="moe-meta mono">${fmt(e.gpu.seconds, 0)} s · ${fmt(e.gpu.peak_gib, 2)} GiB peak · ${(e.export_bytes / 1e6).toFixed(2)} MB export</p>
        </article>`;
      }).join("")}
    </div>

    <h3 class="moe-subhead">Hypothesis verdicts</h3>
    <div class="moe-table-wrap">
      <table class="data-table moe-table">
        <thead><tr><th>Layer</th><th>Accepted</th><th>Rejected</th><th>Inconclusive</th><th>GPU s</th><th>Peak GiB</th><th>Export MB</th></tr></thead>
        <tbody>${moe.layers.map((e) => `<tr><td class="mono">layer ${e.layer}</td><td class="mono">${num(e.overall.accepted)}</td><td class="mono">${num(e.overall.rejected)}</td><td class="mono">${num(e.overall.inconclusive)}</td><td class="mono">${fmt(e.gpu.seconds, 0)}</td><td class="mono">${fmt(e.gpu.peak_gib, 2)}</td><td class="mono">${(e.export_bytes / 1e6).toFixed(2)}</td></tr>`).join("")}
        <tr class="moe-total-row"><td class="mono">all layers</td><td class="mono">${num(moe.totals.overall.accepted)}</td><td class="mono">${num(moe.totals.overall.rejected)}</td><td class="mono">${num(moe.totals.overall.inconclusive)}</td><td class="mono">${fmt(moe.totals.gpu_seconds, 0)}</td><td class="mono">${fmt(moe.totals.peak_gib, 2)}</td><td class="mono">${(moe.totals.export_bytes / 1e6).toFixed(2)}</td></tr></tbody>
      </table>
    </div>

    <h3 class="moe-subhead">Per-test verdicts</h3>
    <div class="moe-table-wrap">
      <table class="data-table moe-table moe-test-table">
        <thead><tr><th>Test</th>${moe.layers.map((e) => `<th>Layer ${e.layer}</th>`).join("")}<th>All ${n}</th></tr></thead>
        <tbody>${TEST_KEYS.map((k) => `<tr><td><strong>${k.toUpperCase()}</strong> · ${esc(testNames[k])}</td>${moe.layers.map((e) => `<td class="mono">${num(e.tests[k].accepted)} / ${num(e.tests[k].rejected)} / ${num(e.tests[k].inconclusive)}</td>`).join("")}<td class="mono">${num(moe.totals.tests[k].accepted)} / ${num(moe.totals.tests[k].rejected)} / ${num(moe.totals.tests[k].inconclusive)}</td></tr>`).join("")}</tbody>
      </table>
    </div>
    <p class="section-note">Each cell is <strong>accepted / rejected / inconclusive</strong>. H2 has the same counts in every layer by construction: it is a fixed within-layer rank partition at the 5% and 50% boundaries, not a copied result. H6 uses the six diagnostic prompts, not all 24.</p>

    <h3 class="moe-subhead">Joint neuron verdicts</h3>
    <div class="moe-table-wrap">
      <table class="data-table moe-table">
        <thead><tr><th>Layer</th><th>Supported</th><th>Shape only</th><th>Causal only</th><th>Refuted</th><th>Partial</th></tr></thead>
        <tbody>${moe.layers.map((e) => `<tr><td class="mono">layer ${e.layer}</td><td class="mono">${num(e.joint.supported)}</td><td class="mono">${num(e.joint["shape only"])}</td><td class="mono">${num(e.joint["causal only"])}</td><td class="mono">${num(e.joint.refuted)}</td><td class="mono">${num(e.joint.partial)}</td></tr>`).join("")}
        <tr class="moe-total-row"><td class="mono">all layers</td><td class="mono">${num(moe.totals.joint.supported)}</td><td class="mono">${num(moe.totals.joint["shape only"])}</td><td class="mono">${num(moe.totals.joint["causal only"])}</td><td class="mono">${num(moe.totals.joint.refuted)}</td><td class="mono">${num(moe.totals.joint.partial)}</td></tr></tbody>
      </table>
    </div>

    ${moeVisuals(moe)}

    <div class="status-note"><span class="mono">Layer 3 · provenance</span><p>${esc(moe.layers.find((e) => e.layer === 3)?.provenance || "")}</p></div>
    <details class="moe-provenance">
      <summary class="mono">Export provenance and SHA-256</summary>
      <div class="moe-table-wrap">
        <table class="data-table moe-table">
          <thead><tr><th>Layer</th><th>Kernel</th><th>Bytes</th><th>SHA-256</th></tr></thead>
          <tbody>${moe.layers.map((e) => `<tr><td class="mono">layer ${e.layer}</td><td class="mono">${esc(e.run)}</td><td class="mono">${num(e.export_bytes)}</td><td class="mono moe-hash">${esc(e.sha256)}</td></tr>`).join("")}</tbody>
        </table>
      </div>
      <p class="section-note">Rebuild and check with <code>python3 scripts/build_moe.py</code> and <code>python3 scripts/verify_moe.py</code>. The summary is ${(JSON.stringify(moe).length / 1024).toFixed(1)} KB; the ${n} exports total ${(moe.totals.export_bytes / 1e6).toFixed(1)} MB.</p>
    </details>
  </section>` : `<section class="section shell"><div class="status-note"><span class="mono">MoE summary unavailable</span><p>The compact summary at <code>public/data/deepseek-moe.json</code> could not be loaded. The layer-0 result above is unaffected.</p></div></section>`}

  <section class="section shell">
    ${sectionHead("The run", "Six stages, no hand-waving.", "The measurement path is deliberately boring: load only what the layer needs, capture evidence, batch the interventions, compute the same six tests, commit to the ledger, export and verify.")}
    <div class="pipeline-grid">${c.pipeline.map((p) => `<article class="pipeline-step"><div class="stage">${esc(p.stage)}</div><h3>${esc(p.name)}</h3><p>${esc(p.detail)}</p></article>`).join("")}</div>
    <div class="status-note"><span class="mono">Compute shape</span><p>One free T4 (16 GB), ${esc(c.budget.model_gib)} GiB resident model, ${num(c.budget.ablation_forwards)} ablation forwards plus one capture forward. ${r ? `The measured run took ${r.seconds} s with a ${r.peak_gib} GiB peak.` : "Wall-clock is recorded in the run log."}</p></div>
  </section>

  <section class="section shell">
    ${sectionHead("Space management", "A budget that never buys room with evidence.", "The scarce resource is treated as an engineering constraint, not a reason to sample fewer neurons. The ledger is the source of truth; large files are derived caches; eviction is logged and never touches a committed row.")}
    <table class="data-table space-table">
      <thead><tr><th>Tier</th><th>Contents</th><th>Policy</th><th>Estimate</th></tr></thead>
      <tbody>${c.space.tiers.map((t) => `<tr><td>${esc(t.tier)}</td><td>${esc(t.contents)}</td><td>${esc(t.policy)}</td><td class="mono">${num(t.estimate_mb)} MB</td></tr>`).join("")}</tbody>
    </table>
    <div style="margin-top:22px;display:grid;grid-template-columns:1fr 1fr;gap:36px" class="campaign-two">
      <div><div class="mono" style="color:var(--red);margin-bottom:8px">Rules</div><ul class="rule-list">${c.space.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>
      <div><div class="mono" style="color:var(--red);margin-bottom:8px">Local footprint</div><div class="prose"><p>The site is a static artifact: one HTML file, one stylesheet, one JavaScript module, one 1.34 MB JSON, and 24 optimized stimuli. There is no <code>node_modules</code>, no framework runtime, and no build step. The report is small enough to keep in the project while the experiment data lives in a budgeted run directory.</p><p>The local <code>SpaceManager</code> enforces a byte budget over tiered writes, compresses derived JSON, and records every eviction in <code>space_manifest.json</code>. The hard rule is simple: never delete a row the analysis still needs. Delete a cache that can be regenerated.</p></div></div>
    </div>
  </section>

  <section class="section shell">
    ${sectionHead("Failure ledger", "The attempts that did not work are part of the method.", "Every row is a real attempt recorded in the campaign log. The lesson column is the reason the next version changed, not a retrospective excuse.")}
    <table class="data-table failure-table">
      <thead><tr><th>Version</th><th>Attempt</th><th>Failure</th><th>Lesson</th></tr></thead>
      <tbody>${c.failure_ledger.map((f) => `<tr><td>${esc(f.version)}</td><td>${esc(f.attempt)}</td><td>${esc(f.failed)}</td><td>${esc(f.lesson)}</td></tr>`).join("")}</tbody>
    </table>
  </section>

  <section class="section shell" id="process">
    ${sectionHead("How a layer runs", "One layer, from a row in a table to a verified export.", "Six steps, drawn from the campaign's own numbers: pick the layer, push the run to a GPU, load the 24-prompt battery, run the truncated forward pass, profile and ablate every neuron in the layer, then check the export before it is allowed to count.")}
    <figure class="process-figure">
      <img src="public/media/kernel-pipeline.gif?v=3" width="1080" height="640" loading="lazy" alt="Animated six-step walkthrough of one MoE layer: layer 5 is picked from the 26-layer stack, the Kaggle kernel is pushed to a T4, the fixed battery of 8 prompt kinds times 3 exemplars is loaded, a truncated forward pass reproduces layer 5 exactly, all 92,928 neurons are profiled and ablated, and the 104.6 MB export passes verify_deepseek.py.">
      <figcaption><span class="mono">6 steps · 11 s loop</span> An illustration of the pipeline generated by <code>scripts/make_process_gif.py --layer 5</code>. Every count in it is read from <code>public/data/deepseek-moe.json</code> (and the layer's kernel metadata) at build time, so it cannot drift from the verified summary. The walkthrough shows the Kaggle T4 era; layers 12–15 ran the same steps on Kaggle 2×T4 and layer 11 on a Modal L40S container. It is not a screen recording.</figcaption>
    </figure>
  </section>

  <section class="section shell" id="next">
    ${moeQueue ? `
    ${sectionHead(`Next · layers ${n + 1}–26`, "The queue, read from its own state file.", "Nothing in this table is written by hand. It renders kaggle/queue-state.json, which the queue worker rewrites as each layer moves from queued to running to verified.")}
    <div class="statband">
      <div class="stat"><span class="mono">unrun layers</span><strong>${num(nextLayers)}</strong><span>layers ${n + 1}–26</span></div>
      <div class="stat"><span class="mono">in flight</span><strong>${num(inFlight(moeQueue).length)}</strong><span>${inFlight(moeQueue).length ? esc(inFlight(moeQueue).map((e) => e.kernel || e.run).join(", ")) : "none"}</span></div>
      <div class="stat"><span class="mono">queued</span><strong>${num(queuedLayers(moeQueue).length)}</strong><span>${esc(queuedLayers(moeQueue).join(", ") || "none")}</span></div>
      <div class="stat"><span class="mono">verified in queue</span><strong>${num(verifiedLayers(moeQueue).length)}</strong><span>${esc(verifiedLayers(moeQueue).map((e) => `layer ${e.layer}`).join(", ") || "none")}</span></div>
    </div>
    <table class="data-table" style="margin-top:22px">
      <thead><tr><th>Tranche</th><th>State</th><th>Kernel</th><th>Measured?</th></tr></thead>
      <tbody>${queueRows(moeQueue).join("")}</tbody>
    </table>
    <div class="status-note" style="margin-top:22px"><span class="mono">State · ${esc(moeQueue.updated || "unknown")}</span><p>State comes from <code>kaggle/queue-state.json</code>; the worker appends its audit trail to <code>kaggle/queue.log</code>. A layer is only <em>verified</em> after <code>scripts/verify_deepseek.py</code> accepts its export on 92,928 neurons. Running and queued rows are not measurements.</p></div>
    <div class="verify-box"><span class="mono">Observe and continue</span><code># live state
cat kaggle/queue-state.json
# live events
tail -n +1 -f kaggle/queue.log
# push the next queued layer (skips verified ones)
python3 scripts/queue_moe_layers.py --start 6 --end 7</code></div>` : `
    ${sectionHead(`Next · layers ${n + 1}–26`, "Queue state unavailable.", "The page reads kaggle/queue-state.json. That file did not load, so this panel shows no per-layer status rather than a status that might be stale.")}
    <div class="status-note"><span class="mono">Not loaded</span><p>${esc(MOE_QUEUE_ERROR || "kaggle/queue-state.json missing")}. Run <code>python3 scripts/queue_moe_layers.py --start 6 --end 7</code> to (re)write the state, and serve <code>web/</code> with the repository's <code>kaggle/</code> folder reachable.</p></div>
    <div class="verify-box"><span class="mono">Unrun scope</span><code>layers ${n + 1}–26 · ${num(nextLayers)} layers
${num(nextNeurons)} neurons · ${num(nextClaims)} claims</code></div>`}
  </section>

  <section class="section shell">
    ${sectionHead("The full model", "Exhaustive is a scope claim, not a compute promise.", "The same protocol extends to every MLP unit, including routed experts. The arithmetic is shown so the scale is inspectable rather than advertised.")}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px" class="campaign-two">
      <div class="prose">
        <p>${esc(c.full_model.math)}</p>
        <p>At six tests per unit that is <strong>${num(c.full_model.hypotheses_estimate)}</strong> hypotheses. Batched at 32 probe-rows per forward, the ablation path is on the order of <strong>${num(c.full_model.ablation_forwards_estimate)}</strong> forwards. The storage estimate is <strong>${esc(c.full_model.storage_estimate_gib)}</strong> compressed, depending on how many exemplars are retained.</p>
        <p>${esc(c.full_model.recommendation)}</p>
      </div>
      <div class="verify-box"><span class="mono">Run shape</span><code>kernel: ${esc(c.run.kernel)}
metadata: ${esc(c.run.metadata)}
env: ${c.run.env.join(" ")}
output: ${esc(c.run.output)}
command: ${esc(c.run.command)}</code></div>
    </div>
    <div class="status-note" style="margin-top:24px"><span class="mono">Status · measured</span><p>${esc(c.status)} Every export was checked by <code>scripts/verify_deepseek.py</code>; the MoE summary is rebuilt and re-checked by <code>scripts/verify_moe.py</code>. The site shows measured counts, not a projection. Layer 3's saved Quick Save version is notebook-only; the verified 105.1 MB export is the measured artifact. Layer 5 finished and passed the same verifier; its export is folded into this ${n}-layer summary. Layers ${n + 1}–26 and the full model remain outside this tranche.</p></div>
  </section>`;
}

/* ---------------------------------------------------------------- pythia */

function pythiaFamily(v) {
  return String(v || "").replace(/_/g, " ");
}

function loadPythia() {
  if (PYTHIA || PYTHIA_PROMISE) return PYTHIA_PROMISE;
  PYTHIA_PROMISE = fetch(PYTHIA_URL, { cache: "no-cache" })
    .then((res) => {
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return res.json();
    })
    .then((doc) => {
      PYTHIA = doc;
      if (parseRoute().name === "pythia") render(parseRoute());
    })
    .catch((err) => {
      PYTHIA_ERROR = err;
      if (parseRoute().name === "pythia") render(parseRoute());
    });
  return PYTHIA_PROMISE;
}

function renderPythia() {
  if (PYTHIA_ERROR) {
    return `<div class="shell loading-state"><div class="kicker">Pythia artifact unavailable</div><p>Could not load <code>${esc(PYTHIA_URL)}</code>.</p><p class="mono">${esc(PYTHIA_ERROR)}</p><p>Run <code>python3 scripts/build_pythia.py</code> and serve <code>web/</code>.</p></div>`;
  }
  if (!PYTHIA) {
    loadPythia();
    return `<div class="shell loading-state"><div class="kicker">Pythia-14M pilot</div><p>Loading 3,072 neurons and 15,254 measured claims.</p><p class="mono">public/data/pythia.json</p></div>`;
  }
  return pythiaHTML();
}

function pythiaHTML() {
  const p = PYTHIA;
  const h = p.hypotheses;
  const v = p.verdicts;
  const layerRows = p.layers.map((l) => `<tr>
    <td class="mono">L${l.layer}</td><td class="mono">${num(l.n)}</td>
    <td class="mono">${num(l.joint_accepted)}</td><td class="mono">${num(l.joint_inconclusive)}</td>
    <td class="mono">${num(l.accepted)}</td><td class="mono">${num(l.rejected)}</td><td class="mono">${num(l.inconclusive)}</td>
    <td class="mono">${fmt(l.mean_top_auc, 3)}</td><td class="mono">${fmt(l.mean_abs_d_nll, 4)}</td>
  </tr>`).join("");
  const familyRows = p.families.map((f) => `<tr>
    <td>${esc(pythiaFamily(f.family))}</td><td class="mono">${num(f.n)}</td>
    <td class="mono" style="color:var(--ok)">${num(f.accepted)}</td>
    <td class="mono" style="color:var(--bad)">${num(f.rejected)}</td>
    <td class="mono" style="color:var(--mid)">${num(f.inconclusive)}</td>
    <td class="mono">${pct(f.mean_confidence, 0)}</td>
  </tr>`).join("");
  const bins = Object.entries(p.confidence_histogram);
  const binMax = Math.max(...bins.map(([, n]) => n), 1);
  const hist = bins.map(([label, n]) => `<div style="display:grid;grid-template-columns:52px 1fr 42px;gap:8px;align-items:center;margin:3px 0"><span class="mono">${esc(label)}</span><div style="height:7px;background:var(--line)"><i style="display:block;height:100%;width:${(n / binMax) * 100}%;background:var(--red)"></i></div><span class="mono" style="text-align:right">${num(n)}</span></div>`).join("");
  const familyOptions = p.families.map((f) => `<option value="${esc(f.family)}"${pythiaState.family === f.family ? " selected" : ""}>${esc(pythiaFamily(f.family))} · ${num(f.n)}</option>`).join("");
  const layerOptions = p.layers.map((l) => `<option value="${l.layer}"${pythiaState.layer === String(l.layer) ? " selected" : ""}>L${l.layer} · ${num(l.n)} neurons</option>`).join("");
  return `<section class="campaign-hero">
    <div class="shell">
      <div class="kicker">Measured pilot · Pythia-14M</div>
      <h1>3,072 neurons.<br><em>Every claim, in public.</em></h1>
      <p class="campaign-lede">A complete six-layer MLP audit on a 14M-parameter model: 3,072 neurons, 15,254 falsifiable hypotheses, and direct zero-ablation evidence for every neuron. This is a measured pilot, not a projection from a larger model.</p>
      <div class="campaign-stats">
        <div class="campaign-stat"><span class="mono">neurons</span><strong>${num(p.model.n_neurons)}</strong><span>${p.model.layers.length} layers, CPU</span></div>
        <div class="campaign-stat"><span class="mono">claims</span><strong>${num(h.n)}</strong><span>six families, every neuron</span></div>
        <div class="campaign-stat"><span class="mono">accepted</span><strong>${num(h.accepted)}</strong><span>hypothesis-level</span></div>
        <div class="campaign-stat"><span class="mono">rejected</span><strong>${num(h.rejected)}</strong><span>not hidden</span></div>
        <div class="campaign-stat"><span class="mono">coverage</span><strong>${pct(p.coverage.fraction, 0)}</strong><span>evidence + ablation</span></div>
      </div>
    </div>
  </section>

  <section class="section shell">
    ${sectionHead("The scope", "A small model, measured exhaustively.", "Every MLP neuron in Pythia-14M's six layers is in scope. There is no sample and no skipped layer: the denominator is the declared architecture, and the export accounts for all of it.")}
    <div style="display:grid;grid-template-columns:1.1fr .9fr;gap:32px" class="campaign-two">
      <div class="prose">
        <p><strong>${num(p.coverage.neurons_in_scope)} neurons</strong> in six layers, ${num(p.corpus.n_prompts)} controlled prompts over ${Object.keys(p.corpus.kinds).length} kinds, and four direct-ablation probes per neuron. Evidence, hypotheses, and direct ablations are complete for <strong>${num(p.coverage.evidence_complete)} / ${num(p.coverage.neurons_in_scope)}</strong> neurons.</p>
        <p>The claims are graded on a capped log-odds scorecard. Confidence is an evidence score, not a calibrated posterior. DLA is a weight-space approximation; direct ablation is the causal check, and it is measured for every neuron.</p>
        <p>The full per-neuron evidence chunks and SQLite ledger remain in the sibling <code>neuron test</code> project. This page carries the complete neuron and claim indexes plus the measured summary.</p>
      </div>
      <div class="verify-box"><span class="mono">Provenance</span><code>model: ${esc(p.model.model)}
device: ${esc(p.model.device)}
dtype: ${esc(p.model.dtype)}
run: ${esc(p.run_id)}
generator: ${esc(p.provenance.generator || "template")}
measurement: ${esc(p.provenance.measurement || "forward passes + direct ablations")}</code></div>
    </div>
    <table class="data-table" style="margin-top:24px">
      <thead><tr><th>Layer</th><th>Neurons</th><th>Joint accepted</th><th>Joint inconclusive</th><th>Claims accepted</th><th>Rejected</th><th>Inconclusive</th><th>Mean top AUC</th><th>Mean |ΔNLL|</th></tr></thead>
      <tbody>${layerRows}</tbody>
    </table>
    <p class="section-note">Joint verdicts are neuron-level; claim counts are hypothesis-level. A neuron can have accepted and rejected claims at the same time.</p>
  </section>

  <section class="section shell">
    ${sectionHead("The claims", "The failures are part of the result.", "Every hypothesis family is reported with its accepted, rejected, and inconclusive count. The 1,066 rejected claims are not filtered out of the ledger below.")}
    <div class="ledger-summary">
      <div><b>${num(h.n)}</b><span>total claims</span></div>
      <div><b style="color:var(--ok)">${num(h.accepted)}</b><span>accepted</span></div>
      <div><b style="color:var(--bad)">${num(h.rejected)}</b><span>rejected</span></div>
      <div><b style="color:var(--mid)">${num(h.inconclusive)}</b><span>inconclusive</span></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:32px" class="campaign-two">
      <div>
        <table class="data-table">
          <thead><tr><th>Family</th><th>Claims</th><th>Accepted</th><th>Rejected</th><th>Inconclusive</th><th>Mean conf.</th></tr></thead>
          <tbody>${familyRows}</tbody>
        </table>
      </div>
      <div><div class="mono" style="color:var(--red);margin-bottom:9px">Confidence distribution</div>${hist}</div>
    </div>
    <p class="section-note">Confidence bins are across all ${num(h.n)} claims. A high score means the claim cleared stronger boundaries; it is not the probability that the claim is true.</p>
  </section>

  <section class="section shell" id="pythia-ledger">
    ${sectionHead("The ledger", "Every one of the 15,254 claims.", "Search by neuron, family, statement, or target; filter by verdict or layer; download the filtered rows. The default is the complete measured ledger.")}
    <div class="ledger-toolbar">
      <div class="control"><span class="mono">Verdict</span><div class="chips" id="pythia-status">
        ${["all", "accepted", "rejected", "inconclusive"].map((x) => `<button type="button" class="chip${pythiaState.status === x ? " on" : ""}" data-status="${x}">${x}<span class="n">${x === "all" ? num(h.n) : num(h[x] || 0)}</span></button>`).join("")}
      </div></div>
      <div class="control"><span class="mono">Family</span><select id="pythia-family"><option value="all">all families</option>${familyOptions}</select></div>
      <div class="control"><span class="mono">Layer</span><select id="pythia-layer"><option value="all">all six layers</option>${layerOptions}</select></div>
      <div class="control"><span class="mono">Search</span><input id="pythia-search" type="search" value="${esc(pythiaState.q)}" placeholder="neuron, family, statement" autocomplete="off"></div>
      <button class="chip" type="button" id="pythia-reset">Reset</button>
      <button class="chip" type="button" id="pythia-export">Download CSV</button>
    </div>
    <div class="ledger-meta"><span class="mono" id="pythia-count">—</span><span class="mono">one row = one hypothesis · ${num(v.accepted)} neurons accepted, ${num(v.inconclusive)} inconclusive</span></div>
    <div class="ledger-table-wrap">
      <table class="ledger-table">
        <thead><tr><th>Claim</th><th>Neuron</th><th>Layer</th><th>Statement</th><th>Confidence</th><th>Verdict</th></tr></thead>
        <tbody id="pythia-body"></tbody>
      </table>
    </div>
    <div class="load-more" id="pythia-more" hidden><button type="button" id="pythia-more-btn">Show more claims</button></div>
    <div class="ledger-empty" id="pythia-empty" hidden>No claims match this filter. Only the filter is excluding them.</div>
  </section>

  <section class="section shell">
    ${sectionHead("Boundaries", "What this page does not claim.", "The pilot is a measurement with a declared scope. These limits travel with every number above.")}
    <div class="callout"><span class="mono">Source</span><p>${esc(p.source.note)}</p></div>
    <ul class="rule-list">${p.caveats.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
  </section>`;
}

function pythiaFiltered() {
  if (!PYTHIA) return [];
  const q = pythiaState.q.trim().toLowerCase();
  return PYTHIA.claims.filter((h) => {
    if (pythiaState.status !== "all" && h.status !== pythiaState.status) return false;
    if (pythiaState.family !== "all" && h.family !== pythiaState.family) return false;
    if (pythiaState.layer !== "all" && String(h.layer) !== pythiaState.layer) return false;
    if (!q) return true;
    return `${h.nid} ${h.hid} ${h.family} ${h.statement} ${h.target || ""}`.toLowerCase().includes(q);
  }).sort((a, b) => a.layer - b.layer || a.nid.localeCompare(b.nid) || a.hid.localeCompare(b.hid));
}

function bindPythia() {
  if (!PYTHIA || !$("#pythia-body")) return;
  const refresh = (reset = true) => {
    if (reset) pythiaState.visible = 120;
    updatePythiaTable();
    $$("#pythia-status .chip").forEach((c) => c.classList.toggle("on", c.dataset.status === pythiaState.status));
  };
  $("#pythia-status")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-status]");
    if (!b) return;
    pythiaState.status = b.dataset.status;
    refresh();
  });
  $("#pythia-family")?.addEventListener("change", (e) => { pythiaState.family = e.target.value; refresh(); });
  $("#pythia-layer")?.addEventListener("change", (e) => { pythiaState.layer = e.target.value; refresh(); });
  $("#pythia-search")?.addEventListener("input", (e) => { pythiaState.q = e.target.value; refresh(); });
  $("#pythia-reset")?.addEventListener("click", () => {
    pythiaState.status = "all"; pythiaState.family = "all"; pythiaState.layer = "all"; pythiaState.q = "";
    const set = (id, value) => { const el = $(id); if (el) el.value = value; };
    set("#pythia-family", "all"); set("#pythia-layer", "all"); set("#pythia-search", "");
    refresh();
  });
  $("#pythia-more-btn")?.addEventListener("click", () => { pythiaState.visible += 120; updatePythiaTable(); });
  $("#pythia-export")?.addEventListener("click", exportPythiaCsv);
  updatePythiaTable();
}

function updatePythiaTable() {
  const body = $("#pythia-body");
  if (!body) return;
  const rows = pythiaFiltered();
  const show = rows.slice(0, pythiaState.visible);
  $("#pythia-count").textContent = `${num(rows.length)} matching claims · showing ${num(show.length)}`;
  $("#pythia-empty").hidden = rows.length !== 0;
  $("#pythia-more").hidden = rows.length <= pythiaState.visible;
  body.innerHTML = show.map((h) => `<tr>
    <td class="claim-cell">${esc(h.hid)}</td>
    <td class="unit-cell">${esc(h.nid)}</td>
    <td class="obs-cell">L${h.layer}</td>
    <td class="statement-cell">${esc(h.statement)}<div class="mono" style="color:var(--faint);font-size:7px;margin-top:2px;text-transform:none">${esc(pythiaFamily(h.family))} · ${esc(h.provenance)}${h.target ? ` · target ${esc(h.target)}` : ""}</div></td>
    <td class="support-cell">${bar(h.confidence, h.status)}<b>${pct(h.confidence, 0)}</b></td>
    <td class="verdict-cell">${pill(h.status)}</td>
  </tr>`).join("");
}

function exportPythiaCsv() {
  const rows = pythiaFiltered();
  const head = ["neuron", "layer", "claim", "family", "statement", "status", "confidence", "q", "target", "provenance", "support", "against"];
  const lines = [head.join(",")];
  for (const h of rows) {
    lines.push([h.nid, h.layer, h.hid, h.family, h.statement, h.status, h.confidence, h.q ?? "", h.target ?? "", h.provenance, h.support, h.against]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pythia-14m-claims-${pythiaState.status}-${pythiaState.family}-L${pythiaState.layer}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------------------------------------------------------------- tooltip */

function showTip(html, ev) {
  const tip = $("#tip");
  if (!tip) return;
  tip.innerHTML = html;
  tip.hidden = false;
  positionTip(ev);
}
function positionTip(ev) {
  const tip = $("#tip");
  if (!tip || tip.hidden) return;
  const pad = 14;
  const r = tip.getBoundingClientRect();
  let x = ev.clientX + 16;
  let y = ev.clientY + 16;
  if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - 16;
  if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - 16;
  tip.style.left = `${Math.max(8, x)}px`;
  tip.style.top = `${Math.max(8, y)}px`;
}
function hideTip() {
  const tip = $("#tip");
  if (tip) tip.hidden = true;
}

boot();
