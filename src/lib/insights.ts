/**
 * Insights data in public/insights/, written by scripts/build-insights.mjs. Shapes must match that
 * script. Verse ids are positions in public/stats/layout.json (see VerseIndex in ./stats).
 */

export type DeityData = { names: { id: string; label: string }[]; books: { i: number; counts: number[] }[] };
/** [verse id, question text] */
export type Question = [number, string];
export type UniqueData = { books: { i: number; hapax: number; only: [string, number][]; onlyCount: number }[] };
export type ThemesData = { themes: { id: string; label: string }[]; books: { i: number; rates: number[] }[] };
/** [first verse A, last verse A, first verse B, last verse B, shared words, opening words] */
export type Passage = [number, number, number, number, number, string];
export type QuotationsData = { pairs: [number, number, number, number][]; passages: Passage[]; total: number };
/** [verse id, verses spanned, mirrored words outside-in] */
export type SmallChiasm = [number, number, string[]];
/** [book index, chapter, pairs: [verse id, verse id, shared word]] */
export type BigChiasm = [number, number, [number, number, string][]];
export type ChiasmusData = { small: SmallChiasm[]; big: BigChiasm[] };
/** [verse id, era, year in era, years since Lehi left Jerusalem, foretold (1) or narrated (0)] */
export type TimelineEvent = [number, "lehi" | "judges" | "christ", number, number, 0 | 1];
export type TimelineData = { anchors: Record<string, number>; events: TimelineEvent[] };
export type NameKind = "person" | "place" | "people";
/** [label, kind, volume ("all" when the same everywhere), verse ids] */
export type NameNode = [string, NameKind, string, number[]];
/** [child node index, parent node index, verse id] */
export type FamilyLink = [number, number, number];
export type NamesData = { nodes: NameNode[]; family: FamilyLink[] };

const cache = new Map<string, Promise<unknown>>();
function getJson<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(path).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

export const loadDeity = () => getJson<DeityData>("/insights/deity.json");
export const loadQuestions = (volume: string) => getJson<Question[]>(`/insights/questions/${volume}.json`);
export const loadUnique = () => getJson<UniqueData>("/insights/unique.json");
export const loadThemes = () => getJson<ThemesData>("/insights/themes.json");
export const loadQuotations = () => getJson<QuotationsData>("/insights/quotations.json");
export const loadChiasmus = () => getJson<ChiasmusData>("/insights/chiasmus.json");
export const loadTimeline = () => getJson<TimelineData>("/insights/timeline.json");
export const loadNames = () => getJson<NamesData>("/insights/names.json");

export const VOLUME_IDS = ["ot", "nt", "bofm", "dc", "pgp"] as const;
