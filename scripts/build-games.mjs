// Builds public/games/dive.json, the words of Dictionary Dive (/play/dive), from the list in scripts/lib/dive-words.mjs.
// Run it after dict:build or data:build (npm run games:build). Every definition is checked word for word against
// public/dictionary/ and every verse is copied from public/scriptures/; anything that doesn't match stops the build.
// The shape must match DiveWord in src/lib/dive.ts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DIVE_WORDS } from "./lib/dive-words.mjs";

const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const cache = new Map();
const load = (path) => (cache.has(path) || cache.set(path, existsSync(path) ? json(path) : null), cache.get(path));
const problems = [];

const words = DIVE_WORDS.map(([key, form, at, pos, kinds, sense, other]) => {
  const bad = (why) => problems.push(`${key} (${at}): ${why}`);
  const entries = load(`public/dictionary/${key.replace(/-/g, "").slice(0, 2).padEnd(2, "_")}.json`)?.[key];
  if (!entries) bad("has no entry in the dictionary");
  for (const quote of [sense, other]) {
    if (quote && !entries?.some((e) => e.p.some((p) => p.includes(quote)))) bad(`Webster doesn't say “${quote}”`);
  }
  const [volume, book, chapter, verse] = at.split("/");
  const text = load(`public/scriptures/${volume}/${book}.json`);
  const v = text?.chapters[chapter - 1]?.verses[verse - 1];
  if (!v) bad("no such verse");
  else if (!new RegExp(`(?<![A-Za-z])${form}(?![A-Za-z])`).test(v)) bad(`“${form}” isn't in the verse: ${v}`);
  if (!/^[nvad]$/.test(pos)) bad(`part of speech “${pos}”`);
  return { w: key, f: form, at: `${volume}.${book}.${chapter}.${verse}`, r: `${text?.title} ${chapter}:${verse}`, v, pos, k: kinds.split(" "), s: sense, ...(other && { o: other }) };
});

const keys = words.map((w) => w.w);
for (const k of keys.filter((k, i) => keys.indexOf(k) !== i)) problems.push(`${k} is listed twice`);
// A question needs three wrong answers, from words of the same part of speech about something else.
for (const w of words) {
  const against = words.filter((x) => x.pos === w.pos && !x.k.some((k) => w.k.includes(k)));
  if (against.length < 8) problems.push(`${w.w}: only ${against.length} words to set against it`);
}

if (problems.length) {
  console.error(`${problems.length} to fix in scripts/lib/dive-words.mjs:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
mkdirSync("public/games", { recursive: true });
writeFileSync("public/games/dive.json", JSON.stringify(words));
const volumes = Object.entries(Object.groupBy(words, (w) => w.at.split(".")[0])).map(([v, list]) => `${v} ${list.length}`);
console.log(`Dictionary Dive: ${words.length} words (${volumes.join(", ")}), ${words.filter((w) => w.o).length} with a second sense`);
if (process.env.SHOW) for (const w of words) console.log(`\n${w.w} [${w.pos}] ${w.r}: ${w.v}\n   = ${w.s}${w.o ? `\n   x ${w.o}` : ""}`);
