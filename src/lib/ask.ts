/**
 * The study companion: questions about a chapter, a verse, a word, a name or all the scriptures, answered by
 * Gemini (Firebase AI Logic, Gemini Developer API free tier) from what we gather in our own data (askSources.ts).
 *
 * Grounding rules (see CLAUDE.md): the model sees only the verses and facts we send, must cite them by the
 * reference in brackets, and may quote only their exact words. We check both after the answer arrives:
 * citations that don't resolve are dropped, and quotations that aren't word for word in what it was given
 * are shown as paraphrase.
 */
import type { Content, GenerativeModel } from "firebase/ai";
import { app } from "./firebase";
import { passagesOf, type AskScope, type Passage, type Sources, type Turn } from "./askSources";
import { parseItem, sameItem, verseItem } from "./notebook";
import { referencesIn } from "./reference";
import { loadBook, verseRef } from "./scriptures";
import type { VerseIndex } from "./stats";
import { voiceOf, voicesOf } from "./voices";

export const MAX_QUESTION = 500;
const MODEL = import.meta.env.VITE_GEMINI_MODEL || "gemini-3.5-flash-lite";

const SYSTEM = `You are the study companion in Scriptorian, an app for studying the scriptures of The Church of Jesus Christ of Latter-day Saints: the Bible (King James Version), the Book of Mormon, the Doctrine and Covenants and the Pearl of Great Price. Your readers want to see how verses, words and people connect.

Each question comes with sources: verses, and sometimes definitions, Hebrew or Greek words, names, and patterns a computer counted. Answer using only those sources.
- Begin with the answer itself, in a sentence or two. Then add the few connections that matter most: what a verse shares with another and how they differ, what a word's meaning adds. Never say the same thing twice. The chapter the reader has open often explains its own verses: look there first.
- Say who wrote or speaks only when the verse, the name beside its reference, or the list "WHO WROTE THEM" tells you. When the question is about one person, keep to verses that are theirs. Otherwise name the book ("Alma 5 asks"): a book named for one person holds the words of many.
- Keep to about 150 words, or 200 when the question asks about several words or passages. Three verses that speak to the question are better than ten that only touch it.
- Cite every source you use, right after the words that rest on it, writing the bracketed reference exactly as given, never just "Alma 32:21": [bofm.alma.32.21] for a verse, [bofm.alma.32.21-23] for several in a row, [word:faith] for a definition, [root:G4102] for a Hebrew or Greek word, [name:Melchizedek] for a person or place. Cite the very verse the words stand in. A pattern has no reference: cite its verses.
- Put words in double quotation marks only when they appear word for word in a source. Otherwise paraphrase, without quotation marks.
- Give a definition only when the question asks what a word means, or when the meaning changes how a verse reads. Say each time whose it is, and cite it: "Webster's 1828 dictionary", which gives the English of its day, or "the Greek" or "the Hebrew". Choose the sense that fits the verse, and don't list the others.
- Many sources were gathered by a computer and may have nothing to do with the question. Leave those out without mentioning them. A verse may be cut from the middle of a passage: when it points to something you can't see ("the first", "this", "he"), don't guess what.
- Your sources are a selection, not every verse. If they don't answer the question, say that you didn't find it in the passages you looked at, never that the scriptures don't say it, and suggest what the reader might look at next.
- Say that two passages have the same words only where a source says they do, and never of a whole chapter when some of its verses differ.
- Describe what the text says. Don't declare official doctrine or speak for the Church, and leave what it teaches today to the Church itself. Where readers understand a passage differently, or the verses speak for both sides of a question, begin by saying so and give each its due. A mirrored pattern may be there by design or by chance: always say it is only possible.
- Be warm and plain, as one reader to another. Write short paragraphs, or a short list using "- " bullets. No headings and no other formatting.`;

let modelPromise: Promise<GenerativeModel> | null = null;

/**
 * App Check and AI Logic load only when someone first asks a question, so readers who never
 * use the companion don't download reCAPTCHA or the AI SDK.
 */
function getModel(): Promise<GenerativeModel> {
  return (modelPromise ??= (async () => {
    if (!app) throw new Error("Firebase is not configured");
    const [{ initializeAppCheck, ReCaptchaEnterpriseProvider }, { getAI, getGenerativeModel, GoogleAIBackend }] = await Promise.all([
      import("firebase/app-check"),
      import("firebase/ai"),
    ]);
    if (import.meta.env.DEV) {
      // A debug token stands in for reCAPTCHA on localhost (registered in the Firebase console).
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
        import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
    }
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
    // Replay protection is enforced for AI Logic in the console, so each request needs a fresh
    // single-use App Check token; an ordinary (reusable) token is rejected with a 401.
    const ai = getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true });
    return getGenerativeModel(ai, {
      model: MODEL,
      systemInstruction: SYSTEM,
      generationConfig: { temperature: 0.3, maxOutputTokens: 4096 },
    });
  })().catch((e) => {
    modelPromise = null;
    throw e;
  }));
}

/** How many earlier questions of a conversation go along with a new one. */
const REMEMBERED = 4;

/** The sources as the model reads them. */
export function promptFor(scope: AskScope, question: string, sources: Sources): string {
  const verses = sources.groups.map((g) => `${g.why}:\n${g.passages.map((p) => `[${p.ref}] (${p.label}${voiceOf(p)?.by ? `; ${voiceOf(p)!.by}` : ""}) ${p.text}`).join("\n")}`);
  const about = (kind: "word" | "root" | "name" | "pattern", title: string) => {
    const of = sources.facts.filter((f) => f.kind === kind);
    return of.length ? [`${title}:\n${of.map((f) => (f.item ? `[${f.item}] ` : "- ") + f.text).join("\n")}`] : [];
  };
  const where =
    scope.kind === "chapter" ? `The reader is studying ${scope.heading}${scope.verse ? `, and asks about verse ${scope.verse}` : ""}.` : scope.kind === "item" ? `The reader is studying ${scope.heading}.` : "The reader is asking about all the scriptures.";
  const voices = voicesOf(passagesOf(sources));
  return [
    "VERSES",
    ...verses,
    ...(voices.length ? [`WHO WROTE THEM, where the books themselves say:\n${voices.map((v) => `- ${v}`).join("\n")}`] : []),
    ...about("word", "ENGLISH WORDS, from Webster's 1828 dictionary (scanned, so a letter may be wrong)"),
    ...about("root", "HEBREW AND GREEK WORDS, from the STEPBible lexicon"),
    ...about("name", "NAMES, as the verses tell of them (gathered by a computer, so two people who share a name may be counted as one)"),
    ...about("pattern", "PATTERNS, counted by a computer"),
    where,
    `Question: ${question}`,
  ].join("\n\n");
}

/** Streams the answer; `onText` gets the whole answer so far after each chunk. `before` is the conversation so far. */
export async function askQuestion(scope: AskScope, question: string, sources: Sources, before: Turn[], onText: (text: string) => void, signal?: AbortSignal): Promise<string> {
  const model = await getModel();
  const contents: Content[] = [
    ...before.slice(-REMEMBERED).flatMap((t): Content[] => [
      { role: "user", parts: [{ type: "text", text: `Question: ${t.question}` }] },
      { role: "model", parts: [{ type: "text", text: t.answer }] },
    ]),
    { role: "user", parts: [{ type: "text", text: promptFor(scope, question, sources) }] },
  ];
  // The free tier sometimes turns requests away as overloaded, or breaks off part way: try twice more before
  // giving up. An answer begun again replaces what had come of the first.
  let text = "";
  for (let attempt = 0; ; attempt++) {
    try {
      const { stream, response } = await model.generateContentStream({ contents }, { signal });
      response.catch(() => {}); // the same failure as the stream's, which is the one we handle
      text = "";
      for await (const chunk of stream) {
        if (signal?.aborted) break;
        text += chunk.text();
        onText(text);
      }
      break;
    } catch (e) {
      if (attempt >= 2 || signal?.aborted || !(isOverloaded(e) || brokeOff(e))) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  if (!text.trim() && !signal?.aborted) throw new NoAnswer();
  return text;
}

/** The model finished without saying anything. */
export class NoAnswer extends Error {}

/** Gemini busy for everyone (not our quota): worth a retry. */
export const isOverloaded = (e: unknown) => /OVERLOADED|overloaded|\b503\b|UNAVAILABLE/.test(String((e as Error)?.message ?? e));

/** The answer stopped arriving before it was finished, or arrived garbled. */
export const brokeOff = (e: unknown) => /parse-failed|parse stream|parsing JSON/i.test(String((e as Error)?.message ?? e));

/** A friendly message for a failed request. */
export function askErrorMessage(e: unknown): string {
  const msg = String((e as Error)?.message ?? e);
  if (e instanceof NoAnswer) return "The companion didn't find words for that one. Please try asking it another way.";
  if (brokeOff(e)) return "The answer broke off before it was finished. Please try again.";
  if (isOverloaded(e)) return "The companion is very busy right now. Please try again in a few minutes.";
  if (/\b404\b|NOT_FOUND|not found for API version|is not supported/i.test(msg)) return "The companion's model isn't available right now. Please try again later.";
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) return "The companion has used up its free allowance for now. Please try again later or tomorrow.";
  if (/app.?check|recaptcha|attestation/i.test(msg)) return "The companion couldn't confirm this app's identity. Reloading the page may help.";
  if (/\b40[13]\b|PERMISSION_DENIED|API_KEY|not been used|disabled/i.test(msg)) return "The companion isn't fully set up yet. Please try again later.";
  if (e instanceof TypeError || /network|failed to fetch|offline/i.test(msg)) return "The companion couldn't be reached. Check your connection and try again.";
  return "Something went wrong asking the companion. Please try again.";
}

// ---- Reading the answer: citations and quotations ----

/** A citation: one verse or a run of verses in one chapter. */
export type Cite = { volume: string; book: string; chapter: number; verse: number; end?: number };
/** `item`: a cited word, root or name, as in the notebook ("word:faith"). */
export type Segment = { text: string } | { cites: Cite[] } | { item: string } | { quote: string };

const TOKEN = /\[([^[\]\n]{3,400})\]|[“"]([^”"\n]{3,})[”"]/g;
/** Where one citation in a bracket ends and the next begins; a name can hold a comma ("Joseph Smith, Jun."). */
const NEXT = /\s*[;,]\s*(?=[a-z0-9-]+\.[a-z0-9-]+\.\d|(?:\d+[.:])?\d+(?:-\d+)?\s*(?:[;,]|$)|(?:verse|word|root|name):)/;

/**
 * What a bracket cites, or null when it isn't a citation ("[see above]"). After a full reference the model may go
 * on with bare verses ([bofm.alma.32.28, 30, 41-43]), which belong to the chapter of the one before, or with a
 * chapter and verse of the same book ([bofm.alma.32.37, 33.23]).
 */
function parseCites(inside: string): (Cite | { item: string })[] | null {
  const out: (Cite | { item: string })[] = [];
  let prev: Cite | null = null;
  for (const raw of inside.split(NEXT)) {
    const part = raw.trim().replace(/^verse:/, "");
    if (/^(?:word|root|name):/.test(part)) {
      const item = part.startsWith("word:") ? part.toLowerCase() : part;
      if (!parseItem(item)) return null;
      out.push({ item });
      continue;
    }
    const m = part.match(/^(?:([a-z0-9-]+)\.([a-z0-9-]+)\.(\d+)\.|(\d+)[.:])?(\d+)(?:-(\d+))?$/);
    if (!m || (!m[1] && !prev)) return null;
    const verse = Number(m[5]);
    const end = m[6] && Number(m[6]) > verse ? Number(m[6]) : undefined;
    const cite: Cite = m[1] ? { volume: m[1], book: m[2], chapter: Number(m[3]), verse, end } : { ...prev!, chapter: m[4] ? Number(m[4]) : prev!.chapter, verse, end };
    out.push(cite);
    prev = cite;
  }
  return out.length ? out : null;
}

/** Whether a citation names a verse that exists. */
export function citeExists(index: VerseIndex, c: Cite): boolean {
  const i = index.bookIndex(c.volume, c.book);
  const verses = i < 0 ? 0 : (index.layout.books[i].c[c.chapter - 1] ?? 0);
  return c.verse >= 1 && (c.end ?? c.verse) <= verses;
}

/** Splits one paragraph into plain text, citations and quotations. */
export function segments(paragraph: string): Segment[] {
  const out: Segment[] = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ text });
    text = "";
  };
  let at = 0;
  for (const m of paragraph.matchAll(TOKEN)) {
    text += paragraph.slice(at, m.index);
    at = m.index + m[0].length;
    if (m[2]) {
      flush();
      out.push({ quote: m[2] });
      continue;
    }
    const cited = parseCites(m[1]);
    if (!cited) {
      text += m[0];
      continue;
    }
    flush();
    for (const c of cited) {
      const last = out[out.length - 1];
      if ("item" in c) out.push(c);
      else if (last && "cites" in last && c !== cited[0]) last.cites.push(c);
      else out.push({ cites: [c] });
    }
  }
  text += paragraph.slice(at);
  flush();
  return out;
}

/** Without the model's stray markdown emphasis: **faith**, *agapē*. */
const unmarked = (s: string) => s.replace(/\*\*|__/g, "").replace(/(^|[\s("“])\*(?=\S)([^*\n]*[^*\s])\*(?![\p{L}\d*])/gmu, "$1$2");

/** Paragraphs and "- " lists. */
export function blocks(answer: string): ({ p: string } | { list: string[] })[] {
  const out: ({ p: string } | { list: string[] })[] = [];
  for (const raw of unmarked(answer).split(/\n\s*\n/)) {
    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    let para: string[] = [];
    for (const line of lines) {
      const item = line.match(/^[-*•]\s+(.*)$/);
      if (item) {
        if (para.length) out.push({ p: para.join(" ") }), (para = []);
        const last = out[out.length - 1];
        if (last && "list" in last) last.list.push(item[1]);
        else out.push({ list: [item[1]] });
      } else para.push(line);
    }
    if (para.length) out.push({ p: para.join(" ") });
  }
  return out;
}

export const normalize = (s: string) =>
  s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z']+/g, " ").replace(/\s+/g, " ").trim();

const segmentsOf = (answer: string) => blocks(answer).flatMap((b) => ("p" in b ? [b.p] : b.list)).flatMap(segments);

/** Verses named in plain words ("James 2:24 adds") become citations, unless the same line cites them already. */
function linked(line: string, index: VerseIndex): string {
  const cited = segments(line).flatMap((s) => ("cites" in s ? s.cites : []));
  // Brackets and quotations keep their own references ("Christ. John i.").
  const open = line.replace(/\[[^[\]]*\]|[“"][^”"]*[”"]/g, (m) => "\n".repeat(m.length));
  return referencesIn(open, index.layout.books).reduceRight((s, r) => {
    if (!r.verse || cited.some((c) => c.book === r.book.b && c.chapter === r.chapter && c.verse <= r.verse! && r.verse! <= (c.end ?? c.verse))) return s;
    return `${s.slice(0, r.at[0])}[${verseRef(r.book.v, r.book.b, r.chapter, r.verse)}${r.end ? `-${r.end}` : ""}]${s.slice(r.at[1])}`;
  }, line);
}

/** A Hebrew or Greek word in plain letters: "e.leg.chos" and "elegchós" are "elegchos". */
const letters = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f.'’ʾʿ-]/g, "").toLowerCase();

/**
 * The answer without citations of anything it wasn't given: verses that don't exist, and words, roots and names
 * that weren't among its sources. A Hebrew or Greek word named right before a citation of another one gets its own
 * number back ("elegchos [root:G5287]", when G5287 is hupostasis), and a verse named without brackets its link. (A verse that exists but wasn't sent keeps its link, for the reader to check.)
 */
export function tidy(raw: string, sources: Sources, index: VerseIndex): string {
  const answer = unmarked(raw);
  const given = sources.facts.flatMap((f) => f.item ?? []);
  const roots = sources.facts.filter((f) => f.kind === "root").map((f) => ({ item: f.item!, said: letters(f.label.replace(/\s*\(.*$/, "")) }));
  return answer
    .replace(/ ?\[([^[\]\n]{3,400})\]/g, (all, inside: string, from: number) => {
      const justSaid = letters(answer.slice(Math.max(0, from - 40), from)).match(/([\p{L}]+)[^\p{L}\n]*$/u)?.[1];
      const cited = parseCites(inside);
      if (!cited) return all;
      const good = cited.flatMap((c) => {
        if ("item" in c) {
          const item = given.find((i) => sameItem(i, c.item));
          const named = c.item.startsWith("root:") ? roots.filter((r) => r.said === justSaid) : [];
          return (named.length && !named.some((r) => r.item === item) ? named[0].item : item) ?? [];
        }
        return citeExists(index, c) ? `${verseRef(c.volume, c.book, c.chapter, c.verse)}${c.end ? `-${c.end}` : ""}` : [];
      });
      return good.length ? `${all.startsWith(" ") ? " " : ""}[${good.join("; ")}]` : "";
    })
    .split("\n")
    .map((line) => linked(line, index))
    .join("\n")
    .trim();
}

/** Everything an answer cites, as the notebook keeps things, each once and in order: ready to gather into a connection. */
export function citedItems(answer: string): string[] {
  const out: string[] = [];
  for (const s of segmentsOf(answer)) {
    const items = "item" in s ? [s.item] : "cites" in s ? s.cites.map((c) => verseItem(c.volume, c.book, c.chapter, c.verse, c.end)) : [];
    for (const i of items) if (!out.some((x) => sameItem(x, i))) out.push(i);
  }
  return out;
}

/**
 * For each quotation in the answer, whether it is word for word in the sources we sent or in a verse the
 * answer cites. Keys are normalized quotations. One may run on from verse to verse, but not from one
 * passage into another.
 */
export async function verifyQuotes(answer: string, sources: Sources, index: VerseIndex): Promise<Map<string, boolean>> {
  const segs = segmentsOf(answer);
  const quotes = segs.flatMap((s) => ("quote" in s ? [normalize(s.quote)] : []));
  const result = new Map<string, boolean>();
  if (!quotes.length) return result;

  const texts = new Map<number, string>();
  const id = (ref: string) => {
    const [v, b, c, n] = ref.split(".");
    return index.id(v, b, Number(c), Number(n));
  };
  for (const p of passagesOf(sources)) texts.set(id(p.ref), p.text);
  for (const s of segs) {
    if (!("cites" in s)) continue;
    for (const c of s.cites) {
      if (!citeExists(index, c)) continue;
      const b = await loadBook(c.volume, c.book).catch(() => null);
      for (let v = c.verse; b && v <= (c.end ?? c.verse); v++) texts.set(index.id(c.volume, c.book, c.chapter, v), b.chapters[c.chapter - 1].verses[v - 1]);
    }
  }
  const inOrder = [...texts].sort((a, b) => a[0] - b[0]);
  const verses = inOrder.map(([at, t], i) => `${i && inOrder[i - 1][0] !== at - 1 ? " | " : " "}${normalize(t)}`).join("");
  const haystack = `${verses} | ${sources.facts.map((f) => normalize(f.text)).join(" | ")} `;
  for (const q of quotes) result.set(q, q.length > 0 && haystack.includes(` ${q} `));
  return result;
}

export type { Passage };
