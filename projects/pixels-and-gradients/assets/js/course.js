/* ==========================================================================
   course.js — boot, math, navigation, search, progress.
   ========================================================================== */
(function () {
  "use strict";
  const M = window.ML4CV;
  const root = document.body.dataset.root || "";

  /* ------------------------------------------------------------ math */

  function typesetMath() {
    if (window.renderMathInElement) {
      try {
        window.renderMathInElement(document.body, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "$", right: "$", display: false }
          ],
          throwOnError: false,
          strict: false,
          ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"]
        });
      } catch (e) {
        document.body.classList.add("tex-fallback");
      }
    } else {
      document.body.classList.add("tex-fallback");
    }
  }

  /* ------------------------------------------------------------ widgets */

  function bootWidgets() {
    document.querySelectorAll("[data-widget]").forEach((el) => {
      const name = el.dataset.widget;
      const factory = M.widgets[name];
      if (!factory) {
        el.innerHTML = `<p class="w-note">Unknown instrument “${name}”.</p>`;
        return;
      }
      let cfg = {};
      if (el.dataset.config) {
        try { cfg = JSON.parse(el.dataset.config); }
        catch (e) { el.innerHTML = `<p class="w-note">Bad config for ${name}.</p>`; return; }
      }
      try {
        factory(el, cfg);
        el.classList.add("ready");
      } catch (err) {
        console.error(`[${name}]`, err);
        el.innerHTML = `<p class="w-note">This instrument failed to start: ${String(err.message || err)}</p>`;
      }
    });
  }

  /* ------------------------------------------------------------ nav */

  function initNav() {
    const toggle = document.getElementById("menu-toggle");
    const sidebar = document.getElementById("sidebar");
    const scrim = document.getElementById("scrim");
    if (!toggle || !sidebar) return;
    const close = () => {
      sidebar.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      if (scrim) scrim.hidden = true;
    };
    toggle.addEventListener("click", () => {
      const open = !sidebar.classList.contains("open");
      sidebar.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (scrim) scrim.hidden = !open;
    });
    if (scrim) scrim.addEventListener("click", close);
    sidebar.querySelectorAll("a").forEach((a) => a.addEventListener("click", close));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
  }

  function initProgress() {
    const bar = document.getElementById("progress");
    if (!bar) return;
    let ticking = false;
    const update = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const p = max > 0 ? window.scrollY / max : 0;
      bar.style.width = Math.max(0, Math.min(100, p * 100)) + "%";
      ticking = false;
    };
    window.addEventListener("scroll", () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  function initShelf() {
    const shelf = document.getElementById("course-shelf");
    if (!shelf) return;
    const prev = document.querySelector("[data-shelf-prev]");
    const next = document.querySelector("[data-shelf-next]");
    const amount = () => {
      const card = shelf.querySelector(".path-step");
      return card ? card.getBoundingClientRect().width + 18 : 320;
    };
    const go = (dir) => {
      shelf.scrollBy({ left: dir * amount() * 1.15, behavior: "auto" });
      window.setTimeout(sync, 60);
    };
    const sync = () => {
      const max = shelf.scrollWidth - shelf.clientWidth;
      if (prev) prev.disabled = shelf.scrollLeft <= 4;
      if (next) next.disabled = shelf.scrollLeft >= max - 4;
    };
    if (prev) prev.addEventListener("click", () => go(-1));
    if (next) next.addEventListener("click", () => go(1));
    shelf.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    shelf.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    });
    sync();
  }

  function initToc() {
    const links = [...document.querySelectorAll(".toc a")];
    if (!links.length) return;
    const heads = links
      .map((a) => document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1))))
      .filter(Boolean);
    if (!heads.length) return;
    const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
    const setActive = (id) => {
      links.forEach((a) => a.classList.remove("active"));
      const a = byId.get(id);
      if (a) a.classList.add("active");
    };
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting);
      if (visible.length) {
        visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        setActive(visible[0].target.id);
      }
    }, { rootMargin: "-90px 0px -70% 0px", threshold: 0 });
    heads.forEach((h) => io.observe(h));
  }

  function initCopy() {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("button.copy");
      if (!btn) return;
      const block = btn.closest(".codeblock");
      const code = block && block.querySelector("code");
      if (!code) return;
      const text = code.innerText;
      const done = () => {
        btn.textContent = "copied";
        setTimeout(() => (btn.textContent = "copy"), 1400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => {});
      } else {
        const ta = document.createElement("textarea");
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); } catch (err) {}
        ta.remove();
      }
    });
  }

  /* ------------------------------------------------------------ search */

  function initSearch() {
    const modal = document.getElementById("search-modal");
    const openBtn = document.getElementById("search-open");
    const input = document.getElementById("search-input");
    const results = document.getElementById("search-results");
    if (!modal || !openBtn || !input || !results) return;

    let index = null;
    let loaded = false;
    let hits = [];
    let cursor = -1;

    const load = async () => {
      if (loaded) return;
      try {
        const res = await fetch(root + "search-index.json");
        index = await res.json();
      } catch (e) {
        index = [];
      }
      loaded = true;
    };

    const excerpt = (text, q) => {
      const i = text.toLowerCase().indexOf(q.toLowerCase());
      if (i < 0) return text.slice(0, 140) + "…";
      const start = Math.max(0, i - 60);
      return (start > 0 ? "…" : "") + text.slice(start, start + 180) + "…";
    };

    const render = (q) => {
      const query = q.trim().toLowerCase();
      cursor = -1;
      if (query.length < 2) {
        results.innerHTML = '<p class="search-hint">Type at least two characters. Try “bias correction”, “condition number”, “IoU”.</p>';
        return;
      }
      hits = [];
      (index || []).forEach((doc) => {
        const t = doc.title.toLowerCase();
        const body = (doc.text || "").toLowerCase();
        const ti = body.indexOf(query);
        let score = 0;
        if (t.includes(query)) score += 8;
        if (doc.part.toLowerCase().includes(query)) score += 2;
        if (ti >= 0) score += 1 + Math.min(4, (body.match(new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length);
        if (score) hits.push({ doc, score });
      });
      hits.sort((a, b) => b.score - a.score);
      hits = hits.slice(0, 9);
      if (!hits.length) {
        results.innerHTML = '<p class="search-hint">No match. Try a broader term, e.g. “momentum”, “depth”, “schedule”.</p>';
        return;
      }
      results.innerHTML = hits.map((h, i) => {
        const snip = excerpt(h.doc.text || "", query)
          .replace(/&/g, "&amp;").replace(/</g, "&lt;");
        const re = new RegExp("(" + query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
        return `<a class="search-hit" data-i="${i}" href="${root}${h.doc.url}">
          <div class="hit-part">${h.doc.part || "Course"}</div>
          <div class="hit-title">${h.doc.title}</div>
          <div class="hit-snip">${snip.replace(re, "<mark>$1</mark>")}</div>
        </a>`;
      }).join("");
      [...results.querySelectorAll(".search-hit")].forEach((a) => {
        a.addEventListener("click", close);
      });
    };

    const open = async () => {
      modal.hidden = false;
      await load();
      input.value = "";
      render("");
      input.focus();
    };
    const close = () => {
      modal.hidden = true;
      if (openBtn) openBtn.focus();
    };

    openBtn.addEventListener("click", open);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    input.addEventListener("input", () => render(input.value));
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
        e.preventDefault(); open();
      }
      if (modal.hidden) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const nodes = [...results.querySelectorAll(".search-hit")];
        if (!nodes.length) return;
        cursor = (cursor + (e.key === "ArrowDown" ? 1 : -1) + nodes.length) % nodes.length;
        nodes.forEach((n, i) => n.classList.toggle("sel", i === cursor));
        nodes[cursor].scrollIntoView({ block: "nearest" });
      }
      if (e.key === "Enter" && cursor >= 0) {
        const node = results.querySelectorAll(".search-hit")[cursor];
        if (node) node.click();
      }
    });
  }

  /* ------------------------------------------------------------ boot */

  function init() {
    bootWidgets();
    typesetMath();
    initNav();
    initProgress();
    initShelf();
    initToc();
    initCopy();
    initSearch();
    document.documentElement.classList.add("js-ready");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
