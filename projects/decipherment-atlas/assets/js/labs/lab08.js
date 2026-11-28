import { INSCRIPTIONS } from "../data/corpora.js";
import {
  tokenize, tfidf, cosine, ppmiEmbeddings, dot, drawBars, el, text, pct
} from "./core.js";

const docs = INSCRIPTIONS.map((i) => i.text);
const IDX = tfidf(docs);
const EMB = ppmiEmbeddings(docs, 24, 5, 5);

function denseVec(tokens) {
  const v = new Float64Array(EMB.dim);
  let n = 0;
  for (const w of tokens) {
    const e = EMB.vecs.get(w);
    if (!e) continue;
    for (let d = 0; d < e.length; d++) v[d] += e[d];
    n++;
  }
  if (n) for (let d = 0; d < v.length; d++) v[d] /= n;
  return v;
}

function damage(text, frac) {
  const toks = text.split(/\s+/);
  const keep = [], removed = [];
  toks.forEach((t, i) => {
    if (i > 0 && i < toks.length - 1 && (i % 10) / 10 < frac) removed.push(t);
    else keep.push(t);
  });
  return { kept: keep.join(" "), removed, full: text };
}

function denseQuery(tokens) { return denseVec(tokens); }

function rank(queryTokens, method, excludeId) {
  const out = [];
  INSCRIPTIONS.forEach((ins, i) => {
    if (ins.id === excludeId) return;
    let s = 0;
    if (method === "tfidf") {
      const q = new Map();
      for (const t of queryTokens) q.set(t, (q.get(t) || 0) + 1);
      const qv = new Map();
      let norm = 0;
      for (const [t, n] of q) {
        const w = (1 + Math.log(n)) * (IDX.idf.get(t) || 0);
        if (!w) continue;
        qv.set(t, w); norm += w * w;
      }
      norm = Math.sqrt(norm) || 1;
      for (const [t, w] of qv) qv.set(t, w / norm);
      s = cosine(qv, IDX.vecs[i]);
    } else {
      s = dot(denseQuery(queryTokens), denseVec(tokenize(ins.text)));
    }
    out.push({ ins, score: s });
  });
  out.sort((a, b) => b.score - a.score);
  return out;
}

function sharedTokens(queryTokens, docText) {
  const q = new Set(queryTokens);
  const counts = new Map();
  for (const t of tokenize(docText)) {
    if (q.has(t)) counts.set(t, (counts.get(t) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

const querySel = el("l8-query");
INSCRIPTIONS.forEach((ins) => {
  const o = document.createElement("option");
  o.value = ins.id;
  o.textContent = `${ins.id} · ${ins.province} · ${ins.text.slice(0, 44)}…`;
  querySel.appendChild(o);
});

function currentQuery() {
  const ins = INSCRIPTIONS.find((i) => i.id === querySel.value) || INSCRIPTIONS[0];
  const frac = +el("l8-damage").value / 100;
  return { ins, ...damage(ins.text, frac), frac };
}

function search() {
  const { ins, kept, removed, full, frac } = currentQuery();
  const method = el("l8-method").value;
  const qTokens = tokenize(kept);
  const ranked = rank(qTokens, method, ins.id);

  text("l8-qmeta", `${ins.id} · ${ins.province} · ${ins.from}–${ins.to} CE · ${removed.length} words removed`);
  el("l8-qtext").innerHTML = kept.split(/\s+/).map((t) =>
    `<span class="dim">${t}</span>`).join(" ") + `\n<span class="miss">${removed.join(" ")}</span>`;

  el("l8-results").querySelector("tbody").innerHTML = ranked.slice(0, 6).map((r, i) => {
    const same = r.ins.province === ins.province;
    return `<tr><td>${i + 1}</td><td>${r.ins.id}</td><td class="${same ? "hit" : ""}">${r.ins.province}</td><td class="l">${r.ins.from}–${r.ins.to}</td><td>${r.score.toFixed(3)}</td></tr>`;
  }).join("");

  const top = ranked[0];
  const shared = sharedTokens(qTokens, top.ins.text);
  el("l8-salience").innerHTML =
    `<span class="gold">${top.ins.text}</span>\n\n` +
    `<span class="dim">shared tokens:</span> ` +
    shared.slice(0, 14).map(([t, c]) => `<span class="hit">${t}</span>×${c}`).join(" ") +
    `\n<span class="dim">query province ${ins.province} · hit province ${top.ins.province}</span>`;

  text("l8-note", `method: ${method} · query tokens: ${qTokens.length} · damage ${Math.round(frac * 100)}%`);
  text("l8-status", "ranked");

  // compare both methods on the same query
  const a = rank(qTokens, "tfidf", ins.id), b = rank(qTokens, "ppmi", ins.id);
  const topScore = (arr) => arr.slice(0, 6).map((r) => r.score);
  drawBars(el("l8-chart"), ["1", "2", "3", "4", "5", "6"],
    [...topScore(a), ...topScore(b)], {
    height: 140, digits: 2,
    colors: ["#6fc7a6", "#6fc7a6", "#6fc7a6", "#6fc7a6", "#6fc7a6", "#6fc7a6",
      "#a3581c", "#a3581c", "#a3581c", "#a3581c", "#a3581c", "#a3581c"],
    max: Math.max(...topScore(a), ...topScore(b)) * 1.05
  });
}

function evaluate() {
  const method = el("l8-method").value;
  const frac = +el("l8-damage").value / 100;
  let top1 = 0, top3 = 0, dateSum = 0, n = 0, chanceCount = 0;
  const provinceCount = new Map();
  INSCRIPTIONS.forEach((i) => provinceCount.set(i.province, (provinceCount.get(i.province) || 0) + 1));
  const majority = Math.max(...provinceCount.values()) / INSCRIPTIONS.length;

  INSCRIPTIONS.forEach((ins) => {
    const { kept } = damage(ins.text, frac);
    const ranked = rank(tokenize(kept), method, ins.id);
    if (!ranked.length) return;
    n++;
    if (ranked[0].ins.province === ins.province) { top1++; chanceCount++; }
    if (ranked.slice(0, 3).some((r) => r.ins.province === ins.province)) top3++;
    const mid = (ins.from + ins.to) / 2;
    dateSum += Math.abs((ranked[0].ins.from + ranked[0].ins.to) / 2 - mid);
  });

  text("l8-prov", pct(top1 / n, 0));
  text("l8-prov3", pct(top3 / n, 0));
  text("l8-date", (dateSum / n).toFixed(0) + " yr");
  text("l8-chance", pct(majority, 0));
  text("l8-status", "evaluated 42 queries");
  text("l8-note", `leave-one-out · ${n} queries · method ${method} · damage ${Math.round(frac * 100)}% · chance is the majority province`);
}

el("l8-query").addEventListener("change", search);
el("l8-method").addEventListener("change", search);
el("l8-damage").addEventListener("input", () => {
  text("l8-damagev", el("l8-damage").value + "%");
  search();
});
el("l8-search").addEventListener("click", search);
el("l8-eval").addEventListener("click", evaluate);

search();
