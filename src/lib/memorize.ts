/**
 * Learning a passage by heart (/play/memorize): its words fade a few at a time until the reader can say it alone.
 * The text shown is always the scripture's own, with words hidden, never changed.
 */
import { parseItem, type Passage } from "./notebook";
import type { VerseIndex } from "./stats";

/** About what fits in one sitting. A longer passage is better learned in parts. */
export const MAX_VERSES = 20;

/** The passage a link names ("bofm.alma.32.21-23"), or null when there is no such one, or it is too long. */
export function passageAt(ref: string, index: VerseIndex): Passage | null {
  const p = parseItem(`verse:${ref}`);
  if (p?.kind !== "verse") return null;
  const last = index.layout.books.find((b) => b.v === p.volume && b.b === p.book)?.c[p.chapter - 1];
  return last && p.verse >= 1 && p.verse <= p.end && p.end <= last && p.end - p.verse < MAX_VERSES ? p : null;
}

/** A verse split into words (odd places) and what stands between them. "Beth-el", "o'er" and "Cæsar" are one word each. */
export const splitWords = (text: string) => text.split(/([\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*)/u);
export const countWords = (text: string) => (splitWords(text).length - 1) / 2;

/** The key that begins a word: "Æneas" is typed "a". */
export const firstLetter = (word: string) => word.normalize("NFD").replace(/^Æ/i, "a").replace(/^Œ/i, "o").charAt(0).toLowerCase();

/**
 * The letter just typed, from what the field holds now and what it held before. A keyboard gives one letter at a
 * time; some phone keyboards send everything typed so far; a swipe or dictation gives a whole word, which counts
 * by its first letter.
 */
export function typedLetter(value: string, before: string): string {
  const fresh = value.startsWith(before) ? value.slice(before.length) : value;
  return (fresh || value.slice(-1)).trim().charAt(0);
}

export type Stage = { name: string; say: string; hide: number; letters?: boolean };
/** `hide`: the share of words that have faded. */
export const STAGES: Stage[] = [
  { name: "Read it", say: "Read it slowly, two or three times. Aloud is best.", hide: 0 },
  { name: "A few words gone", say: "Read it again and fill in the words that have faded.", hide: 0.25 },
  { name: "Most words gone", say: "Say the whole passage. The words left are there to steady you.", hide: 0.6 },
  { name: "First letters", say: "Only the first letters are left. Say it all.", hide: 1, letters: true },
  { name: "From memory", say: "Now without any help.", hide: 1 },
];

/**
 * Whether word number `i` has faded when a share of `hide` has. Steps of the golden ratio spread the blanks evenly,
 * and a word that has faded stays faded as more go. `start` (0 to 1) picks which go first, so another day it's others.
 */
export const isHidden = (i: number, hide: number, start = 0) => (i * 0.6180339887498949 + start) % 1 < hide;

/** How a passage typed by first letters went. One slip is forgiven: it may only have been the wrong key. */
export function howWell(missed: number, words: number): "yes" | "almost" | "no" {
  if (missed <= Math.max(1, words * 0.05)) return "yes";
  return missed <= Math.max(2, words * 0.25) ? "almost" : "no";
}
