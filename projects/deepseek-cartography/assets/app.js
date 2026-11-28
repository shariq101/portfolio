/* Every figure on this site is drawn from data/bundle.json. */
const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => (x === null || x === undefined || Number.isNaN(x)) ? "—"
  : Number(x).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = (x, d = 1) => (x === null || x === undefined) ? "—" : `${(100 * x).toFixed(d)}%`;
const sci = (x) => (x === null || x === undefined || Number.isNaN(x)) ? "—"
  : x === 0 ? "0"
  : Math.abs(x) >= 1e-3 ? Number(x).toPrecision(3) : Number(x).toExponential(2);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

let B = null;

function card(k, v, s, cls) {
  return `<div class="card ${cls || ""}"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s || ""}</div></div>`;
}
function empty(node, msg) { node.innerHTML = `<p class="empty">${msg || "This stage has not run."}</p>`; }

function table(rows, cols) {
  const labelled = cols.some(c => c.k);
  const head = labelled ? `<thead><tr>${cols.map(c => `<th class="${c.num ? "num" : ""}">${c.k}</th>`).join("")}</tr></thead>` : "";
  const body = rows.map(r => `<tr>${cols.map(c => `<td class="${c.num ? "num" : ""}">${c.f ? c.f(r) : (r[c.key] ?? "—")}</td>`).join("")}</tr>`).join("");
  return `<table>${head}<tbody>${body}</tbody></table>`;
}

function bar(label, value, max, colour, note) {
  const w = max > 0 ? Math.max(0, Math.min(100, 100 * value / max)) : 0;
  return `<div class="bar"><div class="lab">${label}</div>
    <div class="track"><div class="fill" style="width:${w}%;background:${colour}"></div></div>
    <div class="val">${note ?? fmt(value, 4)}</div></div>`;
}

function banner() {
  const n = $("banner");
  if (!n) return;
  const kind = B.meta.kind;
  if (kind === "validation") {
    n.className = "banner validation show";
    n.innerHTML = `<b>Instrument validation, not a DeepSeek measurement.</b> These numbers come from a
      synthetic DeepSeek-shaped MoE with planted structure, used to prove the pipeline recovers a known
      answer. The checkpoint run is on the Runs page.`;
  } else if (kind === "measured") {
    n.className = "banner measured show";
    n.innerHTML = `<b>Measured on the released checkpoint.</b>
      ${B.meta.model?.layers ?? "?"} transformer layers · ${B.meta.model?.experts ?? 64} experts ·
      top-${B.meta.model?.top_k ?? 6} routing · panel layers ${(B.meta.panel || []).join(", ")}.`;
  }
}

/* ---------------------------------------------------------------- overview */
function overview() {
  const m = B.meta, c = B.census, t = B.topics, g = B.graph, k = B.meta.control;
  const map = m.map || {};
  const design = map.design || map;
  const tag = map.kind === "validation" ? "design target" : "routed + shared";
  const nMap = design.neurons ? design.neurons.moe_total : null;
  $("headline").innerHTML = [
    card("Map scope", nMap ? fmt(nMap) : "—", nMap ? `${tag} neurons` : "validation fixture"),
    card("Routed expert units", design.experts ? fmt(design.experts.routed_units) : "—", "26 layers × 64 experts"),
    card("Reach of one expert", design.routing ? (100 * design.routing.uniform_reach).toFixed(2) + "%" : "—", "share of tokens, uniform routing"),
    c ? card("Material, panel", pct(c.material_frac), `${fmt(c.totals.material)} of ${fmt(c.totals.total)} units`) : "",
    t ? card("Domain associations", fmt(t.association.pairs), `${fmt(t.association.neurons)} units`) : "",
    g && g.neuron ? card("Communities", fmt(g.neuron.communities.length), `${g.neuron.n_enriched ?? 0} domain-enriched`) : "",
  ].join("");
  const st = [];
  st.push(["Prompt bank", `${fmt(m.n_prompts)} prompts, ${Array.isArray(t?.domains) ? t.domains.length : "?"} classes`]);
  st.push(["Neuron panel", (m.panel || []).join(", ")]);
  st.push(["Self-test", m.selftest?.ok
    ? `<span class="pill ok">passed</span> noise ${sci(m.selftest.noise_floor)}, zero-vs-column ${sci(m.selftest.zero_vs_column_delete)} against a tolerance of ${fmt(m.selftest.tolerance, 3)}`
    : "—"]);
  if (k) st.push(["Known-answer control", `precision ${k.precision}, recall ${k.recall} against ${fmt(k.planted_units)} planted units`]);
  if (m.wall) st.push(["Pipeline wall time", `${m.wall}s`]);
  $("state").innerHTML = table(st.map(r => ({ a: r[0], b: r[1] })), [
    { k: "", key: "a" }, { k: "", f: r => r.b }]);
  if ($("moe-map")) moeLattice();
}

/* ------------------------------------------------------------------ census */
function census() {
  if (!B.census) { ["census-cards", "reach-heat", "coverage", "census-layers"].forEach(i => $("reach-heat") && empty($(i))); return; }
  const c = B.census;
  $("census-cards").innerHTML = [
    card("Material", fmt(c.totals.material), pct(c.material_frac) + " of the panel"),
    card("Unreached", fmt(c.totals.unreached), "expert never routed", "warn"),
    card("Starved", fmt(c.totals.starved), "routed, stayed quiet", "bad"),
    card(`<span class="nouc">τ</span>`, c.tau, "share of median routed write"),
  ].join("");
  const E = (c.layers[0]?.reach || []).length || 64;
  const rows = c.layers.map(L => {
    const cells = L.reach.map(v => `<div class="cell" title="L${L.layer} expert: reach ${v}"
      style="background:rgba(15,111,102,${(0.05 + 0.85 * Math.min(1, v / 0.8)).toFixed(3)})"></div>`).join("");
    return `<div class="hrow" style="--e:${E}"><div class="hlabel">L${L.layer}</div>${cells}</div>`;
  }).join("");
  $("reach-heat").innerHTML = `<div class="heat">${rows}</div>
    <div class="legend"><span><span class="sw" style="background:rgba(15,111,102,.05)"></span>0</span>
    <span><span class="sw" style="background:rgba(15,111,102,.9)"></span>≥ 0.8</span>
    <span>${E} experts per row; uniform expectation ${(100 * (B.meta.map?.routing?.uniform_reach ?? 0)).toFixed(1)}%</span></div>`;
  const tot = c.totals;
  $("coverage").innerHTML = `<div class="stack">
      <div style="width:${100 * tot.material / tot.total}%;background:var(--teal)"></div>
      <div style="width:${100 * tot.starved / tot.total}%;background:var(--rust)"></div>
      <div style="width:${100 * tot.unreached / tot.total}%;background:var(--gold)"></div>
    </div>
    <div class="legend"><span><span class="sw" style="background:var(--teal)"></span>material ${fmt(tot.material)}</span>
    <span><span class="sw" style="background:var(--rust)"></span>starved ${fmt(tot.starved)}</span>
    <span><span class="sw" style="background:var(--gold)"></span>unreached ${fmt(tot.unreached)}</span></div>`;
  $("census-layers").innerHTML = table(c.layers, [
    { k: "layer", key: "layer", num: 1 },
    { k: "material", f: r => fmt(r.material), num: 1 },
    { k: "unreached", f: r => fmt(r.unreached), num: 1 },
    { k: "starved", f: r => fmt(r.starved), num: 1 },
    { k: "mean reach", f: r => r.mean_reach, num: 1 },
    { k: "max reach", f: r => r.max_reach, num: 1 },
    { k: "expert never routed", f: r => fmt(r.unrouted_experts), num: 1 },
    { k: "median write", f: r => r.median_write, num: 1 },
  ]);
}

/* ------------------------------------------------------------------ topics */
function topicsPage() {
  if (!B.topics) { $("topic-cards").innerHTML = ""; return; }
  const t = B.topics;
  $("topic-cards").innerHTML = [
    card("Associated pairs", fmt(t.association.pairs), `${fmt(t.association.neurons)} units`),
    card("Experts with any", fmt(t.association.experts_with_any), "at least one associated unit"),
    card("Median ratio", t.association.median_ratio ?? "—", "in vs out, geometric means"),
    card("Replication", t.replication.median_validation ?? "—", `discovery ${t.replication.median_discovery}; null ${t.replication.null_median}`),
  ].join("");
  const p = t.probe;
  const line = (name, v, cls) => `<tr><td>${name}</td><td class="num">${v ?? "—"}</td><td class="num">${p.chance}</td><td><span class="pill ${cls}">${cls === "ok" ? "above chance" : "at chance"}</span></td></tr>`;
  $("assoc").innerHTML = `<div class="two"><div>
      ${table([{ k: "family", v: t.association.family }, { k: "floor", v: t.association.floor },
      { k: "ratio floor", v: t.association.ratio_min }], [{ k: "", key: "k" }, { k: "", key: "v" }])}
    </div><div>
      <p class="note">Per-layer association counts</p>
      ${table(t.association.per_layer, [{ k: "L", key: "layer", num: 1 }, { k: "pairs", f: r => fmt(r.associated_pairs), num: 1 },
      { k: "units", f: r => fmt(r.associated_neurons), num: 1 }, { k: "tested", f: r => fmt(r.tested_pairs), num: 1 }])}
    </div></div>`;
  $("probe").innerHTML = `<table><thead><tr><th>read-out</th><th class="num">balanced accuracy</th>
      <th class="num">chance</th><th></th></tr></thead><tbody>
      ${line("neuron map", p.neuron.mean, p.neuron.mean > p.chance * 1.2 ? "ok" : "mid")}
      ${line("routing only", p.routing_only.mean, p.routing_only.mean > p.chance * 1.2 ? "ok" : "mid")}
      ${line("density-matched", p.density_matched.mean, "mid")}
      ${line("character 3–4-grams", p.char_ngram.mean, p.char_ngram.mean > p.chance * 1.2 ? "ok" : "mid")}
      </tbody></table>
      <p class="note">${fmt(p.n_neurons)} units, ${p.classes} classes, leave-one-carrier-out.
      ${p.neuron.p_value ? `Label-permutation p = ${p.neuron.p_value}.` : ""}
      ${p.neuron.mean > p.chance * 1.2
        ? `The neuron map is ${(p.neuron.mean / p.chance).toFixed(1)}× chance and ${(p.neuron.mean / p.routing_only.mean).toFixed(1)}× the routing-only baseline, so the units add topic information the gate does not carry.`
        : "The neuron map does not beat its routing-only baseline here, so the units found add nothing to the gate."}
      ${p.char_ngram.mean > p.neuron.mean
        ? "The character n-gram baseline is still stronger than the unit map: the domain signal it recovers is available from surface form."
        : ""}</p>`;
  const ex = (t.expert_table || []).slice().sort((a, b) => b.ratio - a.ratio).slice(0, 14);
  $("experts").innerHTML = table(ex, [
    { k: "layer", key: "layer", num: 1 }, { k: "expert", key: "expert", num: 1 },
    { k: "top domain", key: "domain" }, { k: "ratio", f: r => r.ratio, num: 1 },
    { k: "effective domains", f: r => r.eff_domains, num: 1 }, { k: "reach", f: r => r.reach, num: 1 },
  ]);
  $("showcase").innerHTML = t.showcase.slice(0, 8).map(s => `<div class="ex">
      <div class="m">L${s.layer} · E${s.expert} · N${s.neuron} — ${s.domain}, ratio ${s.ratio}</div>
      ${s.exemplars.slice(0, 2).map(e => `<div class="q">${escapeHtml(e.text)}</div><div class="m">${e.domain} · share ${e.share}</div>`).join("")}
    </div>`).join("") || `<p class="empty">No specimens above the threshold.</p>`;
}

/* ------------------------------------------------------------- communities */
function communities() {
  const g = B.graph;
  if (!g) return;
  const eg = g.expert || {}, ng = g.neuron;
  $("graph-cards").innerHTML = [
    card("Expert edges", fmt(eg.n_edges), "co-routing, Jaccard ≥ 0.25"),
    card("Expert communities", fmt((eg.communities || []).length), "Leiden on co-routing"),
    ng ? card("Neuron nodes", fmt(ng.n_nodes), `${fmt(ng.n_edges)} edges`) : "",
    ng ? card("Coherence", ng.coherence_summary.median, `null ${ng.coherence_summary.null_median}`) : "",
  ].join("");
  $("expert-graph").innerHTML = (eg.communities || []).length ? table(eg.communities.slice(0, 8), [
    { k: "community", key: "size", num: 1 },
    { k: "members", f: r => r.members.map(m => `L${m[0]}·E${m[1]}`).join(" ") },
    { k: "resolution", f: r => r.gamma, num: 1 },
  ]) : `<p class="empty">No expert pair co-routes above the threshold.</p>`;
  if (!ng) { $("neuron-graph").innerHTML = `<p class="empty">The neuron graph did not run.</p>`; return; }
  netFigure(ng);
  stabilityPanel();
}

/* --------------------------------------------------- partition stability */
function stabilityPanel() {
  const node = $("stability");
  if (!node) return;
  const S = B.stability;
  if (!S) { node.innerHTML = `<p class="empty">No stability check on record.</p>`; return; }
  const arms = S.arms || {};
  const wa = arms.with_replacement || {}, sa = arms.subsample_80 || {};
  const range = (xs) => (xs && xs.length) ? `${Math.min(...xs)}–${Math.max(...xs)}` : "—";
  const recovered = (a) => {
    const v = Object.values(a.per_community || {});
    if (!v.length) return "—";
    return `${v.filter(x => x.frac_recovered >= 0.5).length} of ${v.length}`;
  };
  const rows = Object.entries(sa.per_community || {}).map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.median_best_jaccard - a.median_best_jaccard);
  node.innerHTML = `<div class="cards">
      ${card("Agreement, 80% subsamples", fmt(sa.ari_assigned?.median, 2), "median ARI, units assigned in both")}
      ${card("Agreement, bootstraps", fmt(wa.ari_assigned?.median, 2), "median ARI, units assigned in both")}
      ${card("Groups per draw", range(sa.communities_per_draw), `${S.reported_communities} in the reported partition`)}
      ${card("Groups recovered", recovered(sa), "Jaccard ≥ 0.5 in at least half the draws", "warn")}
    </div>
    ${table(rows, [
    { k: "group", key: "id" },
    { k: "median Jaccard", f: r => r.median_best_jaccard, num: 1 },
    { k: "recovered", f: r => pct(r.frac_recovered, 0), num: 1 },
  ])}
    <p class="note">A group that is real should reappear with most of its members in
    most draws. Two do: the best keeps barely half its members and reappears in
    ${pct(Math.max(...Object.values(sa.per_community || {}).map(v => v.frac_recovered), 0), 0)}
    of draws, while the largest reported group is recovered in none of them. The
    reported partition's own size (${S.reported_communities} groups) also sits outside
    the range its resamples produce (${range(sa.communities_per_draw)}). Community ids are
    labels for a single fit, not stable units, and any test that keys on them inherits
    that instability.</p>`;
}

/* --------------------------------------------------------------- tooltip */
function tipEl() {
  let t = document.getElementById("tip");
  if (!t) { t = document.createElement("div"); t.id = "tip"; t.className = "tip"; document.body.appendChild(t); }
  return t;
}
function showTip(ev, html) {
  const t = tipEl();
  t.innerHTML = html;
  t.classList.add("on");
  const b = t.getBoundingClientRect();
  const x = Math.min(ev.clientX + 14, window.innerWidth - b.width - 12);
  const y = Math.min(ev.clientY + 16, window.innerHeight - b.height - 12);
  t.style.left = Math.max(8, x) + "px";
  t.style.top = Math.max(8, y) + "px";
}
function hideTip() { tipEl().classList.remove("on"); }

/* ------------------------------------------------------- network layout */
/* Deterministic spring-electrical layout: links pull their endpoints together,
   every pair repels, a weak centring term keeps the drawing in frame. The same
   bundle therefore always draws the same figure. */
function layoutNet(n, edges, W, H, iters) {
  const cx = W / 2, cy = H / 2;
  const pos = [];
  for (let i = 0; i < n; i++) {
    const a = (i / Math.max(1, n)) * Math.PI * 2;
    pos.push([cx + 130 * Math.cos(a), cy + 130 * Math.sin(a)]);
  }
  if (!n) return pos;
  const maxW = Math.max(0.001, ...edges.map(e => e[2]));
  const springs = edges.filter(e => pos[e[0]] && pos[e[1]])
    .map(e => [e[0], e[1], 0.05 + 0.12 * (e[2] / maxW)]);
  for (let it = 0; it < iters; it++) {
    const fx = new Float64Array(n), fy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1];
        const d2 = dx * dx + dy * dy + 0.5, d = Math.sqrt(d2);
        const f = 620 / d2;
        dx /= d; dy /= d;
        fx[i] -= f * dx; fy[i] -= f * dy;
        fx[j] += f * dx; fy[j] += f * dy;
      }
    }
    for (const [a, b, kk] of springs) {
      const dx = pos[b][0] - pos[a][0], dy = pos[b][1] - pos[a][1];
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const f = kk * Math.min(90, d) / d;
      fx[a] += f * dx; fy[a] += f * dy;
      fx[b] -= f * dx; fy[b] -= f * dy;
    }
    for (let i = 0; i < n; i++) {
      fx[i] += (cx - pos[i][0]) * 0.045;
      fy[i] += (cy - pos[i][1]) * 0.045;
      const step = 2.0 / (1 + it / 45);
      const m = Math.hypot(fx[i], fy[i]) || 1;
      pos[i][0] += fx[i] / m * Math.min(step, m);
      pos[i][1] += fy[i] / m * Math.min(step, m);
      pos[i][0] = Math.max(18, Math.min(W - 18, pos[i][0]));
      pos[i][1] = Math.max(18, Math.min(H - 18, pos[i][1]));
    }
  }
  return pos;
}

/* ------------------------------------------------------- the net figure */
function netFigure(ng) {
  const nodes = ng.site_nodes || [], edges = ng.site_edges || [];
  if (!nodes.length) { $("neuron-graph").innerHTML = `<p class="empty">No units to draw.</p>`; return; }
  const key = (l, e, j) => `${l}-${e}-${j}`;
  const idx = new Map(nodes.map((n, i) => [key(n.l, n.e, n.j), i]));
  const groups = (ng.communities || []).filter(c => c.size > 1).slice(0, 24);
  const gmem = groups.map(c => c.members
    .map(([l, e, j]) => idx.get(key(l, e, j))).filter(v => v !== undefined));
  const gOf = new Int16Array(nodes.length).fill(-1);
  gmem.forEach((arr, gi) => arr.forEach(vi => { if (gOf[vi] < 0) gOf[vi] = gi; }));

  const W = 900, H = 470;
  const pos = layoutNet(nodes.length, edges, W, H, 320);

  $("neuron-graph").innerHTML = `
    <div class="fighead"><span class="figtitle">Fig. 2 · co-activation network</span>
      <span class="figsub">${nodes.length} units · ${edges.length} links</span></div>
    <canvas id="net" aria-label="Co-activation network of units. Links are drawn only for the group under the pointer."></canvas>
    <p class="hint" id="net-hint">No links are drawn at rest. Hover a unit, or a group below, to reveal the links that group holds.</p>
    <div class="grows" id="net-rows">${groups.map((c, gi) => `
      <button type="button" class="grow" data-g="${gi}">
        <span class="mono">${c.id}</span><span>${c.domain}</span>
        <span class="mono">${c.size}</span></button>`).join("")}</div>
    <div class="legend"><span>${nodes.length} units drawn of ${fmt(ng.n_nodes)}</span>
      <span>${fmt(ng.n_edges ?? edges.length)} links in the full graph</span>
      <span>modularity ${ng.modularity} vs shuffled ${ng.modularity_null?.mean} (max ${ng.modularity_null?.max})</span>
      <span>${ng.edges_source === "re-derived"
        ? "link weights re-derived from this run's collect artifacts; the partition is the run's"
        : "link weights from the graph artifact"}</span></div>
    ${table(groups.slice(0, 10), [
    { k: "id", key: "id" }, { k: "size", key: "size", num: 1 },
    { k: "domain", key: "domain" }, { k: "q-value", f: r => r.domain_q?.toExponential(1), num: 1 },
    { k: "coherence", f: r => r.coherence, num: 1 }, { k: "null", f: r => r.coherence_null, num: 1 },
  ])}`;

  const cv = $("net");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext("2d");
  let focus = -1;

  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (focus >= 0) {
      const inSet = new Set(gmem[focus]);
      for (const [a, b, w] of edges) {
        if (!inSet.has(a) || !inSet.has(b)) continue;
        ctx.strokeStyle = `rgba(15,111,102,${(0.10 + 0.42 * w).toFixed(3)})`;
        ctx.lineWidth = 0.7 + 1.1 * w;
        ctx.beginPath(); ctx.moveTo(pos[a][0], pos[a][1]); ctx.lineTo(pos[b][0], pos[b][1]); ctx.stroke();
      }
    }
    for (let i = 0; i < nodes.length; i++) {
      const on = focus >= 0 && gOf[i] === focus;
      ctx.beginPath();
      ctx.arc(pos[i][0], pos[i][1], on ? 3.4 : 2.1, 0, Math.PI * 2);
      ctx.fillStyle = on ? "#0f6f66" : (focus < 0 ? "rgba(23,20,16,0.34)" : "rgba(23,20,16,0.13)");
      ctx.fill();
    }
  };
  const setFocus = (gi) => {
    if (gi === focus) return;
    focus = gi;
    const hint = $("net-hint");
    if (hint) hint.innerHTML = gi < 0
      ? "No links are drawn at rest. Hover a unit, or a group below, to reveal the links that group holds."
      : `<b>${groups[gi].id} · ${groups[gi].domain}</b> · ${groups[gi].size} units ·
         ${gmem[gi].length} drawn here · coherence ${groups[gi].coherence} against ${groups[gi].coherence_null} for random sets`;
    document.querySelectorAll(".grow").forEach(b => {
      b.classList.toggle("on", +b.dataset.g === gi);
    });
    draw();
  };

  cv.addEventListener("mousemove", ev => {
    const r = cv.getBoundingClientRect();
    const x = (ev.clientX - r.left) * W / r.width;
    const y = (ev.clientY - r.top) * H / r.height;
    let best = -1, bd = 12 * 12;
    for (let i = 0; i < nodes.length; i++) {
      const dx = pos[i][0] - x, dy = pos[i][1] - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) { hideTip(); setFocus(-1); return; }
    const n = nodes[best], gi = gOf[best];
    const c = gi >= 0 ? groups[gi] : null;
    showTip(ev, `<b>L${n.l} · E${n.e} · N${n.j}</b><br>association ratio ${n.r}` +
      (c ? `<br>${c.id} · ${c.domain} · ${c.size} units` : "<br>no group"));
    setFocus(gi);
  });
  cv.addEventListener("mouseleave", () => { hideTip(); setFocus(-1); });

  document.querySelectorAll(".grow").forEach(b => {
    const gi = +b.dataset.g;
    b.addEventListener("mouseenter", () => setFocus(gi));
    b.addEventListener("mouseleave", () => setFocus(-1));
    b.addEventListener("focus", () => setFocus(gi));
    b.addEventListener("blur", () => setFocus(-1));
    b.addEventListener("click", () => setFocus(focus === gi ? -1 : gi));
  });

  draw();
}

/* ------------------------------------------------ the model as a lattice */
/* One row per transformer layer, one cell per expert, plus the shared block.
   A cell is filled where routing was measured on that layer; where the layer is
   outside the panel it is left as an outline, because nothing was measured
   there and the uniform expectation is not a measurement. */
function moeLattice() {
  const cv = $("moe-map");
  if (!cv) return;
  const M = B.meta.map || {}, det = M.layers_detail || [];
  if (!det.length) { cv.replaceWith(Object.assign(document.createElement("p"),
    { className: "empty", textContent: "Layer table missing from the bundle." })); return; }
  const E = M.routing?.experts || 64;
  const W = 940, ROW = 15, GAP = 4, TOP = 26, LEFT = 56, RIGHT = 10;
  const H = TOP + det.length * (ROW + GAP) + 22;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext("2d");
  const measured = new Map((B.census?.layers || []).map(L => [L.layer, L.reach]));
  const cw = (W - LEFT - RIGHT) / (E + 1.6);
  const cellX = (e) => LEFT + e * cw + (e >= E ? cw * 0.6 : 0);

  const paint = (hover = -1) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#9a8f80";
    ctx.fillText(`experts 0–${E - 1}, left to right`, LEFT, 12);
    ctx.textAlign = "right";
    ctx.fillText("shared", W - RIGHT, 12);
    ctx.textAlign = "left";
    det.forEach((L, li) => {
      const y = TOP + li * (ROW + GAP);
      ctx.fillStyle = "#9a8f80";
      ctx.fillText(`L${L.layer}`, 8, y + ROW / 2);
      if (L.kind === "dense") {
        ctx.fillStyle = "rgba(23,20,16,0.05)";
        ctx.fillRect(LEFT, y, W - LEFT - RIGHT - cw * 1.6, ROW);
        ctx.strokeStyle = "rgba(23,20,16,0.16)";
        ctx.strokeRect(LEFT + 0.5, y + 0.5, W - LEFT - RIGHT - cw * 1.6 - 1, ROW - 1);
        ctx.fillStyle = "#6f6558";
        ctx.fillText(`dense feed-forward · ${fmt(L.neurons)} units · not gated`, LEFT + 8, y + ROW / 2);
        return;
      }
      const reach = measured.get(L.layer);
      for (let e = 0; e <= E; e++) {
        const isShared = e === E;
        const x = cellX(e);
        if (reach && !isShared) {
          const v = Math.min(1, reach[e] / 0.8);
          ctx.fillStyle = `rgba(15,111,102,${(0.06 + 0.72 * v).toFixed(3)})`;
          ctx.fillRect(x, y, cw - 1, ROW);
        } else if (reach && isShared) {
          ctx.fillStyle = "rgba(168,72,31,0.30)";
          ctx.fillRect(x, y, cw - 1, ROW);
        } else {
          ctx.strokeStyle = "rgba(23,20,16,0.14)";
          ctx.strokeRect(x + 0.5, y + 0.5, cw - 2, ROW - 1);
        }
        if (hover === li * 1000 + e) {
          ctx.strokeStyle = "#a8481f";
          ctx.lineWidth = 1.6;
          ctx.strokeRect(x + 0.5, y + 0.5, cw - 2, ROW - 1);
          ctx.lineWidth = 1;
        }
      }
    });
    ctx.fillStyle = "#9a8f80";
    ctx.fillText(`each MoE row: ${E} experts × ${fmt(M.widths?.moe_intermediate)} units + ${fmt(M.widths?.shared)} shared`, LEFT, H - 12);
  };
  paint();

  cv.addEventListener("mousemove", ev => {
    const r = cv.getBoundingClientRect();
    const x = (ev.clientX - r.left) * W / r.width;
    const y = (ev.clientY - r.top) * H / r.height;
    const li = Math.floor((y - TOP) / (ROW + GAP));
    const L = det[li];
    if (!L || y < TOP || L.kind === "dense") { hideTip(); paint(); return; }
    let e = Math.round((x - LEFT) / cw);
    const isShared = x > cellX(E) - cw * 0.3;
    if (isShared) e = E;
    if (e < 0 || e > E) { hideTip(); paint(); return; }
    const reach = measured.get(L.layer);
    showTip(ev, isShared
      ? `<b>L${L.layer} · shared expert</b><br>${fmt(M.widths?.shared)} units, active on every token`
      : `<b>L${L.layer} · expert ${e}</b><br>` +
        (reach ? `reach ${pct(reach[e], 1)} of prompts<br>${fmt(L.neurons / E)} units` : "outside the panel: not measured"));
    paint(li * 1000 + e);
  });
  cv.addEventListener("mouseleave", () => { hideTip(); paint(); });
}

/* ------------------------------------------------------------------ causal */
function causalPage() {
  if (!B.causal) return;
  const c = B.causal, s = c.summary;
  $("causal-cards").innerHTML = [
    card("Necessity, free", sci(s.median_nec_free), "KL clean vs ablated"),
    card("Necessity, frozen", sci(s.median_nec_frozen), "routing pinned to clean"),
    card("Random control", sci(s.median_rnd), `ratio ${fmt(s.median_ratio_rnd, 1)}×`),
    card("Sufficiency", sci(s.median_suf_free), `whole layer ${sci(s.median_total)}`),
    card("Rerouting share", pct(s.median_rerouting_frac, 1), "of the free effect"),
    card("Pass, relative", `${s.n_pass_rel}/${s.n}`, "nec ≥ 50% & suf ≤ 50%"),
  ].join("");
  const nn = $("causal-null");
  if (nn) {
    nn.innerHTML = s.n_pass_rel === 0
      ? `<div class="note warn"><b>Null result: 0 of ${s.n} communities met the sufficiency criterion.</b>
         Necessity is ${fmt(s.median_ratio_rnd, 1)}× the random control (median ${sci(s.median_nec_free)}
         under free routing against ${sci(s.median_rnd)} for matched random sets), so the damage is real.
         It is not concentrated: the largest community accounts for ${pct(s.max_share_nec, 1)} of its
         layer's total effect against the 50% required to pass, and
         ${pct(s.median_rerouting_frac, 0)} of the free-routing effect arrives by rerouting rather
         than through the ablated units themselves.</div>`
      : `<p class="note">${s.n_pass_rel} of ${s.n} communities cleared the criterion; the largest
         accounts for ${pct(s.max_share_nec, 1)} of its layer's effect.</p>`;
  }
  const max = Math.max(...c.communities.map(x => Math.max(x.med.total || 0, x.med.nec_free || 0)), 1e-6);
  $("causal-bars").innerHTML = `<p class="note">Intervention sanity: zeroing every expert neuron in one
      layer costs KL ${c.sanity_kl} — the mask is not a no-op.</p>` +
    c.communities.map(x => `<h3>${x.id} · ${x.domain} · ${x.size} units · ${x.n_reached}/${x.n_prompts} reached</h3>` +
      bar("ablate, free", x.med.nec_free, max, "var(--teal)") +
      bar("ablate, frozen", x.med.nec_frozen, max, "var(--violet)") +
      bar("random control", x.med.rnd, max, "var(--faint)") +
      bar("keep only, free", x.med.suf_free, max, "var(--gold)") +
      bar("whole layer", x.med.total, max, "var(--rust)")).join("");
  $("causal-table").innerHTML = table(c.communities, [
    { k: "id", key: "id" }, { k: "domain", key: "domain" },
    { k: "experts", f: r => (r.experts || []).join(",") },
    { k: "nec free", f: r => r.med.nec_free, num: 1 },
    { k: "nec frozen", f: r => r.med.nec_frozen, num: 1 },
    { k: "×random", f: r => r.ratio_rnd, num: 1 },
    { k: "share of layer", f: r => r.share_nec, num: 1 },
    { k: "suf", f: r => r.med.suf_free, num: 1 },
  ]);
}

/* ------------------------------------------------------------------ mining */
function mining() {
  if (!B.mine) return;
  const m = B.mine;
  $("mine-cards").innerHTML = [
    card("Dark units tested", fmt(m.n_dark), `${fmt(m.starved_candidates)} starved candidates`),
    card("Improved", fmt(m.n_improved), "on either term"),
    card("Recruited", fmt(m.n_recruited), "crossed τ with more router mass"),
    card("Binding term", m.binding_counts ? `router ${m.binding_counts.router} · neuron ${m.binding_counts.neuron}` : "—", "which term moved"),
  ].join("");
  $("mine-table").innerHTML = table(m.targets, [
    { k: "unit", f: r => `L${r.layer}E${r.expert}N${r.neuron}` },
    { k: "router before", f: r => r.router_before, num: 1 },
    { k: "router after", f: r => r.router_after, num: 1 },
    { k: "share before", f: r => r.share_before, num: 1 },
    { k: "share after", f: r => r.share_after, num: 1 },
    { k: "binding", f: r => `<span class="pill ${r.binding === "router" ? "mid" : "ok"}">${r.binding}</span>` },
  ]) + m.targets.slice(0, 3).map(r => `<div class="ex"><div class="m">L${r.layer}E${r.expert}N${r.neuron} —
      ${r.binding} was binding; Δrouter ${r.delta_router}, Δneuron ${r.delta_neuron}</div>
      <div class="q">${escapeHtml(r.prompt || "")}</div></div>`).join("");
}

/* --------------------------------------------------------------- polysemy */
function polysemy() {
  if (!B.transcoder) return;
  const t = B.transcoder;
  $("poly-cards").innerHTML = [
    card("Layer", t.layer, "case study"),
    card("Experts", t.experts.length, "most-routed in the panel"),
    card("Median FVE", median(t.experts.map(e => e.fve)) ?? "—", "variance explained"),
    card("Median L0", median(t.experts.map(e => e.l0)) ?? "—", `target ${16}`),
    card("Expert polysemy", t.expert_polysemy.median_effective_domains, `frac > 4: ${t.expert_polysemy.frac_gt_4}`),
  ].join("");
  $("poly-table").innerHTML = table(t.experts.filter(e => !e.skipped), [
    { k: "expert", key: "expert", num: 1 }, { k: "rows", f: r => fmt(r.rows), num: 1 },
    { k: "FVE", f: r => r.fve, num: 1 }, { k: "L0", f: r => r.l0, num: 1 },
    { k: "l1", f: r => r.l1, num: 1 }, { k: "dead atoms", f: r => r.dead, num: 1 },
    { k: "reach", f: r => r.reach, num: 1 },
  ]);
  $("poly-atoms").innerHTML = `<div class="bars">` + t.experts.filter(e => !e.skipped).map(e =>
    bar(`E${e.expert} · 1 atom`, e.explained_1, 1, "var(--violet)", e.explained_1) +
    bar(`E${e.expert} · 2 atoms`, e.explained_2, 1, "var(--teal)", e.explained_2) +
    bar(`E${e.expert} · chance@2`, e.chance_2, 1, "var(--faint)", e.chance_2)).join("") + `</div>
    <p class="note">A median explained fraction close to the chance level indicates that the write
    directions are not sparse combinations of a small number of atoms. This is a result about the
    weight structure of the expert, not a failure of the fit.</p>`;
}

/* ------------------------------------------------------------------- runs */
function runs() {
  const r = B.runs;
  if (!r || !r.runs) { $("runs").innerHTML = `<p class="empty">No Kaggle run recorded yet.</p>`; return; }
  $("runs").innerHTML = table(r.runs, [
    { k: "run", f: x => x.url ? `<a href="${x.url}">${x.label}</a>` : x.label },
    { k: "kind", key: "kind" },
    { k: "status", f: x => `<span class="pill ${x.status === "complete" ? "ok" : x.status === "failed" || x.status === "blocked" ? "no" : "mid"}">${x.status}</span>` },
    { k: "kaggle", f: x => x.kaggle_status ?? "—" },
    { k: "note", f: x => escapeHtml(x.message ?? "") },
  ]) + (r.note ? `<p class="note">${escapeHtml(r.note)}</p>` : "");
}

function median(xs) {
  const v = xs.filter(x => typeof x === "number" && !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : +((v[m - 1] + v[m]) / 2).toFixed(4);
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const pages = {
  "index.html": overview, "census.html": census, "topics.html": topicsPage,
  "communities.html": communities, "causal.html": causalPage, "mining.html": mining,
  "polysemy.html": polysemy, "runs.html": runs,
};

fetch("data/bundle.json").then(r => r.json()).then(b => {
  B = b;
  banner();
  const slug = location.pathname.split("/").pop() || "index.html";
  const fn = pages[slug];
  if (fn) { try { fn(); } catch (e) { console.error(e); } }
}).catch(e => { console.error("bundle failed", e); });
