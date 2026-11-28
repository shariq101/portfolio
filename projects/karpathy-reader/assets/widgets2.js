/* ==========================================================================
   widgets2.js — instruments, part 2
   batchnorm · attention · params · sampling · schedule · bpe
   ========================================================================== */
(function () {
  "use strict";
  const KC = (window.KC = window.KC || {});
  const W = KC.w;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ============================================================ 9. batchnorm */
  KC.registerWidget("bn", function (host) {
    let gain = 1, bias = 0, eps = 1e-5, mode = "norm";
    const N = 2000;
    let seed = 1234567;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const raw = Array.from({ length: N }, () => 1.7 + 2.4 * gauss());
    const mean = raw.reduce((a, b) => a + b, 0) / N;
    const std = Math.sqrt(raw.reduce((a, b) => a + (b - mean) ** 2, 0) / N);
    const normd = raw.map((x) => (x - mean) / Math.sqrt(std * std + eps));

    host.innerHTML = '<div class="wg-bar" id="bnbar" style="padding:0 0 10px"></div><div id="bnviz"></div>' +
      '<div class="readout" id="bnro" style="margin-top:10px"></div>' +
      '<div class="wg-note" id="bnnote"></div>';

    const bar = host.querySelector("#bnbar");
    W.pick(bar, {
      label: "show", value: 1,
      options: [{ label: "raw x", value: "raw" }, { label: "normalized", value: "norm" }, { label: "γ·x̂ + β", value: "affine" }],
      on: (v) => { mode = v; draw(); },
    });
    const gC = W.range(bar, { label: "γ gain", min: 0, max: 3, step: 0.05, value: gain, fmt: (v) => v.toFixed(2), on: (v) => { gain = v; draw(); } });
    const bC = W.range(bar, { label: "β shift", min: -3, max: 3, step: 0.1, value: bias, fmt: (v) => v.toFixed(1), on: (v) => { bias = v; draw(); } });
    const eC = W.range(bar, { label: "ε", min: 0, max: 0.01, step: 0.0005, value: eps, fmt: (v) => v.toExponential(1), on: (v) => { eps = v; draw(); } });

    function draw() {
      const vals = mode === "raw" ? raw : normd.map((x) => (mode === "affine" ? gain * x + bias : x));
      const m = vals.reduce((a, b) => a + b, 0) / N;
      const s = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / N);
      const lo = Math.min(-3, m - 3 * s), hi = Math.max(5, m + 3 * s);
      const B = 30, bins = new Array(B).fill(0);
      vals.forEach((v) => { let k = Math.floor(((v - lo) / (hi - lo)) * B); k = Math.max(0, Math.min(B - 1, k)); bins[k]++; });
      const mx = Math.max.apply(null, bins);
      const W_ = 540, H_ = 190, PL = 34, PB = 26, PT = 10, PR = 12;
      let bars = "";
      bins.forEach((c, i) => {
        const x = PL + (i / B) * (W_ - PL - PR);
        const h = (c / mx) * (H_ - PT - PB);
        bars += '<rect x="' + (x + 0.5) + '" y="' + (H_ - PB - h) + '" width="' + (W_ - PL - PR) / B - 1 + '" height="' + h + '" fill="' + (mode === "raw" ? "var(--orange)" : "var(--accent)") + '" opacity=".65" rx="1"/>';
      });
      let ticks = "";
      for (let k = 0; k <= 4; k++) {
        const v = lo + ((hi - lo) * k) / 4;
        const x = PL + ((v - lo) / (hi - lo)) * (W_ - PL - PR);
        ticks += '<line x1="' + x + '" x2="' + x + '" y1="' + (H_ - PB) + '" y2="' + (H_ - PB + 3) + '" stroke="var(--border)"/>' +
          '<text x="' + x + '" y="' + (H_ - 8) + '" text-anchor="middle" font-size="9" fill="var(--faint)">' + W.num(v, 1) + "</text>";
      }
      host.querySelector("#bnviz").innerHTML = W.svg(W_, H_, bars + ticks +
        '<line x1="' + PL + '" x2="' + (W_ - PR) + '" y1="' + (H_ - PB) + '" y2="' + (H_ - PB) + '" stroke="var(--border)"/>' +
        '<line x1="' + PL + '" x2="' + PL + '" y1="' + PT + '" y2="' + (H_ - PB) + '" stroke="var(--border)"/>');
      host.querySelector("#bnro").innerHTML =
        W.stat("mean", W.num(m, 3)) + W.stat("std", W.num(s, 3)) +
        W.stat("min / max", W.num(Math.min.apply(null, vals), 2) + " / " + W.num(Math.max.apply(null, vals), 2)) +
        W.stat("batch", N.toLocaleString());
      host.querySelector("#bnnote").innerHTML =
        mode === "raw"
          ? "The layer receives activations with whatever mean and spread the previous layer produced. A deep stack compounds that drift; the learning rate that works for one layer is wrong for the next."
          : "BatchNorm subtracts the batch mean and divides by the batch standard deviation: <code>x̂ = (x − μ) / √(σ² + ε)</code>. The batch statistics <i>are</i> the normalization — which is why train and eval differ, and why <code>running_mean</code> / <code>running_var</code> exist. γ and β then give the network back the freedom to undo it.";
    }
    draw();
  });

  /* ============================================================ 10. attention */
  KC.registerWidget("attention", function (host, cfg) {
    let causal = true, temp = 1, qsel = 4;
    const tokens = (cfg && cfg.tokens) || ["The", "cat", "sat", "on", "the", "mat"];
    const T = tokens.length, d = 8;
    let seed = 2024;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
    const X = tokens.map(() => Array.from({ length: d }, () => rnd() * 2));
    const mk = () => Array.from({ length: d }, () => Array.from({ length: d }, () => rnd() * 1.2));
    const Wq = mk(), Wk = mk(), Wv = mk();
    const mul = (x, M) => M[0].map((_, j) => x.reduce((s, v, i) => s + v * M[i][j], 0));
    const Q = X.map((x) => mul(x, Wq)), K = X.map((x) => mul(x, Wk)), Vv = X.map((x) => mul(x, Wv));
    const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

    host.innerHTML = '<div style="display:flex;gap:18px;flex-wrap:wrap">' +
      '<div style="flex:1 1 300px"><div id="atviz"></div></div>' +
      '<div style="flex:1 1 250px"><div class="kicker" style="margin-bottom:6px">attention from "' + tokens[qsel] + '"</div><div id="atrow"></div>' +
      '<div class="kicker" style="margin:14px 0 6px">output = Σⱼ aᵢⱼ vⱼ</div><div id="atout"></div></div></div>' +
      '<div class="wg-bar" id="atbar" style="padding:12px 0 0"></div>' +
      '<div class="wg-note">Six toy tokens with 8-dimensional vectors, real dot products, real softmax. Click a row to change the query. The mask is the only thing that makes this a <i>language model</i>: position 4 may look at 0–4 and nothing to its right.</div>';
    const bar = host.querySelector("#atbar");
    W.pick(bar, {
      label: "masking", value: 1,
      options: [{ label: "causal", value: "1" }, { label: "bidirectional", value: "0" }],
      on: (v) => { causal = v === "1"; draw(); },
    });
    const tC = W.range(bar, { label: "temperature", min: 0.2, max: 3, step: 0.1, value: temp, fmt: (v) => v.toFixed(1), on: (v) => { temp = v; draw(); } });
    W.btn(bar, "next query →", "ghost", () => { qsel = (qsel + 1) % T; draw(); });

    function weightsFor(i) {
      const sc = [];
      for (let j = 0; j < T; j++) {
        let s = dot(Q[i], K[j]) / Math.sqrt(d) / temp;
        if (causal && j > i) s = -Infinity;
        sc.push(s);
      }
      const mx = Math.max.apply(null, sc.filter((x) => isFinite(x)));
      let sum = 0;
      const e = sc.map((s) => (isFinite(s) ? Math.exp(s - mx) : 0));
      sum = e.reduce((a, b) => a + b, 0);
      return e.map((x) => x / sum);
    }

    function draw() {
      const attn = tokens.map((_, i) => weightsFor(i));
      const cell = 40, PADL = 44, PADT = 26, W_ = PADL + T * cell, H_ = PADT + T * cell;
      let g = "";
      for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) {
        const a = attn[i][j];
        const blocked = causal && j > i;
        g += '<rect data-i="' + i + '" data-j="' + j + '" x="' + (PADL + j * cell) + '" y="' + (PADT + i * cell) + '" width="' + (cell - 2) + '" height="' + (cell - 2) + '" rx="3" fill="' + (blocked ? "var(--surface-2)" : "rgba(88,166,255," + (0.05 + a * 0.9).toFixed(3) + ")") + '" stroke="' + (i === qsel ? "var(--violet)" : "none") + '" stroke-width=".8"/>';
        if (!blocked && a > 0.08) g += '<text x="' + (PADL + j * cell + cell / 2 - 1) + '" y="' + (PADT + i * cell + cell / 2 + 3) + '" text-anchor="middle" font-size="8.5" fill="' + (a > 0.45 ? "#17120c" : "var(--text)") + '">' + (a * 100).toFixed(0) + "</text>";
      }
      for (let i = 0; i < T; i++) {
        g += '<text x="' + (PADL - 5) + '" y="' + (PADT + i * cell + cell / 2 + 2) + '" text-anchor="end" font-size="9" fill="var(--muted)">' + tokens[i] + "</text>";
        g += '<text x="' + (PADL + i * cell + cell / 2 - 1) + '" y="' + (PADT - 7) + '" text-anchor="middle" font-size="8.5" fill="var(--faint)">' + tokens[i] + "</text>";
      }
      host.querySelector("#atviz").innerHTML = W.svg(W_, H_ + 4, g);

      const w = attn[qsel];
      host.querySelector("#atrow").innerHTML = w.map((a, j) =>
        '<div style="display:flex;align-items:center;gap:7px;margin:4px 0;font-size:11.5px"><span style="width:28px;color:var(--muted)">' + tokens[j] + "</span>" +
        '<div style="flex:1;height:7px;border-radius:3px;background:var(--surface-3);overflow:hidden"><i style="display:block;height:100%;width:' + (a * 100).toFixed(1) + '%;background:' + (causal && j > qsel ? "var(--faint)" : "var(--accent)") + '"></i></div>' +
        '<span style="width:38px;text-align:right;font-family:var(--mono);color:var(--text)">' + (a * 100).toFixed(0) + "%</span></div>"
      ).join("");
      const outv = Array.from({ length: d }, (_, k) => Vv.reduce((s, v, j) => s + attn[qsel][j] * v[k], 0));
      host.querySelector("#atout").innerHTML = '<div style="display:flex;gap:3px;flex-wrap:wrap">' +
        outv.map((v) => '<span style="font:10px var(--mono);padding:3px 4px;border-radius:3px;background:color-mix(in srgb,var(--green) ' + Math.min(45, Math.abs(v) * 30) + '%,var(--surface-2))">' + v.toFixed(2) + "</span>").join("") + "</div>";

      const el = host.querySelector("#atviz svg");
      el.querySelectorAll("rect").forEach((r) =>
        r.addEventListener("click", () => { qsel = +r.dataset.i; draw(); })
      );
    }
    draw();
  });

  /* =============================================================== 11. params */
  KC.registerWidget("params", function (host, cfg) {
    let L = (cfg && cfg.n_layer) || 12, H = (cfg && cfg.n_head) || 12, C = (cfg && cfg.n_embd) || 768,
      T = (cfg && cfg.block_size) || 1024, V = (cfg && cfg.vocab) || 50257, tied = true, bias = true;

    host.innerHTML = '<div class="wg-bar" id="pbar" style="padding:0 0 12px"></div>' +
      '<div id="pbarviz"></div><div id="ptbl"></div><div class="readout" id="pro" style="margin-top:10px"></div>' +
      '<div class="wg-note">Counted with biases, one <code>lm_head</code> tied to <code>wte</code> (GPT-2 style). The point is the shape of the budget: almost everything lives in the 12 blocks, and the embedding table is a rounding error — until <code>vocab</code> is 50k and <code>C</code> is small.</div>';

    const bar = host.querySelector("#pbar");
    W.range(bar, { label: "n_layer", min: 1, max: 48, step: 1, value: L, on: (v) => { L = v; draw(); } });
    W.range(bar, { label: "n_head", min: 1, max: 32, step: 1, value: H, on: (v) => { H = v; draw(); } });
    W.range(bar, { label: "n_embd", min: 32, max: 1600, step: 32, value: C, on: (v) => { C = v; draw(); } });
    W.range(bar, { label: "block_size", min: 64, max: 2048, step: 64, value: T, on: (v) => { T = v; draw(); } });
    W.range(bar, { label: "vocab", min: 256, max: 50304, step: 256, value: V, fmt: (v) => v.toLocaleString(), on: (v) => { V = v; draw(); } });
    const tieSeg = W.pick(bar, { label: "lm_head", value: 1, options: [{ label: "tied", value: "1" }, { label: "untied", value: "0" }], on: (v) => { tied = v === "1"; draw(); } });
    const bSeg = W.pick(bar, { label: "bias", value: 1, options: [{ label: "on", value: "1" }, { label: "off", value: "0" }], on: (v) => { bias = v === "1"; draw(); } });

    function draw() {
      const b = bias ? 1 : 0;
      const attn = 3 * C * C + 3 * C * b + C * C + C * b;
      const mlp = C * 4 * C + 4 * C * b + 4 * C * C + C * b;
      const ln = 4 * C + 4 * C * b;
      const perLayer = attn + mlp + ln;
      const blocks = perLayer * L;
      const emb = V * C + T * C;
      const head = tied ? 0 : V * C;
      const finalLn = 2 * C + 2 * C * b;
      const total = blocks + emb + head + finalLn;
      const parts = [
        { k: "transformer blocks", v: blocks, c: "var(--accent)" },
        { k: "token embedding", v: V * C, c: "var(--violet)" },
        { k: "position embedding", v: T * C, c: "var(--cyan)" },
        { k: "lm_head " + (tied ? "(tied)" : ""), v: head, c: "var(--green)" },
        { k: "final LayerNorm", v: finalLn, c: "var(--orange)" },
      ];
      let barHTML = '<div style="display:flex;height:16px;border-radius:4px;overflow:hidden;border:1px solid var(--border);margin-bottom:10px">';
      parts.forEach((p) => { if (p.v) barHTML += '<i title="' + p.k + '" style="width:' + (p.v / total) * 100 + "%;background:" + p.c + '"></i>'; });
      barHTML += "</div>";
      host.querySelector("#pbarviz").innerHTML = barHTML;

      host.querySelector("#ptbl").innerHTML =
        '<div class="tbl-wrap" style="margin:0"><table class="tbl"><thead><tr><th>component</th><th class="r" style="text-align:right">params</th><th style="text-align:right">share</th></tr></thead><tbody>' +
        '<tr><td>one block — attention</td><td style="text-align:right;font-family:var(--mono)">' + attn.toLocaleString() + "</td><td style=\"text-align:right;color:var(--muted)\">" + ((attn / perLayer) * 100).toFixed(1) + "% of block</td></tr>" +
        '<tr><td>one block — MLP</td><td style="text-align:right;font-family:var(--mono)">' + mlp.toLocaleString() + "</td><td style=\"text-align:right;color:var(--muted)\">" + ((mlp / perLayer) * 100).toFixed(1) + "%</td></tr>" +
        '<tr><td>one block — LayerNorms</td><td style="text-align:right;font-family:var(--mono)">' + ln.toLocaleString() + "</td><td style=\"text-align:right;color:var(--muted)\">" + ((ln / perLayer) * 100).toFixed(1) + "%</td></tr>" +
        '<tr><td><b>' + L + " blocks</b></td><td style=\"text-align:right;font-family:var(--mono)\"><b>" + blocks.toLocaleString() + "</b></td><td style=\"text-align:right;color:var(--muted)\">" + ((blocks / total) * 100).toFixed(1) + "%</td></tr>" +
        parts.slice(1).map((p) => '<tr><td>' + p.k + '</td><td style="text-align:right;font-family:var(--mono)">' + p.v.toLocaleString() + "</td><td style=\"text-align:right;color:var(--muted)\">" + ((p.v / total) * 100).toFixed(1) + "%</td></tr>").join("") +
        '<tr><td><b>total</b></td><td style="text-align:right;font-family:var(--mono);color:var(--accent)"><b>' + (total / 1e6).toFixed(2) + "M</b></td><td></td></tr></tbody></table></div>";
      host.querySelector("#pro").innerHTML =
        W.stat("total params", (total / 1e6).toFixed(2) + "M") +
        W.stat("non-embedding", ((total - emb) / 1e6).toFixed(2) + "M") +
        W.stat("head dim", (C / H).toFixed(0)) +
        W.stat("params / layer", (perLayer / 1e6).toFixed(2) + "M");
    }
    draw();
  });

  /* ============================================================= 12. sampling */
  KC.registerWidget("sampling", function (host) {
    const toks = ["the", "a", "of", "and", "to", "in", "then", "…"];
    const logits = [3.4, 2.2, 1.6, 1.1, 0.7, 0.2, -0.6, -2.4];
    let temp = 1, k = 8, picked = -1;
    host.innerHTML = '<div class="wg-bar" id="spbar" style="padding:0 0 10px"></div><div id="spviz"></div>' +
      '<div class="readout" id="spro" style="margin-top:10px"></div>' +
      '<div class="wg-note" id="spnote"></div>';
    const bar = host.querySelector("#spbar");
    W.range(bar, { label: "temperature", min: 0.1, max: 2, step: 0.05, value: temp, fmt: (v) => v.toFixed(2), on: (v) => { temp = v; draw(); } });
    W.range(bar, { label: "top-k", min: 1, max: 8, step: 1, value: k, on: (v) => { k = v; draw(); } });
    W.btn(bar, "Sample one token", "primary", () => {
      const p = dist();
      let r = Math.random(), i = 0;
      for (; i < p.length; i++) { r -= p[i]; if (r <= 0) break; }
      picked = Math.min(i, p.length - 1);
      draw();
    });

    function dist() {
      const z = logits.map((x) => x / temp);
      const sorted = z.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v).slice(0, k);
      const keep = new Set(sorted.map((x) => x.i));
      const mx = sorted[0].v;
      const e = z.map((v, i) => (keep.has(i) ? Math.exp(v - mx) : 0));
      const s = e.reduce((a, b) => a + b, 0);
      return e.map((x) => x / s);
    }

    function draw() {
      const p = dist();
      const mx = Math.max.apply(null, p);
      host.querySelector("#spviz").innerHTML = p.map((v, i) =>
        '<div style="display:flex;align-items:center;gap:9px;margin:5px 0;font-size:12px">' +
        '<span style="width:44px;text-align:right;font-family:var(--mono);color:' + (picked === i ? "var(--green)" : "var(--muted)") + '">' + toks[i] + "</span>" +
        '<div style="flex:1;height:16px;border-radius:3px;background:var(--surface-2);overflow:hidden;position:relative"><i style="display:block;height:100%;width:' + (v / mx) * 100 + "%;background:" + (picked === i ? "var(--green)" : "linear-gradient(90deg,var(--accent),var(--violet))") + '"></i></div>' +
        '<span style="width:52px;font-family:var(--mono);font-size:11px">' + (v * 100).toFixed(1) + "%</span></div>"
      ).join("");
      const H = -p.reduce((s, x) => s + (x > 0 ? x * Math.log(x) : 0), 0);
      host.querySelector("#spro").innerHTML =
        W.stat("kept tokens", k + " / 8") + W.stat("entropy", H.toFixed(3) + " nats") +
        W.stat("effective choices", Math.exp(H).toFixed(2)) + W.stat("p(max)", (Math.max.apply(null, p) * 100).toFixed(1) + "%");
      host.querySelector("#spnote").innerHTML =
        temp < 0.5 ? "Low temperature sharpens the distribution: the top token dominates and generation becomes repetitive but safe."
          : temp > 1.3 ? "High temperature flattens the distribution: unlikely tokens get real probability and the text derails."
            : k < 8 ? "Top-k truncates first, then renormalizes. Tokens outside the top k get <b>zero</b> probability — not a small one."
              : "Temperature divides the logits before softmax. It changes the shape of the distribution, never the ranking; top-k changes the support.";
    }
    draw();
  });

  /* ============================================================= 13. schedule */
  KC.registerWidget("schedule", function (host) {
    let maxLr = 6e-4, minLr = 6e-5, warm = 2000, iters = 600000, cur = 120000;
    host.innerHTML = '<div class="wg-bar" id="scbar" style="padding:0 0 10px"></div><div id="scviz"></div>' +
      '<div class="readout" id="scro" style="margin-top:10px"></div>' +
      '<div class="wg-note">This is nanoGPT\'s <code>get_lr</code>, exactly: linear warmup for <code>warmup_iters</code>, then a half-cosine from <code>learning_rate</code> down to <code>min_lr</code> at <code>lr_decay_iters</code>, then flat. Warmup exists because Adam\'s second-moment estimate is built from almost no data at step 1; a full-size step then is mostly noise.</div>';
    const bar = host.querySelector("#scbar");
    W.range(bar, { label: "max lr", min: 1e-5, max: 3e-3, step: 1e-5, value: maxLr, fmt: (v) => v.toExponential(1), on: (v) => { maxLr = v; draw(); } });
    W.range(bar, { label: "min lr", min: 0, max: 1e-3, step: 1e-5, value: minLr, fmt: (v) => v.toExponential(1), on: (v) => { minLr = v; draw(); } });
    W.range(bar, { label: "warmup", min: 0, max: 10000, step: 100, value: warm, on: (v) => { warm = v; draw(); } });
    W.range(bar, { label: "max iters", min: 1000, max: 600000, step: 1000, value: iters, fmt: (v) => (v / 1000).toFixed(0) + "k", on: (v) => { iters = v; draw(); } });
    const cC = W.range(bar, { label: "current step", min: 0, max: 600000, step: 1000, value: cur, fmt: (v) => (v / 1000).toFixed(0) + "k", on: (v) => { cur = v; draw(); } });
    W.btn(bar, "nanoGPT shakespeare", "ghost", () => { maxLr = 1e-3; minLr = 1e-4; warm = 100; iters = 5000; cur = 2500; cC.input.max = 600000; draw(); });

    function lrAt(it) {
      if (it < warm) return (maxLr * (it + 1)) / (warm + 1);
      if (it > iters) return minLr;
      const r = (it - warm) / Math.max(1, iters - warm);
      const coeff = 0.5 * (1 + Math.cos(Math.PI * r));
      return minLr + coeff * (maxLr - minLr);
    }

    function draw() {
      const W_ = 540, H_ = 220, PL = 54, PB = 28, PT = 12, PR = 14;
      const sx = (i) => PL + (i / iters) * (W_ - PL - PR);
      const sy = (v) => PT + (1 - v / (maxLr * 1.08 || 1)) * (H_ - PT - PB);
      const pts = [];
      const N = 300;
      for (let i = 0; i <= N; i++) pts.push([(i / N) * iters, lrAt((i / N) * iters)]);
      const path = pts.map((p, i) => (i ? "L" : "M") + sx(p[0]).toFixed(1) + " " + sy(p[1]).toFixed(1)).join(" ");
      let g = "";
      for (let k = 0; k <= 4; k++) {
        const v = (maxLr * k) / 4;
        g += '<line x1="' + PL + '" x2="' + (W_ - PR) + '" y1="' + sy(v) + '" y2="' + sy(v) + '" stroke="var(--border-soft)"/>' +
          '<text x="' + (PL - 6) + '" y="' + (sy(v) + 3) + '" text-anchor="end" font-size="9" fill="var(--faint)">' + v.toExponential(1) + "</text>";
      }
      [0, 0.25, 0.5, 0.75, 1].forEach((f) => {
        const it = f * iters;
        g += '<text x="' + sx(it) + '" y="' + (H_ - 8) + '" text-anchor="middle" font-size="9" fill="var(--faint)">' + (it >= 1000 ? (it / 1000).toFixed(0) + "k" : it.toFixed(0)) + "</text>";
      });
      g += '<line x1="' + sx(warm) + '" x2="' + sx(warm) + '" y1="' + PT + '" y2="' + (H_ - PB) + '" stroke="var(--violet)" stroke-dasharray="3 3"/>' +
        '<text x="' + (sx(warm) + 4) + '" y="' + (PT + 11) + '" font-size="9" fill="var(--violet)">warmup</text>';
      g += '<path d="' + path + '" fill="none" stroke="var(--accent)" stroke-width="2"/>';
      g += '<line x1="' + sx(cur) + '" x2="' + sx(cur) + '" y1="' + PT + '" y2="' + (H_ - PB) + '" stroke="var(--green)" stroke-opacity=".7"/>' +
        '<circle cx="' + sx(cur) + '" cy="' + sy(lrAt(cur)) + '" r="4" fill="var(--green)"/>';
      host.querySelector("#scviz").innerHTML = W.svg(W_, H_, g);
      host.querySelector("#scro").innerHTML =
        W.stat("lr at step", lrAt(cur).toExponential(2)) + W.stat("phase", cur < warm ? "warmup" : cur > iters ? "flat / min" : "cosine") +
        W.stat("decay ratio", (maxLr ? lrAt(cur) / maxLr : 0).toFixed(3)) + W.stat("steps at min", Math.max(0, iters - cur).toLocaleString());
    }
    draw();
  });

  /* ================================================================== 14. bpe */
  KC.registerWidget("bpe", function (host) {
    let text = "aaabdaaabac";
    let ids = [], merges = {}, vocab = {}, step = 0;
    let probe = "aaab";
    const enc = (s) => Array.from(new TextEncoder().encode(s));
    const key = (a, b) => a + "," + b;

    function reset() {
      ids = enc(text);
      merges = {};
      vocab = {};
      for (let i = 0; i < 256; i++) vocab[i] = [i];
      step = 0;
      draw();
    }
    function getStats(arr) {
      const st = {};
      for (let i = 0; i < arr.length - 1; i++) {
        const k = key(arr[i], arr[i + 1]);
        st[k] = (st[k] || 0) + 1;
      }
      return st;
    }
    function mergePair(arr, a, b, idx) {
      const out = [];
      for (let i = 0; i < arr.length; i++) {
        if (i < arr.length - 1 && arr[i] === a && arr[i + 1] === b) { out.push(idx); i++; }
        else out.push(arr[i]);
      }
      return out;
    }
    function topPair() {
      const st = getStats(ids);
      let best = null, bc = 0;
      Object.keys(st).forEach((k) => { if (st[k] > bc) { bc = st[k]; best = k; } });
      if (!best || bc < 2) return null;
      const [a, b] = best.split(",").map(Number);
      return { a, b, c: bc, key: best };
    }
    function doMerge() {
      const t = topPair();
      if (!t) return;
      const idx = 256 + step;
      ids = mergePair(ids, t.a, t.b, idx);
      merges[t.key] = idx;
      vocab[idx] = (vocab[t.a] || []).concat(vocab[t.b] || []);
      step++;
      draw();
    }
    function encodeText(s) {
      let arr = enc(s);
      while (arr.length >= 2) {
        const st = getStats(arr);
        let best = null, bestIdx = Infinity;
        Object.keys(st).forEach((k) => {
          const m = merges[k];
          if (m !== undefined && m < bestIdx) { bestIdx = m; best = k; }
        });
        if (best === null) break;
        const [a, b] = best.split(",").map(Number);
        arr = mergePair(arr, a, b, merges[best]);
      }
      return arr;
    }
    function showTok(id) {
      const bytes = vocab[id] || [id];
      const printable = bytes.every((b) => b >= 32 && b < 127);
      const s = printable ? String.fromCharCode.apply(null, bytes) : bytes.map((b) => "\\x" + b.toString(16).padStart(2, "0")).join("");
      return { s, printable };
    }
    function color(id) {
      const hue = (id * 47) % 360;
      return "hsla(" + hue + ",65%,55%,.22)";
    }

    host.innerHTML =
      '<div class="wg-bar" id="bpbar" style="padding:0 0 12px"><label class="ctrl" style="flex:2 1 300px"><span>training text</span>' +
      '<input type="text" id="bptext" value="' + text + '"></label></div>' +
      '<div style="display:flex;gap:18px;flex-wrap:wrap">' +
      '<div style="flex:1 1 320px"><div class="kicker" style="margin-bottom:6px">byte ids (UTF-8)</div><div id="bpids" style="margin-bottom:12px"></div>' +
      '<div class="kicker" style="margin-bottom:6px">pair counts</div><div id="bppairs"></div></div>' +
      '<div style="flex:1 1 240px"><div class="kicker" style="margin-bottom:6px">merges learned (' + "vocab = 256 + n" + ')</div><div id="bpmerges"></div>' +
      '<div class="kicker" style="margin:14px 0 6px">encode a probe</div><label class="ctrl"><input type="text" id="bpprobe" value="' + probe + '"></label>' +
      '<div id="bpprobeout" style="margin-top:8px"></div></div></div>' +
      '<div class="readout" id="bpro" style="margin-top:12px"></div>' +
      '<div class="wg-note">Byte-level BPE starts from 256 possible symbols, so <b>every</b> string is encodable — emoji, Chinese, source code. Training only learns which adjacent pairs deserve their own id. Encoding must apply merges in the order they were learned, which is why it uses the <i>lowest merge index</i>, not the most frequent pair.</div>';

    const bar = host.querySelector("#bpbar");
    const inp = host.querySelector("#bptext");
    inp.addEventListener("input", () => { text = inp.value || "abc"; reset(); });
    W.btn(bar, "Merge most frequent pair", "primary", doMerge);
    W.btn(bar, "Merge ×3", "", () => { doMerge(); doMerge(); doMerge(); });
    W.btn(bar, "Reset", "ghost", reset);
    const probeInput = host.querySelector("#bpprobe");
    probeInput.addEventListener("input", () => { probe = probeInput.value; drawProbe(); });

    function draw() {
      host.querySelector("#bpids").innerHTML = '<div style="display:flex;gap:4px;flex-wrap:wrap">' +
        ids.map((id) => {
          const t = showTok(id);
          return '<span title="id ' + id + '" style="font:11px var(--mono);padding:4px 6px;border-radius:4px;border:1px solid var(--border);background:' + color(id) + '">' + esc(t.s) + "</span>";
        }).join("") + "</div>" +
        '<div style="font-size:10.5px;color:var(--faint);margin-top:5px">' + ids.length + " tokens · " + text.length + " characters · " + enc(text).length + " bytes</div>";

      const st = getStats(ids);
      const pairs = Object.keys(st).map((k) => ({ k, c: st[k] })).sort((a, b) => b.c - a.c).slice(0, 7);
      const maxC = pairs.length ? pairs[0].c : 1;
      host.querySelector("#bppairs").innerHTML = pairs.length
        ? pairs.map((p) => {
            const [a, b] = p.k.split(",").map(Number);
            const A = showTok(a).s, B = showTok(b).s;
            return '<div style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:11.5px"><code style="min-width:74px">' + esc(A + "+" + B) + "</code>" +
              '<div style="flex:1;height:6px;border-radius:3px;background:var(--surface-3);overflow:hidden"><i style="display:block;height:100%;width:' + (p.c / maxC) * 100 + '%;background:var(--violet)"></i></div>' +
              '<span style="width:30px;text-align:right;font-family:var(--mono)">' + p.c + "</span></div>";
          }).join("")
        : '<div class="wg-note" style="margin:0">No repeated adjacent pair left at this vocabulary size.</div>';

      const ms = Object.keys(merges).map((k) => ({ k, id: merges[k] })).sort((a, b) => a.id - b.id);
      host.querySelector("#bpmerges").innerHTML = ms.length
        ? '<div style="max-height:190px;overflow:auto;border:1px solid var(--border);border-radius:6px">' + ms.map((m) => {
            const [a, b] = m.k.split(",").map(Number);
            const t = showTok(m.id);
            return '<div style="display:flex;gap:8px;align-items:center;padding:4px 8px;border-bottom:1px solid var(--border-soft);font:11px var(--mono)">' +
              '<span style="color:var(--faint)">' + m.id + "</span><span>" + esc(showTok(a).s + showTok(b).s) + "</span>" +
              '<span style="margin-left:auto;color:var(--accent)">' + esc(t.s) + "</span></div>";
          }).join("") + "</div>"
        : '<div class="wg-note" style="margin:0">No merges yet. Press the button: the most frequent adjacent pair becomes token 256.</div>';

      host.querySelector("#bpro").innerHTML =
        W.stat("ids", ids.length) + W.stat("merges", step) + W.stat("vocab size", 256 + step) + W.stat("compression", (enc(text).length / Math.max(1, ids.length)).toFixed(2) + "×");
      drawProbe();
    }
    function drawProbe() {
      const out = encodeText(probe || "");
      const el = host.querySelector("#bpprobeout");
      if (!el) return;
      el.innerHTML = '<div style="display:flex;gap:3px;flex-wrap:wrap">' +
        out.map((id) => '<span title="' + id + '" style="font:10.5px var(--mono);padding:3px 5px;border-radius:3px;border:1px solid var(--border);background:' + color(id) + '">' + esc(showTok(id).s) + "</span>").join("") +
        "</div>" + '<div style="font-size:10.5px;color:var(--faint);margin-top:4px">' + out.length + " tokens · round-trip: " + esc(new TextDecoder().decode(new Uint8Array(out.flatMap((id) => vocab[id] || [])))) + "</div>";
    }
    reset();
    probe = probe || "aaab";
    drawProbe();
  });
})();
