/**
 * What the study companion gets to read for a question, gathered on the device from our own data: verses (each
 * group with why it was chosen), and facts about words (Webster 1828, Hebrew and Greek), names and patterns.
 * The model answers from these alone, and the panel shows them under each answer.
 *
 * What to gather is read from the question:
 *   - passages it names ("Hebrews 11:1") and verses the last answer cited, for a follow-up;
 *   - for a verse, those closest to it in wording and meaning; for a chapter, the chapters closest to it;
 *   - verses that share the question's own words, or its meaning (on-device model, skipped if it is slow), first
 *     those in chapters that name the person asked about ("Does Jesus call himself the shepherd?" → John 10);
 *   - for a chapter found in another book too, where the wording of the two parts;
 *   - definitions when it asks what words mean, family and first mentions when it asks about a person,
 *     the chapter's mirrored and most used words when it asks how the chapter is built.
 * Words about asking ("what do the key words in this verse mean?") are never searched for.
 */
import { loadChapterInsights } from "./chapterInsights";
import { lookup, type DictEntry } from "./dictionary";
import { loadConversations, loadNames, type NamesData } from "./insights";
import { findName, nameFacts, nameWords, nodePath } from "./names";
import { nameItem, parseItem, rootItem, wordItem } from "./notebook";
import { hasOriginals, isGrammar, isHebrew, loadLexEntry, loadOriginals, loadUses, originalsFor, searchRoots, type Original } from "./originals";
import { mirrorMap } from "./mirror";
import { referencesIn } from "./reference";
import { loadBook, verseRef } from "./scriptures";
import { differences, sameness } from "./sideBySide";
import { formatRef, loadCorpus, loadRelated, loadSimilar, loadVerseIndex, loadWord, type VerseIndex } from "./stats";
import { countWords, distinctiveWords, isContentWord, tokenize } from "./textstats";

/** What is being asked about: a chapter or verse, one thing ("word:faith", as in the notebook), or all the scriptures. */
export type ReadingScope = { kind: "chapter"; volume: string; book: string; chapter: number; verse?: number; heading: string };
export type AskScope = ReadingScope | { kind: "item"; item: string; heading: string } | { kind: "all"; heading: string };

export type Passage = { ref: string; label: string; text: string };
/** Verses that belong together, and why they were chosen. `kind` says which way they were found. */
export type Group = { kind: "here" | "named" | "earlier" | "close" | "shared" | "speaker" | "name" | "uses" | "words" | "meaning"; why: string; passages: Passage[] };
/** Something besides a verse: `item` is how an answer cites it, or null for a pattern, which is cited by its verses. */
export type Fact = { kind: "word" | "root" | "name" | "pattern"; item: string | null; label: string; text: string };
export type Sources = { groups: Group[]; facts: Fact[] };
/** An earlier question of the same conversation, and its answer. */
export type Turn = { question: string; answer: string };

export const passagesOf = (s: Sources): Passage[] => s.groups.flatMap((g) => g.passages);

// ---- Reading the question ----

const INTENT = {
  meaning: /\b(?:mean(?:s|t|ing|ings)?|defin\w+|words?|terms?|webster\w*|1828|dictionary|hebrew|greek|aramaic|original(?:ly)?|translat\w+|understood)\b/i,
  original: /\b(?:hebrew|greek|aramaic|original|translat\w+)\b/i,
  elsewhere: /\b(?:elsewhere|else|other (?:\w+ )?(?:scriptures?|verses?|passages?|chapters?|places|books|prophets|writers)|quot\w+|parallels?|echo\w*|compar\w+|similar\w*|differ\w*|alike|like (?:this|the|that|in)|connect\w*|relat\w+|found|come from|taken from|sermon)\b/i,
  built: /\b(?:structur\w+|put together|patterns?|chias\w+|mirror\w*|organi[sz]\w+|arranged|shape|built|poet\w+|outline)\b/i,
  main: /\b(?:again and again|over and over|repeat\w*|main|theme\w*|about|emphasi\w+|key|important|ideas?|message|summar\w+)\b/i,
  who: /\b(?:who|whom|whose|sons?|daughters?|father|mother|wife|wives|brothers?|sisters?|family|married)\b/i,
  speaker: /\b(?:who(?:m| is| was)?\b.*\b(?:speak\w*|say\w*|talk\w*|address\w*|audience)|speaker|speaking (?:to|here)|whose words)\b/i,
};
export type Intent = Record<keyof typeof INTENT, boolean>;
export const intentOf = (q: string) => Object.fromEntries(Object.entries(INTENT).map(([k, re]) => [k, re.test(q)])) as Intent;

/** Phrases about the question itself: "key words" is not a question about keys. */
const FRAMING = /\b(?:key|main|important) (?:\w+ )?(?:words?|ideas?|terms?|verses?|phrases?|points?|messages?|themes?)\b|\b(?:this|these|that|those|which|any|other|each) (?:word|words|verse|verses|chapter|chapters|section|sections|psalm|psalms|passage|passages|story|scripture|scriptures|book|books|places?)\b|\b(?:come |comes |over )?(?:back )?(?:again and again|over and over)\b|\bput together\b|\b(?:words?|idea|ideas) (?:mean|means|meant|used|come|comes)\b/gi;
/** Words about asking, not about what is asked. */
const ASKING = new Set(
  (
    "1828 answer anything arranged back built call called chapter chapters come comes coming compare compared compares comparison connect connected connection connections define defined definition describe described " +
    "dictionary differ difference different else elsewhere ever everything example examples explain explained find finds found greek happen happened happening happens hebrew help idea ideas important key kind like main mean meaning meanings means meant " +
    "mention mentioned mentions message organized original parallel parallels part passage passages pattern patterns people's phrase phrases place places quote quoted quotes read reading related relate relates repeated say saying says scripture scriptures " +
    "section sections setting similar something somewhere speak speaking story structure structured summarize summary talk talking talks teach teaches teaching tell tells term terms theme themes think translate translated translation " +
    "understand understood use used uses verse verses webster webster's word words write writes writing wrote"
  ).split(" "),
);
/** Words the scriptures use so plainly that a definition would only be noise. */
const PLAIN = new Set("according become being concerning day days done even given god great jesus lord man men old people saying see seeing seen set speak spake spoken take taken ask asked time told true two way went".split(" "));

/** The words a question is about, as typed and without the words about asking. "What is the word?" is about "word". */
export function askedWords(question: string, inText: (w: string) => boolean = () => false): string[] {
  const content = (s: string) => [...new Set(tokenize(s).filter(isContentWord))];
  const words = content(question.replace(FRAMING, " "));
  const about = words.filter((w) => !ASKING.has(w));
  return about.length ? about : words.filter((w) => inText(w) && /^(?:word|sections?|people|place)$/.test(w));
}

// ---- Words as the scriptures spell them ----

/** Forms the dictionary lists on their own, so its table of forms doesn't tie them to the word. */
const IRREGULAR: Record<string, string[]> = {
  child: ["children"], man: ["men"], woman: ["women"], fall: ["fell", "fallen"], give: ["gave", "given"], speak: ["spake", "spoken"], teach: ["taught"], seek: ["sought"],
  know: ["knew", "known"], choose: ["chose", "chosen"], forgive: ["forgave", "forgiven"], rise: ["rose", "risen"], bear: ["bare", "borne"], write: ["wrote", "written"], keep: ["kept"],
};
let forms: Promise<Map<string, string[]>> | null = null;
/** "seed" → seed, seeds; "fallen" → fall, falleth, fallen, fell…: every spelling of one word. */
async function spellings(word: string): Promise<string[]> {
  forms ??= fetch("/dictionary/forms.json")
    .then((r): Promise<Record<string, string>> => (r.ok ? r.json() : Promise.reject(new Error("forms"))))
    .catch((): Record<string, string> => ((forms = null), {}))
    .then((f) => {
      const by = new Map<string, string[]>();
      for (const [form, head] of Object.entries(f)) if (!form.includes("'")) by.set(head, [...(by.get(head) ?? []), form]);
      for (const [head, more] of Object.entries(IRREGULAR)) by.set(head, [...(by.get(head) ?? []), ...more]);
      return by;
    });
  const by = await forms;
  const heads = [word, ...[...by].filter(([, list]) => list.includes(word)).map(([h]) => h)];
  return [...new Set(heads.flatMap((h) => [h, ...(by.get(h) ?? [])]))];
}
type Known = { word: string; spelled: string[]; ids: number[]; weight: number };
/** The verses with a word in any of its spellings, and how telling the word is (rare words say more). */
async function known(word: string, total: number): Promise<Known | null> {
  const infos = (await Promise.all((await spellings(word)).map(async (w) => ({ w, info: await loadWord(w) })))).filter((x) => x.info !== null);
  const ids = [...new Set(infos.flatMap((x) => x.info!.v))].sort((a, b) => a - b);
  return ids.length ? { word, spelled: infos.map((x) => x.w), ids, weight: Math.log(total / ids.length) } : null;
}

/** Spread `n` picks evenly over a list, so they aren't all from Genesis. */
function spread<T>(list: T[], n: number): T[] {
  return list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / n)]);
}
/** At most `each` from one book, in the order given. */
function mixed(index: VerseIndex, ids: number[], n: number, each: number): number[] {
  const per = new Map<string, number>();
  const out: number[] = [];
  for (const id of ids) {
    const { book } = index.ref(id);
    if ((per.get(book) ?? 0) >= each) continue;
    per.set(book, (per.get(book) ?? 0) + 1);
    out.push(id);
    if (out.length === n) break;
  }
  return out;
}

// ---- Facts ----

const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(" ", max))}…`);

/** Senses that speak of religion, which the verses are likeliest to mean. */
const SACRED = /\b(?:scriptur\w+|theolog\w+|evangelical|religio\w+|gospel|divine|god|christ|holy|sacred)\b/i;
/**
 * Webster's senses in short: his definitions without the etymology or the lines quoted to illustrate them. When
 * they don't all fit, the first and those that speak of religion come before the rest, still in his order.
 */
function senses(entry: DictEntry, max: number): string {
  const body = entry.p[0]?.startsWith("[") ? entry.p.slice(1) : entry.p;
  const defs = body.filter((p, i) => i === 0 || /^\d{1,2}\.\s/.test(p)).map((text, i) => ({ i, text: clip(text, 210), first: i === 0 || SACRED.test(text) }));
  let room = max;
  return [...defs]
    .sort((a, b) => Number(b.first) - Number(a.first) || a.i - b.i)
    .filter((d) => (room -= d.text.length) > 0 || d.i === 0)
    .sort((a, b) => a.i - b.i)
    .map((d) => d.text)
    .join(" ");
}

async function wordFact(word: string, cited?: string): Promise<Fact | null> {
  const item = wordItem(word);
  const found = item ? await lookup(word).catch(() => null) : null;
  if (!item || !found?.entries.length) return null;
  let { entries: all, key } = found;
  // "Hoped, pp. Desired with expectation." says little: give the word it comes from.
  if (all.every((e) => /^(?:pp|ppr|pret)/.test(e.pos ?? "") && senses(e, 300).length < 200))
    for (const base of [key.replace(/d$/, ""), key.replace(/ed$/, ""), key.replace(/ing$/, ""), key.replace(/ing$/, "e")]) {
      const from = base !== key && base.length > 2 ? await lookup(base).catch(() => null) : null;
      if (!from?.entries.length) continue;
      [all, key] = [from.entries, from.key];
      break;
    }
  const entries = all.slice(0, 2).map((e) => `${key.toUpperCase()}${e.pos ? `, ${e.pos}` : ""} ${senses(e, 900)}`);
  // The dictionary's own spelling, when the scriptures have it too: "hope" rather than "hoped".
  const plain = key !== word && (await loadWord(key)) ? key : word;
  return { kind: "word", item: wordItem(plain) ?? item, label: plain, text: `Webster 1828: ${entries.join(" | ")}${cited ? ` | The sense he gives citing this chapter: ${cited}` : ""}` };
}

/** A lexicon's meaning in plain English: without its references, scholars' names and Greek examples, which aren't ours to cite. */
const plainMeaning = (m: string) =>
  clip(
    m
      .replace(/Also means:.*$/, "")
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\((?:[^()]|\([^()]*\))*(?:\bcf\.|\bsee\b|\bal\.|\bLXX|[A-Z]{2,}|[A-Z][a-z]+\.,)(?:[^()]|\([^()]*\))*\)/g, " ")
      .replace(/(?:\b(?:[1-3]\s?)?[A-Z][a-z]{1,3}\.?\s?\d+:\d+(?:[-,]\d+)*(?:\s\d+:\d+(?:[-,]\d+)*)*[,;.]?\s*)+/g, " ")
      .replace(/[\u0370-\u03ff\u1f00-\u1fff\u0590-\u05ff][^\sA-Za-z]*(?:[-\s]+[\u0370-\u03ff\u1f00-\u1fff\u0590-\u05ff][^\sA-Za-z]*)*/g, " ")
      .replace(/\b(?:al|absol|cf|gen|dat|acc|mid|pass|pl|fut|aor)\.|[†…]|\((?:[A-Z]{2,}|[\s,;:.]*)\)/g, " ")
      .replace(/\s+([,;.:)])/g, "$1")
      .replace(/(?:[,;:.-]\s*)+(?=[;.])/g, "")
      .replace(/^[\s,;:.()-]+/, "")
      .replace(/\s+/g, " ")
      .trim(),
    260,
  );

/** One Hebrew or Greek word; `at` is a verse it stands in, with how it is translated there. */
async function rootFact(strong: string, at?: { ref: string; word: Original }): Promise<Fact | null> {
  const lex = await loadLexEntry(strong).catch(() => undefined);
  if (!lex) return null;
  const here = at ? `; in [${at.ref}] it is ${at.word[2]}, “${at.word[3]}”` : "";
  return {
    kind: "root",
    item: rootItem(strong),
    label: `${lex.t} (${lex.g})`,
    text: `${isHebrew(strong) ? "Hebrew" : "Greek"} ${lex.w} (${lex.t}), “${lex.g}”${lex.n ? `, in ${lex.n} ${lex.n === 1 ? "verse" : "verses"}` : ""}${here}. Lexicon: ${plainMeaning(lex.m)}`,
  };
}

const BOOKS_NAMED = 5;
function nameFact(names: NamesData, index: VerseIndex, i: number, volume?: string): { fact: Fact; ids: number[] } {
  const [label, , , verses] = names.nodes[i];
  const f = nameFacts(names, index, i);
  const ref = (id: number) => {
    const r = index.ref(id);
    return `[${verseRef(r.volume, r.book, r.chapter, r.verse)}]`;
  };
  const kin = (what: string, list: typeof f.parents) => (list.length ? [`${what}: ${list.slice(0, 12).map((k) => `${names.nodes[k.node][0]} ${ref(k.verse)}`).join(", ")}`] : []);
  const sorted = [...verses].sort((a, b) => a - b);
  const books = f.byBook.slice().sort((a, b) => b[1] - a[1]);
  const text = [
    `Named in ${verses.length} ${verses.length === 1 ? "verse" : "verses"}, first in ${ref(sorted[0])}`,
    `most often in ${books.slice(0, 4).map(([b, n]) => `${index.layout.books[b].t} (${n})`).join(", ")}`,
    ...kin("Child of", f.parents),
    ...kin("Brothers and sisters", f.siblings),
    ...kin("Children", f.children),
    ...(f.companions.length ? [`Named together most with ${f.companions.slice(0, 5).map(([k]) => names.nodes[k][0]).join(", ")}`] : []),
  ].join(". ");
  // The verses that say who is family, and the first mention in each of the books that name them most.
  const near = books.filter(([b]) => index.layout.books[b].v === volume);
  const firsts = [...near.slice(0, 2), ...books].slice(0, BOOKS_NAMED).map(([b]) => sorted.find((id) => id >= index.bookStart(b))!);
  return { fact: { kind: "name", item: nameItem(nodePath(names, i)), label, text }, ids: [sorted[0], ...[...f.parents, ...f.children, ...f.siblings].map((k) => k.verse), ...firsts] };
}

/** The people and places a question names, resolved to whoever the open chapter means when several share the name. */
function namesIn(names: NamesData, question: string, near?: { from: number; to: number; volume: string }): number[] {
  // Not the first word of a question, nor a word about asking ("the Greek", "Webster").
  const said = [...question.matchAll(/\b[A-Z][a-z]+(?:-[A-Za-z][a-z]+)*\b/g)].filter((m) => m.index > 0 || !/^(?:A|An|And|Are|Can|Did|Do|Does|Has|Have|How|If|In|Is|The|Was|Were|What|When|Where|Which|Who|Whom|Whose|Why|Will)$/.test(m[0])).map((m) => m[0]).filter((w) => !ASKING.has(w.toLowerCase()));
  const out: number[] = [];
  for (let k = 0; k < said.length; k++) {
    // "Joseph Smith" before "Joseph".
    const pair = said[k + 1] && question.includes(`${said[k]} ${said[k + 1]}`) ? `${said[k]} ${said[k + 1]}` : "";
    const full = pair ? names.nodes.findIndex((n) => nameWords(n[0]).join(" ") === pair) : -1;
    if (full >= 0) {
      out.push(full);
      k++;
      continue;
    }
    const called = names.nodes.map((n, i) => ({ n, i })).filter(({ n }) => nameWords(n[0]).join(" ") === said[k]);
    if (!called.length) continue;
    const here = near && called.map(({ n, i }) => ({ i, n: n[3].filter((id) => id >= near.from && id < near.to).length })).sort((a, b) => b.n - a.n)[0];
    const most = (list: typeof called) => [...list].sort((a, b) => b.n[3].length - a.n[3].length)[0];
    // This volume's own, unless the name is far better known elsewhere: Paul is the New Testament's, even in the D&C.
    const [any, local] = [most(called), most(called.filter(({ n }) => near && n[2] === near.volume))];
    out.push(here?.n ? here.i : local && local.n[3].length * 10 > any.n[3].length ? local.i : any.i);
  }
  return [...new Set(out)].slice(0, 3);
}

/** Old Testament people whom the New Testament calls by the Greek form of the name. */
const NT_SPELLING: Record<string, string> = { Melchizedek: "Melchisedec", Isaiah: "Esaias", Noah: "Noe", Elijah: "Elias" };

// ---- Verses with one word ----

/** The chapters that dwell on a word: 1 Corinthians 13 for charity, John 10 for the shepherd. */
function dwelling(index: VerseIndex, ids: number[], chapters: number, each: number, atLeast = 3): number[] {
  const by = new Map<string, number[]>();
  for (const id of ids) {
    const r = index.ref(id);
    const key = `${r.book}.${r.chapter}`;
    by.set(key, [...(by.get(key) ?? []), id]);
  }
  return [...by.values()].filter((l) => l.length >= atLeast).sort((a, b) => b.length - a.length).slice(0, chapters).flatMap((l) => spread(l, each));
}

/** Verses that show how a word is used: the chapters that dwell on it, those nearest the question, and a spread of the rest. */
function usesOf(index: VerseIndex, ids: number[], rank: Nearest | null): number[] {
  const mine = new Set(ids);
  return [...new Set([...dwelling(index, ids, 3, 4), ...(rank ? mixed(index, rank(30, (id) => mine.has(id)), 6, 2) : []), ...mixed(index, spread(ids, 24), 10, 1)])].slice(0, 22);
}

/**
 * The Hebrew and Greek words an English word most often stands for in the King James Bible, judged by the company it
 * keeps: the original word found in most of its verses, and seldom elsewhere ("charity" → G26 ἀγάπη, love).
 */
async function rootsBehind(index: VerseIndex, word: string, ids: number[]): Promise<Fact[]> {
  const facts: Fact[] = [];
  for (const volume of ["ot", "nt"]) {
    const inBooks = new Map<string, number[]>();
    for (const id of ids) {
      const r = index.ref(id);
      if (r.volume === volume) inBooks.set(r.book, [...(inBooks.get(r.book) ?? []), id]);
    }
    // The books that use it most are enough, and spare the reader the rest of the download.
    const sample = [...inBooks.values()].sort((a, b) => b.length - a.length).slice(0, 5).flatMap((l) => spread(l, 12));
    if (sample.length < 2) continue;
    const count = new Map<string, { n: number; at: { ref: string; word: Original } }>();
    for (const id of sample) {
      const r = index.ref(id);
      const once = new Map((await list(loadOriginals(r.volume, r.book, r.chapter, r.verse))).filter((o) => !isGrammar(o)).map((o) => [o[0], o]));
      for (const [strong, o] of once) count.set(strong, { n: (count.get(strong)?.n ?? 0) + 1, at: count.get(strong)?.at ?? { ref: verseRef(r.volume, r.book, r.chapter, r.verse), word: o } });
    }
    const often = [...count].filter(([, c]) => c.n / sample.length >= 0.4).sort((a, b) => b[1].n - a[1].n).slice(0, 12);
    const scored = await Promise.all(often.map(async ([strong, c]) => ({ strong, ...c, s: (c.n / sample.length) * Math.log(31000 / ((await loadLexEntry(strong).catch(() => undefined))?.n ?? 31000)) })));
    const best = scored.sort((a, b) => b.s - a.s)[0];
    const fact = best && best.s > 1.5 ? await rootFact(best.strong, best.at) : null;
    if (fact) facts.push({ ...fact, text: `${fact.text} Found in ${best.n} of ${sample.length} ${volume === "ot" ? "Old" : "New"} Testament verses looked at where the King James Bible has “${word}”.` });
  }
  return facts;
}

// ---- Two tellings of one chapter ----

const DIFFERENCES = 1500;
/** The chapter beside the one that shares the most with it, verse by verse: where they are the same and where they part. */
async function besideFact(index: VerseIndex, scope: ReadingScope, verses: string[], ranges: [here: number, there: number][]): Promise<Fact | null> {
  // Each shared run says how far apart the two stand; the verses between the runs keep the same step.
  const steps = new Map<string, Map<number, number>>();
  for (const [here, there] of ranges) {
    const r = index.ref(there);
    const key = `${r.volume}.${r.book}.${r.chapter}`;
    const m = steps.get(key) ?? steps.set(key, new Map()).get(key)!;
    m.set(r.verse - here, (m.get(r.verse - here) ?? 0) + 1);
  }
  const count = (m: Map<number, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const best = [...steps].sort((a, b) => count(b[1]) - count(a[1]))[0];
  if (!best) return null;
  const [volume, book, chapter] = best[0].split(".");
  const loaded = await loadBook(volume, book).catch(() => null);
  if (!loaded) return null;
  const other = loaded.chapters[Number(chapter) - 1].verses;
  const pairs = (scope.verse ? [scope.verse] : verses.map((_, i) => i + 1)).flatMap((v) => {
    const [w, s] = [...best[1].keys()].map((step) => [v + step, sameness(verses[v - 1], other[v + step - 1] ?? "")]).sort((a, b) => b[1] - a[1])[0];
    return s > 0.45 ? [{ v, w, parts: differences(verses[v - 1], other[w - 1]) }] : [];
  });
  if (pairs.length < (scope.verse ? 1 : 3)) return null;
  const there = `${index.layout.books[index.bookIndex(volume, book)].t} ${chapter}`;
  const same = pairs.filter((p) => !p.parts.length).map((p) => p.v);
  const lines = pairs
    .filter((p) => p.parts.length)
    .map((p) => {
      const said = p.parts.slice(0, 5).map((d) => (!d.there ? `only here “${d.here}”` : !d.here ? `only there “${d.there}”` : `here “${d.here}”, there “${d.there}”`));
      return `[${verseRef(scope.volume, scope.book, scope.chapter, p.v)}] beside [${verseRef(volume, book, Number(chapter), p.w)}]: ${said.join("; ")}${p.parts.length > 5 ? "; and more" : ""}`;
    });
  // When they don't all fit, the verses that differ most.
  let room = DIFFERENCES;
  const kept = new Set([...lines].sort((a, b) => b.length - a.length).filter((l) => (room -= l.length) > 0));
  const shown = lines.filter((l) => kept.has(l));
  const more = lines.length - shown.length;
  return {
    kind: "pattern",
    item: null,
    label: `Beside ${there}, word by word`,
    text: `${scope.heading} (“here”) laid beside ${there} (“there”), word by word. ${scope.verse ? "" : `Of ${pairs.length} verses, ${same.length} have the very same words and ${lines.length} differ. `}${same.length ? `The very same words: ${same.length === 1 ? "verse" : "verses"} ${same.join(", ")}. ` : ""}${shown.length ? `Where they part:\n${shown.join("\n")}` : ""}${more ? `\n${more} more ${more === 1 ? "verse differs" : "verses differ"} in small ways.` : ""}`,
  };
}

// ---- Gathering ----

/** English for the small words of Hebrew and Greek, which carry the grammar more than the meaning. */
const LITTLE = /^(?:|a|all|also|and|are|as|at|be|but|by|for|from|he|her|him|his|i|if|in|into|is|it|my|not|now|of|on|or|our|she|so|that|the|their|them|then|these|they|this|those|to|unto|upon|was|we|were|which|who|with|you|your)$/i;

/** Loads the meaning model at most this long; without it, words and the matches worked out ahead of time still serve. */
const MEANING_WAIT = 6000;
type Nearest = (k: number, keep?: (id: number) => boolean) => number[];
async function nearest(text: string): Promise<Nearest | null> {
  if (import.meta.env.MODE === "test") return null;
  try {
    const { meaningOf } = await import("./meaning");
    const rank = await Promise.race([meaningOf(text), new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), MEANING_WAIT))]);
    return (k, keep) => rank(k, keep).map((h) => h.id);
  } catch {
    return null;
  }
}

const list = <T>(p: Promise<T[]>): Promise<T[]> => p.catch(() => []);

export async function gather(scope: AskScope, question: string, before: Turn[] = []): Promise<Sources> {
  const index = await loadVerseIndex();
  const { books, total } = index.layout;
  const groups: Group[] = [];
  const facts: Fact[] = [];
  const seen = new Set<number>();
  const add = async (kind: Group["kind"], why: string, ids: number[]) => {
    const fresh = [...new Set(ids)].filter((id) => id >= 0 && id < total && !seen.has(id));
    fresh.forEach((id) => seen.add(id));
    if (!fresh.length) return;
    const passages = await Promise.all(
      fresh.map(async (id) => {
        const r = index.ref(id);
        const b = await loadBook(r.volume, r.book);
        return { ref: verseRef(r.volume, r.book, r.chapter, r.verse), label: formatRef(r), text: b.chapters[r.chapter - 1].verses[r.verse - 1] };
      }),
    );
    const same = groups.find((g) => g.why === why);
    if (same) same.passages.push(...passages);
    else groups.push({ kind, why, passages });
  };
  const addFact = (f: Fact | null | undefined) => {
    if (f && !facts.some((x) => x.item !== null && x.item === f.item)) facts.push(f);
  };

  // The open chapter, whole.
  const at = scope.kind === "chapter" ? scope : null;
  const verses = at ? (await loadBook(at.volume, at.book)).chapters[at.chapter - 1].verses : [];
  const start = at ? index.id(at.volume, at.book, at.chapter, 1) : -1;
  const inHere = (id: number) => id >= start && id < start + verses.length;
  const open = (id: number) => !at || !inHere(id);
  const text = at?.verse ? verses[at.verse - 1] : verses.join(" ");
  const textWords = new Set(tokenize(text));
  if (at) await add("here", `${at.heading}, which the reader has open`, verses.map((_, i) => start + i));

  // A short follow-up ("Does Jesus ever say that?") leans on the question before it.
  const last = before[before.length - 1];
  const inText = (w: string) => textWords.has(w);
  const references = referencesIn(question, books);
  const words = references.reduceRight((q, r) => `${q.slice(0, r.at[0])} ${q.slice(r.at[1])}`, question); // "Hebrews 11:1" isn't about Hebrews
  const own = askedWords(words, inText);
  const leaning = Boolean(last) && own.length < 3 && !references.length;
  const asked = leaning ? [...new Set([...own, ...askedWords(last.question, inText)])] : own;
  const spoken = leaning ? `${last.question} ${words}` : scope.kind === "item" ? `${scope.heading}: ${words}` : words;
  const wants = intentOf(question);
  const ranking = asked.length ? nearest(spoken) : Promise.resolve(null); // begun now, used further down

  // Passages the question names, each verse with its neighbors.
  for (const r of references) {
    const first = index.id(r.book.v, r.book.b, r.chapter, 1);
    const count = r.book.c[r.chapter - 1];
    const [from, to] = r.verse ? [Math.max(1, r.verse - 1), Math.min(count, (r.end ?? r.verse) + 2)] : [1, Math.min(count, 45)];
    await add("named", "Named in the question", Array.from({ length: to - from + 1 }, (_, i) => first + from - 1 + i));
  }
  // What the last answer rested on, so a follow-up can speak of it.
  if (last) {
    const cited = [...last.answer.matchAll(/\b([a-z]+)\.([a-z0-9-]+)\.(\d+)\.(\d+)\b/g)].filter((m) => (books[index.bookIndex(m[1], m[2])]?.c[Number(m[3]) - 1] ?? 0) >= Number(m[4]));
    await add("earlier", "Cited earlier in this conversation", cited.map((m) => index.id(m[1], m[2], Number(m[3]), Number(m[4]))).slice(0, 14));
  }

  const insights = at ? (await list(loadChapterInsights(at.volume, at.book)))[at.chapter - 1] : undefined;

  // Who was speaking before the chapter began, since many chapters open in the middle of someone's words.
  if (at && wants.speaker) {
    const { speakers } = await loadConversations().catch(() => ({ speakers: [] }));
    const bookStart = index.bookStart(index.bookIndex(at.volume, at.book));
    const earlier = speakers.flatMap((s) => s.verses).filter((id) => id >= bookStart && id < start && index.ref(id).chapter >= at.chapter - 6);
    // Speeches are mostly introduced where a chapter opens (3 Nephi 12:1 for all of 12 to 14).
    const openings = [1, 2, 3].map((k) => at.chapter - k).filter((c) => c >= 1).map((c) => index.id(at.volume, at.book, c, 1));
    const lead = [...earlier.sort((a, b) => b - a).slice(0, 3), ...openings, ...[2, 1].map((k) => start - k).filter((id) => id >= bookStart)];
    await add("speaker", "Earlier in the book: who was speaking, and how the last chapters open", lead.sort((a, b) => a - b));
  }

  // The same words found in another book: Isaiah in Nephi, Matthew in Third Nephi.
  if (insights?.shared && (at!.verse || wants.elsewhere)) {
    const runs = insights.shared.filter(([a, b]) => !at!.verse || (a <= at!.verse && at!.verse <= b));
    await add("shared", `Verses elsewhere that share a run of words with ${at!.verse ? `${at!.heading}:${at!.verse}` : at!.heading}`, runs.slice(0, 5).flatMap(([, , , ranges]) => ranges.slice(0, 2).flatMap(([a, b]) => spread(Array.from({ length: b - a + 1 }, (_, i) => a + i), at!.verse ? 2 : 4))).slice(0, 14));
    // Runs of the same length on both sides keep step, verse for verse.
    const steps = runs.flatMap(([a, b, , ranges]) => ranges.filter(([x, y]) => y - x === b - a).flatMap(([x]): [number, number][] => Array.from({ length: b - a + 1 }, (_, i) => [a + i, x + i])));
    if (wants.elsewhere) addFact(await besideFact(index, at!, verses, steps));
  }

  // The verses closest to the chosen one, or the chapters closest to the open one (all worked out ahead of time).
  if (at?.verse) {
    const [byWords, byMeaning] = await Promise.all([
      list(loadRelated(at.volume, at.book).then((r) => (r[at.chapter - 1]?.[at.verse! - 1] ?? []).map(([id]) => id))),
      list(loadSimilar(at.volume, at.book).then((r) => r[at.chapter - 1]?.[at.verse! - 1] ?? [])),
    ]);
    const n = wants.elsewhere ? 12 : 6;
    const both: number[] = [];
    for (let k = 0; k < 15; k++) both.push(...[byMeaning[k], byWords[k]].filter((id) => id !== undefined && open(id)));
    await add("close", `Closest to ${at.heading}:${at.verse} in wording or meaning`, [...new Set(both)].slice(0, n));
  } else if (at && (wants.elsewhere || !asked.length) && !wants.speaker) {
    const similar = (await list(loadSimilar(at.volume, at.book)))[at.chapter - 1] ?? [];
    const near = new Map<string, Map<number, number>>();
    similar.forEach((ids) => ids.forEach((id, rank) => {
      if (!open(id)) return;
      const r = index.ref(id);
      const key = `${r.book}.${r.chapter}`;
      const chapter = near.get(key) ?? near.set(key, new Map()).get(key)!;
      chapter.set(id, (chapter.get(id) ?? 0) + 1 / (rank + 1));
    }));
    const score = (m: Map<number, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    const best = [...near.values()].sort((a, b) => score(b) - score(a)).slice(0, wants.elsewhere ? 2 : 1);
    for (const m of best) await add("close", `From the chapters closest to ${at.heading}`, [...m].sort((a, b) => b[1] - a[1]).slice(0, wants.elsewhere ? 8 : 5).map(([id]) => id).sort((a, b) => a - b));
  }

  // One thing: a word's, a root's or a name's own verses.
  const thing = scope.kind === "item" ? parseItem(scope.item) : null;
  const wantNames = thing?.kind === "name" || /\b[A-Z][a-z]+/.test(question.slice(1)) || /^(?!(?:What|Who|Where|When|Why|How|Which)\b)[A-Z]/.test(question) || (at !== null && wants.who);
  const names = wantNames ? await loadNames().catch(() => null) : null;
  const rank = await ranking;
  let people: number[] = [];

  if (thing?.kind === "word") {
    const k = await known(thing.word, total);
    addFact(await wordFact(thing.word));
    if (k) for (const f of await rootsBehind(index, thing.word, k.ids)) addFact(f);
    for (const { hit } of await list(searchRoots(thing.word, 3))) addFact(await rootFact(hit[0]));
    if (k) await add("uses", `Verses with “${thing.word}”`, usesOf(index, k.ids, rank));
  }
  if (thing?.kind === "root") {
    addFact(await rootFact(thing.strong));
    const ids = await list(loadUses(thing.strong));
    await add("uses", `Verses with ${scope.heading}`, usesOf(index, ids, rank));
  }

  // People and places: the name asked about, or for "who is this?" the ones the chapter names.
  if (names) {
    const mentioned = thing?.kind === "name" ? [findName(names, thing.label, thing.volume)].filter((i) => i !== null) : [];
    const found = [...mentioned, ...namesIn(names, spoken, at ? { from: start, to: start + verses.length, volume: at.volume } : undefined)];
    people = [...new Set(found)];
    for (const i of people) {
      const about = thing?.kind === "name" && i === mentioned[0];
      const { fact, ids } = nameFact(names, index, i, at?.volume);
      // Jesus is named in 1,202 verses: facts drawn from them say little unless the question is who someone is.
      if (!about && !wants.who && names.nodes[i][3].length > 400) continue;
      addFact(fact);
      // For "What does Paul say about faith?" his name is enough; the rest is about faith.
      const others = asked.filter((w) => !nameWords(fact.label).some((n) => n.toLowerCase() === w));
      if (!about && !wants.who && others.length) continue;
      await add("name", `Who ${fact.label} is, in the text's own words`, ids.slice(0, 14));
      if (about) await add("uses", `Verses that name ${fact.label}`, usesOf(index, [...names.nodes[i][3]].sort((a, b) => a - b), rank));
      const greek = NT_SPELLING[fact.label];
      const other = greek ? findName(names, greek) : null;
      if (other !== null && other !== i) await add("name", `${fact.label} as the New Testament spells the name: ${greek}`, spread(names.nodes[other][3].filter((id) => index.ref(id).volume === "nt"), 6));
    }
    if (at && !found.length && (wants.speaker || (wants.who && !asked.length)) && insights?.names)
      for (const [label, , , volume] of insights.names.slice(0, 5)) {
        const i = findName(names, label, volume);
        if (i !== null) addFact(nameFact(names, index, i).fact);
      }
  }

  // Verses with the question's words: those with the most of them, the rarest counting most.
  if (asked.length) {
    const terms = (await Promise.all(asked.slice(0, 8).map((w) => known(w, total)))).filter((k) => k !== null);
    const score = new Map<number, { n: number; s: number }>();
    for (const t of terms) for (const id of t.ids) {
      const x = score.get(id) ?? { n: 0, s: 0 };
      score.set(id, { n: x.n + 1, s: x.s + t.weight });
    }
    // What someone says of a thing: the chapters that name them and dwell on it, John 10 for Jesus and the shepherd.
    const called = (w: string) => people.some((i) => nameWords(names!.nodes[i][0]).some((n) => n.toLowerCase() === w));
    const subject = terms.filter((t) => !called(t.word)).sort((a, b) => b.weight - a.weight)[0];
    if (subject) for (const i of people.slice(0, 2)) {
      const chapter = (id: number) => index.ref(id).book + index.ref(id).chapter;
      const naming = new Set(names!.nodes[i][3].map(chapter));
      await add("words", `Verses with “${subject.word}” in chapters that name ${names!.nodes[i][0]}`, dwelling(index, subject.ids.filter((id) => open(id) && naming.has(chapter(id))), 3, 5, 2).flatMap((id, _, all) => {
        // Where the word stands only a few times, what is said of it goes on in the next verse (Alma 34:9-10).
        const few = all.filter((x) => chapter(x) === chapter(id)).length < 4;
        return few && id + 1 < total && chapter(id + 1) === chapter(id) ? [id, id + 1] : [id];
      }));
    }
    const outside = [...score].filter(([id]) => open(id) && !seen.has(id));
    const several = outside.filter(([, x]) => x.n > 1).sort((a, b) => b[1].s - a[1].s || a[0] - b[0]).map(([id]) => id);
    const wide = at ? 8 : 14;
    const telling = terms.slice().sort((a, b) => b.weight - a.weight);
    const said = `“${telling.slice(0, 4).map((t) => t.word).join("”, “")}”`;
    const most = Math.max(0, ...outside.map(([, x]) => x.n));
    const fullest = new Set(outside.filter(([, x]) => x.n === most && most > 1).map(([id]) => id));
    const ordered = rank ? [...new Set([...rank(fullest.size, (id) => fullest.has(id)), ...several])] : several;
    const together = mixed(index, ordered, wide, at ? 2 : 3);
    await add("words", `Verses that share the question's words: ${said}`, together);
    // One word alone: its verses closest in meaning to the question, or a spread of them.
    if (together.length < 6 && telling[0]) {
      const mine = new Set(telling[0].ids.filter((id) => open(id)));
      await add("words", `Verses with “${telling[0].word}”`, [...(rank ? mixed(index, rank(30, (id) => mine.has(id)), 6, 2) : spread([...mine], 6)), ...dwelling(index, [...mine], 3, 2)]);
    }
  }
  if (rank) {
    if (at) {
      const b = index.bookIndex(at.volume, at.book);
      const [from, to] = [index.bookStart(b), b + 1 < books.length ? index.bookStart(b + 1) : total];
      await add("meaning", `Closest in meaning to the question, in ${books[b].t}`, rank(5, (id) => id >= from && id < to && open(id) && !seen.has(id)));
    }
    await add("meaning", "Closest in meaning to the question", rank(at ? 8 : 16, (id) => open(id) && !seen.has(id)));
  }

  // What words meant: the ones asked about, or for "the key words" the verse's or chapter's own.
  const whatIs = /\bwhat(?:['’]s| (?:is|are|was|were))\b/i.test(question); // "What is charity?", not "What helps someone who is grieving?"
  if (wants.meaning || (whatIs && asked.length > 0 && asked.length <= 2 && !wants.elsewhere)) {
    const corpus = await loadCorpus();
    const named = new Set((insights?.names ?? []).flatMap(([label]) => nameWords(label).map((w) => w.toLowerCase())));
    const worth = (w: string) => isContentWord(w) && w.length > 2 && !PLAIN.has(w) && !named.has(w);
    const cited = new Map((insights?.webster ?? []).filter(([, , , vs]) => !at?.verse || vs.includes(at.verse)).map(([head, , sense, , form]) => [form ?? head, sense]));
    const asName = (w: string) => new RegExp(`\\b${w[0].toUpperCase()}${w.slice(1)}\\b`).test(spoken) && names?.nodes.some((n) => nameWords(n[0]).some((x) => x.toLowerCase() === w));
    let toDefine = asked.filter((w) => !asName(w) && (wants.meaning ? w.length > 2 : worth(w))).slice(0, 3);
    const keyWords = at && wants.meaning && !toDefine.length;
    if (keyWords) {
      const { counts, total: size } = countWords([text]);
      const all = new Map(Object.entries(corpus.counts));
      const telling = at.verse
        ? [...counts].filter(([w]) => worth(w)).map(([w, n]) => ({ w, s: Math.log(corpus.total / (all.get(w) ?? 1)) * (1 + Math.log(n)) * (cited.has(w) ? 1.3 : 1) })).sort((a, b) => b.s - a.s).map((x) => x.w)
        : [...distinctiveWords(counts, size, all, corpus.total, 6).map((x) => x.word).filter(worth), ...cited.keys()];
      toDefine = [...new Set(telling)].slice(0, 5);
    }
    for (const w of toDefine) addFact(await wordFact(w, cited.get(w)));

    // The Hebrew or Greek of the verse, or behind the word asked about where the chapter has it.
    if (at && hasOriginals(at.volume)) {
      const wanted = new Map<string, { ref: string; word: Original }>();
      const from = at.verse ? [at.verse] : verses.map((_, i) => i + 1);
      for (const v of from) {
        const line = await list(loadOriginals(at.volume, at.book, at.chapter, v));
        const mine = at.verse && (keyWords || wants.original) ? line.filter((o) => !isGrammar(o) && !LITTLE.test(o[3].replace(/\[[^\]]*\]|[^A-Za-z ]/g, "").trim())) : (await Promise.all(toDefine.map(spellings))).flat().filter((w) => tokenize(verses[v - 1]).includes(w)).flatMap((w) => originalsFor(w, line));
        for (const word of mine) if (!wanted.has(word[0]) && wanted.size < (at.verse ? 14 : 5)) wanted.set(word[0], { ref: verseRef(at.volume, at.book, at.chapter, v), word });
      }
      for (const [strong, where] of wanted) addFact(await rootFact(strong, where));
    }
  }

  // How the chapter is built.
  if (at && wants.built) {
    const mirrors = (insights?.mirrors ?? []).slice(0, 5);
    const map = mirrorMap(verses, (await loadCorpus()).counts);
    if (map.pairs.length > 3)
      facts.push({
        kind: "pattern",
        item: null,
        label: "Mirrored verses",
        text: `Verses that share an uncommon word, nested one pair inside the next, from the outside in: ${map.pairs.map(([a, b]) => `${a + 1} and ${b + 1} (${map.shared(a, b).slice(0, 3).join(", ")})`).join("; ")}. Found by a computer. ${insights?.mirrored ? "There are more of them than chance would give." : "A long chapter has some of these by chance."} It may be a chiasmus; the reader must weigh it.`,
      });
    for (const [v, span, words] of mirrors) facts.push({ kind: "pattern", item: null, label: `Mirrored words in verse ${v}`, text: `Verse ${v}${span > 1 ? ` to ${v + span - 1}` : ""} repeats these words in reverse order: ${words.join(", ")} … ${[...words].reverse().join(", ")}. A pattern found by a computer, for the reader to weigh.` });
  }
  if (at && !at.verse && (wants.built || wants.main || !asked.length) && !wants.speaker) {
    const { counts, total: size } = countWords(verses);
    const corpus = await loadCorpus();
    const top = distinctiveWords(counts, size, new Map(Object.entries(corpus.counts)), corpus.total, 12);
    if (top.length) facts.push({ kind: "pattern", item: null, label: "Words it leans on", text: `Words ${at.heading} uses far more than the rest of the scriptures do, with how often: ${top.map((t) => `${t.word} (${t.count})`).join(", ")}.` });
  }
  return { groups, facts };
}
