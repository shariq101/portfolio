/* Structural checks for the course data. Run: bun tools/check.mjs */
import { readFileSync, readdirSync } from "fs";
import { join } from "path";

globalThis.window = globalThis;
const root = new URL("..", import.meta.url).pathname;
const dataDir = join(root, "assets/data");

for (const f of readdirSync(dataDir).filter((f) => f.endsWith(".js"))) {
  const code = readFileSync(join(dataDir, f), "utf8");
  try { new Function(code)(); } catch (e) { console.error("EVAL FAIL", f, e.message); process.exit(1); }
}

const errors = [];
const mods = globalThis.KC.modules || [];
const lessons = [];
for (const m of mods) {
  if (!m.id || !m.title) errors.push("module missing id/title");
  if (!/^[a-z0-9-]+$/.test(m.id)) errors.push("bad module id: " + m.id);
  for (const l of m.lessons) {
    lessons.push({ m, l });
    if (!/^[a-z0-9-]+$/.test(l.id)) errors.push("bad lesson id: " + m.id + "/" + l.id);
    if (!l.title || !l.blocks || !l.blocks.length) errors.push("incomplete lesson: " + m.id + "/" + l.id);
  }
}

const ids = new Set();
for (const { l } of lessons) {
  const key = l.id;
  if (ids.has(key)) errors.push("duplicate lesson id: " + key);
  ids.add(key);
}

const known = new Set(["lead","h2","h3","p","ul","ol","table","code","note","quiz","take","widget","flow","stat","quote","hr","math"]);
const widgetIds = new Set();
for (const f of ["widgets.js","widgets2.js","widgets3.js"]) {
  const src = readFileSync(join(root, "assets", f), "utf8");
  for (const mm of src.matchAll(/\bid:\s*"([a-z0-9-]+)"/g)) widgetIds.add(mm[1]);
}

let codeBlocks = 0, annotated = 0, quizzes = 0, widgets = 0;
for (const { m, l } of lessons) {
  const where = m.id + "/" + l.id;
  if (l.file === undefined) errors.push("no file: " + where);
  for (const b of l.blocks) {
    if (!known.has(b.t)) errors.push("unknown block type '" + b.t + "' in " + where);
    if (b.t === "code") {
      codeBlocks++;
      if (!b.lines || !b.lines.length) errors.push("empty code block in " + where);
      else {
        annotated += b.lines.filter((x) => x[1]).length;
        if (!b.file) errors.push("code block without file in " + where);
        if (!b.lang) errors.push("code block without lang in " + where);
      }
    }
    if (b.t === "quiz") { quizzes++; if (typeof b.a !== "number" || !b.opts || b.a >= b.opts.length) errors.push("bad quiz in " + where); }
    if (b.t === "widget") { widgets++; if (!widgetIds.has(b.id)) errors.push("unknown widget '" + b.id + "' in " + where); }
    if (b.t === "table" && (!b.head || !b.rows || b.rows.some((r) => r.length !== b.head.length))) errors.push("table shape mismatch in " + where);
  }
}

for (const g of globalThis.KC.glossary || []) {
  if (!g.t || !g.d) errors.push("incomplete glossary entry: " + JSON.stringify(g).slice(0, 60));
  if (g.mod && !ids.has(g.les)) errors.push("glossary link missing: " + g.t + " -> " + g.mod + "/" + g.les);
  if (g.mod && !mods.some((m) => m.id === g.mod)) errors.push("glossary module missing: " + g.mod);
}

console.log("modules:", mods.length, "lessons:", lessons.length, "glossary:", (globalThis.KC.glossary || []).length);
console.log("code blocks:", codeBlocks, "annotated lines:", annotated, "quizzes:", quizzes, "widget mounts:", widgets);
console.log("widget ids:", widgetIds.size);
if (errors.length) { console.error("\nFAILURES:\n" + errors.join("\n")); process.exit(1); }
console.log("OK");
