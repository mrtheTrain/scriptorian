/**
 * Noah Webster's American Dictionary of the English Language (1828), as static JSON in
 * public/dictionary/ written by scripts/build-webster1828.mjs. Shapes must match that script.
 */

export type DictEntry = {
  /** Headword as printed, with Webster's stress mark: "ABA'SE". */
  h: string;
  pos?: string;
  /** Paragraphs: an etymology in [brackets] usually comes first, then numbered senses and quotations. */
  p: string[];
};

type Shard = Record<string, DictEntry[]>;

const shards = new Map<string, Promise<Shard>>();
let forms: Promise<Record<string, string>> | null = null;

function getJson<T>(path: string): Promise<T> {
  return fetch(path).then((r) => {
    if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
    return r.json() as Promise<T>;
  });
}

function shard(key: string): Promise<Shard> {
  const id = key.replace(/-/g, "").slice(0, 2).padEnd(2, "_");
  let p = shards.get(id);
  if (!p) {
    p = getJson<Shard>(`/dictionary/${id}.json`).catch((e) => {
      shards.delete(id);
      // A missing shard just means no headwords start with those letters.
      if (String(e).includes("(404)")) return {};
      throw e;
    });
    shards.set(id, p);
  }
  return p;
}

function loadForms() {
  forms ??= getJson<Record<string, string>>("/dictionary/forms.json").catch((e) => {
    forms = null;
    throw e;
  });
  return forms;
}

/** Normalize a word as it appears in a verse ("Lord's," -> "lord's"). */
export const normalizeWord = (word: string) =>
  word.toLowerCase().replace(/’/g, "'").replace(/^[^a-z]+|[^a-z]+$/g, "");

export type Lookup = { word: string; key: string; entries: DictEntry[] };

/**
 * Entries for a word. Inflected scripture forms map to their headword through forms.json
 * ("sleepeth" -> "sleep", "spake" -> "speak"); other words are looked up as given.
 */
export async function lookup(word: string): Promise<Lookup> {
  const w = normalizeWord(word);
  const f = await loadForms();
  const tries = [f[w], w, w.replace(/'s$/, "")].filter((k): k is string => Boolean(k));
  for (const key of new Set(tries)) {
    const entries = (await shard(key))[key];
    if (entries?.length) return { word: w, key, entries };
  }
  return { word: w, key: w, entries: [] };
}

export const SOURCE = {
  title: "An American Dictionary of the English Language",
  author: "Noah Webster",
  year: 1828,
  scan: "https://archive.org/details/americandictiona01websrich",
};
