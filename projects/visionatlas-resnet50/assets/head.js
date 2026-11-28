/* Classifier head: 1,000 fc units. */
(async () => {
  const data = await A.json("data/r5.json");
  const units = data.units, roles = data.roles || {}, cuts = data.role_cuts || {};
  const $ = s => document.querySelector(s);
  $("#hn").textContent = `${A.fmt(units.length)} units · ${A.fmt(Object.keys(roles).length)} roles`;
  const roleNames = ["template", "mixture", "global_context", "subtractive"];

  A.scatter($("#headscatter"), units.map(u => ({
    x: Math.max(u.pr, 1e-3), y: u.clarity, c: A.roleColor(u.role), r: 2.6,
    tip: `${u.unit} · ${u.role} · PR ${A.fmt(u.pr, 2)} · clarity ${A.fmt(u.clarity, 3)} · mix ${A.fmt(u.mix_entropy, 2)}`,
  })), {W: 700, H: 350, xLabel: "input-profile PR (log)", yLabel: "class clarity", xLog: true});

  A.hbar($("#roles"), roleNames.map(r => ({k: r.replace("_", " "), v: roles[r] ?? 0, c: A.roleColor(r)})),
    {labelW: 110, W: 360, rowH: 26, fmt: v => A.fmt(v)});

  $("#sp").textContent = data.spearman_pr_clarity?.rho != null
    ? `ρ ${A.fmt(data.spearman_pr_clarity.rho, 3)} · p ${A.fmt(data.spearman_pr_clarity.p, 3)}` : "—";
  $("#nv").textContent = `${A.fmt((data.validation || []).length)} units`;

  $("#valid").innerHTML = (data.validation || []).map(v => `<tr>
    <td>${A.esc(v.unit)}</td><td class="muted">${A.esc(v.role)}</td>
    <td class="num">${A.fmt(v.effect_head, 3)}</td><td class="num">${A.fmt(v.effect_profile, 3)}</td>
    <td class="num ink">${A.fmt(v.write_share, 2)}</td></tr>`).join("");

  const top = [...units].filter(u => u.role === "mixture")
    .sort((a, b) => (b.mix_entropy ?? 0) - (a.mix_entropy ?? 0)).slice(0, 8);
  $("#mixtures").innerHTML = top.map(u => `<div style="margin:8px 0;display:flex;gap:10px;align-items:center">
    <span class="mono tiny ink" style="width:62px">${A.esc(u.unit)}</span>
    <div style="flex:1"><div class="barcell"><i style="width:${Math.min(100, (u.mix_entropy || 0) * 55)}%"></i></div></div>
    <span class="mono tiny muted">${A.fmt(u.mix_entropy, 2)}</span></div>`).join("") ||
    '<p class="tiny muted">No mixture rows at these cuts.</p>';

  let shown = units;
  function rows() {
    $("#rows").innerHTML = shown.slice(0, 400).map(u => `<tr>
      <td class="ink">${A.esc(u.unit)}</td><td class="muted">${A.esc(u.role)}</td>
      <td class="num">${A.fmt(u.pr, 2)}</td><td class="num">${A.fmt(u.clarity, 3)}</td>
      <td class="num">${A.fmt(u.mix_entropy, 2)}</td><td class="num">${A.fmt(u.neg_mass, 2)}</td>
      <td class="num">${A.fmt(u.top32, 3)}</td>
      <td class="muted">${(u.peak_classes || []).slice(0, 3).join(", ")}</td></tr>`).join("");
    $("#count").textContent = `${A.fmt(shown.length)} rows` + (shown.length > 400 ? " · first 400 shown" : "");
  }
  $("#q").addEventListener("input", e => {
    const q = e.target.value.toLowerCase();
    shown = units.filter(u => !q || String(u.channel).includes(q) || u.unit.includes(q));
    rows();
  });
  $("#role").addEventListener("change", e => {
    shown = units.filter(u => !e.target.value || u.role === e.target.value); rows();
  });
  rows();
})();
