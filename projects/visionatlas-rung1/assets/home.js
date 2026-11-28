(async () => {
  VA.activeNav();
  const {fmt, stackedBars, lineChart, mount} = VA;
  const [layers, comp, frontier] = await Promise.all([
    VA.data("./data/layers.json"),
    VA.data("./data/companion.json"),
    VA.data("./data/frontier.json").catch(()=>null),
  ]);
  const primary = layers.filter(l=>l.kind==="conv").reduce((a,l)=>a+l.n_units,0)
    + layers.filter(l=>l.kind==="fc"&&l.name!=="fc8").reduce((a,l)=>a+l.n_units,0);
  const g = layers.reduce((a,l)=>({...a,...l.grades}),{verified:0,supported:0,weak:0,unexplained:0});
  const tot = Object.fromEntries(["verified","supported","weak","unexplained"].map(k=>
    [k, layers.reduce((a,l)=>a+(l.grades[k]||0),0)]));
  const stats = [
    ["10,344","unit cards","every conv map, FC unit and logit"],
    [fmt.n(primary),"primary units","1,152 maps + 8,192 FC units"],
    [fmt.n(tot.verified+tot.supported),"verified + supported","after the exhaustive FC6 census"],
    ["5,220","corpus images","7 domains · 80/20 discovery/held-out"],
  ];
  document.getElementById("stats").innerHTML = stats.map(([v,l,n])=>
    `<div class="stat"><div class="v">${v}</div><div class="l">${l}</div><div class="n">${n}</div></div>`).join("");

  mount("grades", stackedBars(520,240, layers.map(l=>({name:l.name,...l.grades})),
    ["verified","supported","weak","unexplained"],
    ["#1b6165","#1f3fb8","#7d818b","#bdb6a4"]));

  const rows = comp.a5.rows;
  const rel = rows.map(r=>r.relative_depth);
  mount("depth-grade", lineChart(360,200,[{values:rows.map(r=>r.verified_supported_frac),color:"#1b6165"}],
    {labels:rows.map(r=>r.layer),ymax:0.08,yfmt:v=>(100*v).toFixed(0)+"%"}));
  mount("depth-probe", lineChart(360,200,[{values:rows.map(r=>r.probe_auc_max),color:"#a8451d"}],
    {labels:rows.map(r=>r.layer),ymin:0.85,ymax:1.0,yfmt:v=>v.toFixed(2)}));
  mount("depth-inv", lineChart(360,200,[{values:rows.map(r=>r.invariance_mean),color:"#6a3d72"}],
    {labels:rows.map(r=>r.layer),ymin:0.7,ymax:1.0,yfmt:v=>v.toFixed(2)}));

  document.getElementById("k-ver").textContent = tot.verified;
  document.getElementById("k-sup").textContent = fmt.n(tot.supported);

  const items = [
    ["E1","unit statistics","exhaustive 9,344","ok"],
    ["E2","top-k stimuli","two grammars, patch vs whole image","ok"],
    ["E3","detect vs write","direct logit route","ok"],
    ["E4","effective fields","all 1,152 maps","new"],
    ["E5","invariance","per-unit fingerprint","ok"],
    ["E6","dissection","Broden · 1,197 concepts","new"],
    ["E7","probes + MI","linear/MLP/kNN, per population","new"],
    ["E8","activation max","jitter · blur · TV gallery","new"],
    ["E9","ablation census","exhaustive, incl. all FC6","ok"],
    ["A1","variant audit","deployed vs 2012","ok"],
    ["A2","FC geometry","roles + paired ablations","ext"],
    ["A3","stride-4 stem","two crop policies","ext"],
    ["A4","dropout redundancy","150 pairs + weight evidence","ext"],
    ["A5","depth anchor","relative-depth convention","ok"],
  ];
  const status = {ok:["done","#1b6165"],new:["new","#a8451d"],ext:["extended","#6a3d72"]};
  document.getElementById("programme-grid").innerHTML = items.map(([id,name,what,s])=>{
    const [lab,col]=status[s];
    return `<div class="card"><div class="k" style="color:${col}">${id} · ${lab}</div>
      <h3 style="margin-top:6px;font-size:16px">${name}</h3>
      <p class="small muted mb0">${what}</p></div>`;
  }).join("");
})();
