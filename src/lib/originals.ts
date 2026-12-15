/**
 * The Hebrew and Greek behind Bible verses: STEPBible's tagged texts and brief lexicons (Tyndale House,
 * Cambridge, CC BY 4.0), built by scripts/build-originals.mjs into public/originals/. Always credited.
 */
export type Original = [strong: string, word: string, translit: string, gloss: string];
/** `n`: how many verses use it. */
export type LexEntry = { w: string; t: string; g: string; m: string; n?: number };

export const STEPBIBLE = {
  credit: "STEPBible.org, Tyndale House Cambridge (CC BY 4.0)",
  url: "https://www.stepbible.org",
};

export const hasOriginals = (volume: string) => volume === "ot" || volume === "nt";
export const isHebrew = (strong: string) => strong.startsWith("H");
/** "H0430G" → "H430", as Strong's numbers are usually written. */
export const strongLabel = (s: string) => s.replace(/^([HG])0*(\d+)[A-Z]?$/, "$1$2");
/** Glosses like "<obj.>" or "<the>" mark grammar, not a word to study. */
export const isGrammar = (o: Original) => /^<.*>$/.test(o[3]);

const books = new Map<string, Promise<{ c: Original[][][] }>>();
function getJson<T>(url: string): Promise<T> {
  return fetch(url).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(url))));
}

/** The original words of one verse (empty outside the Bible). */
export async function loadOriginals(volume: string, book: string, chapter: number, verse: number): Promise<Original[]> {
  if (!hasOriginals(volume)) return [];
  const key = `${volume}/${book}`;
  if (!books.has(key)) books.set(key, getJson<{ c: Original[][][] }>(`/originals/${key}.json`).catch((e) => (books.delete(key), Promise.reject(e))));
  return (await books.get(key)!).c[chapter - 1]?.[verse - 1] ?? [];
}

const lex = new Map<string, Promise<Record<string, LexEntry>>>();
export async function loadLexEntry(strong: string): Promise<LexEntry | undefined> {
  const k = strong.slice(0, 3);
  if (!lex.has(k)) lex.set(k, getJson<Record<string, LexEntry>>(`/originals/lex/${k}.json`).catch((e) => (lex.delete(k), Promise.reject(e))));
  const shard = await lex.get(k)!;
  return shard[strong] ?? Object.entries(shard).find(([key]) => key.replace(/[A-Z]$/, "") === strong)?.[1];
}

const uses = new Map<string, Promise<Record<string, number[]>>>();
/** Ids of every verse that uses a Strong's number (as in layout.json). */
export async function loadUses(strong: string): Promise<number[]> {
  const k = strong.slice(0, 3);
  if (!uses.has(k)) uses.set(k, getJson<Record<string, number[]>>(`/originals/uses/${k}.json`).catch((e) => (uses.delete(k), Promise.reject(e))));
  const shard = await uses.get(k)!;
  if (shard[strong] || /[A-Z]$/.test(strong.slice(1))) return shard[strong] ?? [];
  // A bare number (H0157) gathers all its senses (H0157G, H0157H).
  const ids = Object.entries(shard).flatMap(([key, v]) => (key.replace(/[A-Z]$/, "") === strong ? v : []));
  return [...new Set(ids)].sort((x, y) => x - y);
}
/** A Strong's number from a URL ("h157", "H0157G"), or null. */
export function parseStrong(s: string): string | null {
  const m = /^([HG])0*(\d{1,4})([A-Z]?)$/i.exec(s.trim());
  return m ? `${m[1].toUpperCase()}${m[2].padStart(4, "0")}${m[3].toUpperCase()}` : null;
}

/** A rough English stem, so "loveth", "loved" and "loving" meet "love". */
function stem(w: string) {
  return w
    .toLowerCase()
    .replace(/['’]s$/, "")
    .replace(/(eth|est|ed|ing|es|s)$/, "")
    .replace(/e$/, "");
}

export type RootHit = [strong: string, word: string, translit: string, gloss: string, verses: number, meaning?: string];
/** `viaMeaning`: found in the lexicon's longer meaning, not the short gloss. */
export type RootMatch = { hit: RootHit; viaMeaning: boolean };
let glosses: Promise<RootHit[]> | null = null;

/**
 * Hebrew and Greek words whose brief gloss has the reader's English word ("love" → H157 אָהֵב,
 * G25 ἀγαπάω), then those whose longer lexicon meaning has it ("mercy" → H2617 חֶסֶד, gloss
 * "kindness"), each most used first; a Strong's number ("H157", "g26") finds that word.
 */
export async function searchRoots(query: string, limit = 40): Promise<RootMatch[]> {
  glosses ??= getJson<RootHit[]>("/originals/glosses.json").catch((e) => ((glosses = null), Promise.reject(e)));
  const all = await glosses;
  const strong = parseStrong(query);
  if (strong) return all.filter((h) => h[0] === strong || h[0].replace(/[A-Z]$/, "") === strong).slice(0, limit).map((hit) => ({ hit, viaMeaning: false }));
  const want = query.split(/[^A-Za-z']+/).filter(Boolean).map(stem).filter((s) => s.length >= 2);
  if (!want.length) return [];
  const words = (s = "") => new Set(s.split(/[^A-Za-z']+/).filter(Boolean).map(stem));
  const gloss: RootMatch[] = [];
  const meaning: RootMatch[] = [];
  for (const hit of all) {
    const g = words(hit[3]);
    if (want.every((w) => g.has(w))) gloss.push({ hit, viaMeaning: false });
    else if (hit[5]) {
      const m = words(hit[5]);
      if (want.every((w) => g.has(w) || m.has(w))) meaning.push({ hit, viaMeaning: true });
    }
  }
  return [...gloss, ...meaning].slice(0, limit);
}

/** The original words a KJV word in this verse most likely translates, matched on their glosses. */
export function originalsFor(word: string, words: Original[]): Original[] {
  const s = stem(word);
  if (s.length < 2) return [];
  const seen = new Set<string>();
  return words.filter((o) => {
    if (isGrammar(o) || seen.has(o[0])) return false;
    const hit = o[3].split(/[^A-Za-z']+/).some((g) => g && stem(g) === s);
    if (hit) seen.add(o[0]);
    return hit;
  });
}
