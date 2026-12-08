// The simpler insights: names for Deity, every question, words found in only one book, theme profiles.
import { THEMES } from "../../src/lib/themes.ts";

/**
 * Names and titles for Deity, counted as phrases (longest first, so "Lord God" isn't also
 * counted as "Lord" and "God"). Capitalized forms only, to skip "lord" for a human master.
 */
export const DEITY = [
  { id: "lord", label: "Lord" },
  { id: "god", label: "God" },
  { id: "lord-god", label: "Lord God" },
  { id: "lord-of-hosts", label: "Lord of Hosts" },
  { id: "jehovah", label: "Jehovah" },
  { id: "almighty", label: "Almighty" },
  { id: "most-high", label: "Most High" },
  { id: "holy-one-of-israel", label: "Holy One of Israel" },
  { id: "father", label: "the Father" },
  { id: "jesus", label: "Jesus" },
  { id: "christ", label: "Christ" },
  { id: "son-of-god", label: "Son of God" },
  { id: "son-of-man", label: "Son of Man" },
  { id: "only-begotten", label: "Only Begotten" },
  { id: "lamb", label: "Lamb" },
  { id: "messiah", label: "Messiah" },
  { id: "redeemer", label: "Redeemer" },
  { id: "savior", label: "Savior" },
  { id: "holy-ghost", label: "Holy Ghost" },
  { id: "spirit-of-the-lord", label: "Spirit of the Lord" },
];

const PATTERNS = [
  ["lord-of-hosts", /\b(?:Lord|LORD) of hosts\b/g],
  ["lord-god", /\b(?:Lord|LORD) (?:God|GOD|Jehovah|JEHOVAH)\b/g],
  ["holy-one-of-israel", /\bHoly One of Israel\b/g],
  ["spirit-of-the-lord", /\bSpirit of the (?:Lord|LORD)\b/g],
  ["son-of-god", /\bSon of (?:God|the living God)\b/g],
  ["son-of-man", /\bSon of Man\b/gi],
  ["only-begotten", /\bOnly Begotten\b/gi],
  ["holy-ghost", /\bHoly (?:Ghost|Spirit)\b/g],
  ["most-high", /\bMost High\b/g],
  ["lamb", /\bLamb\b/g],
  ["father", /\b(?:the|Eternal|Heavenly|Holy|my|our) Father\b(?! of)/g],
  ["jesus", /\bJesus\b/g],
  ["christ", /\bChrist\b/g],
  ["messiah", /\bMessiah\b/g],
  ["redeemer", /\bRedeemer\b/g],
  ["savior", /\bSavio(?:u)?r\b/g],
  ["jehovah", /\bJehovah\b|\bJEHOVAH\b/g],
  ["almighty", /\bAlmighty\b/g],
  ["lord", /\bLord\b|\bLORD\b/g],
  ["god", /\bGod\b|\bGOD\b/g],
];

/** Books where "son of man" is God's address to the prophet, not a title of Deity. */
const SON_OF_MAN_IS_THE_PROPHET = new Set(["ezek", "dan"]);

export function deity({ books, verses }) {
  const counts = books.map(() => Object.fromEntries(DEITY.map((d) => [d.id, 0])));
  for (const v of verses) {
    let text = v.text;
    for (const [id, re] of PATTERNS) {
      if (id === "son-of-man" && SON_OF_MAN_IS_THE_PROPHET.has(books[v.book].b)) continue;
      text = text.replace(re, () => {
        counts[v.book][id]++;
        return "…"; // consumed, so shorter titles inside it aren't counted again
      });
    }
  }
  return {
    names: DEITY,
    books: books.map((b, i) => ({ i, counts: DEITY.map((d) => counts[i][d.id]) })),
  };
}

/** Every sentence that ends in a question mark, with its verse. */
export function questions({ books, verses }) {
  const out = []; // [verse id, question text]
  for (const v of verses) {
    if (!v.text.includes("?")) continue;
    // A sentence ends at . ? ! or ; (KJV sentences run long); keep the ones ending in "?".
    for (const m of v.text.matchAll(/[^.?!;:]*\?/g)) {
      const q = m[0].replace(/^[\s,)'’"]+/, "").trim();
      if (q.split(/\s+/).length >= 2) out.push([v.id, q]);
    }
  }
  const byBook = books.map(() => 0);
  for (const [id] of out) byBook[verses[id].book]++;
  return { total: out.length, byBook, list: out };
}

/** Content words used in only one book (at least 3 times), per book; and each book's one-time words. */
export function unique({ books, verses }, isContentWord) {
  const where = new Map(); // word -> Map(book -> count)
  for (const v of verses)
    for (const w of v.tokens) {
      if (!isContentWord(w)) continue;
      let m = where.get(w);
      if (!m) where.set(w, (m = new Map()));
      m.set(v.book, (m.get(v.book) ?? 0) + 1);
    }
  const perBook = books.map(() => ({ only: [], hapax: 0 }));
  for (const [w, m] of where) {
    if (m.size !== 1) continue;
    const [[book, n]] = [...m];
    if (n === 1) perBook[book].hapax++;
    if (n >= 3) perBook[book].only.push([w, n]);
  }
  for (const p of perBook) p.only.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return { books: perBook.map((p, i) => ({ i, hapax: p.hapax, only: p.only.slice(0, 60), onlyCount: p.only.length })) };
}

/** Uses per 10,000 words of each theme's words, per book. */
export function themes({ books, verses }) {
  const of = new Map();
  THEMES.forEach((t, k) => t.words.forEach((w) => of.set(w, k)));
  const counts = books.map(() => THEMES.map(() => 0));
  for (const v of verses) for (const w of v.tokens) if (of.has(w)) counts[v.book][of.get(w)]++;
  return {
    themes: THEMES.map((t) => ({ id: t.id, label: t.label })),
    books: books.map((b, i) => ({ i, rates: counts[i].map((n) => Math.round((100000 * n) / Math.max(b.words, 1)) / 10) })),
  };
}
