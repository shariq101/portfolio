import { BILINGUAL } from "../data/corpora.js";
import {
  tokenize, ppmiEmbeddings, dot, drawHeatmap, el, text, pct
} from "./core.js";

/* ---------------- IBM Model 1 ---------------- */
const SRC = BILINGUAL.map((p) => tokenize(p.src));
const TGT = BILINGUAL.map((p) => tokenize(p.tgt));
const srcVocab = [...new Set(SRC.flat())].sort();
const tgtVocab = [...new Set(TGT.flat())].sort();

function trainIBM(iterations = 12) {
  const t = new Map(); // "f|e" -> p
  for (let s = 0; s < SRC.length; s++) {
    for (const e of SRC[s]) {
      for (const f of TGT[s]) t.set(f + "|" + e, 1 / SRC[s].length);
    }
  }
  for (let it = 0; it < iterations; it++) {
    const count = new Map(), total = new Map();
    for (let s = 0; s < SRC.length; s++) {
      for (const f of TGT[s]) {
        let z = 0;
        for (const e of SRC[s]) z += t.get(f + "|" + e) || 0;
        if (z === 0) continue;
        for (const e of SRC[s]) {
          const p = (t.get(f + "|" + e) || 0) / z;
          count.set(f + "|" + e, (count.get(f + "|" + e) || 0) + p);
          total.set(e, (total.get(e) || 0) + p);
        }
      }
    }
    for (const [k, c] of count) {
      const e = k.split("|")[1];
      t.set(k, c / (total.get(e) || 1));
    }
  }
  return t;
}

const T = trainIBM(12);

function ibmMatrix(src, tgt) {
  return tgt.map((f) => src.map((e) => T.get(f + "|" + e) || 0));
}

/* ---------------- embeddings ---------------- */
const DOCS = BILINGUAL.map((p) => p.src + " " + p.tgt);
const EMB = ppmiEmbeddings(DOCS, 20, 6, 23);

function vec(w) { return EMB.vecs.get(w) || new Float64Array(EMB.dim); }

function softmax(xs) {
  const m = Math.max(...xs);
  const ex = xs.map((x) => Math.exp(x - m));
  const z = ex.reduce((a, b) => a + b, 0);
  return ex.map((x) => x / z);
}

function attentionMatrix(src, tgt, head, temp) {
  const K = src.map(vec);
  const out = [];
  for (let i = 0; i < tgt.length; i++) {
    const q = vec(tgt[i]);
    const sem = K.map((k) => dot(q, k) / temp);
    const pos = src.map((_, j) => {
      const a = i / Math.max(1, tgt.length - 1);
      const b = j / Math.max(1, src.length - 1);
      return -Math.abs(a - b) * 6;
    });
    const scores = sem.map((s, j) => {
      if (head === "semantic") return s;
      if (head === "positional") return pos[j];
      return 0.5 * s + 0.5 * pos[j];
    });
    out.push(softmax(scores));
  }
  return out;
}

function entropyRow(row) {
  let h = 0;
  for (const p of row) if (p > 1e-9) h -= p * Math.log2(p);
  return h;
}
function meanEntropy(m) { return m.reduce((s, r) => s + entropyRow(r), 0) / m.length; }
function argmax(row) { let bi = 0; for (let i = 1; i < row.length; i++) if (row[i] > row[bi]) bi = i; return bi; }

/* ---------------- UI ---------------- */
const pairSel = el("l6-pair");
BILINGUAL.forEach((p, i) => {
  const o = document.createElement("option");
  o.value = i;
  o.textContent = `${p.src.slice(0, 42)}${p.src.length > 42 ? "…" : ""}`;
  pairSel.appendChild(o);
});

function render() {
  const pair = BILINGUAL[+pairSel.value];
  const src = tokenize(pair.src), tgt = tokenize(pair.tgt);
  const head = el("l6-head").value;
  const temp = +el("l6-temp").value / 100;

  const ibm = ibmMatrix(src, tgt);
  const attn = attentionMatrix(src, tgt, head, temp);

  drawHeatmap(el("l6-ibm"), ibm, { height: 250, rowLabels: tgt, colLabels: src, labelW: 74 });
  drawHeatmap(el("l6-attn"), attn, { height: 250, rowLabels: tgt, colLabels: src, labelW: 74 });

  text("l6-ibmlabels", "target: " + tgt.join(" · ") + "  |  source: " + src.join(" · "));

  const eAttn = meanEntropy(attn), eIbm = meanEntropy(ibm.map((r) => {
    const z = r.reduce((a, b) => a + b, 0) || 1;
    return r.map((x) => x / z);
  }));
  text("l6-ent", eAttn.toFixed(2) + " bits");
  text("l6-ibment", eIbm.toFixed(2) + " bits");

  let agree = 0;
  for (let i = 0; i < tgt.length; i++) {
    if (argmax(ibm[i]) === argmax(attn[i])) agree++;
  }
  text("l6-agree", pct(agree / tgt.length, 0) + ` (${agree}/${tgt.length})`);

  const pairs = [];
  for (let i = 0; i < tgt.length; i++) {
    const j = argmax(attn[i]);
    pairs.push({ t: tgt[i], s: src[j], p: attn[i][j] });
  }
  const uniq = [...new Map(pairs.map((p) => [p.t + "|" + p.s, p])).values()]
    .sort((a, b) => b.p - a.p).slice(0, 10);
  el("l6-pairs").innerHTML = uniq.map((p) =>
    `<span class="gold">${p.t}</span> → ${p.s} <span class="dim">(${p.p.toFixed(2)})</span>`).join("\n");

  text("l6-status", `${head} · τ=${temp.toFixed(2)}`);
}

pairSel.addEventListener("change", render);
el("l6-head").addEventListener("change", render);
el("l6-temp").addEventListener("input", () => {
  text("l6-tempv", (+el("l6-temp").value / 100).toFixed(2));
  render();
});
el("l6-run").addEventListener("click", render);

render();
