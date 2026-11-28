/* ============================================================
   The Measurement Engine — interactive instruments.
   Every widget computes from a model of the mechanism it shows.
   No external libraries, no network.
   ============================================================ */
(function () {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fmt = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "—");
  const pct = (x, d = 1) => fmt(x * 100, d) + "%";

  function el(tag, attrs = {}, html) {
    const n = document.createElement(tag);
    for (const k in attrs) {
      if (k === "class") n.className = attrs[k];
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), attrs[k]);
      else if (k === "html") n.innerHTML = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    if (html != null) n.innerHTML = html;
    return n;
  }
  function sv(tag, attrs = {}) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function svg(w, h, cls = "chart") {
    const s = sv("svg", { viewBox: `0 0 ${w} ${h}`, class: cls, role: "img" });
    s.style.minWidth = "0";
    return s;
  }
  /* deterministic RNG so every reader sees the same figure */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const sum = a => a.reduce((x, y) => x + y, 0);
  const mean = a => sum(a) / a.length;

  /* ------------------------------------------------------------
     Shell helper: build a widget frame from a spec
     ------------------------------------------------------------ */
  function frame(root, title, sub) {
    root.innerHTML = "";
    const head = el("div", { class: "w-head" });
    head.appendChild(el("b", {}, title));
    head.appendChild(el("span", {}, sub));
    const body = el("div", { class: "w-body" });
    root.appendChild(head);
    root.appendChild(body);
    return body;
  }
  function controlPanel(body, cls = "ctl") {
    const p = el("div", { class: cls });
    body.appendChild(p);
    return p;
  }
  function slider(parent, label, min, max, step, value, unit = "", cb) {
    const wrap = el("label", { class: "row" });
    wrap.appendChild(el("span", {}, label));
    const out = el("output", {}, value + unit);
    const inp = el("input", { type: "range", min, max, step, value });
    const holder = el("span");
    holder.style.flex = "1.1";
    holder.appendChild(inp);
    wrap.innerHTML = "";
    wrap.appendChild(el("span", {}, label));
    wrap.appendChild(holder);
    wrap.appendChild(out);
    inp.addEventListener("input", () => {
      out.textContent = inp.value + unit;
      cb(parseFloat(inp.value));
    });
    parent.appendChild(wrap);
    return inp;
  }
  function select(parent, label, options, cb) {
    const wrap = el("label", { class: "row" });
    wrap.appendChild(el("span", {}, label));
    const s = el("select");
    options.forEach(o => {
      const opt = el("option", { value: o[0] }, o[1]);
      s.appendChild(opt);
    });
    s.addEventListener("change", () => cb(s.value));
    wrap.appendChild(s);
    parent.appendChild(wrap);
    return s;
  }
  function check(parent, label, on, cb) {
    const wrap = el("label", { class: "row" });
    wrap.appendChild(el("span", {}, label));
    const c = el("input", { type: "checkbox" });
    c.checked = on;
    c.addEventListener("change", () => cb(c.checked));
    wrap.appendChild(c);
    parent.appendChild(wrap);
    return c;
  }

  /* ============================================================
     1 · PROMPT FORMATTER  (w04)
     ============================================================ */
  const TASKS = {
    arc: {
      name: "ARC-Challenge · cloze",
      q: "Which property of a mineral is best tested by scratching it against a glass plate?",
      choices: ["hardness", "luster", "streak", "cleavage"],
      answer: 0,
      shots: [
        ["Which property of a mineral describes how it reflects light?", ["color", "luster", "mass", "volume"], 1],
        ["A student observes that a mineral breaks into flat sheets. Which property is this?", ["hardness", "streak", "cleavage", "luster"], 2],
        ["Which property is tested by rubbing a mineral on unglazed porcelain?", ["streak", "hardness", "luster", "density"], 0],
        ["Which property describes the color of a mineral's powder?", ["luster", "streak", "cleavage", "hardness"], 1],
        ["A mineral can be scratched by a fingernail. What does this tell us?", ["it is soft", "it is magnetic", "it is heavy", "it is shiny"], 0]
      ]
    },
    mmlu: {
      name: "MMLU · letter choice",
      q: "In classical mechanics, which quantity is conserved when a system is invariant under time translation?",
      choices: ["momentum", "energy", "angular momentum", "charge"],
      answer: 1,
      shots: [
        ["Which quantity is conserved under spatial translation?", ["energy", "momentum", "charge", "parity"], 1],
        ["Which symmetry gives rise to angular momentum conservation?", ["time translation", "rotation", "gauge", "reflection"], 1],
        ["Noether's theorem relates symmetries to what?", ["conserved quantities", "entropy", "temperature", "pressure"], 0],
        ["Which is NOT a conserved quantity in all systems?", ["energy", "momentum", "action", "charge"], 2],
        ["A system invariant under rotation conserves what?", ["energy", "angular momentum", "mass", "spin"], 1]
      ]
    },
    gsm: {
      name: "GSM8K · generation",
      q: "A shop sells pencils in packs of 8. Mara buys 5 packs and gives 7 pencils away. How many pencils does she have left?",
      choices: ["33"],
      answer: 0,
      shots: [
        ["Tom has 3 boxes of 6 apples. He eats 4. How many remain?", ["14"], 0],
        ["A train holds 40 people per car. 3 cars are full. How many people?", ["120"], 0],
        ["Lena reads 12 pages a day for 5 days, then 8 more. Total pages?", ["68"], 0],
        ["A baker makes 24 rolls, sells 9, then bakes 12 more. How many now?", ["27"], 0],
        ["6 friends split 42 stickers evenly. How many each?", ["7"], 0]
      ]
    }
  };

  function wFormat(root) {
    const body = frame(root, "Instrument 01 · Prompt formatter",
      "the string the model actually sees");
    const ctl = controlPanel(body);
    const view = el("div");
    body.style.gridTemplateColumns = "minmax(190px,1fr) minmax(0,1.5fr)";
    view.style.minWidth = "0";

    const state = { task: "arc", shots: 3, tmpl: "plain", sep: "\\n", order: "natural", lead: false, chat: false };

    const out = el("div", { class: "out" });
    const readout = el("div", { class: "readout" });
    const note = el("div", { class: "note" });

    function render() {
      const T = TASKS[state.task];
      const sep = state.sep === "\\n\\n" ? "\n\n" : state.sep === "\\n" ? "\n" : " ";
      let shots = T.shots.slice(0, state.shots);
      if (state.order === "reverse") shots = shots.slice().reverse();
      if (state.order === "shuffle") shots = shots.slice().reverse().slice(1).concat(shots.slice(0, 1));

      const renderShot = ([q, ch, a], i) => {
        const letters = ["A", "B", "C", "D"];
        if (state.task === "gsm") {
          return `Q: ${q}\nA: ${ch[0]}`;
        }
        if (state.task === "mmlu" || state.tmpl === "letters") {
          const opts = ch.map((c, j) => `${letters[j]}. ${c}`).join("\n");
          return `${q}\n${opts}\nAnswer: ${letters[a]}${state.lead ? " " : ""}`;
        }
        return `Question: ${q}\nAnswer: ${ch[a]}`;
      };

      const head = shots.map(renderShot).join(sep);
      let prompt;
      if (state.task === "gsm") {
        prompt = (head ? head + sep : "") + `Q: ${T.q}\nA:${state.lead ? " " : ""}`;
      } else if (state.task === "mmlu" || state.tmpl === "letters") {
        const opts = T.choices.map((c, j) => ["A", "B", "C", "D"][j] + ". " + c).join("\n");
        prompt = (head ? head + sep : "") + `${T.q}\n${opts}\nAnswer:`;
      } else {
        prompt = (head ? head + sep : "") + `Question: ${T.q}\nAnswer:`;
      }

      const target = state.task === "gsm" ? " 33" : state.task === "mmlu" || state.tmpl === "letters"
        ? " " + ["A", "B", "C", "D"][T.answer] : " " + T.choices[T.answer];

      // token-ish segments: whitespace-attached chunks
      const seg = prompt.match(/\s*\S+/g) || [];
      const tokHtml = seg.map((t, i) => {
        const cls = i < 4 ? "t1" : "";
        return `<span class="${cls}">${t.replace(/ /g, "␣").replace(/\n/g, "⏎")}</span>`;
      }).join("");

      out.innerHTML = `<pre>${prompt.replace(/&/g, "&amp;").replace(/</g, "&lt;")}<span style="background:#f0e5c6">${target.replace(/ /g, "␣")}</span></pre>`;
      const chars = prompt.length + target.length;
      readout.innerHTML =
        `<span>shots <b>${shots.length}</b></span>` +
        `<span>chars <b>${chars}</b></span>` +
        `<span>≈ tokens <b>${Math.round(chars / 4)}</b></span>` +
        `<span>scored span <b>${target.trim().length} ch</b></span>`;
      note.innerHTML = `<b>Read this carefully.</b> Every character above is part of the experiment: the order of the shots, ` +
        `the separator, whether a space precedes the answer, and whether the choices appear as letters or as words. ` +
        `Two papers reporting “ARC-Challenge zero-shot” can be reporting two different inputs.`;
      view.innerHTML = "";
      view.appendChild(out);
      view.appendChild(readout);
      view.appendChild(note);
      const strip = el("div", { class: "tokens" });
      strip.innerHTML = tokHtml;
      strip.style.marginTop = "10px";
      view.appendChild(el("div", { class: "fl" }, "whitespace segments — note how the leading space binds"));
      view.appendChild(strip);
    }

    select(ctl, "task", [["arc", "ARC (cloze)"], ["mmlu", "MMLU (letters)"], ["gsm", "GSM8K (generate)"]], v => { state.task = v; render(); });
    slider(ctl, "few-shot examples", 0, 5, 1, state.shots, "", v => { state.shots = v; render(); });
    select(ctl, "separator", [["\\n", "newline"], ["\\n\\n", "blank line"], [" ", "space"]], v => { state.sep = v; render(); });
    select(ctl, "shot order", [["natural", "as published"], ["reverse", "reversed"], ["shuffle", "rotated"]], v => { state.order = v; render(); });
    check(ctl, "leading space before target", state.lead, v => { state.lead = v; render(); });
    body.appendChild(view);
    render();
  }

  /* ============================================================
     2 · LOG-PROBABILITY ARITHMETIC  (w02)
     ============================================================ */
  const SENT = {
    a: { text: " the answer is Paris", toks: [[" the", -0.31], [" answer", -2.44], [" is", -0.08], [" Paris", -1.02]] },
    b: { text: "the answer is Paris", toks: [["the", -1.87], [" answer", -2.51], [" is", -0.09], [" Paris", -1.11]] },
    c: { text: " Strasbourg", toks: [[" Stras", -4.10], ["bourg", -2.03]] }
  };

  function wLogprob(root) {
    const body = frame(root, "Instrument 02 · Token arithmetic",
      "a sequence probability is a product, and products punish length");
    body.style.gridTemplateColumns = "minmax(0,1fr) minmax(0,1fr)";
    const ctl = controlPanel(body);
    const view = el("div");
    view.style.minWidth = "0";

    let variant = "a";
    let norm = "sum";

    const out = el("div", { class: "out" });
    const chart = el("div");

    function render() {
      const v = SENT[variant];
      const lp = v.toks.map(t => t[1]);
      const total = sum(lp);
      const nTok = lp.length;
      const nByte = v.text.length;
      const p = Math.exp(total);

      const W = 420, H = 168, pad = 8;
      const s = svg(W, H);
      const bw = (W - pad * 2) / nTok;
      const min = Math.min(...lp, -4.6);
      v.toks.forEach((t, i) => {
        const h = Math.max(3, (t[1] / min) * (H - 44));
        s.appendChild(sv("rect", {
          x: pad + i * bw + 3, y: H - 26 - h, width: bw - 6, height: h,
          class: "bar" + (i % 2 ? " alt" : "")
        }));
        s.appendChild(sv("text", { x: pad + i * bw + bw / 2, y: H - 30 - h, "text-anchor": "middle", class: "val" },
          )).textContent = fmt(t[1], 2);
        const tx = sv("text", { x: pad + i * bw + bw / 2, y: H - 12, "text-anchor": "middle", class: "lab" });
        tx.textContent = t[0].trim().slice(0, 9);
        s.appendChild(tx);
      });
      s.appendChild(sv("line", { x1: pad, y1: H - 26, x2: W - pad, y2: H - 26, class: "axis" }));
      chart.innerHTML = "";
      chart.appendChild(s);

      const normVal = norm === "sum" ? total : norm === "tok" ? total / nTok : norm === "byte" ? total / nByte : total;
      out.innerHTML =
        `<div class="mono">text: <b>${v.text.replace(/^ /, "␣")}</b></div>` +
        `<div class="mono">log P = ${lp.map(x => fmt(x, 2)).join(" + ")} = <b>${fmt(total, 3)}</b></div>` +
        `<div class="mono">P = exp(log P) = <b>${p.toExponential(2)}</b></div>` +
        `<div class="mono">ppl = 1/P = <b>${(1 / p).toExponential(2)}</b> · token-NLL = <b>${fmt(-total / nTok, 3)}</b> · bits/byte = <b>${fmt(-total / nByte / Math.LN2, 3)}</b></div>` +
        `<div class="mono" style="margin-top:8px">selected normalisation: <b>${fmt(normVal, 4)}</b> ${norm === "sum" ? "(nats)" : norm === "tok" ? "(nats/token)" : "(nats/byte)"}</div>`;

      view.innerHTML = "";
      view.appendChild(chart);
      view.appendChild(out);
      const n = el("div", { class: "note" });
      n.innerHTML = variant === "b"
        ? "<b>Same words, different tokenisation.</b> Dropping the leading space changes the first token from “ the” to “the”. A model can assign these two tokens very different probabilities; nothing about the sentence changed."
        : "<b>Watch the product.</b> Each added token multiplies the probability by something below 1, so longer answers are mechanically less likely. This is the whole reason length normalisation exists — and the whole reason it can be wrong.";
      view.appendChild(n);
    }

    select(ctl, "surface form", [["a", "␣ the answer is Paris"], ["b", "the answer is Paris"], ["c", "␣ Strasbourg"]], v => { variant = v; render(); });
    select(ctl, "normalise by", [["sum", "raw sum (nats)"], ["tok", "per token"], ["byte", "per byte"]], v => { norm = v; render(); });
    body.appendChild(view);
    render();
  }

  /* ============================================================
     3 · NORMALISATION FLIP  (w03)
     ============================================================ */
  const NORM_CASES = {
    capital: {
      q: "Which city is the capital of Australia?",
      metric: "accuracy over 4 candidate strings",
      cands: [
        { t: "Canberra", lp: [-1.20, -0.35, -0.05], bytes: 8 },
        { t: "Sydney", lp: [-1.50], bytes: 6 },
        { t: "Melbourne", lp: [-2.10, -0.44], bytes: 9 },
        { t: "Perth", lp: [-2.60], bytes: 5 }
      ],
      correct: 0,
      lesson: "Raw likelihood prefers the short, frequent string. Length normalisation recovers the right answer — this is the case that made <code>acc_norm</code> standard for cloze tasks."
    },
    continuation: {
      q: "A woman is sitting on a bench. She",
      metric: "ranking of natural continuations",
      cands: [
        { t: "absolutely, that is correct", lp: [-0.42, -0.22, -0.16, -0.10], bytes: 24 },
        { t: "yes", lp: [-0.60], bytes: 3 },
        { t: "stands up and walks to the door", lp: [-0.55, -0.30, -0.20, -0.12, -0.08], bytes: 27 },
        { t: "smiles", lp: [-1.10], bytes: 6 }
      ],
      correct: 1,
      lesson: "Here normalisation <em>hurts</em>: “yes” is short and genuinely likely, and per-byte scoring punishes the long grammatical continuation. No normalisation is universally correct; the metric encodes an assumption about answer length."
    },
    hellaswag: {
      q: "Then, the man walks over to the grill and",
      metric: "4-way ending selection (HellaSwag)",
      cands: [
        { t: "flips the burgers with a spatula", lp: [-0.90, -0.42, -0.31, -0.22, -0.18], bytes: 28 },
        { t: "prepares", lp: [-1.55], bytes: 9 },
        { t: "is", lp: [-2.20], bytes: 2 },
        { t: "the", lp: [-2.80], bytes: 3 }
      ],
      correct: 0,
      lesson: "If the <em>only</em> plausible ending is also the longest, raw length normalisation can still pick it — the danger is when a short, high-frequency distractor is fluent but wrong, which is exactly the pattern adversarial benchmark construction exploits."
    }
  };

  function wNormalisation(root) {
    const body = frame(root, "Instrument 03 · The normalisation flip",
      "one prompt, four metrics, four winners");
    body.style.gridTemplateColumns = "minmax(0,1fr) minmax(0,1.1fr)";
    const ctl = controlPanel(body);
    const view = el("div");
    let c = "capital";
    let metric = "sum";
    const out = el("div", { class: "out" });
    const table = el("div", { class: "tw" });

    function score(cand, m) {
      const total = sum(cand.lp);
      if (m === "sum") return total;
      if (m === "tok") return total / cand.lp.length;
      if (m === "byte") return total / cand.bytes;
      return total / Math.max(1, cand.t.split(/\s+/).length); // word-ish normalisation
    }

    function render() {
      const K = NORM_CASES[c];
      const vals = K.cands.map(x => score(x, metric));
      const best = vals.indexOf(Math.max(...vals));
      out.innerHTML = `<div style="font-family:var(--serif);font-size:14px;color:var(--ink);margin-bottom:6px">${K.q}</div>` +
        `<div class="mono">${K.metric}</div>`;

      let rows = "";
      K.cands.forEach((cand, i) => {
        const ok = i === K.correct;
        const chosen = i === best;
        rows += `<tr>${ok ? ' style="background:rgba(18,90,85,.06)"' : ""}>
          <td>${ok ? "✓ " : ""}${cand.t}</td>
          <td class="num">${cand.lp.length}</td>
          <td class="num">${fmt(sum(cand.lp), 2)}</td>
          <td class="num">${fmt(score(cand, "tok"), 3)}</td>
          <td class="num">${fmt(score(cand, "byte"), 3)}</td>
          <td class="num" style="font-weight:600;color:${chosen ? "var(--accent)" : "inherit"}">${fmt(vals[i], 3)}${chosen ? " ←" : ""}</td>
        </tr>`;
      });
      table.innerHTML = `<table><thead><tr><th>candidate</th><th class="num">tokens</th><th class="num">Σ log P</th>
        <th class="num">/tok</th><th class="num">/byte</th><th class="num">selected metric</th></tr></thead><tbody>${rows}</tbody>
        <caption>${best === K.correct ? "metric picks the intended answer" : "metric picks a different answer"}</caption></table>`;
      view.innerHTML = "";
      view.appendChild(out);
      view.appendChild(table);
      const n = el("div", { class: "note" });
      n.innerHTML = K.lesson;
      view.appendChild(n);
    }

    select(ctl, "item", [["capital", "capital of Australia"], ["continuation", "natural continuation"], ["hellaswag", "HellaSwag ending"]], v => { c = v; render(); });
    select(ctl, "metric", [["sum", "Σ log P (raw)"], ["tok", "per token"], ["byte", "per byte"], ["word", "per word"]], v => { metric = v; render(); });
    body.appendChild(view);
    render();
  }

  /* ============================================================
     4 · BOOTSTRAP / PAIRED COMPARISON  (w06)
     ============================================================ */
  function wBootstrap(root) {
    const body = frame(root, "Instrument 04 · Error bars and paired tests",
      "same benchmark, two models, correlated items");
    body.style.gridTemplateColumns = "minmax(190px,1fr) minmax(0,1.4fr)";
    const ctl = controlPanel(body);
    const view = el("div");
    let n = 400, pA = 0.62, pB = 0.58, rho = 0.5, B = 1000, seed = 7;

    const chart = el("div");
    const readout = el("div", { class: "readout" });
    const verdict = el("div", { class: "out" });

    function simulate() {
      const r = rng(seed);
      const a = [], b = [];
      for (let i = 0; i < n; i++) {
        const u = r();
        const w = r();
        const v = rho * u + (1 - rho) * w;      // shared difficulty component
        a.push(u < pA ? 1 : 0);
        b.push(v < pB ? 1 : 0);
      }
      return { a, b };
    }
    function bootCI(arr, reps, r) {
      const means = [];
      for (let k = 0; k < reps; k++) {
        let s = 0;
        for (let i = 0; i < arr.length; i++) s += arr[(r() * arr.length) | 0];
        means.push(s / arr.length);
      }
      means.sort((x, y) => x - y);
      return [means[Math.floor(0.025 * reps)], means[Math.floor(0.975 * reps)]];
    }

    function render() {
      const { a, b } = simulate();
      const r = rng(seed + 99);
      const accA = mean(a), accB = mean(b);
      const diff = a.map((x, i) => x - b[i]);
      const dObs = mean(diff);
      const [lo, hi] = bootCI(diff, B, r);
      const [aLo, aHi] = bootCI(a, B, r);

      // McNemar on discordant pairs
      let n01 = 0, n10 = 0;
      a.forEach((x, i) => { if (x === 1 && b[i] === 0) n10++; if (x === 0 && b[i] === 1) n01++; });
      const nd = n01 + n10;
      // exact binomial two-sided p
      let p = 1;
      if (nd > 0) {
        const k = Math.min(n01, n10);
        let tail = 0;
        for (let i = 0; i <= k; i++) tail += binom(nd, i) * Math.pow(0.5, nd);
        p = Math.min(1, 2 * tail);
      }

      const W = 440, H = 150, pad = 34;
      const s = svg(W, H);
      const x = v => pad + v * (W - pad - 12);
      // axis 0..1 in diff-units mapped to -0.25..0.25
      const dmap = v => pad + ((v + 0.25) / 0.5) * (W - pad - 12);
      s.appendChild(sv("line", { x1: pad, y1: 92, x2: W - 12, y2: 92, class: "axis" }));
      s.appendChild(sv("line", { x1: dmap(0), y1: 58, x2: dmap(0), y2: 126, class: "grid" }));
      [-0.2, -0.1, 0, 0.1, 0.2].forEach(t => {
        const tx = sv("text", { x: dmap(t), y: 140, "text-anchor": "middle" });
        tx.textContent = (t > 0 ? "+" : "") + (t * 100).toFixed(0);
        s.appendChild(tx);
      });
      s.appendChild(sv("rect", { x: dmap(lo), y: 78, width: Math.max(1, dmap(hi) - dmap(lo)), height: 28, fill: "#125a55", opacity: .18 }));
      s.appendChild(sv("line", { x1: dmap(lo), y1: 78, x2: dmap(lo), y2: 106, stroke: "#125a55" }));
      s.appendChild(sv("line", { x1: dmap(hi), y1: 78, x2: dmap(hi), y2: 106, stroke: "#125a55" }));
      s.appendChild(sv("circle", { cx: dmap(dObs), cy: 92, r: 5, fill: "#b3402a" }));
      const lab = sv("text", { x: dmap(dObs), y: 68, "text-anchor": "middle", class: "val" });
      lab.textContent = "Δ " + (dObs * 100).toFixed(1) + " pts";
      s.appendChild(lab);
      const cap = sv("text", { x: pad, y: 20, class: "lab" });
      cap.textContent = "paired difference (A − B), 95% bootstrap interval, percentage points";
      s.appendChild(cap);

      chart.innerHTML = "";
      chart.appendChild(s);

      readout.innerHTML =
        `<span>A <b>${pct(accA)}</b></span><span>B <b>${pct(accB)}</b></span>` +
        `<span>Δ <b>${(dObs * 100).toFixed(1)}</b></span>` +
        `<span>95% CI <b>[${(lo * 100).toFixed(1)}, ${(hi * 100).toFixed(1)}]</b></span>` +
        `<span>McNemar p <b>${p < 0.001 ? "<0.001" : p.toFixed(3)}</b></span>` +
        `<span>discordant <b>${n01}+${n10}</b></span>`;

      const sig = lo > 0 || hi < 0;
      verdict.innerHTML = `<b>${sig ? "The difference survives the noise." : "The difference does not survive the noise."}</b> ` +
        `With ${n} items, A is ${(dObs * 100).toFixed(1)} points ahead on this sample. The interval ` +
        `${sig ? "excludes zero, so a paired test rejects equal performance" : "includes zero, so this ranking is a coin flip dressed as a result"}. ` +
        `Note that the <em>unpaired</em> standard error would be about ${(Math.sqrt(2 * 0.25 / n) * 100).toFixed(1)} points, ` +
        `larger than the paired one whenever the two models agree item-by-item — which is why paired designs are the only honest way to compare close models.`;
      view.innerHTML = "";
      view.appendChild(chart);
      view.appendChild(readout);
      view.appendChild(verdict);
    }
    function binom(n, k) {
      let r = 1;
      for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
      return r;
    }

    slider(ctl, "test items", 60, 4000, 20, n, "", v => { n = v; render(); });
    slider(ctl, "model A accuracy", 0.2, 0.95, 0.01, pA, "", v => { pA = v; render(); });
    slider(ctl, "model B accuracy", 0.2, 0.95, 0.01, pB, "", v => { pB = v; render(); });
    slider(ctl, "item agreement ρ", 0, 0.95, 0.05, rho, "", v => { rho = v; render(); });
    const btn = el("div", { class: "btnrow" });
    const b1 = el("button", { class: "ghost" }, "draw another sample");
    b1.addEventListener("click", () => { seed = (seed * 7919 + 13) % 100000; render(); });
    btn.appendChild(b1);
    ctl.appendChild(btn);
    body.appendChild(view);
    render();
  }

  /* ============================================================
     5 · FEW-SHOT ORDER  (w04)
     ============================================================ */
  function wOrder(root) {
    const body = frame(root, "Instrument 05 · Few-shot order sensitivity",
      "the same five examples, reordered");
    body.style.gridTemplateColumns = "minmax(190px,1fr) minmax(0,1.4fr)";
    const ctl = controlPanel(body);
    const view = el("div");
    let k = 4, spread = 1;
    const chart = el("div");
    const readout = el("div", { class: "readout" });

    // 24 permutations of 4 shots, with per-permutation accuracies drawn from a fixed table
    const BASE = [
      61.2, 63.8, 59.4, 64.1, 62.0, 60.7, 65.3, 58.9, 62.8, 61.9, 63.1, 60.2,
      64.7, 59.8, 62.3, 61.4, 63.5, 60.9, 65.0, 58.4, 62.6, 61.1, 63.9, 60.5
    ];

    function render() {
      const nPerm = k === 1 ? 4 : k === 2 ? 6 : k === 3 ? 12 : 24;
      const vals = BASE.slice(0, nPerm).map(v => 62 + (v - 62) * spread);
      const mn = Math.min(...vals), mx = Math.max(...vals), mu = mean(vals);
      const W = 440, H = 170, pad = 30;
      const s = svg(W, H);
      const bins = 10;
      const lo = mn - 0.4, hi = mx + 0.4;
      const counts = new Array(bins).fill(0);
      vals.forEach(v => {
        const b = Math.min(bins - 1, Math.floor(((v - lo) / (hi - lo)) * bins));
        counts[b]++;
      });
      const maxC = Math.max(...counts);
      counts.forEach((c, i) => {
        const h = (c / maxC) * (H - 60);
        s.appendChild(sv("rect", {
          x: pad + i * ((W - pad - 10) / bins) + 2, y: H - 32 - h,
          width: (W - pad - 10) / bins - 4, height: Math.max(1, h),
          class: "bar" + (i > bins / 2 ? " alt" : ""), opacity: .85
        }));
      });
      s.appendChild(sv("line", { x1: pad, y1: H - 32, x2: W - 10, y2: H - 32, class: "axis" }));
      const mid = sv("line", { x1: pad + ((mu - lo) / (hi - lo)) * (W - pad - 10), y1: 26, x2: pad + ((mu - lo) / (hi - lo)) * (W - pad - 10), y2: H - 32, stroke: "#b3402a", "stroke-dasharray": "3 3" });
      s.appendChild(mid);
      const t1 = sv("text", { x: pad, y: 18, class: "lab" });
      t1.textContent = "accuracy across " + nPerm + " prompt orderings";
      s.appendChild(t1);
      [mn, mu, mx].forEach((v, i) => {
        const t = sv("text", { x: i === 0 ? pad : i === 2 ? W - 12 : "50%", y: H - 12, "text-anchor": i === 1 ? "middle" : i === 0 ? "start" : "end", class: "val" });
        t.textContent = fmt(v, 1);
        s.appendChild(t);
      });
      chart.innerHTML = ""; chart.appendChild(s);
      readout.innerHTML = `<span>min <b>${fmt(mn, 1)}</b></span><span>median <b>${fmt(mu, 1)}</b></span>` +
        `<span>max <b>${fmt(mx, 1)}</b></span><span>spread <b>${fmt(mx - mn, 1)} pts</b></span>`;

      const note = el("div", { class: "note" });
      note.innerHTML = mx - mn > 2
        ? `<b>This is not noise you can average away by re-running the same prompt.</b> The ordering is part of the estimator. Reporting one ordering is reporting one draw from a distribution whose width here is ${fmt(mx - mn, 1)} points — often larger than the gap between adjacent models on a leaderboard.`
        : `<b>With only ${k} shot${k > 1 ? "s" : ""} the spread is small.</b> Increase the number of shots to see the ordering effect grow: later examples exert recency effects and can override the intended task format.`;
      view.innerHTML = "";
      view.appendChild(chart);
      view.appendChild(readout);
      view.appendChild(note);
    }

    slider(ctl, "number of shots", 1, 4, 1, k, "", v => { k = v; render(); });
    slider(ctl, "sensitivity scale", 0.2, 2.5, 0.1, spread, "×", v => { spread = v; render(); });
    body.appendChild(view);
    render();
  }

  /* ============================================================
     6 · HARNESS FLOW  (w05)
     ============================================================ */
  const STAGES = [
    { k: "registry", t: "Task registry", s: "YAML + Python", d: "Tasks are looked up by name (<code>arc_challenge</code>), with aliases, groups and version tags. A task is a declarative bundle: dataset path, split, template, target field, metrics. <b>Failure mode:</b> two runs of “the same” task resolve to different registry revisions. <b>Fix:</b> pin the harness commit and log task version hashes.", code: "{ task: arc_challenge, version: 0.4.3 }" },
    { k: "doc", t: "Instance → prompt", s: "doc_to_text", d: "The Jinja template turns a dataset row into a string. This is where most silent divergence lives: field selection, whitespace, whether choices are rendered as letters or words. <b>Failure mode:</b> the dataset has multiple valid fields and you read the wrong one. <b>Fix:</b> render 3 instances and read them yourself.", code: "Q: {{question}}\nA: {{choices.text[answer]}}" },
    { k: "target", t: "Instance → target", s: "doc_to_target", d: "Defines what counts as correct, and in which space (index, letter, string, numeric). A label that is an index in one task is a letter in another. <b>Failure mode:</b> target type mismatch produces a plausible 25% score, which looks like chance but is a bug.", code: "{ target: 2, type: index }" },
    { k: "request", t: "Request construction", s: "loglikelihood · rolling · generate", d: "The harness converts the pair into one of three request types and decides what context to send. Batching, truncation and context windows are applied here. <b>Failure mode:</b> truncation drops the few-shot prefix on long prompts. <b>Fix:</b> record context length per request.", code: "{ type: loglikelihood, ctx: '...', cont: ' hardness' }" },
    { k: "backend", t: "Model backend", s: "LM adapter", d: "An adapter over HF, vLLM, an API, or a bespoke inference stack. Tokenisation is hidden inside. <b>Failure mode:</b> the adapter silently re-tokenises or strips a leading space; or the API returns a cached/policy-modified logprob. <b>Fix:</b> a tokenisation conformance test on a fixed string.", code: "{ model: llama, tokens: [29871, 470] }" },
    { k: "filter", t: "Filter / parse", s: "regex + normalisation", d: "Raw output is post-processed into an answer: take the first line, strip LaTeX, extract the letter, match a regex. <b>Failure mode:</b> the filter is tuned until it helps your model, which measures compliance with a format, not correctness. <b>Fix:</b> report filter pass-rate separately.", code: "re: r'answer is \\\\boxed\\{(.*?)\\}'" },
    { k: "metric", t: "Metric", s: "acc · acc_norm · em · f1", d: "Per-instance scores are computed here, then aggregated. The aggregation rule (micro vs macro), the bootstrap seed and the handling of unparseable outputs all live here. <b>Failure mode:</b> macro-averaging over subtasks with different sizes, unreported. <b>Fix:</b> publish per-subtask counts.", code: "{ acc: 0.62, acc_norm: 0.58, stderr: 0.019 }" },
    { k: "report", t: "Report & cache", s: "samples + JSON", d: "Per-sample records are written so that anyone can recompute the score. Caching is keyed on (task version, prompt hash, model revision). <b>Failure mode:</b> a stale cache serves an old prompt template under a new result. <b>Fix:</b> hash the fully rendered request, not the task name.", code: "{ cached: false, n: 1172, hash: 'a91f…' }" }
  ];

  function wFlow(root) {
    const body = frame(root, "Instrument 06 · The orchestration pipeline",
      "click a stage to open it");
    body.style.gridTemplateColumns = "minmax(0,1fr) minmax(0,1.15fr)";
    const list = el("div", { class: "stages" });
    const detail = el("div", { class: "out" });
    let cur = "doc";

    STAGES.forEach((s, i) => {
      const b = el("button", { class: "stage" + (s.k === cur ? " on" : "") });
      b.innerHTML = `<b>${String(i + 1).padStart(2, "0")}</b><span>${s.t}</span><em>${s.s}</em>`;
      b.addEventListener("click", () => {
        cur = s.k;
        $$(".stage", list).forEach(x => x.classList.remove("on"));
        b.classList.add("on");
        paint();
      });
      list.appendChild(b);
    });

    function paint() {
      const s = STAGES.find(x => x.k === cur);
      detail.innerHTML = `<div style="font-family:var(--sans);font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:var(--accent);margin-bottom:6px">${s.t}</div>
        <p style="font-family:var(--serif);font-size:13.5px;line-height:1.65;color:var(--ink-2);margin:0 0 12px">${s.d}</p>
        <pre style="margin:0">${s.code.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`;
    }
    body.appendChild(list);
    body.appendChild(detail);
    paint();
  }

  /* ============================================================
     7 · CONTAMINATION / N-GRAM  (w13)
     ============================================================ */
  const CORPUS = {
    clean: "The annual report of the Linnaean Society records 412 species observed in the upper valley, including three previously uncatalogued beetles.",
    paraphrase: "In its annual report the Linnaean Society lists 412 species seen in the upper valley, among them three beetles not previously catalogued.",
    verbatim: "A mineral can be scratched by a fingernail. What does this tell us? Answer: it is soft. This property is called hardness.",
    translated: "Un minéral peut être rayé par un ongle. Qu'est-ce que cela nous apprend ? Réponse : il est tendre."
  };
  const ITEM = "A mineral can be scratched by a fingernail. What does this tell us? Answer: it is soft.";

  function wContam(root) {
    const body = frame(root, "Instrument 07 · Contamination probe",
      "n-gram overlap catches copying, not learning");
    body.style.gridTemplateColumns = "minmax(0,1fr)";
    const ctl = controlPanel(body);
    ctl.style.display = "grid";
    ctl.style.gridTemplateColumns = "repeat(auto-fit,minmax(150px,1fr))";
    ctl.style.gap = "10px";
    const out = el("div", { class: "out" });
    let variant = "verbatim", n = 8;

    const toks = s => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
    const grams = (a, n) => new Set(a.slice(0, a.length - n + 1).map((_, i) => a.slice(i, i + n).join(" ")));

    function render() {
      const doc = CORPUS[variant];
      const A = toks(ITEM), Bd = toks(doc);
      const ga = grams(A, n), gb = grams(Bd, n);
      let hit = 0;
      const matched = [...ga].filter(g => gb.has(g));
      hit = matched.length;
      const frac = ga.size ? hit / ga.size : 0;
      const contaminated = hit > 0;

      const hl = (txt) => {
        if (!matched.length) return txt;
        let out = txt;
        matched.slice(0, 6).forEach(g => {
          out = out.replace(new RegExp("(" + g.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "i"), '<mark style="background:#f0e5c6">$1</mark>');
        });
        return out;
      };

      out.innerHTML =
        `<div style="font-family:var(--sans);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)">test item</div>
         <div style="font-family:var(--serif);font-size:13px;line-height:1.6;margin:4px 0 12px">${ITEM}</div>
         <div style="font-family:var(--sans);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)">candidate training document</div>
         <div style="font-family:var(--serif);font-size:13px;line-height:1.6;margin:4px 0 12px">${hl(doc)}</div>
         <div class="readout" style="margin-bottom:10px">
           <span>n <b>${n}</b></span><span>item grams <b>${ga.size}</b></span>
           <span>overlapping <b>${hit}</b></span><span>overlap <b>${pct(frac)}</b></span>
           <span style="color:${contaminated ? "var(--accent)" : "var(--teal)"}"><b>${contaminated ? "FLAGGED" : "CLEAN"}</b></span>
         </div>
         <div class="note">${contaminated
           ? "A single shared <em>n</em>-gram is enough to flag a document under the strict rule, and false positives are common for formulaic benchmark text (“what does this tell us?”). Real pipelines require long matches, document-level frequency analysis, or a trained membership-inference probe."
           : "No shared <em>n</em>-gram. This does <strong>not</strong> mean the model has not seen the item: a paraphrase, a translation, or the same fact in a different surface form all evade n-gram matching. Absence of evidence, in a badly chosen feature space."}</div>`;
    }

    select(ctl, "corpus condition", [["verbatim", "verbatim leak"], ["paraphrase", "paraphrase"], ["translated", "translation"], ["clean", "unrelated"]], v => { variant = v; render(); });
    slider(ctl, "n-gram length", 3, 20, 1, n, "", v => { n = v; render(); });
    body.appendChild(out);
    render();
  }

  /* ============================================================
     8 · ITEM RESPONSE THEORY / CEILING  (w12)
     ============================================================ */
  function wIRT(root) {
    const body = frame(root, "Instrument 08 · What a benchmark measures",
      "item difficulty bands compress true differences");
    body.style.gridTemplateColumns = "minmax(190px,1fr) minmax(0,1.4fr)";
    const ctl = controlPanel(body);
    const view = el("div");
    let band = "mid", a = 1.4;
    const chart = el("div");
    const out = el("div", { class: "readout" });

    const P = (th, a, b) => 1 / (1 + Math.exp(-a * (th - b)));

    function render() {
      const W = 440, H = 210, pad = 40;
      const s = svg(W, H);
      const X = th => pad + ((th + 3) / 6) * (W - pad - 14);
      const Y = p => H - 34 - p * (H - 60);
      // axes
      s.appendChild(sv("line", { x1: pad, y1: H - 34, x2: W - 14, y2: H - 34, class: "axis" }));
      s.appendChild(sv("line", { x1: pad, y1: 24, x2: pad, y2: H - 34, class: "axis" }));
      [0, .25, .5, .75, 1].forEach(p => {
        s.appendChild(sv("line", { x1: pad, y1: Y(p), x2: W - 14, y2: Y(p), class: "grid" }));
        const t = sv("text", { x: pad - 6, y: Y(p) + 3, "text-anchor": "end" });
        t.textContent = p.toFixed(2);
        s.appendChild(t);
      });
      const bands = {
        easy: [-2.4, -1.4], mid: [-1.0, 0.6], hard: [0.4, 2.2]
      }[band];
      // item curves
      const items = [];
      for (let i = 0; i < 7; i++) items.push(bands[0] + (i / 6) * (bands[1] - bands[0]));
      items.forEach(b => {
        let d = "";
        for (let x = -3; x <= 3; x += 0.1) d += (d ? "L" : "M") + X(x).toFixed(1) + " " + Y(P(x, a, b)).toFixed(1);
        s.appendChild(sv("path", { d, fill: "none", stroke: "#bbb098", "stroke-width": .9 }));
      });
      // benchmark score curve
      let d = "", d2 = "";
      for (let x = -3; x <= 3; x += 0.05) {
        const sc = mean(items.map(b => P(x, a, b)));
        d += (d ? "L" : "M") + X(x).toFixed(1) + " " + Y(sc).toFixed(1);
        d2 += (d2 ? "L" : "M") + X(x).toFixed(1) + " " + Y(P(x, a, bands[0])).toFixed(1);
      }
      s.appendChild(sv("path", { d, fill: "none", stroke: "#b3402a", "stroke-width": 2.2 }));
      // markers for theta 1 and 2
      [[1, "#125a55"], [2, "#125a55"]].forEach(([th, col]) => {
        const sc = mean(items.map(b => P(th, a, b)));
        s.appendChild(sv("circle", { cx: X(th), cy: Y(sc), r: 4, fill: col }));
      });
      const t = sv("text", { x: W - 14, y: 18, "text-anchor": "end", class: "lab" });
      t.textContent = "benchmark score vs latent ability θ";
      s.appendChild(t);
      const xl = sv("text", { x: W / 2, y: H - 8, "text-anchor": "middle", class: "lab" });
      xl.textContent = "θ (ability, logits)";
      s.appendChild(xl);
      chart.innerHTML = ""; chart.appendChild(s);

      const s1 = mean(items.map(b => P(1, a, b)));
      const s2 = mean(items.map(b => P(2, a, b)));
      const gap = (s2 - s1) * 100;
      out.innerHTML = `<span>score at θ=1 <b>${pct(s1)}</b></span><span>at θ=2 <b>${pct(s2)}</b></span>` +
        `<span>measured gap <b>${fmt(gap, 1)} pts</b></span>` +
        `<span>band <b>${band}</b></span>`;

      const note = el("div", { class: "note" });
      note.innerHTML = gap < 12
        ? `<b>The benchmark is compressing a large real difference.</b> Doubling ability moves the score by only ${fmt(gap, 1)} points because every item is either far below or far above the model's operating range. Saturation is not a property of the model; it is a property of the item difficulty distribution relative to the model.`
        : `<b>The items discriminate in this range.</b> A ${fmt(gap, 1)}-point movement for a doubling of ability means the item difficulties are near the model's operating point. Move the band to see the measurement go flat at either end.`;
      view.innerHTML = "";
      view.appendChild(chart);
      view.appendChild(out);
      view.appendChild(note);
    }

    select(ctl, "item difficulty band", [["easy", "easy items (θ ≈ −2)"], ["mid", "matched items"], ["hard", "hard items (θ ≈ +2)"]], v => { band = v; render(); });
    slider(ctl, "item discrimination a", 0.5, 2.6, 0.1, a, "", v => { a = v; render(); });
    body.appendChild(view);
    render();
  }

  /* ============================================================
     9 · pass@k  (w14)
     ============================================================ */
  function wPassK(root) {
    const body = frame(root, "Instrument 09 · pass@k and its variance",
      "a metric that improves when you sample more");
    body.style.gridTemplateColumns = "minmax(190px,1fr) minmax(0,1.4fr)";
    const ctl = controlPanel(body);
    const view = el("div");
    let n = 20, c = 4;
    const chart = el("div");
    const out = el("div", { class: "readout" });

    const logC = (n, k) => {
      let s = 0;
      for (let i = 0; i < k; i++) s += Math.log(n - i) - Math.log(i + 1);
      return s;
    };
    function passAtK(n, c, k) {
      if (n - c < k) return 1;
      return 1 - Math.exp(logC(n - c, k) - logC(n, k));
    }
    function render() {
      const W = 440, H = 190, pad = 40;
      const s = svg(W, H);
      const X = k => pad + ((k - 1) / 19) * (W - pad - 14);
      const Y = p => H - 34 - p * (H - 60);
      s.appendChild(sv("line", { x1: pad, y1: H - 34, x2: W - 14, y2: H - 34, class: "axis" }));
      s.appendChild(sv("line", { x1: pad, y1: 22, x2: pad, y2: H - 34, class: "axis" }));
      [0, .5, 1].forEach(p => {
        s.appendChild(sv("line", { x1: pad, y1: Y(p), x2: W - 14, y2: Y(p), class: "grid" }));
        const t = sv("text", { x: pad - 6, y: Y(p) + 3, "text-anchor": "end" });
        t.textContent = p.toFixed(1); s.appendChild(t);
      });
      let d = "";
      for (let k = 1; k <= 20; k++) {
        d += (k === 1 ? "M" : "L") + X(k).toFixed(1) + " " + Y(passAtK(n, c, k)).toFixed(1);
      }
      s.appendChild(sv("path", { d, fill: "none", stroke: "#125a55", "stroke-width": 2.2 }));
      [1, 5, 10, 20].forEach(k => {
        s.appendChild(sv("circle", { cx: X(k), cy: Y(passAtK(n, c, k)), r: 3, fill: "#b3402a" }));
        const t = sv("text", { x: X(k), y: H - 16, "text-anchor": "middle", class: "lab" });
        t.textContent = "k=" + k; s.appendChild(t);
      });
      const t = sv("text", { x: W - 14, y: 16, "text-anchor": "end", class: "lab" });
      t.textContent = "pass@k, unbiased estimator (n=" + n + ", c=" + c + ")";
      s.appendChild(t);
      chart.innerHTML = ""; chart.appendChild(s);

      out.innerHTML = `<span>n <b>${n}</b></span><span>c <b>${c}</b></span>` +
        `<span>pass@1 <b>${pct(passAtK(n, c, 1))}</b></span>` +
        `<span>pass@5 <b>${pct(passAtK(n, c, 5))}</b></span>` +
        `<span>pass@20 <b>${pct(passAtK(n, c, 20))}</b></span>`;

      const note = el("div", { class: "note" });
      note.innerHTML = `<b>pass@k is a different question, not a better score.</b> It asks “is one of <em>k</em> samples correct”. ` +
        `Its value depends on <em>n</em>, the sampling temperature, and the compute budget, so pass@k numbers from different harnesses are only comparable ` +
        `when (n, k, temperature, stop conditions, and the verifier) all match. A model that is 30% at pass@1 and 78% at pass@20 has told you about its ` +
        `sampling diversity, not its reliability — and deployable systems are judged at pass@1.`;
      view.innerHTML = "";
      view.appendChild(chart);
      view.appendChild(out);
      view.appendChild(note);
    }
    slider(ctl, "samples n", 5, 64, 1, n, "", v => { n = v; if (c > n) c = n; render(); });
    slider(ctl, "correct samples c", 0, 32, 1, c, "", v => { c = Math.min(v, n); render(); });
    body.appendChild(view);
    render();
  }

  /* ============================================================
     10 · LEADERBOARD STABILITY  (w12)
     ============================================================ */
  function wRank(root) {
    const body = frame(root, "Instrument 10 · Leaderboard instability",
      "five models, one benchmark, many plausible worlds");
    body.style.gridTemplateColumns = "minmax(210px,1fr) minmax(0,1.4fr)";
    const ctl = controlPanel(body);
    const view = el("div");
    let n = 2000, sep = 1.0;
    const chart = el("div");
    const out = el("div", { class: "readout" });

    const MODELS = ["A", "B", "C", "D", "E"];
    function render() {
      // true accuracies: descending with separation `sep` points
      const truth = MODELS.map((_, i) => 0.70 - i * (sep / 100));
      const rankFirst = new Array(5).fill(0);
      const R = 400;
      const r = rng(2024);
      for (let t = 0; t < R; t++) {
        const obs = truth.map(p => {
          let s = 0;
          for (let i = 0; i < n; i++) if (r() < p) s++;
          return s / n;
        });
        const best = obs.indexOf(Math.max(...obs));
        rankFirst[best]++;
      }
      const W = 440, H = 190, pad = 46;
      const s = svg(W, H);
      const bw = (W - pad - 20) / 5;
      truth.forEach((p, i) => {
        const h = ((p - 0.5) / 0.25) * (H - 70);
        s.appendChild(sv("rect", { x: pad + i * bw + 8, y: H - 40 - h, width: bw - 16, height: h, class: "bar" + (i === 0 ? " alt" : "") }));
        const v = sv("text", { x: pad + i * bw + bw / 2, y: H - 44 - h, "text-anchor": "middle", class: "val" });
        v.textContent = pct(p, 1); s.appendChild(v);
        const l = sv("text", { x: pad + i * bw + bw / 2, y: H - 20, "text-anchor": "middle", class: "lab" });
        l.textContent = "model " + MODELS[i]; s.appendChild(l);
        const pF = sv("text", { x: pad + i * bw + bw / 2, y: H - 6, "text-anchor": "middle", class: "lab" });
        pF.textContent = "P(#1) " + pct(rankFirst[i] / R, 0); s.appendChild(pF);
      });
      s.appendChild(sv("line", { x1: pad, y1: H - 40, x2: W - 14, y2: H - 40, class: "axis" }));
      const t = sv("text", { x: pad, y: 16, class: "lab" });
      t.textContent = "true accuracy (same order) · probability of finishing first in " + R + " resampled worlds";
      s.appendChild(t);
      chart.innerHTML = ""; chart.appendChild(s);

      out.innerHTML = `<span>n <b>${n}</b></span><span>true gap <b>${sep.toFixed(1)} pts</b></span>` +
        `<span>SE <b>±${(Math.sqrt(0.25 / n) * 100).toFixed(2)} pts</b></span>` +
        `<span>P(A #1) <b>${pct(rankFirst[0] / R, 0)}</b></span>`;

      const note = el("div", { class: "note" });
      note.innerHTML = rankFirst[0] / R < 0.9
        ? `<b>The leaderboard is not measuring what you think.</b> Even though the true ordering is fixed, model A finishes first in only ${pct(rankFirst[0] / R, 0)} of worlds. A reported rank is a point estimate with a distribution attached; if the paper does not report that distribution, the rank is decoration.`
        : `<b>With this sample size the ordering is stable.</b> Widen the true gap or shrink n and watch the probability of a correct #1 collapse — this is exactly what happens at the top of a saturated leaderboard, where the true gaps are fractions of a point.`;
      view.innerHTML = "";
      view.appendChild(chart);
      view.appendChild(out);
      view.appendChild(note);
    }
    slider(ctl, "benchmark items", 100, 20000, 100, n, "", v => { n = v; render(); });
    slider(ctl, "true gap between models", 0.1, 3, 0.1, sep, " pts", v => { sep = v; render(); });
    body.appendChild(view);
    render();
  }

  /* ============================================================
     11 · TABLE 1 RANKING  (w08)
     ============================================================ */
  const T1 = {
    models: ["GPT-NeoX-20B", "Llama-2-7B", "Falcon-7B", "Mistral-7B", "Mixtral-8×7B"],
    formats: [
      { k: "cloze", label: "ARC · cloze", v: [[38.0, 2.78], [43.5, 2.84], [40.2, 2.81], [50.1, 2.86], [56.7, 2.84]] },
      { k: "arcmmlu", label: "ARC · MMLU-style", v: [[26.6, 2.53], [42.8, 2.83], [25.9, 2.51], [72.4, 2.56], [81.3, 2.23]] },
      { k: "mmlu", label: "MMLU · MMLU-style", v: [[24.5, 0.71], [41.3, 0.80], [25.4, 0.72], [58.6, 0.77], [67.1, 0.72]] },
      { k: "hybrid", label: "MMLU · answer-string", v: [[27.6, 0.74], [39.8, 0.79], [29.1, 0.75], [48.3, 0.80], [59.7, 0.77]] }
    ]
  };

  function wTable1(root) {
    const body = frame(root, "Instrument 11 · Table 1, re-ranked",
      "the paper's own numbers, one format at a time");
    body.style.gridTemplateColumns = "minmax(180px,1fr) minmax(0,1.5fr)";
    const ctl = controlPanel(body);
    const view = el("div");
    view.style.minWidth = "0";
    let fi = 0;

    const chart = el("div");
    const readout = el("div", { class: "readout" });
    const note = el("div", { class: "note" });

    function order(f) {
      return f.v.map((x, i) => ({ m: T1.models[i], s: x[0], ci: x[1], i }))
        .sort((a, b) => b.s - a.s);
    }

    function render() {
      const f = T1.formats[fi];
      const ranked = order(f);
      const base = order(T1.formats[0]);
      const baseRank = m => base.findIndex(x => x.m === m) + 1;

      const W = 470, rowH = 34, top = 26, H = top + 5 * rowH + 14;
      const s = svg(W, H);
      const x0 = 168, x1 = W - 46;
      const X = v => x0 + (v / 90) * (x1 - x0);
      [0, 20, 40, 60, 80].forEach(t => {
        s.appendChild(sv("line", { x1: X(t), y1: top - 6, x2: X(t), y2: H - 12, class: "grid" }));
        const tx = sv("text", { x: X(t), y: H - 2, "text-anchor": "middle" });
        tx.textContent = t; s.appendChild(tx);
      });
      ranked.forEach((d, r) => {
        const y = top + r * rowH + 8;
        const name = sv("text", { x: 0, y: y + 12, class: "lab" });
        name.textContent = d.m; s.appendChild(name);
        const bar = sv("rect", { x: x0, y, width: Math.max(1, X(d.s) - x0), height: 16,
          class: "bar" + (d.m === "Mixtral-8×7B" ? " alt" : "") });
        s.appendChild(bar);
        s.appendChild(sv("line", { x1: X(d.s - d.ci), y1: y + 8, x2: X(d.s + d.ci), y2: y + 8, stroke: "#17150f", "stroke-width": 1 }));
        [-1, 1].forEach(sg => s.appendChild(sv("line", { x1: X(d.s + sg * d.ci), y1: y + 3, x2: X(d.s + sg * d.ci), y2: y + 13, stroke: "#17150f" })));
        const val = sv("text", { x: X(d.s) + 5 + Math.min(0, 0), y: y + 12, class: "val" });
        val.textContent = d.s.toFixed(1); s.appendChild(val);
        const moved = baseRank(d.m) - (r + 1);
        if (moved !== 0) {
          const ar = sv("text", { x: W - 40, y: y + 12, class: "lab", fill: moved > 0 ? "#125a55" : "#b3402a" });
          ar.textContent = (moved > 0 ? "↑" : "↓") + Math.abs(moved);
          s.appendChild(ar);
        }
      });
      const head = sv("text", { x: 0, y: 12, class: "lab", style: "letter-spacing:.12em;font-size:9px" });
      head.textContent = f.label.toUpperCase() + " · bars = accuracy, whiskers = 95% CI, ↑↓ = rank change vs cloze";
      s.appendChild(head);
      chart.innerHTML = ""; chart.appendChild(s);

      const swing = Math.max(...T1.models.map((m, i) => {
        const vals = T1.formats.map(fm => fm.v[i][0]);
        return Math.max(...vals) - Math.min(...vals);
      }));
      const gap = ranked[0].s - ranked[1].s;
      readout.innerHTML =
        `<span>#1 <b>${ranked[0].m}</b></span><span>#2 gap <b>${gap.toFixed(1)} pts</b></span>` +
        `<span>max format swing <b>${swing.toFixed(1)} pts</b></span>`;

      note.innerHTML = swing > gap
        ? `<b>The format swing for a single model (${swing.toFixed(1)} points) is larger than the gap between first and second place (${gap.toFixed(1)}).</b> ` +
          `Switch format and the leaderboard rearranges. No choice of format is “correct”; each answers a different question about the same checkpoint.`
        : `<b>Here the model gap (${gap.toFixed(1)}) exceeds the largest format swing (${swing.toFixed(1)}).</b> ` +
          `That is what a well-specified task looks like — but note how narrow the whiskers are on MMLU: with 14,042 items, small differences are precisely estimated, which is not the same as being large.`;

      view.innerHTML = "";
      view.appendChild(chart);
      view.appendChild(readout);
      view.appendChild(note);
    }

    select(ctl, "benchmark · prompt format", T1.formats.map((f, i) => [String(i), f.label]), v => { fi = parseInt(v, 10); render(); });
    const btn = el("div", { class: "btnrow" });
    const b = el("button", { class: "ghost" }, "cycle formats");
    b.addEventListener("click", () => {
      fi = (fi + 1) % T1.formats.length;
      const sel = ctl.querySelector("select");
      if (sel) sel.value = String(fi);
      render();
    });
    btn.appendChild(b);
    ctl.appendChild(btn);
    body.appendChild(view);
    render();
  }

  /* ============================================================
     registry
     ============================================================ */
  const REG = {
    format: wFormat, logprob: wLogprob, norm: wNormalisation, boot: wBootstrap,
    order: wOrder, flow: wFlow, contam: wContam, irt: wIRT, passk: wPassK, rank: wRank,
    table1: wTable1
  };

  function boot() {
    $$("[data-w]").forEach(root => {
      const fn = REG[root.dataset.w];
      if (fn) { try { fn(root); } catch (e) { root.innerHTML = '<div class="w-body"><p class="note">Instrument failed to load: ' + e.message + "</p></div>"; console.error(e); } }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
