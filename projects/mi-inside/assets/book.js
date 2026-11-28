/* Reader controls: theme, layout, annotations, search, progress. No dependencies. */
(function () {
  const root = document.documentElement;
  const body = document.body;
  const KEY = "mi-inside:";

  /* ---- theme ------------------------------------------------------------ */
  const saved = localStorage.getItem(KEY + "theme");
  if (saved === "dark" || (!saved && matchMedia("(prefers-color-scheme: dark)").matches)) {
    root.dataset.theme = "dark";
  }
  const themeBtn = document.getElementById("themebtn");
  themeBtn && themeBtn.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem(KEY + "theme", root.dataset.theme);
  });

  /* ---- layout: both / source / notes ----------------------------------- */
  const seg = document.querySelector(".seg");
  const view = localStorage.getItem(KEY + "view") || "both";
  body.dataset.view = view;
  if (seg) {
    seg.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("on", b.dataset.view === view);
      b.addEventListener("click", () => {
        const v = b.dataset.view;
        body.dataset.view = v;
        localStorage.setItem(KEY + "view", v);
        seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      });
    });
  }

  /* ---- annotations on/off ---------------------------------------------- */
  const annBtn = document.getElementById("annbtn");
  const annOff = localStorage.getItem(KEY + "ann") === "off";
  body.classList.toggle("no-ann", annOff);
  if (annBtn) {
    annBtn.setAttribute("aria-pressed", String(!annOff));
    annBtn.addEventListener("click", () => {
      const off = body.classList.toggle("no-ann");
      annBtn.setAttribute("aria-pressed", String(!off));
      localStorage.setItem(KEY + "ann", off ? "off" : "on");
    });
  }

  /* ---- mobile contents -------------------------------------------------- */
  const menuBtn = document.getElementById("menubtn");
  menuBtn && menuBtn.addEventListener("click", () => {
    const open = body.classList.toggle("nav-open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });

  /* ---- reading progress ------------------------------------------------- */
  const bar = document.getElementById("progress");
  const onScroll = () => {
    if (!bar) return;
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    bar.style.width = max > 0 ? ((h.scrollTop / max) * 100).toFixed(2) + "%" : "0%";
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---- search ----------------------------------------------------------- */
  const btn = document.getElementById("searchbtn");
  const box = document.getElementById("searchbox");
  const q = document.getElementById("q");
  const results = document.getElementById("results");
  const prefix = (document.querySelector('link[rel="stylesheet"]').getAttribute("href") || "").replace(/assets\/style\.css(\?.*)?$/, "");

  function escapeHTML(s) {
    return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function snippet(text, term) {
    const i = text.toLowerCase().indexOf(term.toLowerCase());
    if (i < 0) return escapeHTML(text.slice(0, 150)) + "…";
    const start = Math.max(0, i - 55);
    const s = (start ? "…" : "") + text.slice(start, i + 120) + "…";
    return escapeHTML(s).replace(new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), (m) => "<mark>" + m + "</mark>");
  }
  function run() {
    const term = q.value.trim();
    if (!window.MI_SEARCH) { results.innerHTML = '<p class="no">Search index not found.</p>'; return; }
    if (term.length < 2) {
      results.innerHTML = '<p class="hint">Type at least two characters. Try “absorption”, “induction”, “proxy fidelity”.</p>';
      return;
    }
    const t = term.toLowerCase();
    const hits = window.MI_SEARCH
      .map((e) => {
        const hay = (e.t + " " + e.k + " " + (e.w || []).join(" ") + " " + e.s).toLowerCase();
        let score = 0;
        if (e.t.toLowerCase().includes(t)) score += 8;
        if ((e.w || []).join(" ").toLowerCase().includes(t)) score += 4;
        if (hay.includes(t)) score += 1;
        return { e, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
    if (!hits.length) {
      results.innerHTML = '<p class="no">Nothing for “' + escapeHTML(term) + '”.</p>';
      return;
    }
    results.innerHTML = hits.map(({ e }) =>
      '<a href="' + prefix + e.u + '"><b>' + escapeHTML(e.t) + "</b><span>" +
      escapeHTML(e.k) + " — " + snippet(e.s, term) + "</span></a>"
    ).join("");
  }
  if (btn && box) {
    btn.addEventListener("click", () => {
      const open = box.hidden;
      box.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      if (open) q.focus();
    });
    q.addEventListener("input", run);
    document.addEventListener("click", (e) => {
      if (!box.hidden && !box.contains(e.target) && e.target !== btn) {
        box.hidden = true;
        btn.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---- keyboard --------------------------------------------------------- */
  addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === "/" && !typing) { e.preventDefault(); box.hidden = false; btn.setAttribute("aria-expanded", "true"); q.focus(); }
    if (e.key === "Escape") { box.hidden = true; body.classList.remove("nav-open"); q && q.blur(); }
    if (!typing && e.key === "t") themeBtn.click();
    if (!typing && e.key === "a" && annBtn) annBtn.click();
    if (!typing && e.key === "j") { const n = document.querySelector(".pager .next"); n && (location.href = n.href); }
    if (!typing && e.key === "k") { const p = document.querySelector(".pager .prev"); p && (location.href = p.href); }
  });

  /* ---- copy buttons on code blocks -------------------------------------- */
  document.querySelectorAll("pre").forEach((pre) => {
    const b = document.createElement("button");
    b.textContent = "Copy";
    b.className = "copybtn";
    b.style.cssText = "position:absolute;top:8px;right:8px;font:10px/1 var(--sans);letter-spacing:.1em;text-transform:uppercase;padding:5px 7px;border-radius:3px;border:1px solid #3a4048;background:#1c2026;color:#cfc8ba;cursor:pointer";
    pre.style.position = "relative";
    b.addEventListener("click", () => {
      navigator.clipboard.writeText(pre.querySelector("code")?.innerText || pre.innerText);
      b.textContent = "Copied";
      setTimeout(() => (b.textContent = "Copy"), 1200);
    });
    pre.appendChild(b);
  });
})();

/* ---- figure expand + step controls ------------------------------------ */
(function () {
  document.querySelectorAll(".fig").forEach((fig) => {
    const btn = fig.querySelector(".fig-expand");
    if (btn) {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        const on = fig.classList.toggle("fig-full");
        btn.textContent = on ? "✕" : "⤢";
        btn.setAttribute("aria-label", on ? "Close figure" : "Expand figure");
        document.body.style.overflow = on ? "hidden" : "";
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && fig.classList.contains("fig-full")) {
          fig.classList.remove("fig-full");
          btn.textContent = "⤢";
          document.body.style.overflow = "";
        }
      });
    }
    fig.querySelectorAll("[data-fig-step]").forEach((b) => {
      b.addEventListener("click", () => {
        fig.dataset.step = b.dataset.figStep;
        fig.querySelectorAll("[data-fig-step]").forEach((x) => x.classList.toggle("on", x === b));
      });
    });
  });
})();

/* ---- hover tracing on circuit plates ---------------------------------- */
(function () {
  document.querySelectorAll(".fig-svg").forEach((svg) => {
    const nodes = svg.querySelectorAll("[data-node]");
    const edges = svg.querySelectorAll("[data-a][data-b]");
    if (!nodes.length || !edges.length) return;
    function clear() {
      svg.classList.remove("tracing");
      nodes.forEach((n) => n.classList.remove("hl"));
      edges.forEach((e) => e.classList.remove("lit"));
    }
    function trace(id) {
      svg.classList.add("tracing");
      nodes.forEach((n) => n.classList.toggle("hl", n.dataset.node === id));
      edges.forEach((e) => e.classList.toggle("lit", e.dataset.a === id || e.dataset.b === id));
    }
    nodes.forEach((n) => {
      n.addEventListener("mouseenter", () => trace(n.dataset.node));
      n.addEventListener("focus", () => trace(n.dataset.node));
      n.addEventListener("mouseleave", clear);
      n.addEventListener("blur", clear);
    });
  });
})();
