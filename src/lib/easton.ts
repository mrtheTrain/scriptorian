/**
 * Easton's Bible Dictionary (1893) articles on people, places and peoples, as static JSON in
 * public/easton/ written by scripts/build-easton.mjs. Shapes must match that script.
 */

export type EastonEntry = {
  /** The name as the scriptures spell it. */
  h: string;
  /** What Easton says the name means ("house of bread"). */
  m?: string;
  /** Paragraphs; namesakes are numbered "(1.)", "(2.)" within one article. */
  p: string[];
};

type Shard = Record<string, EastonEntry[]>;
const shards = new Map<string, Promise<Shard>>();

function shard(id: string): Promise<Shard> {
  let p = shards.get(id);
  if (!p) {
    p = fetch(`/easton/${id}.json`).then((r) => {
      // A missing shard just means no article starts with that letter.
      if (r.status === 404) return {};
      if (!r.ok) throw new Error(`Could not load Easton's (${r.status})`);
      return r.json() as Promise<Shard>;
    });
    p.catch(() => shards.delete(id));
    shards.set(id, p);
  }
  return p;
}

/** Key for a name: lowercase, hyphens dropped ("Beth-lehem" -> "bethlehem"). */
export const eastonKey = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

/** Easton's articles for a name (none when Easton has no article or the scan lost it). */
export async function lookupEaston(name: string): Promise<EastonEntry[]> {
  const key = eastonKey(name);
  if (!key) return [];
  return (await shard(key[0]))[key] ?? [];
}

export const EASTON = {
  title: "Illustrated Bible Dictionary",
  author: "M. G. Easton",
  year: 1893,
  scan: "https://archive.org/details/illustratedbible00east",
};
