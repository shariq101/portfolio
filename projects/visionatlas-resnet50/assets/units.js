/* Unit browser: 15,168 channels, exact census joined in. */
(async () => {
  const units = await A.jsonl("data/units.jsonl");
  const stim = await A.json("data/stimuli.json");
  const spatial = await A.json("data/spatial.json");
  const sur = await A.json("data/surrogate.json").catch(() => ({}));
  window.__spatial = spatial;
  const blocks = [...new Set(units.map(u => u.b))];
  const $ = s => document.querySelector(s);
  const bsel = $("#block");
  blocks.forEach(b => { const o = document.createElement("option"); o.textContent = b; bsel.appendChild(o); });

  let rows = units, page = 0, per = 100;
  let onlyMeasured = false, onlySuspects = false;
  const state = {q: "", block: "", stage: "", sort: "sur"};

  const measured = u => !!(u.abl && u.abl.whole_map);
  const suspects = u => !!(u.r1 && u.r1.suspect);
  const flags = u => {
    const f = [];
    if (suspects(u)) f.push('<span class="chip no" style="padding:2px 5px">bypass</span>');
    if (u.r3 && u.r3.flags && u.r3.flags.length)
      u.r3.flags.forEach(x => f.push(`<span class="chip weak" style="padding:2px 5px">${A.esc(x)}</span>`));
    return f.join(" ");
  };
  const sorters = {
    sur: (a, b) => (b.sur ?? -1e9) - (a.sur ?? -1e9),
    act: (a, b) => b.act - a.act,
    ent: (a, b) => b.ent - a.ent,
    border: (a, b) => b.border - a.border,
    bypass: (a, b) => (a.r1?.bypass_ratio ?? 1e9) - (b.r1?.bypass_ratio ?? 1e9),
    u: (a, b) => a.u.localeCompare(b.u, undefined, {numeric: true}),
  };

  function apply() {
    const q = state.q.toLowerCase();
    rows = units.filter(u => {
      if (state.block && u.b !== state.block) return false;
      if (state.stage !== "" && String(u.s) !== state.stage) return false;
      if (onlyMeasured && !measured(u)) return false;
      if (onlySuspects && !suspects(u)) return false;
      if (q && !(u.u + " " + (u.label || "") + " " + (u.concept || "")).toLowerCase().includes(q)) return false;
      return true;
    }).sort(sorters[state.sort]);
    page = 0; render();
  }

  function render() {
    const total = rows.length, pages = Math.max(1, Math.ceil(total / per));
    page = Math.min(page, pages - 1);
    const slice = rows.slice(page * per, page * per + per);
    $("#rows").innerHTML = slice.map(u => {
      const ex = u.abl?.whole_map;
      return `<tr data-u="${A.esc(u.u)}" style="cursor:pointer">
<td class="ink">${A.esc(u.u)}</td><td class="num">${u.s}</td><td class="num">${u.grid}×${u.grid}</td>
<td class="num">${A.pct(u.act)}</td><td class="num">${A.fmt(u.ent, 2)}</td>
<td class="num ${(u.r3?.border_excess ?? -1) > .25 ? "coral" : ""}">${A.fmt(u.border, 2)}</td>
<td class="num">${ex ? A.fmt(ex.e, 4) : '<span class="muted">—</span>'}</td>
<td class="num">${u.sur != null ? A.fmt(u.sur, 4) : "—"}</td>
<td class="num">${u.r1?.bypass_ratio != null ? A.fmt(u.r1.bypass_ratio, 2) : "—"}</td>
<td class="muted" style="max-width:180px;overflow:hidden;text-overflow:ellipsis">${A.esc(u.concept || u.label || "")}</td>
<td>${flags(u)}</td></tr>`;
    }).join("");
    const rho = $("#count").dataset.rho;
    $("#count").textContent = `${A.fmt(total)} units · ${A.fmt(units.filter(measured).length)} exact`
      + (rho ? ` · surrogate ρ ${rho}` : "");
    $("#pageinfo").textContent = `page ${page + 1} / ${pages}`;
    document.querySelectorAll("#rows tr").forEach(tr =>
      tr.addEventListener("click", () => open(tr.dataset.u)));
  }

  function open(uid) {
    const u = units.find(x => x.u === uid);
    if (!u) return;
    const s = stim[u.u] || [];
    const whole = u.abl?.whole_map, patch = u.abl?.argmax_patch, mean = u.abl?.mean_ablate;
    const modeRow = (k, v, lab) => v ? `<div style="margin:10px 0">
      <div class="mini" style="display:flex;justify-content:space-between"><span>${lab}</span>
      <span class="ink">${A.fmt(v.e, 4)} <span class="muted">[${A.fmt(v.ci[0], 4)}, ${A.fmt(v.ci[1], 4)}]</span></span></div>
      <div class="barcell" style="margin-top:5px"><i style="width:${Math.min(100, Math.abs(v.e) / .6 * 100)}%;background:${v.e > 0 ? "var(--acid)" : "var(--coral)"}"></i></div></div>` : "";
    const r1 = u.r1;
    const ratio = r1?.bypass_ratio;
    const r3 = u.r3;
    $("#sheet").innerHTML = `
      <span class="close" id="x">close ✕</span>
      <div class="kicker" style="margin-bottom:14px">unit record</div>
      <h2>${A.esc(u.u)}</h2>
      <div class="mono tiny muted">${u.b} · channel ${u.c} · stage ${u.s} · ${u.grid}×${u.grid} · stride ${u.stride}</div>
      ${s.length ? `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:22px 0">
        ${s.slice(0, 4).map(x => `<figure><img src="assets/${x.path}" style="width:100%;display:block;border:1px solid var(--line)">
        <figcaption class="tiny">${x.side} · act ${A.fmt(x.act, 1)} · cell ${x.row},${x.col}</figcaption></figure>`).join("")}</div>`
        : `<p class="note" style="margin:22px 0">No saved stimulus crops for this unit; it was outside the
           ${A.fmt(Object.keys(stim).length)}-unit top-k sample. Stimulus inheritance is shown where measured.</p>`}
      <div class="kv">
        <div><div class="k">mean</div><div class="v">${A.fmt(u.mean, 3)}</div></div>
        <div><div class="k">active frac</div><div class="v">${A.pct(u.act, 1)}</div></div>
        <div><div class="k">entropy</div><div class="v">${A.fmt(u.ent, 2)}</div></div>
        <div><div class="k">border mass</div><div class="v">${A.fmt(u.border, 3)}</div></div>
        <div><div class="k">branch corr</div><div class="v">${A.fmt(u.brcorr, 3)}</div></div>
        <div><div class="k">surrogate</div><div class="v">${u.sur != null ? A.fmt(u.sur, 4) : "—"}</div></div>
        <div><div class="k">exact drop</div><div class="v">${whole ? A.fmt(whole.e, 4) : "not sampled"}</div></div>
        <div><div class="k">bypass ratio</div><div class="v">${ratio != null ? A.fmt(ratio, 2) : "—"}</div></div>
      </div>
      <div class="two">
        <div><div class="mini" style="margin-bottom:10px">ablation modes (margin drop)</div>
          ${modeRow(0, whole, "whole block")}${modeRow(0, patch, "argmax patch")}${modeRow(0, mean, "mean ablate")}
          <p class="tiny muted">${whole ? `n = ${whole.n} images · z = ${A.fmt(whole.z, 2)}` : "Unit outside the exact census. The surrogate ranks it; it is not a measurement."}</p>
          ${r1 ? `<div class="mini" style="margin-top:14px">four-point record</div>
          <table style="margin-top:6px"><tbody>
          <tr><td class="muted">block</td><td class="num">${A.fmt(r1.effect_block, 4)}</td></tr>
          <tr><td class="muted">branch</td><td class="num">${A.fmt(r1.effect_branch, 4)}</td></tr>
          <tr><td class="muted">identity</td><td class="num">${A.fmt(r1.effect_identity, 4)}</td></tr>
          <tr><td class="muted">joint</td><td class="num">${A.fmt(r1.effect_joint, 4)}</td></tr>
          <tr><td class="muted">interaction</td><td class="num">${A.fmt(r1.interaction, 4)}</td></tr></tbody></table>
          <p class="tiny muted">${r1.ratio_reason ? A.esc(r1.ratio_reason) : ""}</p>` : ""}
        </div>
        <div><div class="mini" style="margin-bottom:10px">spatial + concept</div>
          <div id="dens"></div>
          <p class="tiny muted" style="margin-top:8px">8×8 corpus density. ${u.concept ? `Top concept <b class="ink">${A.esc(u.concept)}</b> (${A.esc(u.concept_metric || "score")} ${A.fmt(u.concept_score, 2)}).` : "No concept above the reporting floor."}</p>
          ${r3 ? `<p class="tiny muted" style="margin-top:10px">R3: crop Jaccard ${A.fmt(r3.crop_jaccard, 2)} · alias z ${A.fmt(r3.alias_z, 2)} · ring share ${A.fmt(r3.ring_share, 2)}</p>` : ""}
          ${u.redundancy ? `<p class="tiny muted">Redundancy profile: <b class="ink">${A.esc(u.redundancy)}</b></p>` : ""}
        </div>
      </div>`;
    $("#drawer").classList.add("open");
    $("#x").onclick = () => $("#drawer").classList.remove("open");
    const d = window.__spatial?.[u.u];
    if (d) A.heat($("#dens"), d, {cell: 11});
    else $("#dens").innerHTML = '<span class="tiny muted">density not exported</span>';
  }

  const rhos = Object.values(sur.calibration || {}).map(v => v && v.spearman).filter(v => v != null);
  if (rhos.length) {
    const m = rhos.reduce((a, b) => a + b, 0) / rhos.length;
    $("#count").dataset.rho = A.fmt(m, 2);
  }
  $("#q").addEventListener("input", e => { state.q = e.target.value; apply(); });
  bsel.addEventListener("change", e => { state.block = e.target.value; apply(); });
  $("#stage").addEventListener("change", e => { state.stage = e.target.value; apply(); });
  $("#sort").addEventListener("change", e => { state.sort = e.target.value; apply(); });
  $("#measured").addEventListener("click", e => { onlyMeasured = !onlyMeasured; e.target.classList.toggle("on", onlyMeasured); apply(); });
  $("#suspects").addEventListener("click", e => { onlySuspects = !onlySuspects; e.target.classList.toggle("on", onlySuspects); apply(); });
  $("#prev").onclick = () => { if (page > 0) { page--; render(); } };
  $("#next").onclick = () => { if ((page + 1) * per < rows.length) { page++; render(); } };
  document.addEventListener("keydown", e => { if (e.key === "Escape") $("#drawer").classList.remove("open"); });
  apply();
})();
