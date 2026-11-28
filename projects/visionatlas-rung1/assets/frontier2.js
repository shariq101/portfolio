(async () => {
  const { fmt } = VA;
  const host = document.getElementById("p-e10");
  if (!host) return;
  const pct = v => (100 * v).toFixed(1) + "%";
  let d;
  try { d = await VA.data("./data/frontier2.json"); }
  catch (e) {
    host.innerHTML = `<div class="note">frontier2.json is missing — run <code>scripts/run_frontier2.py --part all</code>.</div>`;
    return;
  }
  const e10 = d.e10, e11 = d.e11;
  const s = e10.summary.overall;
  const st = e11.stats;
  const layers = ["conv1", "conv2", "conv3", "conv4", "conv5"];

  host.innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="v">${pct(s.monotone_whole)}</div><div class="l">monotone, whole map</div></div>
      <div class="kpi"><div class="v">${pct(s.monotone_single)}</div><div class="l">monotone, single location</div></div>
      <div class="kpi"><div class="v">${st.mean_jaccard.observed.toFixed(2)}</div><div class="l">family Jaccard (null ${st.mean_jaccard.null_mean.toFixed(2)})</div></div>
      <div class="kpi"><div class="v">${pct(st.frac_ge6.observed)}</div><div class="l">units clearing 6+ families</div></div>
    </div>

    <h3>E10 · is the dose instrument weak, or are the units?</h3>
    <p class="small muted" style="max-width:820px">The rung-1 sweep raised a unit's gain at one spatial location and found 2/48 monotone curves, which was recorded as a weak instrument. This pass repeats it on the whole channel map and at the single location, on the same ${fmt.n(s.n)} units, images and gains. A monotone curve is |Spearman(gain, Δ true-class logit)| &gt; 0.8; a direction-consistent curve also has the sign the census effect predicts.</p>
    <div class="tablewrap mt2"><table><thead><tr><th>layer</th><th class="num">units</th><th class="num">monotone whole</th><th class="num">monotone single</th><th class="num">direction whole</th><th class="num">median |ρ| whole</th><th class="num">median |ρ| single</th></tr></thead><tbody>
      ${layers.map(l => {
        const r = e10.summary[l]; if (!r) return "";
        return `<tr><td>${l}</td><td class="num">${r.n}</td><td class="num">${pct(r.monotone_whole)}</td><td class="num">${pct(r.monotone_single)}</td><td class="num">${pct(r.direction_whole)}</td><td class="num">${r.median_abs_rho_whole.toFixed(2)}</td><td class="num">${r.median_abs_rho_single.toFixed(2)}</td></tr>`;
      }).join("")}
      <tr><td><b>all</b></td><td class="num">${s.n}</td><td class="num"><b>${pct(s.monotone_whole)}</b></td><td class="num">${pct(s.monotone_single)}</td><td class="num">${pct(s.direction_whole)}</td><td class="num">${s.median_abs_rho_whole.toFixed(2)}</td><td class="num">${s.median_abs_rho_single.toFixed(2)}</td></tr>
    </tbody></table></div>

    <h3 class="mt3">E11 · are the nine probe families independent tests?</h3>
    <p class="small muted" style="max-width:820px">Each family's significant set is permuted independently ${fmt.n(e11.protocol.n_perm)} times, preserving its marginal pass rate, to get the null co-pass structure. Observed co-passing is far above that null, and so is the number of units that pass nothing — the units clump at both ends rather than spreading across families.</p>
    <div class="tablewrap mt2"><table><thead><tr><th>statistic</th><th class="num">observed</th><th class="num">null mean</th><th class="num">z</th><th class="num">p (perm)</th></tr></thead><tbody>
      ${Object.entries(st).map(([k, v]) => `<tr><td>${k.replace(/_/g, " ")}</td><td class="num">${v.observed.toFixed(4)}</td><td class="num">${v.null_mean.toFixed(4)}</td><td class="num">${v.z == null ? "—" : v.z.toFixed(1)}</td><td class="num">${v.p_perm.toFixed(4)}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="note mt2"><b>Read this before quoting a "significant" fraction.</b> The nine families are not nine independent properties: a unit that separates labels at all tends to separate most of them, and a unit that fails tends to fail all of them. The 87.4% headline counts any single pass, so it overstates how many units carry family-specific evidence.</div>
    <h3 class="mt3">E12 · do face-selective units write face evidence?</h3>
    <p class="small muted" style="max-width:820px">The census ablated ImageNet images only, so a face unit had nothing to write and "none pass a causal test" was guaranteed. This pass repeats the test on held-out faces with matched controls. Readout is the drop in the model's max logit when the unit is zeroed.</p>
    <div class="tablewrap mt2"><table><thead><tr><th>layer</th><th class="num">claims</th><th class="num">Δface face units</th><th class="num">Δface controls</th><th class="num">Δdiff</th><th class="num">top-1 flips</th><th class="num">MW p</th></tr></thead><tbody>
      ${["fc6", "fc7"].map(l => {
        const v = d.e12 && d.e12.layers && d.e12.layers[l]; if (!v) return "";
        const f = v.summary.face, c = v.summary.control;
        return `<tr><td>${l}</td><td class="num">${v.n_claims}</td><td class="num">${f.delta_face.toFixed(3)}</td><td class="num">${c.delta_face.toFixed(3)}</td><td class="num">${f.delta_diff.toFixed(3)}</td><td class="num">${pct(f.flip_face)}</td><td class="num">${v.mannwhitney_p == null ? "—" : (v.mannwhitney_p < 0.001 ? "< 0.001" : v.mannwhitney_p.toFixed(3))}</td></tr>`;
      }).join("")}
    </tbody></table></div>
    <div class="note mt2"><b>Both layers write, but fc6 only a sliver.</b> Across all 615 face claims, fc7 units lower face confidence by 0.036 logits on average (22.9% above 0.05, 4.6% top-1 flips) and fc6 by 0.013 (3.1% above 0.05), against 0.0003 for matched controls. The median effect is about 0.01 logits, so write-access is concentrated in a minority of claims rather than spread across them all. An earlier top-15 sample overstated fc7 and under-powered fc6.</div>
    <p class="tiny muted mt2">E10 ${fmt.n(s.n)} units · ${e10.protocol.n_pos} positive / ${e10.protocol.n_neg} negative images per unit · gains ${e10.protocol.gains.join(", ")} · E11 ${fmt.n(e11.protocol.n_units)} units, ${e11.protocol.n_perm} permutations · E12 ${d.e12.protocol.n_face_images} face / ${d.e12.protocol.n_nonface_images} non-face held-out images.</p>
  `;
})();
