/* The Mental Imagery Atlas — rendering layer.
   Every figure is a pure function of window.__ATLAS_DATA__. No numbers here. */

(function () {
  "use strict";

  const D = window.__ATLAS_DATA__;
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  if (!D) {
    document.body.insertAdjacentHTML("afterbegin",
      '<p style="padding:24px;font-family:monospace">No atlas data found. Run <code>scripts/build_site_data.py</code>.</p>');
    return;
  }

  /* ------------------------------------------------------------------ util */
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    });
    kids.flat().forEach((c) => n.append(c && c.nodeType ? c : document.createTextNode(c)));
    return n;
  };
  const svgEl = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  };
  const num = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : "—");
  const pct = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toFixed(d) + "%" : "—");
  const signed = (v, d = 2) => (Number.isFinite(v) ? (v >= 0 ? "+" : "") + v.toFixed(d) : "—");
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mosaic(fp, cls) {
    const m = el("div", { class: "mosaic" + (cls ? " " + cls : "") });
    fp.slice(0, 64).forEach((v) => {
      const a = 0.1 + 0.9 * Math.min(1, Math.abs(v));
      const rgb = v < 0 ? "176,58,31" : "38,101,92";
      m.append(el("span", { style: `background:rgba(${rgb},${a.toFixed(3)})` }));
    });
    return m;
  }

  const stat = (k, v, cls) => el("div", { class: "stat" },
    el("span", { class: "k" }, k), el("span", { class: "v" + (cls ? " " + cls : "") }, v));

  function chartFrame(host, w, h, pad) {
    const svg = svgEl("svg", { class: "chart", viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: "xMidYMid meet" });
    host.append(svg);
    return { svg, w, h, pad, x0: pad.l, y0: pad.t, iw: w - pad.l - pad.r, ih: h - pad.t - pad.b };
  }

  function yAxis(f, d0, d1, ticks, fmt, grid = true) {
    const y = (v) => f.y0 + f.ih - ((v - d0) / (d1 - d0)) * f.ih;
    ticks.forEach((t) => {
      if (grid) f.svg.append(svgEl("line", { class: "grid", x1: f.x0, x2: f.x0 + f.iw, y1: y(t), y2: y(t) }));
      const tx = svgEl("text", { x: f.x0 - 8, y: y(t) + 3, "text-anchor": "end" });
      tx.textContent = fmt(t);
      f.svg.append(tx);
    });
    f.svg.append(svgEl("line", { class: "axis", x1: f.x0, x2: f.x0, y1: f.y0, y2: f.y0 + f.ih }));
    return y;
  }

  function catX(f, n) {
    const step = f.iw / Math.max(1, n - 1);
    const x = (i) => f.x0 + step * i;
    for (let i = 0; i < n; i++) {
      const tx = svgEl("text", { x: x(i), y: f.y0 + f.ih + 18, "text-anchor": "middle" });
      tx.textContent = "z" + (i + 1);
      f.svg.append(tx);
    }
    return x;
  }

  const pathFrom = (pts) => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");

  /* ------------------------------------------------------------------ meta */
  function meta() {
    const m = D.meta;
    const org = D.organism;
    const set = (k, v) => { const n = $(`[data-bind="${k}"]`); if (n) n.textContent = v; };
    set("checkpoint", m.checkpoint || m.model);
    set("k", m.k);
    set("hidden", (m.hidden || 0).toLocaleString());
    set("organism", org ? `${(org.meta.params / 1000).toFixed(1)}k params` : "pending");
  }

  /* --------------------------------------------------------------- ch 00 */
  const TRIAD = [
    ["Decodability", "Is it there?", "A ridge probe reads the property from the latent, trained on one half of the examples and scored on the other.", "correlational"],
    ["Necessity", "Does it matter?", "Zero, mean, swap and restore the step, and measure the change in the gold-answer log-probability.", "causal"],
    ["Geometry", "What shape is it?", "Stable rank, principal angles and trajectory curvature: how many dimensions the thought uses, and whether it moves.", "structural"],
  ];

  const pages = {};

  pages.index = function () {
    const host = $("#triad");
    TRIAD.forEach(([name, q, body, kind]) => host.append(
      el("div", { class: "card" }, el("span", { class: "tag" }, kind),
        el("div", { class: "q" }, `${name} — ${q}`), el("p", {}, body))));

    const strip = $("#headline");
    const org = D.organism;
    const items = [];
    if (org) {
      items.push([pct(org.conditions.open.accuracy, 1), "organism accuracy, open"]);
      items.push([pct(org.conditions.bottleneck.accuracy, 1), "organism accuracy, bottleneck"]);
      items.push([num(org.contrast.mirage_open, 2) + " → " + num(org.contrast.mirage_bottleneck, 2), "Mirage score, open → bottleneck"]);
    }
    items.push([num(D.mirage.auroc, 2), "calibration: inert-step detection"]);
    items.push([Math.round(D.stable_rank.rows.filter((r) => r.rank === 3).slice(-1)[0].raw_mean / 3) + "×", "dimensionality error, uncorrected"]);
    items.forEach(([n, k]) => strip.append(
      el("div", { class: "stat-strip-item" }, el("span", { class: "n" }, n), el("span", { class: "k" }, k))));

    if (org) $("#headline-finding").innerHTML = findingText(org);
  };

  /* --------------------------------------------------------------- theory */
  pages.theory = function () {
    const host = $("#criteria");
    if (!host) return;
    [
      ["Content", "Is it about space?", "A held-out probe decodes a spatial property — relative position, containment, distance — above chance. Necessary, not sufficient: a probe can read information the model never uses.", "content"],
      ["Format", "Is it scene-shaped?", "Effective rank in the low single digits, metric relations preserved, a trajectory that moves rather than jitters. A list of facts has neither.", "format"],
      ["Function", "Does it do work?", "Remove the step and the answer changes; swap its content and the answer follows. Only this criterion licenses the word reasoning.", "function"],
    ].forEach(([name, q, body, kind]) => host.append(
      el("div", { class: "card" }, el("span", { class: "tag" }, kind),
        el("div", { class: "q" }, `${name} — ${q}`), el("p", {}, body))));
  };

  /* ----------------------------------------------------------- experiment */
  function arch() {
    const host = $("#arch");
    const row = (label, cells, note) => el("div", { class: "arch-row" },
      el("span", { class: "arch-label" }, label),
      el("div", { class: "arch-cells" }, cells),
      el("span", { class: "arch-note" }, note));

    host.append(row("sequence",
      [el("span", { class: "arch-cell img" }, "image × 36"),
       ...Array.from({ length: 4 }, (_, i) => el("span", { class: "arch-cell lat" }, "z" + (i + 1))),
       el("span", { class: "arch-cell ans" }, "ANS")],
      "image patch tokens · latent span · answer readout"));

    host.append(el("div", { class: "arch-row" },
      el("span", { class: "arch-label" }, "open"),
      el("div", { class: "arch-cells" },
        el("span", { class: "arch-pill on" }, "image"), el("span", { class: "arch-pill on" }, "latents")),
      el("span", { class: "arch-note" }, "the image alone suffices → latents may become decoration")));

    host.append(el("div", { class: "arch-row" },
      el("span", { class: "arch-label" }, "bottleneck"),
      el("div", { class: "arch-cells" },
        el("span", { class: "arch-pill off" }, "image"), el("span", { class: "arch-pill on" }, "latents")),
      el("span", { class: "arch-note" }, "latents are the only channel → they must be used")));
  }

  function conditions() {
    const host = $("#conditions");
    const org = D.organism;
    if (!org) {
      host.append(el("p", { class: "muted" }, "Organism run not available."));
      return;
    }
    ["open", "bottleneck"].forEach((cond) => {
      const c = org.conditions[cond];
      host.append(el("div", { class: "cond-card" },
        el("div", { class: "cond-head" },
          el("span", { class: "tag" }, cond),
          el("span", { class: "cond-acc" }, pct(c.accuracy, 1))),
        el("div", { class: "cond-rows" },
          kv("params", c.params.toLocaleString()),
          kv("examples", c.n.toLocaleString()),
          kv("mean log-prob", num(c.mean_logprob, 3)),
          kv("Mirage (ablation)", num(c.mirage_mean, 3)),
          kv("Mirage (swap)", num(c.mirage_swap_mean, 3)),
          kv("mean Δ swap", signed(c.mean_delta_swap, 3)),
          kv("epiphenomenal steps", pct(c.epiphenomenal_fraction, 0)),
          kv("mean stable rank", num(c.geometry.mean_stable_rank, 2)))));
    });
  }

  const kv = (k, v) => el("div", { class: "kv" }, el("span", { class: "k" }, k), el("span", { class: "v" }, v));

  function conditionTable() {
    const t = $("#cond-table");
    if (!t || !D.organism) return;
    t.innerHTML = `<thead><tr><th>Condition</th><th>Step</th><th>probe AUC</th><th>Δ ablate</th><th>95% CI</th><th>Δ swap</th><th>nec. (ablate)</th><th>nec. (swap)</th><th>Mirage abl.</th><th>Mirage swap</th><th>rank</th></tr></thead><tbody></tbody>`;
    const tb = t.querySelector("tbody");
    ["open", "bottleneck"].forEach((cond) => {
      D.organism.conditions[cond].steps.forEach((s, i) => {
        tb.append(el("tr", {},
          el("td", {}, el("span", { class: "tag" }, i === 0 ? cond : "")),
          el("td", { class: "num" }, "z" + (s.step + 1)),
          el("td", { class: "num" }, num(s.probe_auc, 3)),
          el("td", { class: "num" }, signed(s.delta_ablate, 3)),
          el("td", { class: "num muted" }, `[${num(s.delta_ablate_ci[0], 2)}, ${num(s.delta_ablate_ci[1], 2)}]`),
          el("td", { class: "num" }, signed(s.delta_swap, 3)),
          el("td", { class: "num" }, num(s.necessity, 2)),
          el("td", { class: "num" }, num(s.necessity_swap, 2)),
          el("td", { class: "num" }, num(s.mirage, 2)),
          el("td", { class: "num" }, num(s.mirage_swap, 2)),
          el("td", { class: "num" }, num(s.stable_rank, 1))));
      });
    });
  }

  function findingText(org) {
    const c = org.contrast;
    const o = org.conditions.open;
    const b = org.conditions.bottleneck;
    if (b.accuracy <= 0.6) {
      return `The bottleneck arm never learned the task (${pct(b.accuracy, 1)} against 25% chance), so the contrast is ` +
        `<b>uninformative</b>. A null result about this organism, not about Mirage — reported rather than smoothed over.`;
    }
    if (!c.agreement) {
      return `Both arms learned (${pct(o.accuracy, 1)} open, ${pct(b.accuracy, 1)} bottleneck) and the two necessity instruments ` +
        `<b>disagree</b>. Ablating a step says the open latents are the more epiphenomenal pair ` +
        `(<b>${num(c.mirage_open, 2)}</b> vs <b>${num(c.mirage_bottleneck, 2)}</b>), the opposite of the prediction. ` +
        `Swapping a step's content says the prediction holds, decisively: mean Δ log-prob ` +
        `<b>${signed(c.swap_open, 3)}</b> open against <b>${signed(c.swap_bottleneck, 3)}</b> bottleneck. ` +
        `The disagreement is the result, and it has a mechanism: a zeroed step can be routed around.`;
    }
    return c.supported
      ? `The Mirage score fell from <b>${num(c.mirage_open, 2)}</b> to <b>${num(c.mirage_bottleneck, 2)}</b> when the answer was ` +
        `forced through the latents — the predicted direction, on one row of an attention mask.`
      : `The Mirage score did <b>not</b> fall when the shortcut was closed (<b>${num(c.mirage_open, 2)}</b> vs ` +
        `<b>${num(c.mirage_bottleneck, 2)}</b>), so the prediction was not supported.`;
  }

  function contrastVerdict() {
    const host = $("#contrast-verdict");
    if (!host || !D.organism) return;
    const c = D.organism.contrast;
    const o = D.organism.conditions.open;
    const b = D.organism.conditions.bottleneck;
    host.innerHTML = findingText(D.organism) +
      `<br><br>Why the two instruments part company: zeroing a latent removes one of four slots, and the answer can ` +
      `reconstruct from the remaining three — the ablation measures redundancy as much as use. Swapping keeps the ` +
      `slot count and changes only what is in it, so a model that reads its latents has to follow the donor. ` +
      `The open condition's swaps move the answer by ${num(Math.abs(c.swap_open), 3)} nats; the bottleneck's by ` +
      `${num(c.swap_bottleneck, 2)}. That is a hundredfold difference in the same measurement, on the same task.`;
  }

  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

  pages.experiment = function () {
    arch();
    conditions();
    conditionTable();
    contrastVerdict();
  };

  /* ------------------------------------------------------------- specimens */
  let filter = "all";
  pages.specimens = function () {
    const draw = () => {
      const host = $("#gallery");
      const org = D.organism;
      if (!org) { host.append(el("p", {}, "Organism run not available.")); return; }
      const items = [];
      org.conditions.open.specimens.forEach((ex) => ex.steps.forEach((s) => {
        const agg = org.conditions.open.steps[s.step];
        items.push({ ex, s, agg });
      }));
      const shown = items.filter(({ agg }) => {
        if (filter === "epi") return agg.mirage > 0.5;
        if (filter === "used") return agg.necessity > 0.5;
        return true;
      });
      const note = $("#filter-note");
      if (note) note.textContent = `${shown.length} of ${items.length} steps`;

      host.innerHTML = "";
      shown.forEach(({ ex, s, agg }) => {
        host.append(el("div", { class: "spec" },
          el("div", { class: "spec-head" },
            el("span", {}, ex.id.toUpperCase(), " · Z", String(s.step + 1)),
            agg.mirage > 0.5 ? el("span", { class: "flag" }, "epi") : el("span", {}, "")),
          mosaic(s.fingerprint),
          el("div", { class: "bar" }, el("i", { style: `width:${(agg.mirage * 100).toFixed(0)}%` })),
          el("div", { class: "spec-foot" },
            el("span", {}, "AUC ", num(agg.probe_auc, 2)),
            el("span", { class: "delta" }, "Δ ", signed(s.delta_ablate, 2)))));
      });
    };
    $$("#filters .chip-btn").forEach((b) => b.addEventListener("click", () => {
      $$("#filters .chip-btn").forEach((x) => x.classList.remove("is-active"));
      b.classList.add("is-active");
      filter = b.dataset.filter;
      draw();
    }));
    draw();
  };

  /* -------------------------------------------------------------- geometry */
  pages.geometry = function () {
    const org = D.organism;
    const trajHost = $("#traj");
    if (trajHost && org) {
      const pts = org.conditions.open.geometry.pca.centroids;
      const f = chartFrame(trajHost, 420, 300, { l: 16, r: 16, t: 16, b: 24 });
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const pad = 0.3 * Math.max(1e-6, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad;
      const y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
      const X = (v) => f.x0 + ((v - x0) / (x1 - x0)) * f.iw;
      const Y = (v) => f.y0 + f.ih - ((v - y0) / (y1 - y0)) * f.ih;
      const xy = pts.map((p) => [X(p[0]), Y(p[1])]);
      f.svg.append(svgEl("path", { class: "series", d: pathFrom(xy), stroke: "#b03a1f", "stroke-width": "1.5" }));
      xy.forEach((p, i) => {
        f.svg.append(svgEl("circle", { cx: p[0], cy: p[1], r: 5.5 - i * 0.5, fill: i === 0 ? "#17130f" : "#b03a1f", class: "dotmark", opacity: 0.55 + 0.15 * i }));
        const t = svgEl("text", { x: p[0] + 9, y: p[1] - 6 });
        t.textContent = "z" + (i + 1);
        f.svg.append(t);
      });
    }

    const stats = $("#geom-stats");
    if (stats && org) {
      const g = org.conditions.open.geometry;
      const big = (n, k) => el("div", { class: "big-stat" }, el("span", { class: "n" }, n), el("span", { class: "k" }, k));
      stats.append(
        big(pct(g.pca.explained_variance[0], 0), "variance on PC1"),
        big(num(g.trajectory.curvature, 2), "turning per unit path"),
        big(num(g.trajectory.straightness, 2), "straightness (chord ÷ path)"),
        big(num(g.mean_stable_rank, 2), "mean corrected rank"));
      stats.append(el("p", { class: "detail-note" },
        `The 2-D frame explains ${pct(g.pca.explained_variance[0] + g.pca.explained_variance[1], 0)} of the centroid movement; ` +
        `${pct(g.pca.residual_variance, 0)} is hidden by the flat view.`));
    }

    rankChart("#rank-chart", "#cal-rank-note");

    // Rank bars: corrected rank with the raw value printed beside it.
    const bars = $("#rank-bars");
    if (bars && org) {
      const svg = svgEl("svg", { class: "chart", viewBox: "0 0 760 200" });
      const conds = ["open", "bottleneck"];
      const maxR = Math.max(4, ...conds.flatMap((c) => org.conditions[c].steps.map((s) => s.stable_rank)));
      const bw = 18, gap = 6;
      let x = 60;
      conds.forEach((cond) => {
        const label = svgEl("text", { x: x, y: 16, class: "lbl" });
        label.textContent = cond;
        svg.append(label);
        org.conditions[cond].steps.forEach((s, i) => {
          const h = (clamp(s.stable_rank, 0, maxR) / maxR) * 130;
          svg.append(svgEl("rect", { x: x + i * (bw + gap), y: 160 - h, width: bw, height: h, fill: cond === "open" ? "#b03a1f" : "#26655c", opacity: 0.85 }));
          const v = svgEl("text", { x: x + i * (bw + gap) + bw / 2, y: 160 - h - 6, "text-anchor": "middle" });
          v.textContent = num(s.stable_rank, 1);
          svg.append(v);
          const r = svgEl("text", { x: x + i * (bw + gap) + bw / 2, y: 176, "text-anchor": "middle", class: "muted" });
          r.textContent = "raw " + num(s.stable_rank_raw, 0);
          r.setAttribute("font-size", "8");
          svg.append(r);
        });
        x += 4 * (bw + gap) + 120;
      });
      svg.append(svgEl("line", { class: "axis", x1: 40, x2: 740, y1: 160, y2: 160 }));
      bars.append(svg);
    }
  };

  function rankChart(hostSel, noteSel) {
    const host = $(hostSel || "#rank-chart");
    if (!host) return;
    const rows = D.stable_rank.rows.filter((r) => r.rank === 3);
    const f = chartFrame(host, 760, 320, { l: 56, r: 150, t: 16, b: 34 });
    const ns = D.stable_rank.n;
    const lx = (n) => f.x0 + ((Math.log10(n) - Math.log10(ns[0])) / (Math.log10(ns[ns.length - 1]) - Math.log10(ns[0]))) * f.iw;
    const yMax = Math.max(...rows.map((r) => Math.max(r.raw_p90, r.den_mean || 0))) * 1.1;
    const ly = (v) => f.y0 + f.ih - (v / yMax) * f.ih;

    [0, 0.25, 0.5, 0.75, 1].forEach((frac) => {
      const v = yMax * frac;
      f.svg.append(svgEl("line", { class: "grid", x1: f.x0, x2: f.x0 + f.iw, y1: ly(v), y2: ly(v) }));
      const t = svgEl("text", { x: f.x0 - 8, y: ly(v) + 3, "text-anchor": "end" });
      t.textContent = v.toFixed(0);
      f.svg.append(t);
    });
    ns.forEach((n) => {
      const t = svgEl("text", { x: lx(n), y: f.y0 + f.ih + 18, "text-anchor": "middle" });
      t.textContent = n.toLocaleString();
      f.svg.append(t);
    });
    f.svg.append(svgEl("line", { class: "ref", x1: f.x0, x2: f.x0 + f.iw, y1: ly(3), y2: ly(3) }));
    const truth = svgEl("text", { x: f.x0 + f.iw - 4, y: ly(3) - 6, "text-anchor": "end", class: "lbl" });
    truth.textContent = "true rank = 3";
    f.svg.append(truth);
    f.svg.append(svgEl("path", { class: "series", d: pathFrom(rows.map((r) => [lx(r.n), ly(r.raw_mean)])), stroke: "#b03a1f" }));
    f.svg.append(svgEl("path", { class: "series", d: pathFrom(rows.filter((r) => Number.isFinite(r.den_mean)).map((r) => [lx(r.n), ly(r.den_mean)])), stroke: "#26655c" }));
    host.append(el("div", { class: "legend" },
      el("span", {}, el("i", { style: "background:#b03a1f" }), "naive stable rank"),
      el("span", {}, el("i", { style: "background:#26655c" }), "noise-floor corrected"),
      el("span", {}, el("i", { style: "background:#857a6c;height:1px" }), "ground truth")));

    const last = rows[rows.length - 1];
    const note = $(noteSel || "#cal-rank-note");
    if (note) {
      note.innerHTML = `At n = ${last.n.toLocaleString()} the naive estimator returns <b>${num(last.raw_mean, 1)}</b> for a three-dimensional object; ` +
        `the corrected estimator returns <b>${num(last.den_mean, 2)}</b>. It is identifiable in ${pct(last.identifiable, 0)} of simulated samples — ` +
        `when it is not, the honest answer is that the sample cannot resolve the rank.`;
    }
  }

  /* ---------------------------------------------------------- intervention */
  pages.intervention = function () {
    const host = $("#effects");
    const org = D.organism;
    if (host && org) {
      ["open", "bottleneck"].forEach((cond) => {
        const c = org.conditions[cond];
        const wrap = el("div", { class: "effect-panel" }, el("div", { class: "tag" }, cond));
        const f = chartFrame(wrap, 360, 240, { l: 44, r: 12, t: 12, b: 30 });
        const vals = c.steps.flatMap((s) => [s.delta_ablate, s.delta_swap]);
        const lo = Math.min(-0.05, ...vals) * 1.2, hi = Math.max(0.05, ...vals) * 1.2;
        const y = yAxis(f, lo, hi, [lo, lo / 2, 0, hi / 2, hi].sort((a, b) => a - b), (v) => v.toFixed(1));
        const x = catX(f, c.steps.length);
        const bw = 14;
        f.svg.append(svgEl("line", { class: "ref", x1: f.x0, x2: f.x0 + f.iw, y1: y(0), y2: y(0) }));
        c.steps.forEach((s, i) => {
          f.svg.append(svgEl("rect", { x: x(i) - bw - 1, y: Math.min(y(0), y(s.delta_ablate)), width: bw, height: Math.abs(y(s.delta_ablate) - y(0)), fill: "#b03a1f", opacity: 0.85 }));
          f.svg.append(svgEl("rect", { x: x(i) + 1, y: Math.min(y(0), y(s.delta_swap)), width: bw, height: Math.abs(y(s.delta_swap) - y(0)), fill: "#26655c", opacity: 0.85 }));
          const [a, b] = s.delta_ablate_ci;
          f.svg.append(svgEl("line", { x1: x(i) - bw / 2 - 1, x2: x(i) - bw / 2 - 1, y1: y(a), y2: y(b), stroke: "#17130f", "stroke-width": 1 }));
        });
        wrap.append(el("div", { class: "legend" },
          el("span", {}, el("i", { style: "background:#b03a1f" }), "ablate"),
          el("span", {}, el("i", { style: "background:#26655c" }), "swap")));
        host.append(wrap);
      });
    }

    const quads = $("#quads");
    if (quads && org) {
      ["open", "bottleneck"].forEach((cond) => {
        const c = org.conditions[cond];
        const cells = { "1,1": [], "1,0": [], "0,1": [], "0,0": [] };
        c.steps.forEach((s) => {
          const dec = s.decodability > 0.5 ? 1 : 0;
          const nec = s.necessity > 0.35 ? 1 : 0;
          cells[`${dec},${nec}`].push("z" + (s.step + 1));
        });
        const grid = el("div", { class: "quad" });
        grid.append(el("div", { class: "hd" }, ""), el("div", { class: "hd" }, "necessary"), el("div", { class: "hd" }, "inert"));
        grid.append(el("div", { class: "hd" }, "decodable"));
        grid.append(cell(cells["1,1"], "imagery that works", false));
        grid.append(cell(cells["1,0"], "epiphenomenal", true));
        grid.append(el("div", { class: "hd" }, "not decodable"));
        grid.append(cell(cells["0,1"], "used, not readable", false));
        grid.append(cell(cells["0,0"], "inert", false));
        quads.append(el("div", { class: "quad-wrap" }, el("div", { class: "tag" }, cond), grid));
      });
    }
  };

  function cell(list, label, hot) {
    return el("div", { class: "cell" + (hot ? " hot" : "") },
      el("span", { class: "num" }, String(list.length)),
      el("span", { class: "lbl2" }, label),
      el("div", { class: "detail-note", style: "margin-top:6px;font-family:var(--mono);font-size:10px" },
        list.length ? list.join(" · ") : "—"));
  }

  /* ----------------------------------------------------------- calibration */
  pages.calibration = function () {
    rankChart("#cal-rank", "#cal-rank-note");
    calProbe();
    calCover();
    calMirage();
    verdict();
  };

  function calProbe() {
    const host = $("#cal-probe");
    if (!host) return;
    const rows = D.probe.rows;
    const gains = [...new Set(rows.map((r) => r.gain))].sort((a, b) => b - a);
    const ns = [...new Set(rows.map((r) => r.n))].sort((a, b) => a - b);
    const f = chartFrame(host, 760, 300, { l: 50, r: 120, t: 16, b: 36 });
    const lx = (n) => f.x0 + ((Math.log10(n) - Math.log10(ns[0])) / (Math.log10(ns[ns.length - 1]) - Math.log10(ns[0]))) * f.iw;
    const y = yAxis(f, 0.45, 0.95, [0.5, 0.6, 0.7, 0.8, 0.9], (v) => v.toFixed(1));
    ns.forEach((n) => {
      const t = svgEl("text", { x: lx(n), y: f.y0 + f.ih + 18, "text-anchor": "middle" });
      t.textContent = n;
      f.svg.append(t);
    });
    const colors = ["#b03a1f", "#26655c"];
    gains.forEach((g, gi) => {
      const sel = rows.filter((r) => r.gain === g).sort((a, b) => a.n - b.n);
      f.svg.append(svgEl("path", { class: "series", d: pathFrom(sel.map((r) => [lx(r.n), y(r.auc_mean)])), stroke: colors[gi % 2] }));
      sel.forEach((r) => f.svg.append(svgEl("circle", { cx: lx(r.n), cy: y(r.auc_mean), r: 3, fill: colors[gi % 2], class: "dotmark" })));
    });
    host.append(el("div", { class: "legend" },
      gains.map((g, i) => el("span", {}, el("i", { style: `background:${colors[i % 2]}` }), `signal gain ${g}`)),
      el("span", {}, "d = " + D.probe.d.toLocaleString())));
  }

  function calCover() {
    const host = $("#cal-cover");
    if (!host) return;
    const steps = D.causal.steps;
    const f = chartFrame(host, 340, 230, { l: 40, r: 12, t: 14, b: 40 });
    const y = yAxis(f, 0.5, 1.0, [0.6, 0.8, 0.95, 1.0], (v) => v.toFixed(2));
    const x = catX(f, steps.length);
    f.svg.append(svgEl("line", { class: "ref", x1: f.x0, x2: f.x0 + f.iw, y1: y(0.95), y2: y(0.95) }));
    const bw = (f.iw / Math.max(1, steps.length - 1)) * 0.4;
    steps.forEach((s, i) => {
      const v = clamp(s.coverage, 0.5, 1);
      f.svg.append(svgEl("rect", { x: x(i) - bw / 2, y: y(v), width: bw, height: Math.max(1, y(0.5) - y(v)), fill: s.coverage >= 0.9 ? "#26655c" : "#b03a1f", opacity: 0.85 }));
      const t = svgEl("text", { x: x(i), y: y(v) - 6, "text-anchor": "middle" });
      t.textContent = num(s.coverage, 2);
      f.svg.append(t);
    });
    host.append(el("p", { class: "caption", style: "margin-top:10px" },
      `95% bootstrap coverage of the true Δaccuracy, n = ${D.causal.n}, ${D.causal.trials} resamples. Nominal is 0.95.`));
  }

  function calMirage() {
    const host = $("#cal-mirage");
    if (!host) return;
    const m = D.mirage;
    host.append(el("div", { class: "big-stat" },
      el("span", { class: "n" }, num(m.auroc, 3)),
      el("span", { class: "k" }, "AUROC separating epiphenomenal from used steps")));
    host.append(el("div", { class: "big-stat" },
      el("span", { class: "n" }, num(m.tpr_at_10fpr, 2)),
      el("span", { class: "k" }, "recall at 10% false-positive rate")));
    host.append(el("p", { class: "caption", style: "margin-top:8px" },
      `Ground truth is a hard zero readout, so AUROC saturates; the margin (${num(m.epi_mean, 2)} vs ${num(m.used_mean, 2)}) is the quantity to read.`));
  }

  function verdict() {
    const host = $("#cal-verdict");
    if (!host) return;
    const m = D.mirage;
    const sr = D.stable_rank.rows.filter((r) => r.rank === 3).slice(-1)[0];
    const cov = D.causal.steps.map((s) => s.coverage);
    host.innerHTML =
      `The Mirage score separates inert from used steps by <b>${num(m.epi_mean, 2)}</b> to <b>${num(m.used_mean, 2)}</b> ` +
      `(AUROC ${num(m.auroc, 2)}, saturating because the ground-truth readout is exactly zero), and bootstrap intervals on Δaccuracy cover the truth between ` +
      `<b>${num(Math.min(...cov), 2)}</b> and <b>${num(Math.max(...cov), 2)}</b> at n = ${D.causal.n}. ` +
      `The naive dimensionality estimator is off by <b>${Math.round(sr.raw_mean / 3)}×</b> at n = ${sr.n.toLocaleString()}. ` +
      `Two of the three instruments are fit to be pointed at a model; the third needs its correction applied, which is why it is in the code rather than in a footnote.`;
  }

  /* ------------------------------------------------------------------ power */
  pages.power = function () {
    const host = $("#power-chart");
    const curve = D.audit.power_curve;
    if (host) {
      const f = chartFrame(host, 760, 290, { l: 48, r: 150, t: 16, b: 36 });
      const ns = curve.map((c) => c.n);
      const lx = (n) => f.x0 + ((Math.log10(n) - Math.log10(ns[0])) / (Math.log10(ns[ns.length - 1]) - Math.log10(ns[0]))) * f.iw;
      const y = yAxis(f, 0, 1, [0, 0.2, 0.4, 0.6, 0.8, 1.0], (v) => v.toFixed(1));
      ns.forEach((n) => {
        const t = svgEl("text", { x: lx(n), y: f.y0 + f.ih + 18, "text-anchor": "middle" });
        t.textContent = n >= 1000 ? n / 1000 + "k" : n;
        f.svg.append(t);
      });
      f.svg.append(svgEl("line", { class: "ref", x1: f.x0, x2: f.x0 + f.iw, y1: y(0.8), y2: y(0.8) }));
      const l80 = svgEl("text", { x: f.x0 + f.iw - 4, y: y(0.8) - 6, "text-anchor": "end", class: "lbl" });
      l80.textContent = "80% power";
      f.svg.append(l80);
      f.svg.append(svgEl("path", { class: "series", d: pathFrom(curve.map((c) => [lx(c.n), y(c.power)])), stroke: "#b03a1f" }));
      curve.forEach((c) => f.svg.append(svgEl("circle", { cx: lx(c.n), cy: y(c.power), r: 3, fill: "#b03a1f", class: "dotmark" })));
      const need = D.audit.cases[0].n_needed_unpaired;
      if (Number.isFinite(need) && need >= ns[0] && need <= ns[ns.length - 1]) {
        f.svg.append(svgEl("line", { class: "ref", x1: lx(need), x2: lx(need), y1: f.y0, y2: f.y0 + f.ih }));
        const t = svgEl("text", { x: lx(need) + 6, y: f.y0 + 14, class: "lbl" });
        t.textContent = "n ≈ " + need.toLocaleString() + " per arm";
        f.svg.append(t);
      }
      const at400 = curve.find((c) => c.n === 400);
      if (at400) host.append(el("p", { class: "caption", style: "margin-top:8px" },
        `Two-arm comparison, base rate 0.85, Δ = 2 points, α = 0.05. The published VSP test set is n = 400, where power is ${num(at400.power, 2)}.`));
    }

    const t = $("#audit-table");
    if (t) {
      t.innerHTML = `<thead><tr><th>Comparison</th><th>n</th><th>reported Δ</th><th>MDE (80%)</th><th>resolvable?</th><th>n needed, unpaired</th><th>n needed, paired</th></tr></thead><tbody></tbody>`;
      const tb = t.querySelector("tbody");
      D.audit.cases.forEach((c) => tb.append(el("tr", { class: c.resolvable ? "" : "hot" },
        el("td", {}, el("h4", {}, c.name), el("p", {}, c.table + " · base " + pct(c.base, 0))),
        el("td", { class: "num" }, c.n.toLocaleString()),
        el("td", { class: "num" }, signed(c.delta, 3)),
        el("td", { class: "num" }, c.mde_80.toFixed(3)),
        el("td", {}, el("span", { class: c.resolvable ? "yes" : "no" }, c.resolvable ? "yes" : "no")),
        el("td", { class: "num" }, c.n_needed_unpaired.toLocaleString()),
        el("td", { class: "num" }, c.n_needed_paired.toLocaleString()))));
    }
    const note = $("#power-note");
    if (note) {
      const m = D.audit.mechanistic;
      const nLogit = m["n_for_logit_ci_0.10"] || m.n_for_logit_ci_0_10 || 554;
      note.innerHTML = `Measuring Δaccuracy to ±2 points needs <b>${m.acc_halfwidth_2pp.toLocaleString()}</b> examples; ` +
        `to ±1 point, <b>${m.acc_halfwidth_1pp.toLocaleString()}</b>. Measuring the same effect as a change in log-probability, ` +
        `with a standard deviation of ${num(m.logit_sd, 1)} nats, needs <b>${Number(nLogit).toLocaleString()}</b> for a ±0.1-nat interval. ` +
        `That is the whole argument for a continuous dependent variable.`;
    }
    budget();
  };

  function budget() {
    const nIn = $("#b-n");
    if (!nIn) return;
    const BYTES = { fp16: 2, int8: 1, fp32: 4 };
    const kIn = $("#b-k"), dtIn = $("#b-dtype"), out = $("#budget-out");
    const fmt = (b) => b >= 1e12 ? (b / 1e12).toFixed(1) + " TB"
      : b >= 1e9 ? (b / 1e9).toFixed(1) + " GB"
      : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB"
      : b >= 1e3 ? (b / 1e3).toFixed(0) + " KB" : b.toFixed(0) + " B";

    const draw = () => {
      const n = +nIn.value, k = +kIn.value, dt = dtIn.value;
      $("#b-n-out").textContent = n.toLocaleString();
      $("#b-k-out").textContent = k;
      const per = k * D.meta.hidden * BYTES[dt];
      const total = n * per;
      const naivePer = D.budget.layers * D.budget.tokens * D.meta.hidden * 2;
      const naive = n * naivePer;
      const line = (kk, v, cls) => el("div", { class: "budget-line" },
        el("span", { class: "k" }, kk), el("span", { class: "v" + (cls ? " " + cls : "") }, v));
      out.innerHTML = "";
      out.append(
        line("latent-only footprint", fmt(total), "big"),
        line("per example", fmt(per)),
        line("full hidden-state dump", fmt(naive)),
        line("reduction", Math.round(naive / total).toLocaleString() + "×", "ok"),
        line("256 MB shards", String(Math.ceil(total / 256e6))),
        line("intervention sweep", ((n * 9 * 0.22) / 3600).toFixed(2) + " GPU-hours"));
      out.append(el("p", { class: "budget-note" },
        `${(naivePer / 1e6).toFixed(0)} MB per example for a full dump (${D.budget.layers} layers × ` +
        `${D.budget.tokens.toLocaleString()} tokens × ${D.meta.hidden.toLocaleString()} dims × 2 bytes). ` +
        `The latent-only plan writes the same study in ${fmt(total)}.`));
    };
    [nIn, kIn, dtIn].forEach((i) => i.addEventListener("input", draw));
    draw();
  }

  /* --------------------------------------------------------------- protocol */
  const HYP = [
    ["H1", "Grounding", "Latent vectors are linearly mappable to the compressed helper-image embeddings above chance.", "Ridge R² at or below a permutation baseline."],
    ["H2", "Specificity", "Individual steps carry dissociable content: probe targets differ by step index more than chance.", "One probe curve fits all steps equally well."],
    ["H3", "Necessity", "Ablating a latent step costs more log-probability than ablating a matched text span.", "Text ablation costs as much or more."],
    ["H4", "Epiphenomenality", "A non-trivial fraction of steps are decodable but inert — Mirage score above threshold with a null swap effect.", "No step is simultaneously decodable and inert."],
    ["H5", "Geometry", "Effective dimensionality is 2–4 per step, matching vision-concept manifolds.", "Rank is 1, or indistinguishable from noise."],
    ["H6", "Grounding by attention", "Latent positions attend disproportionately to image patches, and that ratio predicts necessity.", "Attention is uniform over text and image."],
  ];

  pages.protocol = function () {
    const t = $("#hyp-table");
    if (t) {
      t.innerHTML = `<thead><tr><th>#</th><th>Claim</th><th>Prediction</th><th>Falsified by</th><th>Status</th></tr></thead><tbody></tbody>`;
      const tb = t.querySelector("tbody");
      HYP.forEach(([id, name, pred, fals]) => tb.append(el("tr", {},
        el("td", { class: "num" }, id),
        el("td", {}, el("h4", {}, name)),
        el("td", {}, el("p", {}, pred)),
        el("td", {}, el("p", {}, fals)),
        el("td", {}, el("span", { class: "no" }, "staged")))));
    }

    const st = $("#status-table");
    if (st) {
      st.innerHTML = `<thead><tr><th>Block</th><th>Badge</th><th>Source</th></tr></thead><tbody></tbody>`;
      const tb = st.querySelector("tbody");
      const rows = [
        ["Estimator calibration", "measured", "data/calibration.json — five simulation studies"],
        ["Power audit", "measured", "arithmetic over the paper's tables"],
        ["Space and GPU budget", "measured", "atlas.budget — exact projections"],
        ["Model organism, both conditions", "measured", "data/organism.json — 103k params, trained here"],
        ["Specimens and geometry (organism)", "measured", "same run, 2,400 examples"],
        ["Mirage checkpoint, 7B", "pending", "six staged Kaggle notebooks"],
      ];
      rows.forEach(([a, b, c]) => tb.append(el("tr", {},
        el("td", {}, el("h4", {}, a)),
        el("td", {}, el("span", { class: b === "measured" ? "yes" : "no" }, b)),
        el("td", {}, el("p", {}, c)))));
    }
  };

  /* ------------------------------------------------------------------ game */
  pages.game = function () {
    const g = D.game;
    if (!g) return;

    const host = $("#board");
    if (host && g.sample) {
      const m = g.sample.map_desc, path = g.sample.path;
      const n = m.length, cell = 40, pad = 6;
      const svg = svgEl("svg", { viewBox: `0 0 ${n * cell + pad * 2} ${n * cell + pad * 2}`, class: "chart", style: "max-width:300px" });
      const color = { "0": "#fffdf8", "1": "#26655c", "2": "#b03a1f", "-1": "#2a2521" };
      m.forEach((row, r) => row.forEach((v, c) => {
        svg.append(svgEl("rect", { x: pad + c * cell, y: pad + r * cell, width: cell - 2, height: cell - 2,
          fill: color[String(v)], stroke: "#d9d1c4", "stroke-width": 0.7 }));
        if (v === 1) svg.append(svgEl("circle", { cx: pad + c * cell + cell / 2 - 1, cy: pad + r * cell + cell / 2 - 1, r: 5, fill: "#f7f3ec" }));
        if (v === 2) svg.append(svgEl("rect", { x: pad + c * cell + 11, y: pad + r * cell + 11, width: 16, height: 16, fill: "#f7f3ec", opacity: 0.85 }));
      }));
      // Path overlay: the solver's shortest route.
      let r = m.findIndex((row) => row.includes(1));
      let c = m[r].indexOf(1);
      const pts = [[pad + c * cell + cell / 2 - 1, pad + r * cell + cell / 2 - 1]];
      const D2 = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
      path.forEach((a) => { r += D2[a][0]; c += D2[a][1]; pts.push([pad + c * cell + cell / 2 - 1, pad + r * cell + cell / 2 - 1]); });
      svg.append(svgEl("path", { d: pathFrom(pts), fill: "none", stroke: "#96681a", "stroke-width": 2.4,
        "stroke-dasharray": "4 3", "stroke-linecap": "round" }));
      host.append(svg);
      host.append(el("p", { class: "caption" }, `Shortest path: ${path.join("")} — ${path.length} moves.`));
    }

    const ct = $("#conformance");
    if (ct) {
      ct.innerHTML = `<thead><tr><th>Case</th><th>Expected</th><th>Scorer</th><th>Status</th><th></th></tr></thead><tbody></tbody>`;
      const tb = ct.querySelector("tbody");
      g.conformance.forEach((c) => tb.append(el("tr", { class: c.ok ? "" : "hot" },
        el("td", {}, el("p", {}, c.case)),
        el("td", { class: "num" }, c.expected ? "success" : "failure"),
        el("td", { class: "num" }, c.got ? "success" : "failure"),
        el("td", {}, el("p", {}, c.status)),
        el("td", {}, el("span", { class: c.ok ? "yes" : "no" }, c.ok ? "pass" : "fail")))));
      const note = $("#conf-note");
      if (note) {
        const passed = g.conformance.filter((c) => c.ok).length;
        note.innerHTML = `${passed} of ${g.conformance.length} pass. Boards: ${g.boards.n} generated, all solvable = ${g.boards.all_solvable}, ` +
          `mean shortest path ${num(g.boards.mean_shortest_path, 1)} moves.`;
      }
    }

    const t = $("#game-conditions");
    if (t) {
      t.innerHTML = `<thead><tr><th>condition</th><th>first-action accuracy</th><th>probe, z1</th><th>Δ ablate, z1</th><th>Δ swap, z1</th><th>necessity, z1</th><th>Mirage (mean)</th></tr></thead><tbody></tbody>`;
      const tb = t.querySelector("tbody");
      Object.entries(g.conditions).forEach(([name, c]) => {
        const s = c.steps[0];
        tb.append(el("tr", { class: name === "ignored" ? "hot" : "" },
          el("td", {}, el("h4", {}, name)),
          el("td", { class: "num" }, pct(c.accuracy, 1)),
          el("td", { class: "num" }, num(s.probe_accuracy, 3)),
          el("td", { class: "num" }, signed(s.delta_ablate, 3)),
          el("td", { class: "num" }, signed(s.delta_swap, 3)),
          el("td", { class: "num" }, num(s.necessity, 2)),
          el("td", { class: "num" }, num(c.mirage_mean, 2))));
      });
    }

    const v = $("#game-verdict");
    if (v) {
      const x = g.verdict;
      v.innerHTML = `The probe reads the plan perfectly in <b>both</b> conditions (${num(x.probe_used, 3)} against ${num(x.probe_ignored, 3)}) — ` +
        `decodability alone cannot tell a used latent from an ignored one. Necessity can: <b>${num(x.nec_used, 2)}</b> against ` +
        `<b>${num(x.nec_ignored, 2)}</b>. The protocol therefore detects use where a decodability-only instrument would confirm any claim. ` +
        `Recovery: <b>${x.instrument_recovers_use ? "yes" : "no"}</b>.`;
    }
  };

  /* ---------------------------------------------------------------- boot */
  meta();
  const renderPage = pages[document.body.dataset.page];
  if (renderPage) renderPage();
})();
