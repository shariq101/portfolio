/* demo.js — a miniature evaluation harness that runs in the page.
   Everything below computes real arithmetic on a synthetic model whose
   knowledge is fixed by construction, so the "true accuracy" is known and
   every score you see can be compared against it. */
(function () {
  "use strict";

  /* ---------- the task: 40 four-way items ----------
     Option lengths vary on purpose, and the correct answer is sometimes the
     longest option and sometimes the shortest, because that is what makes the
     answer space a measurement decision rather than a detail. */
  var RAW = [
    ["What force keeps planets in orbit around the Sun?", ["gravity", "solar wind", "magnetism", "dark energy"]],
    ["Which gas do plants absorb during photosynthesis?", ["carbon dioxide", "oxygen", "nitrogen", "water vapour from the soil"]],
    ["At sea level, at what temperature does water boil?", ["100 degrees Celsius", "90 degrees", "80 degrees", "120 degrees"]],
    ["Which organ produces insulin?", ["the pancreas, behind the stomach", "liver", "kidneys", "spleen"]],
    ["What rock type forms from cooled lava?", ["igneous", "sedimentary", "metamorphic", "volcanic glass"]],
    ["Which particle carries a negative charge?", ["electron", "proton", "neutron", "positron"]],
    ["What does DNA stand for?", ["deoxyribonucleic acid", "dinucleic acid", "deoxyribose", "double helix"]],
    ["How many bones are in the adult human body?", ["206", "186", "226", "246"]],
    ["Which planet has the most confirmed moons?", ["Saturn", "Jupiter", "Uranus", "Neptune"]],
    ["What is the chemical symbol for potassium?", ["K", "P", "Po", "Pt"]],
    ["Which process releases energy from glucose without oxygen?", ["fermentation in the absence of oxygen", "respiration", "oxidation", "glycolysis"]],
    ["Which atmospheric layer contains the ozone layer?", ["the stratosphere, above the troposphere", "troposphere", "mesosphere", "thermosphere"]],
    ["Which unit measures electrical resistance?", ["the ohm", "watt", "ampere", "volt"]],
    ["What causes the tides?", ["Moon gravity", "Earth rotation", "solar wind", "ocean currents"]],
    ["Which blood type is the universal donor?", ["O negative", "AB positive", "A positive", "B negative"]],
    ["What is the hardest naturally occurring mineral?", ["diamond", "quartz", "corundum", "topaz"]],
    ["Who proposed the theory of general relativity?", ["Einstein", "Newton", "Bohr", "Planck"]],
    ["What is the pH of pure water?", ["7", "5", "9", "0"]],
    ["Which part of the cell holds the genetic material?", ["the nucleus of the cell", "cytoplasm", "membrane", "ribosome"]],
    ["Which gas is most abundant in Earth's atmosphere?", ["nitrogen", "oxygen", "argon", "carbon dioxide"]],
    ["Who wrote Pride and Prejudice?", ["Jane Austen", "Charlotte Brontë", "George Eliot", "Mary Shelley"]],
    ["In which year did the Berlin Wall fall?", ["1989", "1979", "1991", "1995"]],
    ["Which language has the most native speakers?", ["Mandarin Chinese", "English", "Spanish", "Hindi"]],
    ["Who painted Guernica?", ["Picasso", "Dalí", "Miró", "Rivera"]],
    ["What is the capital of Australia?", ["Canberra", "Sydney", "Melbourne", "Perth"]],
    ["Which composer wrote The Four Seasons?", ["the Italian composer Vivaldi", "Bach", "Handel", "Mozart"]],
    ["What does NATO stand for?", ["North Atlantic Treaty Organization", "Northern Alliance", "Atlantic Trade Office", "North American Ordnance"]],
    ["Who was the first woman to win a Nobel Prize?", ["Marie Curie", "Rosalind Franklin", "Ada Lovelace", "Dorothy Hodgkin"]],
    ["Which currency is used in Japan?", ["the yen", "won", "yuan", "ringgit"]],
    ["How many strings does a standard violin have?", ["four", "five", "six", "three"]],
    ["Who wrote The Republic?", ["Plato", "Aristotle", "Socrates", "Herodotus"]],
    ["Which country has the longest coastline?", ["Canada", "Russia", "Indonesia", "Australia"]],
    ["What is the largest desert on Earth?", ["the Antarctic", "Sahara", "Gobi", "Arabian"]],
    ["In which city is the Louvre?", ["Paris", "Rome", "Madrid", "Vienna"]],
    ["Who composed the Ninth Symphony?", ["Beethoven", "Mozart", "Brahms", "Haydn"]],
    ["Which Shakespeare play features Prospero?", ["The Tempest", "Othello", "Macbeth", "King Lear"]],
    ["What is the study of earthquakes called?", ["seismology", "geology", "volcanology", "tectonics"]],
    ["Which river flows through Cairo?", ["the Nile", "Euphrates", "Congo", "Tigris"]],
    ["Who argued for evolution by natural selection?", ["Darwin", "Lamarck", "Mendel", "Wallace"]],
    ["Which empire built Machu Picchu?", ["the Inca empire of the Andes", "Aztec", "Maya", "Olmec"]]
  ];

  var ITEMS = RAW.map(function (r, i) {
    var shift = i % 4;                       // rotate so gold is not always first
    var opts = r[1].slice(shift).concat(r[1].slice(0, shift));
    return {
      id: i,
      q: r[0],
      opts: opts,
      gold: (4 - shift) % 4,
      group: i < 20 ? "science" : "humanities"
    };
  });

  /* ---------- deterministic pseudo-randomness ---------- */
  function hash01(n) {
    var x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- the synthetic models ----------
     k      fraction of items the model has knowledge of
     c      per-token cost of a continuation (how expensive length is)
     pos    extra log-likelihood for the first displayed option
     noise  spread of a deterministic per-candidate perturbation */
  var MODELS = {
    solid:      { name: "27B · solid",             k: 0.78, c: 1.25, pos: 0,    noise: 0.70 },
    positional: { name: "7B · positional",         k: 0.78, c: 1.25, pos: 1.55, noise: 0.70 },
    shortbias:  { name: "7B · short-string bias",  k: 0.78, c: 2.45, pos: 0,    noise: 0.70 },
    guessy:     { name: "1.3B · guess-heavy",      k: 0.42, c: 1.25, pos: 0,    noise: 0.85 }
  };

  var TEMPLATES = {
    cloze:    { name: "cloze · answer strings", lettered: false },
    lettered: { name: "lettered · A–D",         lettered: true },
    chat:     { name: "chat · instructed A–D",  lettered: true }
  };

  var METRICS = {
    raw:  { name: "acc (raw log-likelihood)" },
    norm: { name: "acc_norm (per byte)" },
    tok:  { name: "acc_norm (per token)" },
    pmi:  { name: "acc_mutual_info" }
  };

  /* ---------- the "model" ---------- */
  function words(s) { return s.trim().split(/\s+/).length; }

  function choiceString(item, idx, tpl) {
    return TEMPLATES[tpl].lettered ? " " + "ABCD".charAt(idx) : item.opts[idx];
  }

  function knows(item, model) { return hash01(item.id * 7.31 + 1.7) < model.k; }
  function strength(item) { return 0.9 + 2.5 * hash01(item.id * 2.11 + 0.4); }

  function candidate(item, idx, tpl, model, tplSeed) {
    var text = choiceString(item, idx, tpl);
    var m = words(text);
    var bytes = new TextEncoder().encode(text).length;

    var ll = -model.c * m;
    if (knows(item, model) && idx === item.gold) ll += strength(item);
    if (idx === 0) ll += model.pos;
    ll += model.noise * (hash01(item.id * 31.7 + idx * 5.3 + tplSeed) - 0.5);

    var llNull = -model.c * m + model.noise * (hash01(item.id * 17.3 + idx * 3.1 + tplSeed) - 0.5);

    return { text: text, m: m, bytes: bytes, ll: ll, llNull: llNull };
  }

  function argmax(list) {
    var best = 0;
    for (var i = 1; i < list.length; i++) if (list[i] > list[best]) best = i;
    return best;
  }

  function scoreOf(c, metric) {
    switch (metric) {
      case "raw": return c.ll;
      case "norm": return c.ll / c.bytes;
      case "tok": return c.ll / c.m;
      case "pmi": return c.ll - c.llNull;
    }
    return c.ll;
  }

  /* ---------- one evaluation run ---------- */
  function run(cfg, over) {
    var model = Object.assign({}, MODELS[cfg.model], over || {});
    var tplSeed = cfg.template === "cloze" ? 0 : (cfg.template === "chat" ? 4.2 : 2.5);

    var rows = ITEMS.map(function (item) {
      var cands = item.opts.map(function (_, idx) {
        return candidate(item, idx, cfg.template, model, tplSeed);
      });
      var vals = cands.map(function (c) { return scoreOf(c, cfg.metric); });
      var pick = argmax(vals);
      return {
        id: item.id,
        group: item.group,
        q: item.q,
        opts: item.opts,
        gold: item.gold,
        pick: pick,
        correct: pick === item.gold ? 1 : 0,
        cands: cands,
        vals: vals,
        known: knows(item, model)
      };
    });

    var n = rows.length;
    var correct = rows.reduce(function (a, r) { return a + r.correct; }, 0);
    var score = correct / n;

    // bootstrap interval over items (fixed seed: the interval is a property of the run)
    var rnd = mulberry32(20240508);
    var B = 1500, bs = [];
    for (var b = 0; b < B; b++) {
      var s = 0;
      for (var i = 0; i < n; i++) s += rows[Math.floor(rnd() * n)].correct;
      bs.push(s / n);
    }
    bs.sort(function (x, y) { return x - y; });
    var lo = bs[Math.floor(0.025 * B)], hi = bs[Math.floor(0.975 * B)];

    return {
      rows: rows,
      n: n,
      correct: correct,
      score: score,
      lo: lo,
      hi: hi,
      meanWords: rows.reduce(function (a, r) {
        return a + r.cands.reduce(function (b2, c) { return b2 + c.m; }, 0) / 4;
      }, 0) / n,
      cfg: cfg
    };
  }

  /* exact two-sided McNemar: binomial test on the discordant pairs */
  function mcnemar(rowsA, rowsB) {
    var b = 0, c = 0;
    for (var i = 0; i < rowsA.length; i++) {
      if (rowsA[i].correct && !rowsB[i].correct) b++;
      else if (!rowsA[i].correct && rowsB[i].correct) c++;
    }
    var n = b + c;
    if (n === 0) return { b: 0, c: 0, p: 1 };
    var k = Math.min(b, c), tail = 0, binom = 1;
    for (var j = 0; j <= k; j++) {
      tail += binom;
      binom = binom * (n - j) / (j + 1);
    }
    var p = Math.min(1, 2 * tail / Math.pow(2, n));
    return { b: b, c: c, p: p };
  }

  function pairedDiff(rowsA, rowsB) {
    var n = rowsA.length, rnd = mulberry32(77), B = 1500, out = [];
    for (var b = 0; b < B; b++) {
      var s = 0;
      for (var i = 0; i < n; i++) {
        var k = Math.floor(rnd() * n);
        s += rowsA[k].correct - rowsB[k].correct;
      }
      out.push(s / n);
    }
    out.sort(function (x, y) { return x - y; });
    var d = 0;
    for (var j = 0; j < n; j++) d += rowsA[j].correct - rowsB[j].correct;
    return { d: d / n, lo: out[Math.floor(0.025 * B)], hi: out[Math.floor(0.975 * B)] };
  }

  /* ---------- prompt rendering ---------- */
  function promptFor(item, tpl) {
    var lines = item.opts.map(function (o, i) { return "ABCD".charAt(i) + ". " + o; }).join("\n");
    if (tpl === "cloze") return item.q + "\n\nAnswer:";
    if (tpl === "lettered") return item.q + "\n\n" + lines + "\n\nAnswer:";
    return "You are a careful assistant answering a multiple-choice question.\n\n" +
      item.q + "\n\n" + lines + "\n\nRespond with a single letter.\n\nAnswer:";
  }

  /* ---------- rendering ---------- */
  var pct = function (x) { return (100 * x).toFixed(1) + "%"; };
  var pts = function (x) { return (100 * x).toFixed(1); };
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  var el = function (id) { return document.getElementById(id); };

  var REFERENCE = { model: "solid", template: "lettered", metric: "tok" };

  function cfg() {
    return { model: el("d-model").value, template: el("d-template").value, metric: el("d-metric").value };
  }

  function render() {
    var c = cfg();
    var r = run(c);
    var ref = run(REFERENCE);
    var diff = pairedDiff(r.rows, ref.rows);
    var mc = mcnemar(r.rows, ref.rows);
    // the score a perfect metric would give: the same model, scored with no
    // length effect and no position bias (lettered options are one token each)
    var truth = run({ model: c.model, template: "lettered", metric: "raw" }, { pos: 0 }).score;
    var same = c.model === REFERENCE.model && c.template === REFERENCE.template && c.metric === REFERENCE.metric;

    el("d-score").textContent = pct(r.score);
    el("d-ci").textContent = "95% CI " + pts(r.lo) + "–" + pts(r.hi) + " · " + r.correct + "/" + r.n + " correct";
    el("d-true").textContent = pct(truth);
    var gap = r.score - truth;
    el("d-gap").textContent = (gap >= 0 ? "+" : "") + pts(gap) + " pts";
    el("d-ref").textContent = pct(ref.score);
    el("d-delta").textContent = (diff.d >= 0 ? "+" : "") + pts(diff.d) + " pts";
    el("d-delta-ci").textContent = "95% paired CI " + pts(diff.lo) + " to " + pts(diff.hi) +
      " · discordant " + mc.b + "/" + mc.c + " (McNemar p = " + mc.p.toFixed(3) + ")";
    el("d-config").textContent = MODELS[c.model].name + " · " + TEMPLATES[c.template].name + " · " + METRICS[c.metric].name;

    var verdict;
    if (same) {
      verdict = "This is the reference configuration: lettered options, scored per token. Change one control and watch the number move while the model stays exactly the same.";
    } else {
      var sig = mc.p < 0.05;
      verdict = "Same weights, same items, same harness — only the protocol differs — and the score moves " +
        (diff.d >= 0 ? "up " : "down ") + Math.abs(diff.d * 100).toFixed(1) +
        " points against the reference, with " + mc.b + " items gained and " + mc.c + " lost. " +
        (sig
          ? "On that discordant evidence the difference is not plausibly noise (exact McNemar p = " + mc.p.toFixed(3) + "), so it is a protocol effect."
          : "Exact McNemar gives p = " + mc.p.toFixed(3) + ": at " + r.n + " items a gap this size is still compatible with noise, which is the Week 6 lesson in one line.");
    }
    el("d-verdict").textContent = verdict;

    var row0 = r.rows[0];
    el("d-prompt").textContent = promptFor(ITEMS[0], c.template);
    el("d-cands").innerHTML = row0.cands.map(function (cd, i) {
      var notes = [];
      if (i === row0.pick) notes.push("chosen");
      if (i === row0.gold) notes.push("gold");
      return '<tr class="' + (i === row0.pick ? "pick" : "") + '">' +
        "<td>" + esc(cd.text) + "</td>" +
        '<td class="num">' + cd.m + "</td>" +
        '<td class="num">' + cd.ll.toFixed(2) + "</td>" +
        '<td class="num">' + scoreOf(cd, c.metric).toFixed(3) + "</td>" +
        "<td>" + notes.join(" · ") + "</td></tr>";
    }).join("");

    el("d-rows").innerHTML = r.rows.map(function (row) {
      var mg = row.cands[row.gold].m, mp = row.cands[row.pick].m;
      var margin = row.vals[row.gold] - row.vals[row.pick];
      return "<tr" + (row.correct ? ' class="pick"' : "") + ">" +
        '<td class="num">' + row.id + "</td>" +
        "<td>" + esc(row.q.length > 58 ? row.q.slice(0, 56) + "…" : row.q) + "</td>" +
        '<td class="num">' + "ABCD".charAt(row.gold) + "</td>" +
        '<td class="num">' + "ABCD".charAt(row.pick) + "</td>" +
        "<td>" + (row.correct ? "✓" : "✗") + "</td>" +
        '<td class="num">' + mg + "</td>" +
        '<td class="num">' + mp + "</td>" +
        '<td class="num">' + margin.toFixed(2) + "</td>" +
        "</tr>";
    }).join("");

    var key = c.template + "_" + c.metric;
    var artefact = { results: {}, configs: {}, versions: { demo_multiple_choice: 0.1 }, "n-samples": {} };
    artefact.results[key] = {
      "acc,none": +r.score.toFixed(4),
      "acc_stderr,none": +Math.sqrt(r.score * (1 - r.score) / r.n).toFixed(4),
      alias: key,
      samples: r.n
    };
    artefact.configs[key] = {
      model: MODELS[c.model].name,
      template: TEMPLATES[c.template].name,
      num_fewshot: 0,
      metric: METRICS[c.metric].name
    };
    artefact["n-samples"][key] = { effective: r.n, original: r.n };
    el("d-json").textContent = JSON.stringify(artefact, null, 2);
  }

  function init() {
    el("d-model").innerHTML = Object.keys(MODELS).map(function (k) {
      return '<option value="' + k + '">' + MODELS[k].name + "</option>";
    }).join("");
    el("d-template").innerHTML = Object.keys(TEMPLATES).map(function (k) {
      return '<option value="' + k + '">' + TEMPLATES[k].name + "</option>";
    }).join("");
    el("d-metric").innerHTML = Object.keys(METRICS).map(function (k) {
      return '<option value="' + k + '">' + METRICS[k].name + "</option>";
    }).join("");

    el("d-model").value = "solid";
    el("d-template").value = "cloze";
    el("d-metric").value = "raw";

    ["d-model", "d-template", "d-metric"].forEach(function (id) {
      el(id).addEventListener("change", render);
    });
    el("d-run").addEventListener("click", render);
    el("d-reference").addEventListener("click", function () {
      el("d-model").value = REFERENCE.model;
      el("d-template").value = REFERENCE.template;
      el("d-metric").value = REFERENCE.metric;
      render();
    });
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
