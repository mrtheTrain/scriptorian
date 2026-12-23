/**
 * Reads a scripture reference as people type it ("Alma 32:21", "1 ne 3 7", "D&C 76", "Jude 3") so search
 * can open it. Books are matched by title, by the start of the title ("deut", "philip"), or by the usual
 * abbreviations below, against the books in public/stats/layout.json.
 */
import type { LayoutBook } from "./stats";

export type Reference = {
  book: LayoutBook;
  /** Missing when only a book was typed, or when `problem` is set. */
  chapter?: number;
  verse?: number;
  /** The book was recognized, but it has no such chapter or verse. */
  problem?: string;
};

// Abbreviations that aren't simply the start of the title (or would fit two books). Without spaces or periods.
const ABBREVIATIONS: Record<string, string> = {
  gn: "gen", dt: "deut", jdg: "judg", jgs: "judg", jud: "judg", ps: "ps", pss: "ps", prv: "prov", qoh: "eccl",
  song: "song", songofsolomon: "song", songofsongs: "song", canticles: "song", sos: "song", is: "isa", ezk: "ezek", jl: "joel", hb: "hab", zc: "zech",
  mt: "matt", mk: "mark", mrk: "mark", lk: "luke", jn: "john", jhn: "john", phil: "philip", php: "philip", phlm: "philem", phm: "philem", jas: "james", rv: "rev", revelations: "rev",
  wofm: "w-of-m", wom: "w-of-m", mrm: "morm", mni: "moro",
  dc: "dc", "d&c": "dc", "doctrine&covenants": "dc", section: "dc", sec: "dc",
  jsm: "js-m", jsmatthew: "js-m", jsh: "js-h", jshistory: "js-h", aoff: "a-of-f", af: "a-of-f",
  "1sm": "1-sam", "2sm": "2-sam", "1kgs": "1-kgs", "2kgs": "2-kgs", "1chr": "1-chr", "2chr": "2-chr",
  "1jn": "1-jn", "2jn": "2-jn", "3jn": "3-jn", "1pt": "1-pet", "2pt": "2-pet", "1tm": "1-tim", "2tm": "2-tim",
};

const NUMBERS: Record<string, string> = {
  i: "1", ii: "2", iii: "3", iv: "4", first: "1", second: "2", third: "3", fourth: "4", "1st": "1", "2nd": "2", "3rd": "3", "4th": "4",
};

/** A book's name with only its letters, digits and "&": "1 Nephi" and "1 ne." -> "1nephi", "1ne". */
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9&]+/g, "");

function findBook(typed: string, books: LayoutBook[]): LayoutBook | null {
  // "First Nephi", "II Samuel" -> "1 Nephi", "2 Samuel".
  const name = squash(typed.toLowerCase().replace(/^(first|second|third|fourth|1st|2nd|3rd|4th|i{1,3}|iv)\s+/, (_, n: string) => `${NUMBERS[n]} `));
  if (!name) return null;
  const exact = books.find((b) => squash(b.t) === name || squash(b.b) === name);
  if (exact) return exact;
  const id = Object.hasOwn(ABBREVIATIONS, name) ? ABBREVIATIONS[name] : undefined;
  if (id) return books.find((b) => b.b === id) ?? null;
  // The start of one title only: "mor" could be Mormon or Moroni. Three letters at least, or two after a number ("1 ne").
  if (name.replace(/^\d/, "").length < (/^\d/.test(name) ? 2 : 3)) return null;
  const starts = books.filter((b) => squash(b.t).startsWith(name));
  return starts.length === 1 ? starts[0] : null;
}

const label = (b: LayoutBook) => (b.v === "dc" ? "section" : "chapter");
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The reference in `text`, or null when it isn't one (a search for words, for instance). */
export function parseReference(text: string, books: LayoutBook[]): Reference | null {
  const t = text.trim().replace(/[–—]/g, "-");
  // A whole title on its own ("Alma", "1 Nephi").
  const whole = books.find((b) => squash(b.t) === squash(t));
  if (whole) return { book: whole };

  // Name, chapter, then perhaps a verse and the end of a range, which isn't needed to open the first verse.
  const m = /^(.*?[a-z.&)])\s*(\d{1,3})(?:\s*[:.,\s]\s*(\d{1,3})(?:\s*[-,]\s*[\d:,\s-]+)?|\s*-\s*\d{1,3})?$/i.exec(t);
  if (!m) return null;
  const book = findBook(m[1], books);
  if (!book) return null;
  let chapter = Number(m[2]);
  let verse = m[3] ? Number(m[3]) : undefined;
  // In a book of one chapter, "Jude 3" is verse 3.
  if (book.c.length === 1 && verse === undefined && chapter > 1) [chapter, verse] = [1, chapter];

  if (chapter < 1 || chapter > book.c.length) return { book, problem: `${book.t} has ${count(book.c.length, label(book))}.` };
  if (verse !== undefined && (verse < 1 || verse > book.c[chapter - 1])) {
    return { book, chapter, problem: `${book.t} ${chapter} has ${count(book.c[chapter - 1], "verse")}.` };
  }
  return { book, chapter, verse };
}

/** Books whose names are everyday words: in lower case ("his acts 2 days ago") they are read as words, not books. */
const EVERYDAY = new Set(["acts", "job", "judges", "kings", "mark", "numbers"]);
/** Short names that are words first: "Is 3 a holy number?" isn't Isaiah, though "Is 53:5" is. */
const WORDS_FIRST = new Set(["ex", "is", "number", "pro", "song", "word", "words"]);

export type FoundReference = Reference & { chapter: number; end?: number; at: [from: number, to: number] };
/**
 * The references named in running text, in order: "How does this compare with Hebrews 11:1?". `end` is the last
 * verse of a range, `at` where the reference stands in the text. Only chapters and verses that exist.
 */
export function referencesIn(text: string, books: LayoutBook[]): FoundReference[] {
  const out: FoundReference[] = [];
  for (const m of text.matchAll(/(?<![\d:.-])(\d{1,3})(?:\s*:\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?)?(?![\d:])/g)) {
    // The book's name is in the words just before the number: the longest run of them that is one.
    const before = [...text.slice(0, m.index).matchAll(/[A-Za-z0-9&.—]+/g)].slice(-4);
    if (!before.length || /[^\s]/.test(text.slice(before[before.length - 1].index + before[before.length - 1][0].length, m.index))) continue;
    for (let k = 0; k < before.length; k++) {
      const name = text.slice(before[k].index, m.index).trim();
      const lower = !/^(?:[A-Z]|\d\s*[A-Z])/.test(name);
      const plain = name.toLowerCase();
      if (lower && !/^(?:section|sec\.?|d&c)$/i.test(name) && (EVERYDAY.has(plain) || (!m[2] && !books.some((b) => b.t.toLowerCase() === plain)))) continue;
      if (!m[2] && WORDS_FIRST.has(plain)) continue;
      const ref = parseReference(`${name} ${m[1]}${m[2] ? `:${m[2]}` : ""}`, books);
      if (!ref) continue;
      if (ref.chapter && !ref.problem) {
        const end = m[3] && ref.verse ? Math.min(Number(m[3]), ref.book.c[ref.chapter - 1]) : undefined;
        out.push({ ...ref, chapter: ref.chapter, end: end && ref.verse && end > ref.verse ? end : undefined, at: [before[k].index, m.index + m[0].length] });
      }
      break;
    }
  }
  return out;
}

/** "Alma 32:21", "Alma 32" or "Alma". */
export const referenceLabel = (r: Reference) => `${r.book.t}${r.chapter ? ` ${r.chapter}` : ""}${r.verse ? `:${r.verse}` : ""}`;
/** Where the reader opens it. */
export const referencePath = (r: Reference) => `/${r.book.v}/${r.book.b}${r.chapter ? `/${r.chapter}` : ""}${r.verse ? `#v${r.verse}` : ""}`;
