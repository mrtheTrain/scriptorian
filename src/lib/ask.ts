/**
 * The study companion: questions about a chapter or verse, answered by Gemini (Firebase AI
 * Logic, Gemini Developer API free tier) from passages we gather from our own data.
 *
 * Grounding rules (see CLAUDE.md): the model sees only the passages we send, must cite them by
 * verse ref, and may quote only their exact words. We check both after the answer arrives:
 * citations that don't resolve are dropped, and quotations that aren't word-for-word in the
 * scripture text are shown as paraphrase.
 */
import type { GenerativeModel } from "firebase/ai";
import { app } from "./firebase";
import { loadBook, verseRef } from "./scriptures";
import { formatRef, loadRelated, loadVerseIndex, loadWord, type VerseIndex } from "./stats";
import { isContentWord, tokenize } from "./textstats";

export const MAX_QUESTION = 500;
const MODEL = import.meta.env.VITE_GEMINI_MODEL || "gemini-3.5-flash-lite";

const SYSTEM = `You are the study companion in Scriptorian, an app for studying the scriptures of The Church of Jesus Christ of Latter-day Saints: the Bible (King James Version), the Book of Mormon, the Doctrine and Covenants and the Pearl of Great Price.

Answer the reader's question using only the passages provided. Each passage begins with its reference in square brackets, such as [bofm.alma.32.21].
- Support what you say by citing the passage it rests on, writing its bracketed reference exactly as given, such as [bofm.alma.32.21]. For several verses in a row write [bofm.alma.32.21-23].
- Put words in double quotation marks only when they appear word for word in a passage. Otherwise paraphrase, without quotation marks.
- If the passages don't answer the question, say so plainly and suggest what the reader might look at next. Don't fill gaps from memory.
- Describe what the text says and how passages connect. Don't declare official doctrine or speak for the Church; where readers understand a passage differently, say so fairly.
- Be warm, plain and brief: a few short paragraphs, or a short list using "- " bullets. No headings and no other formatting.`;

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

export type AskScope = { volume: string; book: string; chapter: number; verse?: number; heading: string };
export type Passage = { ref: string; label: string; text: string };

/** Spread `n` picks evenly over a list (so concordance samples aren't all from Genesis). */
function spread<T>(list: T[], n: number): T[] {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / n)]);
}

async function textsOf(index: VerseIndex, ids: number[]): Promise<Passage[]> {
  return Promise.all(
    ids.map(async (id) => {
      const r = index.ref(id);
      const b = await loadBook(r.volume, r.book);
      return { ref: verseRef(r.volume, r.book, r.chapter, r.verse), label: formatRef(r), text: b.chapters[r.chapter - 1].verses[r.verse - 1] };
    }),
  );
}

/**
 * What the model gets to read: the open chapter, the chosen verse's related verses, and a few
 * verses for the rarest words in the question (from the word index), and verses closest to the
 * question in meaning (on-device model; skipped if it isn't ready within a few seconds).
 */
/** Verse ids closest in meaning to the question, or none if search by meaning is slow or unavailable. */
async function meaningMatches(question: string, ms = 6000): Promise<number[]> {
  if (import.meta.env.MODE === "test") return [];
  try {
    const { searchByMeaning } = await import("./meaning");
    const hits = await Promise.race([searchByMeaning(question, 8), new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), ms))]);
    return hits.map((h) => h.id);
  } catch {
    return [];
  }
}

export async function gatherPassages(scope: AskScope, question: string): Promise<Passage[]> {
  const [book, index] = await Promise.all([loadBook(scope.volume, scope.book), loadVerseIndex()]);
  const ch = book.chapters[scope.chapter - 1];
  const title = book.chapters.length === 1 ? `${book.title} 1` : `${book.title} ${scope.chapter}`;
  const passages: Passage[] = ch.verses.map((text, i) => ({
    ref: verseRef(scope.volume, scope.book, scope.chapter, i + 1),
    label: `${title}:${i + 1}`,
    text,
  }));

  const extra: number[] = [];
  if (scope.verse) {
    const related = await loadRelated(scope.volume, scope.book);
    extra.push(...(related[scope.chapter - 1]?.[scope.verse - 1] ?? []).slice(0, 6).map(([id]) => id));
  }
  const words = [...new Set(tokenize(question).filter(isContentWord))];
  const infos = (await Promise.all(words.map(loadWord))).filter((w) => w !== null);
  infos.sort((a, b) => a.n - b.n);
  for (const w of infos.slice(0, 3)) extra.push(...spread(w.v, 4));
  extra.push(...(await meaningMatches(question)));

  const seen = new Set(passages.map((p) => p.ref));
  for (const p of await textsOf(index, [...new Set(extra)])) {
    if (!seen.has(p.ref)) {
      seen.add(p.ref);
      passages.push(p);
    }
  }
  return passages;
}

/** Streams the answer; `onText` gets the whole answer so far after each chunk. */
export async function askQuestion(scope: AskScope, question: string, passages: Passage[], onText: (text: string) => void): Promise<string> {
  const model = await getModel();
  const where = scope.verse ? `${scope.heading}, verse ${scope.verse}` : scope.heading;
  const prompt = `Passages:\n${passages.map((p) => `[${p.ref}] (${p.label}) ${p.text}`).join("\n")}\n\nThe reader is studying ${where}.\nQuestion: ${question}`;
  // The free tier sometimes turns requests away as overloaded; try twice more before giving up.
  let result;
  for (let attempt = 0; ; attempt++) {
    try {
      result = await model.generateContentStream(prompt);
      break;
    } catch (e) {
      if (attempt >= 2 || !isOverloaded(e)) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  let text = "";
  for await (const chunk of result.stream) {
    text += chunk.text();
    onText(text);
  }
  return text;
}

/** Gemini busy for everyone (not our quota): worth a retry. */
export const isOverloaded = (e: unknown) => /OVERLOADED|overloaded|\b503\b|UNAVAILABLE/.test(String((e as Error)?.message ?? e));

/** A friendly message for a failed request. */
export function askErrorMessage(e: unknown): string {
  const msg = String((e as Error)?.message ?? e);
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
export type Segment = { text: string } | { cites: Cite[] } | { quote: string };

const REF = String.raw`[a-z0-9-]+\.[a-z0-9-]+\.\d+\.\d+(?:-\d+)?`;
/** A bracket of refs; after a full ref the model may continue with bare verses: [bofm.alma.32.28, 30, 41-43]. */
const TOKEN = new RegExp(String.raw`\[(${REF}(?:\s*[;,]\s*(?:${REF}|\d+(?:-\d+)?))*)\]|[“"]([^”"\n]{3,})[”"]`, "g");

/** Parses a bracket's refs; a bare verse (or run) belongs to the chapter of the ref before it. */
function parseCites(list: string): Cite[] {
  const out: Cite[] = [];
  let prev: Cite | null = null;
  for (const part of list.split(/[;,]/)) {
    const m = part.trim().match(/^(?:([a-z0-9-]+)\.([a-z0-9-]+)\.(\d+)\.)?(\d+)(?:-(\d+))?$/);
    if (!m || (!m[1] && !prev)) continue;
    const verse = Number(m[4]);
    const end = m[5] && Number(m[5]) > verse ? Number(m[5]) : undefined;
    const cite: Cite = m[1] ? { volume: m[1], book: m[2], chapter: Number(m[3]), verse, end } : { ...prev!, verse, end };
    out.push(cite);
    prev = cite;
  }
  return out;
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
  let at = 0;
  for (const m of paragraph.matchAll(TOKEN)) {
    out.push({ text: paragraph.slice(at, m.index) });
    if (m[1]) out.push({ cites: parseCites(m[1]) });
    else out.push({ quote: m[2] });
    at = m.index! + m[0].length;
  }
  out.push({ text: paragraph.slice(at) });
  return out.filter((s) => !("text" in s) || s.text);
}

/** Paragraphs and "- " lists, with the model's stray markdown emphasis removed. */
export function blocks(answer: string): ({ p: string } | { list: string[] })[] {
  const out: ({ p: string } | { list: string[] })[] = [];
  for (const raw of answer.replace(/\*\*|__/g, "").split(/\n\s*\n/)) {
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

/**
 * For each quotation in the answer, whether it is word for word in the passages we sent or in a
 * verse the answer cites. Keys are normalized quotations.
 */
export async function verifyQuotes(answer: string, passages: Passage[], index: VerseIndex): Promise<Map<string, boolean>> {
  const segs = blocks(answer).flatMap((b) => ("p" in b ? [b.p] : b.list)).flatMap(segments);
  const quotes = segs.filter((s) => "quote" in s).map((s) => normalize(s.quote));
  const result = new Map<string, boolean>();
  if (!quotes.length) return result;

  const texts = passages.map((p) => p.text);
  const known = new Set(passages.map((p) => p.ref));
  for (const s of segs) {
    if (!("cites" in s)) continue;
    for (const c of s.cites) {
      if (!citeExists(index, c)) continue;
      const b = await loadBook(c.volume, c.book).catch(() => null);
      for (let v = c.verse; b && v <= (c.end ?? c.verse); v++) {
        if (!known.has(verseRef(c.volume, c.book, c.chapter, v))) texts.push(b.chapters[c.chapter - 1].verses[v - 1]);
      }
    }
  }
  const haystack = ` ${texts.map(normalize).join(" ")} `;
  for (const q of quotes) result.set(q, q.length > 0 && haystack.includes(` ${q} `));
  return result;
}
