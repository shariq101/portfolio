/* ============================================================
   site.js — navigation, reading progress, and small chart helpers.
   No dependencies. Everything degrades to readable HTML.
   ============================================================ */

(function () {
  "use strict";

  /* ---------- navigation ---------- */
  var body = document.body;
  var pageId = body.getAttribute("data-page");

  function buildTopbar() {
    var bar = document.querySelector(".topbar-in");
    if (!bar) return;
    var hasNav = bar.querySelector(".topnav");
    if (!hasNav) {
      var nav = document.createElement("nav");
      nav.className = "topnav";
      [["index.html", "Overview"], ["syllabus.html", "Syllabus"], ["paper-framing.html", "The Paper"],
       ["demo.html", "Demo"], ["labs.html", "Labs"], ["problems.html", "Problems"],
       ["glossary.html", "Glossary"], ["references.html", "References"]].forEach(function (p) {
        var a = document.createElement("a");
        a.href = p[0];
        a.textContent = p[1];
        nav.appendChild(a);
      });
      bar.appendChild(nav);
    }
    var tog = document.createElement("button");
    tog.className = "navtoggle";
    tog.type = "button";
    tog.textContent = "Menu";
    tog.setAttribute("aria-label", "Toggle course navigation");
    tog.addEventListener("click", function () {
      document.querySelector(".rail").classList.toggle("open");
    });
    bar.appendChild(tog);
  }

  function buildRail() {
    var rail = document.querySelector(".rail");
    if (!rail || typeof HZ === "undefined") return;
    var groups = [];
    var byGroup = {};
    HZ.pages.forEach(function (p) {
      if (!byGroup[p.g]) { byGroup[p.g] = []; groups.push(p.g); }
      byGroup[p.g].push(p);
    });
    groups.forEach(function (g) {
      var wrap = document.createElement("div");
      wrap.className = "rail-group";
      var h = document.createElement("p");
      h.className = "rail-h";
      h.textContent = g;
      wrap.appendChild(h);
      byGroup[g].forEach(function (p) {
        var a = document.createElement("a");
        a.href = p.href;
        if (p.n) {
          var s = document.createElement("span");
          s.className = "n";
          s.textContent = p.n;
          a.appendChild(s);
        }
        a.appendChild(document.createTextNode(p.t));
        if (p.id === pageId) a.setAttribute("aria-current", "page");
        wrap.appendChild(a);
      });
      rail.appendChild(wrap);
    });
  }

  function buildNextPrev() {
    var host = document.querySelector(".nextprev");
    if (!host || typeof HZ === "undefined") return;
    var i = HZ.pages.findIndex(function (p) { return p.id === pageId; });
    if (i < 0) return;
    var prev = HZ.pages[i - 1], next = HZ.pages[i + 1];
    host.innerHTML = "";
    if (prev) {
      host.innerHTML += '<a href="' + prev.href + '"><span>← Previous</span>' + prev.t + "</a>";
    } else { host.innerHTML += "<span></span>"; }
    if (next) {
      host.innerHTML += '<a href="' + next.href + '" style="text-align:right"><span>Next →</span>' + next.t + "</a>";
    }
  }

  /* ---------- reading progress ---------- */
  function progress() {
    var el = document.getElementById("progress");
    if (!el) return;
    function upd() {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      el.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
    }
    window.addEventListener("scroll", upd, { passive: true });
    window.addEventListener("resize", upd);
    upd();
  }

  /* ---------- reveal ---------- */
  function reveal() {
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.style.opacity = 1; e.target.style.transform = "none"; io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach(function (n) {
      n.style.opacity = 0;
      n.style.transform = "translateY(10px)";
      n.style.transition = "opacity .5s ease, transform .5s ease";
      io.observe(n);
    });
  }

  /* ---------- helpers ---------- */
  var H = (window.HZHelpers = {});

  H.el = function (tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  };

  /* Horizontal bars. rows: {label, value, color, dim, mark} */
  H.bars = function (host, rows, opts) {
    opts = opts || {};
    var max = opts.max || Math.max.apply(null, rows.map(function (r) { return r.value; })) * 1.02;
    var min = opts.min || 0;
    var wrap = H.el("div", "bars");
    rows.forEach(function (r) {
      var row = H.el("div", "bar-row");
      var lab = H.el("div", "bl", r.label);
      var track = H.el("div", "bar-track");
      var fill = H.el("div", "bar-fill" + (r.dim ? " dim" : ""));
      fill.style.background = r.color || "var(--teal)";
      var pct = ((r.value - min) / (max - min)) * 100;
      fill.style.width = Math.max(0.6, pct) + "%";
      track.appendChild(fill);
      if (r.mark != null) {
        var m = H.el("div", "bar-mark");
        m.style.left = (((r.mark - min) / (max - min)) * 100) + "%";
        track.appendChild(m);
      }
      var val = H.el("div", "bv", (opts.fmt ? opts.fmt(r.value) : r.value.toFixed(1)));
      row.appendChild(lab); row.appendChild(track); row.appendChild(val);
      wrap.appendChild(row);
    });
    host.innerHTML = "";
    host.appendChild(wrap);
    if (opts.legend && opts.legend.length) {
      var lg = H.el("div", "legend");
      opts.legend.forEach(function (l) {
        var s = H.el("span");
        var i = H.el("i");
        i.style.background = l.color;
        s.appendChild(i);
        s.appendChild(document.createTextNode(l.text));
        lg.appendChild(s);
      });
      host.appendChild(lg);
    }
    return wrap;
  };

  /* Simple animated number */
  H.count = function (node, to, dur, fmt) {
    var start = performance.now();
    var from = 0;
    function tick(t) {
      var p = Math.min(1, (t - start) / (dur || 700));
      var e = 1 - Math.pow(1 - p, 3);
      node.textContent = fmt ? fmt(from + (to - from) * e) : (from + (to - from) * e).toFixed(1);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  };

  /* ---------- boot ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    buildTopbar();
    buildRail();
    buildNextPrev();
    progress();
    reveal();
    document.querySelectorAll("[data-count]").forEach(function (n) {
      n.textContent = "0";
      H.count(n, parseFloat(n.getAttribute("data-count")), 900,
        function (v) { return v.toFixed(n.getAttribute("data-decimals") ? +n.getAttribute("data-decimals") : 1); });
    });
  });
})();
