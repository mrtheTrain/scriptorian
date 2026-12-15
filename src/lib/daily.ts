/**
 * Small comforts for the home page: a verse for each day, and where you left off reading.
 * Today's verse is chosen from these references; its text always comes from the scripture data,
 * never typed here. Every reference was checked against the data when the list was written;
 * the home page simply skips one that doesn't resolve.
 */

export const DAILY_VERSES: [volume: string, book: string, chapter: number, verse: number][] = [
  ["nt", "john", 3, 16], ["nt", "matt", 11, 28], ["nt", "john", 14, 27], ["nt", "john", 13, 34], ["nt", "philip", 4, 13],
  ["nt", "james", 1, 5], ["nt", "2-tim", 1, 7], ["nt", "rev", 21, 4], ["nt", "matt", 5, 14], ["nt", "1-jn", 4, 19],
  ["nt", "rom", 8, 28], ["nt", "matt", 5, 9], ["nt", "luke", 1, 37], ["nt", "john", 15, 12], ["nt", "heb", 11, 1],
  ["ot", "ps", 23, 1], ["ot", "ps", 46, 10], ["ot", "ps", 30, 5], ["ot", "prov", 3, 5], ["ot", "isa", 41, 10],
  ["ot", "isa", 40, 31], ["ot", "isa", 1, 18], ["ot", "josh", 1, 9], ["ot", "lam", 3, 22], ["ot", "ps", 118, 24],
  ["ot", "ps", 34, 18], ["ot", "isa", 43, 2], ["ot", "micah", 6, 8],
  ["bofm", "2-ne", 2, 25], ["bofm", "mosiah", 2, 17], ["bofm", "moro", 10, 4], ["bofm", "ether", 12, 27], ["bofm", "1-ne", 3, 7],
  ["bofm", "alma", 37, 6], ["bofm", "hel", 5, 12], ["bofm", "mosiah", 3, 19], ["bofm", "alma", 32, 21], ["bofm", "ether", 12, 6],
  ["bofm", "moro", 7, 47], ["bofm", "2-ne", 31, 20], ["bofm", "alma", 7, 11], ["bofm", "2-ne", 32, 3], ["bofm", "mosiah", 18, 9],
  ["bofm", "alma", 36, 3], ["bofm", "3-ne", 11, 11], ["bofm", "moro", 10, 32],
  ["dc", "dc", 6, 36], ["dc", "dc", 19, 23], ["dc", "dc", 121, 7], ["dc", "dc", 18, 10], ["dc", "dc", 88, 63],
  ["dc", "dc", 64, 33], ["dc", "dc", 84, 88], ["dc", "dc", 68, 6], ["dc", "dc", 38, 30], ["dc", "dc", 50, 24],
  ["pgp", "moses", 1, 39], ["pgp", "moses", 7, 18],
];

/** The same verse all day, a different one tomorrow (by local date). */
export function todaysVerse(date = new Date()) {
  const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);
  return DAILY_VERSES[day % DAILY_VERSES.length];
}

/** `verse`: the verse at the top of the screen when the reader last scrolled. */
export type LastRead = { volume: string; book: string; chapter: number; title: string; verse?: number };

/** The link back to where you left off, at the verse you were reading. */
export const lastReadPath = (l: { volume: string; book: string; chapter: number; verse?: number }) =>
  `/${l.volume}/${l.book}/${l.chapter}${l.verse && l.verse > 1 ? `#v${l.verse}` : ""}`;
const KEY = "scriptorian.lastRead";

/** Where you left off, kept only in this browser. Storage can be unavailable; that's fine. */
export function getLastRead(): LastRead | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.volume === "string" && typeof v.chapter === "number" ? v : null;
  } catch {
    return null;
  }
}
export function setLastRead(v: LastRead) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* private mode or storage blocked */
  }
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 5 ? "Peace be with you tonight" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Peace be with you tonight";
}
