import { INSCRIPTIONS } from "../data/corpora.js";
import { trainLM, restoreGap, drawLine, el, text, pct } from "./core.js";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ ";
const ALL = INSCRIPTIONS.map((i) => i.text);
const TEST = INSCRIPTIONS.filter((_, i) => i % 4 === 0);
const TRAIN = INSCRIPTIONS.filter((_, i) => i % 4 !== 0);
const TRAIN_TEXT = TRAIN.map((i) => i.text).join(" ");

let lmCache = new Map();
function lmFor(order) {
  if (!lmCache.has(order)) lmCache.set(order, trainLM(TRAIN_TEXT, order, ALPHABET));
  return lmCache.get(order);
}

function retrievalFills(prefix, suffix, L, k = 6) {
  const out = [];
  const key = prefix.slice(-10);
  if (key.length >= 4) {
    let at = TRAIN_TEXT.indexOf(key);
    while (at >= 0 && out.length < k) {
      const f = TRAIN_TEXT.slice(at + key.length, at + key.length + L);
      if (f.length === L) out.push(f);
      at = TRAIN_TEXT.indexOf(key, at + 1);
    }
  }
  const skey = suffix.slice(0, 10);
  if (skey.length >= 4) {
    let at = TRAIN_TEXT.indexOf(skey);
    while (at >= 0 && out.length < k) {
      const start = at - L;
      if (start >= 0) {
        const f = TRAIN_TEXT.slice(start, at);
        if (f.length === L) out.push(f);
      }
      at = TRAIN_TEXT.indexOf(skey, at + 1);
    }
  }
  return [...new Set(out)];
}

function pickCase(rngSeed) {
  const ins = TEST[Math.floor(Math.abs(Math.sin(rngSeed) * 9973)) % TEST.length];
  const text = ins.text;
  const gap = +el("l7-gap").value;
  const start = 8 + Math.floor(Math.abs(Math.cos(rngSeed * 3.1) * 1000)) % Math.max(1, text.length - gap - 14);
  return { ins, text, start, gold: text.slice(start, start + gap) };
}

function fixedCase(seed) {
  const ins = TEST[Math.floor(Math.abs(Math.sin(seed) * 9973)) % TEST.length];
  const text = ins.text;
  const start = 8 + Math.floor(Math.abs(Math.cos(seed * 3.1) * 1000)) % Math.max(1, text.length - 20);
  return { ins, text, start };
}

function restoreCase(c, order, unknown, useRetrieval) {
  const lm = lmFor(order);
  const gap = c.gold.length;
  const maxLen = unknown ? Math.min(gap + 4, 16) : gap;
  const results = restoreGap(c.text, c.start, c.start + gap, lm, {
    maxLen, beam: 8, topK: 8, lengthPenalty: unknown ? -0.08 : 0,
    exactLen: unknown ? null : gap
  });
  if (useRetrieval) {
    const prefix = c.text.slice(0, c.start), suffix = c.text.slice(c.start + gap);
    const extra = retrievalFills(prefix, suffix, gap, 8).map((fill) => ({
      fill, len: fill.length,
      text: prefix + fill + suffix,
      score: lm.logp(prefix + fill + suffix) + 1.2
    }));
    for (const e of extra) {
      const i = results.findIndex((r) => r.fill === e.fill && r.len === e.len);
      if (i >= 0) results[i].score += 1.2;
      else results.push(e);
    }
    results.sort((a, b) => b.score - a.score);
  }
  return { results, maxLen, gap };
}

function rankOf(results, gold) {
  const i = results.findIndex((r) => r.fill === gold);
  return i < 0 ? Infinity : i + 1;
}

function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Exact-span Top-k is the paper's metric, but it is close to zero on a 3k-char
// corpus. Character accuracy is graded, so it still shows the effect of gap
// length, model order, and retrieval.
function charAcc(fill, gold) {
  return Math.max(0, 1 - editDistance(fill, gold) / Math.max(1, gold.length));
}

function runTrials() {
  const order = +el("l7-order").value;
  const unknown = el("l7-unknown").checked;
  const retrieval = el("l7-retrieval").checked;
  text("l7-status", "running 20 trials…");
  el("l7-run").disabled = true;
  setTimeout(() => {
    let t1 = 0, t5 = 0, t10 = 0, lenOk = 0;
    let ch1 = 0, ch5 = 0, chN = 0;
    let last = null;
    const n = 20;
    for (let t = 0; t < n; t++) {
      const c = pickCase(11 + t * 7);
      const { results } = restoreCase(c, order, unknown, retrieval);
      const r = rankOf(results, c.gold);
      if (r === 1) t1++;
      if (r <= 5) t5++;
      if (r <= 10) t10++;
      if (results[0] && results[0].len === c.gold.length) lenOk++;
      const bestFill = results[0] ? results[0].fill : "";
      ch1 += charAcc(bestFill, c.gold);
      ch5 += Math.max(...results.slice(0, 5).map((r) => charAcc(r.fill, c.gold)), 0);
      chN++;
      if (t === 0) last = { c, results };
    }
    text("l7-top1", pct(t1 / n, 0));
    text("l7-top5", pct(t5 / n, 0));
    text("l7-top10", pct(t10 / n, 0));
    text("l7-ch1", pct(ch1 / Math.max(1, chN), 0));
    text("l7-ch5", pct(ch5 / Math.max(1, chN), 0));
    text("l7-len", unknown ? pct(lenOk / n, 0) : "known");
    text("l7-note", `${n} held-out trials · order ${order} · retrieval ${retrieval ? "on" : "off"} · gaps ${last.c.gold.length} chars`);

    const c = last.c;
    el("l7-sample").innerHTML =
      escapeHtml(c.text.slice(0, c.start)) +
      `<span class="gold">[${c.gold}]</span>` +
      escapeHtml(c.text.slice(c.start + c.gold.length));
    text("l7-meta", `${c.ins.id} · ${c.ins.province} · ${c.ins.from} to ${c.ins.to} CE`);

    el("l7-cands").querySelector("tbody").innerHTML = last.results.slice(0, 10).map((r, i) =>
      `<tr class="${r.fill === c.gold ? "hi" : ""}"><td>${i + 1}</td><td>${escapeHtml(r.fill || "␣")}</td><td class="l">${r.len}</td><td>${r.score.toFixed(1)}</td><td>${r.fill === c.gold ? '<span class="hit">✓</span>' : ""}</td></tr>`
    ).join("");

    text("l7-status", "done");
    el("l7-run").disabled = false;
  }, 30);
}

function escapeHtml(s) {
  return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}

function sweep() {
  const order = +el("l7-order").value;
  text("l7-status", "sweeping gap length…");
  const lengths = [2, 4, 6, 8, 10];
  const known = [], unknown = [];
  // Pair the same cases across lengths. Drawing independent cases per length
  // adds variance that swamps the effect being demonstrated.
  const cases = Array.from({ length: 6 }, (_, t) => fixedCase(101 + t * 13));
  let li = 0;
  function step() {
    if (li >= lengths.length) {
      drawLine(el("l7-chart"), [
        { data: known, color: "#6fc7a6" },
        { data: unknown, color: "#a3581c" }
      ], { height: 150 });
      text("l7-note", `char acc at gaps 2/4/6/8/10 · known ${known.map((x) => x.toFixed(2)).join(" / ")} · unknown ${unknown.map((x) => x.toFixed(2)).join(" / ")}`);
      text("l7-status", "sweep complete");
      return;
    }
    const L = lengths[li++];
    el("l7-gap").value = L; text("l7-gapv", L);
    let k = 0, u = 0;
    for (const base of cases) {
      const c = { ...base, gold: base.text.slice(base.start, base.start + L) };
      const a = restoreCase(c, order, false, el("l7-retrieval").checked);
      const b = restoreCase(c, order, true, el("l7-retrieval").checked);
      k += charAcc(a.results[0] ? a.results[0].fill : "", c.gold);
      u += charAcc(b.results[0] ? b.results[0].fill : "", c.gold);
    }
    known.push(k / cases.length); unknown.push(u / cases.length);
    text("l7-status", `sweep ${li}/${lengths.length}`);
    setTimeout(step, 20);
  }
  step();
}

el("l7-gap").addEventListener("input", () => text("l7-gapv", el("l7-gap").value));
el("l7-order").addEventListener("change", () => { text("l7-status", "order changed"); });
el("l7-run").addEventListener("click", runTrials);
el("l7-sweep").addEventListener("click", sweep);
text("l7-status", "ready");
runTrials();
