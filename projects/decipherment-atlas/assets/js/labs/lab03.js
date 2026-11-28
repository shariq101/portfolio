import { ENGLISH, GETTYSBURG } from "../data/corpora.js";
import {
  ALPHA, vigenere, icByPeriod, indexOfCoincidence, kasiski, breakVigenere,
  chiSquareShift, mulberry32, drawBars, el, text, pct
} from "./core.js";

const status = el("l3-status");
let state = { plain: "", cipher: "", key: "" };

function randomKey(n, seed = 5) {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => ALPHA[Math.floor(rng() * 26)]).join("");
}

function clean(s) {
  return [...s.toLowerCase()].filter((c) => ALPHA.includes(c) || c === " ").join("").replace(/\s+/g, " ");
}

function makePlain(n) {
  const src = clean(ENGLISH + " " + GETTYSBURG).slice(0, Math.max(n, 200));
  let out = "";
  let i = 0;
  while (out.length < n) {
    out += src[i % src.length];
    i++;
    if (i > src.length) break;
  }
  return out.slice(0, n);
}

function gcd(a, b) { while (b) { [a, b] = [b, a % b]; } return a; }

function encrypt() {
  const n = +el("l3-len").value;
  const klen = +el("l3-keylen").value;
  let key = el("l3-key").value.replace(/[^a-z]/gi, "").toLowerCase();
  if (key.length !== klen) { key = randomKey(klen, 13 + klen); el("l3-key").value = key; }
  const plain = makePlain(n);
  const cipher = vigenere(plain, key);
  state = { plain, cipher, key };
  text("l3-cmeta", n + " chars · key length " + key.length);
  el("l3-cipher").textContent = cipher;
  text("l3-ic", indexOfCoincidence(cipher).toFixed(2));
  text("l3-est", "—"); text("l3-rkey", "—"); text("l3-acc", "—");
  el("l3-out").textContent = "";
  el("l3-kasiski").querySelector("tbody").innerHTML = `<tr><td colspan="4" class="l">Press “Find period”.</td></tr>`;
  status.textContent = "encrypted";
}

function findPeriod() {
  if (!state.cipher) encrypt();
  const raw = icByPeriod(state.cipher, 14);
  const vals = raw.map((r) => r.ic);
  // A multiple of the true period also yields a high IC (k = 10 for a key of
  // 5). Prefer the smallest period within 5% of the peak, not the argmax.
  const peak = Math.max(...vals);
  let best = vals.findIndex((v, i) => i >= 1 && v >= peak * 0.95);
  if (best < 0) best = vals.indexOf(peak);
  const k = raw[best].k;
  text("l3-est", k + " (true " + state.key.length + ")");
  drawBars(el("l3-chart"), vals.map((_, i) => i + 1), vals, {
    height: 150, max: Math.max(...vals) * 1.05, digits: 2,
    colors: vals.map((v, i) => (i === best ? "#a3581c" : "#6fc7a6"))
  });
  const ks = kasiski(state.cipher, 3, 8);
  const tb = el("l3-kasiski").querySelector("tbody");
  tb.innerHTML = ks.map((h) => {
    const g = h.distances.reduce((a, b) => gcd(a, b));
    return `<tr><td>${h.gram}</td><td class="l">${h.positions.slice(0, 4).join(", ")}${h.positions.length > 4 ? "…" : ""}</td><td>${h.distances.slice(0, 5).join(", ")}</td><td>${g > 1 ? g : "—"}</td></tr>`;
  }).join("") || `<tr><td colspan="4" class="l">No repeated trigrams in this text.</td></tr>`;
  status.textContent = "period estimated";
}

function breakIt() {
  if (!state.cipher) encrypt();
  const klen = state.key.length;
  const { key, plain } = breakVigenere(state.cipher, klen);
  text("l3-rkey", key);
  let ok = 0, n = 0;
  for (let i = 0; i < Math.min(plain.length, state.plain.length); i++) {
    if (state.plain[i] === " ") continue;
    n++; if (plain[i] === state.plain[i]) ok++;
  }
  text("l3-acc", "accuracy " + pct(n ? ok / n : 0, 1));
  el("l3-out").textContent = plain;
  const matches = [...key].map((c, i) => c === state.key[i]);
  status.textContent = matches.every(Boolean) ? "key recovered exactly" : "key partly recovered (" + matches.filter(Boolean).length + "/" + klen + ")";
}

function tryMono() {
  if (!state.cipher) encrypt();
  const { shift } = chiSquareShift(state.cipher);
  const guess = ALPHA[shift];
  const decoded = vigenere(state.cipher, guess, true);
  el("l3-mono").textContent = decoded.slice(0, 420);
  status.textContent = "best single shift: " + guess + " (this is not a solution)";
}

el("l3-keylen").addEventListener("input", () => {
  const n = +el("l3-keylen").value;
  el("l3-keylenv").textContent = n;
  el("l3-key").value = randomKey(n, 13 + n);
  encrypt();
});
el("l3-len").addEventListener("input", () => { el("l3-lenv").textContent = el("l3-len").value; encrypt(); });
el("l3-key").addEventListener("change", encrypt);
el("l3-gen").addEventListener("click", encrypt);
el("l3-period").addEventListener("click", findPeriod);
el("l3-break").addEventListener("click", breakIt);
el("l3-trymono").addEventListener("click", tryMono);

encrypt();
