/**
 * Checks the scripture summaries in public/summaries/ against the scripture text, so a summary
 * never cites verses that don't exist, skips verses, names someone the text doesn't, or puts
 * words in quotation marks that aren't in the verses. Used by scripts/check-summaries.mjs and
 * its test. Plain JS (no TS syntax), like the other build scripts.
 *
 * What it can't check is whether a sentence says what its verses say: every summary was also
 * read against its verses by hand, and new ones must be too.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Limits. A few long chapters were summarized in one sentence; that's allowed. */
export const LIMITS = { minSentences: 1, maxSentences: 4, sentenceWords: 40, bookWords: 130, volumeWords: 150, quoteWords: 6 };

/**
 * Capitalized words a summary may use though the volume's text never capitalizes them. Words in
 * volume and book titles ("Old Testament", "Chronicles") are allowed too.
 */
const ALLOWED = new Set(["Sabbath", "Ten", "Commandments", "Lamanite", "Nephite", "Gentile", "Jesus's", "Christ's", "Gospel", "Apostles", "Creation", "Fall"]);

const words = (t) => t.trim().split(/\s+/).filter(Boolean);
const norm = (t) => t.toLowerCase().replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();

/** Capitalized words that aren't the first word of a sentence or clause. */
export function namesIn(text) {
  const out = [];
  for (const clause of text.split(/[.;:—!?]\s*|\(|\)/)) {
    const tokens = clause.trim().split(/\s+/).slice(1);
    for (const tok of tokens) {
      for (const part of tok.replace(/[’']s\b/g, "").split("-")) {
        const m = part.match(/^[“"(]?([A-Z][a-z]+)/);
        if (m) out.push(m[1]);
      }
    }
  }
  return out;
}

/** Text in quotation marks. */
export const quotesIn = (text) => [...text.matchAll(/[“"]([^”"]+)[”"]/g)].map((m) => m[1]);

/**
 * Checks one volume's summaries. `root` is the folder holding public/. Returns a list of
 * problems (empty when all is well) and a count of what was checked.
 */
export async function checkVolume(root, volume) {
  const read = async (p) => JSON.parse(await readFile(join(root, "public", p), "utf8"));
  const library = await read("scriptures/index.json");
  const index = await read("summaries/index.json");
  const vol = library.volumes.find((v) => v.id === volume);
  const entry = index.volumes?.[volume];
  const problems = [];
  if (!vol) return { problems: [`unknown volume ${volume}`], books: 0, sentences: 0 };
  if (!entry) return { problems: [`summaries/index.json has no ${volume}`], books: 0, sentences: 0 };

  const books = {};
  for (const b of vol.books) books[b.id] = await read(`scriptures/${volume}/${b.id}.json`);
  // Every capitalized word in the volume's text: names a summary may use.
  const vocab = new Set();
  for (const v of library.volumes) for (const t of [v.title, ...v.books.map((b) => b.title)]) for (const w of t.split(/[\s—]+/)) vocab.add(w);
  for (const book of Object.values(books))
    for (const ch of book.chapters) for (const v of ch.verses) for (const m of v.matchAll(/\b[A-Z][a-z]+\b/g)) vocab.add(m[0]);

  const checkNames = (where, text) => {
    for (const name of namesIn(text))
      if (!vocab.has(name) && !ALLOWED.has(name)) problems.push(`${where}: "${name}" is not a name the text uses`);
  };

  if (words(entry.text).length > LIMITS.volumeWords) problems.push(`${volume}: volume summary is ${words(entry.text).length} words`);
  checkNames(volume, entry.text);
  for (const id of entry.books) if (!books[id]) problems.push(`${volume}: index lists unknown book ${id}`);

  let sentences = 0;
  for (const id of entry.books) {
    const book = books[id];
    if (!book) continue;
    let s;
    try {
      s = await read(`summaries/${volume}/${id}.json`);
    } catch {
      problems.push(`${id}: listed in the index but summaries/${volume}/${id}.json is missing`);
      continue;
    }
    if (s.volume !== volume || s.book !== id) problems.push(`${id}: file says ${s.volume}/${s.book}`);

    const bw = words(s.summary?.text ?? "").length;
    if (!bw) problems.push(`${id}: no book summary`);
    if (bw > LIMITS.bookWords) problems.push(`${id}: book summary is ${bw} words`);
    for (const n of s.summary?.chapters ?? [])
      if (!book.chapters.some((c) => c.n === n)) problems.push(`${id}: book summary cites chapter ${n}, which doesn't exist`);
    checkNames(id, s.summary?.text ?? "");
    const bookText = norm(book.chapters.map((c) => c.verses.join(" ")).join(" "));
    for (const q of quotesIn(s.summary?.text ?? ""))
      if (!bookText.includes(norm(q))) problems.push(`${id}: book summary quotes "${q}", which isn't in the text`);

    const seen = new Set();
    for (const c of s.chapters) {
      const ch = book.chapters.find((x) => x.n === c.n);
      const at = `${id} ${c.n}`;
      if (!ch) {
        problems.push(`${at}: no such chapter`);
        continue;
      }
      if (seen.has(c.n)) problems.push(`${at}: summarized twice`);
      seen.add(c.n);
      if (c.s.length < LIMITS.minSentences || c.s.length > LIMITS.maxSentences) problems.push(`${at}: ${c.s.length} sentences`);
      let next = 1;
      for (const x of c.s) {
        sentences++;
        const where = `${at}:${x.from}-${x.to}`;
        if (!Number.isInteger(x.from) || !Number.isInteger(x.to) || x.from > x.to || x.from < 1 || x.to > ch.verses.length)
          problems.push(`${where}: verse range doesn't exist (the chapter has ${ch.verses.length} verses)`);
        else if (x.from !== next) problems.push(`${where}: expected the next range to start at verse ${next}`);
        next = x.to + 1;
        const w = words(x.text).length;
        if (w > LIMITS.sentenceWords) problems.push(`${where}: ${w} words`);
        checkNames(where, x.text);
        const cited = norm(ch.verses.slice(x.from - 1, x.to).join(" "));
        for (const q of quotesIn(x.text)) {
          if (words(q).length > LIMITS.quoteWords) problems.push(`${where}: quotation "${q}" is longer than ${LIMITS.quoteWords} words`);
          if (!cited.includes(norm(q))) problems.push(`${where}: quotation "${q}" isn't word for word in these verses`);
        }
      }
      if (next !== ch.verses.length + 1) problems.push(`${at}: summary covers verses 1-${next - 1} of ${ch.verses.length}`);
    }
    for (const ch of book.chapters) if (!seen.has(ch.n)) problems.push(`${id} ${ch.n}: no summary`);
  }
  return { problems, books: entry.books.length, sentences };
}
