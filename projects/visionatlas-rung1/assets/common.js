/* shared helpers: fetch cache, formatting, tiny SVG charts, drawer */
const VA = (() => {
  const cache = new Map();
  async function data(url){
    if(!cache.has(url)) cache.set(url, await fetch(url).then(r=>{if(!r.ok) throw new Error(url+" "+r.status); return r.json();}));
    return cache.get(url);
  }
  const fmt = {
    n(v,d=0){ if(v==null||Number.isNaN(v)) return "—"; return Number(v).toLocaleString("en-US",{maximumFractionDigits:d,minimumFractionDigits:d}); },
    f(v,d=2){ if(v==null||Number.isNaN(v)) return "—"; return Number(v).toFixed(d); },
    pct(v,d=1){ if(v==null||Number.isNaN(v)) return "—"; return (100*v).toFixed(d)+"%"; },
    bits(v,d=2){ return (v==null?"—":Number(v).toFixed(d)); },
    id(u){ const p=u.split("/"); return p[1]+" · "+p[2]; },
    grade(g){ return `<span class="pill ${g}">${g}</span>`; }
  };
  const el = (tag, attrs={}, html=null) => {
    const n=document.createElement(tag);
    for(const [k,v] of Object.entries(attrs)){ if(k==="class") n.className=v; else n.setAttribute(k,v); }
    if(html!=null) n.innerHTML=html;
    return n;
  };
  // ---- tiny SVG chart primitives -------------------------------------------
  const NS="http://www.w3.org/2000/svg";
  function svg(w,h,cls="chart"){
    const s=document.createElementNS(NS,"svg");
    s.setAttribute("viewBox",`0 0 ${w} ${h}`); s.setAttribute("class",cls);
    s.setAttribute("preserveAspectRatio","xMidYMid meet"); return s;
  }
  function node(tag,attrs,text){
    const n=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if(text!=null) n.textContent=text; return n;
  }
  function axes(s,w,h,pad,{xmax=1,ymax=1,ymin=0,xticks=null,yticks=null,xfmt=d=>fmt.f(d,2),yfmt=d=>fmt.f(d,2)}={}){
    const {l=44,r=10,t=12,b=28}=pad;
    for(const yv of (yticks||[ymin,ymin+(ymax-ymin)/2,ymax])){
      const y=t+(1-(yv-ymin)/(ymax-ymin))*(h-t-b);
      s.appendChild(node("line",{x1:l,x2:w-r,y1:y,y2:y,class:"gridline"}));
      s.appendChild(node("text",{x:l-7,y:y+3,"text-anchor":"end"},yfmt(yv)));
    }
    if(xticks) for(const [xv,lab] of xticks){
      const x=l+(xv/(xmax||1))*(w-l-r);
      s.appendChild(node("text",{x,y:h-b+15,"text-anchor":"middle"},lab));
    }
    s.appendChild(node("line",{x1:l,x2:w-r,y1:h-b,y2:h-b,class:"axis"}));
    s.appendChild(node("line",{x1:l,x2:l,y1:t,y2:h-b,class:"axis"}));
    return {l,r,t,b};
  }
  function lineChart(w,h,series,opts={}){
    const s=svg(w,h); const pad={l:44,r:14,t:14,b:30,...(opts.pad||{})};
    const ymax=opts.ymax??Math.max(...series.flatMap(x=>x.values.map(v=>v??0)))*1.08;
    const ymin=opts.ymin??0;
    const xt=opts.labels?.map((l,i)=>[i/(Math.max(opts.labels.length-1,1)),l]);
    const {l,r,t,b}=axes(s,w,h,pad,{xmax:Math.max(series[0].values.length-1,1),ymax,ymin,xticks:xt,yfmt:opts.yfmt});
    const n=Math.max(series[0].values.length-1,1);
    series.forEach(se=>{
      let d="", started=false;
      se.values.forEach((v,i)=>{ if(v==null){started=false;return;}
        const x=l+(i/n)*(w-l-r); const y=t+(1-(v-ymin)/(ymax-ymin))*(h-t-b);
        d += (started?"L":"M")+x.toFixed(1)+" "+y.toFixed(1)+" "; started=true; });
      s.appendChild(node("path",{d,fill:"none",stroke:se.color,"stroke-width":se.width||2,"stroke-dasharray":se.dash||""}));
      se.values.forEach((v,i)=>{ if(v==null) return;
        const x=l+(i/n)*(w-l-r); const y=t+(1-(v-ymin)/(ymax-ymin))*(h-t-b);
        s.appendChild(node("circle",{cx:x,cy:y,r:se.dot||2.6,fill:se.color})); });
    });
    return s;
  }
  function stackedBars(w,h,rows,keys,colors,opts={}){
    const s=svg(w,h); const pad={l:44,r:12,t:14,b:30};
    const totals=rows.map(r=>keys.reduce((a,k)=>a+(r[k]||0),0));
    const ymax=Math.max(...totals,1);
    const {l,r,t,b}=axes(s,w,h,pad,{xmax:rows.length,ymax,xticks:rows.map((r,i)=>[i+0.5,r.name])});
    const bw=(w-l-r)/rows.length*0.62;
    rows.forEach((row,i)=>{
      let y=h-b;
      const cx=l+(i+0.5)*(w-l-r)/rows.length;
      keys.forEach((k,j)=>{
        const v=row[k]||0; const hh=(v/ymax)*(h-t-b); y-=hh;
        s.appendChild(node("rect",{x:cx-bw/2,y,width:bw,height:Math.max(hh,0),fill:colors[j]}));
      });
    });
    return s;
  }
  function barChart(w,h,items,opts={}){
    const s=svg(w,h); const pad={l:44,r:12,t:14,b:opts.b||30};
    const ymax=opts.ymax??Math.max(...items.map(d=>d.value))*1.08;
    const {l,r,t,b}=axes(s,w,h,pad,{xmax:items.length,ymax,xticks:items.map((d,i)=>[i+0.5,d.label]),yfmt:opts.yfmt});
    const bw=(w-l-r)/items.length*0.58;
    items.forEach((d,i)=>{
      const cx=l+(i+0.5)*(w-l-r)/items.length;
      const hh=(d.value/ymax)*(h-t-b);
      s.appendChild(node("rect",{x:cx-bw/2,y:h-b-hh,width:bw,height:Math.max(hh,0),rx:2,fill:d.color||opts.color||"#1b6165"}));
    });
    return s;
  }
  function sparkline(values,w=90,h=22,color="#1b6165"){
    const s=svg(w,h,"chart"); const mx=Math.max(...values), mn=Math.min(...values);
    const d=values.map((v,i)=>`${i?"L":"M"}${(i/(values.length-1)*w).toFixed(1)} ${(h-2-((v-mn)/(mx-mn||1))*(h-4)).toFixed(1)}`).join(" ");
    s.appendChild(node("path",{d,fill:"none",stroke:color,"stroke-width":1.4}));
    return s;
  }
  function mount(id,node){ const e=document.getElementById(id); if(e){e.innerHTML=""; e.appendChild(node);} }
  function activeNav(){
    const p=location.pathname.split("/").pop()||"index.html";
    document.querySelectorAll(".rail .nav a, nav.top a").forEach(a=>{
      const h=(a.getAttribute("href")||"").split("/").pop()||"index.html";
      if(h===p) a.classList.add("on");
    });
  }
  function drawer(){
    const d=document.getElementById("drawer"); if(!d) return null;
    return {
      open(){ d.classList.add("open"); document.body.style.overflow="hidden"; },
      close(){ d.classList.remove("open"); document.body.style.overflow=""; },
      body(html){ document.getElementById("drawer-body").innerHTML=html; },
      head(html){ document.getElementById("drawer-head").innerHTML=html; }
    };
  }
  const CARD_LAYERS=["conv1","conv2","conv3","conv4","conv5","fc6","fc7","fc8"];
  async function card(uid){
    const [_,layer]=uid.split("/");
    const idx=parseInt(uid.match(/(?:ch|n)(\d+)$/)[1],10);
    const chunk=Math.floor(idx/512);
    return (await data(`./data/cards_${layer}_${chunk}.json`))[uid];
  }
  const stimuli=(uid,i)=>`./stimuli/${uid.replaceAll("/","_")}_${i}.jpg`;
  return {data,fmt,el,svg,node,axes,lineChart,stackedBars,barChart,sparkline,mount,activeNav,drawer,card,stimuli};
})();
