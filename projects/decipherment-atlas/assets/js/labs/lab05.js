import { INSCRIPTIONS } from "../data/corpora.js";
import { entropyFromCounts, countsOf, drawBars, el, text, pct } from "./core.js";

const GOLD = INSCRIPTIONS.map((i) => i.text.toLowerCase().replace(/[^a-z ]/g, "")).join(" ");
const CONTINUOUS = GOLD.replace(/ /g, "");
const goldBoundaries = new Set();
{
  let pos = 0;
  for (const ch of GOLD) {
    if (ch === " ") goldBoundaries.add(pos);
    else pos++;
  }
}
const N = CONTINUOUS.length;
const ALPHA = "abcdefghijklmnopqrstuvwxyz";

function log(x) { return Math.log(x); }

/* Branching entropy: H(next char | previous 2 chars) at a position. */
function boundaryEntropyProfile() {
  const ctx = new Map();
  for (let i = 2; i < N; i++) {
    const c = CONTINUOUS.slice(i - 2, i);
    if (!ctx.has(c)) ctx.set(c, new Map());
    const m = ctx.get(c);
    m.set(CONTINUOUS[i], (m.get(CONTINUOUS[i]) || 0) + 1);
  }
  const H = new Map();
  for (const [c, m] of ctx) {
    let tot = 0;
    for (const v of m.values()) tot += v;
    H.set(c, entropyFromCounts(m, tot));
  }
  let inSum = 0, inN = 0, bSum = 0, bN = 0;
  for (let i = 2; i < N; i++) {
    const h = H.get(CONTINUOUS.slice(i - 2, i)) || 0;
    if (goldBoundaries.has(i)) { bSum += h; bN++; } else { inSum += h; inN++; }
  }
  return { inside: inSum / Math.max(1, inN), boundary: bSum / Math.max(1, bN) };
}

/* Candidate lexicon from frequent substrings. */
function buildLexicon(maxLen) {
  const freq = new Map();
  for (let L = 2; L <= maxLen; L++) {
    for (let i = 0; i + L <= N; i++) {
      const s = CONTINUOUS.slice(i, i + L);
      freq.set(s, (freq.get(s) || 0) + 1);
    }
  }
  const lex = new Map();
  for (const [s, n] of freq) if (n >= 3) lex.set(s, n);
  for (const c of ALPHA) lex.set(c, (lex.get(c) || 0) + 1);
  return lex;
}

function segment(lex, maxLen) {
  const total = [...lex.values()].reduce((a, b) => a + b, 0);
  const V = lex.size;
  const alpha = 0.1;
  const logp = (w) => {
    const c = lex.get(w);
    if (c) return log(c / total);
    return log(alpha / (total + alpha * V));
  };
  const dp = new Float64Array(N + 1).fill(-Infinity);
  const back = new Int16Array(N + 1).fill(0);
  dp[0] = 0;
  for (let i = 1; i <= N; i++) {
    for (let L = 1; L <= Math.min(maxLen, i); L++) {
      const j = i - L;
      const w = CONTINUOUS.slice(j, i);
      const s = dp[j] + logp(w);
      if (s > dp[i]) { dp[i] = s; back[i] = L; }
    }
  }
  const words = [];
  let i = N;
  while (i > 0) { const L = back[i]; words.push(CONTINUOUS.slice(i - L, i)); i -= L; }
  words.reverse();
  return { words, score: dp[N] };
}

function evaluate(words) {
  const pred = new Set();
  let pos = 0;
  for (const w of words) { pos += w.length; pred.add(pos); }
  let tp = 0;
  for (const b of pred) if (goldBoundaries.has(b)) tp++;
  const P = tp / Math.max(1, pred.size);
  const R = tp / Math.max(1, goldBoundaries.size);
  return { P, R, F1: P + R ? (2 * P * R) / (P + R) : 0, pred };
}

function run() {
  const iters = +el("l5-iters").value;
  const maxLen = +el("l5-maxlen").value;
  text("l5-status", "segmenting…");
  el("l5-run").disabled = true;
  setTimeout(() => {
    let lex = buildLexicon(maxLen);
    let result = segment(lex, maxLen);
    for (let it = 0; it < iters; it++) {
      // M-step: recount words from the current segmentation
      const counts = new Map();
      for (const w of result.words) counts.set(w, (counts.get(w) || 0) + 1);
      // prune singletons, keep characters so every string is representable
      const next = new Map();
      for (const [w, c] of counts) if (c > 1 || w.length === 1) next.set(w, c);
      for (const c of ALPHA) if (!next.has(c)) next.set(c, 1);
      lex = next;
      result = segment(lex, maxLen);
    }
    const ev = evaluate(result.words);
    text("l5-f1", pct(ev.F1, 1));
    text("l5-p", pct(ev.P, 1));
    text("l5-r", pct(ev.R, 1));
    text("l5-vocab", lex.size + " units");
    text("l5-note", `${result.words.length} tokens · ${iters} iterations · max length ${maxLen} · gold boundaries ${goldBoundaries.size}`);
    text("l5-status", "done");

    const shown = result.words.slice(0, 90).join(" · ");
    el("l5-out").innerHTML = shown + (result.words.length > 90
      ? `\n<span class="dim">… ${result.words.length - 90} more tokens</span>` : "");

    const top = [...lex.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24);
    el("l5-lex").querySelector("tbody").innerHTML = top.map(([w, c]) =>
      `<tr><td>${w}</td><td>${c}</td><td class="l">${w.length}</td></tr>`).join("");

    const be = boundaryEntropyProfile();
    drawBars(el("l5-chart"), ["inside", "boundary"], [be.inside, be.boundary], {
      height: 140, colors: ["#6fc7a6", "#a3581c"], digits: 2, max: Math.max(be.inside, be.boundary) * 1.1
    });

    el("l5-run").disabled = false;
  }, 30);
}

el("l5-iters").addEventListener("input", () => { text("l5-itersv", el("l5-iters").value); });
el("l5-maxlen").addEventListener("input", () => { text("l5-maxlenv", el("l5-maxlen").value); });
el("l5-run").addEventListener("click", run);

run();
