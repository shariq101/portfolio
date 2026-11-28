/* ==========================================================================
   detection.js — the detection instruments.
   detector:  a fixed toy scene, two thresholds, precision/recall and AP.
   integral:  summed-area tables and constant-time rectangle sums.
   ========================================================================== */
(function (M) {
  "use strict";
  const U = M.ui;

  const INK = "rgba(223,229,236,.92)";
  const DIM = "rgba(223,229,236,.45)";
  const TEAL = "#63e3c3";
  const CORAL = "#ff7d6b";
  const GOLD = "#f2b25c";

  /* ------------------------------------------------------------------ boxes */

  // Normalised scene coordinates: 100 wide by 75 high.
  const GT = [
    { id: "GT1", label: "person", box: [14, 20, 30, 62] },
    { id: "GT2", label: "dog", box: [44, 40, 62, 58] },
    { id: "GT3", label: "car", box: [66, 30, 90, 52] }
  ];

  // Five detections, scores in the order the deck uses. The fourth is a
  // second box on the car: it overlaps well, but the car is already taken.
  const DET = [
    { id: "d1", score: 0.9, box: [14, 20, 30, 62] },
    { id: "d2", score: 0.81, box: [32, 6, 44, 20] },
    { id: "d3", score: 0.74, box: [67, 31, 91, 53] },
    { id: "d4", score: 0.7, box: [64, 28, 88, 50] },
    { id: "d5", score: 0.55, box: [45, 41, 61, 57] }
  ];

  function iou(a, b) {
    const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
    const iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const inter = ix * iy;
    const union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
    return union > 0 ? inter / union : 0;
  }

  // Greedy matching in score order: the highest-scoring detection takes its
  // best still-unmatched ground truth above the IoU threshold.
  function assign(rhoIoU) {
    const used = new Set();
    return DET.slice()
      .sort((a, b) => b.score - a.score)
      .map((d) => {
        let best = null;
        let bestIou = 0;
        GT.forEach((g) => {
          if (used.has(g.id)) return;
          const v = iou(d.box, g.box);
          if (v > bestIou) { bestIou = v; best = g.id; }
        });
        const tp = bestIou > rhoIoU;
        if (tp) used.add(best);
        return { id: d.id, score: d.score, box: d.box, iou: bestIou, gt: best, tp };
      });
  }

  M.widgets.detector = function (root, cfg) {
    U.head(
      root,
      cfg.title || "Two thresholds decide what the detector got right",
      cfg.hint || "a fixed toy scene · drag ρ_min and ρ_IoU"
    );
    const { canvas } = U.stage(root, 430);
    const st = { rhoMin: 0.5, rhoIoU: 0.5, hover: null, layout: null };

    function summary(rhoMin, rhoIoU) {
      const rows = assign(rhoIoU);
      const kept = rows.filter((r) => r.score >= rhoMin);
      const tp = kept.filter((r) => r.tp).length;
      const fp = kept.length - tp;
      const fn = GT.length - tp;
      const prec = kept.length ? tp / kept.length : 1;
      const rec = tp / GT.length;

      // PR polyline over prefixes of the full ranked list.
      const pts = [];
      let t = 0;
      rows.forEach((r, i) => {
        if (r.tp) t += 1;
        pts.push([t / GT.length, t / (i + 1)]);
      });
      // Area under the drawn polyline, from (0,1) through every prefix point.
      let ap = 0;
      let pr = 0;
      let pp = 1;
      pts.forEach(([r, p]) => { ap += (r - pr) * (pp + p) / 2; pr = r; pp = p; });
      return { rows, kept, tp, fp, fn, prec, rec, ap, pts, count: kept.length };
    }

    const readout = U.readout(root);
    U.note(
      root,
      "Three ground-truth boxes, five detections, one fixed toy scene. Nothing here was produced by a trained detector: " +
      "the boxes and scores are declared, and every number above is exact arithmetic on them. The shaded area is the drawn " +
      "precision–recall polyline; different AP integration conventions move it by a few hundredths."
    );
    U.controls(root, [
      { key: "rhoMin", label: "confidence threshold ρ_min", type: "range", min: 0, max: 1, step: 0.01, value: 0.5, digits: 2 },
      { key: "rhoIoU", label: "overlap threshold ρ_IoU", type: "range", min: 0.3, max: 0.95, step: 0.01, value: 0.5, digits: 2 }
    ], (k, v) => { st[k] = v; draw(); });

    canvas.addEventListener("mousemove", (e) => {
      if (!st.layout) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const L = st.layout;
      let hit = null;
      if (mx >= L.img.x && mx <= L.img.x + L.img.w && my >= L.img.y && my <= L.img.y + L.img.h) {
        const sx = (mx - L.img.x) / L.img.w;
        const sy = (my - L.img.y) / L.img.h;
        const x = sx * 100;
        const y = sy * 75;
        DET.forEach((d) => {
          const b = d.box;
          if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && d.score >= st.rhoMin) {
            hit = d.id;
          }
        });
      }
      if (hit !== st.hover) { st.hover = hit; draw(); }
    });
    canvas.addEventListener("mouseleave", () => { st.hover = null; draw(); });
    U.debounceResize(canvas, () => draw());

    function draw() {
      const { w, h, ctx } = U.fit(canvas, 430);
      ctx.clearRect(0, 0, w, h);
      const S = summary(st.rhoMin, st.rhoIoU);
      const maxIh = h - 108;
      const maxIw = w * 0.54;
      let iw = Math.min(maxIw, maxIh * (100 / 75));
      let ih = iw * 0.75;
      if (iw < 220) { iw = Math.min(maxIw, 220); ih = iw * 0.75; }
      const img = { x: 16, y: 46, w: iw, h: ih };

      // the photograph
      ctx.save();
      ctx.translate(img.x, img.y);
      M.paintScene(ctx, iw, ih);
      ctx.restore();

      const px = (x) => img.x + (x / 100) * iw;
      const py = (y) => img.y + (y / 75) * ih;
      const rectOf = (b) => ({ x: px(b[0]), y: py(b[1]), w: px(b[2]) - px(b[0]), h: py(b[3]) - py(b[1]) });

      // ground truth
      ctx.save();
      ctx.setLineDash([4, 3]);
      GT.forEach((g) => {
        const r = rectOf(g.box);
        ctx.strokeStyle = "rgba(255,255,255,.78)";
        ctx.lineWidth = 1;
        ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(255,255,255,.82)";
        ctx.font = "9px JetBrains Mono, monospace";
        ctx.fillText(g.id, r.x + 2, r.y - 3);
        ctx.setLineDash([4, 3]);
      });
      ctx.restore();

      // detections, drawn in reverse score order so the best sits on top
      const shown = S.rows.slice().sort((a, b) => a.score - b.score);
      shown.forEach((d) => {
        const r = rectOf(d.box);
        const live = d.score >= st.rhoMin;
        const hover = st.hover === d.id;
        const colour = d.tp ? TEAL : CORAL;
        ctx.save();
        ctx.globalAlpha = live ? 1 : 0.16;
        ctx.strokeStyle = colour;
        ctx.lineWidth = hover ? 2.4 : 1.4;
        ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
        // score tag
        const tag = d.score.toFixed(2);
        ctx.font = "9px JetBrains Mono, monospace";
        const tw = ctx.measureText(tag).width + 6;
        ctx.fillStyle = "rgba(12,14,18,.72)";
        ctx.fillRect(r.x, r.y + r.h + 2, tw, 12);
        ctx.fillStyle = colour;
        ctx.fillText(tag, r.x + 3, r.y + r.h + 11);
        if (hover) {
          ctx.fillStyle = "rgba(12,14,18,.82)";
          const line = `${d.id} · IoU ${d.iou.toFixed(2)} · ${d.tp ? "TP" : "FP"}`;
          const lw = ctx.measureText(line).width + 8;
          ctx.fillRect(r.x, r.y - 22, lw, 13);
          ctx.fillStyle = INK;
          ctx.fillText(line, r.x + 4, r.y - 12);
        }
        ctx.restore();
      });

      // PR plane
      const plot = { x: img.x + img.w + 34, y: img.y, w: Math.max(120, w - (img.x + img.w + 54)), h: ih };
      const sx = (r) => plot.x + r * plot.w;
      const sy = (p) => plot.y + plot.h - p * plot.h;

      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,.012)";
      ctx.fillRect(plot.x, plot.y, plot.w, plot.h);
      ctx.strokeStyle = "rgba(255,255,255,.1)";
      ctx.strokeRect(plot.x + 0.5, plot.y + 0.5, plot.w - 1, plot.h - 1);
      ctx.font = "9px JetBrains Mono, monospace";
      for (let i = 0; i <= 4; i++) {
        const gx = plot.x + (i / 4) * plot.w;
        const gy = plot.y + (i / 4) * plot.h;
        ctx.strokeStyle = "rgba(255,255,255,.05)";
        ctx.beginPath(); ctx.moveTo(gx, plot.y); ctx.lineTo(gx, plot.y + plot.h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(plot.x, gy); ctx.lineTo(plot.x + plot.w, gy); ctx.stroke();
        ctx.fillStyle = DIM;
        if (i % 2 === 0) ctx.fillText((i / 4).toFixed(1), gx - 7, plot.y + plot.h + 12);
        ctx.fillText((1 - i / 4).toFixed(1), plot.x + 4, gy - 3);
      }
      ctx.fillStyle = DIM;
      ctx.fillText("RECALL", plot.x + plot.w - 44, plot.y + plot.h + 24);
      ctx.save();
      ctx.translate(plot.x - 6, plot.y + 40);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText("PRECISION", 0, 0);
      ctx.restore();

      // area under the polyline
      ctx.beginPath();
      ctx.moveTo(sx(0), sy(0));
      ctx.lineTo(sx(0), sy(1));
      S.pts.forEach(([r, p]) => ctx.lineTo(sx(r), sy(p)));
      ctx.lineTo(sx(1), sy(0));
      ctx.closePath();
      ctx.fillStyle = "rgba(242,178,92,.14)";
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(sx(0), sy(1));
      S.pts.forEach(([r, p]) => ctx.lineTo(sx(r), sy(p)));
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.7;
      ctx.stroke();

      S.pts.forEach(([r, p]) => {
        ctx.beginPath();
        ctx.arc(sx(r), sy(p), 2.4, 0, Math.PI * 2);
        ctx.fillStyle = GOLD;
        ctx.fill();
      });

      // current operating point: the confidence threshold keeps a prefix
      const op = S.count > 0 ? S.pts[S.count - 1] : [0, 1];
      ctx.beginPath();
      ctx.arc(sx(op[0]), sy(op[1]), 5, 0, Math.PI * 2);
      ctx.fillStyle = "#0c0e12";
      ctx.fill();
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = TEAL;
      ctx.font = "9px JetBrains Mono, monospace";
      ctx.fillText("operating point", Math.min(sx(op[0]) + 7, plot.x + plot.w - 74), sy(op[1]) - 7);

      ctx.fillStyle = GOLD;
      ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText(`AP ${S.ap.toFixed(3)}`, plot.x + 6, plot.y + 13);
      ctx.restore();

      st.layout = { img, plot };

      const tpC = S.tp ? TEAL : DIM;
      const fpC = S.fp ? CORAL : DIM;
      const hoverRow = st.hover ? S.rows.find((r) => r.id === st.hover) : null;
      readout.set(
        `<span>ρ_min <b>${st.rhoMin.toFixed(2)}</b></span>` +
        `<span>ρ_IoU <b>${st.rhoIoU.toFixed(2)}</b></span>` +
        `<span>detections <b>${S.count}</b></span>` +
        `<span style="color:${tpC}">TP <b>${S.tp}</b></span>` +
        `<span style="color:${fpC}">FP <b>${S.fp}</b></span>` +
        `<span>FN <b>${S.fn}</b></span>` +
        `<span>precision <b>${S.prec.toFixed(3)}</b></span>` +
        `<span>recall <b>${S.rec.toFixed(3)}</b></span>` +
        (hoverRow
          ? `<span>${hoverRow.id} → ${hoverRow.gt || "—"} · IoU ${hoverRow.iou.toFixed(2)}</span>`
          : "")
      );
    }

    draw();
  };

  /* -------------------------------------------------------------- integral */

  const IMG = [
    [3, 2, 6, 3, 5, 4],
    [1, 4, 2, 1, 3, 3],
    [2, 5, 1, 6, 2, 4],
    [3, 1, 4, 2, 5, 1],
    [4, 2, 3, 1, 2, 6],
    [2, 6, 1, 4, 3, 2]
  ];

  function integralOf(img) {
    const n = img.length;
    const ii = [];
    for (let y = 0; y <= n; y++) {
      ii.push(new Array(n + 1).fill(0));
      for (let x = 0; x <= n; x++) {
        if (x === 0 || y === 0) continue;
        ii[y][x] = img[y - 1][x - 1] + ii[y - 1][x] + ii[y][x - 1] - ii[y - 1][x - 1];
      }
    }
    return ii;
  }

  M.widgets.integral = function (root, cfg) {
    U.head(
      root,
      cfg.title || "A rectangle sum from four numbers",
      cfg.hint || "drag on the image to choose the rectangle"
    );
    const { canvas } = U.stage(root, 330);
    const II = integralOf(IMG);
    const n = IMG.length;
    const st = { x0: 1, y0: 1, x1: 4, y1: 3, drag: false, anchor: null, layout: null };

    const readout = U.readout(root);
    U.note(
      root,
      "Four lookups replace one addition per pixel: the work is constant in the rectangle's area. " +
      "The table is built once in a single pass, with II(i,j) = II(i,j−1) + II(i−1,j) − II(i−1,j−1) + I(i,j)."
    );

    function clampRect() {
      const a = Math.min(st.x0, st.x1), b = Math.max(st.x0, st.x1);
      const c = Math.min(st.y0, st.y1), d = Math.max(st.y0, st.y1);
      st.x0 = a; st.x1 = b; st.y0 = c; st.y1 = d;
    }

    function cellFromEvent(e) {
      const L = st.layout;
      if (!L) return null;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (mx < L.a.x || mx > L.a.x + L.a.w || my < L.a.y || my > L.a.y + L.a.h) return null;
      const x = Math.floor(((mx - L.a.x) / L.a.w) * n);
      const y = Math.floor(((my - L.a.y) / L.a.h) * n);
      return { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) };
    }

    canvas.addEventListener("mousedown", (e) => {
      const c = cellFromEvent(e);
      if (!c) return;
      st.drag = true; st.anchor = c; st.x0 = st.x1 = c.x; st.y0 = st.y1 = c.y;
      draw();
    });
    canvas.addEventListener("mousemove", (e) => {
      if (!st.drag) return;
      const c = cellFromEvent(e);
      if (!c) return;
      st.x1 = c.x; st.y1 = c.y;
      clampRect();
      draw();
    });
    const end = () => { if (st.drag) { st.drag = false; clampRect(); draw(); } };
    window.addEventListener("mouseup", end);
    U.debounceResize(canvas, () => draw());

    function draw() {
      const { w, h, ctx } = U.fit(canvas, 330);
      ctx.clearRect(0, 0, w, h);

      const pad = 14;
      const cell = Math.min((w * 0.40) / n, (h - 76) / n);
      const a = { x: pad, y: 34, w: cell * n, h: cell * n };
      const bx = a.x + a.w + Math.max(26, w * 0.06);
      const b = { x: bx, y: 34, w: cell * n, h: cell * n };
      st.layout = { a, b };

      ctx.font = "9px JetBrains Mono, monospace";
      ctx.fillStyle = DIM;
      ctx.fillText("IMAGE  I", a.x, a.y - 9);
      ctx.fillText("INTEGRAL IMAGE  II", b.x, b.y - 9);

      const inSel = (x, y) => x >= st.x0 && x <= st.x1 && y >= st.y0 && y <= st.y1;

      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const px = a.x + x * cell, py = a.y + y * cell;
          ctx.fillStyle = inSel(x, y) ? "rgba(99,227,195,.22)" : "rgba(255,255,255,.03)";
          ctx.fillRect(px, py, cell, cell);
          ctx.strokeStyle = "rgba(255,255,255,.10)";
          ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
          ctx.fillStyle = inSel(x, y) ? INK : "rgba(223,229,236,.62)";
          ctx.font = "11px JetBrains Mono, monospace";
          ctx.fillText(String(IMG[y][x]), px + cell / 2 - 3, py + cell / 2 + 4);
        }
      }

      // integral image, values at grid corners
      for (let y = 0; y <= n; y++) {
        for (let x = 0; x <= n; x++) {
          const cx = b.x + x * cell, cy = b.y + y * cell;
          const v = II[y][x];
          const isCorner =
            (x === st.x0 && y === st.y0) || (x === st.x1 + 1 && y === st.y0) ||
            (x === st.x0 && y === st.y1 + 1) || (x === st.x1 + 1 && y === st.y1 + 1);
          ctx.fillStyle = isCorner ? GOLD : "rgba(223,229,236,.55)";
          ctx.font = isCorner ? "600 11px JetBrains Mono, monospace" : "10px JetBrains Mono, monospace";
          ctx.fillText(String(v), cx + 3, cy + 11);
          ctx.fillStyle = "rgba(255,255,255,.22)";
          ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
        }
      }

      // selection rectangle over the integral image
      ctx.save();
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(b.x + st.x0 * cell, b.y + st.y0 * cell, (st.x1 - st.x0 + 1) * cell, (st.y1 - st.y0 + 1) * cell);
      ctx.restore();

      const A = II[st.y1 + 1][st.x1 + 1];
      const B = II[st.y0][st.x1 + 1];
      const C = II[st.y1 + 1][st.x0];
      const D = II[st.y0][st.x0];
      const sum = A - B - C + D;
      let brute = 0;
      for (let y = st.y0; y <= st.y1; y++) for (let x = st.x0; x <= st.x1; x++) brute += IMG[y][x];

      ctx.fillStyle = INK;
      ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText("A", b.x + (st.x1 + 1) * cell + 4, b.y + (st.y1 + 1) * cell + 12);
      ctx.fillText("B", b.x + (st.x1 + 1) * cell + 4, b.y + st.y0 * cell - 4);
      ctx.fillText("C", b.x + st.x0 * cell - 11, b.y + (st.y1 + 1) * cell + 12);
      ctx.fillText("D", b.x + st.x0 * cell - 11, b.y + st.y0 * cell - 4);

      readout.set(
        `<span>rectangle <b>${st.x1 - st.x0 + 1}×${st.y1 - st.y0 + 1}</b></span>` +
        `<span>II_A <b>${A}</b></span><span>II_B <b>${B}</b></span>` +
        `<span>II_C <b>${C}</b></span><span>II_D <b>${D}</b></span>` +
        `<span>II_A − II_B − II_C + II_D = <b>${sum}</b></span>` +
        `<span>pixel sum <b>${brute}</b></span>`
      );
    }

    draw();
  };
})(window.ML4CV);
