/* ==========================================================================
   transformers.js — attention mechanics and ViT budget instruments.
   ========================================================================== */
(function (M) {
  "use strict";
  const U = M.ui;

  function f(v, d) {
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toFixed(d == null ? 2 : d) + "G";
    if (a >= 1e6) return (v / 1e6).toFixed(d == null ? 2 : d) + "M";
    if (a >= 1e3) return (v / 1e3).toFixed(d == null ? 1 : d) + "k";
    return U.fmt(v, d == null ? 1 : d);
  }

  function dot(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  M.widgets.attention = function (root, cfg) {
    U.head(root, cfg.title || "One attention head, opened",
      cfg.hint || "scores → softmax → weighted values");
    const { canvas } = U.stage(root, 360);
    const r = U.readout(root);
    const st = Object.assign({ N: 4, dk: 8, h: 2, scale: true, causal: false }, cfg);

    function calc() {
      const N = st.N, dk = st.dk, d = dk * st.h;
      const Q = [], K = [], V = [];
      for (let i = 0; i < N; i++) {
        const q = [], k = [], v = [];
        for (let j = 0; j < dk; j++) {
          q.push(Math.sin(0.73 * (i + 1) * (j + 1)) + 0.25 * Math.cos(0.31 * j));
          k.push(Math.cos(0.41 * (i + 1) * (j + 1)) - 0.2 * Math.sin(0.17 * j));
          v.push(Math.sin(0.23 * (i + 1) + 0.51 * j));
        }
        Q.push(q); K.push(k); V.push(v);
      }
      const scale = st.scale ? Math.sqrt(dk) : 1;
      const S = [], A = [];
      for (let i = 0; i < N; i++) {
        const row = [], ar = [];
        for (let j = 0; j < N; j++) {
          row.push(st.causal && j > i ? -Infinity : dot(Q[i], K[j]) / scale);
        }
        let mx = -Infinity;
        for (const s of row) if (s > mx) mx = s;
        let sum = 0;
        for (const s of row) sum += Math.exp(s - mx);
        for (const s of row) ar.push(Math.exp(s - mx) / sum);
        S.push(row); A.push(ar);
      }
      return { N, dk, d, S, A };
    }

    function heat(ctx, x, y, n, cell, mat, mode) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const v = mat[i][j];
          let fill;
          if (v === -Infinity) fill = "rgba(255,255,255,.035)";
          else if (mode === "score") {
            const a = Math.min(1, Math.abs(v) / 3.2);
            fill = v >= 0 ? `rgba(242,178,92,${0.08 + 0.78 * a})` : `rgba(130,170,255,${0.08 + 0.78 * a})`;
          } else {
            fill = `rgba(99,227,195,${0.05 + 0.9 * v})`;
          }
          ctx.fillStyle = fill;
          ctx.fillRect(x + j * cell, y + i * cell, cell - 1.5, cell - 1.5);
          if (mode === "weight" && v > 0.18 && n <= 6) {
            ctx.fillStyle = "rgba(8,10,15,.78)";
            ctx.font = "9px JetBrains Mono, monospace";
            ctx.textAlign = "center";
            ctx.fillText(v.toFixed(2), x + (j + 0.5) * cell, y + (i + 0.62) * cell);
            ctx.textAlign = "left";
          }
        }
      }
      ctx.strokeStyle = "rgba(255,255,255,.18)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= n; i++) {
        ctx.beginPath(); ctx.moveTo(x + i * cell, y); ctx.lineTo(x + i * cell, y + n * cell); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y + i * cell); ctx.lineTo(x + n * cell, y + i * cell); ctx.stroke();
      }
    }

    function draw() {
      const { N, dk, d, S, A } = calc();
      const { w, h, ctx } = U.fit(canvas, 360);
      ctx.clearRect(0, 0, w, h);
      const gap = 56;
      const cell = Math.max(18, Math.min(34, (w - 110 - gap) / (2 * N)));
      const x0 = 58, y0 = 54;
      const x1 = x0 + N * cell + gap;
      ctx.fillStyle = "rgba(223,229,236,.55)";
      ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText("scores  QKᵀ" + (st.scale ? "/√dk" : ""), x0, y0 - 16);
      ctx.fillText("weights  softmax(S)", x1, y0 - 16);
      heat(ctx, x0, y0, N, cell, S, "score");
      heat(ctx, x1, y0, N, cell, A, "weight");
      ctx.fillStyle = "rgba(223,229,236,.35)";
      ctx.font = "9px JetBrains Mono, monospace";
      for (let i = 0; i < N; i++) {
        ctx.fillText("t" + (i + 1), x0 - 24, y0 + (i + 0.62) * cell);
        ctx.fillText("t" + (i + 1), x1 - 24, y0 + (i + 0.62) * cell);
        ctx.fillText("k" + (i + 1), x0 + (i + 0.5) * cell - 6, y0 - 4);
        ctx.fillText("k" + (i + 1), x1 + (i + 0.5) * cell - 6, y0 - 4);
      }
      const allowed = st.causal ? N * (N + 1) / 2 : N * N;
      const mem = N * N * st.h * 2;
      const params = 4 * d * d + 4 * d;
      const macs = 4 * N * d * d + 2 * N * N * d;
      ctx.fillStyle = "rgba(223,229,236,.45)";
      ctx.font = "10px JetBrains Mono, monospace";
      ctx.fillText(`N=${N} · dk=${dk} · h=${st.h} · d=${d} · ${st.causal ? "causal" : "full"}`, 58, h - 24);
      r.set(
        `<span>entries <b>${N * N}</b></span>` +
        `<span>allowed <b>${allowed}</b> (${(100 * allowed / (N * N)).toFixed(1)}%)</span>` +
        `<span>head dim <b>${dk}</b> · heads <b>${st.h}</b></span>` +
        `<span>attention params <b>${f(params)}</b></span>` +
        `<span>MACs/layer <b>${f(macs)}</b></span>` +
        `<span>score memory <b>${(mem / 1024).toFixed(1)} KB</b></span>`
      );
    }

    U.controls(root, [
      { type: "range", key: "N", label: "tokens N", min: 3, max: 6, step: 1, value: st.N, digits: 0 },
      { type: "select", key: "dk", label: "head dim dk", value: st.dk, options: [4, 8, 16, 32].map((v) => ({ label: String(v), value: v })) },
      { type: "select", key: "h", label: "heads h", value: st.h, options: [1, 2, 4, 8].map((v) => ({ label: String(v), value: v })) },
      { type: "buttons", key: "scale", label: "Scale by √dk", value: "on", options: [{ label: "On", value: "on" }, { label: "Off", value: "off" }] },
      { type: "buttons", key: "causal", label: "Mask", value: "off", options: [{ label: "Full", value: "off" }, { label: "Causal", value: "on" }] }
    ], (k, v) => {
      if (k === "scale") st.scale = v === "on";
      else if (k === "causal") st.causal = v === "on";
      else if (k === "N" || k === "dk" || k === "h") st[k] = Number(v);
      else st[k] = v;
      draw();
    });
    U.note(root, "The score matrix is N×N: every query is compared with every key. Softmax is row-wise, so each query's weights sum to one. The causal mask sets future scores to −∞ before the softmax, which becomes weight 0. d = h·dk is held fixed by the parameter count; changing h changes how the same total width is partitioned, not the QKV parameter budget. Score memory is N²·h·2 bytes at half precision, before the rest of the layer's activations.");
    U.debounceResize(canvas, draw);
    draw();
    window.addEventListener("resize", draw);
  };

  M.widgets.vit = function (root, cfg) {
    U.head(root, cfg.title || "What a ViT costs",
      cfg.hint || "tokens, attention memory, parameters and MACs");
    const stage = U.el("div", "w-stage");
    root.appendChild(stage);
    const wrap = U.el("div", "tiles");
    stage.appendChild(wrap);
    const r = U.readout(root);
    const st = Object.assign({ H: 224, P: 16, d: 768, L: 12, h: 12, classes: 1000 }, cfg);

    function calc() {
      const N = Math.pow(Math.floor(st.H / st.P), 2) + 1;
      const patch = st.P * st.P * 3 * st.d + st.d;
      const pos = N * st.d;
      const cls = st.d;
      const block = 12 * st.d * st.d + 13 * st.d;
      const finalLn = 2 * st.d;
      const head = st.d * st.classes + st.classes;
      const params = patch + pos + cls + st.L * block + finalLn + head;
      const attnMacs = 4 * N * st.d * st.d + 2 * N * N * st.d;
      const ffnMacs = 8 * N * st.d * st.d;
      const macs = st.L * (attnMacs + ffnMacs) + (N - 1) * st.P * st.P * 3 * st.d + st.d * st.classes;
      const mem = st.L * st.h * N * N * 2;
      const split = st.d % st.h === 0;
      return { N, patch, pos, cls, block, finalLn, head, params, macs, attnMacs, ffnMacs, mem, split, dk: st.d / st.h };
    }

    function render() {
      const c = calc();
      const rows = [
        ["tokens", c.N, `${Math.floor(st.H / st.P)}×${Math.floor(st.H / st.P)} + CLS`, "#f2b25c"],
        ["attention memory", c.mem / 1048576, "MB · matrices only", "#82aaff"],
        ["parameters", c.params / 1e6, "M", "#63e3c3"],
        ["MACs", c.macs / 1e9, "G · one MAC = one count", "#c3a6ff"]
      ];
      wrap.innerHTML = rows.map(([k, v, sub, col]) => {
        const shown = k === "tokens" ? v : `${U.fmt(v, 2)}`;
        const frac = k === "tokens" ? Math.min(1, v / 2000) : Math.min(1, v / (k === "parameters" ? 700 : k === "MACs" ? 60 : 80));
        return `<div class="tile"><div class="k">${k}</div>
          <div class="v">${shown} <small>${sub}</small></div>
          <div class="bar"><i style="width:${Math.max(3, frac * 100)}%;background:${col}"></i></div></div>`;
      }).join("");
      r.set(
        `<span>patches <b>${c.N - 1}</b></span>` +
        `<span>attention entries/layer <b>${c.N * c.N}</b></span>` +
        `<span>head dim <b class="${c.split ? "ok" : "bad"}">${c.split ? c.dk : "invalid"}</b></span>` +
        `<span>block params <b>${f(c.block)}</b></span>` +
        `<span>attention <b>${f(c.attnMacs)} MACs</b></span>` +
        `<span>FFN <b>${f(c.ffnMacs)} MACs</b></span>` +
        `<span>total <b>${f(c.params)} params · ${f(c.macs)} MACs</b></span>`
      );
    }

    U.controls(root, [
      { type: "select", key: "H", label: "image size", value: st.H, options: [128, 224, 384].map((v) => ({ label: String(v), value: v })) },
      { type: "select", key: "P", label: "patch P", value: st.P, options: [8, 16, 32].map((v) => ({ label: String(v), value: v })) },
      { type: "select", key: "d", label: "width d", value: st.d, options: [384, 512, 768, 1024].map((v) => ({ label: String(v), value: v })) },
      { type: "select", key: "L", label: "layers L", value: st.L, options: [6, 12, 24, 32].map((v) => ({ label: String(v), value: v })) },
      { type: "select", key: "h", label: "heads h", value: st.h, options: [6, 8, 12, 16].map((v) => ({ label: String(v), value: v })) },
      { type: "select", key: "classes", label: "classes", value: st.classes, options: [10, 100, 1000].map((v) => ({ label: String(v), value: v })) }
    ], (k, v) => { st[k] = (k === "H" || k === "P" || k === "d" || k === "L" || k === "h" || k === "classes") ? Number(v) : v; render(); });
    U.note(root, "N = (H/P)² + 1 includes the CLS token. Attention memory is h·L·N²·2 bytes at half precision and counts only the score/weight matrices, not Q, K, V, activations, gradients or optimizer state. Block parameters are 12d²+13d: 4d²+4d for MHSA, 8d²+5d for the 4× FFN, and 4d for two LayerNorms. MACs per block are 12Nd²+2N²d; the quadratic term overtakes the projections only when N is large relative to d. The total includes patch embedding and the classifier.");
    render();
    window.addEventListener("resize", render);
  };

  /* ------------------------------------------------------------ head atlas */

  /* Head families and the depth at which each is declared to peak. mu and sig
     are in normalised depth (0 = first layer, 1 = last), so the same profile
     stretches when the layer count changes. The amplitudes only set how many
     heads a family gets. Every number here is an editorial choice encoding one
     ordering (attention distance rising with depth); none was fitted to any
     checkpoint, so the atlas is a declared schematic and never a measurement. */
  const ATLAS = [
    { key: "position", name: "position", color: "#c9a227", mu: 0.06, sig: 0.16, amp: 2.8 },
    { key: "edges", name: "edges", color: "#ef8f4b", mu: 0.18, sig: 0.15, amp: 2.6 },
    { key: "colour", name: "colour", color: "#e2748a", mu: 0.30, sig: 0.17, amp: 2.0 },
    { key: "texture", name: "texture", color: "#63e3c3", mu: 0.50, sig: 0.16, amp: 2.5 },
    { key: "parts", name: "parts", color: "#82aaff", mu: 0.68, sig: 0.15, amp: 2.7 },
    { key: "objects", name: "objects", color: "#a78bfa", mu: 0.84, sig: 0.14, amp: 3.2 },
    { key: "scene", name: "scene", color: "#e9c4ff", mu: 0.96, sig: 0.11, amp: 1.3 }
  ];

  function tint(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  /* One row per layer, h head slots per row, each slot assigned a family by the
     declared profile above: a bump per family, split over the slots in the order
     the families are ranked that layer. Top ranked families get the left columns. */
  function assignHeads(L, h) {
    const rows = [];
    for (let l = 0; l < L; l++) {
      const t = L === 1 ? 0.5 : l / (L - 1);
      const w = ATLAS.map((s) => Math.max(0.02, s.amp * Math.exp(-0.5 * Math.pow((t - s.mu) / s.sig, 2))));
      const total = w.reduce((a, b) => a + b, 0);
      const raw = w.map((v) => (v / total) * h);
      const base = raw.map((v) => Math.floor(v));
      let left = h - base.reduce((a, b) => a + b, 0);
      const frac = raw.map((v, i) => [v - base[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
      for (let k = 0; left > 0; k++, left--) base[frac[k % frac.length][1]]++;
      const order = w.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1]);
      const row = [];
      order.forEach((si) => { for (let k = 0; k < base[si]; k++) row.push(si); });
      while (row.length < h) row.push(order[0]);
      rows.push(row.slice(0, h));
    }
    return rows;
  }

  /* A column run is consecutive layers that share a family in one column. It is a
     grouping this figure draws, not a cluster discovered in a trained model. */
  function columnRuns(rows) {
    const L = rows.length, h = rows[0].length, out = [];
    for (let c = 0; c < h; c++) {
      let l = 0;
      while (l < L) {
        const s = rows[l][c];
        let e = l;
        while (e + 1 < L && rows[e + 1][c] === s) e++;
        if (e > l) out.push({ col: c, s, from: l, to: e });
        l = e + 1;
      }
    }
    return out;
  }

  M.widgets.headatlas = function (root, cfg) {
    U.head(root, cfg.title || "A schematic depth atlas",
      cfg.hint || "declared, not measured · 12 layers × 12 heads");
    const { canvas } = U.stage(root, 380);
    const r = U.readout(root);
    const st = Object.assign({ L: 12, h: 12, sel: null }, cfg);
    let rows = assignHeads(st.L, st.h), runs = columnRuns(rows), hover = null, G = null;

    function counts() {
      const c = ATLAS.map(() => 0);
      rows.forEach((row) => row.forEach((s) => c[s]++));
      return c;
    }

    function readout() {
      const total = st.L * st.h;
      if (st.sel == null) {
        const c = counts();
        const top = c.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0])[0];
        r.set(
          `<span>heads <b>${total}</b> (${st.L} × ${st.h})</span>` +
          `<span>families <b>${ATLAS.length}</b></span>` +
          `<span>vertical runs <b>${runs.length}</b></span>` +
          `<span>largest <b>${ATLAS[top[1]].name}</b> · ${top[0]} heads</span>` +
          `<span>schematic <b>declared</b> · no checkpoint</span>` +
          `<span>click a cell to isolate its subject</span>`
        );
        return;
      }
      const c = counts()[st.sel], mine = runs.filter((q) => q.s === st.sel);
      const span = mine.length
        ? `L${Math.min(...mine.map((q) => q.from))}–L${Math.max(...mine.map((q) => q.to))}` : "—";
      r.set(
        `<span>subject <b>${ATLAS[st.sel].name}</b></span>` +
        `<span>heads <b>${c}</b> / ${total} (${(100 * c / total).toFixed(0)}%)</span>` +
        `<span>span <b>${span}</b></span>` +
        `<span>vertical runs <b>${mine.length}</b></span>` +
        `<span>click again to clear</span>`
      );
    }

    function draw() {
      const { w, h, ctx } = U.fit(canvas, 380);
      ctx.clearRect(0, 0, w, h);
      const bars = w > 640;
      const padL = 34, padT = 24, padB = 28, padR = bars ? 106 : 18;
      const cw = Math.max(2, (w - padL - padR) / st.h);
      const ch = Math.max(2, (h - padT - padB) / st.L);
      G = { padL, padT, cw, ch };
      const sel = st.sel;

      for (let l = 0; l < st.L; l++) {
        for (let c = 0; c < st.h; c++) {
          const s = rows[l][c];
          const dim = sel != null && sel !== s;
          ctx.fillStyle = tint(ATLAS[s].color, dim ? 0.09 : 0.82);
          ctx.fillRect(padL + c * cw + 1, padT + l * ch + 1, Math.max(1, cw - 2), Math.max(1, ch - 2));
        }
      }

      runs.forEach((q) => {
        const dim = sel != null && sel !== q.s;
        ctx.strokeStyle = tint(ATLAS[q.s].color, dim ? 0.12 : 0.95);
        ctx.lineWidth = sel != null && sel === q.s ? 1.8 : 1;
        ctx.strokeRect(padL + q.col * cw + 0.5, padT + q.from * ch + 0.5,
          Math.max(1, cw - 1), Math.max(1, (q.to - q.from + 1) * ch - 1));
      });

      if (hover) {
        ctx.strokeStyle = "rgba(255,253,248,.95)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(padL + hover.c * cw + 1.5, padT + hover.l * ch + 1.5,
          Math.max(1, cw - 3), Math.max(1, ch - 3));
      }

      ctx.fillStyle = "rgba(223,229,236,.55)";
      ctx.font = "9px JetBrains Mono, monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const stepL = st.L <= 12 ? 1 : st.L <= 16 ? 2 : 3;
      for (let l = 0; l < st.L; l += stepL) ctx.fillText("L" + l, padL - 6, padT + (l + 0.5) * ch);

      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const stepC = st.h <= 12 ? 1 : 2;
      for (let c = 0; c < st.h; c += stepC) {
        ctx.fillText("h" + c, padL + (c + 0.5) * cw, padT + st.L * ch + 7);
      }

      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(223,229,236,.4)";
      ctx.fillText("layer", 2, 6);
      ctx.textAlign = "right";
      ctx.fillText("head slot", padL + st.h * cw, 6);

      if (bars) {
        const bx = w - padR + 20, bw = padR - 38;
        ctx.textAlign = "left";
        ctx.fillStyle = "rgba(223,229,236,.4)";
        ctx.fillText("families", bx, 6);
        for (let l = 0; l < st.L; l++) {
          const fam = new Set(rows[l]).size / ATLAS.length;
          ctx.fillStyle = "rgba(255,253,248,.12)";
          ctx.fillRect(bx, padT + l * ch + ch * 0.2, bw, Math.max(1, ch * 0.6));
          ctx.fillStyle = "rgba(99,227,195,.7)";
          ctx.fillRect(bx, padT + l * ch + ch * 0.2, Math.max(2, bw * fam), Math.max(1, ch * 0.6));
        }
      }
    }

    U.controls(root, [
      { type: "select", key: "L", label: "layers", value: st.L, options: [6, 12, 24].map((v) => ({ label: String(v), value: v })) },
      { type: "select", key: "h", label: "heads per layer", value: st.h, options: [6, 8, 12, 16].map((v) => ({ label: String(v), value: v })) }
    ], (k, v) => {
      st[k] = Number(v);
      rows = assignHeads(st.L, st.h);
      runs = columnRuns(rows);
      hover = null;
      draw();
      readout();
    });

    const bar = U.el("div", "w-controls");
    const ctrl = U.el("div", "ctrl");
    ctrl.style.gridColumn = "1 / -1";
    ctrl.appendChild(U.el("div", "ctrl-label", "<span>subject</span>"));
    const chipRow = U.el("div", "btn-row");
    ctrl.appendChild(chipRow);
    bar.appendChild(ctrl);
    root.appendChild(bar);

    const all = U.el("button", "btn on", "all subjects");
    all.type = "button";
    chipRow.appendChild(all);
    const chips = ATLAS.map((s) => {
      const b = U.el("button", "btn", `<span style="color:${s.color}">●</span> ${s.name}`);
      b.type = "button";
      b.onclick = () => pick(ATLAS.indexOf(s));
      chipRow.appendChild(b);
      return b;
    });

    function pick(i) {
      st.sel = (i == null || i === st.sel) ? null : i;
      all.classList.toggle("on", st.sel == null);
      chips.forEach((b, k) => b.classList.toggle("on", st.sel === k));
      hover = null;
      draw();
      readout();
    }
    all.onclick = () => pick(null);

    function hoverInfo(hp) {
      const s = rows[hp.l][hp.c];
      const q = runs.find((x) => x.col === hp.c && x.s === s && hp.l >= x.from && hp.l <= x.to);
      r.set(
        `<span><b>L${hp.l} · head ${hp.c}</b></span>` +
        `<span>subject <b>${ATLAS[s].name}</b></span>` +
        (q ? `<span>run <b>L${q.from}–L${q.to}</b> · ${q.to - q.from + 1} layers</span>`
           : `<span>single-layer cell</span>`) +
        `<span>click to isolate ${ATLAS[s].name}</span>`
      );
    }

    canvas.addEventListener("mousemove", (ev) => {
      if (!G) return;
      const b = canvas.getBoundingClientRect();
      const c = Math.floor((ev.clientX - b.left - G.padL) / G.cw);
      const l = Math.floor((ev.clientY - b.top - G.padT) / G.ch);
      if (c < 0 || l < 0 || c >= st.h || l >= st.L) {
        if (hover) { hover = null; draw(); readout(); }
        return;
      }
      if (hover && hover.c === c && hover.l === l) return;
      hover = { c, l };
      draw();
      hoverInfo(hover);
    });

    canvas.addEventListener("mouseleave", () => {
      if (!hover) return;
      hover = null;
      draw();
      readout();
    });

    canvas.addEventListener("click", () => {
      if (!hover) return;
      pick(rows[hover.l][hover.c]);
    });

    U.note(root, "One cell is one head: twelve rows of layers, twelve head slots per row, 144 heads for ViT-B. Colour is the subject a head is <em>declared</em> to serve. A vertical run is only consecutive layers that share a subject in one column, drawn by this figure — it is not a cluster found in a checkpoint, and it is not evidence that a computation persists with depth. The declaration behind the figure is a single ordering: attention distance grows with depth, boundary and colour early, texture and parts in the middle, object-level and CLS-facing heads last. Each subject is a bump with a declared peak depth and width; those parameters are editorial choices that encode the ordering. The bars count declared families per layer, so a wide bar is a layer given several jobs at once. Changing the depth or the head count restretches the same profiles. Read the atlas as a list of hypotheses about where to intervene — the intervention is the evidence.");

    readout();
    draw();
    window.addEventListener("resize", () => draw());
  };
})(window.ML4CV);
