/* Shared algorithms for the Decipherment Atlas labs.
   Deliberately dependency-free: every number the labs print is computed here,
   in the browser, from the teaching corpora. */

/* ----------------------------- randomness ----------------------------- */
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const ALPHA = "abcdefghijklmnopqrstuvwxyz";

/* ----------------------------- entropy ----------------------------- */
export function countsOf(seq) {
  const c = new Map();
  for (const ch of seq) c.set(ch, (c.get(ch) || 0) + 1);
  return c;
}

export function entropyFromCounts(c, total) {
  let h = 0;
  for (const n of c.values()) {
    if (n <= 0) continue;
    const p = n / total;
    h -= p * Math.log2(p);
  }
  return h;
}

export function entropy(seq) {
  const c = countsOf(seq);
  return entropyFromCounts(c, seq.length);
}

/* Empirical conditional entropy H(X_t | previous `order` characters). */
export function conditionalEntropy(text, order) {
  const ctx = new Map();
  let n = 0;
  const joint = new Map();
  for (let i = order; i < text.length; i++) {
    const c = text.slice(i - order, i);
    const ch = text[i];
    if (!ctx.has(c)) ctx.set(c, new Map());
    const m = ctx.get(c);
    m.set(ch, (m.get(ch) || 0) + 1);
    joint.set(c + ch, (joint.get(c + ch) || 0) + 1);
    n++;
  }
  let h = 0;
  for (const m of ctx.values()) {
    let tot = 0;
    for (const v of m.values()) tot += v;
    for (const v of m.values()) {
      const p = v / tot;
      h -= (tot / n) * p * Math.log2(p);
    }
  }
  return { h, n, contexts: ctx.size };
}

/* Backoff entropy rate: the average negative log-probability of each character
   under a context model fitted on the same text, backing off to shorter
   contexts when a context is too sparse to estimate. This is an in-sample
   estimate and therefore optimistic, but it does not collapse to zero the way
   a raw plug-in estimator does at order 5 on a 3,000-character corpus. */
export function entropyRate(text, order, minCount = 5) {
  const maps = new Map(), totals = new Map();
  const uni = new Map();
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    uni.set(ch, (uni.get(ch) || 0) + 1);
    total++;
    for (let k = 1; k <= order; k++) {
      if (i - k < 0) break;
      const ctx = text.slice(i - k, i);
      if (!maps.has(k)) maps.set(k, new Map());
      if (!totals.has(k)) totals.set(k, new Map());
      const mm = maps.get(k), tt = totals.get(k);
      if (!mm.has(ctx)) mm.set(ctx, new Map());
      mm.get(ctx).set(ch, (mm.get(ctx).get(ch) || 0) + 1);
      tt.set(ctx, (tt.get(ctx) || 0) + 1);
    }
  }
  const V = new Set([...text]).size;
  const alpha = 0.5;
  let sum = 0, n = 0, backedOff = 0;
  for (let i = 0; i < text.length; i++) {
    let k = Math.min(order, i);
    let ctx = text.slice(i - k, i);
    while (k > 0 && (totals.get(k).get(ctx) || 0) < minCount) {
      k--; ctx = text.slice(i - k, i);
    }
    if (k < Math.min(order, i)) backedOff++;
    const m = k > 0 ? maps.get(k).get(ctx) : uni;
    const tot = k > 0 ? totals.get(k).get(ctx) : total;
    const p = ((m.get(text[i]) || 0) + alpha) / (tot + alpha * V);
    sum += -Math.log2(p);
    n++;
  }
  return { h: sum / Math.max(1, n), backedOffShare: backedOff / Math.max(1, n) };
}

/* Index of coincidence, normalised so uniform random = 1 for an alphabet of
   size k. Raw IC for English is ~0.066; uniform 26 letters ~0.0385. */
export function indexOfCoincidence(text, alphabetSize = 26) {
  const letters = text.replace(/[^a-z]/g, "");
  const n = letters.length;
  if (n < 2) return 0;
  let s = 0;
  for (const v of countsOf(letters).values()) s += v * (v - 1);
  return (s / (n * (n - 1))) * alphabetSize;
}

export function letterFrequencies(text) {
  const letters = text.toLowerCase().replace(/[^a-z]/g, "");
  const c = countsOf(letters);
  const out = {};
  for (const ch of ALPHA) out[ch] = (c.get(ch) || 0) / Math.max(1, letters.length);
  return out;
}

/* ----------------------------- language model -----------------------------
   Character n-gram model with stupid backoff. Backoff is crude but honest and
   fast enough to run inside a click handler. */
export function trainLM(text, order = 4, alphabet = ALPHA + " ") {
  const allowed = new Set(alphabet);
  // Keep the canonical form lowercase, but accept an alphabet supplied in
  // either case. Without the second test, an uppercase alphabet filters out
  // every letter and trains a model that knows only spaces.
  const clean = [...text.toLowerCase()].filter((c) => allowed.has(c) || allowed.has(c.toUpperCase())).join("");
  const maps = new Map(); // context length -> Map(ctx -> Map(ch -> n))
  const totals = new Map();
  const uni = new Map();
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    uni.set(ch, (uni.get(ch) || 0) + 1);
    for (let k = 1; k <= order; k++) {
      if (i - k < 0) break;
      const ctx = clean.slice(i - k, i);
      if (!maps.has(k)) maps.set(k, new Map());
      const mm = maps.get(k);
      if (!mm.has(ctx)) mm.set(ctx, new Map());
      mm.get(ctx).set(ch, (mm.get(ctx).get(ch) || 0) + 1);
      totals.set(k + "|" + ctx, (totals.get(k + "|" + ctx) || 0) + 1);
    }
  }
  const V = alphabet.length;
  const total = clean.length;
  const cache = new Map();

  function score(ctx, ch) {
    // The corpus is lowercased when the counts are built. Lab 7 queries with
    // uppercase inscriptions, so both the character and the context must be
    // folded before lookup; otherwise every context misses and the model
    // degenerates to a near-uniform backoff.
    const lc = ch.toLowerCase();
    if (!allowed.has(ch) && !allowed.has(lc)) return -12;
    const c = ctx.toLowerCase();
    let penalty = 0;
    for (let k = Math.min(c.length, order); k >= 1; k--) {
      const mm = maps.get(k);
      if (!mm) continue;
      const key = c.slice(c.length - k);
      const m = mm.get(key);
      if (m && m.get(lc)) {
        return Math.log10(m.get(lc) / totals.get(k + "|" + key)) + penalty;
      }
      penalty += Math.log10(0.4);
    }
    return Math.log10(((uni.get(lc) || 0) + 0.1) / (total + 0.1 * V)) + penalty;
  }

  function logp(s) {
    let sum = 0;
    for (let i = 0; i < s.length; i++) {
      const ctx = s.slice(Math.max(0, i - order), i);
      sum += score(ctx, s[i]);
    }
    return sum;
  }

  function nextTop(ctx, k = 5) {
    const cands = [...alphabet].map((ch) => ({ ch, p: score(ctx, ch) }))
      .sort((a, b) => b.p - a.p).slice(0, k);
    const z = cands.reduce((s, c) => s + Math.pow(10, c.p), 0);
    return cands.map((c) => ({ ...c, prob: Math.pow(10, c.p) / z }));
  }

  return { order, alphabet, score, logp, nextTop, clean, size: total };
}

/* ----------------------------- restoration ----------------------------- */
/* Ranked fills for one masked span. `full` contains the span [start,end).
   Beam search per candidate length; final ranking scores the whole filled text
   so the right-hand context participates. */
export function restoreGap(full, start, end, lm, opts = {}) {
  const maxLen = opts.maxLen ?? 10;
  const beam = opts.beam ?? 8;
  const topK = opts.topK ?? 6;
  const lengthPenalty = opts.lengthPenalty ?? 0.0;
  const prefix = full.slice(0, start);
  const suffix = full.slice(end);
  const results = [];
  const lengths = opts.exactLen ? [opts.exactLen] : Array.from({ length: maxLen }, (_, i) => i + 1);

  for (const L of lengths) {
    let beams = [{ s: "", p: 0 }];
    for (let pos = 0; pos < L; pos++) {
      const next = [];
      for (const b of beams) {
        const ctx = (prefix + b.s).slice(-lm.order);
        for (const c of lm.nextTop(ctx, topK)) {
          next.push({ s: b.s + c.ch, p: b.p + c.p });
        }
      }
      next.sort((a, b) => b.p - a.p);
      beams = next.slice(0, beam);
    }
    for (const b of beams) {
      const text = prefix + b.s + suffix;
      results.push({ fill: b.s, text, score: lm.logp(text) + lengthPenalty * L, len: L });
    }
  }
  results.sort((a, b) => b.score - a.score);
  return results;
}

/* ----------------------------- substitution ----------------------------- */
export function randomSubstitutionKey(rng, alphabet = ALPHA) {
  const plain = shuffled([...alphabet], rng);
  const key = {};
  [...alphabet].forEach((c, i) => { key[c] = plain[i]; });
  return key;
}

export function inverseKey(key) {
  const inv = {};
  for (const [c, p] of Object.entries(key)) inv[p] = c;
  return inv;
}

export function applyKey(text, map) {
  return [...text].map((c) => map[c] ?? c).join("");
}

export function encryptSubstitution(text, plainToCipher) {
  return applyKey(text.toLowerCase(), plainToCipher);
}

/* Hill climbing with random restarts. Returns the best decoding and a
   per-restart trace, so the lab can show that success is not guaranteed. */
export function hillClimbSubstitution(cipher, lm, opts = {}) {
  const restarts = opts.restarts ?? 6;
  const iterations = opts.iterations ?? 900;
  const alphabet = opts.alphabet ?? ALPHA;
  const rng = opts.rng ?? mulberry32(7);
  const best = { score: -Infinity, text: "", key: null, restarts: [] };

  for (let r = 0; r < restarts; r++) {
    let key = randomSubstitutionKey(rng, alphabet);
    let text = applyKey(cipher, key);
    let score = lm.logp(text);
    const trace = [score];
    for (let it = 0; it < iterations; it++) {
      const a = Math.floor(rng() * alphabet.length);
      let b = Math.floor(rng() * alphabet.length);
      if (a === b) b = (b + 1) % alphabet.length;
      const ca = alphabet[a], cb = alphabet[b];
      const tmp = key[ca]; key[ca] = key[cb]; key[cb] = tmp;
      const cand = applyKey(cipher, key);
      const s = lm.logp(cand);
      if (s > score) {
        score = s; text = cand; trace.push(s);
      } else {
        const t2 = key[ca]; key[ca] = key[cb]; key[cb] = t2;
      }
    }
    best.restarts.push({ score, text, key: { ...key }, trace });
    if (score > best.score) { best.score = score; best.text = text; best.key = { ...key }; }
  }
  return best;
}

/* ----------------------------- polyalphabetic ----------------------------- */
export function vigenere(text, key, decrypt = false) {
  const a = ALPHA, k = key.toLowerCase().replace(/[^a-z]/g, "");
  let j = 0;
  return [...text.toLowerCase()].map((c) => {
    if (!a.includes(c)) return c;
    const shift = a.indexOf(k[j % k.length]) * (decrypt ? -1 : 1);
    j++;
    return a[(a.indexOf(c) + shift + 26) % 26];
  }).join("");
}

export function icByPeriod(cipher, maxK = 14) {
  const letters = cipher.toLowerCase().replace(/[^a-z]/g, "");
  const out = [];
  for (let k = 1; k <= maxK; k++) {
    let sum = 0;
    for (let c = 0; c < k; c++) {
      const col = [...letters].filter((_, i) => i % k === c).join("");
      sum += indexOfCoincidence(col);
    }
    out.push({ k, ic: sum / k });
  }
  return out;
}

export function kasiski(cipher, n = 3, limit = 12) {
  const t = cipher.toLowerCase().replace(/[^a-z]/g, "");
  const pos = new Map();
  for (let i = 0; i + n <= t.length; i++) {
    const g = t.slice(i, i + n);
    if (!pos.has(g)) pos.set(g, []);
    pos.get(g).push(i);
  }
  const hits = [];
  for (const [g, ps] of pos) {
    if (ps.length < 2) continue;
    const dists = [];
    for (let i = 1; i < ps.length; i++) dists.push(ps[i] - ps[0]);
    hits.push({ gram: g, positions: ps, distances: dists });
  }
  hits.sort((a, b) => b.positions.length - a.positions.length);
  return hits.slice(0, limit);
}

export const EN_FREQ = (() => {
  const p = [8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153,
    0.772, 4.025, 2.406, 6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056,
    2.758, 0.978, 2.360, 0.150, 1.974, 0.074];
  const out = {};
  [...ALPHA].forEach((c, i) => { out[c] = p[i] / 100; });
  return out;
})();

export function chiSquareShift(col) {
  const letters = col.toLowerCase().replace(/[^a-z]/g, "");
  const n = letters.length || 1;
  const c = countsOf(letters);
  let best = { shift: 0, chi: Infinity, text: "" };
  for (let s = 0; s < 26; s++) {
    let chi = 0;
    for (let i = 0; i < 26; i++) {
      const ch = ALPHA[i];
      const obs = (c.get(ALPHA[(i + s) % 26]) || 0) / n;
      const exp = EN_FREQ[ch];
      chi += Math.pow(obs - exp, 2) / exp;
    }
    if (chi < best.chi) best = { shift: s, chi, text: "" };
  }
  return best;
}

export function breakVigenere(cipher, keyLen) {
  const letters = cipher.toLowerCase().replace(/[^a-z]/g, "");
  let key = "";
  for (let c = 0; c < keyLen; c++) {
    const col = [...letters].filter((_, i) => i % keyLen === c).join("");
    key += ALPHA[chiSquareShift(col).shift];
  }
  return { key, plain: vigenere(cipher, key, true) };
}

/* ----------------------------- alignment ----------------------------- */
export function needlemanWunsch(a, b, opts = {}) {
  const match = opts.match ?? 2, mismatch = opts.mismatch ?? -1,
    gap = opts.gap ?? -1.5, eq = opts.eq ?? ((x, y) => x === y);
  const A = a.split(""), B = b.split("");
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const ptr = Array.from({ length: n + 1 }, () => new Int8Array(m + 1));
  for (let i = 1; i <= n; i++) { dp[i][0] = i * gap; ptr[i][0] = 1; }
  for (let j = 1; j <= m; j++) { dp[0][j] = j * gap; ptr[0][j] = 2; }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const d = dp[i - 1][j - 1] + (eq(A[i - 1], B[j - 1]) ? match : mismatch);
      const u = dp[i - 1][j] + gap;
      const l = dp[i][j - 1] + gap;
      let best = d, p = 0;
      if (u > best) { best = u; p = 1; }
      if (l > best) { best = l; p = 2; }
      dp[i][j] = best; ptr[i][j] = p;
    }
  }
  const pairs = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const p = ptr[i][j];
    if (i > 0 && j > 0 && p === 0) { pairs.push([i - 1, j - 1, A[i - 1] === B[j - 1]]); i--; j--; }
    else if (i > 0 && (j === 0 || p === 1)) { pairs.push([i - 1, -1, false]); i--; }
    else { pairs.push([-1, j - 1, false]); j--; }
  }
  pairs.reverse();
  return { score: dp[n][m], pairs, A, B };
}

/* ----------------------------- retrieval ----------------------------- */
export function tokenize(s) {
  return s.toLowerCase().split(/[^a-z]+/).filter(Boolean);
}

export function tfidf(docs) {
  const N = docs.length;
  const df = new Map();
  const tfs = docs.map((d) => {
    const m = new Map();
    for (const t of tokenize(d)) m.set(t, (m.get(t) || 0) + 1);
    for (const t of m.keys()) df.set(t, (df.get(t) || 0) + 1);
    return m;
  });
  const idf = new Map();
  for (const [t, n] of df) idf.set(t, Math.log((N + 1) / (n + 0.5)));
  const vecs = tfs.map((m) => {
    const v = new Map();
    let norm = 0;
    for (const [t, n] of m) {
      const w = (1 + Math.log(n)) * idf.get(t);
      v.set(t, w); norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
  });
  return { vecs, idf, df, N };
}

export function cosine(a, b) {
  let s = 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const [k, v] of small) if (big.has(k)) s += v * big.get(k);
  return s;
}

/* PPMI vectors reduced by a fixed random projection. Cheap, deterministic,
   and enough to show what "contextual embedding" means in a lab. */
export function ppmiEmbeddings(docs, dim = 24, window = 3, seed = 11) {
  const toks = docs.map(tokenize);
  const vocab = [...new Set(toks.flat())];
  const idx = new Map(vocab.map((w, i) => [w, i]));
  const V = vocab.length;
  const co = new Map();
  let total = 0;
  toks.forEach((ts) => {
    ts.forEach((w, i) => {
      for (let d = -window; d <= window; d++) {
        if (d === 0) continue;
        const j = i + d;
        if (j < 0 || j >= ts.length) continue;
        const key = idx.get(w) + "," + idx.get(ts[j]);
        co.set(key, (co.get(key) || 0) + 1);
        total++;
      }
    });
  });
  const row = new Map(), col = new Map();
  for (const [k, n] of co) {
    const [i, j] = k.split(",").map(Number);
    row.set(i, (row.get(i) || 0) + n);
    col.set(j, (col.get(j) || 0) + n);
  }
  const rng = mulberry32(seed);
  const R = Array.from({ length: dim }, () => Array.from({ length: V }, () => rng() * 2 - 1));
  const vecs = new Map();
  vocab.forEach((w, i) => {
    const v = new Float64Array(dim);
    for (let d = 0; d < dim; d++) {
      let s = 0;
      for (let j = 0; j < V; j++) {
        const n = co.get(i + "," + j) || 0;
        if (!n) continue;
        const pmi = Math.log(n * total / (row.get(i) * col.get(j)));
        s += Math.max(0, pmi) * R[d][j];
      }
      v[d] = s;
    }
    let norm = Math.hypot(...v) || 1;
    for (let d = 0; d < dim; d++) v[d] /= norm;
    vecs.set(w, v);
  });
  return { vocab, vecs, dim };
}

export function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/* ----------------------------- search ----------------------------- */
export function topK(list, k, key = (x) => x.score) {
  return list.slice().sort((a, b) => key(b) - key(a)).slice(0, k);
}

/* ----------------------------- canvas ----------------------------- */
function prep(canvas, w, h) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(240, Math.round(w || rect.width));
  const H = Math.max(80, Math.round(h || 140));
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.height = H + "px";
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W, H };
}

export function drawBars(canvas, labels, values, opts = {}) {
  const { ctx, W, H } = prep(canvas, 0, opts.height || 150);
  ctx.clearRect(0, 0, W, H);
  const pad = { l: 34, r: 8, t: 10, b: 26 };
  const max = opts.max ?? Math.max(0.0001, ...values);
  const n = values.length;
  const bw = (W - pad.l - pad.r) / n;
  ctx.strokeStyle = "#2e363e"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, H - pad.b); ctx.lineTo(W - pad.r, H - pad.b); ctx.stroke();
  values.forEach((v, i) => {
    const h = (v / max) * (H - pad.t - pad.b);
    const x = pad.l + i * bw + 2;
    ctx.fillStyle = (opts.colors && opts.colors[i]) || "#6fc7a6";
    ctx.fillRect(x, H - pad.b - h, Math.max(1, bw - 4), h);
    if (labels) {
      ctx.fillStyle = "#8b979f"; ctx.font = "9px ui-monospace, monospace"; ctx.textAlign = "center";
      if (n <= 26 || i % Math.ceil(n / 20) === 0) ctx.fillText(String(labels[i]), x + bw / 2, H - 9);
    }
  });
  ctx.fillStyle = "#8b979f"; ctx.font = "9px ui-monospace, monospace"; ctx.textAlign = "right";
  ctx.fillText(max.toFixed(opts.digits ?? 2), pad.l - 3, pad.t + 8);
}

export function drawLine(canvas, series, opts = {}) {
  const { ctx, W, H } = prep(canvas, 0, opts.height || 150);
  ctx.clearRect(0, 0, W, H);
  const pad = { l: 36, r: 10, t: 10, b: 22 };
  const all = series.flatMap((s) => s.data);
  const min = Math.min(...all), max = Math.max(...all);
  const xmax = Math.max(...series.map((s) => s.data.length));
  ctx.strokeStyle = "#2e363e";
  ctx.beginPath(); ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, H - pad.b); ctx.lineTo(W - pad.r, H - pad.b); ctx.stroke();
  series.forEach((s) => {
    ctx.strokeStyle = s.color || "#6fc7a6"; ctx.lineWidth = 1.6; ctx.beginPath();
    s.data.forEach((v, i) => {
      const x = pad.l + (i / Math.max(1, xmax - 1)) * (W - pad.l - pad.r);
      const y = H - pad.b - ((v - min) / Math.max(1e-9, max - min)) * (H - pad.t - pad.b);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  });
  ctx.fillStyle = "#8b979f"; ctx.font = "9px ui-monospace, monospace"; ctx.textAlign = "right";
  ctx.fillText(max.toFixed(2), pad.l - 3, pad.t + 8);
  ctx.fillText(min.toFixed(2), pad.l - 3, H - pad.b);
}

export function drawHeatmap(canvas, matrix, opts = {}) {
  const rows = matrix.length, cols = matrix[0]?.length || 0;
  const { ctx, W, H } = prep(canvas, 0, opts.height || 240);
  ctx.clearRect(0, 0, W, H);
  const pad = { l: opts.labelW || 64, r: 6, t: 6, b: opts.labelH || 46 };
  const cw = (W - pad.l - pad.r) / Math.max(1, cols);
  const ch = (H - pad.t - pad.b) / Math.max(1, rows);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const v = Math.max(0, Math.min(1, matrix[i][j]));
      const r = Math.round(18 + v * 200), g = Math.round(28 + v * 150), b = Math.round(34 + v * 90);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(pad.l + j * cw, pad.t + i * ch, Math.ceil(cw) - 1, Math.ceil(ch) - 1);
    }
  }
  ctx.fillStyle = "#8b979f"; ctx.font = "9px ui-monospace, monospace";
  if (opts.colLabels) {
    ctx.textAlign = "center";
    opts.colLabels.forEach((t, j) => {
      ctx.save();
      ctx.translate(pad.l + j * cw + cw / 2, H - pad.b + 12);
      ctx.rotate(-Math.PI / 4);
      ctx.fillText(t, 0, 0);
      ctx.restore();
    });
  }
  if (opts.rowLabels) {
    ctx.textAlign = "right";
    opts.rowLabels.forEach((t, i) => ctx.fillText(t, pad.l - 6, pad.t + i * ch + ch / 2 + 3));
  }
}

/* ----------------------------- formatting ----------------------------- */
export function pct(x, d = 1) { return (100 * x).toFixed(d) + "%"; }
export function f3(x) { return Number(x).toFixed(3); }
export function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
export function el(id) { return document.getElementById(id); }
export function on(id, ev, fn) { const e = el(id); if (e) e.addEventListener(ev, fn); }
export function html(id, s) { const e = el(id); if (e) e.innerHTML = s; }
export function text(id, s) { const e = el(id); if (e) e.textContent = s; }
