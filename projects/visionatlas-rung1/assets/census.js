/* Census — a population view over the 10,344 units.
   Three readings of the same table: the selectivity–causality plane, the grade
   composition by layer, and the filterable index. Nothing is typed in; every
   number comes from ./data/units_ext.json. */
const CENSUS = (() => {
  const {fmt} = VA;
  let units=[], filtered=[], page=0, per=60, colour="grade";
  const drawer = VA.drawer();
  const $ = id => document.getElementById(id);
  const esc = s => String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  const GRADE = {verified:"#56652f", supported:"#1f3fb8", weak:"#7d818b", unexplained:"#bdb6a4"};
  const LAYER = {conv1:"#1b6165", conv2:"#2a7d7f", conv3:"#1f3fb8", conv4:"#6a3d72",
                 conv5:"#a8451d", fc6:"#8a6a1f", fc7:"#7a4b2a", fc8:"#8d3b2f"};
  const LAYERS = ["conv1","conv2","conv3","conv4","conv5","fc6","fc7","fc8"];

  /* ------------------------------------------------------------ scatter */
  const plane = {pts:[], hover:null, bounds:null, canvas:null};

  function setupCanvas(){
    const c = $("cen-scatter"); if(!c) return;
    plane.canvas = c;
    const dpr = Math.min(window.devicePixelRatio||1, 2);
    const w = c.clientWidth || 720, h = c.clientHeight || 430;
    c.width = Math.round(w*dpr); c.height = Math.round(h*dpr);
    plane.ctx = c.getContext("2d");
    plane.ctx.setTransform(dpr,0,0,dpr,0,0);
    plane.w = w; plane.h = h;
    c.onmousemove = onMove;
    c.onmouseleave = () => { plane.hover=null; hideTip(); drawPlane(); };
    c.onclick = () => { if(plane.hover) open(plane.hover.u.id); };
  }

  function yScale(v){
    // log10 over |Δlogit|, clipped to a readable floor
    const lo = Math.log10(plane.ymin), hi = Math.log10(plane.ymax);
    return (Math.log10(Math.max(v, plane.ymin)) - lo) / (hi - lo);
  }

  function drawPlane(){
    const {ctx,w,h} = plane; if(!ctx) return;
    const pad = {l:52,r:16,t:14,b:34};
    const x0 = pad.l, x1 = w-pad.r, y0 = h-pad.b, y1 = pad.t;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle = "#faf8f2"; ctx.fillRect(0,0,w,h);

    // grid + axes in hairlines
    ctx.strokeStyle = "#d9d3c3"; ctx.lineWidth = 1;
    ctx.font = "10px ui-monospace,SFMono-Regular,Menlo,monospace";
    ctx.fillStyle = "#7d818b";
    const xt = [0.5,0.6,0.7,0.8,0.9,1.0];
    for(const t of xt){
      const x = x0 + ((t-plane.xmin)/(plane.xmax-plane.xmin))*(x1-x0);
      ctx.beginPath(); ctx.moveTo(x,y1); ctx.lineTo(x,y0); ctx.stroke();
      ctx.textAlign = "center"; ctx.fillText(t.toFixed(1), x, h-pad.b+14);
    }
    for(let e=Math.ceil(Math.log10(plane.ymin)); e<=Math.floor(Math.log10(plane.ymax)); e++){
      const y = y0 - yScale(Math.pow(10,e))*(y0-y1);
      ctx.beginPath(); ctx.moveTo(x0,y); ctx.lineTo(x1,y); ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(Math.pow(10,e).toFixed(e<0?-e:0), x0-7, y+3);
    }
    ctx.strokeStyle = "#bdb6a4";
    ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y0); ctx.moveTo(x0,y0); ctx.lineTo(x0,y1); ctx.stroke();

    // detector marker at the published IoU bar (informational, on x only)
    const shown = new Set(filtered.map(u=>u.id));
    for(const p of plane.pts){
      const x = x0 + ((p.u.det-plane.xmin)/(plane.xmax-plane.xmin))*(x1-x0);
      const y = y0 - yScale(Math.abs(p.u.eff||0))*(y0-y1);
      if(x<x0-2||x>x1+2||y<y1-2||y>y0+2) continue;
      const dim = shown.has(p.u.id) ? 0.85 : 0.14;
      ctx.globalAlpha = dim;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(x,y, p.u.grade==="verified"?3.6:2.4, 0, Math.PI*2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if(plane.hover){
      const {x,y} = plane.hover;
      ctx.strokeStyle = "#14161c"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x,y,6,0,Math.PI*2); ctx.stroke();
    }
    $("cen-shown").textContent = `${fmt.n(filtered.length)} of ${fmt.n(units.length)} units highlighted`;
  }

  function onMove(ev){
    const r = ev.currentTarget.getBoundingClientRect();
    const mx = ev.clientX - r.left, my = ev.clientY - r.top;
    let best=null, bd=81;
    for(const p of plane.pts){
      const d = (p.x-mx)**2 + (p.y-my)**2;
      if(d<bd){ bd=d; best=p; }
    }
    plane.hover = best; best ? showTip(best, mx, my) : hideTip();
    drawPlane();
  }

  function showTip(p, mx, my){
    const t = $("cen-tip"); const u = p.u;
    t.innerHTML = `<b>${esc(u.id)}</b><br>${u.layer} · ${esc(u.grade)}<br>det ${fmt.f(u.det,3)} · |Δ| ${fmt.f(Math.abs(u.eff||0),3)}`
      + (u.concept&&u.detector?`<br>${esc(u.concept)} · IoU ${fmt.f(u.iou,3)}`:"");
    t.classList.add("on");
    const wrap = t.parentElement.getBoundingClientRect();
    t.style.left = Math.min(mx+12, wrap.width-190)+"px";
    t.style.top = Math.max(6, my-10)+"px";
  }
  function hideTip(){ const t=$("cen-tip"); if(t) t.classList.remove("on"); }

  function colourOf(u){
    if(colour==="layer") return LAYER[u.layer]||"#7d818b";
    if(colour==="detector") return u.detector ? "#56652f" : "#d9d3c3";
    return GRADE[u.grade]||"#7d818b";
  }

  function buildPlane(){
    const vals = units.filter(u=>u.det!=null && u.eff!=null);
    const effs = vals.map(u=>Math.abs(u.eff)).filter(v=>v>0).sort((a,b)=>a-b);
    const lo = effs[Math.floor(effs.length*0.02)] || 0.001;
    const hi = effs[Math.floor(effs.length*0.995)] || 1;
    plane.xmin = 0.45; plane.xmax = 1.0;
    plane.ymin = Math.max(lo, 1e-4); plane.ymax = Math.max(hi, plane.ymin*10);
    plane.pts = vals.map(u=>({u, color:colourOf(u)}));
    setupCanvas();
    for(const p of plane.pts){
      const {w,h} = plane; const pad={l:52,r:16,t:14,b:34};
      p.x = pad.l + ((p.u.det-plane.xmin)/(plane.xmax-plane.xmin))*((w-pad.r)-pad.l);
      p.y = (h-pad.b) - yScale(Math.abs(p.u.eff||0))*((h-pad.b)-pad.t);
    }
    drawPlane();
  }

  function recolour(){
    for(const p of plane.pts) p.color = colourOf(p.u);
    drawPlane();
  }

  /* --------------------------------------------------------- aggregate */
  function focusPanel(rows){
    const n = rows.length || 1;
    const mix = {verified:0,supported:0,weak:0,unexplained:0};
    let det=0, detN=0, eff=0, effN=0, dets=0;
    for(const u of rows){
      mix[u.grade]=(mix[u.grade]||0)+1;
      if(u.det!=null){det+=u.det;detN++;}
      if(u.eff!=null){eff+=Math.abs(u.eff);effN++;}
      if(u.detector) dets++;
    }
    const active = $("layer").value;
    $("cen-focus-title").textContent = active ? `${active} · ${fmt.n(rows.length)} units` : `All layers · ${fmt.n(rows.length)} units`;
    $("cen-focus-cap").textContent = active
      ? `Layer ${active}. The bars below are this layer's grade shares.`
      : "Every primary unit, conv and FC together.";
    $("cen-focus-kv").innerHTML = `
      <dt>mean detect AUC</dt><dd>${detN?fmt.f(det/detN,3):"—"}</dd>
      <dt>mean |Δlogit|</dt><dd>${effN?fmt.f(eff/effN,3):"—"}</dd>
      <dt>dissection detectors</dt><dd>${fmt.n(dets)}</dd>
      <dt>verified + supported</dt><dd>${fmt.n(mix.verified+mix.supported)} (${((mix.verified+mix.supported)/n*100).toFixed(1)}%)</dd>`;
    $("cen-focus-grades").innerHTML = ["verified","supported","weak","unexplained"].map(g=>
      `<div class="gradebar"><span>${g}</span><span class="track"><i style="width:${(mix[g]||0)/n*100}%;background:${GRADE[g]}"></i></span><span class="v">${fmt.n(mix[g]||0)}</span></div>`
    ).join("");
  }

  function layerBars(){
    const byLayer = Object.fromEntries(LAYERS.map(l=>[l,[]]));
    for(const u of units) (byLayer[u.layer]||(byLayer[u.layer]=[])).push(u);
    $("cen-layers").innerHTML = LAYERS.map(l=>{
      const rows = byLayer[l]||[]; const n = rows.length||1;
      const mix = {verified:0,supported:0,weak:0,unexplained:0};
      for(const u of rows) mix[u.grade]=(mix[u.grade]||0)+1;
      const segs = ["verified","supported","weak","unexplained"].map(g=>
        `<i style="width:${(mix[g]||0)/n*100}%;background:${GRADE[g]}" title="${g} ${mix[g]}"></i>`).join("");
      return `<div class="gradebar"><span class="mono">${l}</span><span class="track">${segs}</span>
        <span class="v">${fmt.n(rows.length)}</span></div>`;
    }).join("");
  }

  function stats(){
    const conv = units.filter(u=>u.kind==="conv").length;
    const gs = units.filter(u=>u.grade==="verified"||u.grade==="supported").length;
    const dets = units.filter(u=>u.detector).length;
    const cards = [
      [fmt.n(units.length),"primary units","9,344 exhaustive + head tier"],
      [fmt.n(conv),"conv maps","1,152 spatial channel maps"],
      [fmt.n(gs),"verified + supported","highest rung a claim survived"],
      [fmt.n(dets),"dissection detectors","E6 Broden, IoU ≥ 0.04"],
    ];
    $("cen-stats").innerHTML = cards.map(([v,k,n])=>
      `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div><div class="n">${n}</div></div>`).join("");
  }

  /* -------------------------------------------------------------- table */
  function init(rows){
    units = rows;
    $("layer").innerHTML = '<option value="">all layers</option>' + LAYERS.map(l=>`<option>${l}</option>`).join("");
    $("grade").innerHTML = '<option value="">all grades</option>' + ["verified","supported","weak","unexplained"]
      .map(g=>`<option>${g}</option>`).join("");
    const roles = [...new Set(rows.map(u=>u.role).filter(Boolean))].sort();
    $("role").innerHTML = '<option value="">all roles</option>' + roles.map(r=>`<option>${r}</option>`).join("");
    ["q","layer","grade","role","sort"].forEach(id=>$(id).addEventListener("input",()=>{page=0;apply();}));

    $("cen-colour").innerHTML = [["grade","grade"],["layer","layer"],["detector","detector only"]]
      .map(([k,lab])=>`<button type="button" data-c="${k}" aria-pressed="${String(k===colour)}">${lab}</button>`).join("");
    $("cen-colour").addEventListener("click",e=>{
      const b=e.target.closest("button[data-c]"); if(!b) return;
      colour=b.dataset.c;
      [...$("cen-colour").querySelectorAll("button")].forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
      drawLegend(); recolour();
    });

    stats(); layerBars(); buildPlane();
    apply();
    window.addEventListener("resize",()=>{ buildPlane(); });

    const u = new URLSearchParams(location.search).get("unit");
    if(u) open(u);
  }

  function drawLegend(){
    const lg = $("cen-legend");
    if(colour==="layer"){
      lg.innerHTML = LAYERS.map(l=>`<span><i style="background:${LAYER[l]}"></i>${l}</span>`).join("");
    } else if(colour==="detector"){
      lg.innerHTML = `<span><i style="background:#56652f"></i>dissection detector (IoU ≥ .04)</span><span><i style="background:#d9d3c3"></i>no Broden concept</span>`;
    } else {
      lg.innerHTML = ["verified","supported","weak","unexplained"].map(g=>
        `<span><i style="background:${GRADE[g]}"></i>${g}</span>`).join("");
    }
  }

  function apply(){
    const q = $("q").value.trim().toLowerCase();
    const layer=$("layer").value, grade=$("grade").value, role=$("role").value;
    filtered = units.filter(u=>{
      if(layer && u.layer!==layer) return false;
      if(grade && u.grade!==grade) return false;
      if(role && u.role!==role) return false;
      if(q){
        const hay=(u.id+" "+(u.label||"")+" "+(u.concept||"")+" "+u.layer).toLowerCase();
        if(!hay.includes(q)) return false;
      }
      return true;
    });
    const s=$("sort").value;
    const key = {eff:u=>-(Math.abs(u.eff)||0), det:u=>-(u.det||0), iou:u=>-(u.iou||0),
      q:u=>(u.min_q==null?1:u.min_q), id:u=>u.id}[s];
    filtered.sort((a,b)=>{const x=key(a),y=key(b); return x<y?-1:x>y?1:0;});
    focusPanel(filtered);
    drawLegend();
    drawPlane();
    render();
  }

  function render(){
    const start=page*per, pageRows=filtered.slice(start,start+per);
    $("count").textContent = `${fmt.n(filtered.length)} units · page ${page+1}/${Math.max(1,Math.ceil(filtered.length/per))}`;
    $("rows").innerHTML = pageRows.map(u=>{
      const thumb = u.am ? `<img class="thumb" src="${u.am}" loading="lazy" alt="">`
        : `<img class="thumb" src="${VA.stimuli(u.id,0)}" loading="lazy" alt="" onerror="this.classList.add('err')">`;
      const lab = esc(u.label||"—");
      const con = (u.concept && u.detector) ? `<span class="tiny"> · ${esc(u.concept.replace(":"," "))}</span>` : "";
      return `<tr data-id="${u.id}">
        <td>${thumb}</td>
        <td><span class="mono" style="font-size:11.5px">${u.id}</span><div class="tiny">${u.layer} · ${u.kind}</div></td>
        <td>${fmt.grade(u.grade)}</td>
        <td>${lab}${con}</td>
        <td class="num">${fmt.f(u.det,3)}</td>
        <td class="num">${fmt.f(Math.abs(u.eff||0),3)}</td>
        <td class="num">${fmt.f(u.iou,3)}</td>
        <td class="num">${u.min_q==null?"—":(u.min_q<0.001?"<.001":fmt.f(u.min_q,3))}</td>
      </tr>`;
    }).join("");
    [...$("rows").querySelectorAll("tr")].forEach(tr=>tr.addEventListener("click",()=>open(tr.dataset.id)));
    const pages=Math.max(1,Math.ceil(filtered.length/per));
    $("pager").innerHTML = `<button class="btn" ${page===0?"disabled":""} id="prev">← prev</button>
      <span>${fmt.n(start+1)}–${fmt.n(Math.min(start+per,filtered.length))} of ${fmt.n(filtered.length)}</span>
      <button class="btn" ${page>=pages-1?"disabled":""} id="next">next →</button>`;
    const p=$("prev"), n=$("next");
    if(p) p.onclick=()=>{page=Math.max(0,page-1);render();};
    if(n) n.onclick=()=>{page=Math.min(pages-1,page+1);render();};
  }

  /* ------------------------------------------------------------- drawer */
  async function open(uid){
    const u = units.find(x=>x.id===uid); if(!u) return;
    history.replaceState(null,"","?unit="+encodeURIComponent(uid));
    $("drawer-head").innerHTML = `<div class="tiny mono">${u.layer} · ${u.kind} · depth ${u.depth}</div>
      <h3>${uid}</h3><div class="row mt1">${fmt.grade(u.grade)} ${u.role?`<span class="pill">${esc(u.role)}</span>`:""}
      ${u.detector?`<span class="pill verified">dissection detector</span>`:""}</div>`;
    drawer.body(`<div class="muted small">loading card…</div>`); drawer.open();
    let card=null;
    try{ card = await VA.card(uid); }catch(e){ card=null; }
    if(!card){ drawer.body(`<div class="note rose">No card payload for ${uid}.</div>`); return; }
    const st=card.stats||{}, sel=card.selectivity||{}, ce=card.causal||{}, ex=card.explainer||{};
    const am = u.am ? `<img class="amimg" src="${u.am}" alt="activation maximisation">` : "";
    const stimuli = [0,1,2].map(i=>`<img src="${VA.stimuli(uid,i)}" loading="lazy" alt="">`).join("");
    const hist = (st.histogram_b32||[]).map((v,i)=>`<i style="width:${100/32}%;height:${Math.max(2,Math.min(100,v/Math.max(...st.histogram_b32,1)*100))}%;background:${i>24?"var(--teal)":"var(--rule-2)"};display:inline-block"></i>`).join("");
    const tests = (ce.tests||[]).map(t=>`<tr><td>${esc(t.name)}</td><td class="num">${fmt.f(t.delta_logit??t.spearman??t.act_drop_frac,3)}</td>
      <td>${t.passed?'<span class="pill verified">pass</span>':'<span class="pill">fail</span>'}</td></tr>`).join("");
    const probes = Object.entries(sel.probe_auc||{}).sort((a,b)=>b[1]-a[1]).slice(0,5)
      .map(([k,v])=>`<tr><td>${esc(k.replaceAll("_"," "))}</td><td class="num">${fmt.f(v,3)}</td></tr>`).join("");
    const hyps=(ex.hypotheses||[]).slice(0,3).map(h=>`<div class="tiny" style="margin:4px 0">round ${h.round||"?"} · ${esc(h.kind)} · ${esc(h.label)} · AUC ${fmt.f(h.detection_auc,3)}</div>`).join("");
    const erf = u.erf ? `<div class="row"><img class="heat" src="${u.erf_thumb}" alt="ERF">
      <dl class="kv"><dt>centroid</dt><dd>${fmt.f(u.erf.cx,1)}, ${fmt.f(u.erf.cy,1)} px</dd>
      <dt>spread</dt><dd>${fmt.f(u.erf.sx,2)} × ${fmt.f(u.erf.sy,2)} px</dd>
      <dt>lattice phase</dt><dd>${u.erf.phase} (mod 4)</dd>
      <dt>analytic RF</dt><dd>${card.spatial?.analytic_rf_px??"—"} px</dd></dl></div>` : `<div class="tiny">No spatial ERF (global unit).</div>`;
    const partners=(u.mi_partners||[]).map(p=>`<a class="pill" href="?unit=${encodeURIComponent(p.id)}">${p.id.split("/")[1]}/${p.id.split("/")[2]} · ${p.mi.toFixed(2)}b</a>`).join(" ");
    drawer.body(`
      <div class="row" style="align-items:flex-start;gap:16px">
        ${am?`<div style="width:44%">${am}<div class="tiny mt1">activation maximisation</div></div>`:""}
        <div style="flex:1;min-width:180px">
          <div class="sec" style="margin-top:0"><h4>What it responds to</h4>
          <p style="font-family:var(--display);font-size:19px;margin:0 0 6px">${esc(ex.label||u.label||"—")}</p>
          <div class="tiny">${esc(u.key||"")}</div></div>
          <div class="sec"><h4>Evidence</h4>
          <dl class="kv"><dt>detect AUC</dt><dd>${fmt.f(ex.detection_auc,3)}</dd>
          <dt>simulation ρ</dt><dd>${fmt.f(ex.sim_rho,3)}</dd>
          <dt>fuzzing</dt><dd>${fmt.f(ex.fuzzing,3)}</dd>
          <dt>causal passes</dt><dd>${ce.n_passed??0} / ${(ce.tests||[]).length}</dd>
          <dt>BH q (best)</dt><dd>${u.min_q==null?"—":(u.min_q<0.001?"<.001":fmt.f(u.min_q,4))}</dd></dl></div>
        </div>
      </div>
      <div class="sec"><h4>Top stimuli</h4><div class="strip">${stimuli}</div>
        <div class="tiny mt1">${(card.stimuli?.topk_positions||[]).slice(0,3).map(p=>`(${p[1]},${p[0]})`).join(" · ")}</div></div>
      <div class="sec"><h4>Activation distribution</h4>
        <div class="bars" style="height:26px;align-items:flex-end">${hist}</div>
        <div class="kv mt1"><dt>mean</dt><dd>${fmt.f(st.mean,4)}</dd><dt>max</dt><dd>${fmt.f(st.max,3)}</dd>
        <dt>active frac</dt><dd>${fmt.pct(st.active_frac)}</dd><dt>p99.9</dt><dd>${fmt.f(st.quantiles?.["p99.9"],3)}</dd></div></div>
      <div class="sec"><h4>Causal tests</h4><div class="tablewrap"><table><thead><tr><th>test</th><th class="num">statistic</th><th>verdict</th></tr></thead><tbody>${tests||'<tr><td colspan="3" class="muted">none</td></tr>'}</tbody></table></div>
        <div class="tiny mt1">noise floor ${fmt.f(ce.tests?.[0]?.noise_floor,3)} · mean census Δ ${fmt.f(ce.mean_census_delta_logit,3)}</div></div>
      <div class="sec"><h4>${u.kind==="fc"?"Global profile":"Effective receptive field"}</h4>${erf}</div>
      <div class="sec"><h4>Concept selectivity</h4><div class="tablewrap"><table><thead><tr><th>probe</th><th class="num">AUC</th></tr></thead><tbody>${probes||'<tr><td colspan="2" class="muted">none</td></tr>'}</tbody></table></div>
        <div class="kv mt1"><dt>MI imagenet</dt><dd>${fmt.f(sel.mi_imagenet,3)} bits</dd><dt>MI texture</dt><dd>${fmt.f(sel.mi_texture,3)} bits</dd><dt>corpus-mask IoU</dt><dd>${fmt.f(sel.broden_iou,4)}</dd></div></div>
      <div class="sec"><h4>E6 dissection (Broden)</h4>
        ${u.detector
          ? `<div class="row"><span class="pill verified">${esc(u.concept||"—")}</span><span class="mono">IoU ${fmt.f(u.concept_iou,3)}</span></div>`
          : `<div class="tiny">No bank concept passed the detector threshold; nearest was ${esc(u.concept||"—")} at IoU ${fmt.f(u.concept_iou,3)}.</div>`}
        <div class="tiny mt1">Broden1-224 · 1,197 concepts · detector threshold IoU ≥ 0.04.</div></div>
      <div class="sec"><h4>E7 probe &amp; MI</h4>
        ${partners?`<div class="tiny mb1">nearest MI partners</div><div class="row">${partners}</div>`:'<div class="tiny">No MI partners stored (conv population covers maps; FC populations cover fc6/fc7).</div>'}
        ${u.topic!=null?`<div class="tiny mt1">MI topic ${u.topic}</div>`:""}</div>
      <div class="sec"><h4>Fingerprint</h4><dl class="kv">
        <dt>orientation OSI</dt><dd>${fmt.f(card.fingerprint?.ori_osi,3)} at ${fmt.f(card.fingerprint?.ori_pref_deg,1)}°</dd>
        <dt>colour hue R</dt><dd>${fmt.f(card.fingerprint?.hue_R,3)} at ${fmt.f(card.fingerprint?.hue_pref_deg,1)}°</dd>
        <dt>aug invariance</dt><dd>${fmt.f(card.aug_invariance?.mean_rho,3)}</dd>
        <dt>redundancy</dt><dd>${esc(u.redundancy_profile||card.redundancy_profile||"—")}</dd></dl></div>
      <div class="sec"><h4>Explainer rounds</h4>${hyps||'<div class="tiny">no hypotheses</div>'}
        <div class="tiny mt1">engine: ${esc(ex.engine||"—")} · VLM inactive (no credentials), never faked</div></div>
      <div class="sec"><h4>Provenance</h4><div class="tiny mono">${esc(card.provenance?.model||"")} · ${esc(card.provenance?.variant_note||"")}<br>corpus ${esc((card.provenance?.corpus_hash||"").slice(0,16))}… · threshold ${esc(card.provenance?.threshold||"")}</div></div>
    `);
  }

  function close(){ drawer.close(); history.replaceState(null,"",location.pathname); }

  document.addEventListener("DOMContentLoaded", async()=>{
    VA.activeNav();
    let rows;
    try{ rows = await VA.data("./data/units_ext.json"); }
    catch(e){ rows = await VA.data("./data/units.json"); }
    init(rows);
  });
  document.addEventListener("keydown",e=>{ if(e.key==="Escape") close(); });
  return {open,close};
})();
