/* Shared site behaviour. No dependencies. Runs after deferred modules so the
   atlas list exists before filters are wired. */
window.addEventListener("load", function () {
  "use strict";

  const here = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".navlinks a").forEach((a) => {
    const target = (a.getAttribute("href") || "").split("/").pop();
    if (target === here) a.setAttribute("aria-current", "page");
  });

  const toc = document.querySelector(".toc");
  if (toc && "IntersectionObserver" in window) {
    const links = [...toc.querySelectorAll('a[href^="#"]')];
    const map = new Map();
    links.forEach((a) => {
      const el = document.getElementById(a.getAttribute("href").slice(1));
      if (el) map.set(el, a);
    });
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          links.forEach((l) => l.classList.remove("on"));
          const a = map.get(e.target);
          if (a) a.classList.add("on");
        });
      },
      { rootMargin: "-18% 0px -70% 0px", threshold: 0 }
    );
    map.forEach((_, el) => obs.observe(el));
  }

  const list = document.getElementById("atlas-list");
  if (list) {
    const cards = [...list.querySelectorAll(".tech")];
    const search = document.getElementById("atlas-search");
    const eraSel = document.getElementById("atlas-era");
    const sortSel = document.getElementById("atlas-sort");
    const count = document.getElementById("atlas-count");
    const tabs = [...document.querySelectorAll(".era-tab")];
    let era = "all";

    function apply() {
      const q = (search && search.value || "").trim().toLowerCase();
      let shown = 0;
      cards.forEach((card) => {
        const text = card.dataset.search || card.textContent.toLowerCase();
        const okEra = era === "all" || card.dataset.era === era;
        const okQ = !q || text.includes(q);
        const ok = okEra && okQ;
        card.hidden = !ok;
        if (ok) shown++;
      });
      if (count) count.textContent = shown + " of " + cards.length + " techniques";
      if (sortSel) {
        const key = sortSel.value;
        const sorted = [...cards].sort((a, b) => {
          if (key === "year") return (+a.dataset.year || 0) - (+b.dataset.year || 0);
          return (+a.dataset.id || 0) - (+b.dataset.id || 0);
        });
        sorted.forEach((c) => list.appendChild(c));
      }
    }
    if (search) search.addEventListener("input", apply);
    if (eraSel) eraSel.addEventListener("change", () => { era = eraSel.value; apply(); });
    if (sortSel) sortSel.addEventListener("change", apply);
    tabs.forEach((t) => t.addEventListener("click", () => {
      tabs.forEach((x) => x.classList.remove("on"));
      t.classList.add("on");
      era = t.dataset.era;
      if (eraSel) eraSel.value = era;
      apply();
    }));
    apply();
  }

  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        const old = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => (btn.textContent = old), 1200);
      } catch (e) { /* clipboard may be blocked; no-op */ }
    });
  });
});
