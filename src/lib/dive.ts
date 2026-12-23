/**
 * Dictionary Dive (/play/dive): a word in its verse, and four meanings to choose from, all of them Webster's own
 * words from 1828. The words are in public/games/dive.json, built by scripts/build-games.mjs from a list chosen by
 * reading (scripts/lib/dive-words.mjs); shapes here must match that script.
 */
import { dueItems, type Practice } from "./practice";

export type DiveWord = {
  /** Webster's headword, and the word as the verse has it. */
  w: string;
  f: string;
  /** The verse: "nt.1-thes.4.15", "1 Thessalonians 4:15" and its text. */
  at: string;
  r: string;
  v: string;
  pos: "n" | "v" | "a" | "d";
  /** What the meaning is about. Words that share a kind are never set against each other. */
  k: string[];
  /** The sense that fits the verse, and another sense of the same word that doesn't. */
  s: string;
  o?: string;
};

export const ROUND = 8;
export const wordItem = (w: DiveWord) => `word:${w.w}`;

let words: Promise<DiveWord[]> | undefined;
export const loadDive = () => {
  words ??= fetch("/games/dive.json").then((r) => {
    if (!r.ok) throw new Error(`Could not load the words (${r.status})`);
    return r.json() as Promise<DiveWord[]>;
  });
  words.catch(() => (words = undefined));
  return words;
};

export function shuffle<T>(list: readonly T[], random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The next words to play: those ready to see again, then new ones, then those that come back soonest. */
export function nextRound(all: DiveWord[], practice: Practice, random = Math.random): DiveWord[] {
  const known = new Map(all.map((w) => [wordItem(w), w]));
  const due = dueItems(practice, "word").flatMap((i) => known.get(i) ?? []);
  const fresh = shuffle(all.filter((w) => !practice[wordItem(w)]), random);
  const rest = all.filter((w) => practice[wordItem(w)] && !due.includes(w)).sort((a, b) => practice[wordItem(a)].due.localeCompare(practice[wordItem(b)].due));
  return shuffle([...due, ...fresh, ...rest].slice(0, ROUND), random);
}

/** A sense as a choice: begun with a capital and without its closing mark, so nothing but the meaning tells them apart. */
export const asChoice = (sense: string) => sense.charAt(0).toUpperCase() + sense.slice(1).replace(/[\s.;:,]+$/, "");

export type Choice = { text: string; right?: true; /** Another sense of the same word. */ same?: true; /** The word it does belong to. */ of: string };
/** Four meanings: the right one, another sense of the word where there is one, and others' of the same part of speech. */
export function choicesFor(word: DiveWord, all: DiveWord[], random = Math.random): Choice[] {
  const out: Choice[] = [{ text: asChoice(word.s), right: true, of: word.w }];
  if (word.o) out.push({ text: asChoice(word.o), same: true, of: word.w });
  const kinds = new Set(word.k);
  for (const x of shuffle(all, random)) {
    if (out.length === 4) break;
    if (x.w === word.w || x.pos !== word.pos || x.k.some((k) => kinds.has(k)) || new RegExp(`\\b${word.w}`, "i").test(x.s)) continue;
    x.k.forEach((k) => kinds.add(k));
    out.push({ text: asChoice(x.s), of: x.w });
  }
  return shuffle(out, random);
}

/** The verse around its word. */
export function around(w: DiveWord): [before: string, word: string, after: string] {
  const at = new RegExp(`(?<![A-Za-z])${w.f}(?![A-Za-z])`).exec(w.v)?.index ?? 0;
  return [w.v.slice(0, at), w.v.slice(at, at + w.f.length), w.v.slice(at + w.f.length)];
}
