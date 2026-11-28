/* ==========================================================================
   widgets3.js — instruments, part 3
   utf8 · layout · tile · adam · scaling · shapes
   ========================================================================== */
(function () {
  "use strict";
  const KC = (window.KC = window.KC || {});
  const W = KC.w;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* =============================================================== 15. utf8 */
  KC.registerWidget("utf8", function (host) {
    let text = "héllo 🌍";
    host.innerHTML = '<div class="wg-bar" id="utbar" style="padding:0 0 12px"><label class="ctrl" style="flex:2 1 300px"><span>string</span>' +
      '<input type="text" id="utin" value="' + esc(text) + '"></label></div><div id="utviz"></div>' +
      '<div class="readout" id="utro" style="margin-top:10px"></div>' +
      '<div class="wg-note">A tokenizer that starts from bytes can never fail on unseen text: every Unicode string has a UTF-8 encoding. The cost is that one visible character may be 1–4 bytes, and a token boundary can fall <i>inside</i> a character — harmless for bytes, fatal for naive string slicing. GPT-2\'s vocabulary starts at 256 byte tokens for exactly this reason.</div>';
    const bar = host.querySelector("#utbar");
    const inp = host.querySelector("#utin");
    inp.addEventListener("input", () => { text = inp.value; draw(); });
    ["héllo 🌍", "naïve café", "日本語", "👩‍💻", "Ⅻ → ∞"].forEach((s) =>
      W.btn(bar, s, "ghost", () => { text = s; inp.value = s; draw(); })
    );

    function draw() {
      const cps = Array.from(text);
      const bytes = Array.from(new TextEncoder().encode(text));
      const enc = new TextEncoder();
      let rows = "";
      cps.forEach((ch) => {
        const bs = Array.from(enc.encode(ch));
        const cp = ch.codePointAt(0);
        rows += "<tr><td style=\"font-size:16px\">" + esc(ch) + "</td><td><code>U+" + cp.toString(16).toUpperCase().padStart(4, "0") + "</code></td><td><code>" +
          bs.map((b) => b.toString(16).padStart(2, "0")).join(" ") + "</code></td><td>" + bs.length + "</td><td>" + bs.map((b) => (b >= 32 && b < 127 ? esc(String.fromCharCode(b)) : "·")).join("") + "</td></tr>";
      });
      host.querySelector("#utviz").innerHTML =
        '<div style="display:flex;gap:3px;flex-wrap:wrap;margin-bottom:12px">' + bytes.map((b) => '<span class="chip" style="font-family:var(--mono);border-radius:4px;padding:3px 6px">' + b + "</span>").join("") + "</div>" +
        '<div class="tbl-wrap" style="margin:0"><table class="tbl"><thead><tr><th>char</th><th>code point</th><th>UTF-8 bytes</th><th>n</th><th>ascii?</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
      host.querySelector("#utro").innerHTML =
        W.stat("characters", cps.length) + W.stat("bytes", bytes.length) +
        W.stat("bytes / char", (bytes.length / Math.max(1, cps.length)).toFixed(2)) +
        W.stat("ASCII-only?", cps.every((c) => c.codePointAt(0) < 128) ? "yes" : "no");
    }
    draw();
  });

  /* ============================================================= 16. layout */
  KC.registerWidget("layout", function (host) {
    const V = 50257, Vp = 50304, C = 768, maxT = 1024, L = 12;
    let bytesPer = 4, sel = "qkvw";
    const T = [
      { k: "wte", shape: "Vp × C", n: Vp * C, group: "embed", note: "token embeddings, padded 50257 → 50304 (multiple of 128) so the last matmul tile is full" },
      { k: "wpe", shape: "maxT × C", n: maxT * C, group: "embed", note: "position embeddings. 1024 rows is a hard limit on context" },
      { k: "ln1w", shape: "L × C", n: L * C, group: "block", note: "LayerNorm gain before attention" },
      { k: "ln1b", shape: "L × C", n: L * C, group: "block", note: "LayerNorm shift before attention" },
      { k: "qkvw", shape: "L × 3C × C", n: L * 3 * C * C, group: "block", note: "one matrix, three stacked projections — the split(768) in minGPT cuts it into q, k, v" },
      { k: "qkvb", shape: "L × 3C", n: L * 3 * C, group: "block", note: "bias for the fused qkv projection" },
      { k: "attprojw", shape: "L × C × C", n: L * C * C, group: "block", note: "mix heads back together after attention" },
      { k: "attprojb", shape: "L × C", n: L * C, group: "block", note: "attention output bias" },
      { k: "ln2w", shape: "L × C", n: L * C, group: "block", note: "LayerNorm gain before MLP" },
      { k: "ln2b", shape: "L × C", n: L * C, group: "block", note: "LayerNorm shift before MLP" },
      { k: "fcw", shape: "L × 4C × C", n: L * 4 * C * C, group: "block", note: "MLP expansion: 768 → 3072" },
      { k: "fcb", shape: "L × 4C", n: L * 4 * C, group: "block", note: "MLP expansion bias" },
      { k: "fcprojw", shape: "L × C × 4C", n: L * C * 4 * C, group: "block", note: "MLP contraction: 3072 → 768; this is the c_proj that gets the scaled init" },
      { k: "fcprojb", shape: "L × C", n: L * C, group: "block", note: "MLP contraction bias" },
      { k: "lnfw", shape: "C", n: C, group: "final", note: "final LayerNorm gain" },
      { k: "lnfb", shape: "C", n: C, group: "final", note: "final LayerNorm shift. lm_head is tied to wte, so it is not stored twice" },
    ];
    let off = 0;
    T.forEach((t) => { t.off = off; off += t.n; });
    const total = off;
    const headerBytes = 256 * 4;

    host.innerHTML = '<div class="wg-bar" id="lybar" style="padding:0 0 12px"></div>' +
      '<div id="lybarviz"></div><div id="lytbl"></div>' +
      '<div class="readout" id="lyro" style="margin-top:10px"></div>' +
      '<div class="wg-note">This is <code>train_gpt2.c</code>\'s checkpoint, byte for byte: <b>256 ints</b> of header (magic <code>20240326</code>, version <code>3</code>, then <code>maxT, V, L, NH, C, Vp</code>), immediately followed by the 16 parameter tensors in <em>this exact order</em>. The code does not store names or shapes — it derives the offsets from the header and <code>fill_in_parameter_sizes()</code>. Get the order wrong and the model loads without error and produces garbage.</div>';

    const bar = host.querySelector("#lybar");
    W.pick(bar, { label: "precision", value: 0, options: [{ label: "fp32", value: "4" }, { label: "bf16", value: "2" }, { label: "fp16", value: "2" }], on: (v) => { bytesPer = +v; draw(); } });

    function draw() {
      const fileBytes = headerBytes + total * bytesPer;
      const groups = { embed: "var(--violet)", block: "var(--accent)", final: "var(--green)" };
      let bars = "";
      T.forEach((t) => {
        const w = (t.n / total) * 100;
        bars += '<i data-k="' + t.k + '" title="' + t.k + '" style="display:block;height:100%;width:' + w + "%;background:" + groups[t.group] + ";opacity:" + (sel === t.k ? 1 : 0.55) + ';border-right:1px solid var(--bg)"></i>';
      });
      const spans = T.filter((t) => t.n / total > 0.02).map((t) =>
        '<div style="position:absolute;left:' + ((t.off / total) * 100) + "%;width:" + ((t.n / total) * 100) + '%;font:9px var(--mono);color:var(--muted);text-align:center;top:20px">' + t.k + "</div>").join("");
      host.querySelector("#lybarviz").innerHTML =
        '<div style="position:relative;margin-bottom:26px"><div style="display:flex;height:18px;border-radius:4px;overflow:hidden;border:1px solid var(--border)">' + bars + "</div>" + spans +
        '<div style="font-size:10px;color:var(--faint);margin-top:3px">0</div><div style="font-size:10px;color:var(--faint);text-align:right;margin-top:-13px">' + (fileBytes / 1e6).toFixed(1) + " MB</div></div>";

      host.querySelector("#lytbl").innerHTML =
        '<div class="tbl-wrap" style="margin:0;max-height:260px;overflow:auto"><table class="tbl"><thead><tr><th>tensor</th><th>shape</th><th style="text-align:right">params</th><th style="text-align:right">offset (bytes)</th></tr></thead><tbody>' +
        T.map((t) =>
          '<tr data-k="' + t.k + '" style="cursor:pointer;' + (sel === t.k ? "background:var(--sel)" : "") + '"><td><code>' + t.k + "</code></td><td><code>" + t.shape + "</code></td><td style=\"text-align:right;font-family:var(--mono)\">" + t.n.toLocaleString() +
          "</td><td style=\"text-align:right;font-family:var(--mono);color:var(--muted)\">" + (headerBytes + t.off * bytesPer).toLocaleString() + "</td></tr>"
        ).join("") + "</tbody></table></div>";

      const chosen = T.find((t) => t.k === sel);
      host.querySelector("#lyro").innerHTML =
        W.stat("parameters", (total / 1e6).toFixed(2) + "M") +
        W.stat("header", headerBytes + " B") +
        W.stat("file size", (fileBytes / 1e6).toFixed(1) + " MB") +
        W.stat("tensors", "16");
      host.querySelector("#lybarviz").insertAdjacentHTML("beforeend",
        '<div class="wg-note" style="margin-top:2px"><b>' + chosen.k + "</b> — " + chosen.note + " <span style=\"color:var(--faint)\">(" + chosen.shape + ", " + chosen.n.toLocaleString() + " params, offset " + (headerBytes + chosen.off * bytesPer).toLocaleString() + ")</span></div>");

      host.querySelectorAll("#lytbl tr[data-k]").forEach((tr) => tr.addEventListener("click", () => { sel = tr.dataset.k; draw(); }));
    }
    draw();
  });

  /* =============================================================== 17. tile */
  KC.registerWidget("tile", function (host) {
    let tile = 16, hi = { ti: 1, tj: 2 }, n = 64;
    host.innerHTML = '<div class="wg-bar" id="tlbar" style="padding:0 0 12px"></div>' +
      '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start">' +
      '<div><div class="kicker">A (64 × 64)</div><canvas id="tlA" width="180" height="180" style="border:1px solid var(--border);border-radius:4px"></canvas></div>' +
      '<div style="align-self:center;font-size:18px;color:var(--faint)">×</div>' +
      '<div><div class="kicker">B (64 × 64)</div><canvas id="tlB" width="180" height="180" style="border:1px solid var(--border);border-radius:4px"></canvas></div>' +
      '<div style="align-self:center;font-size:18px;color:var(--faint)">=</div>' +
      '<div><div class="kicker">C = A·B</div><canvas id="tlC" width="180" height="180" style="border:1px solid var(--border);border-radius:4px;cursor:pointer"></canvas></div></div>' +
      '<div class="readout" id="tlro" style="margin-top:12px"></div>' +
      '<div class="wg-note">One tile of C needs one row-block of A and one column-block of B. Load them once into shared memory, and the <code>TILE_SIZE³</code> multiply-adds inside reuse each loaded value <code>TILE_SIZE</code> times. That ratio — arithmetic per byte moved — is the entire reason tiling exists, on CPU and GPU alike.</div>';

    const bar = host.querySelector("#tlbar");
    W.pick(bar, { label: "tile size", value: 1, options: [{ label: "8", value: "8" }, { label: "16", value: "16" }, { label: "32", value: "32" }], on: (v) => { tile = +v; draw(); } });

    function draw() {
      const size = 180, cell = size / n;
      const cols = ["#151210", "#1b1714"];
      [{ id: "tlA", kind: "A" }, { id: "tlB", kind: "B" }, { id: "tlC", kind: "C" }].forEach((p) => {
        const cv = host.querySelector("#" + p.id);
        const ctx = cv.getContext("2d");
        ctx.clearRect(0, 0, size, size);
        // moving diagonal-ish texture so the tiles are visible
        for (let i = 0; i < n; i += 8) for (let j = 0; j < n; j += 8) {
          ctx.fillStyle = (i / 8 + j / 8) % 2 ? "#17130f" : "#1e1915";
          ctx.fillRect(j * cell, i * cell, cell * 8, cell * 8);
        }
        ctx.strokeStyle = "rgba(255,255,255,.06)";
        for (let k = 0; k <= n; k += tile) {
          ctx.beginPath(); ctx.moveTo(k * cell, 0); ctx.lineTo(k * cell, size); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, k * cell); ctx.lineTo(size, k * cell); ctx.stroke();
        }
        if (p.kind === "A") {
          ctx.fillStyle = "rgba(88,166,255,.35)";
          ctx.fillRect(0, hi.ti * tile * cell, size, tile * cell);
        }
        if (p.kind === "B") {
          ctx.fillStyle = "rgba(188,140,255,.35)";
          ctx.fillRect(hi.tj * tile * cell, 0, tile * cell, size);
        }
        if (p.kind === "C") {
          ctx.fillStyle = "rgba(63,185,80,.55)";
          ctx.strokeStyle = "var(--green)";
          ctx.fillRect(hi.tj * tile * cell, hi.ti * tile * cell, tile * cell, tile * cell);
          ctx.strokeRect(hi.tj * tile * cell + 0.5, hi.ti * tile * cell + 0.5, tile * cell - 1, tile * cell - 1);
        }
      });
      const flops = 2 * n * n * n;
      const naiveBytes = (2 * n * n * n + n * n) * 4;
      const tiledBytes = (2 * n * n * (n / tile) + n * n) * 4;
      host.querySelector("#tlro").innerHTML =
        W.stat("C tile", "[" + hi.ti + "," + hi.tj + "]") +
        W.stat("work", (2 * tile ** 3).toLocaleString() + " FLOP") +
        W.stat("naive traffic", (naiveBytes / 1e6).toFixed(2) + " MB") +
        W.stat("tiled traffic", (tiledBytes / 1e6).toFixed(2) + " MB");
    }
    host.querySelector("#tlC").addEventListener("click", (e) => {
      const r = e.target.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      hi.tj = Math.max(0, Math.min(n / tile - 1, Math.floor(x * (n / tile))));
      hi.ti = Math.max(0, Math.min(n / tile - 1, Math.floor(y * (n / tile))));
      draw();
    });
    draw();
  });

  /* =============================================================== 18. adam */
  KC.registerWidget("adam", function (host) {
    let w = 0.8, lr = 0.05, b1 = 0.9, b2 = 0.999, wd = 0.01, t = 0, m = 0, v = 0;
    let mode = "const", hist = [[0, w]];
    host.innerHTML = '<div class="wg-bar" id="adbar" style="padding:0 0 12px"></div>' +
      '<div id="adviz"></div><div class="readout" id="adro" style="margin-top:10px"></div>' +
      '<div class="wg-note" id="adnote"></div>';

    const bar = host.querySelector("#adbar");
    W.range(bar, { label: "learning rate", min: 0.001, max: 0.2, step: 0.001, value: lr, fmt: (v) => v.toFixed(3), on: (v) => { lr = v; } });
    W.range(bar, { label: "β₁", min: 0, max: 0.99, step: 0.01, value: b1, fmt: (v) => v.toFixed(2), on: (v) => { b1 = v; } });
    W.range(bar, { label: "β₂", min: 0.9, max: 0.9999, step: 0.0001, value: b2, fmt: (v) => v.toFixed(4), on: (v) => { b2 = v; } });
    W.range(bar, { label: "weight decay", min: 0, max: 0.2, step: 0.005, value: wd, fmt: (v) => v.toFixed(3), on: (v) => { wd = v; } });
    W.pick(bar, { label: "gradient", value: 0, options: [{ label: "const", value: "const" }, { label: "noisy", value: "noisy" }, { label: "flip", value: "flip" }], on: (v) => { mode = v; } });
    W.btn(bar, "Step", "primary", () => step());
    W.btn(bar, "×10", "", () => { for (let i = 0; i < 10; i++) step(); });
    W.btn(bar, "Reset", "ghost", () => { w = 0.8; t = 0; m = 0; v = 0; hist = [[0, w]]; draw(); });

    function grad() {
      if (mode === "const") return 0.4;
      if (mode === "noisy") return 0.4 + (Math.random() - 0.5) * 1.6;
      return t % 2 ? -0.5 : 0.5;
    }
    function step() {
      const g = grad();
      t++;
      m = b1 * m + (1 - b1) * g;
      v = b2 * v + (1 - b2) * g * g;
      const mh = m / (1 - Math.pow(b1, t));
      const vh = v / (1 - Math.pow(b2, t));
      const upd = lr * (mh / (Math.sqrt(vh) + 1e-8) + wd * w);
      w -= upd;
      hist.push([t, w]);
      if (hist.length > 260) hist.shift();
      draw(g, mh, vh, upd);
    }

    function draw(g, mh, vh, upd) {
      const W_ = 540, H_ = 200, PL = 40, PB = 24, PT = 10, PR = 12;
      const xs = hist.map((h) => h[0]), ys = hist.map((h) => h[1]);
      const xmin = Math.min.apply(null, xs), xmax = Math.max(1, Math.max.apply(null, xs));
      const ymin = Math.min.apply(null, ys.concat([0])), ymax = Math.max.apply(null, ys.concat([1]));
      const sx = (x) => PL + ((x - xmin) / Math.max(1, xmax - xmin)) * (W_ - PL - PR);
      const sy = (y) => PT + (1 - (y - ymin) / Math.max(0.001, ymax - ymin)) * (H_ - PT - PB);
      let g_ = "";
      for (let k = 0; k <= 4; k++) {
        const y = ymin + ((ymax - ymin) * k) / 4;
        g_ += '<line x1="' + PL + '" x2="' + (W_ - PR) + '" y1="' + sy(y) + '" y2="' + sy(y) + '" stroke="var(--border-soft)"/>' +
          '<text x="' + (PL - 5) + '" y="' + (sy(y) + 3) + '" text-anchor="end" font-size="9" fill="var(--faint)">' + y.toFixed(2) + "</text>";
      }
      g_ += '<path d="' + hist.map((h, i) => (i ? "L" : "M") + sx(h[0]).toFixed(1) + " " + sy(h[1]).toFixed(1)).join(" ") + '" fill="none" stroke="var(--accent)" stroke-width="2"/>';
      host.querySelector("#adviz").innerHTML = W.svg(W_, H_, g_);
      host.querySelector("#adro").innerHTML =
        W.stat("step", t) + W.stat("w", w.toFixed(5)) + W.stat("m̂", (mh === undefined ? m : mh).toFixed(4)) +
        W.stat("v̂", (vh === undefined ? v : vh).toFixed(4)) + W.stat("update", (upd === undefined ? 0 : upd).toExponential(2));
      host.querySelector("#adnote").innerHTML = t === 0
        ? "Press Step. AdamW keeps two exponentially decayed averages per parameter: the gradient (momentum) and the squared gradient (scale). The bias correction divides by <code>1 − β<sup>t</sup></code> so the first steps are not tiny."
        : "At step " + t + ": <code>m = " + m.toFixed(4) + "</code>, <code>v = " + v.toFixed(5) + "</code>. The <code>m̂/√v̂</code> ratio sets a step of roughly <code>" + (Math.abs(m / (Math.sqrt(v) + 1e-8))).toFixed(2) + " × lr</code> regardless of gradient scale. Weight decay is added <i>inside</i> the bracket: it shrinks w even when the gradient is zero.";
    }
    draw();
  });

  /* ============================================================= 19. scaling */
  KC.registerWidget("scaling", function (host) {
    let exp = 20, N = 0, D = 0;
    const E = 1.69, A = 406.4, B = 410.7;
    host.innerHTML = '<div class="wg-bar" id="scbar" style="padding:0 0 12px"></div><div id="scviz"></div>' +
      '<div class="readout" id="scro" style="margin-top:10px"></div><div id="sctbl" style="margin-top:12px"></div>' +
      '<div class="wg-note">Chinchilla\'s result in one sentence: for a fixed compute budget <code>C ≈ 6ND</code>, train a <i>smaller</i> model on <i>more</i> tokens than GPT-3 did. The fit below is the paper\'s parametric loss; the dashed marker is its compute-optimal N for your budget. Real practice now deliberately overtrains (20–200+ tokens per parameter) to spend less at inference.</div>';
    const bar = host.querySelector("#scbar");
    const s = W.range(bar, { label: "compute budget (FLOPs)", min: 17, max: 26, step: 0.1, value: exp, fmt: (v) => "1e" + v.toFixed(1), on: (v) => { exp = v; calc(); } });

    function lossAt(n, d) { return E + A / Math.pow(n, 0.34) + B / Math.pow(d, 0.28); }
    function calc() {
      const C = Math.pow(10, exp);
      N = Math.sqrt(C / 120);
      D = 20 * N;
      const loss = lossAt(N, D);
      const W_ = 540, H_ = 220, PL = 52, PB = 28, PT = 12, PR = 14;
      const xlo = 7, xhi = 12.4;
      const sx = (n) => PL + ((Math.log10(n) - xlo) / (xhi - xlo)) * (W_ - PL - PR);
      const sy = (l) => PT + (1 - (l - 1.4) / 2.2) * (H_ - PT - PB);
      const pts = [];
      for (let i = 0; i <= 220; i++) {
        const lg = xlo + ((xhi - xlo) * i) / 220;
        const n = Math.pow(10, lg);
        pts.push([n, lossAt(n, C / (6 * n))]);
      }
      let g = "";
      for (let k = 0; k <= 4; k++) {
        const l = 1.4 + (2.2 * k) / 4;
        g += '<line x1="' + PL + '" x2="' + (W_ - PR) + '" y1="' + sy(l) + '" y2="' + sy(l) + '" stroke="var(--border-soft)"/>' +
          '<text x="' + (PL - 5) + '" y="' + (sy(l) + 3) + '" text-anchor="end" font-size="9" fill="var(--faint)">' + l.toFixed(1) + "</text>";
      }
      [7, 8, 9, 10, 11, 12].forEach((lg) => {
        g += '<text x="' + sx(Math.pow(10, lg)) + '" y="' + (H_ - 8) + '" text-anchor="middle" font-size="9" fill="var(--faint)">1e' + lg + "</text>";
      });
      g += '<path d="' + pts.map((p, i) => (i ? "L" : "M") + sx(p[0]).toFixed(1) + " " + sy(Math.min(3.6, p[1])).toFixed(1)).join(" ") + '" fill="none" stroke="var(--accent)" stroke-width="2"/>' +
        '<line x1="' + sx(N) + '" x2="' + sx(N) + '" y1="' + PT + '" y2="' + (H_ - PB) + '" stroke="var(--green)" stroke-dasharray="3 3"/>' +
        '<circle cx="' + sx(N) + '" cy="' + sy(loss) + '" r="4.5" fill="var(--green)"/>' +
        '<text x="' + (PL + 4) + '" y="' + (PT + 11) + '" font-size="9.5" fill="var(--muted)">loss at fixed C, varying N (D = C/6N)</text>';
      host.querySelector("#scviz").innerHTML = W.svg(W_, H_, g);
      host.querySelector("#scro").innerHTML =
        W.stat("C", "1e" + exp.toFixed(1) + " FLOP") + W.stat("N*", (N / 1e9).toFixed(1) + "B") +
        W.stat("D*", (D / 1e9).toFixed(1) + "B tokens") + W.stat("tokens / param", (D / N).toFixed(1)) +
        W.stat("predicted loss", loss.toFixed(3));

      const models = [
        ["GPT-2 124M", 124e6, 0],
        ["GPT-3 175B", 175e9, 300e9],
        ["Chinchilla 70B", 70e9, 1.4e12],
        ["LLaMA-2 7B", 7e9, 2e12],
        ["Llama-3 8B", 8e9, 15e12],
      ];
      host.querySelector("#sctbl").innerHTML =
        '<div class="tbl-wrap" style="margin:0"><table class="tbl"><thead><tr><th>model</th><th style="text-align:right">params</th><th style="text-align:right">tokens</th><th style="text-align:right">tokens/param</th></tr></thead><tbody>' +
        models.map((m) => {
          const flops = m[2] ? 6 * m[1] * m[2] : 0;
          return "<tr><td>" + m[0] + '</td><td style="text-align:right;font-family:var(--mono)">' + (m[1] / 1e9).toFixed(1) + "B</td><td style=\"text-align:right;font-family:var(--mono)\">" +
            (m[2] ? (m[2] / 1e9).toFixed(0) + "B" : "—") + '</td><td style="text-align:right;font-family:var(--mono)">' + (m[2] ? (m[2] / m[1]).toFixed(0) : "—") + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    calc();
  });

  /* ============================================================== 20. shapes */
  KC.registerWidget("shapes", function (host) {
    let m = 4, k = 3, nn = 2;
    host.innerHTML = '<div class="wg-bar" id="shbar" style="padding:0 0 12px"></div><div id="shviz"></div>' +
      '<div class="readout" id="shro" style="margin-top:10px"></div>' +
      '<div class="wg-note">The inner dimensions must match; the outer dimensions survive. PyTorch will broadcast a <code>(1, k)</code> bias across the rows, which is why a bias vector of length <code>k</code> can be added to a <code>(m, k)</code> activation — and why shape bugs are usually a missing batch dimension, not bad arithmetic.</div>';
    const bar = host.querySelector("#shbar");
    W.range(bar, { label: "m (rows of A)", min: 1, max: 8, step: 1, value: m, on: (v) => { m = v; draw(); } });
    W.range(bar, { label: "k (shared)", min: 1, max: 8, step: 1, value: k, on: (v) => { k = v; draw(); } });
    W.range(bar, { label: "n (cols of B)", min: 1, max: 8, step: 1, value: nn, on: (v) => { nn = v; draw(); } });

    function grid(rows, cols, label, color) {
      const cs = 18;
      let g = "";
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        g += '<rect x="' + (j * cs) + '" y="' + (i * cs) + '" width="' + (cs - 2) + '" height="' + (cs - 2) + '" rx="2" fill="' + color + '" opacity=".22"/>';
      }
      return '<div><div class="kicker" style="margin-bottom:5px">' + label + " (" + rows + "×" + cols + ")</div>" +
        '<svg viewBox="-1 -1 ' + (cols * cs) + " " + (rows * cs) + '" style="width:' + Math.min(200, cols * cs) + 'px">' + g + "</svg></div>";
    }
    function draw() {
      host.querySelector("#shviz").innerHTML =
        '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">' +
        grid(m, k, "A", "var(--accent)") +
        '<div style="font-size:20px;color:var(--faint)">@</div>' +
        grid(k, nn, "B", "var(--violet)") +
        '<div style="font-size:20px;color:var(--faint)">=</div>' +
        grid(m, nn, "C", "var(--green)") + "</div>";
      host.querySelector("#shro").innerHTML =
        W.stat("C shape", "(" + m + ", " + nn + ")") +
        W.stat("multiply-adds", (m * k * nn).toLocaleString()) +
        W.stat("FLOPs", (2 * m * k * nn).toLocaleString()) +
        W.stat("bias broadcast", "(1," + nn + ") → (" + m + "," + nn + ")");
    }
    draw();
  });

  KC.widgetInfo = [
    { id: "autograd", title: "The autograd engine", desc: "A real reverse-mode graph: change the inputs, step forward, step backward, and watch every gradient appear in the order <code>backward()</code> would compute it.", mod: "micrograd", les: "value-class", where: "The Value class", cfg: { compact: true } },
    { id: "function", title: "Derivative lab", desc: "Drag x along tanh, exp, ReLU, sigmoid or x². The tangent is the derivative; saturation is where gradients go to die.", mod: "micrograd", les: "gradients-in-action", where: "Gradients in action", cfg: { fn: "tanh" } },
    { id: "nll", title: "Loss from probability", desc: "−ln p, its gradient −1/p, and perplexity. The curve is why confidently wrong predictions dominate training.", mod: "makemore", les: "bigram-as-nn", where: "Bigram as a neural net", cfg: {} },
    { id: "softmax", title: "Softmax, stabilized", desc: "Add 1000 to every logit and the probabilities do not move — unless you forget to subtract the max, in which case they become NaN.", mod: "makemore", les: "cross-entropy-and-training", where: "Cross-entropy and the loop", cfg: {} },
    { id: "bigram", title: "Real bigram counts", desc: "32,033 names, 228,146 pairs, every cell counted. Click a row to inspect its next-character distribution; sample names from the matrix.", mod: "makemore", les: "counting-bigrams", where: "Bigram by counting", cfg: {} },
    { id: "bigram-nn", title: "Counting as gradient descent", desc: "Train a 27×27 softmax regression in your browser. It starts at ln 27 and converges toward the log-count matrix — the proof that counting and training are the same thing.", mod: "makemore", les: "bigram-as-nn", where: "Bigram as a neural net", cfg: {} },
    { id: "window", title: "Context window", desc: "The dataset is one string, shifted by one. Step through it and watch X and Y slide.", mod: "makemore", les: "mlp-dataset", where: "The MLP dataset", cfg: {} },
    { id: "embed", title: "One-hot vs embedding", desc: "A 27-wide selector versus a d-wide row lookup. Same math, radically different cost — and the reason <code>nn.Embedding</code> exists.", mod: "makemore", les: "mlp-forward", where: "The MLP forward pass", cfg: {} },
    { id: "bn", title: "BatchNorm", desc: "Raw activations, then normalized, then γ/β. Change ε and watch the denominator; change γ and watch the spread come back.", mod: "makemore", les: "activations-and-batchnorm", where: "Activations and BatchNorm", cfg: {} },
    { id: "attention", title: "Causal attention", desc: "Six tokens, real q·k dot products, real masked softmax. Toggle the mask and the future leaks in.", mod: "mingpt", les: "causal-self-attention", where: "Causal self-attention", cfg: {} },
    { id: "params", title: "GPT parameter budget", desc: "Change depth, width, heads, context and vocab; see exactly where 124M parameters live. Defaults reproduce GPT-2.", mod: "mingpt", les: "gpt-class", where: "The GPT class", cfg: {} },
    { id: "sampling", title: "Temperature and top-k", desc: "Two knobs, two different operations: temperature reshapes, top-k truncates and renormalizes.", mod: "mingpt", les: "generate", where: "generate()", cfg: {} },
    { id: "schedule", title: "Cosine with warmup", desc: "nanoGPT's get_lr, plotted. Drag the current step to see the exact learning rate the optimizer would use.", mod: "nanogpt", les: "lr-schedule", where: "The LR schedule", cfg: {} },
    { id: "bpe", title: "BPE, step by step", desc: "Train a byte-level tokenizer on any string you type. Merge the top pair, watch ids collapse, then encode a probe with the merge list.", mod: "tokenizer", les: "bpe-training", where: "The BPE training loop", cfg: {} },
    { id: "utf8", title: "Text is bytes", desc: "Code points, UTF-8 bytes, and where the two stop lining up. Emoji cost four bytes before any merge happens.", mod: "tokenizer", les: "utf8-bytes", where: "UTF-8 bytes", cfg: {} },
    { id: "layout", title: "GPT-2 binary layout", desc: "The actual llm.c checkpoint: 1,024-byte header, then 16 tensors in fixed order. Click a tensor to see its offset.", mod: "llmc", les: "gpt2-weights", where: "GPT-2 weights", cfg: {} },
    { id: "tile", title: "Tiled matmul", desc: "Pick a tile of C, see the A row-block and B column-block it needs. The reuse ratio is the reason for shared memory.", mod: "llmc", les: "cuda-kernels", where: "CUDA kernels", cfg: {} },
    { id: "adam", title: "AdamW arithmetic", desc: "Step a single parameter and inspect m, v, their bias corrections, and the decay term separately.", mod: "nanogpt", les: "adamw", where: "AdamW", cfg: {} },
    { id: "scaling", title: "Chinchilla budget", desc: "Spend a fixed number of FLOPs: the fit tells you how to split it between parameters and tokens. Compare with real models.", mod: "nanogpt", les: "scaling", where: "Scaling", cfg: {} },
    { id: "shapes", title: "Shape checker", desc: "A @ B with live dimensions, FLOPs and the bias broadcast that makes shape bugs so confusing.", mod: "foundations", les: "tensors-and-shapes", where: "Tensors and shapes", cfg: {} },
  ];
})();
