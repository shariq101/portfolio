/* ============================================================
   THE DICTIONARY INSIDE — course runtime + interactive figures
   Vanilla JS. No dependencies.
   ============================================================ */
(() => {
  "use strict";

  /* ---------------- core helpers ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const fmt = (x, d = 2) => Number(x).toFixed(d);
  const pct = (x, d = 0) => (100 * x).toFixed(d) + "%";
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const PAL_KEYS = ["accent", "teal", "gold", "violet", "blue", "good", "bad"];
  const pal = () => {
    const p = {
      paper: css("--paper"), panel: css("--panel"), panel2: css("--panel-2"),
      ink: css("--ink"), ink2: css("--ink-2"), muted: css("--muted"),
      faint: css("--faint"), rule: css("--rule"), strong: css("--rule-strong"),
    };
    PAL_KEYS.forEach((k) => (p[k] = css("--" + k)));
    return p;
  };
  const ink = (i) => [css("--accent"), css("--teal"), css("--gold"), css("--violet"), css("--blue"), css("--good"), css("--bad")][i % 7];

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function button(label, cls = "w-btn") {
    const b = el("button", cls, label);
    b.type = "button";
    return b;
  }
  function slider(label, min, max, step, value, onInput) {
    const wrap = el("div", "w-control");
    const lab = el("label", null, label + ' <output></output>');
    const out = $("output", lab);
    const inp = el("input");
    inp.type = "range"; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
    const sync = () => { out.textContent = (+inp.value).toString(); };
    inp.addEventListener("input", () => { sync(); onInput(+inp.value); });
    sync();
    wrap.append(lab, inp);
    return wrap;
  }
  function readout(rows) {
    const r = el("div", "w-readout");
    r.innerHTML = rows.map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join("");
    return r;
  }
  function legend(items) {
    const l = el("div", "w-legend");
    l.innerHTML = items.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join("");
    return l;
  }

  const redraws = new Set();
  function onRedraw(fn) { redraws.add(fn); return fn; }

  const registry = new Map();
  function register(name, fn) { registry.set(name, fn); }
  function bootWidgets() {
    $$("[data-widget]").forEach((node) => {
      const fn = registry.get(node.dataset.widget);
      if (!fn) { console.warn("Unknown widget:", node.dataset.widget); return; }
      try { fn(node); }
      catch (err) { console.error("Widget failed:", node.dataset.widget, err); }
    });
  }

  function canvasWidget(root, height, draw, opts = {}) {
    const cv = el("canvas");
    cv.setAttribute("role", "img");
    if (opts.label) cv.setAttribute("aria-label", opts.label);
    cv.style.height = height + "px";
    cv.style.width = "100%";
    const ctx = cv.getContext("2d");
    const render = () => {
      const w = Math.max(280, cv.clientWidth || root.clientWidth || 560);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(height * dpr)) {
        cv.width = Math.round(w * dpr); cv.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, height);
      draw(ctx, w, height, pal());
    };
    root.append(cv);
    const ro = new ResizeObserver(render);
    ro.observe(cv);
    onRedraw(render);
    requestAnimationFrame(render);
    return { cv, ctx, render };
  }

  function frame(ctx, p, x, y, w, h) {
    ctx.fillStyle = p.panel; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = p.rule; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
  }
  function text(ctx, s, x, y, { color, size = 11, font = "sans", align = "left", weight = "" } = {}) {
    ctx.fillStyle = color || css("--muted");
    ctx.font = `${weight} ${size}px ${font === "mono" ? '"SF Mono", ui-monospace, Menlo, monospace' : '"Helvetica Neue", Arial, sans-serif'}`;
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
  }
  function line(ctx, x1, y1, x2, y2, color, width = 1, dash = null) {
    ctx.save(); ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  /* ---------------- theme, drawer, progress ---------------- */
  const root = document.documentElement;
  const themeBtn = $("#theme-toggle");
  if (themeBtn) themeBtn.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("mfc-theme", next); } catch (e) {}
    setTimeout(() => redraws.forEach((f) => f()), 40);
  });

  const drawer = $("#mobile-drawer");
  const openBtn = $("#menu-open");
  const closeBtn = $("#menu-close");
  const setDrawer = (open) => {
    if (!drawer) return;
    drawer.hidden = !open;
    if (openBtn) openBtn.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
  };
  openBtn && openBtn.addEventListener("click", () => setDrawer(true));
  closeBtn && closeBtn.addEventListener("click", () => setDrawer(false));

  window.addEventListener("scroll", () => {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    const bar = $("#readbar");
    if (bar) bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
  }, { passive: true });

  // completion tracking
  const DONE_KEY = "mfc-done";
  const doneSet = () => {
    try { return new Set(JSON.parse(localStorage.getItem(DONE_KEY) || "[]")); }
    catch (e) { return new Set(); }
  };
  const saveDone = (s) => { try { localStorage.setItem(DONE_KEY, JSON.stringify([...s])); } catch (e) {} };
  const doneBtn = $("[data-complete]");
  if (doneBtn) {
    const slug = doneBtn.dataset.complete;
    const sync = () => {
      const on = doneSet().has(slug);
      doneBtn.setAttribute("aria-pressed", String(on));
      doneBtn.innerHTML = `<span class="check" aria-hidden="true"></span> ${on ? "Completed" : "Mark complete"}`;
    };
    sync();
    doneBtn.addEventListener("click", () => {
      const s = doneSet();
      s.has(slug) ? s.delete(slug) : s.add(slug);
      saveDone(s); sync(); updateRing();
    });
  }
  function updateRing() {
    const ring = $(".ring"); if (!ring) return;
    const n = doneSet().size; const p = (n / 14) * 100;
    ring.style.setProperty("--p", p.toFixed(1));
    const num = $("b", ring); if (num) num.textContent = n;
    const t = $(".ring-wrap p"); if (t) t.innerHTML = `<b>${n} / 14</b> weeks marked complete`;
    $$(".week-card").forEach((c) => c.classList.toggle("is-done", doneSet().has(c.dataset.week || "")));
  }
  updateRing();

  // generic filter lists (glossary)
  $$("[data-filter]").forEach((box) => {
    const input = $("input", box);
    const list = $("[data-filter-list]", box.parentElement) || $("[data-filter-list]", box.nextElementSibling || box);
    const items = $$("[data-term]", list || box.parentElement);
    const count = $("[data-count]", box);
    const sync = () => {
      const q = (input.value || "").trim().toLowerCase();
      let n = 0;
      items.forEach((it) => {
        const hit = !q || it.textContent.toLowerCase().includes(q);
        it.hidden = !hit; if (hit) n++;
      });
      if (count) count.textContent = n + " terms";
    };
    input.addEventListener("input", sync);
    sync();
  });

  // quiz
  $$(".quiz").forEach((q) => {
    const correct = q.dataset.correct;
    const fb = $(".quiz-fb", q);
    $$(".quiz-opt", q).forEach((o) => o.addEventListener("click", () => {
      const ok = o.dataset.opt === correct;
      o.classList.add(ok ? "is-correct" : "is-wrong");
      if (fb) fb.textContent = ok ? "Correct. " + (q.dataset.why || "") : "Not quite — reread the section and try again.";
    }));
  });

  /* ---------------- search ---------------- */
  const overlay = $("#search-overlay");
  const input = $("#search-input");
  let index = null, results = [], sel = 0;
  const loadIndex = async () => {
    if (index) return index;
    const base = document.body.dataset.base || "";
    const res = await fetch(base + "search-index.json");
    index = await res.json();
    return index;
  };
  const openSearch = async () => {
    if (!overlay) return;
    overlay.hidden = false; document.body.style.overflow = "hidden";
    input.value = ""; input.focus();
    await loadIndex(); renderSearch("");
  };
  const closeSearch = () => {
    if (!overlay) return;
    overlay.hidden = true; document.body.style.overflow = "";
  };
  function score(entry, q) {
    const hay = (entry.t + " " + entry.h + " " + entry.s).toLowerCase();
    if (!q) return 1;
    let s = 0;
    q.split(/\s+/).forEach((w) => {
      if (!w) return;
      if (entry.h.toLowerCase().includes(w)) s += 5;
      if (entry.t.toLowerCase().includes(w)) s += 4;
      if (hay.includes(w)) s += 1;
    });
    return s;
  }
  function renderSearch(q) {
    const box = $("#search-results"); if (!box) return;
    const query = q.trim().toLowerCase();
    results = (index || []).map((e) => [score(e, query), e]).filter(([s]) => s > 0)
      .sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, e]) => e);
    sel = 0;
    $("#search-count").textContent = results.length ? results.length + " results" : "";
    if (!results.length) { box.innerHTML = '<p class="search-empty">No matches. Try “superposition”, “absorption”, “attribution”, or “resampling”.</p>'; return; }
    const base = document.body.dataset.base || "";
    box.innerHTML = results.map((r, i) =>
      `<a class="sr-item${i === 0 ? " is-sel" : ""}" href="${base}${r.u}">
        <div class="sr-t">${esc(r.t)}</div><h4>${esc(r.h)}</h4><p>${esc(r.s.slice(0, 130))}</p></a>`).join("");
    $$(".sr-item", box).forEach((a, i) => {
      a.addEventListener("mouseenter", () => { sel = i; paintSel(); });
    });
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function paintSel() {
    $$(".sr-item").forEach((a, i) => a.classList.toggle("is-sel", i === sel));
  }
  const openResult = () => { if (results[sel]) location.href = (document.body.dataset.base || "") + results[sel].u; };
  $("#search-open") && $("#search-open").addEventListener("click", openSearch);
  overlay && overlay.addEventListener("click", (e) => { if (e.target === overlay) closeSearch(); });
  input && input.addEventListener("input", () => renderSearch(input.value));
  document.addEventListener("keydown", (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((e.key === "/" && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
      e.preventDefault(); openSearch();
    }
    if (overlay && !overlay.hidden) {
      if (e.key === "Escape") closeSearch();
      if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(results.length - 1, sel + 1); paintSel(); $(".sr-item.is-sel")?.scrollIntoView({ block: "nearest" }); }
      if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); paintSel(); $(".sr-item.is-sel")?.scrollIntoView({ block: "nearest" }); }
      if (e.key === "Enter") { e.preventDefault(); openResult(); }
    }
  });

  // active TOC
  const tocLinks = $$(".toc a");
  if (tocLinks.length) {
    const map = new Map(tocLinks.map((a) => [a.getAttribute("href").slice(1), a]));
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          tocLinks.forEach((a) => a.classList.remove("is-active"));
          map.get(en.target.id)?.classList.add("is-active");
        }
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    $$("main h2[id]").forEach((h) => obs.observe(h));
  }

  /* ============================================================
     WIDGET: hero map
     ============================================================ */
  register("hero-map", (root) => {
    const wrap = el("div", "widget");
    const controls = el("div", "w-controls");
    const trainBtn = button("Sample a new activation", "w-btn primary");
    controls.append(trainBtn);
    const { cv, render } = canvasWidget(wrap, 250, (ctx, w, h, p) => {
      const cx = w / 2, cy = h / 2 + 4, R = Math.min(w, h) * .37;
      const feats = ["Arabic script", "DNA", "base64", "HTML", "sadness", "bridge", "Python", "praise", "deception", "Hebrew", "LaTeX", "music"];
      const active = activeSet;
      ctx.save();
      ctx.strokeStyle = p.rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      feats.forEach((f, i) => {
        const a = -Math.PI / 2 + i * (Math.PI * 2 / feats.length);
        const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        const on = active.has(i);
        line(ctx, cx, cy, x, y, on ? ink(i) : p.rule, on ? 1.8 : 1);
        ctx.beginPath(); ctx.arc(x, y, on ? 3.4 : 2, 0, Math.PI * 2);
        ctx.fillStyle = on ? ink(i) : p.strong; ctx.fill();
        text(ctx, f, x + Math.cos(a) * 9, y + Math.sin(a) * 9 + 3.5, {
          color: on ? p.ink : p.faint, size: 8.5, font: "mono", align: Math.cos(a) < -.2 ? "right" : Math.cos(a) > .2 ? "left" : "center"
        });
      });
      // sum vector
      let vx = 0, vy = 0;
      active.forEach((i) => { const a = -Math.PI / 2 + i * (Math.PI * 2 / feats.length); vx += Math.cos(a); vy += Math.sin(a); });
      const m = Math.hypot(vx, vy) || 1;
      line(ctx, cx, cy, cx + vx / m * R * .9, cy + vy / m * R * .9, p.accent, 2.4);
      ctx.beginPath(); ctx.arc(cx + vx / m * R * .9, cy + vy / m * R * .9, 4, 0, Math.PI * 2); ctx.fillStyle = p.accent; ctx.fill();
      ctx.restore();
    }, { label: "Sparse feature directions on a circle with active features summing to one activation vector" });
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let activeSet = new Set([0, 2, 6]);
    const sample = () => {
      activeSet = new Set();
      for (let i = 0; i < 12; i++) if (rnd() < .13) activeSet.add(i);
      if (!activeSet.size) activeSet.add(Math.floor(rnd() * 12));
      render();
    };
    trainBtn.addEventListener("click", sample);
    const note = el("p", "w-note", "One activation vector (red) is the sum of a few active feature directions. The model never stores a label — the geometry is the code.");
    wrap.append(controls, note);
    root.append(wrap);
  });

  /* ============================================================
     WIDGET: superposition trainer (real gradient descent, d=2)
     ============================================================ */
  register("superposition", (root) => {
    const wrap = el("div", "widget");
    let n = 5, density = .06, W = [], losses = [], stepCount = 0;
    const adam = { m: null, v: null, t: 0 };
    let h = 300;

    const init = () => {
      W = [[], []];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        W[0][i] = Math.cos(a); W[1][i] = Math.sin(a);
      }
      adam.m = [Array(n).fill(0), Array(n).fill(0)];
      adam.v = [Array(n).fill(0), Array(n).fill(0)];
      adam.t = 0; losses = []; stepCount = 0;
      render();
    };
    const sample = () => {
      const x = Array(n).fill(0);
      for (let i = 0; i < n; i++) if (Math.random() < density) x[i] = 1;
      if (x.every((v) => v === 0)) x[Math.floor(Math.random() * n)] = 1;
      return x;
    };
    // tied weights: x_hat_i = ReLU(w_i · (W x)); loss = sum_i (x_i - x_hat_i)^2
    const train = (steps) => {
      const B = 96, lr = .018;
      let last = 0;
      for (let s = 0; s < steps; s++) {
        const g = [Array(n).fill(0), Array(n).fill(0)];
        let L = 0;
        for (let b = 0; b < B; b++) {
          const x = sample();
          let z0 = 0, z1 = 0;
          for (let i = 0; i < n; i++) { if (x[i]) { z0 += W[0][i]; z1 += W[1][i]; } }
          const r = [], mask = [], dr = [];
          for (let i = 0; i < n; i++) {
            const pre = W[0][i] * z0 + W[1][i] * z1;
            mask[i] = pre > 0 ? 1 : 0; r[i] = mask[i] ? pre : 0;
            dr[i] = -2 * (x[i] - r[i]) * mask[i];
            L += (x[i] - r[i]) ** 2;
          }
          let dz0 = 0, dz1 = 0;
          for (let i = 0; i < n; i++) { dz0 += dr[i] * W[0][i]; dz1 += dr[i] * W[1][i]; }
          for (let i = 0; i < n; i++) {
            g[0][i] += dz0 * x[i] + z0 * dr[i];
            g[1][i] += dz1 * x[i] + z1 * dr[i];
          }
        }
        last = L / B;
        adam.t++;
        for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) {
          const gr = g[k][i] / B;
          adam.m[k][i] = .9 * adam.m[k][i] + .1 * gr;
          adam.v[k][i] = .999 * adam.v[k][i] + .001 * gr * gr;
          const mh = adam.m[k][i] / (1 - Math.pow(.9, adam.t));
          const vh = adam.v[k][i] / (1 - Math.pow(.999, adam.t));
          W[k][i] -= lr * mh / (Math.sqrt(vh) + 1e-8);
        }
        for (let i = 0; i < n; i++) {
          const m = Math.hypot(W[0][i], W[1][i]) || 1;
          W[0][i] /= m; W[1][i] /= m;
        }
        if (s % 10 === 0) losses.push(last);
      }
      stepCount += steps;
      if (losses.length > 140) losses = losses.slice(-140);
      render(last);
    };

    const { cv, render: redraw } = canvasWidget(wrap, 300, (ctx, w, hh, p) => {
      const cx = w * .34, cy = hh * .54, R = Math.min(w * .3, hh * .36);
      ctx.save();
      ctx.strokeStyle = p.rule; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      line(ctx, cx - R * 1.3, cy, cx + R * 1.3, cy, p.rule);
      line(ctx, cx, cy - R * 1.3, cx, cy + R * 1.3, p.rule);
      let maxCos = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) maxCos = Math.max(maxCos, Math.abs(W[0][i] * W[0][j] + W[1][i] * W[1][j]));
      }
      for (let i = 0; i < n; i++) {
        const x = cx + W[0][i] * R, y = cy + W[1][i] * R;
        const c = ink(i);
        line(ctx, cx, cy, x, y, c, 2);
        ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill();
        text(ctx, "f" + (i + 1), x + W[0][i] * 9, y + W[1][i] * 9 + 3, { color: c, size: 9.5, font: "mono", align: "center" });
      }
      text(ctx, "2-dimensional activation space", cx, hh - 12, { color: p.faint, size: 9, font: "mono", align: "center" });

      // loss sparkline
      const lx = w * .64, ly = 26, lw = w * .3, lh = 90;
      frame(ctx, p, lx, ly, lw, lh);
      if (losses.length > 2) {
        const mx = Math.max(...losses), mn = Math.min(...losses);
        ctx.beginPath();
        losses.forEach((v, i) => {
          const X = lx + 6 + (i / (losses.length - 1)) * (lw - 12);
          const Y = ly + lh - 8 - ((v - mn) / (mx - mn + 1e-9)) * (lh - 16);
          i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        });
        ctx.strokeStyle = p.accent; ctx.lineWidth = 1.6; ctx.stroke();
      }
      text(ctx, "reconstruction loss", lx + 6, ly + 14, { color: p.muted, size: 8.5, font: "mono" });
      text(ctx, "max |cos| between features: " + fmt(maxCos, 2), w * .64, hh - 26, { color: p.muted, size: 9.5, font: "mono" });
      text(ctx, n + " features / 2 dimensions", w * .64, hh - 10, { color: p.accent, size: 9.5, font: "mono" });
      ctx.restore();
    }, { label: "Feature directions learned by a two-dimensional superposition toy model" });
    const render = (loss) => { redraw(); if (loss != null) lossEl.textContent = fmt(loss, 3); };

    const controls = el("div", "w-controls");
    const nCtrl = slider("features (n)", 3, 8, 1, n, (v) => { n = v; init(); });
    const dCtrl = slider("sparsity p", .02, .6, .01, density, (v) => { density = v; losses = []; });
    const btnRow = el("div", "w-row");
    const run = button("Train 600 steps", "w-btn primary");
    const reset = button("Reset");
    btnRow.append(run, reset);
    controls.append(nCtrl, dCtrl, btnRow);
    const ro = el("div", "w-readout");
    ro.innerHTML = '<span>density <b id="sx-d">0.06</b></span><span>loss <b id="sx-l">—</b></span><span>dimensions <b>2</b></span>';
    const lossEl = $("#sx-l", ro);
    $("#sx-d", ro).textContent = density.toFixed(2);
    dCtrl.querySelector("input").addEventListener("input", (e) => { $("#sx-d", ro).textContent = (+e.target.value).toFixed(2); });
    run.addEventListener("click", () => { run.disabled = true; requestAnimationFrame(() => { train(600); run.disabled = false; }); });
    reset.addEventListener("click", init);
    const note = el("p", "w-note", "Each feature is a unit vector; the model reconstructs sparse inputs through the same matrix. Dense data forces orthogonal features; sparse data lets them crowd together. Run 600 steps, then raise sparsity and run again.");
    wrap.append(controls, ro, note);
    root.append(wrap);
    init();
  });

  /* ============================================================
     WIDGET: L1 geometry + soft threshold
     ============================================================ */
  register("l1", (root) => {
    const wrap = el("div", "widget");
    let radius = 1.4, lam = .45;
    const { render } = canvasWidget(wrap, 270, (ctx, w, h, p) => {
      const half = w / 2;
      // left: geometry
      const cx = half * .5, cy = h * .54, R = Math.min(half * .32, h * .3);
      line(ctx, cx - R * 1.5, cy, cx + R * 1.5, cy, p.rule);
      line(ctx, cx, cy - R * 1.3, cx, cy + R * 1.3, p.rule);
      // level sets
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.ellipse(cx + R * .55, cy - R * .2, R * k * .46, R * k * .32, -.3, 0, Math.PI * 2);
        ctx.strokeStyle = p.rule; ctx.lineWidth = 1; ctx.stroke();
      }
      // L1 ball
      ctx.beginPath();
      ctx.moveTo(cx + radius * R * .7, cy); ctx.lineTo(cx, cy - radius * R * .7);
      ctx.lineTo(cx - radius * R * .7, cy); ctx.lineTo(cx, cy + radius * R * .7); ctx.closePath();
      ctx.fillStyle = css("--teal-soft"); ctx.globalAlpha = .55; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = p.teal; ctx.lineWidth = 1.6; ctx.stroke();
      const sx = cx + Math.min(radius * R * .7, R * .62), sy = cy;
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fillStyle = p.accent; ctx.fill();
      text(ctx, "L1 ball", cx, cy - radius * R * .7 - 9, { color: p.teal, size: 9, font: "mono", align: "center" });
      text(ctx, "solution hits an axis → one coefficient is exactly zero", cx, h - 10, { color: p.muted, size: 9.5, align: "center" });

      // right: soft threshold
      const ox = half + 34, oy = h * .48, sw = half - 68, sh = h * .32;
      line(ctx, ox, oy, ox + sw, oy, p.rule);
      line(ctx, ox, oy - sh, ox, oy + sh, p.rule);
      const ys = [-2.1, -1.2, -.5, .35, .9, 1.55, 2.2];
      const bw = sw / (ys.length * 1.5);
      ys.forEach((y, i) => {
        const X = ox + 12 + i * bw * 1.5;
        const yy = oy - y * sh / 2.6;
        line(ctx, X, oy, X, yy, p.rule, 1);
        const b = Math.sign(y) * Math.max(0, Math.abs(y) - lam);
        const by = oy - b * sh / 2.6;
        ctx.fillStyle = colorFor(i);
        ctx.fillRect(X - bw * .32, Math.min(oy, by), bw * .64, Math.abs(by - oy) || 1);
        if (Math.abs(b) < 1e-6) text(ctx, "0", X, oy + 12, { color: p.bad, size: 9, font: "mono", align: "center" });
      });
      text(ctx, "soft threshold: b = sign(y)·max(0, |y| − λ)", ox + sw / 2, h - 10, { color: p.muted, size: 9.5, align: "center" });
    });
    const colorFor = (i) => [css("--accent"), css("--teal"), css("--gold"), css("--violet"), css("--blue"), css("--good"), css("--bad")][i % 7];
    const controls = el("div", "w-controls");
    controls.append(
      slider("constraint radius", .5, 2.2, .05, radius, (v) => { radius = v; render(); }),
      slider("λ (threshold)", 0, 1.2, .01, lam, (v) => { lam = v; render(); })
    );
    const note = el("p", "w-note", "Left: the L1 ball has corners on the axes, so a quadratic loss almost always touches it at a corner — the sparse solution. Right: L1 is not free; it shrinks every surviving coefficient by exactly λ. That bias is the price of convexity, and one reason the paper's autoencoder uses L1.");
    wrap.append(controls, note);
    root.append(wrap);
  });

  /* ============================================================
     WIDGET: OMP stepper
     ============================================================ */
  register("omp", (root) => {
    const wrap = el("div", "widget");
    const atoms = [15, 68, 121, 197, 253, 318].map((d) => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)]);
    let target = [.86, .5], chosen = [], coef = [], resid = target.slice(), step = 0;
    const { cv, render } = canvasWidget(wrap, 300, (ctx, w, h, p) => {
      const cx = w * .42, cy = h * .53, R = Math.min(w * .3, h * .38);
      const X = (x) => cx + x * R, Y = (y) => cy - y * R;
      line(ctx, cx - R * 1.2, cy, cx + R * 1.2, cy, p.rule);
      line(ctx, cx, cy - R * 1.15, cx, cy + R * 1.15, p.rule);
      atoms.forEach((a, i) => {
        const on = chosen.includes(i);
        line(ctx, cx, cy, X(a[0]), Y(a[1]), on ? p.teal : p.strong, on ? 2.2 : 1, on ? null : [2, 3]);
        text(ctx, "d" + (i + 1), X(a[0]) * 1.02 + (i === 2 ? 8 : 0), Y(a[1]) + 12, { color: on ? p.teal : p.faint, size: 9, font: "mono", align: "center" });
      });
      line(ctx, cx, cy, X(target[0]), Y(target[1]), p.accent, 2);
      ctx.beginPath(); ctx.arc(X(target[0]), Y(target[1]), 4, 0, Math.PI * 2); ctx.fillStyle = p.accent; ctx.fill();
      if (chosen.length) {
        const rx = X(target[0] - resid[0]), ry = Y(target[1] - resid[1]);
        line(ctx, cx, cy, rx, ry, p.gold, 2);
        line(ctx, X(target[0]), Y(target[1]), X(resid[0] + (target[0] - resid[0])), Y(resid[1] + (target[1] - resid[1])), p.violet, 1.2, [3, 3]);
        text(ctx, "reconstruction", rx + 6, ry - 7, { color: p.gold, size: 9, font: "mono" });
      }
      text(ctx, "click to move the target", cx, h - 9, { color: p.faint, size: 9, font: "mono", align: "center" });
    });
    function recompute() {
      if (!chosen.length) { resid = target.slice(); return; }
      // least squares for selected atoms (2x k)
      const k = chosen.length;
      let a00 = 0, a01 = 0, a11 = 0;
      chosen.forEach((i) => { a00 += atoms[i][0] ** 2; a01 += atoms[i][0] * atoms[i][1]; a11 += atoms[i][1] ** 2; });
      const b0 = chosen.reduce((s, i) => s + atoms[i][0] * target[0], 0);
      const b1 = chosen.reduce((s, i) => s + atoms[i][1] * target[1], 0);
      const det = a00 * a11 - a01 * a01 || 1e-9;
      const c0 = (b0 * a11 - b1 * a01) / det, c1 = (a00 * b1 - a01 * b0) / det;
      let rx = target[0], ry = target[1];
      chosen.forEach((i, j) => { const c = j === 0 ? c0 : c1; rx -= c * atoms[i][0]; ry -= c * atoms[i][1]; });
      resid = [rx, ry]; coef = [c0, c1];
    }
    const stepBtn = button("Next pursuit step", "w-btn primary");
    const resetBtn = button("Reset");
    const ro = el("div", "w-readout");
    const update = () => {
      ro.innerHTML = `<span>step <b>${step}</b></span><span>active set <b>${chosen.length ? chosen.map((i) => "d" + (i + 1)).join(", ") : "∅"}</b></span><span>residual <b>${fmt(Math.hypot(...resid), 3)}</b></span><span>coeffs <b>${coef.map((c) => fmt(c, 2)).join(", ") || "—"}</b></span>`;
      render();
    };
    stepBtn.addEventListener("click", () => {
      if (Math.hypot(...resid) < 1e-3 || chosen.length >= 3) return;
      let best = -1, bv = -1;
      atoms.forEach((a, i) => {
        if (chosen.includes(i)) return;
        const v = Math.abs(resid[0] * a[0] + resid[1] * a[1]);
        if (v > bv) { bv = v; best = i; }
      });
      chosen.push(best); step++; recompute(); update();
    });
    resetBtn.addEventListener("click", () => { chosen = []; coef = []; resid = target.slice(); step = 0; update(); });
    cv.addEventListener("click", (e) => {
      const r = cv.getBoundingClientRect();
      const cx = r.width * .42, cy = 300 * .53, R = Math.min(r.width * .3, 300 * .38);
      target = [clamp((e.clientX - r.left - cx) / R, -1, 1), clamp((cy - (e.clientY - r.top)) / R, -1, 1)];
      chosen = []; coef = []; resid = target.slice(); step = 0; update();
    });
    const controls = el("div", "w-controls", "");
    controls.append(stepBtn, resetBtn);
    wrap.append(controls, ro, el("p", "w-note", "Orthogonal matching pursuit is the greedy cousin of the SAE encoder: correlate with the residual, add the best atom, refit, repeat. Two atoms span this plane, so the residual reaches zero — with real dictionaries it will not."));
    root.append(wrap);
    update();
  });

  // palette used by soft threshold
  window.__mfcColorFor = (i) => [css("--accent"), css("--teal"), css("--gold"), css("--violet"), css("--blue"), css("--good"), css("--bad")][i % 7];
  function colorFor(i) { return window.__mfcColorFor(i); }

  /* ============================================================
     WIDGET: in-browser SAE trainer
     ============================================================ */
  register("sae", (root) => {
    const wrap = el("div", "widget");
    const angles = [0, 72, 144, 216, 288].map((d) => d * Math.PI / 180);
    const trueDirs = angles.map((a) => [Math.cos(a), Math.sin(a)]);
    let m = 10, lam = .012, resample = true, Wd = [], We = [], be = [], bd = [0, 0], bpre = [0, 0];
    let dead = [], fires = [], steps = 0, lastLoss = 0, lastL0 = 0, lastCos = 0;
    const opt = {};

    function init() {
      Wd = []; We = []; be = Array(m).fill(0); bd = [0, 0]; bpre = [0, 0];
      dead = Array(m).fill(0); fires = Array(m).fill(0);
      for (let j = 0; j < m; j++) {
        const a = Math.random() * Math.PI * 2;
        Wd.push([Math.cos(a), Math.sin(a)]);
        We.push([Math.cos(a) * .1, Math.sin(a) * .1]);
      }
      for (const k of ["mWe", "vWe", "mWd", "vWd", "mbe", "vbe", "mbd", "vbd", "mbpre", "vbpre"]) opt[k] = null;
      opt.t = 0; steps = 0; lastLoss = 0; lastL0 = 0; lastCos = 0;
      render();
    }
    function dataPoint() {
      const x = [0, 0]; let any = false;
      trueDirs.forEach((d, i) => {
        if (Math.random() < .09) {
          const a = .4 + Math.random() * 1.2;
          x[0] += d[0] * a; x[1] += d[1] * a; any = true;
        }
      });
      if (!any) { const i = Math.floor(Math.random() * 5); x[0] = trueDirs[i][0]; x[1] = trueDirs[i][1]; }
      x[0] += (Math.random() - .5) * .05; x[1] += (Math.random() - .5) * .05;
      return x;
    }
    const adamInit = (n) => ({ m: Array(n).fill(0), v: Array(n).fill(0) });
    function train(stepsToRun) {
      const B = 64, lr = .012;
      for (let s = 0; s < stepsToRun; s++) {
        const gWe = Array.from({ length: m }, () => [0, 0]);
        const gWd = Array.from({ length: m }, () => [0, 0]);
        const gbe = Array(m).fill(0), gbd = [0, 0], gbpre = [0, 0];
        let L = 0, l0 = 0;
        for (let b = 0; b < B; b++) {
          const x = dataPoint();
          const f = [], mask = [];
          for (let j = 0; j < m; j++) {
            const pre = We[j][0] * (x[0] - bpre[0]) + We[j][1] * (x[1] - bpre[1]) + be[j];
            mask[j] = pre > 0 ? 1 : 0; f[j] = mask[j] ? pre : 0;
            if (f[j] > 1e-6) { fires[j]++; dead[j] = 0; l0++; } else dead[j]++;
          }
          const xh = [bd[0], bd[1]];
          for (let j = 0; j < m; j++) { xh[0] += Wd[j][0] * f[j]; xh[1] += Wd[j][1] * f[j]; }
          const e0 = xh[0] - x[0], e1 = xh[1] - x[1];
          L += e0 * e0 + e1 * e1;
          const gx0 = 2 * e0 / B, gx1 = 2 * e1 / B;
          gbd[0] += gx0; gbd[1] += gx1;
          const df = Array(m).fill(0);
          for (let j = 0; j < m; j++) {
            gWd[j][0] += gx0 * f[j]; gWd[j][1] += gx1 * f[j];
            df[j] = Wd[j][0] * gx0 + Wd[j][1] * gx1 + lam / B;
          }
          let dp0 = 0, dp1 = 0;
          for (let j = 0; j < m; j++) {
            const d = df[j] * mask[j];
            gbe[j] += d;
            gWe[j][0] += d * (x[0] - bpre[0]); gWe[j][1] += d * (x[1] - bpre[1]);
            dp0 -= d * We[j][0]; dp1 -= d * We[j][1];
          }
          gbpre[0] += dp0; gbpre[1] += dp1;
        }
        lastLoss = L / B; lastL0 = l0 / B;
        adamStep(We, gWe, "We"); adamStep(Wd, gWd, "Wd");
        adamStep([be], [gbe], "be"); adamStep([bd], [gbd], "bd"); adamStep([bpre], [gbpre], "bpre");
        for (let j = 0; j < m; j++) {
          const nrm = Math.hypot(Wd[j][0], Wd[j][1]) || 1;
          Wd[j][0] /= nrm; Wd[j][1] /= nrm;
        }
        steps++;
        if (resample && steps % 150 === 0) doResample();
      }
      let maxc = 0;
      Wd.forEach((d) => trueDirs.forEach((t) => { maxc = Math.max(maxc, Math.abs(d[0] * t[0] + d[1] * t[1])); }));
      lastCos = maxc;
      render();
    }
    function adamStep(params, grads, key) {
      const lr = key === "Wd" ? .012 : .02, b1 = .9, b2 = .999;
      if (!opt["m" + key]) {
        opt["m" + key] = params.map((p) => Array(p.length).fill(0));
        opt["v" + key] = params.map((p) => Array(p.length).fill(0));
      }
      opt.t = (opt.t || 0) + 1;
      for (let i = 0; i < params.length; i++) for (let k = 0; k < params[i].length; k++) {
        const g = grads[i][k];
        opt["m" + key][i][k] = b1 * opt["m" + key][i][k] + (1 - b1) * g;
        opt["v" + key][i][k] = b2 * opt["v" + key][i][k] + (1 - b2) * g * g;
        const mh = opt["m" + key][i][k] / (1 - Math.pow(b1, opt.t));
        const vh = opt["v" + key][i][k] / (1 - Math.pow(b2, opt.t));
        params[i][k] -= lr * mh / (Math.sqrt(vh) + 1e-8);
      }
    }
    const DEAD_AFTER = 64 * 40;
    function doResample() {
      const isDead = dead.map((d) => d > DEAD_AFTER);
      isDead.forEach((z, j) => {
        if (!z) return;
        const x = dataPoint();
        const n = Math.hypot(x[0], x[1]) || 1;
        Wd[j] = [x[0] / n, x[1] / n];
        We[j] = [x[0] / n * .2, x[1] / n * .2];
        be[j] = 0; dead[j] = 0; fires[j] = 1;
      });
    }
    const { render: redraw } = canvasWidget(wrap, 300, (ctx, w, h, p) => {
      const cx = w * .36, cy = h * .53, R = Math.min(w * .27, h * .36);
      line(ctx, cx - R * 1.25, cy, cx + R * 1.25, cy, p.rule);
      line(ctx, cx, cy - R * 1.2, cx, cy + R * 1.2, p.rule);
      trueDirs.forEach((d, i) => {
        line(ctx, cx, cy, cx + d[0] * R, cy - d[1] * R, p.strong, 1, [3, 4]);
        ctx.beginPath(); ctx.arc(cx + d[0] * R, cy - d[1] * R, 2.5, 0, Math.PI * 2); ctx.fillStyle = p.strong; ctx.fill();
      });
      text(ctx, "true features", cx - R, cy - R - 12, { color: p.faint, size: 9, font: "mono" });
      Wd.forEach((d, j) => {
        const alive = fires[j] > 0 && dead[j] < 200;
        const c = alive ? ink(j) : p.faint;
        line(ctx, cx, cy, cx + d[0] * R, cy - d[1] * R, c, alive ? 1.8 : 1);
      });
      const deadCount = dead.filter((d) => d > DEAD_AFTER).length;
      text(ctx, "learned dictionary", cx, h - 10, { color: p.muted, size: 9, font: "mono", align: "center" });
      // right stats
      const bx = w * .68;
      text(ctx, "latent occupancy", bx, 24, { color: p.muted, size: 8.5, font: "mono" });
      for (let j = 0; j < m; j++) {
        const y = 34 + j * Math.min(15, 150 / m);
        const ww = Math.min(1, fires[j] / Math.max(1, Math.max(...fires))) * (w * .24);
        ctx.fillStyle = dead[j] > DEAD_AFTER ? p.bad : ink(j);
        ctx.globalAlpha = dead[j] > DEAD_AFTER ? .4 : .8;
        ctx.fillRect(bx, y, ww, 4);
        ctx.globalAlpha = 1;
      }
      text(ctx, deadCount + " dead of " + m, bx, 34 + m * Math.min(15, 150 / m) + 12, { color: deadCount ? p.bad : p.good, size: 9, font: "mono" });
    });
    const render = () => { redraw(); paint(); };
    const controls = el("div", "w-controls");
    controls.append(
      slider("dictionary width m", 5, 24, 1, m, (v) => { m = v; init(); }),
      slider("L1 λ", 0, .05, .001, lam, (v) => { lam = v; }),
    );
    const row = el("div", "w-row");
    const run = button("Train 900 steps", "w-btn primary");
    const rs = button("Resample now");
    const reset = button("Reset");
    rs.addEventListener("click", () => { doResample(); render(); });
    reset.addEventListener("click", init);
    row.append(run, rs, reset);
    const toggle = el("div", "w-row");
    const tb = button("Resampling: on", "w-btn");
    tb.setAttribute("aria-pressed", "true");
    tb.addEventListener("click", () => {
      resample = !resample; tb.setAttribute("aria-pressed", String(resample));
      tb.textContent = "Resampling: " + (resample ? "on" : "off");
    });
    toggle.append(tb);
    const ro = el("div", "w-readout");
    const paint = () => {
      ro.innerHTML = `<span>recon MSE <b>${fmt(lastLoss, 4)}</b></span><span>L0 <b>${fmt(lastL0, 1)}</b></span><span>steps <b>${steps}</b></span><span>best true-direction cos <b>${fmt(lastCos, 2)}</b></span>`;
    };
    const trainAndPaint = (k) => { train(k); paint(); };
    run.addEventListener("click", () => { run.disabled = true; requestAnimationFrame(() => { trainAndPaint(900); run.disabled = false; }); });
    controls.append(toggle);
    wrap.append(controls, ro, el("p", "w-note", "A real SAE trained in your browser on five ground-truth directions in two dimensions. Watch atoms either find a true direction, die (red), or split one direction between several latents. Resampling revives dead atoms by pointing them at badly reconstructed data."));
    root.append(wrap);
    init(); paint();
  });

  /* ============================================================
     WIDGET: feature density histogram
     ============================================================ */
  register("density", (root) => {
    const wrap = el("div", "widget");
    let lam = .4, width = 4096;
    const { render } = canvasWidget(wrap, 260, (ctx, w, h, p) => {
      const left = 44, right = w - 12, top = 18, bottom = h - 34;
      const bins = [];
      const liveN = Math.round(width * (0.72 - lam * .18));
      const ultraN = Math.round(width * (0.03 + lam * .16));
      const deadN = Math.max(0, width - liveN - ultraN);
      for (let i = 0; i < 28; i++) {
        const logD = -8 + i * (8 / 27);
        let c = 0;
        for (let j = 0; j < liveN; j++) {
          const u = ((j * 9301 + 49297) % 233280) / 233280;
          const l = -2.2 - u * 3.4;
          if (Math.abs(l - logD) < .16) c++;
        }
        bins.push(c + (logD < -5.2 && logD > -7 ? ultraN / 12 : 0));
      }
      const mx = Math.max(...bins, 1);
      // axes
      line(ctx, left, top, left, bottom, p.rule);
      line(ctx, left, bottom, right, bottom, p.rule);
      for (let i = 0; i <= 4; i++) {
        const x = left + (i / 4) * (right - left);
        line(ctx, x, bottom, x, bottom + 3, p.rule);
        text(ctx, (i * 2 - 8) + "", x, bottom + 15, { color: p.faint, size: 8, font: "mono", align: "center" });
      }
      text(ctx, "log10 feature density", (left + right) / 2, h - 7, { color: p.muted, size: 9, align: "center" });
      bins.forEach((c, i) => {
        const x = left + (i / bins.length) * (right - left);
        const bw = (right - left) / bins.length - 1;
        const bh = (c / mx) * (bottom - top);
        const logD = -8 + i * (8 / 27);
        ctx.fillStyle = logD < -7 ? p.rule : logD < -5.2 ? p.gold : p.teal;
        ctx.globalAlpha = .85;
        ctx.fillRect(x + .5, bottom - bh, bw, bh);
        ctx.globalAlpha = 1;
      });
      // annotations
      const ax = (d) => left + ((d + 8) / 8) * (right - left);
      line(ctx, ax(-7), top, ax(-7), bottom, p.rule, 1, [2, 3]);
      text(ctx, "ultralow", ax(-7) + 3, top + 10, { color: p.gold, size: 8.5, font: "mono" });
      text(ctx, "dead", left + 2, top + 10, { color: p.faint, size: 8.5, font: "mono" });
    });
    const controls = el("div", "w-controls");
    controls.append(
      slider("dictionary width", 512, 131072, 512, width, (v) => { width = v; render(); }),
      slider("L1 strength", 0, 1, .01, lam, (v) => { lam = v; render(); })
    );
    const ro = el("div", "w-readout");
    const paint = () => {
      const liveN = Math.round(width * (.72 - lam * .18));
      const ultraN = Math.round(width * (.03 + lam * .16));
      const deadN = Math.max(0, width - liveN - ultraN);
      ro.innerHTML = `<span>recovered / live <b>${liveN.toLocaleString()}</b></span><span>ultralow density <b>${ultraN.toLocaleString()}</b></span><span>dead <b>${deadN.toLocaleString()}</b></span>`;
    };
    const orig = render;
    const controlsWrap = el("div");
    controlsWrap.append(controls, ro, el("p", "w-note", "Schematic, calibrated to the paper's reported phenomenon. The diagnostic is the shape, not the exact counts: you want a clean gap between live features and a dead spike, with the ultralow cluster as small as possible. Widening the dictionary and raising L1 both push mass into the trouble zones."));
    controls.querySelectorAll("input").forEach((i) => i.addEventListener("input", paint));
    wrap.append(controlsWrap);
    root.append(wrap);
    paint();
  });

  /* ============================================================
     WIDGET: auto-interpretation scorer
     ============================================================ */
  register("autointerp", (root) => {
    const wrap = el("div", "widget");
    const examples = [
      ["the consultation was a <t>disaster</t>", 0, 9.1],
      ["she left the meeting in <t>tears</t>", 0, 7.4],
      ["a <t>grief</t> counsellor spoke to the family", 0, 6.2],
      ["the <t>funeral</t> was held on Tuesday", 0, 5.5],
      ["he felt utterly <t>alone</t>", 0, 8.0],
      ["the report describes a <t>sombre</t> mood", 0, 4.1],
      ["<t>loss</t> aversion is a bias in decisions", 1, 2.2],
      ["the <t>loss</t> function did not converge", 1, 1.8],
      ["their <t>loss</t> was compounded by the strike", 1, 3.4],
      ["<t>table</t> salt and pepper", 1, 2.9],
      ["<t>tears</t> in the fabric were visible", 1, 2.6],
      ["the <t>sad</t> truth is that it failed", 0, 3.9],
    ];
    let threshold = 3.0;
    const { render } = canvasWidget(wrap, 180, (ctx, w, h, p) => {
      // ROC-ish: score distribution
      const left = 30, right = w - 16, top = 16, bottom = h - 24;
      line(ctx, left, top, left, bottom, p.rule); line(ctx, left, bottom, right, bottom, p.rule);
      examples.forEach((e, i) => {
        const x = left + (e[2] / 10) * (right - left);
        ctx.beginPath(); ctx.arc(x, bottom - (e[1] ? 26 : 56), 3.4, 0, Math.PI * 2);
        ctx.fillStyle = e[1] ? p.bad : p.teal; ctx.fill();
      });
      const tx = left + (threshold / 10) * (right - left);
      line(ctx, tx, top, tx, bottom, p.accent, 1.5, [3, 3]);
      text(ctx, "threshold", tx + 4, top + 10, { color: p.accent, size: 8.5, font: "mono" });
      text(ctx, "0", left - 12, bottom + 4, { color: p.faint, size: 8, font: "mono" });
      text(ctx, "10", right, bottom + 14, { color: p.faint, size: 8, font: "mono", align: "right" });
      text(ctx, "true positive", left + 6, bottom - 56 + 4, { color: p.teal, size: 8, font: "mono" });
      text(ctx, "false positive", left + 6, bottom - 26 + 4, { color: p.bad, size: 8, font: "mono" });
    });
    const ro = el("div", "w-readout");
    let tp = 0, fp = 0, fn = 0;
    const score = () => {
      tp = fp = fn = 0;
      examples.forEach((e) => {
        const pred = e[2] >= threshold;
        if (pred && !e[1]) tp++;
        else if (pred && e[1]) fp++;
        else if (!pred && !e[1]) fn++;
      });
      const pr = tp + fp ? tp / (tp + fp) : 0, rc = tp + fn ? tp / (tp + fn) : 0;
      const f1 = pr + rc ? 2 * pr * rc / (pr + rc) : 0;
      ro.innerHTML = `<span>precision <b>${fmt(pr, 2)}</b></span><span>recall <b>${fmt(rc, 2)}</b></span><span>F1 <b>${fmt(f1, 2)}</b></span><span>TP/FP/FN <b>${tp}/${fp}/${fn}</b></span>`;
      render();
    };
    const controls = el("div", "w-controls");
    const inp = slider("activation threshold", 0, 10, .1, threshold, (v) => { threshold = v; score(); });
    controls.append(inp);
    const note = el("p", "w-note", "A scored explanation is a classifier: it predicts where the feature fires, and you measure precision and recall against held-out examples. Move the threshold: a judge that only says “sadness” will miss “loss functions” (false positives) or miss the grief contexts (false negatives). This is why auto-interp scores must be read, not just averaged.");
    wrap.append(controls, ro, note);
    root.append(wrap);
    score();
  });

  /* ============================================================
     WIDGET: Pareto frontier
     ============================================================ */
  register("pareto", (root) => {
    const wrap = el("div", "widget");
    let L0 = 64, width = 1 << 18;
    const { render } = canvasWidget(wrap, 280, (ctx, w, h, p) => {
      const L = 48, R = w - 18, T = 22, B = h - 34;
      line(ctx, L, T, L, B, p.rule); line(ctx, L, B, R, B, p.rule);
      const xs = (v) => L + (Math.log2(v) / 8) * (R - L);
      const ys = (v) => B - ((v - .1) / .75) * (B - T);
      for (let i = 0; i <= 4; i++) {
        const x = L + (i / 4) * (R - L);
        line(ctx, x, B, x, B + 3, p.rule);
        text(ctx, Math.pow(2, i * 2) + "", x, B + 15, { color: p.faint, size: 8, font: "mono", align: "center" });
      }
      for (let i = 0; i <= 3; i++) {
        const y = B - (i / 3) * (B - T);
        line(ctx, L - 3, y, L, y, p.rule);
        text(ctx, fmt(.1 + i * .25, 2), L - 7, y + 3, { color: p.faint, size: 8, font: "mono", align: "right" });
      }
      text(ctx, "L0 (active latents)", (L + R) / 2, h - 6, { color: p.muted, size: 9, align: "center" });
      text(ctx, "normalised loss", L - 8, T - 8, { color: p.muted, size: 8.5, font: "mono" });
      const base = .58 - .035 * Math.log2(width / 16384);
      const curves = [
        ["ReLU + L1", (x) => base + .33 * Math.pow(x, -.42), p.bad],
        ["TopK", (x) => base * .93 + .24 * Math.pow(x, -.5), p.teal],
        ["JumpReLU", (x) => base * .88 + .2 * Math.pow(x, -.55), p.gold],
      ];
      curves.forEach(([name, f, c]) => {
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) {
          const x = Math.pow(2, (i / 80) * 8);
          const X = xs(x), Y = ys(clamp(f(x), .1, .85));
          i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        }
        ctx.strokeStyle = c; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.beginPath(); ctx.arc(xs(256), ys(clamp(f(256), .1, .85)), 2.5, 0, 7); ctx.fillStyle = c; ctx.fill();
      });
      const X = xs(L0);
      line(ctx, X, T, X, B, p.accent, 1, [3, 3]);
      text(ctx, "L0=" + L0, X + 4, T + 10, { color: p.accent, size: 8.5, font: "mono" });
    });
    const ro = el("div", "w-readout");
    const paint = () => {
      const base = .58 - .035 * Math.log2(width / 16384);
      ro.innerHTML = `<span>ReLU+L1 <b>${fmt(base + .33 * Math.pow(L0, -.42), 3)}</b></span><span>TopK <b>${fmt(base * .93 + .24 * Math.pow(L0, -.5), 3)}</b></span><span>JumpReLU <b>${fmt(base * .88 + .2 * Math.pow(L0, -.55), 3)}</b></span><span>width <b>${width.toLocaleString()}</b></span>`;
      render();
    };
    const controls = el("div", "w-controls");
    controls.append(
      slider("L0 target", 4, 256, 1, L0, (v) => { L0 = v; paint(); }),
      slider("dictionary width", 16384, 1048576, 16384, width, (v) => { width = v; paint(); })
    );
    wrap.append(controls, ro, el("p", "w-note", "Schematic of the frontier reported across 2024 papers. Two lessons survive the exact numbers: at matched L0 the newer activation functions buy reconstruction, and wider dictionaries shift the whole curve down. Neither fact tells you the features are more interpretable — that is the next three weeks."));
    root.append(wrap);
    paint();
  });

  /* ============================================================
     WIDGET: loss recovery
     ============================================================ */
  register("lossrecovery", (root) => {
    const wrap = el("div", "widget");
    let recovered = .79;
    const { render } = canvasWidget(wrap, 240, (ctx, w, h, p) => {
      const L = 120, R = w - 20, T = 24, B = h - 42;
      const clean = .35, zero = 1.45;
      const sae = clean + (1 - recovered) * (zero - clean);
      line(ctx, L, B, R, B, p.rule);
      const bars = [
        ["clean model", clean, p.teal],
        ["SAE replaces MLP", sae, p.accent],
        ["MLP zero-ablated", zero, p.bad],
      ];
      const max = zero * 1.12;
      bars.forEach(([label, v, c], i) => {
        const x = L + 30 + i * ((R - L - 40) / 3);
        const bh = (v / max) * (B - T);
        ctx.fillStyle = c; ctx.globalAlpha = .82;
        ctx.fillRect(x, B - bh, Math.min(90, (R - L) / 5), bh);
        ctx.globalAlpha = 1;
        text(ctx, fmt(v, 3), x, B - bh - 6, { color: c, size: 9.5, font: "mono" });
        text(ctx, label, x, B + 15, { color: p.muted, size: 9, font: "sans" });
        text(ctx, i === 1 ? "(1−r of the way down)" : "", x, B + 27, { color: p.faint, size: 8, font: "mono" });
      });
      // bracket showing recovered fraction
      const x = L + 30 + ((R - L - 40) / 3);
      line(ctx, x + 46, B - (clean / max) * (B - T), x + 100, B - (sae / max) * (B - T), p.accent, 1.2, [3, 3]);
      text(ctx, "recovered " + pct(recovered), x + 102, B - (sae / max) * (B - T) + 3, { color: p.accent, size: 9, font: "mono" });
    });
    const controls = el("div", "w-controls");
    controls.append(slider("loss recovered by SAE", .5, .95, .01, recovered, (v) => { recovered = v; render(); }));
    const ro = el("div", "w-readout");
    ro.innerHTML = '<span>paper value <b>79%</b></span><span>unexplained <b>21%</b></span><span>dictionary <b>4,096</b></span>';
    wrap.append(controls, ro, el("p", "w-note", "The paper's metric: replace the MLP's output with the SAE reconstruction and measure the extra loss, as a fraction of the loss incurred by zero-ablating the MLP. 79% is a strong result and an incomplete one — the missing 21% is where later work went hunting."));
    root.append(wrap);
  });

  /* ============================================================
     WIDGET: feature atlas
     ============================================================ */
  register("atlas", (root) => {
    const F = [
      { id: "A/1/3450", name: "Arabic script", fam: "Script", d: .0003, mx: 14.2, layer: "MLP 0", desc: "Fires on Arabic script across contexts, including isolated words and mixed-script pages. Its downstream weights favour Arabic continuations and the period token.", ex: ["⟨كان⟩ الطالب يقرأ كتابًا في المكتبة.", "The word ⟨مرحبا⟩ means hello.", "⟨العربية⟩ is written right to left."], lg: [["ال", 8.4], ["ـ", 6.2], ["book", -1.1], [".", 4.8]], n: "neuron 279 — Russian, Korean and Arabic fragments", u: true, s: [1, 1, .2, 3, 8, 12, 6, 2, 1, 4, 11, 7, 2, .4, .2, 0] },
      { id: "A/1/1188", name: "Hebrew script", fam: "Script", d: .0002, mx: 12.6, layer: "MLP 0", desc: "A near-twin of the Arabic feature for Hebrew. The pair is a clean demonstration that script identity is a direction, not a set of neurons.", ex: ["⟨שלום⟩ means peace.", "The text ⟨בעברית⟩ appears here.", "⟨תורה⟩ is a central text."], lg: [["ש", 7.9], ["ים", 4.4], ["the", -0.9]], n: "neuron 412 — Hebrew, Aramaic, Yiddish", u: true, s: [0, 2, 1, 5, 9, 11, 7, 3, .5, 1, 6, 2, 0, 0, 0, 0] },
      { id: "A/1/2071", name: "Devanagari script", fam: "Script", d: .0004, mx: 11.8, layer: "MLP 0", desc: "Hindi, Marathi and Sanskrit in Devanagari. Fires even when the surrounding sentence is English.", ex: ["⟨नमस्ते⟩ means hello.", "⟨भारत⟩ is India.", "A ⟨मंदिर⟩ is a temple."], lg: [["है", 6.8], ["का", 5.1], [".", 3.9]], n: "neuron 88 — Indic scripts plus HTML entities", u: true, s: [0, 1, 3, 6, 10, 8, 4, 1, 0, 2, 4, 1, 0, 0, 0, 0] },
      { id: "A/2/913", name: "Chinese text", fam: "Language", d: .0012, mx: 9.4, layer: "MLP 0", desc: "Fires on Chinese characters, including in code comments and translated quotations; weaker on Japanese kana, which have their own features.", ex: ["⟨机器学习⟩ is machine learning.", "他说：⟨你好⟩。", "⟨北京⟩ is the capital."], lg: [["的", 5.6], ["是", 4.8], ["了", 3.7]], n: "neuron 61 — CJK plus punctuation", u: true, s: [0, 2, 4, 7, 9, 5, 2, 1, 0, 1, 3, 6, 3, 1, 0, 0] },
      { id: "A/1/662", name: "Spanish prose", fam: "Language", d: .004, mx: 7.8, layer: "MLP 0", desc: "Not “Spanish” as a topic but Spanish syntax in progress: fires on function words and agreement endings, less on quoted Spanish nouns.", ex: ["⟨El⟩ ⟨gato⟩ ⟨está⟩ en la casa.", "⟨Los⟩ ⟨niños⟩ ⟨juegan⟩ afuera.", "⟨Una⟩ ⟨casa⟩ ⟨blanca⟩."], lg: [["que", 4.2], ["de", 3.8], ["el", 3.1]], n: "neuron 505 — Romance function words", u: false, s: [0, 1, 2, 4, 6, 8, 6, 3, 1, 2, 4, 2, 1, 0, 0, 0] },
      { id: "A/1/1273", name: "DNA sequences", fam: "Science", d: .00008, mx: 13.1, layer: "MLP 0", desc: "Fires on runs of nucleotides. The paper's cleanest case: a computable proxy, a crisp sigmoid activation curve, and nucleotide-only logit weights.", ex: ["The sequence ⟨ATGGCCTTACGG⟩ was amplified.", "Primer: ⟨AGTCGATCGA⟩", "⟨GCC⟩ codons appear often."], lg: [["AGT", 9.1], ["GCC", 8.3], ["TTA", 7.4], ["the", -2.2]], n: "neuron 227 — no DNA in its top examples", u: true, s: [0, 0, .3, 2, 6, 11, 13, 6, 2, .5, 1, 3, 1, 0, 0, 0] },
      { id: "A/1/88", name: "LaTeX mathematics", fam: "Science", d: .0009, mx: 10.3, layer: "MLP 0", desc: "Fires inside inline and display math: backslashes, Greek letters, superscripts. Distinct from a feature for physics prose.", ex: ["⟨$\\frac{a}{b} + \\alpha$⟩ in the thesis.", "⟨\\begin{equation}⟩ E = mc^2", "⟨\\partial_\\mu A^\\mu⟩ vanishes."], lg: [["\\", 6.8], ["{", 5.4], ["}", 5.1], ["alpha", 3.2]], n: "neuron 17 — LaTeX plus Python indentation", u: true, s: [0, .2, 1, 3, 8, 10, 5, 2, 0, .4, 2, 1, 0, 0, 0, 0] },
      { id: "A/2/2609", name: "Gravitation & field theory", fam: "Science", d: .00006, mx: 8.9, layer: "MLP 0", desc: "A fine-resolution feature: supports “the gauge”, “the Lagrangian” and “the spacetime”, but not generic technical nouns. One of the paper's splitting examples.", ex: ["⟨the gauge⟩ symmetry is anomalous.", "⟨the Lagrangian⟩ density", "⟨the spacetime⟩ interval"], lg: [["gauge", 5.7], ["field", 4.9], ["metric", 3.8]], n: "neuron 301 — mixed physics and finance", u: false, s: [0, 0, 1, 2, 4, 7, 4, 1, 0, 0, 1, .3, 0, 0, 0, 0] },
      { id: "A/1/2357", name: "Base64", fam: "Code", d: .0004, mx: 15.6, layer: "MLP 0", desc: "Fires on base64 blobs and steers generation toward valid base64 when clamped. The paper's causal showcase; it splits into three features at 4×.", ex: ["data:image/png;base64,⟨iVBORw0KGgoAAAANSUhEUg⟩", "⟨SGVsbG8sIFdvcmxkIQ==⟩", "token: ⟨eyJhbGciOiJIUzI1NiJ9⟩"], lg: [["A", 7.2], ["==", 6.8], ["q", 4.1], [" ", -1.4]], n: "no single neuron recovers it", u: true, s: [0, 0, .4, 3, 7, 12, 9, 4, 1, 2, 6, 3, 0, 0, 0, 0] },
      { id: "A/1/1630", name: "Python definitions", fam: "Code", d: .002, mx: 9.7, layer: "MLP 0", desc: "Fires after `def` and at the start of function bodies; a grammar feature rather than a topic feature.", ex: ["⟨def⟩ forward(self, x):", "⟨def⟩ train(model, data):", "async ⟨def⟩ fetch(url):"], lg: [["def", 6.1], ["(", 4.7], ["self", 3.4]], n: "neuron 430 — def plus YAML keys", u: true, s: [0, 0, 1, 4, 8, 6, 2, 1, 0, 1, 2, 1, 0, 0, 0, 0] },
      { id: "A/3/551", name: "SQL keywords", fam: "Code", d: .0005, mx: 8.4, layer: "MLP 0", desc: "SELECT/JOIN/WHERE in query-shaped text, including lowercase SQL embedded in Python strings.", ex: ["⟨SELECT⟩ id ⟨FROM⟩ users", "⟨JOIN⟩ orders ⟨ON⟩ ...", "⟨WHERE⟩ x ⟨IS⟩ NULL"], lg: [["SELECT", 5.9], ["WHERE", 4.4], ["FROM", 4.1]], n: "neuron 192 — SQL plus English imperatives", u: false, s: [0, .2, 1, 2, 5, 7, 4, 1, 0, 0, 1, .5, 0, 0, 0, 0] },
      { id: "A/1/99", name: "HTML tags", fam: "Web", d: .003, mx: 11.2, layer: "MLP 0", desc: "Opening angle brackets and tag names; part of the finite-state machine studied in the paper. Fires before the parser state is resolved.", ex: ["⟨<div⟩ class=\"card\">", "⟨<span⟩ id=\"x\">", "</⟨p⟩>"], lg: [["<", 7.4], ["/", 5.9], [">", 5.2]], n: "neuron 24 — HTML plus XML plus markdown", u: true, s: [0, 1, 3, 6, 9, 8, 4, 2, 1, 3, 5, 2, 0, 1, 0, 0] },
      { id: "A/2/1710", name: "CSS declarations", fam: "Web", d: .0007, mx: 7.5, layer: "MLP 0", desc: "Property–value pairs inside style blocks: colour names, px units, flex keywords. Splits from a broader “web code” feature.", ex: ["⟨display: flex;⟩", "⟨color: #fff;⟩", "⟨margin: 0 auto;⟩"], lg: [["px", 4.8], [":", 4.1], [";", 3.9]], n: "neuron 356 — CSS plus French punctuation", u: false, s: [0, 0, .4, 2, 4, 6, 3, 1, 0, 0, 1, .4, 0, 0, 0, 0] },
      { id: "A/4/3102", name: "Emoji", fam: "Web", d: .0002, mx: 9.3, layer: "MLP 0", desc: "Fires on emoji spans and on the corresponding sentiment words, more weakly. One of the rare features that looks multimodal in a text-only model.", ex: ["great work ⟨🎉⟩", "I'm so tired ⟨😴⟩", "⟨🔥⟩🔥⟨🔥⟩"], lg: [["😂", 6.7], ["❤", 5.2], ["🔥", 4.8]], n: "neuron 129 — emoji plus punctuation runs", u: false, s: [0, 1, 2, 4, 7, 5, 2, 1, 0, 0, 1, .5, 0, 0, 0, 0] },
      { id: "A/2/804", name: "Legal boilerplate", fam: "Language", d: .00002, mx: 7.1, layer: "MLP 0", desc: "“hereinafter”, “shall not”, “pursuant to”. Fires on contracts and terms of service, not on legal news prose.", ex: ["⟨hereinafter⟩ referred to as the Company", "⟨pursuant to⟩ Section 4", "⟨shall not⟩ be liable"], lg: [["hereinafter", 5.1], ["thereof", 3.8], ["liability", 3.3]], n: "neuron 470 — formal English generally", u: false, s: [0, 0, 0, .3, 1, 3, 5, 2, 0, 0, 0, 0, 0, 0, 0, 0] },
      { id: "A/1/2211", name: "‘the’ before an abstract noun", fam: "Syntax", d: .012, mx: 6.6, layer: "MLP 0", desc: "A determiner feature with a narrow continuation preference: the quotient, the subgroup, the invariant. Contrasts with ‘the’ before a concrete noun.", ex: ["⟨the⟩ quotient group", "⟨the⟩ subgroup H", "⟨the⟩ invariant subspace"], lg: [["the", 3.9], ["quotient", 2.8], ["subgroup", 2.5]], n: "neuron 3 — ‘the’ with no discrimination", u: false, s: [0, 1, 2, 3, 5, 4, 2, 1, 0, 0, 1, .4, 0, 0, 0, 0] },
      { id: "A/2/640", name: "Dialogue & quotation", fam: "Syntax", d: .006, mx: 8.1, layer: "MLP 0", desc: "Opening quotation marks and speaker turns; anticipates a closing quote and a speech verb.", ex: ["She said, ⟨“⟩I'll be there.⟨”⟩", "⟨“⟩Where are we going?⟨”⟩", "⟨\"⟩Stop⟨\"⟩ he shouted."], lg: [["“", 5.2], ["”", 4.8], ["said", 3.0]], n: "neuron 233 — quotes plus apostrophes", u: true, s: [0, 1, 2, 4, 6, 7, 3, 1, 0, 1, 2, 1, 0, 0, 0, 0] },
      { id: "A/1/1402", name: "Sadness & grief", fam: "Affect", d: .0007, mx: 8.8, layer: "MLP 0", desc: "Grief, loss, mourning, tears. Fires on both personal narrative and clinical description; not a generic ‘negative sentiment’ direction.", ex: ["she was ⟨grief-stricken⟩", "a ⟨sombre⟩ ⟨funeral⟩", "⟨tears⟩ filled her eyes"], lg: [["sad", 4.4], ["loss", 3.8], ["cry", 3.5]], n: "neuron 55 — sadness plus medical emergencies", u: true, s: [0, 1, 2, 5, 8, 6, 2, 1, 0, 0, 1, .4, 0, 0, 0, 0] },
      { id: "16M/88", name: "Sycophantic praise", fam: "Safety", d: .00005, mx: 9.9, layer: "resid mid", desc: "Compliments that flatter the user: “your wisdom is unquestionable”. Found in Claude 3 Sonnet; steering it changes tone without changing content.", ex: ["⟨You're absolutely right⟩ — what a brilliant point!", "⟨Great question!⟩", "⟨Your insight is remarkable.⟩"], lg: [["great", 3.2], ["brilliant", 2.8], ["!", 2.4]], n: "no clean neuron analogue", u: false, s: [0, 1, 3, 5, 6, 4, 1, 0, 0, 1, 2, 1, 0, 0, 0, 0] },
      { id: "16M/1204", name: "Deception & concealment", fam: "Safety", d: .000004, mx: 7.6, layer: "resid mid", desc: "Concealment, cover stories, hidden motives. A safety-relevant probe; later work argued such labels are only descriptive at high activation.", ex: ["⟨he hid the evidence⟩ from the board", "a ⟨cover story⟩", "⟨they were not told⟩ the truth"], lg: [["secret", 3.1], ["hide", 2.7], ["conceal", 2.3]], n: "no reliable neuron", u: false, s: [0, 0, 1, 2, 3, 5, 2, 1, 0, 0, 1, .3, 0, 0, 0, 0] },
      { id: "16M/31", name: "Golden Gate Bridge", fam: "Entity", d: .00004, mx: 13.4, layer: "resid mid", desc: "The bridge itself, in several languages and in images despite text-only training. The famous steering demo: clamp it and the model brings every answer back to the bridge.", ex: ["⟨Golden Gate Bridge⟩ spans the strait", "⟨金门大桥⟩ in Chinese", "a photo of ⟨the bridge⟩ in fog"], lg: [["Bridge", 6.2], ["Francisco", 5.8], ["fog", 3.4]], n: "no single neuron; features combine", u: true, s: [0, 1, 2, 4, 9, 12, 5, 1, 0, 0, 1, .4, 0, 0, 0, 0] },
      { id: "16M/4402", name: "Code errors", fam: "Code", d: .00003, mx: 8.2, layer: "resid mid", desc: "Invalid operations and mistakes across Python, C and Scheme, without firing on ordinary English typos. Abstract, not syntax-specific.", ex: ["TypeError: ⟨unsupported operand type⟩", "⟨segmentation fault⟩", "IndexError: ⟨list index out of range⟩"], lg: [["Error", 4.4], ["invalid", 3.9], ["exception", 3.2]], n: "no clean neuron", u: true, s: [0, 0, 0, 1, 2, 4, 6, 3, 1, 0, 0, 0, 0, 0, 0, 0] },
      { id: "16M/771", name: "Addition", fam: "Reasoning", d: .00002, mx: 7.7, layer: "resid mid", desc: "Arithmetic composition: fires for sums expressed as code, prose or function composition, not for a particular syntax.", ex: ["⟨3 + 4 = 7⟩", "⟨add(3, 4)⟩", "the sum ⟨of 3 and 4⟩"], lg: [["7", 3.8], ["=", 3.1], ["add", 2.9]], n: "no single neuron", u: true, s: [0, 0, .5, 2, 4, 6, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0] },
      { id: "A/3/1922", name: "Chess notation", fam: "Reasoning", d: .0002, mx: 8.0, layer: "MLP 0", desc: "Algebraic notation and chess commentary; predicts legal move tokens better than board-state nouns.", ex: ["⟨1. e4 e5 2. Nf3⟩", "⟨Qxd8+⟩ wins the queen", "⟨O-O-O⟩ castles long"], lg: [["Nf3", 4.8], ["e4", 4.2], ["+", 3.7]], n: "neuron 318 — chess plus coordinate pairs", u: false, s: [0, 0, 1, 2, 4, 5, 3, 1, 0, 0, 1, .4, 0, 0, 0, 0] },
    ];
    const famColors = { Script: "accent", Code: "teal", Science: "violet", Web: "gold", Language: "blue", Entity: "accent", Affect: "violet", Safety: "bad", Syntax: "good", Reasoning: "teal" };
    let fam = "All", q = "";
    const shell = el("div");
    const filterRow = el("div", "atlas-filters");
    const search = el("div", "atlas-search");
    const inp = el("input"); inp.type = "search"; inp.placeholder = "filter features…";
    search.append(inp);
    const note = el("p", "atlas-note", "A teaching reconstruction. Examples, densities and logit weights are illustrative of the published analyses, not raw measurements; identifiers follow the paper's naming. Use it to build intuition, then check the primary interface.");
    const body = el("div", "atlas-shell");
    const grid = el("div", "atlas-grid");
    const detail = el("aside", "atlas-detail");
    body.append(grid, detail);
    shell.append(filterRow, body, note);
    const fams = ["All", ...new Set(F.map((f) => f.fam))];
    fams.forEach((f) => {
      const b = button(f, "fchip" + (f === "All" ? " is-on" : ""));
      b.addEventListener("click", () => { fam = f; $$(".fchip", filterRow).forEach((x) => x.classList.toggle("is-on", x === b)); drawGrid(); });
      filterRow.append(b);
    });
    filterRow.append(search);
    function spark(f) {
      const mx = Math.max(...f.s, .1);
      const pts = f.s.map((v, i) => `${(i / (f.s.length - 1)) * 100},${16 - (v / mx) * 14}`).join(" ");
      return `<svg class="spark" viewBox="0 0 100 16" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${css("--" + (famColors[f.fam] || "muted"))}" stroke-width="1.4"/></svg>`;
    }
    function drawGrid() {
      const items = F.filter((f) => (fam === "All" || f.fam === fam) && (!q || (f.name + f.id + f.desc).toLowerCase().includes(q)));
      grid.innerHTML = items.map((f, i) => `
        <button class="feature-card" data-i="${F.indexOf(f)}">
          <div class="fc-head"><span class="fc-id">${f.id}</span><span class="fc-dot" style="background:${css("--" + (famColors[f.fam] || "muted"))}"></span></div>
          <h3>${f.name}</h3><p>${f.fam} · density ${f.d < .001 ? f.d.toExponential(0) : f.d}</p>
          ${spark(f)}
        </button>`).join("");
      $$(".feature-card", grid).forEach((b) => b.addEventListener("click", () => select(F[+b.dataset.i])));
      if (items.length) select(items[0]);
      else detail.innerHTML = '<p class="small">No features match.</p>';
    }
    function select(f) {
      $$(".feature-card", grid).forEach((b) => b.classList.toggle("is-active", F[+b.dataset.i] === f));
      const exHtml = f.ex.map((s) => `<div class="ad-ex">${esc(s).replace(/⟨/g, '<span class="tok-hi">').replace(/⟩/g, '</span>')}</div>`).join("");
      const lg = f.lg.map(([t, w]) => `<span class="ad-logit">${esc(t)} <b>${w > 0 ? "+" : ""}${w}</b></span>`).join("");
      detail.innerHTML = `
        <div class="ad-kicker"><span>${f.layer}</span><span>${f.fam}</span></div>
        <h3>${f.name}</h3>
        <p class="ad-desc">${f.desc}</p>
        <div class="ad-stats">
          <div class="ad-stat"><span>density</span><b>${f.d < .001 ? f.d.toExponential(1) : f.d}</b></div>
          <div class="ad-stat"><span>max activation</span><b>${f.mx}</b></div>
          <div class="ad-stat"><span>id</span><b>${f.id}</b></div>
          <div class="ad-stat"><span>universal</span><b>${f.u ? "yes" : "unclear"}</b></div>
        </div>
        <p class="mono" style="margin:12px 0 4px">Top activating contexts</p>
        <div class="ad-examples">${exHtml}</div>
        <p class="mono" style="margin:12px 0 4px">Downstream logit weights</p>
        <div class="ad-logits">${lg}</div>
        <p class="mono" style="margin:14px 0 4px">Neuron foil</p>
        <p class="small" style="margin:0">${f.n}</p>`;
    }
    inp.addEventListener("input", () => { q = inp.value.toLowerCase(); drawGrid(); });
    root.append(shell);
    drawGrid();
  });

  /* ============================================================
     WIDGET: ablation heatmap
     ============================================================ */
  register("ablation", (root) => {
    const wrap = el("div", "widget");
    const ctxs = {
      Arabic: { label: "Arabic script · A/1/3450", toks: ["كان", "الطالب", "يقرأ", "كتابًا", "في", "المكتبة", "."], act: [.2, 5.1, 6.8, 4.4, 3.9, 5.6, .3], delta: [.02, .61, .74, .52, .44, .49, -.18] },
      DNA: { label: "DNA · A/1/1273", toks: ["ATG", "GCC", "TTA", "CGG", "ATC", "GCA"], act: [.4, 6.2, 5.8, 4.1, 3.7, 2.9], delta: [.02, .48, .51, .39, .33, .21] },
      Base64: { label: "base64 · A/1/2357", toks: ["SGVs", "bG8g", "V29y", "bGQh", "=="], act: [7.2, 6.8, 5.9, 4.1, .6], delta: [.67, .59, .47, .38, .05] },
    };
    let key = "Arabic", ablate = true;
    const top = el("div", "w-controls");
    const sel = el("select");
    Object.keys(ctxs).forEach((k) => { const o = el("option"); o.value = o.textContent = k; sel.append(o); });
    const lab1 = el("div", "w-control"); lab1.append(el("label", null, "context"), sel);
    const tg = button("Ablate feature: on", "w-btn"); tg.setAttribute("aria-pressed", "true");
    tg.addEventListener("click", () => { ablate = !ablate; tg.setAttribute("aria-pressed", String(ablate)); tg.textContent = "Ablate feature: " + (ablate ? "on" : "off"); paint(); });
    top.append(lab1, tg);
    sel.addEventListener("change", () => { key = sel.value; paint(); });
    const ro = el("div", "w-readout");
    const stage = el("div");
    const note = el("p", "w-note", "Each token's activation (teal underline) and the change in next-token loss when the feature is subtracted from the MLP output (red = worse, green = better). The paper's Figure: Arabic script is hurt across the sentence, while the period becomes more likely.");
    wrap.append(top, stage, ro, note);
    function paint() {
      const c = ctxs[key];
      const mx = Math.max(...c.act);
      stage.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:16px 0 6px">${c.toks.map((t, i) => {
        const a = c.act[i] / mx;
        const d = ablate ? c.delta[i] : 0;
        const col = d > .05 ? css("--bad") : d < -.05 ? css("--good") : css("--rule");
        return `<div style="min-width:56px;flex:1;text-align:center"><div style="font:13px var(--mono);padding:5px 2px;background:${css("--panel")};border:1px solid ${css("--rule")};border-bottom:2px solid ${css("--teal")};border-bottom-width:${Math.max(1, a * 6)}px">${t}</div><div style="font:9px var(--mono);color:${col};padding-top:3px">${ablate ? (d > 0 ? "+" : "") + fmt(d, 2) : "—"}</div></div>`;
      }).join("")}</div>`;
      const tot = ablate ? c.delta.reduce((a, b) => a + b, 0) : 0;
      ro.innerHTML = `<span>context <b>${c.label}</b></span><span>Σ Δloss <b>${tot > 0 ? "+" : ""}${fmt(tot, 2)}</b></span><span>max activation <b>${mx}</b></span>`;
    }
    root.append(wrap); paint();
  });

  /* ============================================================
     WIDGET: feature splitting DAG
     ============================================================ */
  register("splitting", (root) => {
    const wrap = el("div", "widget");
    const nodes = {
      m1: { col: 0, label: "technical writing", id: "A/1/909", d: "A coarse 1× feature: any technical noun phrase." },
      m2: { col: 0, label: "‘the’ + noun", id: "A/1/12", d: "A determiner feature, undifferentiated." },
      m3: { col: 0, label: "base64-like text", id: "A/1/2357", d: "The coarse base64 detector." },
      a1: { col: 1, label: "mathematics", id: "A/2/4878", d: "Abstract algebra, topology, analysis." },
      a2: { col: 1, label: "physics", id: "A/2/2609", d: "Gravitation, fields, Lagrangians." },
      a3: { col: 1, label: "‘the’ + abstract noun", id: "A/2/221", d: "the quotient, the subgroup, the invariant." },
      a4: { col: 1, label: "‘the’ + concrete noun", id: "A/2/220", d: "the bridge, the table, the door." },
      a5: { col: 1, label: "base64 alphabet", id: "A/2/1177", d: "Alphanumeric base64 runs." },
      a6: { col: 1, label: "base64 digits", id: "A/2/1178", d: "Single digits inside base64." },
      f1: { col: 2, label: "abstract algebra", id: "A/4/311", d: "Group theory, rings, quotients." },
      f2: { col: 2, label: "topology", id: "A/4/312", d: "Open sets, manifolds, homotopy." },
      f3: { col: 2, label: "gravitation", id: "A/4/512", d: "Spacetime, metrics, geodesics." },
      f4: { col: 2, label: "field theory", id: "A/4/513", d: "Gauge fields, Lagrangians, quanta." },
      f5: { col: 2, label: "‘the quotient’", id: "A/16/88", d: "A single collocation, extremely specific." },
      f6: { col: 2, label: "‘the subgroup’", id: "A/16/89", d: "A single collocation." },
      f7: { col: 2, label: "‘the gauge’", id: "A/16/201", d: "Physics determiner, narrow." },
      f8: { col: 2, label: "‘the Lagrangian’", id: "A/16/202", d: "Physics determiner, narrow." },
      f9: { col: 2, label: "base64 header bytes", id: "A/16/77", d: "PNG/JPEG magic in base64." },
    };
    const edges = [["m1", "a1"], ["m1", "a2"], ["m2", "a3"], ["m2", "a4"], ["m3", "a5"], ["m3", "a6"], ["a1", "f1"], ["a1", "f2"], ["a2", "f3"], ["a2", "f4"], ["a3", "f5"], ["a3", "f6"], ["a4", "f7"], ["a4", "f8"], ["a5", "f9"]];
    let active = "m3";
    const cols = ["1× · 512 features", "4× · 2,048", "16× · 8,192"];
    const board = el("div"); board.style.position = "relative";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible";
    const colWrap = el("div"); colWrap.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:26px;position:relative;z-index:1";
    const colEls = [];
    for (let c = 0; c < 3; c++) {
      const col = el("div");
      col.append(el("p", "mono", cols[c]));
      const box = el("div"); box.style.cssText = "display:flex;flex-direction:column;gap:8px";
      Object.entries(nodes).filter(([, n]) => n.col === c).forEach(([k, n]) => {
        const b = button(n.label, "w-btn");
        b.dataset.key = k; b.style.textAlign = "left"; b.style.fontSize = "10.5px"; b.style.padding = "6px 7px";
        b.addEventListener("click", () => { active = k; paint(); });
        box.append(b);
      });
      col.append(box); colEls.push(box); colWrap.append(col);
    }
    board.append(svg, colWrap);
    const detail = el("div", "callout note");
    detail.style.marginTop = "14px";
    wrap.append(board, detail);
    function paint() {
      $$(".w-btn", colWrap).forEach((b) => {
        const n = nodes[b.dataset.key];
        const rel = b.dataset.key === active || edges.some(([a, z]) => (a === active && z === b.dataset.key) || (z === active && a === b.dataset.key));
        b.style.borderColor = rel ? css("--accent") : css("--rule-strong");
        b.style.color = rel ? css("--accent") : css("--ink-2");
        b.style.background = b.dataset.key === active ? css("--accent-soft") : css("--paper-2");
      });
      const n = nodes[active];
      detail.innerHTML = `<span class="c-label">${n.id} · resolution ${n.col === 0 ? "1×" : n.col === 1 ? "4×" : "16×"}</span><strong>${n.label}</strong> — ${n.d} Hover the family: finer dictionaries do not form a clean tree; features split and merge.`;
      requestAnimationFrame(() => {
        const rb = board.getBoundingClientRect();
        svg.innerHTML = edges.map(([a, z]) => {
          const A = $(`[data-key="${a}"]`, colWrap), B = $(`[data-key="${z}"]`, colWrap);
          if (!A || !B) return "";
          const ra = A.getBoundingClientRect(), rz = B.getBoundingClientRect();
          const x1 = ra.right - rb.left, y1 = ra.top - rb.top + ra.height / 2;
          const x2 = rz.left - rb.left, y2 = rz.top - rb.top + rz.height / 2;
          const hot = a === active || z === active;
          return `<path d="M${x1},${y1} C${x1 + 30},${y1} ${x2 - 30},${y2} ${x2},${y2}" fill="none" stroke="${hot ? css("--accent") : css("--rule")}" stroke-width="${hot ? 1.6 : 1}"/>`;
        }).join("");
      });
    }
    new ResizeObserver(() => paint()).observe(board);
    root.append(wrap); paint();
  });

  /* ============================================================
     WIDGET: HTML finite-state automaton
     ============================================================ */
  register("fsm", (root) => {
    const wrap = el("div", "widget");
    const states = ["TEXT", "TAG_OPEN", "ATTR", "VALUE", "CLOSE"];
    const toks = [
      ["<", "TAG_OPEN", ["angle bracket"]], ["div", "ATTR", ["tag name"]], ["class", "ATTR", ["attribute"]],
      ["=", "VALUE", ["equals"]], ['"card"', "TEXT", ["quote", "value"]], [">", "TEXT", ["tag close"]],
      ["Hello", "TEXT", ["plain text"]], ["<", "TAG_OPEN", ["angle bracket"]], ["/", "CLOSE", ["closing slash"]],
      ["div", "CLOSE", ["tag name"]], [">", "TEXT", ["tag close"]],
    ];
    let i = 0;
    const stateRow = el("div"); stateRow.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px";
    const stateEls = states.map((s) => {
      const d = el("div", null, s);
      d.style.cssText = "font:9px var(--mono);letter-spacing:.08em;padding:4px 7px;border:1px solid var(--rule);border-radius:2px;color:var(--muted)";
      stateRow.append(d); return d;
    });
    const stream = el("div"); stream.style.cssText = "display:flex;flex-wrap:wrap;gap:3px;min-height:56px;align-content:flex-start;padding:8px;background:var(--paper-2);border:1px solid var(--rule)";
    const featRow = el("div", "w-legend");
    const ro = el("div", "w-readout");
    const controls = el("div", "w-controls");
    const stepB = button("Step →", "w-btn primary");
    const playB = button("Play");
    const resetB = button("Reset");
    controls.append(stepB, playB, resetB);
    wrap.append(controls, stateRow, stream, featRow, ro);
    let timer = null;
    function paint() {
      stream.innerHTML = "";
      toks.forEach(([t], j) => {
        const sp = el("span", null, esc(t));
        sp.style.cssText = `font:11px var(--mono);padding:3px 5px;border:1px solid ${j === i ? "var(--accent)" : "transparent"};background:${j < i ? "var(--panel)" : j === i ? "var(--accent-soft)" : "transparent"};color:${j <= i ? "var(--ink)" : "var(--faint)"}`;
        stream.append(sp);
      });
      const cur = toks[Math.min(i, toks.length - 1)];
      const st = i >= toks.length ? "TEXT" : cur[1];
      stateEls.forEach((d, k) => {
        d.style.borderColor = states[k] === st ? css("--accent") : css("--rule");
        d.style.color = states[k] === st ? css("--accent") : css("--muted");
        d.style.background = states[k] === st ? css("--accent-soft") : "transparent";
      });
      featRow.innerHTML = `<span style="color:var(--muted)">active features:</span>` + (i >= toks.length ? "<span>—</span>" : cur[2].map((f) => `<span><i style="background:${css("--accent")}"></i>${f}</span>`).join(""));
      ro.innerHTML = `<span>token <b>${Math.min(i + 1, toks.length)} / ${toks.length}</b></span><span>state <b>${st}</b></span><span>emitted <b>${esc(toks.slice(0, i).map((t) => t[0]).join(" ")) || "—"}</b></span>`;
    }
    stepB.addEventListener("click", () => { i = Math.min(toks.length, i + 1); paint(); });
    resetB.addEventListener("click", () => { i = 0; paint(); });
    playB.addEventListener("click", () => {
      if (timer) { clearInterval(timer); timer = null; playB.textContent = "Play"; return; }
      playB.textContent = "Pause";
      timer = setInterval(() => { i++; paint(); if (i >= toks.length) { clearInterval(timer); timer = null; playB.textContent = "Play"; } }, 650);
    });
    wrap.append(el("p", "w-note", "The paper finds features that tile a finite-state machine for HTML: an angle-bracket feature, a tag-name feature, a quote feature, a closing-slash feature. Each one is locally simple; together they implement a parser state. Step through it and watch the state, not the sentence, drive the prediction."));
    root.append(wrap); paint();
  });

  /* ============================================================
     WIDGET: universality scatter
     ============================================================ */
  register("universality", (root) => {
    const wrap = el("div", "widget");
    let mode = "activation";
    const rng = (() => { let s = 99; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const gauss = () => { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const pts = Array.from({ length: 240 }, () => {
      const x = rng();
      const r = mode === "activation" ? .91 : .23;
      const y = clamp(r * x + Math.sqrt(1 - r * r) * (.5 + .18 * gauss()), 0, 1);
      return [x, y];
    });
    const { render } = canvasWidget(wrap, 300, (ctx, w, h, p) => {
      const S = Math.min(w - 90, h - 54), L = 54, B = h - 30;
      line(ctx, L, B, L + S, B, p.rule); line(ctx, L, B, L, B - S, p.rule);
      line(ctx, L, B, L + S, B - S, p.rule, 1, [2, 4]);
      pts.forEach(([x, y]) => {
        ctx.beginPath(); ctx.arc(L + x * S, B - y * S, 2.1, 0, 7);
        ctx.fillStyle = mode === "activation" ? p.teal : p.gold; ctx.globalAlpha = .65; ctx.fill();
      });
      ctx.globalAlpha = 1;
      text(ctx, "model A", L + S / 2, h - 9, { color: p.muted, size: 9, font: "mono", align: "center" });
      ctx.save(); ctx.translate(16, B - S / 2); ctx.rotate(-Math.PI / 2);
      text(ctx, "model B", 0, 0, { color: p.muted, size: 9, font: "mono", align: "center" }); ctx.restore();
      let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
      pts.forEach(([x, y]) => { sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; });
      const n = pts.length, r = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
      text(ctx, "r = " + fmt(r, 2), L + 8, B - S + 14, { color: mode === "activation" ? p.teal : p.gold, size: 16, font: "mono" });
    });
    const controls = el("div", "w-controls");
    const b1 = button("Activations", "w-btn"); b1.setAttribute("aria-pressed", "true");
    const b2 = button("Logit weights", "w-btn");
    const set = (m) => { mode = m; b1.setAttribute("aria-pressed", String(m === "activation")); b2.setAttribute("aria-pressed", String(m !== "activation")); render(); };
    b1.addEventListener("click", () => set("activation"));
    b2.addEventListener("click", () => set("logit"));
    controls.append(b1, b2);
    const ro = el("div", "w-readout");
    ro.innerHTML = '<span>activation similarity <b>0.91</b></span><span>logit-weight similarity <b>0.23</b></span><span>same feature, two models</span>';
    wrap.append(controls, ro, el("p", "w-note", "The Arabic feature is universal by activations: model A and model B agree on when it fires. Their downstream weights agree much less, because most tokens are already implausible and the model does not care how it perturbs them. This is the paper's most important methodological distinction — and a warning for anyone using weight similarity as a synonym for sameness."));
    root.append(wrap);
  });

  /* ============================================================
     WIDGET: scaling laws / dead latents
     ============================================================ */
  register("scaling", (root) => {
    const wrap = el("div", "widget");
    let mode = "frontier", width = 1 << 20, L0 = 64;
    const { render } = canvasWidget(wrap, 280, (ctx, w, h, p) => {
      if (mode === "frontier") {
        const L = 54, R = w - 20, T = 24, B = h - 34;
        line(ctx, L, T, L, B, p.rule); line(ctx, L, B, R, B, p.rule);
        text(ctx, "dictionary width (latents)", (L + R) / 2, h - 8, { color: p.muted, size: 9, align: "center" });
        text(ctx, "loss at L0=" + L0, L - 8, T - 6, { color: p.muted, size: 8.5, font: "mono" });
        for (let i = 0; i <= 4; i++) {
          const x = L + (i / 4) * (R - L);
          text(ctx, Math.pow(2, 14 + i * 2).toLocaleString(), x, B + 14, { color: p.faint, size: 7.5, font: "mono", align: "center" });
        }
        const curves = [
          ["ReLU", (lg) => .9 - .075 * lg + .12 * Math.log2(L0) / 8, p.bad],
          ["TopK", (lg) => .84 - .095 * lg + .1 * Math.log2(L0) / 8, p.teal],
          ["JumpReLU", (lg) => .8 - .105 * lg + .09 * Math.log2(L0) / 8, p.gold],
        ];
        curves.forEach(([name, f, c]) => {
          ctx.beginPath();
          for (let i = 0; i <= 60; i++) {
            const lg = 14 + (i / 60) * 7;
            const x = L + (i / 60) * (R - L), y = B - ((f(lg) - .35) / .65) * (B - T);
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.strokeStyle = c; ctx.lineWidth = 1.9; ctx.stroke();
          text(ctx, name, R - 4, B - ((f(21) - .35) / .65) * (B - T) - 6, { color: c, size: 8.5, font: "mono", align: "right" });
        });
        const x = L + (Math.log2(width) - 14) / 7 * (R - L);
        line(ctx, x, T, x, B, p.accent, 1, [3, 3]);
      } else {
        const L = 60, R = w - 24, T = 30, B = h - 40;
        line(ctx, L, B, R, B, p.rule);
        const bars = [["1M", 2], ["4M", 35], ["34M", 65]];
        bars.forEach(([lab, v], i) => {
          const x = L + 30 + i * ((R - L - 50) / 3);
          const bh = (v / 70) * (B - T);
          ctx.fillStyle = i === 2 ? p.bad : p.gold; ctx.globalAlpha = .8;
          ctx.fillRect(x, B - bh, Math.min(80, (R - L) / 5), bh); ctx.globalAlpha = 1;
          text(ctx, v + "%", x, B - bh - 6, { color: i === 2 ? p.bad : p.gold, size: 11, font: "mono" });
          text(ctx, lab + " features", x, B + 15, { color: p.muted, size: 9, font: "sans" });
        });
        text(ctx, "Claude 3 Sonnet, residual stream (Templeton et al., 2024)", L, T - 12, { color: p.faint, size: 8.5, font: "mono" });
      }
    });
    const controls = el("div", "w-controls");
    const b1 = button("Frontier", "w-btn"); b1.setAttribute("aria-pressed", "true");
    const b2 = button("Dead latents", "w-btn");
    const wSlider = slider("width", 16384, 2097152, 16384, width, (v) => { width = v; render(); });
    const lSlider = slider("L0", 16, 256, 1, L0, (v) => { L0 = v; render(); });
    const sync = () => {
      b1.setAttribute("aria-pressed", String(mode === "frontier"));
      b2.setAttribute("aria-pressed", String(mode === "dead"));
      wSlider.style.display = mode === "frontier" ? "" : "none";
      lSlider.style.display = mode === "frontier" ? "" : "none";
      render();
    };
    b1.addEventListener("click", () => { mode = "frontier"; sync(); });
    b2.addEventListener("click", () => { mode = "dead"; sync(); });
    controls.append(b1, b2, wSlider, lSlider);
    wrap.append(controls, el("p", "w-note", "Left: wider dictionaries shift the loss curve down; the ordering of architectures is stable across scale. Right: the real dead-latent fractions reported for Claude 3 Sonnet — 2% at 1M, 35% at 4M, 65% at 34M. Scaling made the dictionaries larger and much of the budget wasted, which is exactly the problem AuxK and better initialisation were built to fix."));
    root.append(wrap); sync();
  });

  /* ============================================================
     WIDGET: feature absorption
     ============================================================ */
  register("absorption", (root) => {
    const wrap = el("div", "widget");
    let sparse = true;
    const rows = [
      ["short", 1], ["shark", 1], ["shell", 1], ["ship", 1], ["shoe", 1], ["shop", 1],
      ["shower", 1], ["sheep", 1], ["sugar", 1], ["the", 0], ["and", 0], ["table", 0],
    ];
    const childFires = new Set(["short", "shark"]);
    const table = el("div", "table-wrap");
    const ro = el("div", "w-readout");
    const controls = el("div", "w-controls");
    const b = button("High sparsity: on", "w-btn"); b.setAttribute("aria-pressed", "true");
    controls.append(b);
    b.addEventListener("click", () => { sparse = !sparse; b.setAttribute("aria-pressed", String(sparse)); b.textContent = "High sparsity: " + (sparse ? "on" : "off"); paint(); });
    function paint() {
      let fired = 0, should = 0;
      const body = rows.map(([word, isS]) => {
        const child = isS && childFires.has(word) && sparse;
        const parent = isS && !child;
        if (isS) { should++; if (parent) fired++; }
        return `<tr><td><code>${word}</code></td><td>${isS ? "yes" : "no"}</td>
          <td style="color:${isS && !parent ? "var(--bad)" : "var(--ink)"}">${parent ? "● fires" : isS ? "○ silent" : "—"}</td>
          <td>${child ? "● child fires" : "—"}</td></tr>`;
      }).join("");
      table.innerHTML = `<table><thead><tr><th>word</th><th>starts with S</th><th>parent latent “starts with S”</th><th>child latent “short”</th></tr></thead><tbody>${body}</tbody></table>`;
      ro.innerHTML = `<span>parent recall <b>${(fired / should * 100).toFixed(0)}%</b></span><span>absorbed <b>${should - fired}</b></span><span>false negatives <b>${should - fired}</b></span>`;
    }
    wrap.append(controls, table, ro, el("p", "w-note", "Absorption: the specific “short” latent absorbs the “starts with S” direction, so the general latent stops firing on “short” and “shark”. It looks beautifully monosemantic on its own examples and is silently wrong on recall. Higher sparsity and wider dictionaries make it worse."));
    root.append(wrap); paint();
  });

  /* ============================================================
     WIDGET: attribution graph
     ============================================================ */
  register("attribution", (root) => {
    const wrap = el("div", "widget");
    const nodes = [
      { id: "dallas", x: 70, y: 250, label: "Dallas", layer: 0, w: .9, d: "Token / embedding node" },
      { id: "state", x: 190, y: 250, label: "state", layer: 0, w: .5, d: "Token" },
      { id: "capital", x: 310, y: 250, label: "capital", layer: 0, w: .7, d: "Token" },
      { id: "is", x: 430, y: 250, label: "is", layer: 0, w: .3, d: "Token" },
      { id: "f_dallas", x: 90, y: 175, label: "Dallas (entity)", layer: 1, w: .95, d: "Entity feature; fires on the city and its sports teams" },
      { id: "f_states", x: 220, y: 185, label: "US states", layer: 1, w: .55, d: "A feature for state names and statehood" },
      { id: "f_capital", x: 350, y: 175, label: "capital city", layer: 1, w: .8, d: "Capital-of relation, not the word ‘capital’" },
      { id: "texas", x: 140, y: 105, label: "Texas", layer: 2, w: .9, d: "Feature for Texas, activated via Dallas" },
      { id: "capof", x: 300, y: 110, label: "capital of X", layer: 2, w: .8, d: "Composition: capital-of(state)" },
      { id: "austin", x: 230, y: 38, label: "Austin", layer: 3, w: 1, d: "Output feature, promotes the token Austin" },
    ];
    const edges = [
      ["dallas", "f_dallas", .82], ["state", "f_states", .55], ["capital", "f_capital", .7],
      ["f_dallas", "texas", .88], ["f_states", "texas", .45], ["f_capital", "capof", .78],
      ["texas", "capof", .81], ["texas", "austin", .36], ["capof", "austin", .94], ["is", "capof", .18],
    ];
    let hover = null, cut = .2;
    const svgWrap = el("div"); svgWrap.style.cssText = "border:1px solid var(--rule);background:var(--paper-2)";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 520 300"); svg.style.cssText = "width:100%;display:block";
    const detail = el("div", "w-readout");
    const controls = el("div", "w-controls");
    controls.append(slider("prune edges below", 0, .8, .01, cut, (v) => { cut = v; draw(); }));
    function ancestors(id, seen = new Set()) {
      if (seen.has(id)) return seen; seen.add(id);
      edges.forEach(([a, b]) => { if (b === id) ancestors(a, seen); });
      return seen;
    }
    function draw() {
      const live = edges.filter(([, , w]) => w >= cut);
      const active = hover ? ancestors(hover) : new Set();
      const NS = "http://www.w3.org/2000/svg";
      svg.innerHTML = "";
      const defs = document.createElementNS(NS, "defs");
      defs.innerHTML = `<marker id="ag-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="${css("--muted")}"/></marker>`;
      svg.append(defs);
      live.forEach(([a, b, w]) => {
        const A = nodes.find((n) => n.id === a), B = nodes.find((n) => n.id === b);
        const hot = hover && active.has(a) && active.has(b);
        const path = document.createElementNS(NS, "path");
        const mx = (A.x + B.x) / 2;
        path.setAttribute("d", `M${A.x},${A.y - 12} C${mx},${A.y - 50} ${mx},${B.y + 50} ${B.x},${B.y + 12}`);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", hot ? css("--accent") : css("--rule-strong"));
        path.setAttribute("stroke-width", String(.6 + w * (hot ? 2.6 : 1.6)));
        path.setAttribute("marker-end", "url(#ag-arrow)");
        path.setAttribute("opacity", hot ? "1" : hover ? ".28" : ".72");
        svg.append(path);
      });
      nodes.forEach((n) => {
        const g = document.createElementNS(NS, "g");
        g.style.cursor = "pointer";
        const w = 96, h = 24;
        const r = document.createElementNS(NS, "rect");
        r.setAttribute("x", n.x - w / 2); r.setAttribute("y", n.y - h / 2); r.setAttribute("width", w); r.setAttribute("height", h);
        r.setAttribute("rx", "2"); r.setAttribute("fill", hover === n.id ? css("--accent-soft") : css("--panel"));
        r.setAttribute("stroke", hover === n.id ? css("--accent") : css("--rule-strong"));
        r.setAttribute("stroke-width", "1");
        const t = document.createElementNS(NS, "text");
        t.setAttribute("x", n.x); t.setAttribute("y", n.y + 3.5); t.setAttribute("text-anchor", "middle");
        t.setAttribute("font-family", "ui-monospace, monospace"); t.setAttribute("font-size", "9");
        t.setAttribute("fill", css("--ink"));
        t.textContent = n.label;
        g.append(r, t);
        g.addEventListener("mouseenter", () => { hover = n.id; draw(); });
        g.addEventListener("mouseleave", () => { hover = null; draw(); });
        svg.append(g);
      });
      const n = hover ? nodes.find((x) => x.id === hover) : null;
      detail.innerHTML = n ? `<span>node <b>${n.label}</b></span><span>layer <b>${n.layer}</b></span><span>${n.d}</span>` : `<span>hover a node to trace its upstream path</span><span>edges below <b>${cut}</b> pruned</span><span>prompt: <b>The capital of the state containing Dallas is</b></span>`;
    }
    svgWrap.append(svg);
    wrap.append(controls, svgWrap, detail, el("p", "w-note", "An attribution graph for a two-hop factual recall prompt, reconstructed for teaching (after Ameisen et al., 2025). Edges are approximate contributions, not proof. The useful move is the one you can do here: raise the prune threshold and ask whether the remaining path still explains the logit — then test each edge by ablation."));
    root.append(wrap); draw();
  });

  /* ============================================================
     WIDGET: steering clamp
     ============================================================ */
  register("steering", (root) => {
    const wrap = el("div", "widget");
    let strength = 0, feature = "Golden Gate";
    const data = {
      "Golden Gate": {
        stages: [
          [0, "The bridge is a famous landmark in San Francisco, completed in 1937."],
          [3, "The bridge is a famous landmark, often compared to the Golden Gate Bridge in San Francisco."],
          [6, "The Golden Gate Bridge is a famous landmark, and the Golden Gate Bridge is a bridge in San Francisco."],
          [10, "Golden Gate Bridge Golden Gate Bridge Golden Gate Bridge, the bridge, the bridge."],
        ],
        probs: ["the", "Golden", "Bridge", "a", "San"],
      },
      "Arabic script": {
        stages: [
          [0, "The word means hello in Arabic."],
          [3, "The word is مرحبا, which means hello."],
          [6, "مرحبا بالعالم، كيف حالك اليوم؟".replace("مرحبا بالعالم، ", "")],
          [10, "العربية العربية العربية العربية، العربية."],
        ],
        probs: ["مرحبا", "العربية", "ال", "the", "hello"],
      },
      "base64": {
        stages: [
          [0, "The token is a string used for authentication."],
          [3, "The token is eyJhbGciOiJIUzI1NiJ9, a base64 string."],
          [6, "The token is iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="],
          [10, "SGVsbG8gV29ybGQhIFRoaXMgaXMgYmFzZTY0IGVuY29kZWQgdGV4dC4="],
        ],
      },
    };
    const stage = el("div", "callout note");
    stage.style.minHeight = "70px";
    const probs = el("div");
    const ro = el("div", "w-readout");
    const controls = el("div", "w-controls");
    const sel = el("select");
    Object.keys(data).forEach((k) => { const o = el("option"); o.value = o.textContent = k; sel.append(o); });
    const l1 = el("div", "w-control"); l1.append(el("label", null, "feature"), sel);
    const l2 = el("div", "w-control");
    controls.append(l1, l2);
    const ss = slider("clamp strength", 0, 10, .1, strength, (v) => { strength = v; paint(); });
    controls.append(ss);
    sel.addEventListener("change", () => { feature = sel.value; paint(); });
    function paint() {
      const d = data[feature];
      let best = d.stages[0];
      d.stages.forEach((s) => { if (strength >= s[0] - 1.5) best = s; });
      stage.innerHTML = `<span class="c-label">completion at clamp ${fmt(strength, 1)}</span><span style="font:13px/1.6 var(--sans)">${esc(best[1])}</span>`;
      const probsArr = d.probs || ["the", "a", "Golden", "Bridge"];
      const base = [.32, .18, .13, .09, .06];
      probs.innerHTML = `<p class="mono" style="margin:10px 0 4px">next-token distribution (illustrative)</p>` + probsArr.map((t, i) => {
        const v = clamp(base[i] + (feature === "Golden Gate" && strength ? (strength / 10) * (i === 2 ? .6 : i === 1 ? .5 : -.15) : 0), .01, .95);
        return `<div style="display:grid;grid-template-columns:70px 1fr 42px;gap:8px;align-items:center;margin:2px 0"><span style="font:10px var(--mono)">${t}</span><span style="height:5px;background:var(--rule)"><span style="display:block;height:5px;width:${v * 100}%;background:var(--accent)"></span></span><span style="font:9px var(--mono);color:var(--muted)">${(v * 100).toFixed(0)}%</span></div>`;
      }).join("");
      const drift = clamp(strength / 12, 0, .9);
      ro.innerHTML = `<span>clamp <b>${fmt(strength, 1)}</b></span><span>target feature <b>${feature}</b></span><span>off-target drift <b>${fmt(drift, 2)}</b></span>`;
    }
    wrap.append(controls, stage, probs, ro, el("p", "w-note", "Steering is the causal test of a feature: clamp it high and watch behaviour. Low doses make the concept more available; high doses produce repetition and degenerate text. The useful window is narrow, and the off-target drift is the cost. This demo replays patterns reported for Golden Gate Claude, not a live model."));
    root.append(wrap); paint();
  });

  /* ============================================================
     WIDGET: benchmark comparison
     ============================================================ */
  register("benchmark", (root) => {
    const wrap = el("div", "widget");
    const archs = ["ReLU+L1", "Gated", "TopK", "JumpReLU", "Matryoshka"];
    const metrics = {
      "Reconstruction": [.62, .71, .78, .84, .74],
      "Sparse probing": [.71, .73, .78, .79, .75],
      "Auto-interp": [.66, .7, .74, .72, .69],
      "Absorption (lower better)": [.42, .35, .3, .28, .17],
      "RAVEL": [.55, .6, .63, .64, .66],
      "Unlearning": [.31, .33, .35, .34, .44],
    };
    let metric = "Absorption (lower better)", sort = true;
    const { render } = canvasWidget(wrap, 300, (ctx, w, h, p) => {
      const lower = metric.includes("lower");
      const vals = metrics[metric];
      const order = archs.map((a, i) => [a, vals[i], i]).sort((a, b) => sort ? (lower ? a[1] - b[1] : b[1] - a[1]) : a[2] - b[2]);
      const L = 94, R = w - 56, T = 22, B = h - 20;
      const rowH = (B - T) / order.length;
      line(ctx, L, T, L, B, p.rule);
      order.forEach(([name, v], i) => {
        const y = T + i * rowH + rowH * .25;
        const bh = rowH * .45;
        const ww = (v / .9) * (R - L);
        ctx.fillStyle = name === "Matryoshka" ? p.violet : name === "JumpReLU" ? p.gold : name === "TopK" ? p.teal : p.strong;
        ctx.globalAlpha = .82; ctx.fillRect(L, y, ww, bh); ctx.globalAlpha = 1;
        text(ctx, name, L - 8, y + bh - 1, { color: p.ink2, size: 9, font: "mono", align: "right" });
        text(ctx, fmt(v, 2), L + ww + 6, y + bh - 1, { color: p.muted, size: 9, font: "mono" });
      });
      text(ctx, metric, L, T - 6, { color: p.accent, size: 9, font: "mono" });
    });
    const controls = el("div", "w-controls");
    const sel = el("select");
    Object.keys(metrics).forEach((m) => { const o = el("option"); o.value = o.textContent = m; sel.append(o); });
    const l = el("div", "w-control"); l.append(el("label", null, "metric"), sel);
    const b = button("Sorted by score", "w-btn");
    controls.append(l, b);
    sel.addEventListener("change", () => { metric = sel.value; render(); });
    b.addEventListener("click", () => { sort = !sort; b.textContent = sort ? "Sorted by score" : "Fixed order"; render(); });
    wrap.append(controls, el("p", "w-note", "Illustrative values shaped by SAEBench and follow-up work, not a reproduction. The lesson is architectural trade-offs: Matryoshka looks weaker on some reconstruction proxies but better on disentanglement; JumpReLU reconstructs well; absorption moves independently of reconstruction. No single bar is ‘the’ quality of an SAE."));
    root.append(wrap);
  });

  /* ============================================================
     WIDGET: reconstruction inspector
     ============================================================ */
  register("reconstruction", (root) => {
    const wrap = el("div", "widget");
    const base = [.92, .05, .18, .02, .07, .76, .09, .03, .51, .04, .02, .31, .06, .01, .09, .61];
    let k = 4;
    const { render } = canvasWidget(wrap, 220, (ctx, w, h, p) => {
      const L = 34, R = w - 18, T = 20, B = h - 30;
      const order = base.map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]);
      const keep = new Set(order.slice(0, k).map(([i]) => i));
      const bw = (R - L) / base.length;
      line(ctx, L, B, R, B, p.rule);
      base.forEach((v, i) => {
        const x = L + i * bw;
        const bh = v * (B - T);
        ctx.fillStyle = p.rule;
        ctx.fillRect(x + 2, B - bh, bw - 4, bh);
        if (keep.has(i)) {
          ctx.fillStyle = p.teal;
          ctx.fillRect(x + 2, B - bh, bw - 4, bh);
        }
        text(ctx, i, x + bw / 2, B + 13, { color: p.faint, size: 7, font: "mono", align: "center" });
      });
      text(ctx, "activation dimensions (a 16-d toy vector)", (L + R) / 2, B + 25, { color: p.muted, size: 8.5, align: "center" });
      text(ctx, k + " latents kept", L, T - 4, { color: p.accent, size: 9, font: "mono" });
    });
    const ro = el("div", "w-readout");
    const controls = el("div", "w-controls");
    const paint = () => {
      const order = base.map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]);
      const keep = new Set(order.slice(0, k).map(([i]) => i));
      let dot = 0, n1 = 0, n2 = 0, err = 0, tot = 0;
      base.forEach((v, i) => { dot += v * (keep.has(i) ? v : 0); n1 += v * v; n2 += keep.has(i) ? v * v : 0; tot += v * v; err += keep.has(i) ? 0 : v * v; });
      const cos = dot / (Math.sqrt(n1) * Math.sqrt(n2) || 1);
      ro.innerHTML = `<span>L0 <b>${k}</b></span><span>cosine <b>${fmt(cos, 3)}</b></span><span>residual energy <b>${pct(err / tot, 1)}</b></span><span>dimensions <b>16</b></span>`;
      render();
    };
    controls.append(slider("latents kept (L0)", 1, 12, 1, k, (v) => { k = v; paint(); }));
    wrap.append(controls, ro, el("p", "w-note", "A toy reconstruction, not a trained SAE: keep the k largest coordinates and discard the rest. Cosine rises quickly, then slowly. The residual is not random — it is the low-density structure an SAE with a tight L0 has no budget to represent, and it is where the paper's missing 21% lives."));
    root.append(wrap); paint();
  });

  /* ============================================================
     WIDGET: clickable transformer anatomy
     ============================================================ */
  register("anatomy", (root) => {
    const wrap = el("div", "anatomy");
    const parts = [
      { k: "tok", name: "tokens", shape: "T integers", role: "Byte-pair ids. A token is not a word; it is a chunk of bytes chosen by frequency. Every downstream claim is indexed by these chunks.", watch: "Decode tokens before you interpret them. A feature that looks like it fires on digits may be firing on a BPE merge." },
      { k: "emb", name: "embed", shape: "T × 512", role: "Token and position embeddings add into the residual stream. No context yet: the same token has the same vector at every occurrence.", watch: "Embedding and unembedding are often tied; a direction can be both a write and a read." },
      { k: "attn", name: "attention", shape: "T × 512", role: "Moves information between positions. QK decides where to look; OV decides what to copy. The output is added to the residual stream.", watch: "Attention is not a circuit explanation by itself. Head labels are post-hoc; test them by ablation." },
      { k: "mlp", name: "MLP", shape: "T × 512 → T × 512", role: "A position-wise key-value memory: 512 neurons detect directions and write directions back. The paper decomposes the post-ReLU vector h.", watch: "This is the paper's object. The MLP is where superposition is easiest to see and hardest to excuse." },
      { k: "res", name: "residual stream", shape: "T × 512", role: "A shared additive bus. Every block reads from it and writes to it. There is no privileged basis: rotating the stream is (almost) a symmetry.", watch: "Do not interpret individual coordinates as features. Directions are the meaningful objects, and only relative to the matrices that read them." },
      { k: "unemb", name: "unembed", shape: "T × V", role: "A linear map from the final residual vector to vocabulary logits. The softmax turns logits into a distribution; the loss is cross-entropy against the next token.", watch: "Logit attribution is linear only modulo LayerNorm and the softmax denominator. Say which approximation you are using." },
    ];
    let active = "mlp";
    const flow = el("div", "anatomy-flow");
    const order = ["tok", "emb", "attn", "mlp", "res", "unemb"];
    const detail = el("div", "anatomy-detail");
    const buttons = {};
    order.forEach((k, i) => {
      const p = parts.find((x) => x.k === k);
      const b = el("button", "anatomy-node");
      b.type = "button";
      b.innerHTML = `<span class="an-name">${p.name}</span><span class="an-shape">${p.shape}</span>`;
      b.addEventListener("click", () => { active = k; paint(); });
      buttons[k] = b;
      flow.append(b);
      if (i < order.length - 1) flow.append(el("span", "anatomy-arrow", "→"));
    });
    function paint() {
      Object.entries(buttons).forEach(([k, b]) => b.classList.toggle("is-on", k === active));
      const p = parts.find((x) => x.k === active);
      detail.innerHTML = `<div><p class="mono">${p.name} · ${p.shape}</p><p>${p.role}</p></div><div class="anatomy-watch"><p class="mono">Watch for</p><p>${p.watch}</p></div>`;
    }
    wrap.append(flow, detail);
    root.append(wrap); paint();
  });

  bootWidgets();
})();
