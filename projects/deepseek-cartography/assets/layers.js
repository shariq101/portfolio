/* Layer maps: one row per layer, units placed by position inside the layer.
   A subject is chosen at the top; the communities the partition assigned to that
   subject are then lit one at a time in every run, so the same subject's grouping
   can be read down the layers of three models. The same co-recruitment links the
   sphere page draws are drawn here as well: the slice's whole network faintly, the
   links between units carrying the chosen subject in paler teal, and the links
   inside the lit group in teal. */
(() => {
  const $ = (id) => document.getElementById(id);
  const HOLD = 2800;
  const TEAL = [15, 111, 102];
  let D = null, panels = [], subj = 0, step = 0, playing = true, acc = 0, last = 0;

  function makePanel(run) {
    const wrap = document.createElement("div");
    wrap.className = "panel";
    wrap.innerHTML = `
      <div class="panel-head">
        <h3>${run.name}</h3>
        <div class="sub">${run.n_layers} layers · ${run.width} · ${(run.edges || []).length} links</div>
      </div>
      <canvas aria-label="Layer map for ${run.name}: one row per layer, units placed by index"></canvas>
      <div class="panel-foot"><span class="lit">—</span></div>
      <div class="panel-foot sub2">—</div>`;
    $("lay").appendChild(wrap);
    const cv = wrap.querySelector("canvas");
    return {
      run, canvas: cv, ctx: cv.getContext("2d"),
      foot: wrap.querySelector(".lit"), foot2: wrap.querySelector(".sub2"),
      W: 300, H: 260, dpr: 1, cur: null, dirty: true,
    };
  }

  function size(p) {
    const cssW = p.canvas.clientWidth || 300;
    p.dpr = Math.min(2, window.devicePixelRatio || 1);
    p.W = cssW;
    p.H = Math.round(Math.min(320, Math.max(210, cssW * 0.78)));
    p.canvas.width = Math.round(p.W * p.dpr);
    p.canvas.height = Math.round(p.H * p.dpr);
    p.canvas.style.height = p.H + "px";
    p.dirty = true;
  }

  const subjectKey = () => D.subjects[subj].key;

  function comms(p) {
    const s = subjectKey();
    return p.run.communities.filter(c => c.subject === s).sort((a, b) => b.size - a.size);
  }

  function setStep(s) {
    step = s;
    panels.forEach(p => {
      const list = comms(p);
      if (!list.length) { p.cur = null; p.foot.textContent = "no group"; p.foot2.textContent = ""; return; }
      const c = list[step % list.length];
      p.cur = c;
      p.foot.textContent = `group ${(step % list.length) + 1} / ${list.length} · ` +
        `${c.size} units · L${c.layers[0]}–L${c.layers[1]} · ${c.links} links`;
      const units = p.run.subject_units[subjectKey()] || 0;
      const groups = p.run.subject_comms[subjectKey()] || 0;
      p.foot2.textContent = `${units} units carry ${subjectKey()} · ${groups} groups ≥ ${D.min_size}`;
      p.dirty = true;
    });
  }

  function setSubject(i) {
    subj = ((i % D.subjects.length) + D.subjects.length) % D.subjects.length;
    $("lay-subject").textContent = D.subjects[subj].label;
    document.querySelectorAll(".chip").forEach((c, k) => c.classList.toggle("on", k === subj));
    step = 0;
    setStep(0);
  }

  function draw(p) {
    p.dirty = false;
    const { ctx, W, H } = p;
    const run = p.run, rows = run.n_layers;
    ctx.setTransform(p.dpr, 0, 0, p.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const gut = 24, padT = 8, padB = 8;
    const plotW = W - gut - 6, plotH = H - padT - padB;
    const yOf = (l) => padT + ((l + 0.5) / rows) * plotH;
    const xOf = (x) => gut + x * plotW + 3;
    const stepRows = Math.ceil(rows / 8);

    // layer rules and labels
    ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    for (let l = 0; l < rows; l++) {
      const y = yOf(l);
      if (l % stepRows === 0) {
        ctx.strokeStyle = "rgba(23,20,16,0.10)";
        ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(gut, y); ctx.lineTo(W - 6, y); ctx.stroke();
        ctx.fillStyle = "rgba(23,20,16,0.45)";
        ctx.fillText("L" + l, 2, y);
      }
    }

    const c = p.cur;
    // band across the community's layer range
    if (c) {
      const y0 = padT + (c.layers[0] / rows) * plotH;
      const y1 = padT + ((c.layers[1] + 1) / rows) * plotH;
      ctx.fillStyle = "rgba(15,111,102,0.07)";
      ctx.fillRect(gut, y0, plotW + 3, y1 - y0);
    }

    const mem = c ? new Set(c.members) : new Set();
    const s = subjectKey();
    const xy = new Array(run.nodes.length);
    for (let n = 0; n < run.nodes.length; n++) {
      xy[n] = [xOf(run.nodes[n][1]), yOf(run.nodes[n][0])];
    }

    // the network: every link of the drawn slice, then the subject's, then the
    // lit group's, each pass on top of the last
    const edges = run.edges || [];
    ctx.lineWidth = 0.35;
    ctx.strokeStyle = "rgba(23,20,16,0.055)";
    ctx.beginPath();
    for (let e = 0; e < edges.length; e++) {
      const A = xy[edges[e][0]], B = xy[edges[e][1]];
      if (!A || !B) continue;
      ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]);
    }
    ctx.stroke();

    ctx.lineWidth = 0.45;
    ctx.strokeStyle = `rgba(${TEAL[0]},${TEAL[1]},${TEAL[2]},0.16)`;
    ctx.beginPath();
    for (let e = 0; e < edges.length; e++) {
      const i0 = edges[e][0], i1 = edges[e][1];
      if (run.nodes[i0][2] !== s || run.nodes[i1][2] !== s) continue;
      if (mem.has(i0) && mem.has(i1)) continue;
      ctx.moveTo(xy[i0][0], xy[i0][1]); ctx.lineTo(xy[i1][0], xy[i1][1]);
    }
    ctx.stroke();

    if (mem.size) {
      for (let e = 0; e < edges.length; e++) {
        const i0 = edges[e][0], i1 = edges[e][1], w = edges[e][2] || 0;
        if (!mem.has(i0) || !mem.has(i1)) continue;
        ctx.strokeStyle = `rgba(${TEAL[0]},${TEAL[1]},${TEAL[2]},${(0.20 + 0.34 * w).toFixed(3)})`;
        ctx.lineWidth = 0.45 + 0.7 * w;
        ctx.beginPath();
        ctx.moveTo(xy[i0][0], xy[i0][1]); ctx.lineTo(xy[i1][0], xy[i1][1]);
        ctx.stroke();
      }
    }

    for (let n = 0; n < run.nodes.length; n++) {
      const lab = run.nodes[n][2];
      const px = xy[n][0], py = xy[n][1];
      const on = mem.has(n);
      const inSubj = lab === s;
      ctx.beginPath();
      ctx.arc(px, py, on ? 2.4 : inSubj ? 1.35 : 1.0, 0, Math.PI * 2);
      ctx.fillStyle = on
        ? `rgba(${TEAL[0]},${TEAL[1]},${TEAL[2]},0.95)`
        : inSubj
          ? `rgba(${TEAL[0]},${TEAL[1]},${TEAL[2]},0.30)`
          : "rgba(23,20,16,0.15)";
      ctx.fill();
    }
    // axis captions
    ctx.fillStyle = "rgba(23,20,16,0.40)";
    ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.fillText("unit index →", W - 6, H - 2);
    ctx.textAlign = "left";
  }

  function frame(t) {
    if (!last) last = t;
    const dt = t - last; last = t;
    if (playing) acc += dt;
    if (acc >= HOLD) { acc = 0; setStep(step + 1); }
    panels.forEach(p => { if (p.dirty) draw(p); });
    requestAnimationFrame(frame);
  }

  function resize() { panels.forEach(size); }

  fetch("data/layers.json?v=2").then(r => r.json()).then(d => {
    D = d;
    panels = d.runs.map(makePanel);
    const chips = $("lay-chips");
    d.subjects.forEach((s, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = s.label;
      b.addEventListener("click", () => { acc = 0; setSubject(i); });
      chips.appendChild(b);
    });
    const ev = $("lay-step");
    ev.addEventListener("click", () => { acc = 0; setStep(step + 1); });
    $("lay-play").addEventListener("click", () => {
      playing = !playing;
      $("lay-play").textContent = playing ? "Pause" : "Play";
    });
    $("lay-note").textContent = d.note;
    resize();
    setSubject(0);
    window.addEventListener("resize", resize);
    requestAnimationFrame(frame);
  }).catch(() => {
    $("lay").innerHTML = `<p class="empty">layers.json is missing; run tools/build_layers.py.</p>`;
  });
})();
