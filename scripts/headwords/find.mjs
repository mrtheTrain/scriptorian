// Lists the headwords of Webster's 1828 dictionary that the build can't read, with each one's place on its page
// scan, for the headword game: npm run headwords:find (about a minute; needs data/raw/webster1828/).
// Writes data/headwords/list.json and the table in docs/dictionary-unresolved.md. Answers already given are kept.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tokens } from "../accuracy/lib.mjs";
import { plainHead, readingCost } from "../lib/webster-heads.mjs";
import { ANSWERS, LIST, boxOnPage, placeAnswers, readJson, writeJson } from "./lib.mjs";

const RAW = "data/raw/webster1828", UNREAD = `${RAW}/unread.json`, DOC = "docs/dictionary-unresolved.md";
const run = spawnSync(process.execPath, ["scripts/build-webster1828.mjs"], { env: { ...process.env, LIST_UNRESOLVED: UNREAD }, stdio: "inherit" });
if (run.status) process.exit(run.status);
const unread = JSON.parse(readFileSync(UNREAD, "utf8"));
if (!unread.every((x) => x.page)) throw new Error(`${RAW}/pages/ is missing, so there are no pages to show`);

// The scans' own words and where they stand, for the pages we need.
const scans = new Map();
for (const [vol, item] of [["01", "americandictiona01websrich"], ["02", "americandictiona02websrich"]]) {
  const wanted = new Set(unread.filter((x) => x.page.startsWith(vol)).map((x) => Number(x.page.slice(4))));
  readFileSync(`${RAW}/${item}_djvu.xml`, "utf8").split("<OBJECT ").slice(1).forEach((page, n) => {
    if (!wanted.has(n)) return;
    const words = [];
    for (const m of page.matchAll(/<WORD coords="(\d+),(\d+),(\d+),(\d+)[^>]*>([^<]*)/g))
      for (const t of tokens(m[5])) words.push({ t, box: [+m[1], +m[4], +m[3], +m[2]] });
    scans.set(`${vol}-n${String(n).padStart(4, "0")}`, { words, size: [Number(/width="(\d+)"/.exec(page)[1]), Number(/height="(\d+)"/.exec(page)[1])] });
  });
}

// Entries by the words they open with. Some pages were scanned twice, and a word lost in one reading is often in the
// other: then the dictionary has the entry, and what is stuck in the one above is a second copy. Its name must read
// nearly the same too (APOLOGIST opens like EULOGIST), or end the same where the first half was cut off ("PIECE" of
// NIGHT-PIECE). One we can't be sure of counts as missing.
const openings = [], byWord = new Map();
for (const f of readdirSync("public/dictionary").filter((f) => f !== "forms.json"))
  for (const [key, entries] of Object.entries(JSON.parse(readFileSync(`public/dictionary/${f}`, "utf8"))))
    for (const e of entries) {
      const n = openings.push(key.replace(/-/g, "")) - 1;
      for (const w of new Set(tokens(e.p.join(" ").slice(0, 400)))) {
        if (byWord.has(w)) byWord.get(w).push(n);
        else byWord.set(w, [n]);
      }
    }
function hasEntry(x) {
  const seen = plainHead(x.token), own = new Set(tokens([x.rest, ...x.text.slice(x.at + 1, x.at + 4)].join(" ")));
  const votes = new Map();
  for (const w of own) for (const n of byWord.get(w) ?? []) votes.set(n, (votes.get(n) ?? 0) + 1);
  const named = (key) => (key.length > seen.length + 1 ? seen.length >= 3 && key.endsWith(seen) : key.length >= seen.length - 1 && readingCost(seen, key) <= Math.max(0.6, 0.1 * seen.length));
  return own.size >= 3 && [...votes].some(([n, v]) => v >= 0.6 * own.size && named(openings[n]));
}

const ids = new Map();
const items = unread.map((x) => {
  const slug = `${x.page}-${plainHead(x.token) || "x"}`;
  ids.set(slug, (ids.get(slug) ?? 0) + 1);
  const scan = scans.get(x.page);
  const place = scan && boxOnPage(scan.words, x.text, x.at, scan.size[0]);
  return {
    id: ids.get(slug) > 1 ? `${slug}-${ids.get(slug)}` : slug,
    page: x.page, line: x.line, token: x.token, pos: x.pos, begins: [x.rest, ...x.text.slice(x.at + 1, x.at + 4).map((l) => l.trim())].filter(Boolean).join(" ").replace(/\s+/g, " "),
    before: x.before, after: x.after, size: scan?.size ?? null, ...(place ?? { box: null, sure: false }), x,
  };
});

// Answers whose line was read again since are filed under its new name.
const answers = readJson(ANSWERS, {});
const lost = Object.fromEntries(Object.entries(answers).filter(([id]) => !items.some((x) => x.id === id)));
const { placed } = placeAnswers(Object.fromEntries(Object.entries(lost).map(([id, a]) => [id, { ...a, h: a.h ?? "-" }])), items.map((x) => (answers[x.id] ? { page: "", line: "" } : x)));
for (const [i, a] of placed) {
  const [old] = Object.entries(lost).find(([, b]) => b.line === a.line && b.page === a.page);
  answers[items[i].id] = { ...answers[old], line: items[i].line };
  delete answers[old];
}
if (placed.length) writeJson(ANSWERS, answers);

for (const item of items) {
  const { x } = item;
  delete item.x;
  if (!answers[item.id]?.h && hasEntry(x)) item.copy = true;
}
// The words readers are missing come first, then the second copies.
const list = [...items.filter((x) => !x.copy), ...items.filter((x) => x.copy)];
writeJson(LIST, list);

const cell = (s) => s.replace(/([\\|*<`_])/g, "\\$1");
const table = (rows) => ["| Between | and | As read | Begins |", "| --- | --- | --- | --- |", ...rows.map((x) => `| ${x.before} | ${x.after} | ${cell(x.token)} | ${cell(`${x.pos} ${x.begins}`.trim().slice(0, 40))} |`)].join("\n");
const missing = list.filter((x) => !x.copy), copies = list.filter((x) => x.copy);
const doc = readFileSync(DOC, "utf8").replace(/\r\n/g, "\n"), mark = "<!-- Below is written by npm run headwords:find -->";
if (!doc.includes(mark)) throw new Error(`${DOC} has lost its marker line`);
writeFileSync(DOC, `${doc.slice(0, doc.indexOf(mark))}${mark}\n\n## Missing words (${missing.length})\n\n${table(missing)}\n\n## Second copies of entries the dictionary has (${copies.length})\n\n${table(copies)}\n`);

const guesses = list.filter((x) => !x.sure).length;
console.log(`${list.length} unread headwords in ${LIST}: ${missing.length} missing words, ${copies.length} second copies. Place on the scan only a guess: ${guesses}. Answered: ${list.filter((x) => answers[x.id]).length}`);
