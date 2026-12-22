// Scores the accuracy test from the checked answers: npm run accuracy:score -- [--name first]
// By default it scores the text the sample was drawn from. --build scores the dictionary as it is now
// against the same checked passages (--build=<commit> for another commit).
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { readDictionary } from "./dict.mjs";
import { errorRate, keyOf, share, tokens, wordErrors } from "./lib.mjs";

const args = process.argv.slice(2);
const buildArg = args.find((a) => a === "--build" || a.startsWith("--build="));
const { values: o } = parseArgs({ args: args.filter((a) => a !== buildArg), options: { name: { type: "string", default: "first" } } });
if (!/^[\w-]+$/.test(o.name)) throw new Error("--name may have only letters, digits, - and _");
const read = (kind) => {
  try {
    return JSON.parse(readFileSync(`data/accuracy/${o.name}.${kind}.json`, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    console.error(kind === "marks" ? "Nothing checked yet: run npm run accuracy:check first." : `No sample called "${o.name}".`);
    process.exit(1);
  }
};
const sample = read("sample"), marks = read("marks");
const ref = buildArg ? buildArg.slice("--build=".length) : sample.from;
const dict = readDictionary(ref);
const pct = (x) => (100 * x).toFixed(2) + "%";
const line = (label, r, what) => console.log(`${label.padEnd(24)}${pct(r.rate).padStart(7)}  (95%: ${pct(r.low)} to ${pct(r.high)}; ${what})`);

const seen = sample.texts.filter((t) => marks[t.id]);
const checked = seen.filter((t) => !marks[t.id].unreadable);
const lost = [];
const rows = checked.flatMap((t) => {
  const m = marks[t.id], truth = tokens(m.text);
  const kind = m.text.startsWith("[") ? "etymology" : "definition";
  if (!buildArg) return [{ t, kind, words: truth.length, errors: wordErrors(truth, tokens(t.text)) }];
  // Another build may cut paragraphs elsewhere, so look for the passage in the whole entry, heading included
  // (a headword once lost inside a paragraph may since have become one).
  const entries = dict.get(keyOf(m.h)) ?? dict.get(t.key);
  if (!entries) return lost.push(t.key), [];
  return [{ t, kind, words: truth.length, errors: Math.min(...entries.map((e) => wordErrors(truth, tokens([e.h, e.pos, ...e.p].join(" ")), true))) }];
});

console.log(`"${o.name}": ${checked.length} of ${sample.texts.length} paragraphs checked${seen.length > checked.length ? `, ${seen.length - checked.length} unreadable` : ""}. ` +
  `Scoring ${buildArg ? `the build ${ref || "in public/dictionary"}` : `the sampled text (${sample.from})`}.\n`);
if (rows.length && rows.length < 50) console.log("Fewer than 50 paragraphs: too few to trust the figures or their ranges yet.\n");
if (rows.length) {
  const all = errorRate(rows);
  line("Word errors", all, `${all.errors} in ${all.words.toLocaleString()} words`);
  for (const kind of ["definition", "etymology"]) {
    const r = errorRate(rows.filter((x) => x.kind === kind));
    if (r.words) line(kind === "etymology" ? "  etymologies" : "  definitions", r, `${r.errors} in ${r.words.toLocaleString()} words`);
  }
  const clean = share(rows.filter((r) => !r.errors).length, rows.length);
  line("Paragraphs word-perfect", clean, `${clean.hits} of ${clean.n}`);
  if (!buildArg) {
    const n = checked.length, count = (label, f) => { const r = share(checked.filter(f).length, n); line(label, r, `${r.hits} of ${n}`); };
    count("Headword wrong", (t) => keyOf(marks[t.id].h) !== keyOf(t.h));
    count("Part of speech wrong", (t) => marks[t.id].pos.replace(/\s/g, "") !== t.pos.replace(/\s/g, ""));
    count("Cut in the wrong place", (t) => marks[t.id].split);
  }
  if (lost.length) console.log(`Entries gone from this build: ${lost.join(", ")}`);
  const worst = rows.filter((r) => r.errors).sort((a, b) => b.errors - a.errors).slice(0, 10);
  if (worst.length) console.log(`Most errors: ${worst.map((r) => `${r.t.key} (${r.errors})`).join(", ")}`);
}

const spots = sample.spots.filter((s) => marks[s.id] && !marks[s.id].unreadable);
if (spots.length) {
  // A hyphen printed or not ("palmer-worm", "palmerworm") is the same entry.
  const has = (k) => dict.has(k) || dict.has(k.replace(/-/g, ""));
  const missing = spots.filter((s) => !has(keyOf(marks[s.id].h)));
  const r = share(missing.length, spots.length);
  console.log("");
  line("Printed entries missing", r, `${r.hits} of ${r.n} spots`);
  if (missing.length) console.log(`Not under their headword: ${missing.map((s) => marks[s.id].h).join(", ")}`);
} else console.log("\nMissing entries: no spots checked yet.");
if (buildArg) console.log("\nOnce the repairs have been tuned on these passages, this flatters the build: draw a new sample for a fair figure.");
