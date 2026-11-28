/* Shared helpers. Every figure is drawn from the bundle selected in the masthead. */
const MODEL = (() => {
  const q = new URLSearchParams(location.search).get('model');
  if (q === '3b' || q === '05b') return q;
  try { return localStorage.getItem('carto.model') === '3b' ? '3b' : '05b'; } catch (e) { return '05b'; }
})();
const IS_3B = MODEL === '3b';
const BUNDLE_FILE = IS_3B ? 'data/bundle3b.json' : 'data/bundle.json';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = (x, d = 2) => (x === null || x === undefined || Number.isNaN(x)) ? '—'
  : Number(x).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const pct = (x, d = 1) => (x === null || x === undefined || !Number.isFinite(+x)) ? '—' : `${(100 * x).toFixed(d)}%`;
const sci = (x, d = 2) => (x === null || x === undefined) ? '—'
  : (Math.abs(x) >= 0.01 || x === 0) ? Number(x).toFixed(d) : Number(x).toExponential(1);

/* One hue per domain, golden-angle so neighbours in the list are far apart. */
const HUES = {};
function domColor(name) {
  if (!(name in HUES)) {
    const keys = (window.__domains || []);
    let i = keys.indexOf(name);
    if (i < 0) i = Object.keys(HUES).length + 3;
    const h = (i * 137.508 + 168) % 360;
    HUES[name] = `hsl(${h.toFixed(0)} 34% 40%)`;
  }
  return HUES[name];
}
const domainShort = (s) => (s || '').replace(/_/g, ' ');

function b64bytes(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64bits(s, n) {
  const bytes = b64bytes(s), out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (bytes[i >> 3] >> (7 - (i & 7))) & 1;
  return out;
}

function setup(cv, h) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth || cv.parentElement.clientWidth || 640;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.height = h + 'px';
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

const INK = '#171410', MUTED = '#6f6558', RULE = '#ded3c1', TEAL = '#0f6f66',
  RUST = '#a8481f', GOLD = '#a8801f', VIOLET = '#5b4b8a', PAPER = '#fffdf8';

function label(ctx, s, x, y, o = {}) {
  ctx.save();
  ctx.font = `${o.size || 11}px ${o.mono ? 'ui-monospace, Menlo, monospace' : 'Inter, system-ui, sans-serif'}`;
  ctx.fillStyle = o.color || MUTED;
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.base || 'alphabetic';
  ctx.fillText(s, x, y);
  ctx.restore();
}

function axis(ctx, x0, y0, x1, y1, o = {}) {
  ctx.save();
  ctx.strokeStyle = o.color || RULE; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
  if (o.y !== false) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); ctx.stroke(); }
  ctx.restore();
}

let TIP;
function tip() {
  if (!TIP) { TIP = document.createElement('div'); TIP.className = 'tip'; document.body.appendChild(TIP); }
  return TIP;
}
function showTip(ev, html) {
  const t = tip(); t.innerHTML = html; t.classList.add('on');
  const pad = 14;
  let x = ev.clientX + pad, y = ev.clientY + pad;
  const r = t.getBoundingClientRect();
  if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - pad;
  if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - pad;
  t.style.left = x + 'px'; t.style.top = y + 'px';
}
function hideTip() { tip().classList.remove('on'); }

/* Median peak share and the share of neurons peaking in a decade, from the packed histogram. */
function peakStats(cov) {
  const h = cov && cov.share_hist;
  if (!h || !h.counts) return { median: null, midFrac: null };
  const total = h.counts.reduce((a, b) => a + b, 0);
  let cum = 0, median = null;
  h.counts.forEach((c, i) => {
    if (median === null && c > 0 && cum + c >= total / 2) {
      const frac = (total / 2 - cum) / c;
      median = Math.exp(Math.log(h.edges[i]) + frac * (Math.log(h.edges[i + 1]) - Math.log(h.edges[i])));
    }
    cum += c;
  });
  const mid = h.counts.reduce((a, c, i) => a + (h.edges[i] >= 0.001 && h.edges[i] < 0.1 ? c : 0), 0);
  return { median, midFrac: mid / (total || 1) };
}

function mountModelSwitch() {
  const head = $('header.masthead');
  if (!head || head.querySelector('.modelswitch') || /scale\.html$/.test(location.pathname)) return;
  const box = document.createElement('div');
  box.className = 'modelswitch';
  box.innerHTML = `<span>model</span>
    <a href="?model=05b" class="${IS_3B ? '' : 'on'}" data-model="05b">0.5B</a>
    <a href="?model=3b" class="${IS_3B ? 'on' : ''}" data-model="3b">3B</a>`;
  box.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    try { localStorage.setItem('carto.model', a.dataset.model); } catch (e) {}
  }));
  head.insertBefore(box, head.querySelector('nav'));
  if (IS_3B) {
    $$('nav a, a.brand').forEach(a => {
      const href = a.getAttribute('href');
      if (href && !href.includes('model=')) a.setAttribute('href', href + '?model=3b');
    });
  }
}

async function boot(page) {
  const B = await fetch(BUNDLE_FILE).then(r => r.json());
  window.B = B;
  window.__domains = (B.topics && B.topics.domains) || [];
  window.__model = MODEL;
  mountModelSwitch();
  if (B.meta && B.meta.model) document.title = document.title.replace(/Qwen2\.5-0\.5B/g, B.meta.model);
  $$('[data-bundle]').forEach(el => { el.textContent = 'site/' + BUNDLE_FILE; });
  $$('nav a').forEach(a => {
    if (a.getAttribute('href') === page) a.classList.add('on');
  });
  $$('[data-fill]').forEach(el => {
    const path = el.dataset.fill.split('.');
    let v = B; for (const p of path) v = (v == null ? null : v[p]);
    if (v !== null && v !== undefined) {
      el.textContent = el.dataset.fmt === 'pct' ? pct(v) : el.dataset.fmt === 'int'
        ? fmt(v, 0) : (typeof v === 'number' ? fmt(v, el.dataset.dp ? +el.dataset.dp : 2) : v);
    }
  });
  document.body.dataset.model = MODEL;
  const prog = $('#prog');
  if (prog) addEventListener('scroll', () => {
    const h = document.documentElement;
    prog.style.width = (100 * h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) + '%';
  }, { passive: true });
  return B;
}

function histogram(ctx, values, x, y, w, h, o = {}) {
  const bins = o.bins || 24;
  let lo = o.lo !== undefined ? o.lo : Math.min(...values);
  let hi = o.hi !== undefined ? o.hi : Math.max(...values);
  if (hi <= lo) hi = lo + 1;
  const counts = new Array(bins).fill(0);
  for (const v of values) {
    let k = Math.floor((v - lo) / (hi - lo) * bins);
    k = Math.max(0, Math.min(bins - 1, k));
    counts[k]++;
  }
  const mx = Math.max(1, ...counts);
  const bw = w / bins;
  counts.forEach((c, i) => {
    const bh = (c / mx) * h;
    ctx.fillStyle = o.color || TEAL;
    ctx.globalAlpha = o.alpha || 0.85;
    ctx.fillRect(x + i * bw + 0.5, y + h - bh, Math.max(1, bw - 1), bh);
  });
  ctx.globalAlpha = 1;
  return { counts, lo, hi, mx };
}
