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
/** [label, kind, volume ("all" when the same everywhere; for a person's full name, the first volume to use it), verse ids] */
export type NameNode = [string, NameKind, string, number[]];
/** [child node index, parent node index, verse id] */
export type FamilyLink = [number, number, number];
/** [verse id, name, the node each one in the verse means (null when it has no entry)]: "Alma, who was the son of Alma" */
export type NamesInTurn = [number, string, (number | null)[]];
/** `inTurn` lists only the verses where one name means more than one entry (missing from copies saved offline before it was added). */
export type NamesData = { nodes: NameNode[]; family: FamilyLink[]; inTurn?: NamesInTurn[] };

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

// ---- Second set ----
export type Fingerprint = { i: number; verses: number; words: number; perVerse: number; perSentence: number; letters: number; richness: number; longest: [number, number] };
export type NumberEntry = { value: number; n: number; byVol: Record<string, number>; verses: number[] };
/** [word, uses by volume] */
export type NatureData = {
  volWords: Record<string, number>;
  /** Words counted in one sense only ("bear" the animal), with the verses that were counted. */
  senses?: Record<string, { note: string; verses: number[] }>;
  categories: { id: string; label: string; words: [string, Record<string, number>][] }[];
};
export type Narrator = { book: number; name: string; verses: number[] };
/** [verse id, negative (1) or not (0), clause] */
export type Commandment = [number, 0 | 1, string];
export type CommandmentsData = { perBook: { i: number; pos: number; neg: number }[]; list: Commandment[] };
/** [phrase, uses in the book, books that use it] */
export type BookPhrases = { i: number; phrases: [string, number, number][] };
/** [word, uses, book indexes] */
export type NewWord = [string, number, number[]];
export type NewWordsData = Record<"bofm" | "dc" | "pgp", { vocabulary: number; notInBible: number; words: NewWord[]; names: NewWord[] }>;

export const loadFingerprints = () => getJson<Fingerprint[]>("/insights/fingerprints.json");
export const loadNumbers = () => getJson<NumberEntry[]>("/insights/numbers.json");
export const loadNature = () => getJson<NatureData>("/insights/nature.json");
/** A money word or phrase, counted by volume (in its money sense only when `sense` is set). */
export type MoneyTerm = { term: string; forms: string[]; byVol: Record<string, number>; verses: number[]; sense?: string };
export type MoneyData = {
  volWords: Record<string, number>;
  categories: { id: string; label: string; terms: MoneyTerm[] }[];
  /** What the text itself says one measure is worth in another; `result` is arithmetic on its own numbers. */
  equivalences: {
    id: string;
    title: string;
    says: string;
    verses: number[];
    result?: { parts?: number[]; total?: number; unit?: string; men?: number; perHead?: number; totalShekels?: number; talents?: number; shekelsOver?: number; perTalent?: number };
  }[];
  /** Alma 11's ladder, each measure in senines (a senum of silver is equal to a senine of gold). */
  alma11: { unit: string; metal: "gold" | "silver" | null; verse: number; says: string; senines: number; reading?: boolean }[];
  /** Passages to read: [first verse id, last verse id] ranges. */
  stories: { title: string; text: string; passages: [number, number][] }[];
};
export const loadMoney = () => getJson<MoneyData>("/insights/money.json");
export const loadNarrators = () => getJson<Narrator[]>("/insights/narrators.json");
export const loadCommandments = () => getJson<CommandmentsData>("/insights/commandments.json");
export const loadFormulas = () => getJson<DeityData>("/insights/formulas.json");
export const loadPhrases = () => getJson<BookPhrases[]>("/insights/phrases.json");
export const loadNewWords = () => getJson<NewWordsData>("/insights/newwords.json");

// ---- Conversations ----
export type ConversationsData = {
  speakers: { name: string; vol: string; verses: number[] }[];
  pairs: { speaker: string; listener: string; vol: string; verses: number[] }[];
};
export const loadConversations = () => getJson<ConversationsData>("/insights/conversations.json");
