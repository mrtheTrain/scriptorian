// Loads every verse in canonical order (same order as public/stats/layout.json, so a verse's
// position here is its verse id) with its text and tokens.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { OUT_DIR as SCRIPTURE_DIR } from "../volumes.mjs";
import { tokenize } from "../../src/lib/textstats.ts";

export async function loadCorpus() {
  const library = JSON.parse(await readFile(join(SCRIPTURE_DIR, "index.json"), "utf8"));
  const books = []; // { v, b, t, c: verses per chapter, first: id of first verse, words }
  const verses = []; // { id, book, chapter, verse, text, tokens }
  for (const vol of library.volumes)
    for (const meta of vol.books) {
      const data = JSON.parse(await readFile(join(SCRIPTURE_DIR, vol.id, `${meta.id}.json`), "utf8"));
      const book = { i: books.length, v: vol.id, b: meta.id, t: meta.title, c: data.chapters.map((c) => c.verses.length), first: verses.length, words: 0 };
      books.push(book);
      for (const ch of data.chapters)
        ch.verses.forEach((text, k) => {
          const tokens = tokenize(text);
          book.words += tokens.length;
          verses.push({ id: verses.length, book: book.i, chapter: ch.n, verse: k + 1, text, tokens });
        });
    }
  /** Verse ids of each chapter: chapters[book][chapter - 1] = [first, last]. */
  const chapterRange = (bi, chapter) => {
    const b = books[bi];
    let first = b.first;
    for (let k = 0; k < chapter - 1; k++) first += b.c[k];
    return [first, first + b.c[chapter - 1] - 1];
  };
  return { library, books, verses, chapterRange };
}

// ---- Number words, as the KJV and Book of Mormon write them ("thirty and fourth", "four hundred and twenty") ----

const UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORD_UNITS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth"];
const ORD_TENS = ["", "", "twentieth", "thirtieth", "fortieth", "fiftieth", "sixtieth", "seventieth", "eightieth", "ninetieth"];

const WORD_VALUE = new Map();
UNITS.forEach((w, i) => WORD_VALUE.set(w, { n: i, ord: false }));
TENS.forEach((w, i) => w && WORD_VALUE.set(w, { n: i * 10, ord: false }));
ORD_UNITS.forEach((w, i) => w && WORD_VALUE.set(w, { n: i, ord: true }));
ORD_TENS.forEach((w, i) => w && WORD_VALUE.set(w, { n: i * 10, ord: true }));
WORD_VALUE.set("hundred", { n: 100, ord: false, mul: true });
WORD_VALUE.set("hundredth", { n: 100, ord: true, mul: true });
WORD_VALUE.set("thousand", { n: 1000, ord: false, mul: true });

/** Regex source matching a written number such as "four hundred and twenty" or "thirty and fourth". */
export const NUMBER_WORDS = `(?:(?:${[...WORD_VALUE.keys()].sort((a, b) => b.length - a.length).join("|")})(?:[\\s-]+(?:and[\\s-]+)?)?)+`;

/** "thirty and fourth" -> 34, "four hundred and twenty" -> 420, "six hundred" -> 600. */
export function parseNumber(phrase) {
  let total = 0, current = 0, any = false;
  for (const w of phrase.toLowerCase().split(/[\s-]+/)) {
    if (w === "and" || !w) continue;
    const v = WORD_VALUE.get(w);
    if (!v) return null;
    any = true;
    if (v.mul) {
      current = (current || 1) * v.n;
      if (v.n >= 1000) (total += current), (current = 0);
    } else current += v.n;
  }
  return any ? total + current : null;
}
