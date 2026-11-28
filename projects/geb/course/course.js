/* course.js — the deck engine for the four chapter lessons.
   No dependencies. Slides live in the DOM; this file navigates them,
   reveals derivations line by line, runs the six little machines, and
   remembers where you stopped in localStorage.

   Markup contract:
     <section class="slide">…</section>          one slide
     <li class="step">…</li>                     revealed one per Next
     <button data-quiz-ok="1">…</button>          a quiz option
     <div data-demo="miu|pq|tq|flip|modes|ground|stairs|grid"> … </div>
*/
(function () {
  "use strict";

  var body = document.body;
  var deck = body.getAttribute("data-deck");
  var slides = Array.prototype.slice.call(document.querySelectorAll(".slide"));

  /* ------------------------------------------------------------- hub */
  if (body.classList.contains("hub")) {
    var keys = ["ch1", "ch2", "ch3", "ch4"];
    var saved = {};
    keys.forEach(function (k) {
      try {
        saved[k] = {
          seen: Number(localStorage.getItem("fsc:" + k + ":seen") || -1),
          done: localStorage.getItem("fsc:" + k + ":done") === "1"
        };
      } catch (e) { saved[k] = { seen: -1, done: false }; }
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-card]"), function (card) {
      var k = card.getAttribute("data-card");
      var s = saved[k];
      if (!s) return;
      var dot = card.querySelector(".meta .dot");
      var word = card.querySelector("[data-status-word]");
      if (s.done) {
        if (dot) dot.classList.add("done");
        if (word) word.textContent = "Completed";
        var doneLink = card.querySelector(".go");
        if (doneLink) doneLink.textContent = "Review";
      } else if (s.seen >= 0) {
        if (word) word.textContent = "In progress · slide " + (s.seen + 1);
        var link = card.querySelector(".go");
        if (link) { link.setAttribute("href", k + ".html#s" + (s.seen + 1)); link.textContent = "Resume"; }
      }
    });
    var done = keys.filter(function (k) { return saved[k].done; }).length;
    Array.prototype.forEach.call(document.querySelectorAll("[data-course-done]"), function (el) {
      el.textContent = done;
    });
    var bar = document.querySelector("[data-course-bar]");
    if (bar) bar.style.width = (done / keys.length * 100) + "%";
    var last = null;
    keys.forEach(function (k) {
      if (saved[k].seen >= 0 && !saved[k].done) last = k;
    });
    var resume = document.querySelector("[data-resume]");
    if (resume && last) {
      resume.classList.add("show");
      var a = resume.querySelector("a");
      var roman = { ch1: "I", ch2: "II", ch3: "III", ch4: "IV" }[last];
      a.textContent = "Continue Chapter " + roman + " at slide " + (saved[last].seen + 1);
      a.setAttribute("href", last + ".html#s" + (saved[last].seen + 1));
    }
    return;
  }

  if (!slides.length) return;

  var progressEl = document.querySelector("[data-progress]");
  var countEl = document.querySelector("[data-count]");
  var totalEls = document.querySelectorAll("[data-total]");
  var prevBtn = document.querySelector("[data-prev]");
  var nextBtn = document.querySelector("[data-next]");
  var nextLabel = document.querySelector("[data-next-label]");
  var tickBox = document.querySelector(".ticks");
  var current = 0;
  var stepState = [];
  var maxSeen = -1;

  totalEls.forEach(function (el) { el.textContent = slides.length; });

  /* ---------------------------------------------------------- storage */
  function store(key, value) {
    try { localStorage.setItem("fsc:" + deck + ":" + key, String(value)); } catch (e) {}
    return value;
  }
  function load(key, fallback) {
    try {
      var v = localStorage.getItem("fsc:" + deck + ":" + key);
      return v === null ? fallback : Number(v);
    } catch (e) { return fallback; }
  }

  /* ------------------------------------------------------------ ticks */
  if (tickBox) {
    slides.forEach(function (s, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", "Slide " + (i + 1));
      b.addEventListener("click", function () { show(i); });
      tickBox.appendChild(b);
    });
  }
  var ticks = tickBox ? Array.prototype.slice.call(tickBox.children) : [];

  /* ------------------------------------------------------------ steps */
  function stepsOf(i) {
    return Array.prototype.slice.call(slides[i].querySelectorAll(".step"));
  }
  function setSteps(i, n) {
    var list = stepsOf(i);
    list.forEach(function (el, k) { el.classList.toggle("is-on", k < n); });
    stepState[i] = n;
  }
  function pendingSteps() {
    var list = stepsOf(current);
    var on = list.filter(function (el) { return el.classList.contains("is-on"); }).length;
    return list.length - on;
  }

  /* ------------------------------------------------------------- show */
  function show(i, opts) {
    opts = opts || {};
    if (i < 0 || i >= slides.length) return;
    var old = current;
    if (slides[old]) {
      slides[old].classList.remove("is-active");
      slides[old].classList.toggle("is-prev", i > old);
      slides[old].setAttribute("aria-hidden", "true");
      slides[old].scrollTop = 0;
    }
    current = i;
    var s = slides[i];
    s.classList.remove("is-prev");
    s.classList.add("is-active");
    s.removeAttribute("aria-hidden");
    s.scrollTop = 0;

    if (stepState[i] === undefined) {
      // A slide whose steps are the content starts closed; a slide whose
      // steps are optional detail starts open so nothing is hidden twice.
      stepState[i] = s.hasAttribute("data-steps-closed") ? 0 : stepsOf(i).length;
    }
    setSteps(i, stepState[i]);

    if (countEl) countEl.textContent = i + 1;
    if (progressEl) progressEl.style.width = ((i + 1) / slides.length * 100) + "%";
    ticks.forEach(function (t, k) {
      t.classList.toggle("is-on", k === i);
      t.classList.toggle("is-read", k < i);
      if (k === i) t.setAttribute("aria-current", "step");
      else t.removeAttribute("aria-current");
    });

    if (prevBtn) prevBtn.disabled = i === 0;
    if (nextBtn) nextBtn.disabled = i === slides.length - 1;
    updateNextLabel();

    if (i > maxSeen) { maxSeen = i; store("seen", maxSeen); }
    if (i === slides.length - 1) store("done", 1);

    if (!opts.silentHash) {
      try { history.replaceState(null, "", "#s" + (i + 1)); } catch (e) {}
    }
    activate(s);
  }

  function updateNextLabel() {
    if (!nextLabel) return;
    var left = pendingSteps();
    nextLabel.textContent = left > 0 ? "Reveal" : (current === slides.length - 1 ? "Done" : "Next");
    if (nextBtn) {
      nextBtn.classList.toggle("btn--primary", left === 0);
    }
  }

  function next() {
    if (pendingSteps() > 0) {
      setSteps(current, stepsOf(current).length - pendingSteps() + 1);
      updateNextLabel();
      return;
    }
    if (current < slides.length - 1) show(current + 1);
  }
  function prev() {
    var list = stepsOf(current);
    var on = list.filter(function (el) { return el.classList.contains("is-on"); }).length;
    if (on > 0) {
      setSteps(current, on - 1);
      updateNextLabel();
      return;
    }
    if (current > 0) show(current - 1);
  }

  if (nextBtn) nextBtn.addEventListener("click", next);
  if (prevBtn) prevBtn.addEventListener("click", prev);

  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = (e.target || {}).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
      e.preventDefault(); next();
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault(); prev();
    } else if (e.key === "Home") { e.preventDefault(); show(0); }
    else if (e.key === "End") { e.preventDefault(); show(slides.length - 1); }
  });

  /* swipe */
  var tx = null, ty = null;
  document.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 1) return;
    tx = e.touches[0].clientX; ty = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener("touchend", function (e) {
    if (tx === null) return;
    var dx = e.changedTouches[0].clientX - tx;
    var dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0) next(); else prev();
    }
    tx = null; ty = null;
  }, { passive: true });

  window.addEventListener("hashchange", function () {
    var m = /^#s(\d+)$/.exec(location.hash);
    if (m) {
      var i = Math.min(slides.length - 1, Math.max(0, parseInt(m[1], 10) - 1));
      if (i !== current) show(i, { silentHash: true });
    }
  });

  /* ------------------------------------------------------------ quiz */
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-quiz-ok]") : null;
    if (!b) return;
    var quiz = b.closest(".quiz");
    if (!quiz || quiz.dataset.answered === "1") return;
    var ok = b.getAttribute("data-quiz-ok") === "1";
    b.classList.add(ok ? "right" : "wrong");
    if (ok) quiz.dataset.answered = "1";
    Array.prototype.forEach.call(quiz.querySelectorAll(".opts button"), function (o) {
      if (o !== b && ok) o.disabled = true;
    });
  });

  /* ------------------------------------------------------------ demos */
  function fmt(s) { return s; }

  /* -- MIU machine ---------------------------------------------------- */
  function miuRules(s) {
    var out = [];
    if (/I$/.test(s)) out.push({ id: "I", label: "Rule I", note: "append U", to: s + "U" });
    if (/^M/.test(s)) out.push({ id: "II", label: "Rule II", note: "double after M", to: "M" + s.slice(1) + s.slice(1) });
    if (s.indexOf("III") >= 0) out.push({ id: "III", label: "Rule III", note: "III → U", to: s.replace("III", "U") });
    if (s.indexOf("UU") >= 0) out.push({ id: "IV", label: "Rule IV", note: "drop UU", to: s.replace("UU", "") });
    return out;
  }

  function initMiu(root) {
    var tape = root.querySelector(".tape");
    var readout = root.querySelector(".readout b");
    var movesEl = root.querySelector("[data-moves]");
    var btns = root.querySelectorAll("button[data-rule]");
    var reset = root.querySelector("[data-reset]");
    var state = "MI", moves = 0;

    function paint(animate) {
      var chars = state.split("");
      tape.textContent = "";
      chars.forEach(function (c, k) {
        var sp = document.createElement("span");
        sp.textContent = c;
        sp.className = c.toLowerCase();
        if (animate) sp.style.animationDelay = (k * 18) + "ms";
        tape.appendChild(sp);
      });
      var is = (state.match(/I/g) || []).length;
      readout.textContent = state + "  ·  I-count " + is + " ≡ " + (is % 3) + " mod 3";
      if (movesEl) movesEl.textContent = moves;
      var rules = miuRules(state);
      Array.prototype.forEach.call(btns, function (b) {
        var id = b.getAttribute("data-rule");
        b.disabled = !rules.some(function (r) { return r.id === id; });
      });
    }

    Array.prototype.forEach.call(btns, function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-rule");
        var r = miuRules(state).filter(function (x) { return x.id === id; })[0];
        if (!r) return;
        state = r.to; moves += 1; paint(true);
        root.classList.remove("pulse"); void root.offsetWidth; root.classList.add("pulse");
      });
    });
    if (reset) reset.addEventListener("click", function () { state = "MI"; moves = 0; paint(true); });
    paint(false);
  }

  /* -- pq criterion --------------------------------------------------- */
  function initPq(root) {
    // The sliders are inputs too, so pick the text field explicitly.
    var input = root.querySelector("input:not([type=range])");
    var out = root.querySelector(".verdict");
    var examples = root.querySelectorAll("[data-example]");
    var xr = root.querySelector("[data-pq-x]");
    var yr = root.querySelector("[data-pq-y]");
    var xv = root.querySelector("[data-pq-xv]");
    var yv = root.querySelector("[data-pq-yv]");
    function dashes(n) { return new Array(n + 1).join("-"); }
    function fromSliders() {
      if (!xr || !yr) return;
      var x = +xr.value, y = +yr.value;
      input.value = dashes(x) + "p" + dashes(y) + "q" + dashes(x + y);
      if (xv) xv.textContent = x;
      if (yv) yv.textContent = y;
      check();
    }
    function check() {
      var s = (input.value || "").replace(/\s+/g, "");
      var m = /^(-*)p(-*)q(-*)$/.exec(s);
      out.className = "verdict show";
      if (!m) {
        out.classList.add("no");
        out.innerHTML = "<b>Not well formed.</b> A pq-string is hyphens, one <code>p</code>, hyphens, one <code>q</code>, hyphens — in that order, with no other symbols.";
        return;
      }
      var x = m[1].length, y = m[2].length, z = m[3].length;
      var ok = x + y === z;
      // Keep the sliders in step when the typed string is short enough for
      // them; a longer string would silently clamp and lie about what is shown.
      if (xr && x <= 6 && y <= 6) {
        xr.value = x; yr.value = y;
        if (xv) xv.textContent = x;
        if (yv) yv.textContent = y;
      }
      out.classList.add(ok ? "yes" : "no");
      out.innerHTML = (ok
        ? "<b>A theorem.</b> It can be derived by the rule."
        : "<b>Not a theorem.</b> No derivation reaches it.") +
        '<div class="counts">' + x + " + " + y + " = " + (x + y) +
        " &nbsp;·&nbsp; the run after q is " + z +
        (ok ? " — equal." : " — not equal.") + "</div>";
    }
    input.addEventListener("input", check);
    if (xr) xr.addEventListener("input", fromSliders);
    if (yr) yr.addEventListener("input", fromSliders);
    Array.prototype.forEach.call(examples, function (b) {
      b.addEventListener("click", function () { input.value = b.getAttribute("data-example"); check(); });
    });
    if (input.value) check();
  }

  /* -- tq builder ----------------------------------------------------- */
  function initTq(root) {
    var out = root.querySelector("[data-tq-string]");
    var meta = root.querySelector("[data-tq-meta]");
    var addY = root.querySelector("[data-tq-add]");
    var addX = root.querySelector("[data-tq-x]");
    var reset = root.querySelector("[data-tq-reset]");
    var x = 2, y = 1;
    var dashes = function (n) { return new Array(n + 1).join("-"); };
    function paint() {
      var s = dashes(x) + "t" + dashes(y) + "q" + dashes(x * y);
      out.textContent = s;
      meta.innerHTML = "x = <b>" + x + "</b> &nbsp; y = <b>" + y + "</b> &nbsp; z = <b>" +
        (x * y) + "</b><br>" + x + " × " + y + " = " + (x * y) +
        " &nbsp;·&nbsp; middle run " + y + " &nbsp;·&nbsp; right run " + (x * y);
    }
    if (addY) addY.addEventListener("click", function () { if (y < 9) { y += 1; paint(); } });
    if (addX) addX.addEventListener("click", function () { if (x < 9) { x += 1; paint(); } });
    if (reset) reset.addEventListener("click", function () { x = 2; y = 1; paint(); });
    paint();
  }

  /* -- generation levels ---------------------------------------------- */
  function initLevels(root) {
    var SIZES = [1, 2, 3, 5, 14, 44, 213, 1448, 14155, 194220];
    var CUM = [1, 3, 6, 11, 25, 69, 282, 1730, 15885, 210105];
    var range = root.querySelector("input[type=range]");
    var bars = root.querySelector("[data-bars]");
    var level = root.querySelector("[data-level]");
    var size = root.querySelector("[data-size]");
    var cum = root.querySelector("[data-cum]");
    if (!range || !bars) return;
    SIZES.forEach(function (n, i) {
      var b = document.createElement("i");
      b.style.setProperty("--h", Math.max(6, Math.round(88 * Math.sqrt(n / SIZES[9]))) + "%");
      b.title = "level " + i + ": " + n.toLocaleString("en-US") + " strings";
      bars.appendChild(b);
    });
    function paint() {
      var i = +range.value;
      Array.prototype.forEach.call(bars.children, function (b, k) {
        b.classList.toggle("is-on", k <= i);
      });
      level.textContent = i;
      size.textContent = SIZES[i].toLocaleString("en-US");
      cum.textContent = CUM[i].toLocaleString("en-US");
    }
    range.addEventListener("input", paint);
    paint();
  }

  /* -- C-theorem survey ----------------------------------------------- */
  function initSurvey(root) {
    var range = root.querySelector("input[type=range]");
    var grid = root.querySelector("[data-survey-grid]");
    var cEl = root.querySelector("[data-survey-c]");
    var pEl = root.querySelector("[data-survey-p]");
    var gEl = root.querySelector("[data-survey-gap]");
    var boundEl = root.parentElement.querySelector("[data-survey-bound]");
    var ground = root.querySelector("[data-ground-toggle]");
    if (!range || !grid) return;

    function prime(n) {
      if (n < 2) return false;
      for (var d = 2; d * d <= n; d++) if (n % d === 0) return false;
      return true;
    }
    // A composite is reachable when some factorisation x*y=z fits inside the
    // engine's 40-hyphen cap. That is why 26 is absent while 27 is present.
    function reachable(z) {
      for (var a = 2; a * a <= z; a++) {
        if (z % a === 0) {
          var b = z / a;
          if (a + b + z <= 40) return true;
        }
      }
      return false;
    }
    function paint() {
      var bound = +range.value;
      var c = 0, p = 0, gap = 0;
      grid.innerHTML = "";
      for (var n = 2; n <= bound; n++) {
        var cell = document.createElement("div");
        cell.className = "n";
        cell.textContent = n;
        if (prime(n)) { cell.classList.add("prime"); p += 1; }
        else if (reachable(n)) { cell.classList.add("c", "late"); c += 1; }
        else { cell.classList.add("ghost"); gap += 1; }
        grid.appendChild(cell);
      }
      if (cEl) cEl.textContent = c;
      if (pEl) pEl.textContent = p;
      if (gEl) gEl.textContent = gap;
      if (boundEl) boundEl.textContent = bound;
    }
    range.addEventListener("input", paint);
    if (ground) ground.addEventListener("click", function () {
      root.classList.toggle("ground-on");
      ground.textContent = root.classList.contains("ground-on") ? "Show the figure" : "Show the ground";
    });
    paint();
  }

  function initHoles(root) {
    var btn = root.querySelector("[data-holes]");
    var grid = root.querySelector("[data-holes-grid]");
    if (!btn || !grid) return;
    btn.addEventListener("click", function () {
      root.classList.toggle("ground-on");
      btn.textContent = root.classList.contains("ground-on") ? "Show the composites" : "Show the holes";
    });
  }

  /* -- flip, modes, ground, stairs, grid ------------------------------ */
  function initFlip(root) {
    var btn = root.querySelector("[data-flip]");
    var card = root.querySelector(".flip");
    if (!btn || !card) return;
    btn.addEventListener("click", function () {
      card.classList.toggle("is-flipped");
      btn.textContent = card.classList.contains("is-flipped") ? "Read it the first way" : "Read it the other way";
    });
  }

  function initSwap(root) {
    var btn = root.querySelector("[data-swap]");
    var svg = root.querySelector(".tess");
    if (!btn || !svg) return;
    btn.addEventListener("click", function () {
      svg.classList.toggle("is-swapped");
      btn.textContent = svg.classList.contains("is-swapped") ? "Put the ink back" : "Swap the ink";
    });
  }

  function initModes(root) {
    var btns = root.querySelectorAll("[data-mode]");
    var reading = root.querySelector(".mode-read .reading");
    var sub = root.querySelector(".mode-read .sub");
    Array.prototype.forEach.call(btns, function (b) {
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(btns, function (o) { o.classList.toggle("is-on", o === b); });
        var m = b.getAttribute("data-mode");
        reading.textContent = b.getAttribute("data-reading");
        sub.textContent = b.getAttribute("data-sub") || "";
        reading.classList.remove("flash"); void reading.offsetWidth; reading.classList.add("flash");
        root.setAttribute("data-active-mode", m);
      });
    });
  }

  function initGround(root) {
    var stage = root.querySelector(".ground-stage");
    var caption = root.querySelector(".ground-caption");
    var btn = root.querySelector("[data-ground]");
    var a = caption ? caption.getAttribute("data-a") : "";
    var b = caption ? caption.getAttribute("data-b") : "";
    if (!stage || !btn) return;
    btn.addEventListener("click", function () {
      stage.classList.toggle("is-flipped");
      if (caption) caption.textContent = stage.classList.contains("is-flipped") ? b : a;
    });
  }

  function initStairs(root) {
    var bars = Array.prototype.slice.call(root.querySelectorAll(".stairs .st"));
    var btn = root.querySelector("[data-climb]");
    var reset = root.querySelector("[data-climb-reset]");
    // The first bar is the axiom (y = 1), not an application of the rule;
    // the nine clicks that follow are the nine moves the slide counts.
    var i = Math.min(1, bars.length);
    if (bars[0]) bars[0].classList.add("is-on");
    function reveal() {
      if (i < bars.length) { bars[i].classList.add("is-on"); i += 1; }
      if (btn) btn.disabled = i >= bars.length;
    }
    if (btn) btn.addEventListener("click", reveal);
    if (reset) reset.addEventListener("click", function () {
      bars.forEach(function (b) { b.classList.remove("is-on"); });
      if (bars[0]) bars[0].classList.add("is-on");
      i = Math.min(1, bars.length); if (btn) btn.disabled = false;
    });
  }

  function initGrid(root) {
    var cells = Array.prototype.slice.call(root.querySelectorAll(".gridnums .n.c"));
    var btn = root.querySelector("[data-grid]");
    var label = root.querySelector("[data-grid-label]");
    var shown = false;
    function fill() {
      if (shown) return;
      shown = true;
      cells.forEach(function (c, k) {
        setTimeout(function () { c.classList.add("late"); }, 90 + k * 55);
      });
      if (label) label.textContent = "C-theorems to 28";
    }
    if (btn) btn.addEventListener("click", function () {
      if (shown) {
        cells.forEach(function (c) { c.classList.remove("late"); });
        shown = false;
        if (label) label.textContent = "Show the C-theorems";
      } else fill();
    });
    root._fillGrid = fill;
  }

  /* ------------------------------------------------- activate per slide */
  function activate(slide) {
    // prime grid draws itself the first time its slide is reached
    var grid = slide.querySelector('[data-demo="grid"]');
    if (grid && grid._fillGrid) setTimeout(grid._fillGrid, 500);
  }

  /* ------------------------------------------------------------ boot */
  Array.prototype.forEach.call(document.querySelectorAll("[data-demo]"), function (root) {
    var kind = root.getAttribute("data-demo");
    try {
      if (kind === "miu") initMiu(root);
      else if (kind === "pq") initPq(root);
      else if (kind === "tq") initTq(root);
      else if (kind === "flip") initFlip(root);
      else if (kind === "modes") initModes(root);
      else if (kind === "ground") initGround(root);
      else if (kind === "stairs") initStairs(root);
      else if (kind === "grid") initGrid(root);
      else if (kind === "levels") initLevels(root);
      else if (kind === "survey") initSurvey(root);
      else if (kind === "holes") initHoles(root);
      else if (kind === "swap") initSwap(root);
    } catch (err) {
      if (window.console) console.error("demo " + kind + " failed", err);
    }
  });

  maxSeen = load("seen", -1);
  var start = 0;
  var m = /^#s(\d+)$/.exec(location.hash);
  if (m) start = Math.min(slides.length - 1, Math.max(0, parseInt(m[1], 10) - 1));
  slides.forEach(function (s, k) {
    if (k !== start) s.setAttribute("aria-hidden", "true");
  });
  show(start, { silentHash: true });
})();
