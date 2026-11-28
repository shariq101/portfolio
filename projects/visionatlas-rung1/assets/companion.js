(async () => {
  VA.activeNav();
  const {fmt,el,svg,node,lineChart,stackedBars,mount} = VA;
  const c = await VA.data("./data/companion.json");
  const esc = s=>String(s??"").replace(/[&<>"]/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[x]));
  document.querySelectorAll("#tabs button").forEach(b=>b.onclick=()=>{
    document.querySelectorAll("#tabs button").forEach(x=>x.classList.toggle("on",x===b));
    document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("on",p.id==="p-"+b.dataset.t));
  });

  // ---------- A1 -----------------------------------------------------------
  const a1=c.a1;
  const layerRows=(a1.architecture?.layers||[]).map(l=>`<tr><td class="mono">${esc(l.module)}</td><td>${l.type}</td>
    <td class="num">${l.in} → ${l.out}</td><td class="mono">${l.kernel?l.kernel.join("×"):"—"}</td>
    <td class="mono">${l.stride?l.stride.join("×"):"—"}</td><td class="num">${fmt.n(l.params)}</td></tr>`).join("");
  document.getElementById("p-a1").innerHTML = `
    <div class="grid g2" style="gap:20px">
      <div class="card"><div class="k">Architecture record</div>
        <div class="kpis"><div class="kpi"><div class="v" style="font-size:19px">${a1.architecture_hash.slice(0,20)}…</div><div class="l">sha256 of the enumerated graph</div></div></div>
        <dl class="kv"><dt>parameters</dt><dd>${fmt.n(a1.parameters)}</dd><dt>weights</dt><dd>torchvision AlexNet IMAGENET1K_V1</dd>
        <dt>channels</dt><dd>64 / 192 / 384 / 256 / 256</dd><dt>normalisation</dt><dd>none (no LRN, no BN)</dd></dl></div>
      <div class="card"><div class="k">H3 · left/right twin test</div>
        <p class="small muted mt1">The 2012 paper trained two GPU halves. The deployed graph is ungrouped, so no twin structure should survive. Filter pairs across the would-be halves are compared with random pairs.</p>
        <table class="mt1"><thead><tr><th>layer</th><th class="num">matched mean</th><th class="num">random mean</th><th class="num">p</th><th>verdict</th></tr></thead><tbody>
        ${Object.entries(a1.twins).map(([k,v])=>`<tr><td>${k}</td><td class="num">${fmt.f(v.matched_mean,3)}</td><td class="num">${fmt.f(v.random_mean,3)}</td><td class="num">${fmt.f(v.p,3)}</td><td>${v.structure?'<span class="pill rose">structure</span>':'<span class="pill">none</span>'}</td></tr>`).join("")}
        </tbody></table>
        <div class="note teal mt1 small">H3 supported: no left/right structure survives. Any filter story about the two-GPU split is not transferable to these weights.</div></div>
    </div>
    <h3 class="mt3">Published versus deployed, component by component</h3>
    <div class="tablewrap mt1"><table><thead><tr><th>component</th><th>deployed</th><th>2012 paper</th><th>class</th><th>effect on cross-references</th></tr></thead><tbody>
      ${a1.delta.map(d=>`<tr><td class="mono">${esc(d.component)}</td><td>${esc(d.deployed)}</td><td>${esc(d.paper)}</td><td><span class="pill ${d.class==="none"?"":"supported"}">${esc(d.class)}</span></td><td class="small">${esc(d.effect)}</td></tr>`).join("")}
    </tbody></table></div>
    <h3 class="mt3">Citation corpus</h3>
    <div class="tablewrap mt1"><table><thead><tr><th>ref</th><th>work</th><th>produced on</th><th>transfer</th><th>note</th></tr></thead><tbody>
      ${a1.citations.map(x=>`<tr><td class="mono">${x.ref}</td><td>${esc(x.work)}</td><td class="small">${esc(x.used)}</td><td><span class="pill supported">${esc(x.transfer)}</span></td><td class="small">${esc(x.note)}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="note mt2"><b>Verdict.</b> ${esc(a1.verdict.h1)}. ${esc(a1.verdict.h2)}. ${esc(a1.verdict.h3)}.</div>
    <h3 class="mt3">Enumerated deployed graph</h3>
    <div class="tablewrap mt1"><table><thead><tr><th>module</th><th>type</th><th class="num">in → out</th><th>kernel</th><th>stride</th><th class="num">params</th></tr></thead><tbody>${layerRows}</tbody></table></div>`;

  // ---------- A2 -----------------------------------------------------------
  const a2=c.a2, f6=a2.layers.fc6, f7=a2.layers.fc7;
  const roles=["concept","mixture","mixed","diffuse-context"];
  const roleRows=[{name:"fc6",...f6.roles},{name:"fc7",...f7.roles}];
  const rosterTable=(ln,r,kind)=>{
    const rows=(r||[]).slice(0,8).map(x=>`<tr><td class="mono">${x.id}</td><td>${esc(x.top_class)}</td>
      <td class="num">${fmt.f(x.top1_share,3)}</td><td class="num">${fmt.f(x.participation_ratio,2)}</td>
      <td class="num">${fmt.f(x.heldout_profile_rho,2)}</td><td class="num">${fmt.f(x.detection_auc,3)}</td>
      <td class="num">${fmt.f(x.mean_ablation_delta,3)}</td><td>${x.write_pass?'<span class="pill verified">write</span>':'<span class="pill">no</span>'}</td></tr>`).join("");
    return `<div class="tablewrap mt1"><table><thead><tr><th>unit</th><th>top class</th><th class="num">top-1 share</th><th class="num">PR</th><th class="num">held-out ρ</th><th class="num">detect AUC</th><th class="num">Δlogit</th><th>E3 write</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  };
  const geomSvg=(()=>{
    const s=svg(420,380), pts=f6.geometry.class_map;
    const pad=40, xs=pts.map(p=>p.x), ys=pts.map(p=>p.y);
    const sc=(v,lo,hi)=>pad+((v-lo)/(hi-lo||1))*( (lo===xs[0]?420:380)-2*pad);
    s.appendChild(node("line",{x1:pad,x2:420-pad,y1:190,y2:190,class:"gridline"}));
    s.appendChild(node("line",{x1:210,x2:210,y1:pad,y2:380-pad,class:"gridline"}));
    pts.forEach((p,i)=>{
      const x=pad+((p.x-Math.min(...xs))/(Math.max(...xs)-Math.min(...xs)||1))*(420-2*pad);
      const y=pad+(1-(p.y-Math.min(...ys))/(Math.max(...ys)-Math.min(...ys)||1))*(380-2*pad);
      s.appendChild(node("circle",{cx:x,cy:y,r:5,fill:"#1b6165",opacity:.9}));
      s.appendChild(node("text",{x:x+9,y:y+3,fill:"#464b56","font-size":"10"},p.class.replaceAll("_"," ")));
    });
    return s;
  })();
  document.getElementById("p-a2").innerHTML = `
    <div class="grid g2" style="gap:20px">
      <div class="card"><div class="k">Class-cluster geometry</div>
        <p class="small muted mt1">Per-class centroids over fc6 activations, projected by SVD of the centred centroid matrix. Ten classes, 1,920 discovery images.</p>
        <div id="classmap" class="mt1"></div>
        <dl class="kv mt1"><dt>mean off-diagonal cos</dt><dd>${fmt.f(f6.geometry.mean_offdiag_cosine,3)}</dd>
        <dt>mean silhouette</dt><dd>${fmt.f(f6.geometry.mean_silhouette,3)}</dd>
        <dt>held-out profile ρ</dt><dd>${fmt.f(f6.median_heldout_profile_rho,3)} (fc6) · ${fmt.f(f7.median_heldout_profile_rho,3)} (fc7)</dd></dl></div>
      <div class="card"><div class="k">Role composition</div>
        <p class="small muted mt1">Thresholds fixed before looking at the rosters: concept = top class ≥ 50% and PR ≤ 4; mixture = PR ≥ 8; both must reproduce on held-out images (ρ ≥ 0.3).</p>
        <div id="roles" class="mt1"></div>
        <div class="legend">${roles.map((r,i)=>`<span><i style="background:${["#1b6165","#6a3d72","#1f3fb8","#8a8577"][i]}"></i>${r}</span>`).join("")}</div>
        <table class="mt2"><thead><tr><th>layer</th><th class="num">units</th><th class="num">mean top-1</th><th class="num">median PR</th></tr></thead><tbody>
          <tr><td>fc6</td><td class="num">${fmt.n(f6.units)}</td><td class="num">${fmt.f(f6.mean_top1_share,3)}</td><td class="num">${fmt.f(f6.participation_ratio_median,2)}</td></tr>
          <tr><td>fc7</td><td class="num">${fmt.n(f7.units)}</td><td class="num">${fmt.f(f7.mean_top1_share,3)}</td><td class="num">${fmt.f(f7.participation_ratio_median,2)}</td></tr>
        </tbody></table></div>
    </div>
    <div class="grid g2 mt3" style="gap:20px">
      <div class="card"><div class="k">E3 · detect vs write</div>
        <table class="mt1"><thead><tr><th>population</th><th class="num">detect rate</th><th class="num">write rate</th><th class="num">median|Δ|</th></tr></thead><tbody>
        ${["fc6","fc7"].flatMap(ln=>["concept","mixture"].map(k=>{const e=(ln==="fc6"?f6:f7).e3[k];
          return `<tr><td>${ln} ${k}</td><td class="num">${fmt.pct(e.detect_rate)}</td><td class="num">${fmt.pct(e.write_rate)}</td><td class="num">${fmt.f(e.median_abs_delta,4)}</td></tr>`;})).join("")}
        </tbody></table>
        <div class="note mt1 small">FC6 concept units detect at 87.5% but 0% pass a causal test; FC6 mixtures write at 25%. FC7 reverses: 60% detect / 35% write for concepts. Detection and write-access are separate properties and are reported separately everywhere.</div></div>
      <div class="card"><div class="k">fc8 head decomposition</div>
        <p class="small muted mt1">Each of the 1,000 logit rows, by the concentration of its weight profile over fc7.</p>
        <div id="headhist" class="mt1"></div>
        <div class="row mt1"><div class="kpi"><div class="v">${fmt.pct(a2.head.mean_top10_share,1)}</div><div class="l">mean top-10 weight share</div></div>
        <div class="kpi"><div class="v">${fmt.n(a2.head.mean_participation_ratio)}</div><div class="l">mean participation ratio</div></div></div>
        <div class="small muted mt1"><b>Most concentrated:</b> ${a2.head.most_concentrated.slice(0,3).map(x=>esc(x.class)).join(", ")}. <b>Most diffuse:</b> ${a2.head.most_diffuse.slice(-3).map(x=>esc(x.class)).join(", ")}.</div></div>
    </div>
    <h3 class="mt3">fc6 · concept roster</h3>${rosterTable("fc6",f6.rosters.concept,"concept")}
    <h3 class="mt3">fc7 · concept roster</h3>${rosterTable("fc7",f7.rosters.concept,"concept")}
    <div class="note mt2"><b>What the paired ablations add.</b> The first release validated mixtures by held-out profile stability and E3, not by ablating their input channels. The frontier pass adds A2b: for 20 concept and 20 mixture units per layer, the top-8 input channels by weight mass are ablated and compared with 20 random-channel draws. See <a href="./frontier.html#a2b" style="color:var(--teal)">frontier → A2b</a>.</div>`;
  mount("classmap",geomSvg);
  mount("roles",stackedBars(420,170,roleRows,roles,["#1b6165","#6a3d72","#1f3fb8","#8a8577"]));
  const headVals=a2.head.rows.map(r=>r.top10_share);
  const bins=Array.from({length:24},(_,i)=>headVals.filter(v=>v>=i*0.02&&v<(i+1)*0.02).length);
  mount("headhist",VA.barChart(420,170,bins.map((v,i)=>({label:(i%4===0?(i*2)+"%":""),value:v,color:i>15?"#a8451d":"#1f3fb8"})),
    {ymax:Math.max(...bins)*1.1,yfmt:v=>v.toFixed(0)}));

  // ---------- A3 -----------------------------------------------------------
  const a3=c.a3, l1=a3.layers.conv1, l2=a3.layers.conv2;
  document.getElementById("p-a3").innerHTML = `
    <div class="grid g3">
      <div class="card"><div class="k">conv1 ERF</div><div class="v" style="font-family:var(--serif);font-size:32px">${fmt.f(l1.spread_x_mean,2)} px</div>
        <p class="small muted">mean spread · 11×11 stride-4 stem</p></div>
      <div class="card"><div class="k">conv2 ERF</div><div class="v" style="font-family:var(--serif);font-size:32px">${fmt.f(l2.spread_x_mean,2)} px</div>
        <p class="small muted">mean spread · 5×5 stage</p></div>
      <div class="card"><div class="k">lattice phase R</div><div class="v" style="font-family:var(--serif);font-size:32px">${fmt.f(l1.lattice_phase_resultant,3)}</div>
        <p class="small muted">conv1 · falls to ${fmt.f(l2.lattice_phase_resultant,3)} at conv2</p></div>
    </div>
    <div class="tablewrap mt2"><table><thead><tr><th>layer</th><th class="num">units</th><th class="num">ERF spread x</th><th class="num">lattice R</th><th class="num">border mass</th><th class="num">units &gt; 50% border</th><th class="num">centre frac</th></tr></thead><tbody>
      ${Object.entries(a3.layers).map(([k,v])=>`<tr><td>${k}</td><td class="num">${fmt.n(v.n_units)}</td><td class="num">${v.spread_x_mean!=null?fmt.f(v.spread_x_mean,2):"—"}</td>
      <td class="num">${v.lattice_phase_resultant!=null?fmt.f(v.lattice_phase_resultant,3):"—"}</td>
      <td class="num">${fmt.pct(v.border_mass_mean)}</td><td class="num">${v["border_mass_frac_gt_0.5"]!=null?fmt.pct(v["border_mass_frac_gt_0.5"]):"—"}</td>
      <td class="num">${fmt.f(v.centre_frac_mean,3)}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="grid g2 mt2" style="gap:20px">
      <div class="card"><div class="k">Filter vocabulary</div>
        <dl class="kv mt1"><dt>chroma fraction</dt><dd>${fmt.f(a3.filters.chroma_frac_mean,3)}</dd>
        <dt>anisotropy</dt><dd>${fmt.f(a3.filters.anisotropy_mean,3)}</dd>
        <dt>mixed filters</dt><dd>${a3.filters.mixed_count} / ${a3.filters.n} above median on both</dd></dl>
        <p class="small muted mt1">Mixed examples: ${a3.filters.mixed_examples.slice(0,5).map(x=>`<span class="mono">${x.unit.split("/")[2]}</span>`).join(", ")}.</p></div>
      <div class="card"><div class="k">Sub-lattice shift probe</div>
        <dl class="kv mt1"><dt>units</dt><dd>${a3.probe.units??12} strong conv1 units</dd>
        <dt>median CV</dt><dd>${fmt.f(a3.probe.median_cv,3)}</dd>
        <dt>curves &gt; 0.2</dt><dd>${fmt.pct(a3.probe["frac_cv_gt_0.2"])}</dd></dl>
        <p class="small muted mt1">A grating is shifted 0–3 px at the unit's argmax. Response dependence on sub-lattice phase indicates quantisation, not scene semantics. The frontier pass extends this to all 64 conv1 units and adds a second crop policy.</p></div>
    </div>
    <div class="note mt2"><b>Verdict.</b> H1 supported (lattice-locked stem); H2 supported but dataset-confounded (border mass reflects crop policy as much as architecture); H3 is now testable against Broden; see the E6 part-category result.</div>`;

  // ---------- A4 -----------------------------------------------------------
  const a4=c.a4;
  const pairRows=(a4.pairs.fc6||[]).slice(0,6).map(r=>`<tr><td class="mono">fc6 n${r.u} + n${r.v}</td><td class="num">${fmt.f(r.coactivation_r,2)}</td>
    <td class="num">${fmt.f(r.effect_u,4)}</td><td class="num">${fmt.f(r.effect_v,4)}</td><td class="num">${fmt.f(r.effect_pair,4)}</td><td class="num">${fmt.f(r.rescue_frac,3)}</td></tr>`).join("");
  document.getElementById("p-a4").innerHTML = `
    <div class="grid g3">
      <div class="card"><div class="k">Pair rescue · fc6</div><div class="v" style="font-family:var(--serif);font-size:32px">${fmt.f(a4.summary.fc6_mean_rescue_frac,3)}</div>
        <p class="small muted">30 pairs · rescue fraction</p></div>
      <div class="card"><div class="k">Pair rescue · fc7</div><div class="v" style="font-family:var(--serif);font-size:32px">${fmt.f(a4.summary.fc7_mean_rescue_frac,3)}</div>
        <p class="small muted">30 pairs · rescue fraction</p></div>
      <div class="card"><div class="k">Cross-layer</div><div class="v" style="font-family:var(--serif);font-size:32px">${fmt.f(a4.summary.cross_mean_rescue_frac,3)}</div>
        <p class="small muted">15 pairs · absorbed more in the fc7 direction</p></div>
    </div>
    <div class="grid g2 mt2" style="gap:20px">
      <div class="card"><div class="k">H2 · weight decorrelation</div>
        <table class="mt1"><thead><tr><th>layer</th><th class="num">partner mean</th><th class="num">random mean</th><th class="num">p</th></tr></thead><tbody>
        ${Object.entries(a4.weight_correlation).map(([k,v])=>`<tr><td>${k}</td><td class="num">${fmt.f(v.partner_mean,3)}</td><td class="num">${fmt.f(v.random_mean,3)}</td><td class="num">${v.mannwhitney_p.toExponential(1)}</td></tr>`).join("")}
        </tbody></table>
        <div class="note rose mt1 small">The predicted sign is wrong: partners are <em>more</em> correlated than random pairs. Dropout left co-adapted partners in these weights, not decorrelated ones. H2 is contradicted at this rung.</div></div>
      <div class="card"><div class="k">Redundancy profiles</div>
        <table class="mt1"><thead><tr><th>layer</th><th class="num">unique</th><th class="num">locally redundant</th><th class="num">distributed</th></tr></thead><tbody>
        ${["fc6","fc7"].map(k=>`<tr><td>${k}</td><td class="num">${fmt.n(a4.profiles[k].unique)}</td><td class="num">${fmt.n(a4.profiles[k]["locally redundant"])}</td><td class="num">${fmt.n(a4.profiles[k].distributed)}</td></tr>`).join("")}
        </tbody></table>
        <p class="small muted mt1">Heuristic fields attached to every FC card: high co-activation + low effect = locally redundant; low co-activation + high effect = unique.</p></div>
    </div>
    <h3 class="mt3">Selected fc6 partner pairs</h3>
    <div class="tablewrap mt1"><table><thead><tr><th>pair</th><th class="num">co-activation r</th><th class="num">|Δ| u</th><th class="num">|Δ| v</th><th class="num">|Δ| pair</th><th class="num">rescue</th></tr></thead><tbody>${pairRows}</tbody></table></div>
    <div class="note mt2"><b>Bounded search.</b> A4 searched 30 + 30 + 15 candidate pairs. The frontier pass widens this to the top 150 co-activation pairs per layer and 60 cross-layer pairs, with BH-controlled weight evidence and sequential order tests.</div>`;

  // ---------- A5 -----------------------------------------------------------
  const rows=a5rows(c.a5.rows);
  document.getElementById("p-a5").innerHTML = `
    <div class="tablewrap"><table><thead><tr><th>layer</th><th class="num">rel. depth</th><th class="num">units</th><th class="num">verified</th><th class="num">supported</th><th class="num">verified+supported</th><th class="num">probe AUC</th><th class="num">corpus IoU</th><th class="num">invariance</th></tr></thead><tbody>
      ${rows}
    </tbody></table></div>
    <div class="grid g3 mt2">
      <div class="card"><div class="k">H1 · early verified peak</div><p class="small">${esc(c.a5.verdicts.h1)}</p><span class="pill unexplained">not supported</span></div>
      <div class="card"><div class="k">H2 · steep probe decay</div><p class="small">${esc(c.a5.verdicts.h2)}</p><span class="pill unexplained">not supported</span></div>
      <div class="card"><div class="k">H3 · vocabulary limit</div><p class="small">${esc(c.a5.verdicts.h3)}</p><span class="pill">Broden part vocabulary</span></div>
    </div>
    <div class="note mt2">${esc(c.a5.depth_curve_note)}. The FC stack is ${fmt.pct(c.a5.fc_share)} of the primary tier, so the rung's depth curve is dominated by global units; conv-only curves are published alongside.</div>`;
  function a5rows(rs){
    return rs.map(r=>`<tr><td>${r.layer}</td><td class="num">${fmt.f(r.relative_depth,3)}</td><td class="num">${fmt.n(r.n_units)}</td>
      <td class="num">${r.verified}</td><td class="num">${r.supported}</td><td class="num">${fmt.pct(r.verified_supported_frac)}</td>
      <td class="num">${fmt.f(r.probe_auc_max,3)}</td><td class="num">${r.broden_iou_mean!=null?fmt.f(r.broden_iou_mean,3):"—"}</td>
      <td class="num">${fmt.f(r.invariance_mean,3)}</td></tr>`).join("");
  }
})();
