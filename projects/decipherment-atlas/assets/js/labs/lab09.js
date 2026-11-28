import { ENGLISH, GETTYSBURG } from "../data/corpora.js";
import {
  ALPHA, randomSubstitutionKey, applyKey, mulberry32,
  trainLM, drawLine, el, text, pct
} from "./core.js";

/* A controlled in-context decipherment baseline.
   The demonstrations are a tiny word-level crib. The prior is trained on a
   different English text, so it cannot memorise the test sentence. No LLM is
   called; the lab isolates the two resources an LLM brings to the prompt:
   in-context examples and pretrained language knowledge. */

function clean(s) {
  return [...s.toLowerCase()]
    .filter((c) => ALPHA.includes(c) || c === " ")
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

const SENTS = ENGLISH.replace(/\s+/g, " ")
  .split(/(?<=[.!?])\s+/)
  .map(clean)
  .filter((s) => s.split(" ").length >= 6);

const DEMO_TEXT = SENTS.slice(0, 4).join(" ");
const DEMO_WORDS = DEMO_TEXT.split(" ").filter((w) => w.length >= 2);
const TEST_PLAIN = SENTS[6] || SENTS[SENTS.length - 1];

const KEY = randomSubstitutionKey(mulberry32(90210), ALPHA); // plain -> cipher
const TEST_CIPHER = applyKey(TEST_PLAIN, KEY);
const DEMOS = DEMO_WORDS.map((w) => ({ plain: w, cipher: applyKey(w, KEY) }));

// Deliberately not trained on the test sentence or the demo corpus.
const PRIOR = trainLM(GETTYSBURG, 5, ALPHA + " ");

function induce(pairs) {
  const votes = new Map();
  for (const { cipher, plain } of pairs) {
    const n = Math.min(cipher.length, plain.length);
    for (let i = 0; i < n; i++) {
      const c = cipher[i], p = plain[i];
      if (!votes.has(c)) votes.set(c, new Map());
      const m = votes.get(c);
      m.set(p, (m.get(p) || 0) + 1);
    }
  }
  const map = new Map();
  for (const [c, m] of votes) {
    const ranked = [...m.entries()].sort((a, b) => b[1] - a[1]);
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    // A demo letter that points to two readings is not a reliable key.
    if (ranked[0][1] / total >= 0.6) map.set(c, ranked[0][0]);
  }
  return map;
}

function pattern(word) {
  const seen = new Map();
  let next = 0, out = "";
  for (const ch of word) {
    if (!seen.has(ch)) seen.set(ch, String.fromCharCode(65 + next++));
    out += seen.get(ch);
  }
  return out;
}

function byPattern(pairs) {
  const map = new Map();
  for (const p of pairs) {
    const k = pattern(p.cipher);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(p.plain);
  }
  return map;
}

function patternFill(cipher, map, patterns) {
  const analogs = patterns.get(pattern(cipher)) || [];
  const votes = new Map();
  for (const plain of analogs) {
    if (plain.length !== cipher.length) continue;
    for (let i = 0; i < cipher.length; i++) {
      const c = cipher[i];
      if (map.has(c)) continue;
      if (!votes.has(c)) votes.set(c, new Map());
      const m = votes.get(c);
      m.set(plain[i], (m.get(plain[i]) || 0) + 1);
    }
  }
  const fill = new Map();
  for (const [c, m] of votes) {
    fill.set(c, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  }
  return fill;
}

function decodeWord(cipher, goldWord, map, patterns, usePattern, usePrior) {
  const fill = usePattern ? patternFill(cipher, map, patterns) : new Map();
  const fixed = [];
  let patternCount = 0, patternHits = 0;
  for (let i = 0; i < cipher.length; i++) {
    const c = cipher[i];
    const fromMap = map.get(c);
    const fromPattern = fromMap ? null : fill.get(c);
    fixed.push(fromMap ?? fromPattern ?? null);
    if (fromPattern) {
      patternCount++;
      if (goldWord[i] === fromPattern) patternHits++;
    }
  }

  if (usePrior && fixed.includes(null)) {
    let beams = [{ s: "", p: 0 }];
    for (let i = 0; i < cipher.length; i++) {
      const next = [];
      for (const b of beams) {
        const ctx = (" " + b.s).slice(-PRIOR.order);
        if (fixed[i]) {
          next.push({ s: b.s + fixed[i], p: b.p + PRIOR.score(ctx, fixed[i]) });
        } else {
          // A character LM will happily put a space inside a word. This lab is
          // about filling letters, so the prior is restricted to the alphabet;
          // segmentation is Lab 5's problem.
          for (const x of PRIOR.nextTop(ctx, 8)) {
            if (x.ch === " ") continue;
            next.push({ s: b.s + x.ch, p: b.p + x.p });
          }
        }
      }
      next.sort((a, b) => b.p - a.p);
      beams = next.slice(0, 8);
    }
    const out = beams[0].s;
    const priorCount = [...out].filter((ch, i) => !fixed[i]).length;
    return { text: out, patternCount, patternHits, priorCount };
  }

  return { text: fixed.map((ch) => ch ?? "?").join(""), patternCount, patternHits, priorCount: 0 };
}

function letterScore(decoded, gold) {
  let ok = 0, n = 0;
  for (let i = 0; i < gold.length; i++) {
    if (gold[i] === " ") continue;
    n++;
    if (decoded[i] === gold[i]) ok++;
  }
  return n ? ok / n : 0;
}

function wordScore(decoded, gold) {
  const a = decoded.split(" ");
  const b = gold.split(" ");
  let ok = 0;
  for (let i = 0; i < b.length; i++) if (a[i] === b[i]) ok++;
  return b.length ? ok / b.length : 0;
}

function coverage(map) {
  let n = 0, k = 0;
  for (const c of TEST_CIPHER) {
    if (c === " ") continue;
    n++;
    if (map.has(c)) k++;
  }
  return n ? k / n : 0;
}

function decodeSentence(map, patterns, usePattern, usePrior) {
  const words = TEST_CIPHER.split(" ");
  const goldWords = TEST_PLAIN.split(" ");
  const out = [];
  let patternCount = 0, patternHits = 0, priorCount = 0;
  for (let i = 0; i < words.length; i++) {
    const d = decodeWord(words[i], goldWords[i] || "", map, patterns, usePattern, usePrior);
    out.push(d.text);
    patternCount += d.patternCount;
    patternHits += d.patternHits;
    priorCount += d.priorCount;
  }
  const decoded = out.join(" ");
  return {
    decoded,
    letterAcc: letterScore(decoded, TEST_PLAIN),
    wordAcc: wordScore(decoded, TEST_PLAIN),
    coverage: coverage(map),
    patternCount,
    patternHits,
    priorCount,
  };
}

function renderDemoTable(pairs) {
  const body = el("l9-demo-table").querySelector("tbody");
  body.innerHTML = pairs.slice(0, 10).map((p) =>
    `<tr><td>${p.cipher}</td><td>${p.plain}</td><td class="l">${pattern(p.cipher)}</td></tr>`
  ).join("") || `<tr><td colspan="3" class="l">No demonstrations: the mapping is empty.</td></tr>`;
  text("l9-demo-note", pairs.length > 10
    ? `showing 10 of ${pairs.length} demonstrations`
    : `${pairs.length} demonstrations`);
}

function run() {
  const k = +el("l9-demos").value;
  const usePattern = el("l9-pattern").checked;
  const usePrior = el("l9-prior").checked;
  const pairs = DEMOS.slice(0, k);
  const map = induce(pairs);
  const patterns = byPattern(pairs);
  const r = decodeSentence(map, patterns, usePattern, usePrior);

  text("l9-demosv", k);
  text("l9-acc", pct(r.letterAcc, 1));
  text("l9-word", pct(r.wordAcc, 1));
  text("l9-cov", pct(r.coverage, 1));
  text("l9-fills", `${r.patternCount}p (${r.patternHits}✓) · ${r.priorCount}l`);
  text("l9-status", `${k} demos · pattern ${usePattern ? "on" : "off"} · prior ${usePrior ? "on" : "off"}`);
  text("l9-meta", `${TEST_PLAIN.split(" ").length} words · ${TEST_CIPHER.replace(/ /g, "").length} cipher letters`);

  renderDemoTable(pairs);
  el("l9-cipher").textContent = TEST_CIPHER;
  el("l9-gold").textContent = TEST_PLAIN;
  el("l9-decoded").innerHTML = [...r.decoded].map((ch, i) => {
    if (ch === " ") return " ";
    if (ch === "?") return `<span class="miss">?</span>`;
    return `<span class="${TEST_PLAIN[i] === ch ? "hit" : "miss"}">${ch}</span>`;
  }).join("");

  const ks = [0, 1, 2, 4, 8, 16].filter((x) => x <= DEMOS.length);
  const curve = ks.map((n) => {
    const p = DEMOS.slice(0, n);
    const d = decodeSentence(induce(p), byPattern(p), usePattern, usePrior);
    return { n, acc: d.letterAcc, word: d.wordAcc, cov: d.coverage };
  });
  drawLine(el("l9-chart"), [
    { data: curve.map((x) => x.acc), color: "#6fc7a6" },
    { data: curve.map((x) => x.word), color: "#a3581c" },
  ], { height: 150 });
  text("l9-note", `curve at ${ks.join(" / ")} demos · letter ${curve.map((x) => x.acc.toFixed(2)).join(" / ")} · word ${curve.map((x) => x.word.toFixed(2)).join(" / ")} · coverage ${curve.map((x) => x.cov.toFixed(2)).join(" / ")}`);
}

el("l9-demos").addEventListener("input", run);
el("l9-pattern").addEventListener("change", run);
el("l9-prior").addEventListener("change", run);
el("l9-run").addEventListener("click", run);

run();
