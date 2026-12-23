/**
 * Who wrote a book or speaks in it, where the book itself says so, for the study companion: without this it takes
 * the name on the cover for the speaker (Alma 26 is Ammon's, Ether 12 is Moroni's). Each line rests on the verses in
 * `from`, checked in voices.test.ts; a book that doesn't say is left out or said not to.
 */
import type { Passage } from "./askSources";

type Voice = { books: string[]; /** First and last chapter, when it isn't the whole book. */ chapters?: [number, number]; says: string; /** Whose words they are, when they are nearly all one person's. */ by?: string; /** [verse, a word it must hold] */ from: [string, string][] };

const letters = ["rom", "1-cor", "2-cor", "gal", "eph", "philip", "col", "1-thes", "2-thes", "1-tim", "2-tim", "titus", "philem"].map((b) => `nt.${b}`);
export const VOICES: Voice[] = [
  { books: ["nt.matt", "nt.mark", "nt.luke"], says: "tells of Jesus; the parables in it, and what they mean, are his own words", from: [["nt.matt.13.3", "parables"], ["nt.mark.4.2", "parables"], ["nt.luke.8.10", "parables"]] },
  { books: letters, says: "a letter of Paul", by: "Paul", from: letters.map((b) => [`${b}.1.1`, "Paul"]) },
  { books: ["nt.heb"], says: "a letter that doesn't name its writer", from: [] },
  { books: ["nt.james"], says: "a letter of James", by: "James", from: [["nt.james.1.1", "James"]] },
  { books: ["nt.1-pet", "nt.2-pet"], says: "a letter of Peter", by: "Peter", from: [["nt.1-pet.1.1", "Peter"], ["nt.2-pet.1.1", "Peter"]] },
  { books: ["nt.jude"], says: "a letter of Jude", by: "Jude", from: [["nt.jude.1.1", "Jude"]] },
  { books: ["nt.rev"], says: "what John saw and heard", from: [["nt.rev.1.4", "John"]] },
  { books: ["bofm.1-ne", "bofm.2-ne"], says: "written by Nephi, who also records the words of Lehi, Jacob and Isaiah", from: [["bofm.1-ne.1.1", "Nephi"], ["bofm.2-ne.33.3", "Nephi"]] },
  { books: ["bofm.jacob"], says: "written by Jacob", by: "Jacob", from: [["bofm.jacob.1.2", "Jacob"]] },
  { books: ["bofm.enos"], says: "written by Enos", by: "Enos", from: [["bofm.enos.1.1", "Enos"]] },
  { books: ["bofm.w-of-m"], says: "written by Mormon", by: "Mormon", from: [["bofm.w-of-m.1.1", "Mormon"]] },
  { books: ["bofm.mosiah", "bofm.alma", "bofm.hel", "bofm.4-ne"], says: "Mormon's record of what many people said and did", from: [["bofm.w-of-m.1.9", "Mormon"], ["bofm.3-ne.5.12", "Mormon"], ["bofm.4-ne.1.23", "Mormon"]] },
  { books: ["bofm.alma"], chapters: [26, 26], says: "the words of Ammon to his brethren", by: "Ammon", from: [["bofm.alma.26.1", "Ammon"]] },
  { books: ["bofm.alma"], chapters: [36, 42], says: "the words of Alma to his sons", by: "Alma", from: [["bofm.alma.36.1", "son"], ["bofm.alma.35.16", "sons"]] },
  { books: ["bofm.mosiah"], chapters: [2, 4], says: "mostly the words of king Benjamin; in 3:3-27 those an angel gave him", from: [["bofm.mosiah.2.7", "Benjamin"], ["bofm.mosiah.3.2", "angel"], ["bofm.mosiah.4.4", "Benjamin"]] },
  { books: ["bofm.mosiah"], chapters: [13, 16], says: "mostly the words of Abinadi; chapter 14 is Isaiah's", from: [["bofm.mosiah.13.25", "Abinadi"], ["bofm.mosiah.14.1", "Isaiah"], ["bofm.mosiah.16.1", "Abinadi"]] },
  { books: ["bofm.hel"], chapters: [13, 15], says: "mostly the words of Samuel the Lamanite", by: "Samuel the Lamanite", from: [["bofm.hel.13.5", "Samuel, a Lamanite"], ["bofm.hel.14.1", "Samuel"]] },
  { books: ["bofm.3-ne"], says: "Mormon's record; where Jesus visits the people, much of it is his words", from: [["bofm.3-ne.5.12", "Mormon"], ["bofm.3-ne.11.10", "Jesus"]] },
  { books: ["bofm.3-ne"], chapters: [12, 14], says: "the words of Jesus", by: "Jesus", from: [["bofm.3-ne.12.1", "Jesus"], ["bofm.3-ne.15.1", "Jesus"]] },
  { books: ["bofm.morm"], chapters: [1, 7], says: "written by Mormon", by: "Mormon", from: [["bofm.morm.1.1", "Mormon"]] },
  { books: ["bofm.morm"], chapters: [8, 9], says: "written by Moroni", by: "Moroni", from: [["bofm.morm.8.1", "Moroni"]] },
  { books: ["bofm.ether"], says: "written by Moroni from the record of the Jaredites; in chapter 12 he tells of the Lord speaking with him", by: "Moroni", from: [["bofm.ether.1.1", "Moroni"], ["bofm.ether.12.26", "Lord"]] },
  { books: ["bofm.moro"], says: "written by Moroni", by: "Moroni", from: [["bofm.moro.1.1", "Moroni"]] },
  { books: ["bofm.moro"], chapters: [7, 7], says: "the words of Mormon, written down by his son Moroni", by: "Mormon", from: [["bofm.moro.7.1", "Mormon"]] },
  { books: ["bofm.moro"], chapters: [8, 9], says: "a letter of Mormon to his son Moroni", by: "Mormon", from: [["bofm.moro.8.1", "Mormon"], ["bofm.moro.9.1", "son"]] },
  { books: ["pgp.abr"], says: "written as Abraham's own account", from: [["pgp.abr.1.1", "Abraham"]] },
  { books: ["pgp.js-h"], says: "Joseph Smith's own account", from: [["pgp.js-h.1.3", "born"]] },
];

/** The chapter's own line before the book's. */
export function voiceOf(p: Passage): Voice | undefined {
  const [volume, book, c] = p.ref.split(".");
  const mine = VOICES.filter((v) => v.books.includes(`${volume}.${book}`) && (!v.chapters || (v.chapters[0] <= Number(c) && Number(c) <= v.chapters[1])));
  return mine.find((v) => v.chapters) ?? mine[0];
}

/** "1 Corinthians, Colossians: a letter of Paul" for the books and chapters these verses come from. */
export function voicesOf(passages: Passage[]): string[] {
  const out = new Map<string, Set<string>>();
  for (const p of passages) {
    const voice = voiceOf(p);
    if (!voice) continue;
    const title = p.label.replace(/ \d+:\d+$/, "");
    const [from, to] = voice.chapters ?? [0, 0];
    const where = !from ? title : `${title} ${from === to ? from : `${from}-${to}`}`;
    out.set(voice.says, (out.get(voice.says) ?? new Set()).add(where));
  }
  return [...out].map(([says, where]) => `${[...where].join(", ")}: ${says}`);
}
