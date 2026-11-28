/* ==========================================================================
   core.js — router, renderer, code explainer, search, progress
   ========================================================================== */
(function () {
  "use strict";
  const KC = (window.KC = window.KC || {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  KC.esc = esc;

  const stripTags = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

  /* ---------------------------------------------------------------- theme */
  const THEME_KEY = "kc-theme";
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    const b = $("#themeBtn");
    if (b) b.setAttribute("aria-label", t === "light" ? "Switch to dark theme" : "Switch to light theme");
  }
  (function initTheme() {
    let t = "dark";
    try { t = localStorage.getItem(THEME_KEY) || "dark"; } catch (e) {}
    document.documentElement.dataset.theme = t;
  })();

  /* ------------------------------------------------------------ progress */
  const PKEY = "kc-progress-v1";
  KC.done = new Set();
  try { KC.done = new Set(JSON.parse(localStorage.getItem(PKEY) || "[]")); } catch (e) { KC.done = new Set(); }
  KC.saveProgress = function () {
    try { localStorage.setItem(PKEY, JSON.stringify(Array.from(KC.done))); } catch (e) {}
    paintProgress();
  };
  KC.toggleDone = function (id) {
    if (KC.done.has(id)) KC.done.delete(id); else KC.done.add(id);
    KC.saveProgress();
    return KC.done.has(id);
  };
  KC.totalLessons = () => KC.modules.reduce((n, m) => n + m.lessons.length, 0);

  function paintProgress() {
    const total = KC.totalLessons() || 1;
    const n = Array.from(KC.done).filter((id) => KC.findLessonById(id)).length;
    const pct = Math.round((n / total) * 100);
    const ring = $("#ringFg");
    if (ring) {
      const c = 2 * Math.PI * 8;
      ring.setAttribute("stroke-dasharray", c.toFixed(2));
      ring.setAttribute("stroke-dashoffset", (c * (1 - n / total)).toFixed(2));
    }
    const rt = $("#ringTxt");
    if (rt) rt.textContent = pct + "%";
    $$(".tree-lesson").forEach((a) => {
      const on = KC.done.has(a.dataset.id);
      a.classList.toggle("done", on);
    });
    $$(".tree-mod").forEach((el) => {
      const m = KC.moduleById(el.dataset.mod);
      if (!m) return;
      const d = m.lessons.filter((l) => KC.done.has(m.id + "/" + l.id)).length;
      const s = el.querySelector(".mdone");
      if (s) s.textContent = d + "/" + m.lessons.length;
    });
    const bar = $("#treeBar"), txt = $("#treePct");
    if (bar) bar.style.width = pct + "%";
    if (txt) txt.textContent = n + " of " + total + " lessons complete";
  }

  /* ------------------------------------------------------------ highlight */
  const KEYWORDS = {
    python: new Set("def class return if elif else for while in not and or import from as with lambda None True False pass break continue assert yield raise del global nonlocal try except finally is async await match case self cls".split(" ")),
    c: new Set("int float double void char const static struct unsigned long short size_t bool if else for while return sizeof inline typedef extern NULL true false include define uint8_t uint16_t uint32_t uint64_t int32_t".split(" ")),
    js: new Set("const let var function return if else for while new class extends import export from async await try catch throw typeof of in null undefined true false this".split(" ")),
  };
  const BUILTIN = new Set("print len range sum max min abs float int str list dict set tuple isinstance super enumerate zip open sorted type getattr setattr hasattr repr round any all map filter torch nn np math random".split(" "));

  const TOKEN_RE = /(#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d[\d_]*(?:\.\d+)?(?:[eE][-+]?\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(@[A-Za-z_][A-Za-z0-9_.]*)|([^\sA-Za-z0-9_])/g;

  function hl(code, lang) {
    lang = lang || "python";
    const kw = KEYWORDS[lang] || KEYWORDS.python;
    let out = "", last = 0, m;
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(code))) {
      if (m.index > last) out += esc(code.slice(last, m.index));
      const tok = m[0];
      if (m[1]) {
        out += '<span class="k-com">' + esc(tok) + "</span>";
      } else if (m[2]) {
        out += '<span class="k-str">' + esc(tok) + "</span>";
      } else if (m[3]) {
        out += '<span class="k-num">' + esc(tok) + "</span>";
      } else if (m[4]) {
        let cls = "";
        if (kw.has(tok)) cls = "k-kw";
        else if (BUILTIN.has(tok)) cls = "k-bi";
        else if (/^[A-Z]/.test(tok)) cls = "k-cls";
        else if (code[TOKEN_RE.lastIndex] === "(") cls = "k-fn";
        out += cls ? '<span class="' + cls + '">' + esc(tok) + "</span>" : esc(tok);
      } else if (m[5]) {
        out += '<span class="k-dec">' + esc(tok) + "</span>";
      } else {
        out += esc(tok);
      }
      last = TOKEN_RE.lastIndex;
    }
    if (last < code.length) out += esc(code.slice(last));
    return out;
  }
  KC.hl = hl;

  /* --------------------------------------------------------- block render */
  const NOTE_LABEL = {
    insight: "The idea",
    warn: "Watch out",
    "math-note": "The math",
    spec: "Specification",
    history: "History",
  };

  function codeBlock(b, bi) {
    const lines = b.lines || [];
    const file = b.file || "";
    const short = file.split("/").pop();
    let rows = "";
    let firstNote = -1;
    lines.forEach((L, i) => {
      const src = Array.isArray(L) ? L[0] : L;
      const note = Array.isArray(L) ? L[1] : "";
      if (note && firstNote < 0) firstNote = i;
      const has = note ? " data-note=\"1\"" : "";
      const deep = b.deep && b.deep[i] ? ' data-deep="1"' : "";
      rows +=
        '<div class="cl"' + has + deep + ' data-i="' + i + '"><span class="ln">' + ((b.start || 1) + i) +
        '</span><code class="lc">' + (hl(src, b.lang) || " ") + "</code></div>";
    });
    const nNotes = lines.filter((l) => Array.isArray(l) && l[1]).length;
    return (
      '<div class="cb" data-cb="' + bi + '">' +
      '<div class="cb-head"><span class="fname">' + esc(short) + "</span>" +
      (file !== short ? '<span style="color:var(--faint)">' + esc(file.slice(0, file.length - short.length - 1)) + "</span>" : "") +
      '<span class="lang">' + esc(b.lang || "python") + "</span>" +
      '<button class="cb-copy" type="button">copy</button></div>' +
      '<div class="cb-body">' + rows + "</div>" +
      (nNotes ? '<div class="cb-hint"><b>' + nNotes + " annotated lines</b><span>— select a brass line number for the explanation</span></div>" : "") +
      "</div>" +
      '<div class="lnote" data-lnote="' + bi + '"><div class="lnote-in"><div class="lnote-empty">' +
      (nNotes ? "Select a highlighted line." : "No line notes on this block.") +
      "</div></div></div>"
    );
  }

  function flowBlock(b, bi) {
    const nodes = b.nodes || [];
    const edges = b.edges || [];
    const depth = {};
    nodes.forEach((n) => (depth[n.id] = 0));
    for (let k = 0; k < nodes.length; k++) {
      edges.forEach(([a, c]) => { if (depth[c] < depth[a] + 1) depth[c] = depth[a] + 1; });
    }
    const cols = {};
    nodes.forEach((n) => { (cols[depth[n.id]] = cols[depth[n.id]] || []).push(n); });
    const W = 148, H = 50, GX = 42, GY = 14;
    const nCols = Object.keys(cols).length;
    const maxRows = Math.max.apply(null, Object.values(cols).map((c) => c.length));
    const width = nCols * (W + GX) - GX;
    const height = maxRows * (H + GY) - GY;
    const pos = {};
    Object.keys(cols).forEach((d) => {
      const arr = cols[d];
      const totalH = arr.length * (H + GY) - GY;
      arr.forEach((n, i) => {
        pos[n.id] = { x: d * (W + GX), y: (height - totalH) / 2 + i * (H + GY) };
      });
    });
    let e = "";
    edges.forEach(([a, c]) => {
      const A = pos[a], C = pos[c];
      if (!A || !C) return;
      const x1 = A.x + W, y1 = A.y + H / 2, x2 = C.x, y2 = C.y + H / 2;
      if (x2 <= x1) {
        e += '<path class="flow-edge" d="M' + (A.x + W / 2) + " " + A.y + " C" + (A.x + W / 2 + 30) + " " + (A.y - 26) + " " + (C.x + W / 2 + 30) + " " + (C.y - 26) + " " + (C.x + W / 2) + " " + C.y + '"/>';
      } else {
        const mx = (x1 + x2) / 2;
        e += '<path class="flow-edge" d="M' + x1 + " " + y1 + " C" + mx + " " + y1 + " " + mx + " " + y2 + " " + x2 + " " + y2 + '"/>';
      }
    });
    let g = "";
    nodes.forEach((n, i) => {
      const p = pos[n.id];
      g +=
        '<g class="flow-node" data-node="' + i + '" transform="translate(' + p.x + "," + p.y + ')" style="cursor:pointer">' +
        '<rect width="' + W + '" height="' + H + '" rx="7"/>' +
        '<text x="12" y="21">' + esc(n.label) + "</text>" +
        (n.sub ? '<text class="sub" x="12" y="36">' + esc(n.sub) + "</text>" : "") +
        "</g>";
    });
    return (
      '<div class="flowbox" data-flow="' + bi + '">' +
      (b.title ? '<div class="fh">' + esc(b.title) + "</div>" : "") +
      '<div class="flow-wrap"><svg viewBox="0 0 ' + (width + 4) + " " + (height + 4) + '" style="max-width:' + (width + 8) + 'px">' +
      '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--border)"/></marker></defs>' +
      e + g + "</svg></div>" +
      '<div class="flow-detail"><span class="flow-hint">Click a node to expand it →</span></div>' +
      "</div>"
    );
  }

  function blockHTML(b, i) {
    switch (b.t) {
      case "p": return "<p>" + b.h + "</p>";
      case "lead": return '<p class="lead">' + b.h + "</p>";
      case "h2": return '<h2 id="s' + i + '">' + b.x + "</h2>";
      case "h3": return "<h3>" + b.x + "</h3>";
      case "ul": return "<ul>" + b.items.map((x) => "<li>" + x + "</li>").join("") + "</ul>";
      case "ol": return "<ol>" + b.items.map((x) => "<li>" + x + "</li>").join("") + "</ol>";
      case "note":
        return '<aside class="note ' + (b.k || "insight") + '"><div class="note-t">' +
          (b.title || NOTE_LABEL[b.k] || "Note") + "</div><p>" + b.h + "</p></aside>";
      case "math": return '<div class="math">' + b.h + "</div>";
      case "code": return codeBlock(b, i);
      case "widget":
        return '<div class="wg" data-widget="' + b.id + '" data-cfg="' + esc(JSON.stringify(b.cfg || {})) + '">' +
          '<div class="wg-head"><span class="t">' + esc(b.title || b.id) + '</span><span class="tag">Instrument</span></div>' +
          '<div class="wg-body"></div>' +
          (b.desc ? '<div class="wg-desc">' + b.desc + "</div>" : "") +
          (b.foot ? '<div class="wg-foot">' + b.foot + "</div>" : "") +
          "</div>";
      case "quiz": {
        const opts = b.opts.map((o, k) =>
          '<button type="button" class="opt" data-k="' + k + '"><span class="k">' + "ABCD"[k] + "</span><span>" + o + "</span></button>"
        ).join("");
        return '<div class="quiz" data-a="' + b.a + '"><div class="qtag">Check yourself</div><div class="q">' + b.q + "</div>" +
          opts + '<div class="why">' + (b.why || "") + "</div></div>";
      }
      case "take":
        return '<div class="take"><div class="th">What you should be able to say</div><ul>' +
          b.items.map((x) => "<li>" + x + "</li>").join("") + "</ul></div>";
      case "table":
        return '<div class="tbl-wrap"><table class="tbl">' +
          (b.head ? "<thead><tr>" + b.head.map((h) => "<th>" + h + "</th>").join("") + "</tr></thead>" : "") +
          "<tbody>" + b.rows.map((r) => "<tr>" + r.map((c) => "<td>" + c + "</td>").join("") + "</tr>").join("") + "</tbody>" +
          (b.caption ? "<caption>" + b.caption + "</caption>" : "") + "</table></div>";
      case "flow": return flowBlock(b, i);
      case "expand":
        return '<details class="expand"><summary>' + b.title + '</summary><div class="inner">' + b.h + "</div></details>";
      case "hr": return '<div class="hr-fade"></div>';
      default: return "";
    }
  }

  /* --------------------------------------------------------- lesson view */
  function renderLesson(mod, les) {
    KC.current = { mod, les };
    const idx = mod.lessons.indexOf(les);
    const blocksHTML = les.blocks.map(blockHTML).join("\n");
    const prev = mod.lessons[idx - 1];
    const next = mod.lessons[idx + 1] || (KC.modules[KC.modules.indexOf(mod) + 1] || {}).lessons?.[0];
    const nextMod = mod.lessons[idx + 1] ? mod : KC.modules[KC.modules.indexOf(mod) + 1];
    const done = KC.done.has(mod.id + "/" + les.id);

    $("#reader").innerHTML =
      '<div class="lesson-head fade">' +
      '<div class="eyebrow">' + esc(mod.title) + " · Lesson " + (idx + 1) + " of " + mod.lessons.length + "</div>" +
      "<h1>" + les.title + "</h1>" +
      '<p class="sub">' + (les.sub || "") + "</p>" +
      '<div class="lesson-meta">' +
      "<span>" + (les.minutes || 20) + " min read</span>" +
      "<span>" + (les.level || "core") + "</span>" +
      (les.file ? '<span class="path">' + esc(les.file) + "</span>" : "") +
      '<span class="lesson-actions">' +
      '<a class="btn sm" href="' + (mod.repoUrl || "#") + '" target="_blank" rel="noopener">Source repository</a>' +
      '<button class="btn sm' + (done ? " solid" : "") + '" id="doneBtn" type="button">' + (done ? "Completed" : "Mark complete") + "</button>" +
      "</span></div></div>" +
      '<div class="prose wide" id="prose">' + blocksHTML + "</div>" +
      '<div class="lesson-nav">' +
      (prev ? '<a class="lnav" href="#/' + mod.id + "/" + prev.id + '"><span class="dir">← Previous</span><span class="ttl">' + prev.title + "</span></a>" : '<span class="lnav blank"></span>') +
      (next ? '<a class="lnav next" href="#/' + nextMod.id + "/" + next.id + '"><span class="dir">Next →</span><span class="ttl">' + next.title + "</span></a>" : '<span class="lnav blank"></span>') +
      "</div>";

    document.title = les.title + " · " + mod.title + " · The Karpathy Reader";
    $("#crumbMod").textContent = mod.title;
    $("#crumbLes").textContent = les.title;
    $("#crumbLes").style.display = "inline";

    // mount widgets
    if (KC.mountAll) KC.mountAll($("#reader"));

    // code line explainer
    $$(".cb", $("#reader")).forEach((cb) => {
      const bi = +cb.dataset.cb;
      const block = les.blocks[bi];
      const rows = $$(".cl[data-note]", cb);
      const noteBox = $('[data-lnote="' + bi + '"]');
      const copy = $(".cb-copy", cb);
      if (copy) copy.addEventListener("click", () => {
        const text = block.lines.map((l) => (Array.isArray(l) ? l[0] : l)).join("\n");
        navigator.clipboard?.writeText(text).then(() => {
          copy.textContent = "copied";
          setTimeout(() => (copy.textContent = "copy"), 1200);
        });
      });
      rows.forEach((row) => row.addEventListener("click", () => selectLine(cb, block, noteBox, +row.dataset.i)));
      if (rows.length) selectLine(cb, block, noteBox, +rows[0].dataset.i, true);
    });

    // quizzes
    $$(".quiz", $("#reader")).forEach((q) => {
      const a = +q.dataset.a;
      $$(".opt", q).forEach((o) =>
        o.addEventListener("click", () => {
          if (q.classList.contains("answered")) return;
          q.classList.add("answered");
          const k = +o.dataset.k;
          o.classList.add(k === a ? "right" : "wrong");
          if (k !== a) $$(".opt", q)[a].classList.add("right");
        })
      );
    });

    // flow diagrams
    $$(".flowbox", $("#reader")).forEach((fb) => {
      const bi = +fb.dataset.flow;
      const b = les.blocks[bi];
      const detail = $(".flow-detail", fb);
      $$(".flow-node", fb).forEach((g) => {
        g.addEventListener("click", () => {
          $$(".flow-node", fb).forEach((x) => x.classList.remove("on"));
          g.classList.add("on");
          const n = b.nodes[+g.dataset.node];
          detail.innerHTML = "<b>" + esc(n.label) + "</b> — " + (n.detail || n.sub || "");
        });
      });
    });

    // done button
    const db = $("#doneBtn");
    if (db) db.addEventListener("click", () => {
      const on = KC.toggleDone(mod.id + "/" + les.id);
      db.textContent = on ? "Completed" : "Mark complete";
      db.classList.toggle("solid", on);
      renderTree();
    });

    buildRail(mod, les);
    window.scrollTo(0, 0);
    paintProgress();
    observeSections();
  }

  function selectLine(cb, block, noteBox, i, silent) {
    const src = Array.isArray(block.lines[i]) ? block.lines[i][0] : block.lines[i];
    const note = Array.isArray(block.lines[i]) ? block.lines[i][1] : "";
    if (!note && !silent) return;
    $$(".cl", cb).forEach((r) => r.classList.toggle("sel", +r.dataset.i === i));
    const deep = block.deep && block.deep[i];
    noteBox.innerHTML =
      '<div class="lnote-in"><div class="lnote-top">' +
      '<span class="lnote-no">L' + ((block.start || 1) + i) + "</span>" +
      '<span class="lnote-src">' + esc(src.trim().slice(0, 92)) + (src.trim().length > 92 ? "…" : "") + "</span>" +
      '<button class="btn sm ghost more" type="button" data-deep-open>Expand</button>' +
      "</div><p>" + note + "</p></div>";
    const btn = $("[data-deep-open]", noteBox);
    if (btn) btn.addEventListener("click", () => openDeep(block, i, src, note, deep));
  }

  /* ------------------------------------------------------------ deep modal */
  function openDeep(block, i, src, note, deep) {
    const modal = $("#modal");
    if (!modal) return;
    let body =
      '<div class="mdl-head">' + esc(block.file || "source") + " · line " + ((block.start || 1) + i) + '<button class="x" data-close>Close</button></div>' +
      '<div class="mdl-body">' +
      '<div class="mdl-line">' + esc(src) + "</div>" +
      '<div class="mdl-sec"><div class="lbl">What this line does</div><p>' + (note || "No note.") + "</p></div>";
    if (deep) {
      if (deep.why) body += '<div class="mdl-sec"><div class="lbl">Why it has to be here</div><p>' + deep.why + "</p></div>";
      if (deep.del) body += '<div class="mdl-sec"><div class="lbl">Delete it and…</div><p>' + deep.del + "</p></div>";
      if (deep.py) body += '<div class="mdl-sec"><div class="lbl">Equivalent in PyTorch</div><pre>' + esc(deep.py) + "</pre></div>";
      if (deep.more) body += '<div class="mdl-sec"><div class="lbl">Going deeper</div><p>' + deep.more + "</p></div>";
    } else {
      body += '<div class="mdl-sec"><div class="lbl">Going deeper</div><p>This line is part of a block explained at the top of the lesson. The lines marked with a dot carry the load-bearing details — the ones that are easy to skim and impossible to guess.</p></div>';
    }
    body += "</div>";
    modal.innerHTML = '<div class="backdrop" data-close></div><div class="sheet wide">' + body + "</div>";
    modal.classList.add("open");
    document.body.style.overflow = "hidden";
    $$("[data-close]", modal).forEach((x) => x.addEventListener("click", closeModal));
  }

  function closeModal() {
    const m = $("#modal");
    if (m) { m.classList.remove("open"); m.innerHTML = ""; }
    document.body.style.overflow = "";
  }
  KC.closeModal = closeModal;

  /* --------------------------------------------------------------- rail */
  let sectionObserver = null;
  function buildRail(mod, les) {
    const rail = $("#rail");
    if (!rail) return;
    const idx = mod.lessons.indexOf(les);
    const hs = $$("#prose h2");
    const toc = hs.map((h, i) => '<li><a href="#' + h.id + '" data-toc="' + h.id + '">' + stripTags(h.innerHTML) + "</a></li>").join("");
    const instruments = les.blocks
      .map((b, i) => (b.t === "widget" ? { id: b.id, title: b.title, i } : null))
      .filter(Boolean);
    rail.innerHTML =
      '<h4 class="rail-h">On this page</h4><ul class="rail-toc">' + (toc || '<li><a href="#top">Top</a></li>') + "</ul>" +
      '<div class="rail-card"><b>' + esc(mod.title) + "</b>" +
      '<div class="mini"><span>Lesson</span><span>' + (idx + 1) + " / " + mod.lessons.length + "</span></div>" +
      '<div class="mini"><span>Reading</span><span>~' + (les.minutes || 20) + " min</span></div>" +
      '<div class="mini"><span>Annotated lines</span><span>' + les.blocks.reduce((n, b) => n + (b.t === "code" ? (b.lines || []).filter((l) => Array.isArray(l) && l[1]).length : 0), 0) + "</span></div>" +
      "</div>" +
      (instruments.length
        ? '<h4 class="rail-h">Instruments</h4><div class="rail-card">' +
          instruments.map((w, k) => '<div class="mini"><span>' + (k + 1) + ". " + esc(w.title || w.id) + "</span><span>in this lesson</span></div>").join("") +
          "</div>"
        : "") +
      '<div class="rail-card"><b>How to read this</b>Select a line set in brass. The note appears beneath the code block; <em>Expand</em> opens the full annotation for that line.</div>';
    $$(".rail-toc a", rail).forEach((a) =>
      a.addEventListener("click", (e) => {
        e.preventDefault();
        const t = $("#" + a.dataset.toc);
        if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
      })
    );
  }

  function observeSections() {
    if (sectionObserver) sectionObserver.disconnect();
    const links = $$(".rail-toc a");
    if (!links.length || !("IntersectionObserver" in window)) return;
    sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          links.forEach((l) => l.classList.toggle("on", l.dataset.toc === en.target.id));
        });
      },
      { rootMargin: "-70px 0px -70% 0px" }
    );
    $$("#prose h2").forEach((h) => sectionObserver.observe(h));
  }

  /* --------------------------------------------------------------- tree */
  function renderTree() {
    const host = $("#tree");
    if (!host) return;
    const cur = KC.current;
    host.innerHTML =
      '<div class="tree-head"><span>Contents</span><span>' + KC.totalLessons() + " lessons</span></div>" +
      KC.modules.map((m) => {
        const open = cur && cur.mod.id === m.id;
        return '<div class="tree-mod' + (open ? " open" : "") + '" data-mod="' + m.id + '">' +
          '<button type="button"><span class="caret"></span><span class="mnum">' + String(m.n).padStart(2, "0") + '</span><span class="mtitle">' + esc(m.title) + '</span><span class="mdone"></span></button>' +
          '<div class="tree-lessons">' +
          m.lessons.map((l, i) =>
            '<a class="tree-lesson' + (cur && cur.les.id === l.id && cur.mod.id === m.id ? " on" : "") + '" data-id="' + m.id + "/" + l.id + '" href="#/' + m.id + "/" + l.id + '">' +
            '<span class="num">' + String(i + 1).padStart(2, "0") + "</span><span>" + esc(l.title) + '</span><span class="check"></span></a>'
          ).join("") +
          "</div></div>";
      }).join("") +
      '<div class="tree-foot"><div id="treePct">—</div><div class="bar"><i id="treeBar"></i></div>' +
      '<a href="#/progress">View all progress →</a></div>';
    $$(".tree-mod > button", host).forEach((b) =>
      b.addEventListener("click", () => b.parentElement.classList.toggle("open"))
    );
    paintProgress();
  }

  /* ------------------------------------------------------------- overview */
  function renderOverview() {
    KC.current = { mod: { id: "overview", title: "Course", n: 0, lessons: [] }, les: { id: "overview", title: "Course map", blocks: [] } };
    $("#crumbMod").textContent = "Course map";
    $("#crumbLes").style.display = "none";
    document.title = "karpathy-courses · the code, line by line";
    const total = KC.totalLessons();
    $("#reader").innerHTML =
      '<div class="lesson-head fade"><div class="eyebrow">The course</div>' +
      "<h1>Six repositories,<br>one continuous idea.</h1>" +
      '<p class="sub">A scalar that carries its own gradient becomes a value; values become neurons; neurons become a transformer; the transformer becomes a C program that trains on a GPU. Every step is annotated line by line.</p>' +
      '<div class="lesson-meta"><span>' + total + ' lessons</span><span>' + KC.modules.length + ' modules</span><span>20 instruments</span><span>Python · C · CUDA</span></div></div>' +
      '<div class="prose wide">' +
      '<div class="map">' +
      KC.modules.map((m) =>
        '<a class="map-row" href="#/' + m.id + "/" + m.lessons[0].id + '">' +
        '<span class="map-no">' + String(m.n).padStart(2, "0") + "</span>" +
        '<span><span class="map-title">' + esc(m.title) + "</span>" +
        '<span class="map-desc">' + esc(m.blurb) + "</span></span>" +
        '<span class="map-meta">' + m.lessons.length + " lessons<br>" + esc(m.repo || "") + "</span></a>"
      ).join("") +
      "</div>" +
      '<h2>The path</h2>' +
      '<p>Each module is self-contained but they are ordered deliberately. Module 0 gives you the four ideas everything else reuses: the graph, the derivative, the loss, the shape. Module 1 (micrograd) builds an autograd engine in 94 lines. Module 2 (makemore) uses that idea to model names, and grows a real MLP. Module 3 (minGPT) is the transformer in readable PyTorch. Module 4 (nanoGPT) is the same model made fast enough to actually train. Module 5 (minbpe) is the tokenizer those models eat. Module 6 (llm.c) removes PyTorch entirely and teaches the C and CUDA underneath.</p>' +
      '<p>Read in order the first time. The code blocks are not illustrative — they are the actual source, with the load-bearing lines marked. Click those lines.</p>' +
      '<div class="take"><div class="th">What you will be able to do at the end</div><ul>' +
      "<li>Write a reverse-mode autodiff engine from a blank file, and prove its gradients numerically.</li>" +
      "<li>Explain every tensor in a GPT forward pass, including shapes, without looking at the code.</li>" +
      "<li>Train a small transformer from scratch and read its loss curve like a diagnosis.</li>" +
      "<li>Write a byte-level BPE tokenizer that round-trips any UTF-8 string.</li>" +
      "<li>Follow llm.c from <code>matmul_forward</code> to the CUDA kernel, and say what each loop does.</li>" +
      "</ul></div>" +
      '<h2>How the reader works</h2>' +
      '<p>Code blocks are the upstream source with its real line numbers. A line set in brass carries a note: select it and the note appears beneath the block, with the reason the line exists and what fails without it.</p>' +
      '<p>The instruments are not illustrations. Each one runs the same computation as the code beside it — real gradients, real counts from 32,033 names, real byte merges — in this browser.</p>' +
      "</div>";
    $("#rail").innerHTML = '<h4 class="rail-h">Reading order</h4><div class="rail-card"><b>Module 00 to 06</b>The fastest honest route through the stack. About fourteen hours of close reading, plus the exercises.</div>';
    renderTree();
    paintProgress();
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------- glossary */
  function renderGlossary() {
    KC.current = { mod: { id: "glossary", title: "Glossary", n: 0, lessons: [] }, les: { id: "glossary", title: "Glossary", blocks: [] } };
    const items = (KC.glossary || []).slice().sort((a, b) => a.t.localeCompare(b.t));
    const groups = {};
    items.forEach((it) => { (groups[it.t[0].toUpperCase()] = groups[it.t[0].toUpperCase()] || []).push(it); });
    $("#reader").innerHTML =
      '<div class="lesson-head"><div class="eyebrow">Reference</div><h1>Glossary</h1>' +
      '<p class="sub">The vocabulary of the course, in the sense the code uses it. Each entry links back to the lesson where it becomes concrete.</p></div>' +
      '<div class="prose wide"><input type="text" id="gfilter" placeholder="Filter terms…" style="max-width:320px;margin-bottom:18px">' +
      Object.keys(groups).sort().map((k) =>
        '<h2 data-g="' + k + '">' + k + '</h2><div class="gloss">' +
        groups[k].map((it) =>
          '<div class="gitem" data-term="' + esc(it.t.toLowerCase()) + '"><h4>' + esc(it.t) + "</h4><p>" + it.d + "</p>" +
          (it.mod ? '<a href="#/' + it.mod + "/" + it.les + '">' + esc(it.where || "go to lesson") + " →</a>" : "") + "</div>"
        ).join("") + "</div>"
      ).join("") + "</div>";
    const f = $("#gfilter");
    if (f) f.addEventListener("input", () => {
      const q = f.value.toLowerCase();
      $$(".gitem").forEach((el) => (el.style.display = el.dataset.term.includes(q) ? "" : "none"));
    });
    $("#rail").innerHTML = '<h4 class="rail-h">A–Z</h4><ul class="rail-toc">' +
      Object.keys(groups).sort().map((k) => '<li><a href="#' + k + '" data-toc="' + k + '">' + k + "</a></li>").join("") + "</ul>";
    $$(".rail-toc a").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); $("#" + a.dataset.toc)?.scrollIntoView({ behavior: "smooth" }); }));
    renderTree();
    window.scrollTo(0, 0);
  }

  /* -------------------------------------------------------------- visuals */
  function renderVisuals() {
    KC.current = { mod: { id: "visuals", title: "Instruments", n: 0, lessons: [] }, les: { id: "visuals", title: "Instruments", blocks: [] } };
    const info = KC.widgetInfo || [];
    $("#reader").innerHTML =
      '<div class="lesson-head"><div class="eyebrow">The visual expander</div><h1>Twenty instruments</h1>' +
      '<p class="sub">Not illustrations. Each one runs the actual computation — real gradients, real counts from 32,033 names, real byte merges, real AdamW arithmetic — so you can break it and watch what happens.</p></div>' +
      '<div class="prose wide">' +
      info.map((w) =>
        '<div class="wg" data-widget="' + w.id + '" data-cfg="' + esc(JSON.stringify(w.cfg || {})) + '">' +
        '<div class="wg-head"><span class="t">' + esc(w.title) + '</span><span class="tag">Instrument</span></div>' +
        '<div class="wg-body"></div>' +
        '<div class="wg-desc">' + w.desc + "</div>" +
        '<div class="wg-foot">Used in <a href="#/' + w.mod + "/" + w.les + '">' + esc(w.where) + " →</a></div></div>"
      ).join("") + "</div>";
    if (KC.mountAll) KC.mountAll($("#reader"));
    $("#rail").innerHTML = '<h4 class="rail-h">Index</h4><div class="rail-card">' + info.map((w) => "<div class=\"mini\"><span>" + esc(w.title) + "</span></div>").join("") + "</div>";
    renderTree();
    window.scrollTo(0, 0);
  }

  /* -------------------------------------------------------------- progress */
  function renderProgress() {
    KC.current = { mod: { id: "progress", title: "Progress", n: 0, lessons: [] }, les: { id: "progress", title: "Progress", blocks: [] } };
    const total = KC.totalLessons();
    const done = KC.modules.reduce((n, m) => n + m.lessons.filter((l) => KC.done.has(m.id + "/" + l.id)).length, 0);
    $("#reader").innerHTML =
      '<div class="lesson-head"><div class="eyebrow">Local, private, yours</div><h1>Progress</h1>' +
      '<p class="sub">' + done + " of " + total + " lessons marked complete. Stored in this browser only.</p></div>" +
      '<div class="prose wide">' +
      KC.modules.map((m) => {
        const d = m.lessons.filter((l) => KC.done.has(m.id + "/" + l.id)).length;
        return '<h2>' + m.n + ". " + esc(m.title) + ' <span class="small">' + d + "/" + m.lessons.length + "</span></h2>" +
          '<div class="tbl-wrap"><table class="tbl"><tbody>' +
          m.lessons.map((l, i) =>
            '<tr><td style="width:34px" class="mono">' + String(i + 1).padStart(2, "0") + "</td>" +
            '<td><a href="#/' + m.id + "/" + l.id + '">' + esc(l.title) + "</a></td>" +
            '<td class="dim">' + (l.minutes || 20) + " min</td>" +
            '<td class="r"><button class="btn sm ' + (KC.done.has(m.id + "/" + l.id) ? "solid" : "") + '" data-t="' + m.id + "/" + l.id + '">' +
            (KC.done.has(m.id + "/" + l.id) ? "Done" : "Mark") + "</button></td></tr>"
          ).join("") + "</tbody></table></div>";
      }).join("") + "</div>";
    $$("[data-t]").forEach((b) => b.addEventListener("click", () => { KC.toggleDone(b.dataset.t); renderProgress(); }));
    $("#rail").innerHTML = "";
    renderTree();
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------ code view */
  function renderCode() {
    KC.current = { mod: { id: "code", title: "Code", n: 0, lessons: [] }, les: { id: "code", title: "Code", blocks: [] } };
    const rows = [];
    KC.modules.forEach((m) => m.lessons.forEach((l) => {
      const lines = l.blocks.filter((b) => b.t === "code").reduce((n, b) => n + b.lines.length, 0);
      const notes = l.blocks.filter((b) => b.t === "code").reduce((n, b) => n + b.lines.filter((x) => Array.isArray(x) && x[1]).length, 0);
      rows.push({ m, l, lines, notes });
    }));
    $("#reader").innerHTML =
      '<div class="lesson-head"><div class="eyebrow">Repository</div><h1>Browse the annotated source</h1>' +
      '<p class="sub">Every lesson is a file. The column on the right counts the lines that carry a load-bearing explanation.</p></div>' +
      '<div class="prose wide"><div class="tbl-wrap"><table class="filetbl"><thead><tr><th>Module / lesson</th><th>Focus</th><th class="r">Lines</th><th class="r">Annotated</th></tr></thead><tbody>' +
      KC.modules.map((m) => {
        return '<tr><td colspan="4" style="background:var(--surface);font-weight:600;font-size:12px;letter-spacing:.04em">' +
          '<span class="mono" style="color:var(--faint)">' + String(m.n).padStart(2, "0") + "/</span> " + esc(m.title) + ' <span style="color:var(--faint);font-weight:400">— ' + esc(m.repo || "") + "</span></td></tr>" +
          rows.filter((r) => r.m.id === m.id).map((r) =>
            '<tr><td><a class="nm" href="#/' + m.id + "/" + r.l.id + '">' + esc(r.l.id) + '.py</a> <span class="dim" style="color:var(--faint)">' + esc(r.l.title) + "</span></td>" +
            '<td class="dim">' + esc(r.l.sub || "").slice(0, 70) + "</td>" +
            '<td class="r dim">' + r.lines + '</td><td class="r dim">' + r.notes + "</td></tr>"
          ).join("");
      }).join("") + "</tbody></table></div></div>";
    $("#rail").innerHTML = '<h4 class="rail-h">Repo</h4><div class="rail-card"><b>' + KC.totalLessons() + " files</b>" +
      "Six upstream repositories, read in dependency order. Excerpts are MIT-licensed; annotations are original.</div>";
    renderTree();
    window.scrollTo(0, 0);
  }

  /* ---------------------------------------------------------------- search */
  let INDEX = [];
  function buildIndex() {
    INDEX = [];
    KC.modules.forEach((m) => m.lessons.forEach((l) => {
      let text = (l.sub || "") + " ";
      l.blocks.forEach((b) => { text += stripTags(b.h || b.x || b.title || "") + " "; });
      INDEX.push({ m, l, title: l.title, sub: l.sub || "", text: text.slice(0, 900).toLowerCase() });
    }));
    (KC.glossary || []).forEach((g) => INDEX.push({ g, title: g.t, sub: stripTags(g.d).slice(0, 100), text: stripTags(g.d).toLowerCase() }));
  }

  function search(q) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    return INDEX.map((it) => {
      let score = 0;
      const t = it.title.toLowerCase();
      if (t === q) score += 100;
      if (t.startsWith(q)) score += 40;
      if (t.includes(q)) score += 25;
      if (it.sub.toLowerCase().includes(q)) score += 8;
      words.forEach((w) => { if (t.includes(w)) score += 6; if (it.text.includes(w)) score += 2; });
      return score > 0 ? { it, score } : null;
    }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 14);
  }

  function openSearch() {
    const m = $("#searchModal");
    if (!m) return;
    m.classList.add("open");
    document.body.style.overflow = "hidden";
    const inp = $("#searchInput");
    inp.value = "";
    inp.focus();
    $("#results").innerHTML = '<div style="padding:20px;color:var(--faint);font-size:12.5px">Type a lesson, a term, a function name…</div>';
    inp.oninput = () => {
      const res = search(inp.value);
      if (!inp.value.trim()) {
        $("#results").innerHTML = '<div style="padding:20px;color:var(--faint);font-size:12.5px">Try “autograd”, “batchnorm”, “cross-entropy”, “causal mask”, “memmap”.</div>';
        return;
      }
      $("#results").innerHTML = res.length
        ? res.map((r, i) => r.it.g
            ? '<a class="res' + (i === 0 ? " on" : "") + '" href="#/glossary"><div class="rt">' + esc(r.it.g.t) + ' <span class="rm">term</span></div><div class="rd">' + esc(r.it.sub) + "</div></a>"
            : '<a class="res' + (i === 0 ? " on" : "") + '" href="#/' + r.it.m.id + "/" + r.it.l.id + '"><div class="rt">' + esc(r.it.title) + ' <span class="rm">' + esc(r.it.m.title) + "</span></div><div class=\"rd\">" + esc(r.it.sub) + "</div></a>"
          ).join("")
        : '<div style="padding:20px;color:var(--faint);font-size:12.5px">Nothing matched. Try a shorter word.</div>';
      $$("#results .res").forEach((a) => a.addEventListener("click", closeSearch));
    };
    inp.onkeydown = (e) => {
      const items = $$("#results .res");
      if (!items.length) return;
      let cur = items.findIndex((x) => x.classList.contains("on"));
      if (e.key === "ArrowDown") { e.preventDefault(); items[cur]?.classList.remove("on"); items[Math.min(items.length - 1, cur + 1)].classList.add("on"); items[Math.min(items.length - 1, cur + 1)].scrollIntoView({ block: "nearest" }); }
      if (e.key === "ArrowUp") { e.preventDefault(); items[cur]?.classList.remove("on"); const n = Math.max(0, cur - 1); items[n].classList.add("on"); items[n].scrollIntoView({ block: "nearest" }); }
      if (e.key === "Enter") { e.preventDefault(); (items[cur] || items[0]).click(); }
    };
  }
  function closeSearch() {
    const m = $("#searchModal");
    if (m) m.classList.remove("open");
    document.body.style.overflow = "";
  }

  /* ---------------------------------------------------------------- router */
  function markNav() {
    const raw = location.hash.replace(/^#\/?/, "").split("/")[0];
    const special = raw === "visuals" || raw === "progress" || raw === "glossary" ? raw : "";
    $$(".masthead .nav a").forEach((a) => {
      const key = (a.getAttribute("href") || "").replace(/^#\/?/, "").split("/")[0];
      a.classList.toggle("on", key === special);
    });
  }

  function route() {
    markNav();
    const raw = location.hash.replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    if (!parts.length) return renderOverview();
    if (parts[0] === "glossary") return renderGlossary();
    if (parts[0] === "visuals") return renderVisuals();
    if (parts[0] === "progress") return renderProgress();
    if (parts[0] === "code") return renderCode();
    const mod = KC.moduleById(parts[0]);
    if (!mod) return renderOverview();
    const les = mod.lessons.find((l) => l.id === parts[1]);
    if (!les) {
      location.replace("#/" + mod.id + "/" + mod.lessons[0].id);
      return;
    }
    renderLesson(mod, les);
    renderTree();
    document.body.classList.toggle("in-lesson", true);
  }

  KC.moduleById = (id) => KC.modules.find((m) => m.id === id);
  KC.findLessonById = (id) => {
    const [m, l] = id.split("/");
    const mod = KC.moduleById(m);
    return mod ? mod.lessons.find((x) => x.id === l) : null;
  };

  /* ---------------------------------------------------------------- boot */
  function boot() {
    KC.modules.sort((a, b) => a.n - b.n);
    KC.modules.forEach((m) => m.lessons.forEach((l) => { l.id = l.id || l.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"); }));
    buildIndex();
    renderTree();
    paintProgress();

    window.addEventListener("hashchange", route);
    route();

    $("#themeBtn")?.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light"));
    $("#searchBtn")?.addEventListener("click", openSearch);
    $("#treeBtn")?.addEventListener("click", () => $("#tree")?.classList.toggle("open"));
    $$("#searchModal [data-close]").forEach((x) => x.addEventListener("click", closeSearch));
    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); }
      if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); }
      if (e.key === "Escape") { closeSearch(); closeModal(); }
    });
    // reading progress
    window.addEventListener("scroll", () => {
      const bar = $("#readBar");
      if (!bar) return;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.width = (h > 0 ? Math.min(100, (window.scrollY / h) * 100) : 0) + "%";
    }, { passive: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
