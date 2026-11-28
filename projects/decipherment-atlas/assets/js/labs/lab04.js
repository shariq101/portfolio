import { needlemanWunsch, el, text, pct } from "./core.js";

/* ---------------- Part A: syllabic alignment ---------------- */
const PAIRS = [
  { src: "ko-no-so", tgt: "KNOSSOS" },
  { src: "pu-ro", tgt: "PYLOS" },
  { src: "di-wo-nu-so", tgt: "DIONYSOS" },
  { src: "a-ta-na", tgt: "ATHANA" },
  { src: "e-re-u-te-ro", tgt: "ELEUTHEROS" },
];

const pairSel = el("l4-pair");
PAIRS.forEach((p, i) => {
  const o = document.createElement("option");
  o.value = i; o.textContent = `${p.src} → ${p.tgt}`;
  pairSel.appendChild(o);
});

function runAlign() {
  const p = PAIRS[+pairSel.value];
  const a = p.src.replace(/-/g, "").toUpperCase();
  const b = p.tgt;
  const eq = (x, y) => {
    if (x === y) return 2;
    const vowels = "AEIOU";
    if (vowels.includes(x) && vowels.includes(y)) return 1;
    return 0;
  };
  const res = needlemanWunsch(a, b, {
    match: 2, mismatch: -1, gap: -1.2,
    eq: (x, y) => eq(x, y) > 0
  });
  const top = res.pairs.map(([i]) => (i >= 0 ? a[i] : "–")).join(" ");
  const mid = res.pairs.map(([i, j]) => (i >= 0 && j >= 0 && a[i] === b[j] ? "|" : i >= 0 && j >= 0 ? ":" : " ")).join(" ");
  const bot = res.pairs.map(([, j]) => (j >= 0 ? b[j] : "–")).join(" ");
  el("l4-alignment").innerHTML =
    `<span class="gold">${top}</span>\n${mid}\n${bot}\n\n` +
    `<span class="dim">score ${res.score.toFixed(1)} · ${p.src.split("-").length} syllables → ${b.length} letters</span>`;
  text("l4-alignnote", `${a.length} signs vs ${b.length} letters. Vertical bars are exact matches; colons are vowel-only matches.`);
}

pairSel.addEventListener("change", runAlign);
el("l4-align").addEventListener("click", runAlign);

/* ---------------- Part B: synthetic syllabary ----------------
   id = consonantIndex*5 + vowelIndex + 1, vowels are 41..45.
   All readings are invented for teaching; the method is Ventris's. */
const CONS = ["k", "p", "t", "m", "n", "r", "s", "w"];
const VOWS = ["a", "e", "i", "o", "u"];
const VOWEL_ID = { a: 41, e: 42, i: 43, o: 44, u: 45 };

function signFor(syll) {
  if (syll.length === 1) return VOWEL_ID[syll];
  const c = syll[0], v = syll[1];
  return CONS.indexOf(c) * 5 + VOWS.indexOf(v) + 1;
}
function readingOf(id) {
  if (id >= 41) return VOWS[id - 41];
  const c = Math.floor((id - 1) / 5), v = (id - 1) % 5;
  return CONS[c] + VOWS[v];
}

const WORDS = [
  { gloss: "KNOSSOS", syll: ["ko", "no", "so"], crib: true },
  { gloss: "PYLOS", syll: ["pu", "ro"], crib: true },
  { gloss: "MYKENA", syll: ["mu", "ke", "na"] },
  { gloss: "WANAX", syll: ["wa", "na", "ka"] },
  { gloss: "DAMOS", syll: ["da", "mo"] },
  { gloss: "THEOI", syll: ["te", "o", "i"] },
  { gloss: "KORE", syll: ["ko", "re"] },
  { gloss: "ANTHROPOS", syll: ["a", "ni", "ro", "po"] },
  { gloss: "POTNIA", syll: ["po", "ti", "ni", "a"] },
  { gloss: "BASILEUS", syll: ["pa", "si", "re", "u"] },
  { gloss: "ELEUTHEROS", syll: ["e", "re", "u", "te", "ro"] },
  { gloss: "WANASSA", syll: ["wa", "na", "sa"] },
];

const CORPUS = WORDS.map((w) => ({ ...w, signs: w.syll.map(signFor) }));
const LEXICON = WORDS.map((w) => w.syll); // visible, unmatched
const TRUTH = new Map();
CORPUS.forEach((w) => w.signs.forEach((id, i) => TRUTH.set(id, w.syll[i])));

let known = new Map();       // id -> syllable
let resolvedWords = new Map(); // gloss -> reading array

function seed() {
  known = new Map();
  resolvedWords = new Map();
  CORPUS.filter((w) => w.crib).forEach((w) => {
    w.signs.forEach((id, i) => known.set(id, w.syll[i]));
    resolvedWords.set(w.gloss, w.syll.slice());
  });
}

function propagate() {
  let changed = true;
  let rounds = 0;
  while (changed && rounds < 12) {
    changed = false; rounds++;
    for (const w of CORPUS) {
      if (resolvedWords.has(w.gloss)) continue;
      const used = new Set([...resolvedWords.values()].map((r) => r.join("-")));
      const cands = LEXICON.filter((r) => {
        if (r.length !== w.signs.length) return false;
        if (used.has(r.join("-"))) return false;
        for (let i = 0; i < r.length; i++) {
          if (known.has(w.signs[i]) && known.get(w.signs[i]) !== r[i]) return false;
        }
        return true;
      });
      if (cands.length === 1) {
        resolvedWords.set(w.gloss, cands[0]);
        w.signs.forEach((id, i) => { if (!known.has(id)) known.set(id, cands[0][i]); });
        changed = true;
      }
    }
    // a sign fixed in one word can resolve another; loop handles it
  }
  render();
}

function render() {
  text("l4-known", known.size + " / " + TRUTH.size);
  text("l4-resolved", resolvedWords.size + " / " + CORPUS.length);
  const ambiguous = CORPUS.filter((w) => !resolvedWords.has(w.gloss)).length;
  text("l4-amb", ambiguous + " words");

  const status = el("l4-status");
  status.textContent = resolvedWords.size === CORPUS.length ? "fully determined" : "underdetermined";

  el("l4-words").innerHTML = CORPUS.map((w) => {
    const reading = resolvedWords.get(w.gloss);
    const isCrib = !!w.crib;
    const tag = isCrib ? `<span class="gold">crib</span>` : reading ? `<span class="hit">${reading.join("-")}</span>` : `<span class="miss">unresolved</span>`;
    const signs = w.signs.map((id) => {
      const k = known.get(id);
      return k ? `${String(id).padStart(2, "0")}[${k}]` : `${String(id).padStart(2, "0")}[?]`;
    }).join(" ");
    return `<div style="margin-bottom:6px">${tag} <span class="dim">${isCrib ? w.gloss + " · " : ""}</span>${signs}</div>`;
  }).join("");

  const grid = el("l4-grid");
  grid.innerHTML = "";
  grid.appendChild(cell("", "hdr"));
  VOWS.forEach((v) => grid.appendChild(cell(v.toUpperCase(), "hdr")));
  CONS.forEach((c) => {
    grid.appendChild(cell(c.toUpperCase(), "hdr"));
    VOWS.forEach((v) => {
      const syll = c + v;
      const ids = [...known.entries()].filter(([, x]) => x === syll).map(([id]) => id);
      const d = cell(ids.length ? ids.map((i) => String(i).padStart(2, "0")).join(" ") : "·", ids.length ? "on" : "");
      d.title = syll;
      grid.appendChild(d);
    });
  });

  const unknown = [...TRUTH.keys()].filter((id) => !known.has(id));
  el("l4-unresolved").innerHTML = unknown.length
    ? `<span class="miss">undetermined signs:</span> ` + unknown.map((id) => String(id).padStart(2, "0")).join(" ")
    : `<span class="hit">every sign in the corpus is determined.</span>`;

  let correct = 0;
  for (const [id, syl] of known) if (TRUTH.get(id) === syl) correct++;
  // Denominator is the whole sign inventory, not only the signs already
  // fixed; otherwise the stat reads 100% by construction.
  text("l4-acc", TRUTH.size ? pct(correct / TRUTH.size, 1) : "—");
}

function cell(s, cls) {
  const d = document.createElement("div");
  d.textContent = s;
  const base = "padding:4px 2px;text-align:center;border:1px solid #333c45;background:#0e1114;";
  d.style.cssText = base + (cls === "hdr" ? "color:#8b979f;font-size:9.5px;" : cls === "on" ? "color:#7fe0b4;" : "color:#4b5a63;");
  return d;
}

function reveal() {
  known = new Map(TRUTH);
  resolvedWords = new Map(CORPUS.map((w) => [w.gloss, w.syll.slice()]));
  render();
  el("l4-status").textContent = "ground truth revealed";
}

el("l4-propagate").addEventListener("click", propagate);
el("l4-reset").addEventListener("click", () => { seed(); render(); el("l4-status").textContent = "cribs seeded"; });
el("l4-truth").addEventListener("click", reveal);

seed();
render();
runAlign();
