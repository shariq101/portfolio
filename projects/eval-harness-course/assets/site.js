/* Course shell: manifest, rail, topbar, prev/next, reading progress. */
(function () {
  "use strict";

  const COURSE = [
    { pt: "Part 0 · Instrumentation", items: [
      { id: "w01", n: "01", t: "What an evaluation is", f: "w01-measurement.html" },
      { id: "w02", n: "02", t: "Tokens are the unit", f: "w02-tokenization.html" },
      { id: "w03", n: "03", t: "Three ways to ask", f: "w03-scoring.html" },
      { id: "w04", n: "04", t: "The prompt is the experiment", f: "w04-prompts.html" }
    ]},
    { pt: "Part I · The Engine", items: [
      { id: "w05", n: "05", t: "Anatomy of a harness", f: "w05-architecture.html" },
      { id: "w06", n: "06", t: "Error bars and inference", f: "w06-statistics.html" },
      { id: "w07", n: "07", t: "Reproducibility engineering", f: "w07-reproducibility.html" }
    ]},
    { pt: "Part II · The Paper", items: [
      { id: "w08", n: "08", t: "Lessons from the Trenches", f: "w08-paper.html" },
      { id: "w09", n: "09", t: "The ten tropes, examined", f: "w09-lessons.html" },
      { id: "w10", n: "10", t: "Adversarial reading", f: "w10-limits.html" }
    ]},
    { pt: "Part III · After the Paper", items: [
      { id: "w11", n: "11", t: "The eval-software stack", f: "w11-ecosystem.html" },
      { id: "w12", n: "12", t: "Measurement after error bars", f: "w12-inference.html" },
      { id: "w13", n: "13", t: "Contamination and Goodhart", f: "w13-contamination.html" },
      { id: "w14", n: "14", t: "Frontier models, agentic evals", f: "w14-frontier.html" }
    ]},
    { pt: "Part IV · Practice", items: [
      { id: "demo", n: "D", t: "Run a harness", f: "demo.html" },
      { id: "labs", n: "L", t: "Laboratory manual", f: "labs.html" },
      { id: "problems", n: "P", t: "Problem sets", f: "problems.html" },
      { id: "capstone", n: "C", t: "Capstone & assessment", f: "capstone.html" }
    ]},
    { pt: "Reference", items: [
      { id: "syllabus", n: "§", t: "Syllabus", f: "syllabus.html" },
      { id: "glossary", n: "G", t: "Glossary", f: "glossary.html" },
      { id: "references", n: "R", t: "Bibliography", f: "references.html" }
    ]}
  ];

  const flat = COURSE.flatMap(g => g.items);
  const here = document.body.dataset.page || "index";
  const idx = flat.findIndex(x => x.id === here);

  /* ---------- top bar ---------- */
  const bar = document.querySelector(".topbar-in");
  if (bar) {
    const nav = document.createElement("nav");
    nav.className = "topnav";
    const quick = [
      ["syllabus", "Syllabus"], ["w01", "Foundations"], ["w05", "The engine"],
      ["w08", "The paper"], ["w11", "After"], ["labs", "Labs"], ["problems", "Problems"]
    ];
    quick.forEach(([id, label]) => {
      const it = flat.find(x => x.id === id);
      if (!it) return;
      const a = document.createElement("a");
      a.href = it.f; a.textContent = label;
      if (id === here) a.className = "on";
      nav.appendChild(a);
    });
    bar.appendChild(nav);
  }

  /* ---------- rail ---------- */
  const rail = document.querySelector(".rail");
  if (rail) {
    COURSE.forEach(g => {
      const box = document.createElement("div");
      box.className = "rail-group";
      const h = document.createElement("span");
      h.textContent = g.pt;
      box.appendChild(h);
      g.items.forEach(it => {
        const a = document.createElement("a");
        a.href = it.f;
        a.innerHTML = `<b>${it.n}</b><span>${it.t}</span>`;
        if (it.id === here) a.className = "on";
        box.appendChild(a);
      });
      rail.appendChild(box);
    });
  }

  /* ---------- prev / next ---------- */
  const pn = document.querySelector(".pagenav");
  if (pn && idx >= 0) {
    const prev = flat[idx - 1], next = flat[idx + 1];
    if (prev) {
      const a = document.createElement("a");
      a.href = prev.f;
      a.innerHTML = `<span class="k">← Previous</span><span class="t">${prev.n} · ${prev.t}</span>`;
      pn.appendChild(a);
    } else pn.appendChild(document.createElement("span"));
    if (next) {
      const a = document.createElement("a");
      a.href = next.f; a.className = "next";
      a.innerHTML = `<span class="k">Next →</span><span class="t">${next.n} · ${next.t}</span>`;
      pn.appendChild(a);
    }
  }

  /* ---------- progress ---------- */
  const barEl = document.getElementById("progress");
  if (barEl) {
    const upd = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      barEl.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
    };
    document.addEventListener("scroll", upd, { passive: true });
    upd();
  }

  /* ---------- section counter + auto ids ---------- */
  document.querySelectorAll("main h2").forEach((h, i) => {
    if (!h.id) h.id = "s" + (i + 1);
    if (!h.querySelector(".num")) {
      const n = document.createElement("span");
      n.className = "num";
      n.textContent = "§ " + String(i + 1).padStart(2, "0");
      h.prepend(n);
    }
  });

  /* ---------- week cross-links ---------- */
  document.querySelectorAll("[data-answer-week]").forEach(el => {
    const w = el.getAttribute("data-answer-week");
    const a = el.querySelector(".to");
    if (a) a.href = `w${w}.html`;
  });
})();
