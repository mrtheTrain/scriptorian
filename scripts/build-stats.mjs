// Builds the analytics data from public/scriptures/ (run after `npm run data:build`):
//   public/stats/layout.json                books in order with verses per chapter (verse ids are
//                                           positions in this order) and word totals
//   public/stats/corpus.json                word counts for all the scriptures (chapter clouds use it)
//   public/stats/scope/<all|vol|vol/book>.json   word cloud data: frequent and distinctive words
//   public/stats/words/<xx>.json            per word: uses, verses, uses by book, collocates, verse ids
//   public/stats/related/<vol>/<book>.json  for each verse, the most similar verses elsewhere
// Shapes must match src/lib/stats.ts. Tokenizing and the common-word list come from
// src/lib/textstats.ts, shared with the browser.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { OUT_DIR as SCRIPTURE_DIR } from "./volumes.mjs";
import { INDEX_SKIP, distinctiveWords, isContentWord, tokenize, topWords } from "../src/lib/textstats.ts";

const OUT = "public/stats";
const t0 = Date.now();
const write = async (path, data) => {
  await mkdir(join(OUT, path, ".."), { recursive: true });
  await writeFile(join(OUT, path), JSON.stringify(data));
};

// ---------------------------------------------------------------------------------------------
// Load every verse in canonical order. A verse's id is its position.

const library = JSON.parse(await readFile(join(SCRIPTURE_DIR, "index.json"), "utf8"));
const books = []; // { v, b, t, c: verses per chapter, first: id of its first verse }
const verses = []; // { book: index, chapter, verse, tokens }
for (const vol of library.volumes)
  for (const meta of vol.books) {
    const book = JSON.parse(await readFile(join(SCRIPTURE_DIR, vol.id, `${meta.id}.json`), "utf8"));
    const entry = { v: vol.id, b: meta.id, t: meta.title, c: book.chapters.map((c) => c.verses.length), first: verses.length };
    books.push(entry);
    for (const ch of book.chapters)
      ch.verses.forEach((text, i) => verses.push({ book: books.length - 1, chapter: ch.n, verse: i + 1, tokens: tokenize(text) }));
  }
console.log(`${verses.length.toLocaleString()} verses in ${books.length} books`);

// ---------------------------------------------------------------------------------------------
// Word counts by book, volume and in all.

const count = (list) => {
  const counts = new Map();
  let total = 0;
  for (const vs of list)
    for (const w of vs.tokens) {
      total++;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
  return { counts, total };
};
const all = count(verses);
const bookCounts = books.map((_, i) => count(verses.filter((v) => v.book === i)));
books.forEach((b, i) => (b.words = bookCounts[i].total));

await rm(OUT, { recursive: true, force: true });
await write("layout.json", { total: all.total, books: books.map(({ v, b, t, c, words }) => ({ v, b, t, c, words })) });
await write("corpus.json", { total: all.total, counts: Object.fromEntries([...all.counts].filter(([w]) => isContentWord(w))) });

/** Cloud data for one scope: frequent and distinctive (versus the rest of the scriptures) words. */
const scope = ({ counts, total }, extra, withDistinctive = true) => ({
  ...extra,
  words: total,
  unique: counts.size,
  top: topWords(counts, 150).map((s) => [s.word, s.count]),
  distinctive: withDistinctive ? distinctiveWords(counts, total, all.counts, all.total, 150).map((s) => [s.word, s.count, Math.round(s.score)]) : [],
});

await write("scope/all.json", scope(all, { verses: verses.length, chapters: books.reduce((n, b) => n + b.c.length, 0), books: books.length }, false));
for (const vol of library.volumes) {
  const ids = books.flatMap((b, i) => (b.v === vol.id ? [i] : []));
  const merged = { counts: new Map(), total: 0 };
  for (const i of ids) {
    merged.total += bookCounts[i].total;
    for (const [w, n] of bookCounts[i].counts) merged.counts.set(w, (merged.counts.get(w) ?? 0) + n);
  }
  const nVerses = ids.reduce((n, i) => n + books[i].c.reduce((a, b) => a + b, 0), 0);
  await write(`scope/${vol.id}.json`, scope(merged, { verses: nVerses, chapters: ids.reduce((n, i) => n + books[i].c.length, 0), books: ids.length }));
  for (const i of ids)
    await write(`scope/${vol.id}/${books[i].b}.json`, scope(bookCounts[i], { verses: books[i].c.reduce((a, b) => a + b, 0), chapters: books[i].c.length }));
}
console.log(`clouds written (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

// ---------------------------------------------------------------------------------------------
// Word index: uses by book, the verses each word is in, and its collocates (content words that
// share verses with it more than chance, by logDice: 14 + log2(2·shared / (verses(a) + verses(b)))).

const ids = new Map(); // content word -> id
const wordOf = [];
const verseWords = verses.map((v) => {
  const set = new Set();
  for (const w of v.tokens)
    if (isContentWord(w)) {
      if (!ids.has(w)) ids.set(w, wordOf.push(w) - 1);
      set.add(ids.get(w));
    }
  return [...set].sort((a, b) => a - b);
});
const df = new Uint32Array(wordOf.length);
for (const ws of verseWords) for (const w of ws) df[w]++;
const pairs = new Map();
for (const ws of verseWords)
  for (let i = 0; i < ws.length; i++)
    for (let j = i + 1; j < ws.length; j++) {
      const key = ws[i] * 65536 + ws[j];
      pairs.set(key, (pairs.get(key) ?? 0) + 1);
    }
const collocates = new Map(); // id -> [[otherId, shared, logDice]]
for (const [key, n] of pairs) {
  if (n < 3) continue;
  const a = Math.floor(key / 65536), b = key % 65536;
  const dice = 14 + Math.log2((2 * n) / (df[a] + df[b]));
  for (const [x, y] of [[a, b], [b, a]]) {
    if (!collocates.has(x)) collocates.set(x, []);
    collocates.get(x).push([y, n, dice]);
  }
}

const postings = new Map(); // word -> { n, byBook: Map, verses: [] }
verses.forEach((v, id) => {
  for (const w of v.tokens) {
    if (INDEX_SKIP.has(w) || w.length < 2) continue;
    let p = postings.get(w);
    if (!p) postings.set(w, (p = { n: 0, byBook: new Map(), verses: [] }));
    p.n++;
    p.byBook.set(v.book, (p.byBook.get(v.book) ?? 0) + 1);
    if (p.verses[p.verses.length - 1] !== id) p.verses.push(id);
  }
});
const shards = new Map();
for (const [w, p] of postings) {
  const id = ids.get(w);
  const c = id === undefined ? [] : (collocates.get(id) ?? []).sort((x, y) => y[2] - x[2]).slice(0, 20).map(([o, n, d]) => [wordOf[o], n, Math.round(d * 10) / 10]);
  const s = w.slice(0, 2).padEnd(2, "_");
  if (!shards.has(s)) shards.set(s, {});
  shards.get(s)[w] = { n: p.n, b: [...p.byBook], c, v: p.verses };
}
for (const [s, obj] of shards) await write(`words/${s}.json`, obj);
console.log(`${postings.size.toLocaleString()} words indexed in ${shards.size} files (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

// ---------------------------------------------------------------------------------------------
// Related verses: cosine similarity over rare content words and two-word phrases, weighted by
// how rare they are (idf), so shared distinctive wording ("strait and narrow", Isaiah quoted in
// 2 Nephi) counts most. Neighboring verses in the same chapter are skipped.

const featureIds = new Map();
const verseFeatures = verses.map((v) => {
  const set = new Set();
  const add = (f) => {
    if (!featureIds.has(f)) featureIds.set(f, featureIds.size);
    set.add(featureIds.get(f));
  };
  v.tokens.forEach((w, i) => {
    if (isContentWord(w)) add(w);
    const next = v.tokens[i + 1];
    if (next && (isContentWord(w) || isContentWord(next))) add(`${w} ${next}`);
  });
  return [...set].sort((a, b) => a - b);
});
const fdf = new Uint32Array(featureIds.size);
for (const fs of verseFeatures) for (const f of fs) fdf[f]++;
const N = verses.length;
const MAX_DF = 1500, CANDIDATE_DF = 400;
const idf = Float64Array.from(fdf, (d) => (d > 1 && d <= MAX_DF ? Math.log(N / d) : 0));
const kept = verseFeatures.map((fs) => fs.filter((f) => idf[f] > 0));
const norm = kept.map((fs) => Math.sqrt(fs.reduce((s, f) => s + idf[f] ** 2, 0)) || 1);
const index = Array.from({ length: featureIds.size }, () => []);
kept.forEach((fs, id) => fs.forEach((f) => fdf[f] <= CANDIDATE_DF && index[f].push(id)));

const related = verses.map((v, id) => {
  const fs = kept[id];
  const scores = new Map();
  for (const f of fs) {
    if (fdf[f] > CANDIDATE_DF) continue;
    const w = idf[f] ** 2;
    for (const other of index[f]) if (other !== id) scores.set(other, (scores.get(other) ?? 0) + w);
  }
  const out = [];
  for (const [other, s] of scores) {
    const o = verses[other];
    if (o.book === v.book && o.chapter === v.chapter && Math.abs(o.verse - v.verse) <= 1) continue;
    const cos = s / (norm[id] * norm[other]);
    if (cos >= 0.12) out.push([other, Math.round(cos * 100) / 100]);
  }
  return out.sort((a, b) => b[1] - a[1]).slice(0, 8);
});
for (const [i, b] of books.entries()) {
  const chapters = [];
  let id = b.first;
  for (const n of b.c) {
    chapters.push(related.slice(id, id + n));
    id += n;
  }
  await write(`related/${b.v}/${b.b}.json`, chapters);
}
const withRelated = related.filter((r) => r.length).length;
console.log(`related verses: ${withRelated.toLocaleString()} of ${N.toLocaleString()} verses have some (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
