/* Three-run co-recruitment animation.
   Each panel is a sphere of units grouped into caps by domain. One label is held
   for a few seconds; while it is held, that domain's units and the links between
   them are lit in every panel, and the rest of each sphere stays dim. The spheres
   rotate continuously, so the lit region drifts rather than sitting in place. */
(() => {
  const $ = (id) => document.getElementById(id);
  const HOLD = 4500;
  const TILT = -0.36;
  let D = null, panels = [], idx = 0, playing = true, acc = 0, last = 0, reduced = false;

  try {
    reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { reduced = false; }

  function fib(n) {
    const pts = [], gr = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = gr * i;
      pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    return pts;
  }

  /* One cap per domain, its units scattered inside the cap, so a label lights a
     contiguous region of the ball instead of confetti. */
  function layout(nodes) {
    const byDom = new Map();
    nodes.forEach((d, i) => {
      if (!byDom.has(d)) byDom.set(d, []);
      byDom.get(d).push(i);
    });
    const doms = [...byDom.keys()].sort();
    const centers = fib(Math.max(1, doms.length));
    const pos = new Array(nodes.length);
    doms.forEach((d, k) => {
      const c = centers[k] || [0, 1, 0];
      const list = byDom.get(d);
      const sub = fib(Math.max(1, list.length));
      list.forEach((ni, m) => {
        const s = sub[m];
        const x = c[0] + 0.46 * s[0], y = c[1] + 0.46 * s[1], z = c[2] + 0.46 * s[2];
        const L = Math.hypot(x, y, z) || 1;
        pos[ni] = [x / L, y / L, z / L];
      });
    });
    return pos;
  }

  function makePanel(run, i) {
    const wrap = document.createElement("div");
    wrap.className = "panel";
    wrap.innerHTML = `
      <div class="panel-head">
        <h3>${run.name}</h3>
        <div class="sub">${run.note}</div>
      </div>
      <canvas aria-label="Co-recruitment sphere for ${run.name}"></canvas>
      <div class="panel-foot"><span class="lit">—</span></div>`;
    $("cmp").appendChild(wrap);
    const cv = wrap.querySelector("canvas");
    return {
      run, canvas: cv, ctx: cv.getContext("2d"),
      pos: layout(run.nodes), phase: i * 1.15,
      foot: wrap.querySelector(".lit"), W: 300, H: 300, dpr: 1,
      activeNodes: [], activeEdges: [],
    };
  }

  function size(p) {
    const cssW = p.canvas.clientWidth || 300;
    p.dpr = Math.min(2, window.devicePixelRatio || 1);
    p.W = cssW;
    p.H = cssW;
    p.canvas.width = Math.round(cssW * p.dpr);
    p.canvas.height = Math.round(cssW * p.dpr);
  }

  function setLabel(i) {
    idx = ((i % D.labels.length) + D.labels.length) % D.labels.length;
    const key = D.labels[idx].key;
    $("cmp-label").textContent = D.labels[idx].label;
    document.querySelectorAll(".chip").forEach((c, k) => c.classList.toggle("on", k === idx));
    panels.forEach(p => {
      const nodes = p.run.nodes;
      p.activeNodes = [];
      for (let k = 0; k < nodes.length; k++) if (nodes[k] === key) p.activeNodes.push(k);
      const set = new Set(p.activeNodes);
      p.activeEdges = p.run.edges.filter(e => set.has(e[0]) && set.has(e[1]));
      const c = (p.run.counts || {})[key] || { units: 0, links: 0 };
      p.foot.textContent = `${c.units} units · ${c.links} links inside the domain`;
    });
  }

  function draw(p, t) {
    const { ctx, W, H } = p;
    ctx.setTransform(p.dpr, 0, 0, p.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const rot = reduced ? 0.6 : t * 0.00016 + p.phase;
    const cosY = Math.cos(rot), sinY = Math.sin(rot);
    const cosX = Math.cos(TILT), sinX = Math.sin(TILT);
    const R = Math.min(W, H) * 0.375;
    const proj = (v) => {
      let x = v[0] * cosY + v[2] * sinY;
      let z = -v[0] * sinY + v[2] * cosY;
      let y = v[1] * cosX - z * sinX;
      z = v[1] * sinX + z * cosX;
      const s = 2.6 / (2.6 + z);
      return [W / 2 + x * R * s, H / 2 + y * R * s, z, s];
    };

    const active = new Set(p.activeNodes);
    const xy = new Array(p.pos.length);
    for (let i = 0; i < p.pos.length; i++) xy[i] = proj(p.pos[i]);

    // links of the lit domain, behind the units
    for (const [a, b, w] of p.activeEdges) {
      const A = xy[a], B = xy[b];
      if (!A || !B) continue;
      ctx.strokeStyle = `rgba(15,111,102,${(0.10 + 0.34 * (w || 0)).toFixed(3)})`;
      ctx.lineWidth = 0.55 + 0.9 * (w || 0);
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    }

    // far to near, so the ball occludes itself
    const order = xy.map((_, i) => i).sort((i, j) => xy[j][2] - xy[i][2]);
    for (const i of order) {
      const q = xy[i];
      const on = active.has(i);
      const r = (on ? 2.5 : 1.15) * q[3];
      ctx.beginPath();
      ctx.arc(q[0], q[1], Math.max(0.5, r), 0, Math.PI * 2);
      ctx.fillStyle = on
        ? `rgba(15,111,102,${(0.55 + 0.45 * q[3] / 1.6).toFixed(3)})`
        : `rgba(23,20,16,${(0.22 * q[3]).toFixed(3)})`;
      ctx.fill();
    }
  }

  function frame(t) {
    if (!last) last = t;
    const dt = t - last;
    last = t;
    if (playing) acc += dt;
    if (acc >= HOLD) { acc = 0; setLabel(idx + 1); }
    panels.forEach(p => draw(p, t));
    requestAnimationFrame(frame);
  }

  function resize() { panels.forEach(size); }

  fetch("data/compare.json").then(r => r.json()).then(d => {
    D = d;
    panels = d.runs.map(makePanel);
    const chips = $("cmp-chips");
    d.labels.forEach((l, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = l.label;
      b.addEventListener("click", () => { acc = 0; setLabel(i); });
      chips.appendChild(b);
    });
    $("cmp-play").addEventListener("click", () => {
      playing = !playing;
      $("cmp-play").textContent = playing ? "Pause" : "Play";
    });
    resize();
    setLabel(0);
    window.addEventListener("resize", resize);
    requestAnimationFrame(frame);
  }).catch(() => {
    $("cmp").innerHTML = `<p class="empty">compare.json is missing; run tools/build_compare.py.</p>`;
  });
})();
