(async () => {
  const { fmt } = VA;
  const host = document.getElementById("p-e13");
  if (!host) return;
  const pct = v => (100 * v).toFixed(1) + "%";
  let d;
  try { d = await VA.data("./data/scenes.json"); }
  catch (e) {
    host.innerHTML = `<div class="note">scenes.json is missing — run <code>scripts/run_scenes.py</code>.</div>`;
    return;
  }
  const P = d.protocol, L = d.layers, order = d.layer_order;
  const chance = 1 / P.n_categories;
  const bestLayer = order.reduce((a, l) => L[l].probe.acc > L[a].probe.acc ? l : a, order[0]);
  const bestUnit = order.reduce((a, l) => L[l].per_unit.best.auc > L[a].per_unit.best.auc ? l : a, order[0]);

  const bars = VA.barChart(640, 200, order.map(l => ({
    label: l, value: L[l].probe.acc, color: l === bestLayer ? "#1b6165" : "#8fb6b8"
  })), { ymax: 1, b: 36, yfmt: v => (100 * v).toFixed(0) + "%" });

  host.innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="v">${fmt.n(P.n_images)}</div><div class="l">scene images, ${P.n_categories} classes</div></div>
      <div class="kpi"><div class="v">${pct(L[bestLayer].probe.acc)}</div><div class="l">best probe accuracy (${bestLayer})</div></div>
      <div class="kpi"><div class="v">${pct(L[bestLayer].probe.macro_auc)}</div><div class="l">best macro AUC (${bestLayer})</div></div>
      <div class="kpi"><div class="v">${L[bestUnit].per_unit.best.auc.toFixed(2)}</div><div class="l">best single unit AUC</div></div>
    </div>

    <h3>E13 · the missing scenes domain</h3>
    <p class="small muted" style="max-width:820px">
      The 5,220-image census has no scenes domain, and E6 found no conv map that localises any of Broden's 468
      scene concepts at IoU ≥ 0.04. This pass supplies the missing domain directly: a balanced sample of
      ${fmt.n(P.n_images)} single-scene ADE20K images across ${P.n_categories} categories
      (${d.categories.map(c => c.name.replace("-s", "")).join(", ")}), using the same image-max pooled
      features as the unit cards. A standardised multinomial logistic probe is fit on ${fmt.n(P.n_train)}
      images and scored on ${fmt.n(P.n_test)} held-out images; chance is ${pct(chance)}, and a raw
      32×32 pixel probe reaches ${pct(d.pixel_baseline.acc)} for comparison.
    </p>

    <div class="tablewrap mt2"><table>
      <thead><tr><th>layer</th><th class="num">probe acc</th><th class="num">macro AUC</th>
      <th class="num">units AUC ≥ 0.75</th><th class="num">best unit</th><th class="num">best AUC</th></tr></thead>
      <tbody>
      ${order.map(l => {
        const r = L[l], pu = r.per_unit;
        return `<tr><td>${l}</td><td class="num">${pct(r.probe.acc)}</td>
          <td class="num">${r.probe.macro_auc.toFixed(3)}</td>
          <td class="num">${fmt.n(pu.n_ge_075)} / ${fmt.n(r.n_units)}</td>
          <td class="num mono">${fmt.id(pu.best.unit)}</td>
          <td class="num">${pu.best.auc.toFixed(3)}</td></tr>`;
      }).join("")}
      </tbody></table></div>

    <div class="mt3" id="e13bars"></div>
    <p class="tiny muted">Probe accuracy by layer. Chance ${pct(chance)}; best layer ${bestLayer}.</p>

    <div class="note mt2">
      <b>Scene identity is available without being localised.</b> The probe rises from ${pct(L.conv1.probe.acc)}
      at conv1 to ${pct(L.fc6.probe.acc)} at fc6, then eases to ${pct(L.fc7.probe.acc)} at fc7, while no single
            conv channel localises a scene concept in E6. Across conv layers the per-unit scene AUC and the unit's best
      E6 scene IoU are at most weakly correlated (|ρ| ≤ 0.23). The two results are compatible: a scene category is a
      global composition of objects and layout, so a distributed code can decode it even when no channel's
      top-0.5% mask matches a scene mask. This is an
      availability result, not a causal one — no unit is shown to be necessary for the probe's decision. The
      fc6 label-shuffle control lands at ${pct(L.fc6.probe.shuffled_label_acc)}, confirming the probe is reading
      the labels rather than memorising the split. The 32×32 raw-pixel baseline is ${pct(d.pixel_baseline.acc)}
      (macro AUC ${d.pixel_baseline.macro_auc.toFixed(3)}), so the deep features are adding scene information
      beyond colour and coarse layout — conv1 (${pct(L.conv1.probe.acc)}) is barely above that baseline.
      The per-unit statistic is the maximum over eight one-vs-rest AUCs, so it is calibrated against 50
      label permutations: no permuted unit reaches 0.75 in any layer, and the null p95 is 0.58–0.61.
    </div>
    <p class="tiny muted mt2">${fmt.n(P.n_images)} images · ${fmt.n(P.n_train)} train / ${fmt.n(P.n_test)} test ·
      features image-max pooled · probe logistic regression C=1 · E6 comparison max scene IoU per layer:
      ${order.filter(l => L[l].scene_iou_max != null).map(l => `${l} ${L[l].scene_iou_max.toFixed(3)}`).join(" · ")}.</p>
  `;
  document.getElementById("e13bars").appendChild(bars);
})();
