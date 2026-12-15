// The Hebrew and Greek behind each Bible verse, from STEPBible's tagged texts (TAHOT, TAGNT) and brief
// lexicons (TBESH, TBESG). STEPBible.org data, Tyndale House Cambridge, CC BY 4.0: always credited where
// shown. Run `node scripts/fetch-stepbible.mjs` first, and after data:build and stats:build.
//
// public/originals/<vol>/<book>.json  { c: [chapter][verse] → [strong, word, translit, gloss][] }
// public/originals/lex/<H|G><2 digits>.json  { strong: { w, t, g, m, n } }  (m: short meaning, plain text;
//   n: verses using it)
// public/originals/uses/<H|G><2 digits>.json  { strong: [verse ids] }  (verse ids as in layout.json)
//
// STEPBible gives each word's English (KJV) reference first, e.g. "Mal.4.1(3.19)": we use that. Psalm
// titles (English verse 0) are left out, since our text has none. Greek words are kept only where the
// Textus Receptus / KJV text has them (type contains "K"), so they line up with the KJV.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const raw = join(root, "data/raw/stepbible");
const out = join(root, "public/originals");

const layout = JSON.parse(await readFile(join(root, "public/stats/layout.json"), "utf8"));
const bible = layout.books.filter((b) => b.v === "ot" || b.v === "nt");

/** Strong's numbers are written H0430G / G0026; drop zero padding inside for display later, keep here. */
const words = new Map(); // "Gen" → Map(ch → Map(v → words[]))
const order = [];
function add(book, ch, v, w) {
  if (!words.has(book)) (words.set(book, new Map()), order.push(book));
  const b = words.get(book);
  if (!b.has(ch)) b.set(ch, new Map());
  const c = b.get(ch);
  if (!c.has(v)) c.set(v, []);
  w[1] = w[1].normalize("NFC");
  c.get(v).push(w);
}
const REF = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)[^#]*#\d+=(\S+)/;

for (const f of ["tahot-1", "tahot-2", "tahot-3", "tahot-4"]) {
  for (const line of (await readFile(join(raw, f + ".txt"), "utf8")).split("\n")) {
    const m = REF.exec(line);
    if (!m || m[3] === "0") continue;
    const col = line.split("\t");
    // Strong's tags like "H9003/{H7225G}": the braced one is the word itself, the rest prefixes.
    const main = /\{(H\d+[A-Z]?)\}/.exec(col[4])?.[1];
    if (!main) continue;
    const parts = col[1].split("/");
    const tags = col[4].split("/");
    const at = tags.findIndex((t) => t.includes("{"));
    const word = (parts[at] ?? col[1]).replace(/[\\/]/g, "").replace(/[֑-ֽ֯׀׃]/g, ""); // drop cantillation
    const translit = (col[2].split("/")[at] ?? col[2]).replace(/\\/g, "");
    const gloss = (col[3].split("/")[at] ?? col[3]).trim();
    add(m[1], +m[2], +m[3], [main, word, translit, gloss]);
  }
}
for (const f of ["tagnt-1", "tagnt-2"]) {
  for (const line of (await readFile(join(raw, f + ".txt"), "utf8")).split("\n")) {
    const m = REF.exec(line);
    if (!m || !m[4].includes("K")) continue;
    const col = line.split("\t");
    const strong = /^(G\d+[A-Z]?)=/.exec(col[3])?.[1];
    const w = /^(\S+) \((.+)\)$/.exec(col[1]);
    if (!strong || !w) continue;
    add(m[1], +m[2], +m[3], [strong, w[1], w[2], col[2].trim()]);
  }
}

// STEPBible's books come in canonical order, as do ours.
if (order.length !== bible.length) throw new Error(`STEPBible has ${order.length} books, we have ${bible.length}`);
const used = new Set();
const uses = new Map(); // strong → verse ids
const starts = [];
layout.books.reduce((id, b) => (starts.push(id), id + b.c.reduce((a, n) => a + n, 0)), 0);
const startOf = new Map(layout.books.map((b, i) => [`${b.v}/${b.b}`, starts[i]]));
let missing = 0, total = 0;
for (let i = 0; i < bible.length; i++) {
  const b = bible[i];
  const src = words.get(order[i]);
  let id = startOf.get(`${b.v}/${b.b}`);
  const c = b.c.map((n, ch) =>
    Array.from({ length: n }, (_, v) => {
      total++;
      const list = src.get(ch + 1)?.get(v + 1) ?? [];
      if (!list.length) missing++;
      list.forEach((w) => {
        used.add(w[0]);
        if (!uses.has(w[0])) uses.set(w[0], []);
        const ids = uses.get(w[0]);
        if (ids.at(-1) !== id) ids.push(id);
      });
      id++;
      return list;
    }),
  );
  await mkdir(join(out, b.v), { recursive: true });
  await writeFile(join(out, b.v, `${b.b}.json`), JSON.stringify({ c }));
}
console.log(`books: ${order.slice(0, 3).join(" ")} … ${order.slice(-2).join(" ")} → ${bible[0].b} … ${bible.at(-1).b}`);
console.log(`verses with original words: ${total - missing} / ${total}`);

// Lexicons: keep entries the text uses; meanings as plain text, shortened.
const plain = (s) =>
  s.replace(/<br\s*\/?>/gi, "; ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").replace(/__/g, "").replace(/\s+;/g, ";").replace(/([,;])(\s*;)+/g, "$1").replace(/(; )+/g, "; ").replace(/^[;:\s]+/, "").trim();
const all = new Map();
for (const f of ["tbesh", "tbesg"]) {
  for (const line of (await readFile(join(raw, f + ".txt"), "utf8")).split("\n")) {
    const col = line.split("\t");
    const key = /^([HG]\d+[A-Z]?) =/.exec(col[1] ?? "")?.[1];
    if (!key || all.has(key)) continue;
    let m = plain(col[7] ?? "");
    if (m.length > 600) m = m.slice(0, m.lastIndexOf(" ", 600)) + " …";
    all.set(key, { w: col[3], t: col[4], g: col[6], m });
  }
}
// A Strong's number with a sense letter the lexicon lacks (H0430J) falls back to the same number.
const digits = (k) => k.replace(/[A-Z]$/, "");
const byDigits = new Map();
for (const k of all.keys()) if (!byDigits.has(digits(k)) || k === digits(k)) byDigits.set(digits(k), k);
const buckets = new Map();
const lost = [];
for (const key of used) {
  const e = all.get(key) ?? all.get(byDigits.get(digits(key)));
  if (!e) {
    lost.push(key);
    continue;
  }
  const bucket = key.slice(0, 3);
  if (!buckets.has(bucket)) buckets.set(bucket, {});
  buckets.get(bucket)[key] = { ...e, n: uses.get(key).length };
}
await mkdir(join(out, "lex"), { recursive: true });
let entries = 0;
for (const [k, v] of buckets) {
  entries += Object.keys(v).length;
  await writeFile(join(out, "lex", `${k}.json`), JSON.stringify(v));
}
console.log(`lexicon: ${entries} entries; ${lost.length} Strong's numbers without one (e.g. ${lost.slice(0, 5).join(" ")})`);

const ub = new Map();
for (const [k, ids] of uses) {
  const b = k.slice(0, 3);
  if (!ub.has(b)) ub.set(b, {});
  ub.get(b)[k] = ids;
}
await mkdir(join(out, "uses"), { recursive: true });
for (const [k, v] of ub) await writeFile(join(out, "uses", `${k}.json`), JSON.stringify(v));

// Every word's gloss in one file, for the Roots tab in search: [strong, word, translit, gloss, verses,
// meaning words]. Meaning words are the other English words of its lexicon meaning (lowercase as printed,
// so references like "Mat" and names drop out; common words skipped), so "mercy" finds H2617 (gloss
// "kindness"). Searched after the gloss.
const SKIP = new Set("the and of to in a an or as is be by for with from that this which it its his her their they them he she we you not no are was were been has have had who whom what when where also used see etc than then but into upon over any all one two of".split(" "));
const meaningWords = (m, g) => {
  const inGloss = new Set(g.toLowerCase().split(/[^a-z']+/));
  const out = new Set();
  for (const w of m.split(/[^A-Za-z']+/)) if (/^[a-z]{3,}$/.test(w) && !SKIP.has(w) && !inGloss.has(w)) out.add(w);
  return [...out].slice(0, 40).join(" ");
};
const glossIndex = [];
for (const v of buckets.values()) for (const [k, e] of Object.entries(v)) glossIndex.push([k, e.w, e.t, e.g, e.n, meaningWords(e.m, e.g)]);
glossIndex.sort((a, b) => b[4] - a[4]);
await writeFile(join(out, "glosses.json"), JSON.stringify(glossIndex));
console.log(`gloss index: ${glossIndex.length} words`);
