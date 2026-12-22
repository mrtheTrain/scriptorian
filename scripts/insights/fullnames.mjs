// Full names in the Doctrine and Covenants and the Pearl of Great Price, whose people have surnames: "Newel K.
// Whitney" is one person, not a Newel and a Whitney. Found in the text itself, like the other names: a given
// name, any initials, a surname and "Jun." or "Sen.". Forms of one name are joined ("W. W. Phelps", "William W.
// Phelps"), and a name standing alone ("my servant Joseph", "Mr. Harris") is joined to a full name only when its own
// section settles who is meant. Otherwise it stays an entry of its own: nothing here is guessed from history.

/** Volumes whose people are named this way. */
export const FULL_NAME_VOLUMES = new Set(["dc", "pgp"]);

/** Places of two words whose first word is an ordinary one, or is named nowhere else. */
const PLACES = ["New York", "South Carolina", "South Bainbridge", "Great Britain", "Far West", "Olaha Shinehah"];

/** A given name that is also an everyday word (D&C 75:15). */
const GIVEN = new Set(["Calves"]);
/** Capitalized words that only stand beside a name: "called by the Chaldeans Rahleenos" (Abraham 1:14), a title (JS—H 1:58). */
const NOT_GIVEN = new Set(["Chaldeans", "Squire"]);

/**
 * Names the section settles in words a rule can't follow, by verse or whole section, each with the words that settle it.
 * Read the verses before adding one.
 */
const SETTLED = [
  // "my servant Joseph", whose wife is "Emma Smith, your wife" (132:51); her husband is "Joseph Smith, Jun." (25:5).
  ["dc 132", "Joseph", "Joseph Smith, Jun."],
  // "counselor unto my servant Joseph" (124:91), as "my servant William Law" is named in 124:126.
  ["dc 124:91", "William", "William Law"],
  // Goes on from "Let my servant William Law also receive the keys" (124:97).
  ["dc 124:101", "William", "William Law"],
  // "My father, Joseph Smith, Sen." (1:3), then "my father, Joseph Smith".
  ["js-h 1:4", "Joseph Smith", "Joseph Smith, Sen."],
  // "my mother, Lucy Smith (whose name, previous to her marriage, was Mack, daughter of Solomon Mack)".
  ["js-h 1:4", "Mack", "Lucy Smith"],
];

/** Names standing alone that are not the person their section, or the Bible, would suggest: [verse, name]. */
const ON_ITS_OWN = [
  ["dc 23:5", "Joseph"], // spoken to before, and apart from, Joseph Knight (23:6)
  ["dc 135:7", "John"], // the John who "saw" the martyrs under the altar, not John Taylor (135:2)
  ["js-h 1:4", "Lucy"], // "my sisters, Sophronia, Catherine, and Lucy", not their mother
  // People the revelations speak to, not King David or the apostle Peter; no surname is given.
  ["dc 14:11", "David"],
  ["dc 30:1", "David"],
  ["dc 16:1", "Peter"],
  ["dc 30:5", "Peter"],
];

const WORD = String.raw`[A-Z][a-z]+(?:[A-Z][a-z]+)?(?:-[A-Za-z][a-z]+)*`; // Smith, McLellin
/** "Joseph Smith, Jun.", "Newel K. Whitney", "W. W. Phelps", "A. Sidney Gilbert", "Joseph Smith's, Sen.". */
const FULL = new RegExp(String.raw`(?:((?:[A-Z]\. )?)(${WORD})((?: [A-Z]\.)*)|([A-Z]\. [A-Z]\.)) (${WORD})\b(?:(?:['’]s)?, (Jun|Sen)\.)?`, "y");
const TITLE = /\b(?:Mr\.|Dr\.|Professor) $/;

const isInitial = (s) => /^[A-Z]\.$/.test(s);
const initials = (given) => given.map((g) => g[0]).join("");

/** Whether two written forms are one name: the same surname, and given names that don't disagree. */
function sameName(a, b) {
  if (a.last !== b.last || (a.suffix === "Sen") !== (b.suffix === "Sen")) return false;
  if (!a.first || !b.first) return initials(a.given) === initials(b.given); // "W. W. Phelps"
  const middle = (n) => n.given.slice(n.given.indexOf(n.first) + 1).join(" ");
  return a.first === b.first && (!middle(a) || !middle(b) || middle(a) === middle(b));
}

/**
 * Finds the full names. `isGiven(word)` says whether a capitalized word can be a given name, `isSurname(word)` a surname.
 * Returns `people` (label -> written forms) and two lookups by verse id and position in the verse:
 * `named` for a word inside a full name or settled by hand, `meant` for a name standing alone.
 */
export function fullNames({ books, verses }, { isGiven, isSurname }) {
  const section = (v) => `${books[v.book].b} ${v.chapter}`;
  const inScope = verses.filter((v) => FULL_NAME_VOLUMES.has(books[v.book].v));
  const lists = (list, v, name) => list.find(([at, n]) => n === name && (at === section(v) || at === `${section(v)}:${v.verse}`));

  // --- Every full name as written ---
  const spans = []; // { verse, start, end, form }
  const forms = new Map(); // "Newel K. Whitney" -> { text, given, first, last, suffix, n }
  for (const v of inScope) {
    let from = 0;
    for (const m of v.text.matchAll(/(?<![A-Za-z'’-])[A-Z]/g)) {
      if (m.index < from) continue;
      const place = PLACES.find((p) => v.text.startsWith(p, m.index) && !/[A-Za-z]/.test(v.text[m.index + p.length] ?? ""));
      if (place) {
        spans.push({ verse: v.id, start: m.index, end: (from = m.index + place.length), place });
        continue;
      }
      FULL.lastIndex = m.index;
      const f = FULL.exec(v.text);
      if (!f) continue;
      const [all, before, first, after, only, last, suffix] = f;
      // An initial after it marks a given name, even one that is another word elsewhere ("Selah J. Griffin").
      if (!isSurname(last) || (first && !after && (NOT_GIVEN.has(first) || !(GIVEN.has(first) || isGiven(first))))) continue;
      const given = [before, first, after, only].join(" ").split(" ").filter(Boolean);
      const text = `${given.join(" ")} ${last}${suffix ? `, ${suffix}.` : ""}`;
      if (!forms.has(text)) forms.set(text, { text, given, first: given.find((g) => !isInitial(g)), last, suffix, n: 0 });
      const form = forms.get(text);
      form.n++;
      spans.push({ verse: v.id, start: m.index, end: (from = m.index + all.length), form });
    }
  }

  // --- One person for all the forms of a name, labelled with the fullest ---
  // The text writes "Sen." when it means the father, so a plain "Joseph Smith" goes with "Joseph Smith, Jun.".
  const people = [];
  for (const form of [...forms.values()].sort((a, b) => b.text.length - a.text.length || b.n - a.n)) {
    const p = people.find((x) => x.forms.every((f) => sameName(f, form)));
    if (p) p.forms.push(form);
    else people.push({ label: form.text, kind: "person", forms: [form], given: form.first, last: form.last, senior: form.suffix === "Sen" });
  }
  const byLabel = new Map(people.map((p) => [p.label, p]));
  const byForm = new Map(people.flatMap((p) => p.forms.map((f) => [f, p])));
  const byPlace = new Map(PLACES.map((label) => [label, { label, kind: "place", forms: [] }]));

  const inVerse = new Map(); // verse id -> spans with who they name
  const inSection = new Map(); // section -> [{ verse, start, who }] in order
  for (const s of spans) {
    const v = verses[s.verse];
    const settled = s.form && lists(SETTLED, v, s.form.text);
    s.who = s.place ? byPlace.get(s.place) : settled ? byLabel.get(settled[2]) : byForm.get(s.form);
    if (!inVerse.has(s.verse)) inVerse.set(s.verse, []);
    inVerse.get(s.verse).push(s);
    if (s.place) continue;
    if (!inSection.has(section(v))) inSection.set(section(v), []);
    inSection.get(section(v)).push(s);
  }

  /** Who the word at this place names, when it's part of a full name or settled by hand. */
  const named = (word, verseId, index) => {
    const span = inVerse.get(verseId)?.find((s) => index >= s.start && index < s.end);
    if (span) return span.who;
    const settled = lists(SETTLED, verses[verseId], word);
    return settled ? byLabel.get(settled[2]) : undefined;
  };

  /**
   * Who a name standing alone means: the one person of that name its section has named in full so far, or else the one it
   * goes on to name. A surname needs its title ("Mr. Harris"); "sons of Levi" and "remnant of Jacob" are forefathers.
   * Undefined when no one, or more than one, fits.
   */
  const meant = (word, verseId, index) => {
    const v = verses[verseId];
    const before = v.text.slice(0, index);
    if (lists(ON_ITS_OWN, v, word) || /\bof $/.test(before)) return undefined;
    const surname = TITLE.test(before);
    const fits = (inSection.get(section(v)) ?? []).filter((s) => (surname ? s.who.last === word : s.who.given === word && !s.who.senior));
    const soFar = fits.filter((s) => s.verse < verseId || (s.verse === verseId && s.start < index));
    const who = new Set((soFar.length ? soFar : fits).map((s) => s.who));
    return who.size === 1 ? [...who][0] : undefined;
  };

  /** A name the revelations leave standing alone that isn't the Bible figure of the same name. */
  const onItsOwn = (word, verseId) => !!lists(ON_ITS_OWN, verses[verseId], word);

  return { people, spans, named, meant, onItsOwn };
}
