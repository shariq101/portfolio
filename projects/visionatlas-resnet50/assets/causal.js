/* Causal sandbox: bypass accounting and pair ablations. */
(async () => {
  const [r1, r4] = await Promise.all([A.json("data/r1.json"), A.json("data/r4.json")]);
  const units = r1.units, pairs = r4.pairs;
  const n = units.length;
  const resolved = units.filter(u => u.bypass_ratio != null);
  const sus = units.filter(u => u.suspect);
  document.querySelector("#r1n").textContent = `${A.fmt(n)} units`;
  document.querySelector("#r1stats").innerHTML = `
    <div><div class="k">resolvable ratios</div><div class="v">${A.fmt(resolved.length)}</div></div>
    <div><div class="k">suspects &lt; 0.5</div><div class="v">${A.fmt(sus.length)}</div></div>
    <div><div class="k">median ratio</div><div class="v">${resolved.length ? A.fmt([...resolved].sort((a,b)=>a.bypass_ratio-b.bypass_ratio)[Math.floor(resolved.length/2)].bypass_ratio, 2) : "—"}</div></div>
    <div><div class="k">pairs</div><div class="v">${A.fmt(pairs.length)}</div></div>`;
  document.querySelector("#r1note").textContent =
    "A ratio is emitted only when the block-effect CI excludes zero and the branch effect is positive. " +
    "Everything else is a protocol null, not a measured zero.";

  A.scatter(document.querySelector("#scatter"), units.map(u => ({
    x: u.effect_block, y: u.bypass_ratio ?? 0,
    c: u.suspect ? "#ff7a59" : "#6ee7b7", r: u.suspect ? 4 : 2.6,
    o: u.bypass_ratio == null ? .18 : .8,
    tip: `${u.unit} · block ${A.fmt(u.effect_block, 3)} · branch ${A.fmt(u.effect_branch, 3)} · ratio ${u.bypass_ratio == null ? "null" : A.fmt(u.bypass_ratio, 2)}`,
  })), {W: 720, H: 340, xLabel: "full-block margin drop", yLabel: "branch / block",
       refLine: .5, yMin: -.05, yMax: 2.2});

  const sel = document.querySelector("#unit");
  units.forEach(u => { const o = document.createElement("option"); o.value = u.unit; o.textContent = u.unit; sel.appendChild(o); });
  const bar = (lab, v, color) => {
    const w = Math.min(100, Math.abs(v) / .8 * 100);
    return `<div style="margin:9px 0"><div class="mini" style="display:flex;justify-content:space-between">
      <span>${lab}</span><span class="ink">${A.fmt(v, 4)}</span></div>
      <div style="position:relative;height:7px;background:#171b21;margin-top:4px">
      <i style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:#2c323c"></i>
      <i style="position:absolute;top:0;bottom:0;background:${color};left:${v >= 0 ? 50 : 50 - w / 2}%;width:${w / 2}%"></i>
      </div></div>`;
  };
  function render(k) {
    const u = units.find(x => x.unit === k);
    if (!u) return;
    document.querySelector("#ratio").textContent =
      u.bypass_ratio == null ? "ratio null — see reason" : `ratio ${A.fmt(u.bypass_ratio, 2)} [${A.fmt(u.ratio_ci?.[0], 2)}, ${A.fmt(u.ratio_ci?.[1], 2)}]`;
    const modes = document.querySelector("#modes");
    modes.innerHTML = bar("full block", u.effect_block, "#d9ff4b") +
      bar("branch only", u.effect_branch, "#6ee7b7") +
      bar("identity mean", u.effect_identity, "#7cc4ff") +
      bar("joint", u.effect_joint, "#a78bfa") +
      `<div class="note" style="margin-top:14px"><b>Why this ratio is ${u.bypass_ratio == null ? "null" : "emitted"}.</b>
      ${A.esc(u.ratio_reason || "block CI excludes zero and branch effect is positive")}.
      Interaction (pair − singles): ${A.fmt(u.interaction, 4)}.</div>`;
  }
  sel.addEventListener("change", e => render(e.target.value));
  if (units.length) render(units[0].unit);

  document.querySelector("#pairs").innerHTML = pairs.map(p => `<tr>
    <td>${A.esc(p.a)} × ${A.esc(p.b)}</td><td class="muted">${A.esc(p.where)}</td>
    <td class="num ${p.rescue != null && p.rescue > .8 ? "mint" : ""}">${A.fmt(p.rescue, 2)}</td>
    <td class="num">${A.fmt(p.interaction, 3)}</td></tr>`).join("") ||
    '<tr><td colspan="4" class="muted">no pairs passed the correlation window</td></tr>';
})();
