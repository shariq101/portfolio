import { ENGLISH, GETTYSBURG } from "../data/corpora.js";
import {
  trainLM, ALPHA, mulberry32, shuffled, applyKey, randomSubstitutionKey,
  hillClimbSubstitution, drawLine, drawBars, el, text, pct
} from "./core.js";

const LM = trainLM(ENGLISH + " " + GETTYSBURG + " " + ENGLISH, 5, ALPHA + " ");
const status = el("l2-status");

let state = { plain: "", cipher: "", key: null, best: null };

function clean(s) {
  return [...s.toLowerCase()].filter((c) => ALPHA.includes(c) || c === " ").join("").replace(/\s+/g, " ");
}

function makePlain(n) {
  // A contiguous slice of real English. An earlier version stepped through the
  // corpus every seventh character, which destroyed the n-gram structure and
  // made the cipher unbreakable for reasons that had nothing to do with the
  // cipher. Vary the offset by length so the sweep does not reuse one prefix.
  const src = clean(ENGLISH + " " + GETTYSBURG + " " + ENGLISH);
  const maxStart = Math.max(0, src.length - n - 5);
  const start = maxStart ? (n * 37) % maxStart : 0;
  return src.slice(start, start + n).trim();
}

function newCipher() {
  const n = +el("l2-len").value;
  const plain = makePlain(n);
  const key = randomSubstitutionKey(mulberry32(Date.now() % 100000), ALPHA); // plain -> cipher
  const cipher = applyKey(plain, key);
  state = { plain, cipher, key, best: null };
  text("l2-ciphermeta", plain.length + " plaintext chars");
  el("l2-cipher").textContent = cipher;
  el("l2-out").innerHTML = "";
  el("l2-key").innerHTML = "";
  text("l2-acc", "—"); text("l2-words", "—"); text("l2-score", "—");
  status.textContent = "cipher generated";
  drawBars(el("l2-chart"), null, new Array(20).fill(0.01), { height: 150, max: 1 });
}

function accuracy(decoded, plain) {
  let ok = 0, n = 0;
  for (let i = 0; i < Math.min(decoded.length, plain.length); i++) {
    if (plain[i] === " ") continue;
    n++;
    if (decoded[i] === plain[i]) ok++;
  }
  return n ? ok / n : 0;
}

function wordsExact(decoded, plain) {
  const a = decoded.split(/\s+/), b = plain.split(/\s+/);
  let ok = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) ok++;
  return b.length ? ok / b.length : 0;
}

function renderKey(bestKey) {
  // bestKey maps cipher->plain; invert to show cipher -> plain
  const wrap = el("l2-key");
  wrap.innerHTML = "";
  for (const c of ALPHA) {
    const p = bestKey[c] || "·";
    const d = document.createElement("div");
    d.innerHTML = `<b>${p}</b>${c}`;
    wrap.appendChild(d);
  }
}

function highlight(decoded, plain) {
  let out = "";
  for (let i = 0; i < decoded.length; i++) {
    const ch = decoded[i];
    if (ch === " ") { out += " "; continue; }
    const ok = plain[i] === ch;
    const safe = ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === "&" ? "&amp;" : ch;
    out += ok ? `<span class="hit">${safe}</span>` : `<span class="miss">${safe}</span>`;
  }
  return out;
}

function breakIt() {
  if (!state.cipher) newCipher();
  const restarts = +el("l2-restarts").value;
  status.textContent = "searching…";
  el("l2-break").disabled = true;
  setTimeout(() => {
    const t0 = performance.now();
    const best = hillClimbSubstitution(state.cipher, LM, {
      restarts, iterations: 700, rng: mulberry32(31)
    });
    state.best = best;
    const acc = accuracy(best.text, state.plain);
    text("l2-acc", pct(acc, 1));
    text("l2-words", pct(wordsExact(best.text, state.plain), 1));
    text("l2-score", best.score.toFixed(1));
    el("l2-out").innerHTML = highlight(best.text, state.plain);
    renderKey(best.key);
    const series = [0, 1, 2].filter((i) => best.restarts[i]).map((i) => ({
      data: best.restarts[i].trace,
      color: i === 0 ? "#a3581c" : "#4b5a63"
    }));
    series.unshift({ data: best.restarts[0].trace, color: "#6fc7a6" });
    drawLine(el("l2-chart"), series, { height: 150 });
    status.textContent = `done in ${Math.round(performance.now() - t0)} ms`;
    el("l2-break").disabled = false;
  }, 30);
}

function sweep() {
  status.textContent = "sweeping…";
  const lengths = [80, 160, 320, 640];
  const rows = [];
  let li = 0;
  function step() {
    if (li >= lengths.length) {
      const tb = el("l2-sweep-table").querySelector("tbody");
      tb.innerHTML = rows.map((r) =>
        `<tr><td>${r.n}</td><td>${pct(r.acc, 1)}</td><td>3</td><td>${pct(r.best, 1)}</td></tr>`
      ).join("");
      status.textContent = "sweep complete";
      return;
    }
    const n = lengths[li++];
    const lt = el("l2-len");
    lt.value = n; el("l2-lenv").textContent = n;
    let accs = [], best = 0;
    for (let t = 0; t < 3; t++) {
      const plain = makePlain(n);
      const key = randomSubstitutionKey(mulberry32(1000 + n + t * 17), ALPHA);
      const cipher = applyKey(plain, key);
      const r = hillClimbSubstitution(cipher, LM, { restarts: 2, iterations: 260, rng: mulberry32(7 + t) });
      const a = accuracy(r.text, plain);
      accs.push(a); best = Math.max(best, a);
    }
    rows.push({ n, acc: accs.reduce((s, x) => s + x, 0) / accs.length, best });
    status.textContent = "sweeping… " + li + "/" + lengths.length;
    setTimeout(step, 20);
  }
  step();
}

el("l2-len").addEventListener("input", () => { el("l2-lenv").textContent = el("l2-len").value; });
el("l2-restarts").addEventListener("input", () => { el("l2-restartsv").textContent = el("l2-restarts").value; });
el("l2-gen").addEventListener("click", newCipher);
el("l2-break").addEventListener("click", breakIt);
el("l2-sweep").addEventListener("click", sweep);

newCipher();
