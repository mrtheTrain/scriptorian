/**
 * Word and phrase search over the word index (public/stats/words/): verses that have every word, or
 * with "quotes", the exact phrase. Common words aren't indexed; they only count inside a phrase,
 * where the verse text itself is checked.
 */
import { loadBook } from "./scriptures";
import { loadWord, type VerseIndex } from "./stats";
import { isContentWord, tokenize } from "./textstats";

export type WordResults = { ids: number[]; total: number; terms: string[]; phrase?: string; note?: string };

const MAX_PHRASE_CHECK = 4000;
const flat = (s: string) => tokenize(s).join(" ");

/** Ids in both sorted lists. */
export function intersect(a: number[], b: number[]): number[] {
  const out: number[] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) (out.push(a[i]), i++, j++);
    else if (a[i] < b[j]) i++;
    else j++;
  }
  return out;
}

export async function searchWords(query: string, index: VerseIndex, keep?: (id: number) => boolean): Promise<WordResults> {
  const quoted = /^\s*["“](.+)["”]\s*$/.exec(query)?.[1];
  const terms = [...new Set(tokenize(quoted ?? query))];
  const keys = terms.filter(isContentWord);
  if (!keys.length) return { ids: [], total: 0, terms, note: "Add a less common word: words like “the” and “and” aren't indexed on their own." };
  const infos = await Promise.all(keys.map(loadWord));
  if (infos.some((w) => !w)) {
    const missing = keys.filter((_, i) => !infos[i]);
    return { ids: [], total: 0, terms, note: `“${missing.join("”, “")}” isn't in the scriptures.` };
  }
  infos.sort((a, b) => a!.v.length - b!.v.length);
  let ids = infos.reduce((acc, w) => intersect(acc, w!.v), infos[0]!.v);
  if (keep) ids = ids.filter(keep);

  if (quoted && terms.length > 1) {
    if (ids.length > MAX_PHRASE_CHECK) return { ids: [], total: 0, terms, note: "That phrase is too common to check; add a word." };
    const want = flat(quoted);
    const refs = ids.map((id) => index.ref(id));
    const books = new Map<string, Awaited<ReturnType<typeof loadBook>>>();
    await Promise.all([...new Set(refs.map((r) => `${r.volume}/${r.book}`))].map(async (k) => books.set(k, await loadBook(...(k.split("/") as [string, string])))));
    ids = ids.filter((_, i) => {
      const r = refs[i];
      const text = books.get(`${r.volume}/${r.book}`)!.chapters[r.chapter - 1].verses[r.verse - 1];
      return ` ${flat(text)} `.includes(` ${want} `);
    });
    return { ids, total: ids.length, terms, phrase: quoted };
  }
  return { ids, total: ids.length, terms };
}
