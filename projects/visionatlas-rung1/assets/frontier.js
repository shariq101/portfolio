(async () => {
  VA.activeNav();
  const {fmt,lineChart,barChart,stackedBars,mount,svg,node} = VA;
  const esc = s=>String(s??"").replace(/[&<>"]/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[x]));
  const f = await VA.data("./data/frontier.json");
  const units = await VA.data("./data/units_ext.json").catch(()=>[]);
  const LAYERS=["conv1","conv2","conv3","conv4","conv5","fc6","fc7","fc8"];
  const CONV=LAYERS.slice(0,5);
  document.getElementById("gen").textContent = "generated "+(f.generated||"")+" · E4f "+f.summary.erf_units+
    " ERFs · E6 "+f.summary.dissection_units+" maps · E8 "+f.summary.am_units+" AM units · "+f.summary.a4b_pairs+" partner pairs";
  document.querySelectorAll("#tabs button").forEach(b=>b.onclick=()=>{
    document.querySelectorAll("#tabs button").forEach(x=>x.classList.toggle("on",x===b));
    document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("on",p.id==="p-"+b.dataset.t));
  });
  if(location.hash){ const t=location.hash.slice(1); const b=document.querySelector(`#tabs [data-t="${t}"]`); if(b) b.click(); }

  // ---------------- E4f ----------------
  const e4=f.e4, el4=e4.layers;
  const spread=CONV.map(l=>el4[l]?.spread_x_mean??null);
  const r=CONV.map(l=>el4[l]?.lattice_phase_resultant??null);
  const thumbs=units.filter(u=>CONV.includes(u.layer)&&u.erf_thumb).slice(0,0);
  // stratified 15 thumbnails: 3 per conv layer, highest spread
  const picks=CONV.flatMap(l=>units.filter(u=>u.layer===l&&u.erf_thumb).sort((a,b)=>(b.erf?.sx||0)-(a.erf?.sx||0)).slice(0,3));
  document.getElementById("p-e4").innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="v">${fmt.n(f.summary.erf_units)}</div><div class="l">conv maps measured</div></div>
      <div class="kpi"><div class="v">${fmt.f(el4.conv1?.spread_x_mean,2)} px</div><div class="l">conv1 ERF spread</div></div>
      <div class="kpi"><div class="v">${fmt.f(el4.conv5?.spread_x_mean,2)} px</div><div class="l">conv5 ERF spread</div></div>
      <div class="kpi"><div class="v">${fmt.f(el4.conv1?.lattice_phase_resultant,3)} → ${fmt.f(el4.conv5?.lattice_phase_resultant,3)}</div><div class="l">stride-4 phase lock</div></div>
    </div>
    <div class="grid g2" style="gap:26px">
      <div><h3>Field size grows with depth</h3><div id="erf-spread" class="mt1"></div><div class="tiny muted">mean 90%-energy spread in input pixels</div></div>
      <div><h3>The stride-4 lock fades</h3><div id="erf-r" class="mt1"></div><div class="tiny muted">resultant of ERF centroid phase mod 4</div></div>
    </div>
    <div class="tablewrap mt2"><table><thead><tr><th>layer</th><th class="num">units</th><th class="num">spread x</th><th class="num">spread y</th><th class="num">lattice R</th><th>phase histogram (0/1/2/3)</th></tr></thead><tbody>
      ${CONV.map(l=>{const v=el4[l]||{};return `<tr><td>${l}</td><td class="num">${v.n_units??"—"}</td><td class="num">${fmt.f(v.spread_x_mean,2)}</td><td class="num">${fmt.f(v.spread_y_mean,2)}</td><td class="num">${fmt.f(v.lattice_phase_resultant,3)}</td><td class="mono tiny">${(v.phase_hist||[]).join(" · ")}</td></tr>`;}).join("")}
    </tbody></table></div>
    <div class="note mt2"><b>What changed.</b> The published pass measured 16 units per layer (and all 256 stem units in A3). This pass measures all 1,152 conv maps and stores a 32×32 ERF thumbnail on every card. The depth gradient is monotone: the stem is lattice-locked, conv5 is not.</div>
    <h3 class="mt3">Receptive fields</h3>
    <p class="small muted">Largest-spread units per layer. Brighter = more gradient mass; the thumbnail is normalised per unit.</p>
    <div class="gallery mt1">${picks.map(u=>`<a class="gcard" href="./census.html?unit=${encodeURIComponent(u.id)}"><img src="${u.erf_thumb}" alt="ERF"><div class="cap">${u.id.split("/")[1]} ${u.id.split("/")[2]}<br>${fmt.f(u.erf?.sx,1)}×${fmt.f(u.erf?.sy,1)} px</div></a>`).join("")}</div>`;

  // ---------------- E6 ----------------
  const e6=f.e6, e6l=e6.layers||{};
  const vocabRows=CONV.map(l=>{
    const v=e6l[l]||{}; const top=(v.vocabulary||[]).slice(0,3).map(x=>`${x.concept} (${fmt.f(x.max_iou,2)})`).join("<br>");
    return `<tr><td>${l}</td><td class="num">${v.n_detectors??0}/${v.n_units??0}</td><td class="num">${fmt.pct(v.detector_frac)}</td><td class="num">${v.concepts_detected??0}</td><td class="small">${top}</td></tr>`;
  }).join("");
  document.getElementById("p-e6").innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="v">${fmt.n(e6.bank_size)}</div><div class="l">Broden images</div></div>
      <div class="kpi"><div class="v">${(e6.concept_counts||[]).filter(c=>c>0).length}</div><div class="l">scorable concepts of ${(e6.concepts||[]).length}</div></div>
      <div class="kpi"><div class="v">${fmt.n(f.summary.dissection_units)}</div><div class="l">conv maps dissected</div></div>
      <div class="kpi"><div class="v">0.04</div><div class="l">detector IoU threshold</div></div>
    </div>
    <div class="grid g2" style="gap:26px">
      <div><h3>Detector fraction by layer</h3><div id="e6-bars" class="mt1"></div></div>
      <div><h3>Broden protocol</h3><p class="small muted">E6 now runs against the real Broden1-224 bank: 63,305 images and 1,197 concepts from ADE20K, PASCAL, OpenSurfaces and DTD. Activations are bilinearly upsampled to Broden's native 112×112 mask grid, thresholded at each unit's top-0.5% activation quantile, and scored by the pooled intersection/union of Network Dissection Eq. 1, with activations counted over the concept's primary category. A unit is a detector at IoU ≥ 0.04.</p>
      <div class="note"><b>Coverage.</b> All 1,152 conv maps × 973 scorable concepts. 224 of the 1,197 carry no annotation in this mirror (the 11 lowest ADE20K object codes such as wall, sky and floor, plus many PASCAL person-parts), so they are untested. The earlier 18-concept controlled bank is retained as a separate artifact and is not mixed into these numbers.</div></div>
    </div>
    <div class="tablewrap mt2"><table><thead><tr><th>layer</th><th class="num">detectors</th><th class="num">detector frac</th><th class="num">concepts detected</th><th>top vocabulary (max IoU)</th></tr></thead><tbody>${vocabRows}</tbody></table></div>
    <h3 class="mt3">Dissection gallery</h3>
    <p class="small muted">Best units for the concepts with the strongest maximum IoU. White contour = ground-truth Broden mask; colour = normalised activation at the native grid.</p>
    <div class="gallery mt1">${(e6.gallery||[]).map(g=>`<a class="gcard" href="./census.html?unit=${encodeURIComponent(g.unit)}">
      <span class="badge">${fmt.f(g.iou,2)}</span><img src="./img/dissection/${g.image}" alt="${esc(g.concept)}">
      <div class="cap">${esc(g.concept)}<br>${g.unit.split("/")[1]} ${g.unit.split("/")[2]}</div></a>`).join("")}</div>
    <div class="note mt2"><b>Vocabulary result.</b> 29 of 1,152 conv maps (2.5%) are detectors. Unlike the controlled bank, detector fraction and mean best IoU both rise with depth: 1.6% at conv1 to 4.7% at conv5. The strongest concepts are filigree textures — <em>zigzagged</em> 0.077, <em>dotted</em> 0.077, <em>polka-dotted</em> 0.061 — followed by <em>horse</em> 0.057 and <em>windshield</em> 0.056. Texture is the only dense family (11 of 47 concepts); part vocabulary is measurable but thin (3 of 172); no scene concept reaches 0.04. Absolute IoUs sit far below the published Caffe tables because the comparison grid is Broden's native 112×112, not 227×227.</div>`;

  // ---------------- E7 ----------------
  const e7=f.e7, pl=e7.per_layer||{};
  const domains=LAYERS.filter(l=>pl[l]?.domain);
  const series=(task,probe,color)=>({values:domains.map(l=>pl[l]?.[task]?.[probe]?.acc??null),color});
  const texLayers=LAYERS.filter(l=>pl[l]?.texture);
  document.getElementById("p-e7").innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="v">3</div><div class="l">probe families</div></div>
      <div class="kpi"><div class="v">${domains.length}</div><div class="l">layers</div></div>
      <div class="kpi"><div class="v">3</div><div class="l">MI populations</div></div>
      <div class="kpi"><div class="v">${e7.mi?.fc6?.units?fmt.n(e7.mi.fc6.units):"—"}</div><div class="l">fc6 units in the matrix</div></div>
    </div>
    <div class="grid g2" style="gap:26px">
      <div><h3>Probe accuracy · domain (7-way)</h3><div id="probe-dom" class="mt1"></div>
        <div class="legend"><span><i style="background:#1b6165"></i>linear</span><span><i style="background:#a8451d"></i>MLP-64</span><span><i style="background:#6a3d72"></i>kNN-15</span></div></div>
      <div><h3>Probe accuracy · ImageNet (10-way)</h3><div id="probe-img" class="mt1"></div>
        <div class="legend"><span><i style="background:#1b6165"></i>linear</span><span><i style="background:#a8451d"></i>MLP-64</span><span><i style="background:#6a3d72"></i>kNN-15</span></div></div>
    </div>
    <div class="tablewrap mt2"><table><thead><tr><th>layer</th><th class="num">domain linear</th><th class="num">domain MLP</th><th class="num">domain kNN</th><th class="num">imagenet linear</th><th class="num">imagenet MLP</th><th class="num">texture ridge (5-fold)</th></tr></thead><tbody>
      ${LAYERS.filter(l=>pl[l]).map(l=>`<tr><td>${l}</td>
        <td class="num">${fmt.f(pl[l].domain?.linear?.acc,3)}</td><td class="num">${fmt.f(pl[l].domain?.mlp?.acc,3)}</td><td class="num">${fmt.f(pl[l].domain?.knn?.acc,3)}</td>
        <td class="num">${fmt.f(pl[l].imagenet?.linear?.acc,3)}</td><td class="num">${fmt.f(pl[l].imagenet?.mlp?.acc,3)}</td>
        <td class="num">${fmt.f(pl[l].texture?.ridge?.acc_cv,3)}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="note teal mt2"><b>Read this correctly.</b> Probe accuracy is a readout test, not a unit claim. It says a linear classifier can recover the label from the layer's pooled activations; it does not say any single unit carries it. The per-unit probe AUC is stored on every card, next to its BH q-value.</div>
    <h3 class="mt3">Mutual information per population</h3>
    <div class="grid g3">
      ${["conv","fc6","fc7"].map(p=>{const m=e7.mi?.[p]||{};return `<div class="card"><div class="k">${p}</div>
        <div class="kpis" style="margin:8px 0 0"><div class="kpi"><div class="v">${fmt.f(m.mean_mi_bits,3)}</div><div class="l">mean MI (bits)</div></div>
        <div class="kpi"><div class="v">${fmt.f(m.p99_mi_bits,2)}</div><div class="l">p99 MI</div></div></div>
        <p class="tiny muted mt1 mb0">${m.units?fmt.n(m.units)+" units · ":""}Gaussian-copula estimator; validated against exact binned MI on ${fmt.n(m.binned_pairs||0)} pairs (ρ = ${fmt.f(m.binned_vs_gaussian_rho,2)}).</p></div>`;}).join("")}
    </div>
    <h3 class="mt3">MI topics</h3>
    <p class="small muted">Spectral structure of each population: PCA on the MI profile, then k-means. Topics are descriptive clusters of coupling, not functional labels.</p>
    <div class="grid g3 mt1">${["conv","fc6","fc7"].map(p=>{
      const t=e7.topics?.[p]||[]; return `<div class="card"><div class="k">${p} · ${t.length} topics</div>
      ${t.map(x=>`<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line);padding:6px 0">
        <span class="small">topic ${x.topic}</span><span class="mono tiny">${fmt.n(x.n_units)} units</span></div>`).join("")}</div>`;}).join("")}</div>
    <div class="note mt2"><b>Estimator honesty.</b> The full 4,096 × 4,096 binned MI matrix is not stored; it is computed as a Gaussian-copula matrix (from correlations), and the approximation is checked against exact 8-bin MI on a random pair sample. Top-5 partners per unit are stored and appear on every census card.</div>`;

  // ---------------- E8 ----------------
  const e8=f.e8||{units:[]};
  document.getElementById("p-e8").innerHTML = `
    <div class="kpis"><div class="kpi"><div class="v">${fmt.n(e8.n_units||0)}</div><div class="l">units optimised</div></div>
      <div class="kpi"><div class="v">60</div><div class="l">Adam steps</div></div>
      <div class="kpi"><div class="v">${(e8.units||[]).reduce((a,u)=>a+u.images.length,0)}</div><div class="l">rendered images</div></div></div>
    <p class="small muted" style="max-width:800px">Pixel-space activation maximisation with the master's jitter and regularisation stack: random reflect-pad crops, a 3×3 blur each step, total-variation and L2 penalties, and a mean-colour prior. Conv maps optimise the mean of their top 5% spatial activations; FC units optimise the unit directly. A second seed initialised from the unit's top stimulus is rendered for ${fmt.n(e8.protocol?28:0)} units to show how much of the optimum is init-dependent.</p>
    <div class="gallery mt2">${(e8.units||[]).map(u=>`<a class="gcard" href="./census.html?unit=${encodeURIComponent(u.id)}">
      <img src="${u.images[0].image}" loading="lazy" alt="AM ${u.id}">
      <div class="cap">${u.id.split("/")[1]} ${u.id.split("/")[2]} · act ${fmt.f(u.images[0].act,1)}<br>${esc(u.retry||u.why||"")}</div></a>`).join("")}</div>
    <div class="note mt2"><b>What this gallery is not.</b> It is not evidence of what the unit “means”. Optimised images are one instrument for generating hypotheses, paired here with ablation and dissection; they are never the sole evidence for a grade.</div>`;

  // ---------------- A2b ----------------
  const a2b=f.a2b?.layers||{};
  document.getElementById("p-a2b").innerHTML = `
    <p class="small muted" style="max-width:820px">A2's concept and mixture rosters were validated by held-out profile stability and E3, not by ablating the input channels their profiles name. A2b closes that: for the top 20 concept and top 20 mixture units per FC layer, the 8 input channels with the largest absolute weight mass are ablated and compared with 20 random 8-channel draws on the same 48-image census.</p>
    <div class="grid g2" style="gap:22px">
      ${["fc6","fc7"].map(l=>{const x=a2b[l]||{};return `<div class="card"><div class="k">${l} · ${x.n||0} units</div>
        <div class="kpis"><div class="kpi"><div class="v">${fmt.f(x.mean_delta_top_minus_random,4)}</div><div class="l">top − random activation drop</div></div>
        <div class="kpi"><div class="v">${fmt.pct(x.frac_top_gt_random)}</div><div class="l">units where top wins</div></div></div>
        <div class="small muted">concept ${fmt.f(x.concept_mean_delta,4)} · mixture ${fmt.f(x.mixture_mean_delta,4)}</div></div>`;}).join("")}
    </div>
    <div class="tablewrap mt2"><table><thead><tr><th>unit</th><th>kind</th><th class="num">PR</th><th class="num">base act</th><th class="num">drop · top</th><th class="num">drop · random</th><th>verdict</th></tr></thead><tbody>
      ${["fc6","fc7"].flatMap(l=>(a2b[l]?.rows||[]).slice(0,10).map(r=>`<tr><td class="mono">${r.unit}</td><td>${r.kind}</td><td class="num">${fmt.f(r.profile_pr,2)}</td>
        <td class="num">${fmt.f(r.base_act,3)}</td><td class="num">${fmt.pct(r.drop_top)}</td><td class="num">${fmt.pct(r.drop_random_mean)}</td>
        <td>${r.wins?'<span class="pill verified">top channels hurt more</span>':'<span class="pill">tie</span>'}</td></tr>`)).join("")}
    </tbody></table></div>
    <div class="note mt2"><b>Interpretation.</b> A positive delta means the channels the profile names are load-bearing for the unit: ablating them costs more than ablating random channels. A near-zero delta would mean the profile is descriptive but not causal. The measured deltas are small because FC activation is highly redundant — which is itself the rung's main result.</div>`;

  // ---------------- A3b ----------------
  const a3b=f.a3b||{}, pol=a3b.policies||{};
  document.getElementById("p-a3b").innerHTML = `
    <p class="small muted" style="max-width:820px">A3 tested border preference under one crop policy. The master's crop-policy pitfall requires two: the pinned 224 centre crop, and a no-crop resize that keeps the full 256-pixel frame. Both use the same 240 discovery images. The sub-lattice probe is extended from 12 strong units to all 64 conv1 maps.</p>
    <div class="tablewrap"><table><thead><tr><th>layer</th><th class="num">border · centre crop</th><th class="num">border · resize</th><th class="num">delta</th><th class="num">rank correlation</th></tr></thead><tbody>
      ${Object.entries(pol).map(([l,v])=>`<tr><td>${l}</td><td class="num">${fmt.pct(v.A?.border_mass_mean)}</td><td class="num">${fmt.pct(v.B?.border_mass_mean)}</td>
        <td class="num">${fmt.f(v.delta_B_minus_A,4)}</td><td class="num">${fmt.f(v.rank_corr,3)}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="grid g2 mt2" style="gap:22px">
      <div class="card"><div class="k">Full sub-lattice probe</div>
        <div class="kpis"><div class="kpi"><div class="v">${fmt.f(a3b.probe?.median_cv,3)}</div><div class="l">median CV across 64 units</div></div>
        <div class="kpi"><div class="v">${fmt.pct(a3b.probe?.["frac_cv_gt_0.2"])}</div><div class="l">units with CV &gt; 0.2</div></div></div>
        <p class="small muted mb0">${esc(a3b.probe?.note||"")}</p></div>
      <div class="card"><div class="k">What a policy difference means</div>
        <p class="small muted">Border mass is partly a property of the crop, not the architecture: a centre crop removes the image border that the network would otherwise see. Comparing two policies bounds how much of A3's border-preference story is dataset/crop composition. A small rank correlation would mean the per-unit ordering itself changes with the policy.</p></div>
    </div>`;

  // ---------------- A4b ----------------
  const a4b=f.a4b||{};
  document.getElementById("p-a4b").innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="v">${fmt.n(a4b.candidate_counts?.fc6||0)}</div><div class="l">fc6 candidate pairs</div></div>
      <div class="kpi"><div class="v">${fmt.n(a4b.candidate_counts?.fc7||0)}</div><div class="l">fc7 candidate pairs</div></div>
      <div class="kpi"><div class="v">${(a4b.pairs?.cross||[]).length}</div><div class="l">cross-layer pairs tested</div></div>
      <div class="kpi"><div class="v">${fmt.f(a4b.sequential?.cross?.mean_rescue_frac,3)}</div><div class="l">cross mean rescue</div></div>
    </div>
    <div class="grid g2" style="gap:22px">
      <div class="card"><div class="k">Within-layer rescue</div>
        <table class="mt1"><thead><tr><th>layer</th><th class="num">pairs</th><th class="num">mean rescue</th><th class="num">positive</th></tr></thead><tbody>
          ${["fc6","fc7"].map(l=>`<tr><td>${l}</td><td class="num">${(a4b.pairs?.[l]||[]).length}</td><td class="num">${fmt.f(a4b.sequential?.[l]?.mean_rescue_frac,3)}</td><td class="num">${fmt.pct(a4b.sequential?.[l]?.frac_rescue_positive)}</td></tr>`).join("")}
        </tbody></table>
        <p class="small muted mt1">Rescue ≈ 0 again: co-activation is not rescue, and only the causal battery earns the claim.</p></div>
      <div class="card"><div class="k">Weight evidence (BH-corrected)</div>
        <table class="mt1"><thead><tr><th>layer</th><th class="num">partner mean</th><th class="num">random mean</th><th class="num">p</th></tr></thead><tbody>
          ${["fc6","fc7"].map(l=>{const w=a4b.weight?.[l]||{};return `<tr><td>${l}</td><td class="num">${fmt.f(w.partner_mean,3)}</td><td class="num">${fmt.f(w.random_mean,3)}</td><td class="num">${w.p!=null?w.p.toExponential(1):"—"}</td></tr>`;}).join("")}
        </tbody></table>
        <p class="small muted mt1">The sign is the contradiction A4 reported; widening the candidate search does not rescue the decorrelation prediction.</p></div>
    </div>
    <div class="note mt2"><b>Search bound.</b> Exhaustive 4,096 × 4,096 pairwise ablation is not feasible on CPU. A4b searches the top 3 co-activation partners per unit (|r| ≥ 0.35), ranks candidates by max E9 effect, and tests the top 150 per layer plus 60 cross-layer pairs. The bound is registered; the unsearched tail is not claimed to be empty.</div>`;

  // ---------------- BH ----------------
  const bh=f.bh||{};
  document.getElementById("p-bh").innerHTML = `
    <p class="small muted" style="max-width:820px">The published pass reported per-unit p-values with no multiple-comparison correction. BH is applied within each probe family across all 10,344 units, using the normal approximation to the Mann–Whitney U statistic for held-out detection AUC.</p>
    <div class="tablewrap"><table><thead><tr><th>probe family</th><th class="num">tests</th><th class="num">q &lt; 0.05</th><th class="num">share</th><th class="num">min q</th><th class="num">n₁ / n₀</th></tr></thead><tbody>
      ${Object.entries(bh.families||{}).map(([k,v])=>`<tr><td>${esc(k.replaceAll("_"," "))}</td><td class="num">${fmt.n(v.n_tests)}</td><td class="num">${fmt.n(v["n_q_lt_0.05"])}</td>
        <td class="num">${fmt.pct(v["frac_q_lt_0.05"])}</td><td class="num">${v.min_q.toExponential(1)}</td><td class="num">${v.n1} / ${v.n0}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="note mt2"><b>What correction changes.</b> It does not change any grade: grades are thresholds on AUC and causal tests, not on p-values. It changes what may be called a <em>significant</em> unit-level probe result. The best q per unit is attached to every card and exposed in the census table, so a reader can filter on it.</div>`;

  // charts
  const convLabels=CONV;
  mount("erf-spread",lineChart(480,210,[{values:spread,color:"#1b6165"}],{labels:convLabels,ymax:Math.max(...spread)*1.12,yfmt:v=>v.toFixed(0)}));
  mount("erf-r",lineChart(480,210,[{values:r,color:"#a8451d"}],{labels:convLabels,ymin:0,ymax:0.7,yfmt:v=>v.toFixed(2)}));
  mount("e6-bars",barChart(480,210,CONV.map(l=>({label:l,value:(e6l[l]?.detector_frac||0)*100,color:"#1f3fb8"})),{ymax:Math.max(10,Math.ceil(Math.max(0,...CONV.map(l=>(e6l[l]?.detector_frac||0)*100))/10)*10),yfmt:v=>v.toFixed(0)+"%"}));
  const domX=domains.map(l=>l);
  mount("probe-dom",lineChart(480,210,[series("domain","linear","#1b6165"),series("domain","mlp","#a8451d"),series("domain","knn","#6a3d72")],{labels:domX,ymin:0.5,ymax:1,yfmt:v=>v.toFixed(2)}));
  mount("probe-img",lineChart(480,210,[series("imagenet","linear","#1b6165"),series("imagenet","mlp","#a8451d"),series("imagenet","knn","#6a3d72")],{labels:domX,ymin:0.2,ymax:1,yfmt:v=>v.toFixed(2)}));
})();
