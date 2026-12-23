/** Finding things to put in a connection: from what the reader types, and from the verses already in it. */
import { lookup } from "./dictionary";
import { loadNames } from "./insights";
import { baseName, nodePath } from "./names";
import { nameItem, parseItem, rootItem, sameItem, verseItem, wordItem } from "./notebook";
import { loadLexEntry, parseStrong } from "./originals";
import { parseReference } from "./reference";
import { loadRelated, loadSimilar, loadVerseIndex, loadWord } from "./stats";

export type Found = { items: string[]; hint?: string };
const NAMES_SHOWN = 4;

/** What "Alma 32:21-23", "faith", "Moroni" or "H157" could mean, the likeliest first. */
export async function findItems(typed: string): Promise<Found> {
  const q = typed.trim();
  if (q.length < 2) return { items: [] };
  const index = await loadVerseIndex();
  const items: string[] = [];
  let hint: string | undefined;

  const ref = parseReference(q, index.layout.books);
  if (ref?.problem) hint = ref.problem;
  else if (ref?.chapter && ref.verse) {
    const end = Number(/[-–—]\s*(\d{1,3})$/.exec(q)?.[1] ?? ref.verse);
    items.push(verseItem(ref.book.v, ref.book.b, ref.chapter, ref.verse, Math.min(end, ref.book.c[ref.chapter - 1])));
  } else if (ref?.chapter) hint = `Add a verse, such as ${ref.book.t} ${ref.chapter}:1.`;

  const strong = parseStrong(q);
  if (strong && (await loadLexEntry(strong).catch(() => undefined))) items.push(rootItem(strong));

  // A word or a name: several words can only be a name ("Joseph Smith").
  if (/^\p{L}[\p{L}'’. -]*$/u.test(q)) {
    const names = await loadNames();
    const lower = q.toLowerCase();
    const hits = names.nodes
      .map(([label, , , verses], i) => ({ i, n: verses.length, exact: baseName(label).toLowerCase() === lower || label.toLowerCase() === lower, starts: label.toLowerCase().startsWith(lower) }))
      .filter((h) => h.exact || (h.starts && lower.length >= 3))
      .sort((a, b) => Number(b.exact) - Number(a.exact) || b.n - a.n)
      .slice(0, NAMES_SHOWN)
      .map((h) => nameItem(nodePath(names, h.i)));
    const word = /\s/.test(q) ? null : wordItem(q);
    const known = word && ((await loadWord(word.slice(5)).catch(() => null)) || (await lookup(word.slice(5)).catch(() => null))?.entries.length);
    // "Moroni" is a name first; "faith" a word.
    const words = word && known ? [word] : [];
    items.push(...(/^\p{Lu}/u.test(q) ? [...hits, ...words] : [...words, ...hits]));
  }
  return { items, hint };
}

/** Verses close to the ones already gathered, by shared words and by meaning, to weigh adding. */
export async function closeVerses(items: string[], many = 5): Promise<string[]> {
  const verses = items.map(parseItem).filter((i) => i?.kind === "verse");
  const index = await loadVerseIndex();
  const lists = await Promise.all(
    verses.slice(-2).flatMap((v) => [
      loadRelated(v.volume, v.book).then((r) => (r[v.chapter - 1]?.[v.verse - 1] ?? []).map(([id]) => id), () => []),
      loadSimilar(v.volume, v.book).then((r) => r[v.chapter - 1]?.[v.verse - 1] ?? [], () => []),
    ]),
  );
  // One from each list in turn, so neither way of matching crowds out the other.
  const out: string[] = [];
  for (let k = 0; k < 15 && out.length < many; k++)
    for (const list of lists) {
      if (list[k] === undefined || out.length >= many) continue;
      const r = index.ref(list[k]);
      const item = verseItem(r.volume, r.book, r.chapter, r.verse);
      if (![...items, ...out].some((x) => sameItem(x, item))) out.push(item);
    }
  return out;
}
