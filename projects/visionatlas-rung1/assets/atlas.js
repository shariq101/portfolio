(async () => {
  VA.activeNav();
  const {fmt} = VA;
  const units = await VA.data("./data/units_ext.json").catch(()=>VA.data("./data/units.json"));
  const cv = document.getElementById("atlas"), ctx = cv.getContext("2d");
  const tip = document.getElementById("tip"), pick = document.getElementById("pick");
  const LAYER_COLOR = {conv1:"#1b6165",conv2:"#2a7d7f",conv3:"#1f3fb8",conv4:"#5a4a8f",conv5:"#8a5a92",fc6:"#a8451d",fc7:"#b06a3d",fc8:"#7a3b46"};
  const GRADE_COLOR = {verified:"#1b6165",supported:"#1f3fb8",weak:"#7d818b",unexplained:"#bdb6a4"};
  const ROLE_COLOR = {"concept":"#1b6165","mixture":"#6a3d72","mixed":"#1f3fb8","diffuse-context":"#8a8577"};
  const CONCEPT_COLOR = {shape:"#a8451d",colour:"#7a3b46",texture:"#1b6165",none:"#d9d3c3",undefined:"#d9d3c3"};
  let mode="layer", W=0,H=0,dpr=1, view={s:1,tx:0,ty:0}, drag=null, hovered=null;
  const bounds = (()=>{
    const xs=units.map(u=>u.xy?.[0]??0), ys=units.map(u=>u.xy?.[1]??0);
    return {x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)};
  })();
  function color(u){
    if(mode==="layer") return LAYER_COLOR[u.layer]||"#888";
    if(mode==="grade") return GRADE_COLOR[u.grade]||"#888";
    if(mode==="role") return ROLE_COLOR[u.role]||"#d9d3c3";
    if(mode==="concept"){ const fam=(u.concept||"").split(":")[0]; return CONCEPT_COLOR[fam]||CONCEPT_COLOR.none; }
    if(mode==="detector") return u.detector?"#1b6165":"#d9d3c3";
    return "#888";
  }
  function resize(){
    const r=cv.getBoundingClientRect(); dpr=window.devicePixelRatio||1;
    W=r.width; H=r.height; cv.width=W*dpr; cv.height=H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
    draw();
  }
  function base(u){
    const pad=34, bw=bounds.x1-bounds.x0||1, bh=bounds.y1-bounds.y0||1;
    return [pad+(u.xy[0]-bounds.x0)/bw*(W-2*pad), pad+(1-(u.xy[1]-bounds.y0)/bh)*(H-2*pad)];
  }
  function screen(u, b){
    const cx=W/2, cy=H/2;
    return [(b[0]-cx)*view.s+cx+view.tx, (b[1]-cy)*view.s+cy+view.ty];
  }
  function draw(){
    ctx.clearRect(0,0,W,H);
    const bases=units.map(base);
    const pts=units.map((u,i)=>({u, p:screen(u,bases[i])}));
    // draw weak/unexplained first, verified last
    const order=[...pts].sort((a,b)=>(a.u.grade==="verified"?2:a.u.grade==="supported"?1:0)-(b.u.grade==="verified"?2:b.u.grade==="supported"?1:0));
    for(const {u,p} of order){
      if(p[0]<-10||p[0]>W+10||p[1]<-10||p[1]>H+10) continue;
      ctx.beginPath(); ctx.arc(p[0],p[1], u.grade==="verified"?3.4:1.9, 0, Math.PI*2);
      ctx.fillStyle=color(u); ctx.globalAlpha=u.grade==="unexplained"?0.45:0.9; ctx.fill();
    }
    ctx.globalAlpha=1;
    if(hovered){
      const p=screen(hovered, base(hovered));
      ctx.beginPath(); ctx.arc(p[0],p[1],6,0,Math.PI*2); ctx.strokeStyle="#14161c"; ctx.lineWidth=1.4; ctx.stroke();
    }
    drawLegend();
  }
  function drawLegend(){
    const lg=document.getElementById("legend");
    if(mode==="layer") lg.innerHTML=Object.entries(LAYER_COLOR).map(([k,v])=>`<span><i style="background:${v}"></i>${k}</span>`).join("");
    else if(mode==="grade") lg.innerHTML=Object.entries(GRADE_COLOR).map(([k,v])=>`<span><i style="background:${v}"></i>${k}</span>`).join("");
    else if(mode==="role") lg.innerHTML=Object.entries(ROLE_COLOR).map(([k,v])=>`<span><i style="background:${v}"></i>${k}</span>`).join("");
    else if(mode==="concept") lg.innerHTML=Object.entries(CONCEPT_COLOR).filter(([k])=>k!=="none").map(([k,v])=>`<span><i style="background:${v}"></i>${k}</span>`).join("");
    else lg.innerHTML=`<span><i style="background:#1b6165"></i>dissection detector (IoU ≥ .04)</span><span><i style="background:#d9d3c3"></i>no concept</span>`;
  }
  function nearest(mx,my){
    let best=null, bd=64;
    for(const u of units){
      const p=screen(u, base(u)); const d=(p[0]-mx)**2+(p[1]-my)**2;
      if(d<bd){bd=d; best=u;}
    }
    return best;
  }
  cv.addEventListener("mousemove",e=>{
    const r=cv.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
    if(drag){ view.tx+=mx-drag.x; view.ty+=my-drag.y; drag={x:mx,y:my,moved:true}; draw(); return; }
    const u=nearest(mx,my);
    if(u!==hovered){ hovered=u; draw();
      if(u){ tip.style.opacity=1; tip.style.left=Math.min(mx+14,W-240)+"px"; tip.style.top=(my+14)+"px";
        tip.innerHTML=`<b>${u.id}</b><br>${u.label||"—"}<br><span style="color:var(--faint)">${u.grade} · ${u.role||u.kind}${u.concept?" · "+u.concept:""}</span>`; }
      else tip.style.opacity=0;
    } else if(u){ tip.style.left=Math.min(mx+14,W-240)+"px"; tip.style.top=(my+14)+"px"; }
  });
  cv.addEventListener("mousedown",e=>{ const r=cv.getBoundingClientRect(); drag={x:e.clientX-r.left,y:e.clientY-r.top,moved:false}; });
  window.addEventListener("mouseup",e=>{
    if(drag && !drag.moved && hovered){ location.href="./census.html?unit="+encodeURIComponent(hovered.id); }
    drag=null;
  });
  cv.addEventListener("mouseleave",()=>{hovered=null; tip.style.opacity=0; draw();});
  cv.addEventListener("wheel",e=>{
    e.preventDefault(); const r=cv.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
    const f=e.deltaY<0?1.12:1/1.12; const ns=Math.max(.6,Math.min(16,view.s*f));
    view.tx=mx-W/2-(mx-W/2-view.tx)*(ns/view.s);
    view.ty=my-H/2-(my-H/2-view.ty)*(ns/view.s);
    view.s=ns; draw();
  },{passive:false});
  document.querySelectorAll(".atlasctl [data-mode]").forEach(b=>b.onclick=()=>{
    mode=b.dataset.mode; document.querySelectorAll(".atlasctl [data-mode]").forEach(x=>x.classList.toggle("on",x===b)); draw();
  });
  document.getElementById("reset").onclick=()=>{view={s:1,tx:0,ty:0}; draw();};
  window.addEventListener("resize",resize);
  resize();
})();
