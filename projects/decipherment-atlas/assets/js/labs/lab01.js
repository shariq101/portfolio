import { CORPORA, ENGLISH, GETTYSBURG } from "../data/corpora.js";
import {
  trainLM, entropyRate, indexOfCoincidence, drawBars,
  el, text, mulberry32, pct, f3
} from "./core.js";

const sel = el("l1-corpus");
const orderSel = el("l1-order");
const textarea = el("l1-text");
const status = el("l1-status");

CORPORA.forEach((c) => {
  const o = document.createElement("option");
  o.value = c.id; o.textContent = c.label;
  sel.appendChild(o);
});

function log2Factorial(n) { let s = 0; for (let i = 2; i <= n; i++) s += Math.log2(i); return s; }

function trainEnglish() {
  return trainLM(ENGLISH + " " + GETTYSBURG + " " + ENGLISH, 5, "abcdefghijklmnopqrstuvwxyz ");
}

const MODEL = trainEnglish();

function corpusById(id) { return CORPORA.find((c) => c.id === id) || CORPORA[0]; }

function samplePredictions(test, order, k = 40) {
  const rng = mulberry32(19);
  const rows = [];
  let top1 = 0, top5 = 0, mrr = 0;
  for (let t = 0; t < k; t++) {
    const i = order + 1 + Math.floor(rng() * Math.max(1, test.length - order - 2));
    const ctx = test.slice(i - order, i);
    const gold = test[i];
    if (!gold) continue;
    const cands = MODEL.nextTop(ctx, 5);
    const rank = cands.findIndex((c) => c.ch === gold);
    if (rank === 0) top1++;
    if (rank >= 0) top5++;
    if (rank >= 0) mrr += 1 / (rank + 1);
    rows.push({ ctx, gold, cands, rank });
  }
  return { rows, top1: top1 / k, top5: top5 / k, mrr: mrr / k };
}

function measure() {
  const corpus = corpusById(sel.value);
  const raw = (textarea.value || corpus.text).toLowerCase();
  // Keep letters and spaces only: punctuation inflates the alphabet and makes
  // H0 incomparable across corpora.
  const test = [...raw].filter((c) => /[a-z ]/.test(c)).join("").replace(/\s+/g, " ");
  const order = +orderSel.value;
  status.textContent = "measuring…";

  const alpha = new Set([...test]);
  const h0 = Math.log2(Math.max(2, alpha.size));
  const ce = entropyRate(test, order, 5);
  const hn = ce.h;
  const red = Math.max(0, 1 - hn / h0);
  const ic = indexOfCoincidence(test);

  const { rows, top1, top5 } = samplePredictions(test.replace(/\s+/g, " "), order, 40);

  const keyBits = log2Factorial(26); // 88.3 bits
  const budget = hn < h0 ? Math.round(keyBits / Math.max(0.02, h0 - hn)) : Infinity;

  text("l1-h0", h0.toFixed(2) + " bit");
  text("l1-hn", hn.toFixed(2) + " bit");
  text("l1-red", pct(red, 0));
  text("l1-ic", ic.toFixed(2));
  text("l1-top1", pct(top1, 0));
  text("l1-top5", pct(top5, 0));
  text("l1-budget", Number.isFinite(budget) ? "≈ " + budget : "—");
  text("l1-modelnote",
    corpus.id === "english" || corpus.id === "gettysburg"
      ? "Model trained on English; this test text is held out. Alphabet: " + alpha.size + " symbols."
      : "Model trained on English; test text is " + corpus.lang + ". This is a model mismatch, not a fair test. Alphabet: " + alpha.size + " symbols.");

  // Entropy curve for this text, orders 1..5
  const vals = [];
  for (let n = 1; n <= 5; n++) vals.push(entropyRate(test, n, 5).h);
  drawBars(el("l1-chart"), ["1", "2", "3", "4", "5"], vals, {
    height: 160, max: Math.max(h0, ...vals) * 1.06, digits: 1,
    colors: vals.map((v) => (v === Math.min(...vals) ? "#a3581c" : "#6fc7a6"))
  });

  const tbody = el("l1-table").querySelector("tbody");
  tbody.innerHTML = rows.slice(0, 8).map((r) => {
    const top = r.cands.map((c) => c.ch === " " ? "␣" : c.ch).join(" ");
    const rank = r.rank >= 0 ? `<span class="hit">${r.rank + 1}</span>` : `<span class="miss">—</span>`;
    return `<tr><td>${r.ctx.replace(/ /g, "␣")}</td><td class="l">${r.gold === " " ? "␣" : r.gold}</td><td>${top}</td><td>${rank}</td></tr>`;
  }).join("");
  text("l1-samples", rows.length + " positions · MRR " + f3(rows.length ? rows.reduce((s, r) => s + (r.rank >= 0 ? 1 / (r.rank + 1) : 0), 0) / rows.length : 0));
  status.textContent = "measured";
}

function onCorpus() {
  const c = corpusById(sel.value);
  textarea.value = c.text;
  measure();
}

sel.addEventListener("change", onCorpus);
orderSel.addEventListener("change", measure);
el("l1-run").addEventListener("click", measure);
textarea.addEventListener("input", () => { status.textContent = "edited"; });

onCorpus();
