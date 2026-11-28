import { shuffled, mulberry32, drawLine, el, text, pct } from "./core.js";

/* Anchored bilingual lexicon induction.
   Two monolingual corpora, no parallel sentences. The only shared coordinates
   are anchor words (loanwords, plus pairs promoted by self-learning). Each
   word is a PPMI vector over those anchors; matching is cosine.

   The 24 content words are split once: 12 test words are never promoted into
   the anchor set, 12 train words are available to the self-learning loop. All
   reported accuracy is on the fixed test half.

   Two source families are available. They share the English target concepts
   and the loanword anchors but use different source forms and different
   anchor-preference mappings. Token noise independently corrupts content and
   anchor tokens in both corpora. */

const TOPICS = [
  ["water", "ship", "fish", "wind"],
  ["king", "soldier", "horse", "sword"],
  ["field", "grain", "bread", "wine"],
  ["sun", "moon", "star", "bird"],
  ["house", "fire", "hand", "child"],
  ["road", "gate", "market", "coin"],
];

const LATINATE_CONCEPTS = [
  { en: "water", src: "voda", anchors: [0, 3] },
  { en: "ship", src: "navi", anchors: [1, 2] },
  { en: "fish", src: "pisc", anchors: [3, 6] },
  { en: "wind", src: "ventu", anchors: [4, 7] },
  { en: "king", src: "rex", anchors: [0, 4] },
  { en: "soldier", src: "mila", anchors: [1, 5] },
  { en: "horse", src: "equ", anchors: [2, 6] },
  { en: "sword", src: "gladi", anchors: [3, 7] },
  { en: "field", src: "ager", anchors: [0, 5] },
  { en: "grain", src: "gran", anchors: [1, 6] },
  { en: "bread", src: "pan", anchors: [2, 7] },
  { en: "wine", src: "vin", anchors: [3, 4] },
  { en: "sun", src: "sol", anchors: [0, 6] },
  { en: "moon", src: "luna", anchors: [1, 7] },
  { en: "star", src: "stella", anchors: [2, 4] },
  { en: "bird", src: "avis", anchors: [3, 5] },
  { en: "house", src: "dom", anchors: [0, 7] },
  { en: "fire", src: "ign", anchors: [1, 4] },
  { en: "hand", src: "manu", anchors: [2, 5] },
  { en: "child", src: "infans", anchors: [3, 6] },
  { en: "road", src: "via", anchors: [0, 2] },
  { en: "gate", src: "porta", anchors: [1, 3] },
  { en: "market", src: "forum", anchors: [4, 6] },
  { en: "coin", src: "moneta", anchors: [5, 7] },
];

const NORTH_CONCEPTS = [
  { en: "water", src: "sui", anchors: [0, 1] },
  { en: "ship", src: "bara", anchors: [2, 3] },
  { en: "fish", src: "kalu", anchors: [4, 5] },
  { en: "wind", src: "vatu", anchors: [6, 7] },
  { en: "king", src: "kuning", anchors: [1, 2] },
  { en: "soldier", src: "solda", anchors: [3, 4] },
  { en: "horse", src: "hevo", anchors: [5, 6] },
  { en: "sword", src: "sabi", anchors: [7, 0] },
  { en: "field", src: "feld", anchors: [0, 2] },
  { en: "grain", src: "korn", anchors: [1, 3] },
  { en: "bread", src: "brau", anchors: [4, 6] },
  { en: "wine", src: "vino", anchors: [5, 7] },
  { en: "sun", src: "sunn", anchors: [2, 4] },
  { en: "moon", src: "muna", anchors: [3, 5] },
  { en: "star", src: "ster", anchors: [6, 0] },
  { en: "bird", src: "vogel", anchors: [7, 1] },
  { en: "house", src: "hus", anchors: [0, 3] },
  { en: "fire", src: "fyr", anchors: [1, 4] },
  { en: "hand", src: "hant", anchors: [2, 5] },
  { en: "child", src: "barn", anchors: [3, 6] },
  { en: "road", src: "veg", anchors: [4, 7] },
  { en: "gate", src: "port", anchors: [5, 0] },
  { en: "market", src: "mark", anchors: [6, 1] },
  { en: "coin", src: "mynt", anchors: [7, 2] },
];

const TUNDRA_CONCEPTS = [
  { en: "water", src: "tam", anchors: [0, 4] },
  { en: "ship", src: "kor", anchors: [1, 5] },
  { en: "fish", src: "sil", anchors: [2, 6] },
  { en: "wind", src: "vur", anchors: [3, 7] },
  { en: "king", src: "ran", anchors: [4, 0] },
  { en: "soldier", src: "dol", anchors: [5, 1] },
  { en: "horse", src: "hev", anchors: [6, 2] },
  { en: "sword", src: "sab", anchors: [7, 3] },
  { en: "field", src: "lan", anchors: [0, 5] },
  { en: "grain", src: "gir", anchors: [1, 6] },
  { en: "bread", src: "bak", anchors: [2, 7] },
  { en: "wine", src: "vin", anchors: [3, 0] },
  { en: "sun", src: "sur", anchors: [4, 1] },
  { en: "moon", src: "mun", anchors: [5, 2] },
  { en: "star", src: "ter", anchors: [6, 3] },
  { en: "bird", src: "vol", anchors: [7, 4] },
  { en: "house", src: "kot", anchors: [0, 6] },
  { en: "fire", src: "pir", anchors: [1, 7] },
  { en: "hand", src: "man", anchors: [2, 0] },
  { en: "child", src: "bar", anchors: [3, 1] },
  { en: "road", src: "veg", anchors: [4, 2] },
  { en: "gate", src: "por", anchors: [5, 3] },
  { en: "market", src: "mar", anchors: [6, 4] },
  { en: "coin", src: "mynt", anchors: [7, 5] },
];

function makeFamily(label, concepts, options = {}) {
  const byTopic = TOPICS.map((list) => list.map((en) => concepts.find((c) => c.en === en)));
  const evalConcepts = concepts.filter((_, i) => i % 2 === 0);
  const family = {
    label,
    concepts,
    byTopic,
    raw: options.raw === true,
    topicWeights: options.topicWeights || TOPICS.map(() => 1 / TOPICS.length),
    suffixes: options.suffixes || [],
    evalSrc: new Set(evalConcepts.map((c) => c.src)),
    evalTgt: new Set(evalConcepts.map((c) => c.en)),
    goldBySrc: new Map(concepts.map((c) => [c.src, c.en])),
  };
  family.form = (c, rng, lang) => {
    if (lang !== "src") return c.en;
    if (!family.suffixes.length) return c.src;
    return c.src + family.suffixes[Math.floor(rng() * family.suffixes.length)];
  };
  family.surfaceForms = (src) => (family.suffixes.length ? family.suffixes.map((s) => src + s) : [src]);
  family.normalize = (t) => {
    if (family.raw) return t;
    for (const s of family.suffixes) {
      if (t.endsWith(s) && family.goldBySrc.has(t.slice(0, -s.length))) return t.slice(0, -s.length);
    }
    return t;
  };
  return family;
}

const FAMILIES = {
  latinate: makeFamily("Latinate", LATINATE_CONCEPTS),
  north: makeFamily("Northern", NORTH_CONCEPTS),
  tundra: makeFamily("Tundra · both", TUNDRA_CONCEPTS, {
    topicWeights: [0.35, 0.25, 0.15, 0.10, 0.08, 0.07],
    suffixes: ["ka", "ta"],
  }),
  tundraSkew: makeFamily("Tundra · skew only", TUNDRA_CONCEPTS, {
    topicWeights: [0.35, 0.25, 0.15, 0.10, 0.08, 0.07],
  }),
  tundraMorph: makeFamily("Tundra · oracle lemma", TUNDRA_CONCEPTS, {
    suffixes: ["ka", "ta"],
  }),
  tundraRaw: makeFamily("Tundra · raw surface", TUNDRA_CONCEPTS, {
    suffixes: ["ka", "ta"],
    raw: true,
  }),
};

const FUNCTIONS = [["the", "ta"], ["a", "na"], ["and", "et"], ["in", "en"]];
const ANCHORS = ["radio", "hotel", "taxi", "pizza", "opera", "ballet", "sauna", "yoga"];
const INITIAL_PAIRS = ANCHORS.map((a) => ({ src: a, tgt: a, initial: true }));

function pickTopic(rng, weights) {
  let r = rng();
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

function makeCorpus(rng, lang, related, family, noise = 0) {
  const sentences = [];
  for (let s = 0; s < 1400; s++) {
    const topic = pickTopic(rng, family.topicWeights);
    const pool = related ? family.byTopic[topic] : family.concepts;
    const words = shuffled(pool, rng).slice(0, 3);
    const f = shuffled(FUNCTIONS, rng).slice(0, 2);
    const anchors = words.map((w) => {
      if (related && rng() < 0.75) return w.anchors[Math.floor(rng() * w.anchors.length)];
      return Math.floor(rng() * ANCHORS.length);
    });
    const token = (x) => family.form(x, rng, lang);
    const fw = (pair) => (lang === "src" ? pair[1] : pair[0]);
    const tokens = [
      fw(f[0]), token(words[0]), ANCHORS[anchors[0]],
      token(words[1]), fw(f[1]), token(words[2]), ANCHORS[anchors[1]],
    ];
    if (noise > 0) {
      for (let i = 0; i < tokens.length; i++) {
        if (i === 0 || i === 4) continue;
        if (rng() >= noise) continue;
        if (i === 2 || i === 6) {
          tokens[i] = ANCHORS[Math.floor(rng() * ANCHORS.length)];
        } else {
          const c = family.concepts[Math.floor(rng() * family.concepts.length)];
          tokens[i] = token(c);
        }
      }
    }
    sentences.push(tokens);
  }
  return sentences;
}

const WORLD_SEEDS = [101, 1009, 2017, 3011, 4001];

function makeWorld(seed, family, noise) {
  return {
    family,
    noise,
    source: makeCorpus(mulberry32(seed), "src", true, family, noise),
    related: makeCorpus(mulberry32(seed + 101), "tgt", true, family, noise),
    unrelated: makeCorpus(mulberry32(seed + 202), "tgt", false, family, noise),
  };
}

const worldCache = new Map();
function getWorlds(familyKey, noise) {
  const key = `${familyKey}:${noise.toFixed(2)}`;
  if (!worldCache.has(key)) {
    worldCache.set(key, WORLD_SEEDS.map((seed) => makeWorld(seed, FAMILIES[familyKey], noise)));
  }
  return worldCache.get(key);
}

const DEFAULT_WORLDS = getWorlds("latinate", 0);

function vectors(corpus, side, pairs, family) {
  const dim = pairs.length;
  if (!dim) return new Map();
  const anchorIndex = new Map();
  const norm = (t) => (side === "src" ? family.normalize(t) : t);
  pairs.forEach((p, i) => {
    const word = side === "src" ? p.src : p.tgt;
    if (!anchorIndex.has(word)) anchorIndex.set(word, i);
  });
  const counts = new Map();
  const col = new Float64Array(dim);
  let total = 0;
  for (const sent of corpus) {
    const as = sent
      .map((t) => (anchorIndex.has(t) ? anchorIndex.get(t) : -1))
      .filter((i) => i >= 0);
    if (!as.length) continue;
    for (const t of sent) {
      const nt = norm(t);
      if (anchorIndex.has(nt)) continue;
      if (!counts.has(nt)) counts.set(nt, new Float64Array(dim));
      const v = counts.get(nt);
      for (const a of as) {
        v[a]++;
        col[a]++;
        total++;
      }
    }
  }
  const rowSum = new Map();
  for (const [w, v] of counts) rowSum.set(w, v.reduce((a, b) => a + b, 0));
  const out = new Map();
  for (const [w, v] of counts) {
    const rs = rowSum.get(w);
    const pv = new Float64Array(dim);
    for (let a = 0; a < dim; a++) {
      if (!v[a] || !col[a] || !rs || !total) continue;
      const pmi = Math.log2((v[a] / total) / ((rs / total) * (col[a] / total)));
      if (pmi > 0) pv[a] = pmi;
    }
    out.set(w, pv);
  }
  return out;
}

function cosArr(a, b) {
  if (!a || !b || !a.length || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

function scoreMatch(src, tgt, pairs, family) {
  const candidates = family.concepts.map((c) => c.en);
  const rng = mulberry32(4242 + pairs.length * 17);
  const rows = family.concepts.map((c) => {
    const forms = family.raw ? family.surfaceForms(c.src) : [c.src];
    const scored = candidates.map((en) => ({
      en,
      s: Math.max(...forms.map((form) => cosArr(src.get(form), tgt.get(en)))),
    }));
    if (!scored.some((x) => x.s > 0)) {
      for (const x of scored) x.s = rng();
    }
    scored.sort((a, b) => b.s - a.s || a.en.localeCompare(b.en));
    const rank = scored.findIndex((x) => x.en === c.en) + 1;
    return { src: c.src, gold: c.en, pred: scored[0].en, score: scored[0].s, rank, ranked: scored };
  });
  const evalRows = rows.filter((r) => family.evalSrc.has(r.src));
  const top1 = evalRows.filter((r) => r.rank === 1).length / evalRows.length;
  const top5 = evalRows.filter((r) => r.rank <= 5).length / evalRows.length;
  return { rows, top1, top5, chance1: 1 / candidates.length, chance5: 5 / candidates.length, held: evalRows.length };
}

function confidentPairs(rows, pairs, max = 3, threshold = 0.6, family) {
  const seedSrc = new Set(pairs.map((p) => p.src));
  const seedConcepts = new Set(pairs.map((p) => p.concept).filter(Boolean));
  const seedTgt = new Set(pairs.map((p) => p.tgt));
  const bestForTarget = new Map();
  for (const r of rows) {
    const top = r.ranked[0];
    if (!top) continue;
    const cur = bestForTarget.get(top.en);
    if (!cur || top.s > cur.s) bestForTarget.set(top.en, { src: r.src, s: top.s });
  }
  const out = [];
  const seenSrc = new Set();
  const seenTgt = new Set();
  for (const r of rows) {
    // Only train-half words may become anchors. The test half is fixed.
    if (family.evalSrc.has(r.src)) continue;
    if (family.raw ? seedConcepts.has(r.src) : seedSrc.has(r.src)) continue;
    const top = r.ranked[0];
    if (!top || family.evalTgt.has(top.en)) continue;
    if (seedTgt.has(top.en) || seenTgt.has(top.en)) continue;
    const back = bestForTarget.get(top.en);
    if (!back || back.src !== r.src) continue;
    if (top.s < threshold) continue;
    const anchorSrc = family.raw ? family.surfaceForms(r.src)[0] : r.src;
    out.push({ src: anchorSrc, tgt: top.en, concept: r.src, score: top.s });
    seenSrc.add(r.src);
    seenTgt.add(top.en);
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, max).map(({ src, tgt }) => ({ src, tgt, initial: false }));
}

function match(k, related, selfLearn, world = DEFAULT_WORLDS[0], threshold = 0.6) {
  const family = world.family;
  const tgtCorpus = related ? world.related : world.unrelated;
  let pairs = INITIAL_PAIRS.slice(0, k);
  let src = vectors(world.source, "src", pairs, family);
  let tgt = vectors(tgtCorpus, "tgt", pairs, family);
  let result = scoreMatch(src, tgt, pairs, family);
  const history = [{ round: 0, top1: result.top1, top5: result.top5, learned: 0 }];

  if (selfLearn && pairs.length) {
    for (let round = 1; round <= 3; round++) {
      const add = confidentPairs(result.rows, pairs, 3, threshold, family);
      if (!add.length) break;
      pairs = pairs.concat(add);
      src = vectors(world.source, "src", pairs, family);
      tgt = vectors(tgtCorpus, "tgt", pairs, family);
      result = scoreMatch(src, tgt, pairs, family);
      history.push({ round, top1: result.top1, top5: result.top5, learned: pairs.length - k });
    }
  }

  const learnedPairs = pairs.slice(k);
  const learnedCorrect = learnedPairs.filter((p) => family.goldBySrc.get(p.concept || p.src) === p.tgt).length;
  return {
    ...result,
    pairs,
    learned: learnedPairs.length,
    learnedCorrect,
    learnedPrecision: learnedPairs.length ? learnedCorrect / learnedPairs.length : null,
    history,
  };
}

function renderTable(rows, pairs, family) {
  const seedTarget = new Map(pairs.filter((p) => p.concept).map((p) => [p.concept, p.tgt]));
  const seedTgt = new Set(pairs.map((p) => p.tgt));
  el("l10-table").querySelector("tbody").innerHTML = rows.map((r) => {
    const promoted = seedTarget.get(r.src);
    let pred, score, rank, split, correct;
    if (promoted !== undefined) {
      pred = promoted;
      score = "—";
      rank = "—";
      split = `seed→${promoted}`;
      correct = promoted === r.gold;
    } else if (seedTgt.has(r.gold)) {
      pred = "—";
      score = "—";
      rank = "—";
      split = "target seed";
      correct = null;
    } else {
      pred = r.pred;
      score = r.score.toFixed(3);
      rank = r.rank <= 5 ? r.rank : "—";
      split = family.evalSrc.has(r.src) ? "test" : "train";
      correct = r.pred === r.gold;
    }
    const cls = correct === true ? "hi" : "";
    const faded = promoted !== undefined || seedTgt.has(r.gold);
    return `<tr class="${cls}"${faded ? ' style="opacity:.62"' : ""}><td>${r.src}</td><td>${pred}</td><td>${r.gold}</td><td>${score}</td><td class="l">${rank}</td><td class="l">${split}</td></tr>`;
  }).join("");
}

let sweepKey = null;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

function computeSweep(threshold, worlds) {
  const rows = [];
  for (let k = 0; k <= 8; k++) {
    const runs = worlds.map((world) => {
      const stat = match(k, true, false, world, threshold);
      const self = match(k, true, true, world, threshold);
      return {
        static: stat.top1,
        self: self.top1,
        precision: self.learnedPrecision,
        learned: self.learned,
        improved: self.top1 > stat.top1,
      };
    });
    const withLearned = runs.filter((r) => r.learned > 0);
    rows.push({
      k,
      static: mean(runs.map((r) => r.static)),
      self: mean(runs.map((r) => r.self)),
      precision: withLearned.length ? mean(withLearned.map((r) => r.precision)) : null,
      learned: mean(runs.map((r) => r.learned)),
      improved: runs.filter((r) => r.improved).length,
    });
  }
  return rows;
}

function renderSweep(rows, threshold, family, noise) {
  const best = rows.filter((r) => r.k >= 1).sort((a, b) => b.self - a.self)[0];
  el("l10-sweep-table").querySelector("tbody").innerHTML = rows.map((r) => {
    const delta = 100 * (r.self - r.static);
    const cls = r === best ? "hi" : "";
    return `<tr class="${cls}"><td>${r.k}</td><td>${pct(r.static, 1)}</td><td>${pct(r.self, 1)}</td><td class="l">${delta >= 0 ? "+" : ""}${delta.toFixed(1)}</td><td>${r.precision === null ? "—" : pct(r.precision, 1)}</td><td class="l">${r.improved}/5</td></tr>`;
  }).join("");
  drawLine(el("l10-sweep-chart"), [
    { data: rows.map((r) => r.static), color: "#6fc7a6" },
    { data: rows.map((r) => r.self), color: "#a3581c" },
  ], { height: 140 });
  const delta = 100 * (best.self - best.static);
  text("l10-sweep-note", `${family.label} · noise ${noise.toFixed(2)} · 5 corpora · threshold ${threshold.toFixed(2)} · best mean self top-1 ${pct(best.self, 1)} at ${best.k} seeds · static ${pct(best.static, 1)} · delta ${delta >= 0 ? "+" : ""}${delta.toFixed(1)} pp · mean precision ${best.precision === null ? "—" : pct(best.precision, 1)} · improved in ${best.improved}/5`);
}

function sweep() {
  const familyKey = el("l10-family").value;
  const noise = +el("l10-noise").value;
  const threshold = +el("l10-threshold").value;
  const family = FAMILIES[familyKey];
  const worlds = getWorlds(familyKey, noise);
  text("l10-sweep-note", `Running ${family.label} · noise ${noise.toFixed(2)}…`);
  setTimeout(() => {
    const rows = computeSweep(threshold, worlds);
    sweepKey = `${familyKey}:${noise.toFixed(2)}:${threshold.toFixed(2)}`;
    renderSweep(rows, threshold, family, noise);
  }, 30);
}

function run() {
  const k = +el("l10-anchors").value;
  const related = el("l10-related").checked;
  const selfLearn = el("l10-self").checked;
  const threshold = +el("l10-threshold").value;
  const familyKey = el("l10-family").value;
  const noise = +el("l10-noise").value;
  const family = FAMILIES[familyKey];
  const world = getWorlds(familyKey, noise)[0];
  const r = match(k, related, selfLearn, world, threshold);

  text("l10-anchorsv", k);
  text("l10-thresholdv", threshold.toFixed(2));
  text("l10-noisev", noise.toFixed(2));
  text("l10-anchorcount", `${k} + ${r.learned}`);
  text("l10-top1", pct(r.top1, 1));
  text("l10-top5", pct(r.top5, 1));
  text("l10-precision", r.learnedPrecision === null ? "—" : pct(r.learnedPrecision, 1));
  text("l10-chance", pct(r.chance1, 1));
  text("l10-status", `${family.label} · noise ${noise.toFixed(2)} · ${k} seed · ${r.learned} learned · ${related ? "comparable" : "unrelated"} · ${selfLearn ? "self-learning" : "static"} · θ ${threshold.toFixed(2)}`);
  text("l10-note", `${world.source.length} sentences per corpus · ${family.label} family · noise ${noise.toFixed(2)} · fixed test set ${r.held} of 24 words · chance top-1 ${pct(r.chance1, 1)}, top-5 ${pct(r.chance5, 1)} · ${r.history.length - 1} learning rounds · threshold ${threshold.toFixed(2)}`);
  const key = `${familyKey}:${noise.toFixed(2)}:${threshold.toFixed(2)}`;
  if (sweepKey !== null && key !== sweepKey) {
    text("l10-sweep-note", "settings changed — run the sweep again");
  }

  renderTable(r.rows, r.pairs, family);

  const ks = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const staticCurve = ks.map((n) => match(n, related, false, world, threshold));
  const selfCurve = ks.map((n) => match(n, related, true, world, threshold));
  drawLine(el("l10-chart"), [
    { data: staticCurve.map((x) => x.top1), color: "#6fc7a6" },
    { data: selfCurve.map((x) => x.top1), color: "#a3581c" },
  ], { height: 150 });
  text("l10-curve", `static top-1 ${staticCurve.map((x) => x.top1.toFixed(2)).join(" / ")} · self-learning top-1 ${selfCurve.map((x) => x.top1.toFixed(2)).join(" / ")}`);
}

el("l10-anchors").addEventListener("input", run);
el("l10-threshold").addEventListener("input", run);
el("l10-family").addEventListener("change", run);
el("l10-noise").addEventListener("input", run);
el("l10-related").addEventListener("change", run);
el("l10-self").addEventListener("change", run);
el("l10-run").addEventListener("click", run);
el("l10-sweep").addEventListener("click", sweep);

run();
