/* The cover is a small flock, not a decoration: copies of one point, drifting
   apart and coming together. Drawn cheaply, and stopped entirely when the
   reader prefers less motion or has scrolled past it. */
(() => {
  const canvas = document.getElementById("cover-swarm");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, dpr = 1, t = 0, raf = 0, visible = true;
  const N = 58;
  const pts = Array.from({ length: N }, (_, i) => ({
    a: (i / N) * Math.PI * 2,
    r: 0.18 + ((i * 37) % 100) / 240,
    s: 0.2 + ((i * 53) % 100) / 300,
    p: (i * 17) % 100,
  }));

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.72, cy = h * 0.47;
    const base = Math.min(w, h) * 0.42;
    const breath = 0.5 + 0.5 * Math.sin(t * 0.35);
    const pos = pts.map((q) => {
      const wob = 0.08 * Math.sin(t * 0.5 + q.p) + 0.04 * Math.sin(t * 0.23 + q.a * 3);
      const r = base * (q.r + wob + 0.08 * breath);
      const ang = q.a + t * 0.035 * (q.s > 0.35 ? 1 : -1);
      return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.82];
    });
    // threads between near copies
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const dx = pos[i][0] - pos[j][0], dy = pos[i][1] - pos[j][1];
        const d2 = dx * dx + dy * dy;
        if (d2 < 130 * 130) {
          const a = (1 - Math.sqrt(d2) / 130) * 0.20;
          ctx.strokeStyle = `rgba(214,196,158,${a})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(pos[i][0], pos[i][1]); ctx.lineTo(pos[j][0], pos[j][1]); ctx.stroke();
        }
      }
    }
    // one point is marked, the rest are its copies
    pos.forEach(([x, y], i) => {
      const lead = i === 0;
      ctx.beginPath();
      ctx.arc(x, y, lead ? 4.6 : 2.1, 0, Math.PI * 2);
      ctx.fillStyle = lead ? "#e0705a" : "rgba(244,237,220,.72)";
      ctx.fill();
      if (lead) {
        ctx.beginPath(); ctx.arc(x, y, 11 + 3 * Math.sin(t * 1.2), 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(224,112,90,.45)"; ctx.lineWidth = 1; ctx.stroke();
      }
    });
    // a faint ring, the edge of the possible
    ctx.beginPath();
    ctx.ellipse(cx, cy, base * 1.18, base * 0.97, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(214,196,158,.10)"; ctx.lineWidth = 1; ctx.stroke();
  }

  function tick() {
    if (!visible || document.hidden) { raf = requestAnimationFrame(tick); return; }
    t += 0.016;
    draw();
    raf = requestAnimationFrame(tick);
  }

  window.addEventListener("resize", resize);
  const io = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
  }, { threshold: 0 });
  io.observe(canvas);
  resize();
  if (reduce) { draw(); } else { raf = requestAnimationFrame(tick); }
})();
