/* ============================================================
   data.js — every number on this site, in one place.
   All figures transcribed from arXiv:2609.24974v1
   ("Harness-Zero: Harness Distillation via Agent-as-Harness").
   Nothing here is estimated. Derived aggregates are computed,
   never typed in by hand.
   ============================================================ */

const HZ = {};

/* ---------- Table 1: inference-time comparison (pass@1 %, AppWorld: SGC %) ---------- */
HZ.table1 = [
  { bench: "SpreadsheetBench", model: "DeepSeek-V4-Pro", h: 76.0, hs: 77.0, agentsEmpty: 78.0, agentsK: 86.0 },
  { bench: "SpreadsheetBench", model: "GPT-5.6 Sol",     h: 83.0, hs: 84.0, agentsEmpty: 83.0, agentsK: 88.0 },
  { bench: "AppWorld",         model: "DeepSeek-V4-Pro", h: 75.0, hs: 91.1, agentsEmpty: 76.8, agentsK: 89.3 },
  { bench: "AppWorld",         model: "GPT-5.6 Sol",     h: 96.4, hs: 94.6, agentsEmpty: 94.6, agentsK: 96.4 },
  { bench: "USPTO",            model: "DeepSeek-V4-Pro", h: 31.0, hs: 56.0, agentsEmpty: 30.0, agentsK: 60.0 },
  { bench: "USPTO",            model: "GPT-5.6 Sol",     h: 50.0, hs: 66.0, agentsEmpty: 53.0, agentsK: 67.0 },
];
HZ.table1Avg = { h: 68.6, hs: 78.1, agentsEmpty: 69.2, agentsK: 81.1,
                 relHs: 22.5, relEmpty: 1.0, relK: 27.6 };

/* ---------- Table 2: distillation (Qwen3.5-9B, pass@1 / SGC) ---------- */
HZ.table2 = [
  { setting: "mini-SWE-agent (h)",           sb: 31.0, aw: 26.8, uspto: 12.0, grp: "base" },
  { setting: "meta-harness (h*)",            sb: 39.0, aw: 48.2, uspto: 38.0, grp: "base" },
  { setting: "DeepAgents",                   sb: 35.0, aw: 19.6, uspto: 7.0,  grp: "base" },
  { setting: "Claude Code",                  sb: 31.0, aw: 10.7, uspto: 6.0,  grp: "base" },
  { setting: "Harness-Zero (h)",             sb: 44.0, aw: 58.9, uspto: 30.0, grp: "distilled" },
];
HZ.table2Counts = [
  { n: "Qwen3.5-9B under h", v: 23.3 },
  { n: "Qwen3.5-9B under h*", v: 41.7 },
  { n: "Harness-Zero under h", v: 44.3 },
];

/* ---------- Table 3: alternative distillation signals (USPTO) ---------- */
HZ.table3 = [
  { src: "Base (untrained)",              collection: null,  test: 12.0, fam: "base" },
  { src: "Teacher rollout",               collection: 52.0,  test: 12.0, fam: "direct" },
  { src: "Teacher under h*",              collection: 62.0,  test: 3.0,  fam: "direct" },
  { src: "Student under h*",              collection: 39.4,  test: 12.0, fam: "direct" },
  { src: "Review with empty K",           collection: 44.2,  test: 11.0, fam: "review" },
  { src: "Review with oracle answer",     collection: 98.6,  test: 15.0, fam: "review" },
  { src: "Harness-Zero (K)",              collection: 59.4,  test: 30.0, fam: "review" },
];

/* ---------- Table 4 / 9 / 10 / 11: 28 harness-exclusive behaviours ---------- */
HZ.patterns = [
  // SpreadsheetBench — 18
  { d: "SpreadsheetBench", s: "Memory",     p: "Edit existing workbook",        hit: 31, n: 34 },
  { d: "SpreadsheetBench", s: "Memory",     p: "Assert workbook structure",     hit: 20, n: 27 },
  { d: "SpreadsheetBench", s: "Memory",     p: "Avoid fragile coordinates",     hit: 19, n: 19 },
  { d: "SpreadsheetBench", s: "Memory",     p: "Save requested workbook",       hit: 14, n: 14 },
  { d: "SpreadsheetBench", s: "Skill",      p: "Inspect before editing",        hit: 32, n: 32 },
  { d: "SpreadsheetBench", s: "Skill",      p: "Inspect target/examples",       hit: 14, n: 18 },
  { d: "SpreadsheetBench", s: "Skill",      p: "Use solution.py",               hit: 53, n: 76 },
  { d: "SpreadsheetBench", s: "Skill",      p: "Execute final script",          hit: 52, n: 75 },
  { d: "SpreadsheetBench", s: "Skill",      p: "Read cached formulas",          hit: 28, n: 43 },
  { d: "SpreadsheetBench", s: "Skill",      p: "Normalize matching keys",       hit: 6,  n: 10 },
  { d: "SpreadsheetBench", s: "Skill",      p: "Use closed target ranges",      hit: 30, n: 32 },
  { d: "SpreadsheetBench", s: "Skill",      p: "Reload saved workbook",         hit: 17, n: 17 },
  { d: "SpreadsheetBench", s: "Middleware", p: "Protect pre-filled cells",      hit: 24, n: 26 },
  { d: "SpreadsheetBench", s: "Middleware", p: "Write computed literals",       hit: 19, n: 21 },
  { d: "SpreadsheetBench", s: "Middleware", p: "Populate answer range",         hit: 28, n: 30 },
  { d: "SpreadsheetBench", s: "Middleware", p: "Scan range after save",         hit: 20, n: 24 },
  { d: "SpreadsheetBench", s: "Middleware", p: "Check output existence",        hit: 16, n: 16 },
  { d: "SpreadsheetBench", s: "Middleware", p: "Stop after delivery",           hit: 21, n: 28 },
  // USPTO — 6
  { d: "USPTO", s: "Skill",      p: "Parse product with RDKit first", hit: 23, n: 23 },
  { d: "USPTO", s: "Skill",      p: "Enumerate candidate sets",       hit: 59, n: 88 },
  { d: "USPTO", s: "Tool",       p: "Validate with RDKit",            hit: 60, n: 60 },
  { d: "USPTO", s: "Tool",       p: "Canonicalize SMILES",            hit: 73, n: 73 },
  { d: "USPTO", s: "Skill",      p: "Check heavy-atom coverage",      hit: 40, n: 54 },
  { d: "USPTO", s: "Middleware", p: "Validate the final answer",      hit: 45, n: 47 },
  // AppWorld — 4
  { d: "AppWorld", s: "Skill",      p: "Retrieve complete pages",     hit: 21, n: 53 },
  { d: "AppWorld", s: "Skill",      p: "Read back mutations",         hit: 6,  n: 12 },
  { d: "AppWorld", s: "Middleware", p: "Avoid repeated failed calls", hit: 22, n: 31 },
  { d: "AppWorld", s: "Middleware", p: "Choose action vs. answer",    hit: 24, n: 33 },
];

/* ---------- Table 8: capability frontier on USPTO ---------- */
HZ.table8 = [
  { model: "GPT-5.6 Sol",        tier: 4, h: 50.0, hs: 66.0, emp: 53.0, k: 67.0 },
  { model: "DeepSeek-V4-Pro",    tier: 3, h: 31.0, hs: 56.0, emp: 30.0, k: 60.0 },
  { model: "DeepSeek-V4-Flash",  tier: 2, h: 33.0, hs: 58.0, emp: 32.3, k: 57.0 },
  { model: "Qwen3.6-35B-A3B",    tier: 1, h: 16.0, hs: 48.0, emp: 12.0, k: 36.0 },
];

/* ---------- Training / cost facts ---------- */
HZ.facts = {
  loraRank: 32, loraAlpha: 32, batch: 8, seqLen: 65536, epochs: 2,
  lrPeak: "2e-4", lrFloor: "1e-6", warmup: "5%", seed: 42,
  trajectories: { SpreadsheetBench: 487, AppWorld: 282, USPTO: 500 },
  replaceBudget: { SpreadsheetBench: 5, AppWorld: 3, USPTO: 5 },
  latency: { h: 100.1, agentAsHarness: 237.2, ratio: 2.4 },
  components: { SpreadsheetBenchK: 8, AppWorldK: 6, USPTOK: 13,
                SpreadsheetBenchPatterns: 18, AppWorldPatterns: 4, USPTOPatterns: 6 },
  splits: {
    SpreadsheetBench: { train: 300, test: 100 },
    AppWorld: { train: 147, test: 168, scenarios: 56 },
    USPTO: { train: 500, test: 100, classes: 10 },
  },
};

/* ---------- derived helpers ---------- */
HZ.pct = (h, n) => (100 * h) / n;
HZ.mean = a => a.reduce((x, y) => x + y, 0) / a.length;

HZ.recoveryByDomain = () => {
  const out = {};
  ["SpreadsheetBench", "USPTO", "AppWorld"].forEach(d => {
    const rows = HZ.patterns.filter(r => r.d === d);
    out[d] = { n: rows.length, mean: HZ.mean(rows.map(r => HZ.pct(r.hit, r.n))) };
  });
  return out;
};

/* per-pattern mean = 82.3% (the paper's average); pooled = 80.4%.
   Both are computed here so students can see the difference. */
HZ.recovery = () => {
  const hits = HZ.patterns.reduce((a, r) => a + r.hit, 0);
  const supp = HZ.patterns.reduce((a, r) => a + r.n, 0);
  return {
    perPattern: HZ.mean(HZ.patterns.map(r => HZ.pct(r.hit, r.n))),
    pooled: (100 * hits) / supp,
    hits, supp, count: HZ.patterns.length,
  };
};

HZ.bySource = () => {
  const m = {};
  HZ.patterns.forEach(r => {
    m[r.s] = m[r.s] || { n: 0, sum: 0 };
    m[r.s].n++;
    m[r.s].sum += HZ.pct(r.hit, r.n);
  });
  Object.keys(m).forEach(k => (m[k].mean = m[k].sum / m[k].n));
  return m;
};

/* ---------- week / page manifest (drives nav + next/prev) ---------- */
HZ.pages = [
  { id: "index",   href: "index.html",   n: "",   t: "Overview",                 g: "Start" },
  { id: "syllabus",href: "syllabus.html",n: "",   t: "Syllabus & assessment",     g: "Start" },

  { id: "w01", href: "w01-agent-loop.html",       n: "01", t: "Agents, policies, harnesses", g: "Part I · Foundations" },
  { id: "w02", href: "w02-action-space.html",     n: "02", t: "Action spaces & tools",       g: "Part I · Foundations" },
  { id: "w03", href: "w03-context.html",          n: "03", t: "Context, memory, skills",     g: "Part I · Foundations" },
  { id: "w04", href: "w04-harness-evolution.html",n: "04", t: "Harness optimization",        g: "Part I · Foundations" },
  { id: "w05", href: "w05-sft.html",              n: "05", t: "Supervised fine-tuning",      g: "Part I · Foundations" },
  { id: "w06", href: "w06-distillation.html",     n: "06", t: "Distillation signals",        g: "Part I · Foundations" },

  { id: "p1", href: "paper-framing.html",   n: "07", t: "The framing, paragraph by paragraph", g: "Part II · The Paper" },
  { id: "p2", href: "paper-method.html",    n: "08", t: "Agent-as-harness, line by line",       g: "Part II · The Paper" },
  { id: "p3", href: "paper-inference.html", n: "09", t: "Table 1: inference-time",              g: "Part II · The Paper" },
  { id: "p4", href: "paper-distill.html",   n: "10", t: "Tables 2–4: into the weights",         g: "Part II · The Paper" },

  { id: "w11", href: "w11-lineage.html",    n: "11", t: "The harness lineage",       g: "Part III · After" },
  { id: "w12", href: "w12-shortcomings.html",n: "12", t: "Shortcomings & extensions",g: "Part III · After" },
  { id: "w13", href: "w13-frontier.html",   n: "13", t: "Your own frontier model",    g: "Part III · After" },
  { id: "w14", href: "w14-capstone.html",   n: "14", t: "Capstone studio",            g: "Part III · After" },

  { id: "demo",     href: "demo.html",     n: "", t: "Interactive lab",       g: "Toolkit" },
  { id: "labs",     href: "labs.html",     n: "", t: "All 14 labs",           g: "Toolkit" },
  { id: "problems", href: "problems.html", n: "", t: "Problems & answers",    g: "Toolkit" },
  { id: "glossary", href: "glossary.html", n: "", t: "Glossary",              g: "Toolkit" },
  { id: "refs",     href: "references.html",n: "", t: "References",            g: "Toolkit" },
];
