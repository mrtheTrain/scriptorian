/**
 * Finds scripture citations in Webster's text ("Dan. iv.", "2 Cor. xi.", "Job, xl.", "Ps. lxviii.")
 * so they can link to the reader. Webster cites chapters in Roman numerals, sometimes with a verse.
 */

type BookRef = { volume: "ot" | "nt"; book: string };

// Webster's abbreviations (and the OCR's variants of them) -> book ids used by the reader.
const BOOKS: Record<string, BookRef> = {};
const def = (volume: "ot" | "nt", book: string, ...names: string[]) => names.forEach((n) => (BOOKS[n.toLowerCase()] = { volume, book }));
def("ot", "gen", "Gen", "Genesis");
def("ot", "ex", "Ex", "Exod", "Exodus");
def("ot", "lev", "Lev", "Levit");
def("ot", "num", "Num", "Numb");
def("ot", "deut", "Deut");
def("ot", "josh", "Josh");
def("ot", "judg", "Judg", "Judges");
def("ot", "ruth", "Ruth");
def("ot", "1-sam", "1 Sam");
def("ot", "2-sam", "2 Sam");
def("ot", "1-kgs", "1 Kings", "1 Kgs");
def("ot", "2-kgs", "2 Kings", "2 Kgs");
def("ot", "1-chr", "1 Chron", "1 Chr");
def("ot", "2-chr", "2 Chron", "2 Chr");
def("ot", "ezra", "Ezra");
def("ot", "neh", "Neh");
def("ot", "esth", "Esth", "Esther");
def("ot", "job", "Job");
def("ot", "ps", "Ps", "Psal", "Psalm", "Psalms");
def("ot", "prov", "Prov");
def("ot", "eccl", "Eccl", "Eccles");
def("ot", "song", "Cant", "Song");
def("ot", "isa", "Isa", "Is");
def("ot", "jer", "Jer");
def("ot", "lam", "Lam");
def("ot", "ezek", "Ezek");
def("ot", "dan", "Dan");
def("ot", "hosea", "Hos", "Hosea");
def("ot", "joel", "Joel");
def("ot", "amos", "Amos");
def("ot", "obad", "Obad");
def("ot", "jonah", "Jonah");
def("ot", "micah", "Mic", "Micah");
def("ot", "nahum", "Nah", "Nahum");
def("ot", "hab", "Hab");
def("ot", "zeph", "Zeph");
def("ot", "hag", "Hag");
def("ot", "zech", "Zech");
def("ot", "mal", "Mal");
def("nt", "matt", "Mat", "Matt", "Matth");
def("nt", "mark", "Mark");
def("nt", "luke", "Luke");
def("nt", "john", "John");
def("nt", "acts", "Acts");
def("nt", "rom", "Rom");
def("nt", "1-cor", "1 Cor");
def("nt", "2-cor", "2 Cor");
def("nt", "gal", "Gal");
def("nt", "eph", "Eph");
def("nt", "philip", "Phil", "Philip");
def("nt", "col", "Col");
def("nt", "1-thes", "1 Thess", "1 Thes");
def("nt", "2-thes", "2 Thess", "2 Thes");
def("nt", "1-tim", "1 Tim");
def("nt", "2-tim", "2 Tim");
def("nt", "titus", "Tit", "Titus");
def("nt", "philem", "Philem");
def("nt", "heb", "Heb");
def("nt", "james", "James", "Jam", "Jas");
def("nt", "1-pet", "1 Pet");
def("nt", "2-pet", "2 Pet");
def("nt", "1-jn", "1 John");
def("nt", "2-jn", "2 John");
def("nt", "3-jn", "3 John");
def("nt", "jude", "Jude");
def("nt", "rev", "Rev");

const ROMAN = /^m{0,3}(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/;
const VALUES: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };

/** "xxiii" -> 23; tolerates the OCR reading l as I ("Ixviii" -> 68). 0 if not a numeral. */
export function roman(s: string): number {
  let r = s.toLowerCase();
  if (!ROMAN.test(r)) r = r.replace(/^i(?=x)/, "l");
  if (!r || !ROMAN.test(r)) return 0;
  let n = 0;
  for (let i = 0; i < r.length; i++) {
    const v = VALUES[r[i]], next = VALUES[r[i + 1]] ?? 0;
    n += v < next ? -v : v;
  }
  return n;
}

export type Citation = { start: number; end: number; text: string; volume: string; book: string; chapter: number; verse?: number };

const ordinal = "(?:([123]|I{1,3})\\s*)?";
const name = "([A-Z][a-z]{1,7})";
const chapter = "([ivxlcIVXLC]{1,7}|\\d{1,3})";
// A verse number may follow the chapter, but not the "2" of a next citation like "2 Cor.".
// Easton writes chapter and verse with a colon ("Gen. 21:22-34").
const PATTERN = new RegExp(`\\b${ordinal}${name}(?:[.,]\\s*|\\s+)${chapter}(?=[.,;:\\s]|$)\\.?(?:\\s*:?\\s*(\\d{1,3})\\b(?!\\s+[A-Z][a-z]))?`, "g");

/** Citations in a paragraph, in order. Chapters beyond `chapters(volume, book)` are ignored. */
export function findCitations(text: string, chapters?: (volume: string, book: string) => number | undefined): Citation[] {
  const out: Citation[] = [];
  for (const m of text.matchAll(PATTERN)) {
    const [whole, ord, bookName, ch, verse] = m;
    const prefix = ord ? `${ord.replace(/^III$/, "3").replace(/^II$/, "2").replace(/^I$/, "1")} ` : "";
    const ref = BOOKS[(prefix + bookName).toLowerCase()];
    if (!ref) continue;
    const n = /^\d+$/.test(ch) ? Number(ch) : roman(ch);
    if (!n) continue;
    const max = chapters?.(ref.volume, ref.book);
    if (max !== undefined && n > max) continue;
    out.push({ start: m.index!, end: m.index! + whole.length, text: whole, volume: ref.volume, book: ref.book, chapter: n, verse: verse ? Number(verse) : undefined });
  }
  return out;
}
