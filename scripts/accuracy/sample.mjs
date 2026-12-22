// Draws the accuracy test: random paragraphs of the dictionary, each found on its page scan, and random
// spots on the pages for counting missing entries. Usage: npm run accuracy:sample -- [--name first]
// [--seed 1828] [--paragraphs 200] [--spots 100] [--ref HEAD]. Never overwrites a sample; --relocate only
// works out again where its paragraphs stand on the scans, after a change to the matching.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { commit, readDictionary } from "./dict.mjs";
import { locate, pick, rng, tokens, wordIndex } from "./lib.mjs";

const { values: o } = parseArgs({ options: {
  name: { type: "string", default: "first" }, seed: { type: "string", default: "1828" },
  paragraphs: { type: "string", default: "200" }, spots: { type: "string", default: "100" }, ref: { type: "string", default: "HEAD" }, relocate: { type: "boolean", default: false },
} });
if (!/^[\w-]+$/.test(o.name)) throw new Error("--name may have only letters, digits, - and _");
const OUT = `data/accuracy/${o.name}.sample.json`;
if (existsSync(OUT) && !o.relocate) throw new Error(`${OUT} exists: a sample never changes once drawn. Choose another --name (and --seed).`);

const old = o.relocate ? JSON.parse(readFileSync(OUT, "utf8")) : null;
const ref = old?.from ?? o.ref;

// Dictionary pages of each volume, as in scripts/ocr/webster_ocr.py.
const VOLUMES = [["01", "americandictiona01websrich", 96, 1012], ["02", "americandictiona02websrich", 8, 951]];

const scans = VOLUMES.map(([vol, item, first, last]) => {
  const words = [], places = [], sizes = [];
  const xml = readFileSync(`data/raw/webster1828/${item}_djvu.xml`, "utf8");
  xml.split("<OBJECT ").slice(1).forEach((page, n) => {
    sizes[n] = [Number(/width="(\d+)"/.exec(page)[1]), Number(/height="(\d+)"/.exec(page)[1])];
    if (n < first || n > last) return;
    for (const m of page.matchAll(/<WORD coords="(\d+),(\d+),(\d+),(\d+)[^>]*>([^<]*)/g)) {
      for (const t of tokens(m[5])) {
        words.push(t);
        places.push([n, +m[1], +m[4], +m[3], +m[2]]); // page, left, top, right, bottom
      }
    }
  });
  return { vol, first, last, sizes, places, index: wordIndex(words) };
});

const paragraphs = [];
for (const [key, entries] of readDictionary(ref)) {
  entries.forEach((e, entry) => e.p.forEach((text, para) => paragraphs.push({ key, h: e.h, pos: e.pos ?? "", entry, para, text })));
}

/** The paragraph's place on the scan, found with up to 40 words on either side of it. */
function findOnScan(i, alone = false) {
  const words = (j) => {
    const p = paragraphs[j];
    return p ? [...(p.para === 0 ? tokens(p.h) : []), ...tokens(p.text)] : [];
  };
  const own = words(i);
  let before = [], after = [];
  for (let j = i - 1; j >= 0 && before.length < 40; j--) before = [...words(j), ...before];
  for (let j = i + 1; j < paragraphs.length && after.length < 40; j++) after = [...after, ...words(j)];
  before = before.slice(-40);
  const context = [...before, ...own, ...after.slice(0, 40)];
  // Volume 2 starts at J.
  const scan = scans[paragraphs[i].key[0] < "j" ? 0 : 1];
  let hit = locate(scan.index, context, before.length, before.length + own.length);
  // A misread headword puts the paragraph among the wrong neighbors: then its own words know better,
  // unless they are too few to be sure of ("Dryden." is on every page).
  if ((!hit || hit.own < 0.5) && own.length >= 6) {
    const alone = locate(scan.index, own, 0, own.length);
    if (alone && alone.own > (hit?.own ?? 0) + 0.2) hit = alone;
  }
  if (!hit) {
    // Nothing to go on: show the nearest paragraph that was found, which is at least the right page.
    for (let k = 1; !alone && k <= 15; k++) {
      for (const j of [i - k, i + k]) {
        const beside = paragraphs[j] && findOnScan(j, true);
        if (beside?.sure) return { ...beside, sure: false };
      }
    }
    return null;
  }
  const at = hit.positions.map((p) => scan.places[p]).filter(Boolean);
  if (!at.length) return null;
  // Where most of the words are; a paragraph may run on into the next column or page.
  const n = at.map((p) => p[0]).sort((a, b) => a - b)[at.length >> 1];
  const size = scan.sizes[n];
  const column = (p) => Math.min(2, Math.floor((3 * (p[1] + p[3])) / 2 / size[0]));
  const here = at.filter((p) => p[0] === n);
  const col = here.map(column).sort()[here.length >> 1];
  const box = here.filter((p) => column(p) === col);
  return {
    vol: scan.vol, page: n, size,
    box: [Math.min(...box.map((p) => p[1])), Math.min(...box.map((p) => p[2])), Math.max(...box.map((p) => p[3])), Math.max(...box.map((p) => p[4]))],
    sure: hit.own >= 0.5,
  };
}

/** The same entry's paragraphs on either side, so the checker sees that they aren't missing. */
function besides(i) {
  const at = (j) => (paragraphs[j]?.key === paragraphs[i].key && paragraphs[j].entry === paragraphs[i].entry ? paragraphs[j].text : "");
  return { before: at(i - 1), after: at(i + 1) };
}

if (old) {
  const where = new Map(paragraphs.map((p, i) => [`${p.key}/${p.entry}/${p.para}`, i]));
  for (const t of old.texts) {
    const i = where.get(`${t.key}/${t.entry}/${t.para}`);
    if (paragraphs[i]?.text !== t.text) throw new Error(`${t.id} (${t.key}) is not in ${ref}`);
    t.scan = findOnScan(i);
    t.near = besides(i);
  }
  writeFileSync(OUT, JSON.stringify(old, null, 1) + "\n");
  console.log(`Placed again: ${old.texts.length}. Only a guess: ${old.texts.filter((t) => !t.scan?.sure).map((t) => t.key).join(", ") || "none"}`);
  process.exit();
}

const random = rng(Number(o.seed));
const texts = pick(paragraphs.length, Number(o.paragraphs), random).map((i, k) => ({ id: `t${k + 1}`, ...paragraphs[i], scan: findOnScan(i), near: besides(i) }));

// Random spots: the checker names the first entry that starts at or below each one.
const pageCount = scans.reduce((a, s) => a + s.last - s.first + 1, 0);
const spots = Array.from({ length: Number(o.spots) }, (_, k) => {
  let n = Math.floor(random() * pageCount);
  const scan = scans.find((s) => n < s.last - s.first + 1 || ((n -= s.last - s.first + 1), false));
  return { id: `s${k + 1}`, vol: scan.vol, page: scan.first + n, size: scan.sizes[scan.first + n], column: Math.floor(random() * 3), down: Math.round((0.08 + random() * 0.84) * 1000) / 1000 };
});

mkdirSync("data/accuracy", { recursive: true });
writeFileSync(OUT, JSON.stringify({ name: o.name, seed: Number(o.seed), from: commit(o.ref), paragraphs: paragraphs.length, texts, spots }, null, 1) + "\n");
const lost = texts.filter((t) => !t.scan);
console.log(`${OUT}: ${texts.length} paragraphs (${texts.reduce((a, t) => a + tokens(t.text).length, 0).toLocaleString()} words) of ${paragraphs.length.toLocaleString()}, ${spots.length} spots, from ${commit(o.ref)}`);
const guesses = texts.filter((t) => t.scan && !t.scan.sure);
if (guesses.length) console.log(`Place is only a guess: ${guesses.map((t) => t.key).join(", ")}`);
console.log(`Found on the scan: ${texts.length - lost.length}${lost.length ? `; to find by hand: ${lost.map((t) => t.key).join(", ")}` : ""}`);
