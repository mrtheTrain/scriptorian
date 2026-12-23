import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { BookOpen, ChevronRight, MessageCircleQuestion, Search } from "lucide-react";
import { searchByMeaning } from "../lib/meaning";
import { searchWords } from "../lib/textSearch";
import { Link } from "react-router";
import { isHebrew, searchRoots, STEPBIBLE, strongLabel, type RootMatch } from "../lib/originals";
import { parseReference, referenceLabel, referencePath, type Reference } from "../lib/reference";
import { loadBook } from "../lib/scriptures";
import { loadVerseIndex, type VerseIndex } from "../lib/stats";
import { useAsync } from "../lib/useAsync";
import { askPath, useCanAsk } from "../components/ask/AskLink";
import VerseList from "../components/VerseList";
import { PageTitle, Problem } from "../ui";

const EXAMPLES = ["feeling far from God", "a mother's grief", "forgiving an enemy", "light in darkness", "waiting on the Lord"];

/** The verse-id range of a volume, or everything. */
function keeper(index: VerseIndex, volume: string) {
  const books = index.layout.books;
  const first = books.findIndex((b) => b.v === volume);
  if (first < 0) return undefined;
  let last = first;
  while (books[last + 1]?.v === volume) last++;
  const from = index.bookStart(first);
  const to = last + 1 < books.length ? index.bookStart(last + 1) : Infinity;
  return (id: number) => id >= from && id < to;
}

/** The passage or book a search names ("Alma 32:21", "Job"), ready to open. */
function ReferenceCard({ reference }: { reference: Reference }) {
  const { book, chapter, verse, problem } = reference;
  const text = useAsync(async () => (chapter ? (await loadBook(book.v, book.b)).chapters[chapter - 1]?.verses[(verse ?? 1) - 1] : undefined), [book, chapter, verse]);
  return (
    <div className="mt-6">
      {problem && <p className="mb-2 text-stone-600 dark:text-stone-400">{problem}</p>}
      <Link
        to={referencePath(reference)}
        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 hover:border-amber-400 hover:bg-amber-100/70 dark:border-amber-900/60 dark:bg-amber-950/30 dark:hover:border-amber-700"
      >
        <BookOpen aria-hidden className="size-6 shrink-0 text-amber-700 dark:text-amber-400" />
        <span className="min-w-0">
          <span className="block font-semibold">Open {referenceLabel(reference)}</span>
          {text.data && <span className="line-clamp-2 font-scripture text-stone-600 dark:text-stone-400">{text.data}</span>}
        </span>
        <ChevronRight aria-hidden className="ml-auto size-5 shrink-0 text-amber-700 dark:text-amber-400" />
      </Link>
    </div>
  );
}

/** Search by meaning: verses about what the reader describes, even when they share none of its words. */
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get("q")?.trim() ?? "";
  const scope = params.get("in") ?? "";
  const by = params.get("by") === "words" ? "words" : params.get("by") === "roots" ? "roots" : "meaning";
  const canAsk = useCanAsk();
  const [text, setText] = useState(q);
  const index = useAsync(loadVerseIndex, []);
  const [state, setState] = useState<{ ids?: number[]; roots?: RootMatch[]; total?: number; terms?: string[]; note?: string; error?: boolean; busy?: boolean }>({});

  const reference = index.data && q ? parseReference(q, index.data.layout.books) : null;
  /** A chapter or verse was named, so there is nothing to search for. */
  const passage = Boolean(reference?.chapter || reference?.problem);

  useEffect(() => setText(q), [q]);
  useEffect(() => {
    if (!q || !index.data || passage) return setState({});
    let live = true;
    setState({ busy: true });
    const keep = keeper(index.data, scope);
    const run =
      by === "roots"
        ? searchRoots(q).then((roots) => ({ roots }))
        : by === "words"
        ? searchWords(q, index.data, keep).then((r) => ({ ids: r.ids.slice(0, 200), total: r.total, terms: r.terms, note: r.note }))
        : searchByMeaning(q, 30, keep).then((hits) => ({ ids: hits.map((h) => h.id) }));
    run.then(
      (r) => live && setState(r),
      () => live && setState({ error: true }),
    );
    return () => {
      live = false;
    };
  }, [q, scope, by, index.data, passage]);

  const go = (e?: FormEvent, value = text) => {
    e?.preventDefault();
    // "Alma 32:21" opens the verse. The search page keeps its place in history, so Back returns to it.
    const ref = index.data ? parseReference(value, index.data.layout.books) : null;
    if (ref?.chapter && !ref.problem) return navigate(referencePath(ref));
    const next = new URLSearchParams(params);
    if (value.trim()) next.set("q", value.trim());
    else next.delete("q");
    setParams(next);
  };
  const setBy = (v: "meaning" | "words" | "roots") => {
    const next = new URLSearchParams(params);
    if (v !== "meaning") next.set("by", v);
    else next.delete("by");
    setParams(next, { replace: true });
  };
  const setScope = (v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set("in", v);
    else next.delete("in");
    setParams(next, { replace: true });
  };

  if (index.error) return <Problem>Search couldn't load. Check your connection and try again.</Problem>;
  const volumes = index.data ? [...new Map(index.data.layout.books.map((b) => [b.v, b.v])).keys()] : [];
  const NAMES: Record<string, string> = { ot: "Old Testament", nt: "New Testament", bofm: "Book of Mormon", dc: "Doctrine and Covenants", pgp: "Pearl of Great Price" };

  return (
    <div>
      <PageTitle>{q ? `Search: ${q}` : "Search"}</PageTitle>
      <h1 className="font-display text-3xl font-semibold">Search</h1>
      <div role="tablist" aria-label="Search by" className="mt-3 inline-flex rounded-full bg-stone-100 p-0.5 text-sm dark:bg-stone-800">
        {(["meaning", "words", "roots"] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={by === k}
            onClick={() => setBy(k)}
            className={`rounded-full px-3 py-1 font-medium ${by === k ? "bg-white shadow-sm dark:bg-stone-700" : "text-stone-600 dark:text-stone-400"}`}
          >
            {k === "meaning" ? "By meaning" : k === "words" ? "Words & phrases" : "Hebrew & Greek"}
          </button>
        ))}
      </div>
      <p className="mt-2 text-stone-600 dark:text-stone-400">
        {by === "meaning"
          ? "Search by meaning: describe what you're looking for in your own words. Verses are found by what they're about, even when they share none of your words."
          : by === "words"
            ? "Verses with every word you type. Put a phrase in “quotes” to find it word for word."
            : "Hebrew and Greek words of the Bible by their English meaning (\u201Clove\u201D, \u201Cmercy\u201D), or by Strong's number (H157, G26)."}{" "}
        Or type a reference, like Alma 32:21, to open it.
      </p>
      <form onSubmit={go} role="search" className="mt-4 flex gap-2">
        <label className="sr-only" htmlFor="meaning-q">
          What are you looking for?
        </label>
        <input
          id="meaning-q"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={by === "meaning" ? "e.g. comfort when someone has died" : by === "words" ? "e.g. faith seed, or \u201Cstill small voice\u201D" : "e.g. love, mercy, or H157"}
          enterKeyHint="search"
          className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900"
        />
        <button type="submit" className="flex items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800 dark:bg-amber-600 dark:hover:bg-amber-500">
          <Search aria-hidden className="size-4" />
          Search
        </button>
      </form>
      <div className={`mt-3 flex flex-wrap items-center gap-2 text-sm ${by === "roots" ? "hidden" : ""}`}>
        <label htmlFor="meaning-in" className="text-stone-600 dark:text-stone-400">
          In
        </label>
        <select id="meaning-in" value={scope} onChange={(e) => setScope(e.target.value)} className="rounded-lg border border-stone-300 bg-white px-2 py-1 dark:border-stone-700 dark:bg-stone-900">
          <option value="">All the scriptures</option>
          {volumes.map((v) => (
            <option key={v} value={v}>
              {NAMES[v] ?? v}
            </option>
          ))}
        </select>
      </div>

      {reference && <ReferenceCard reference={reference} />}
      {q && canAsk && by !== "roots" && !passage && (
        <p className="mt-4 text-sm">
          <Link to={askPath({ q })} className="inline-flex items-center gap-1.5 font-medium text-amber-700 hover:underline dark:text-amber-400">
            <MessageCircleQuestion aria-hidden className="size-4" /> Ask the study companion instead
          </Link>
        </p>
      )}
      {!q && by === "meaning" && (
        <div className="mt-6">
          <p className="text-sm text-stone-600 dark:text-stone-400">Try</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((x) => (
              <button key={x} onClick={() => (setText(x), go(undefined, x))} className="rounded-full bg-stone-100 px-3 py-1 text-sm hover:bg-amber-100 dark:bg-stone-800 dark:hover:bg-amber-900/40">
                {x}
              </button>
            ))}
          </div>
          <p className="mt-6 text-xs text-stone-500">
            Runs on your device with a small open model (MiniLM). The first search downloads it, about 40 MB; after that it works offline. Results are suggestions to read and weigh, closest first.
          </p>
        </div>
      )}
      {state.busy && (
        <p aria-live="polite" className="mt-6 text-stone-500">
          {by === "meaning" ? "Searching… the first search takes a moment to get the model ready." : "Searching…"}
        </p>
      )}
      {state.note && <p className="mt-6 text-stone-600 dark:text-stone-400">{state.note}</p>}
      {state.error && <Problem>Search by meaning couldn't start on this device. Check your connection and try again.</Problem>}
      {state.roots && (
        <section className="mt-6" aria-label="Hebrew and Greek words">
          {state.roots.length === 0 ? (
            <p className="text-stone-600 dark:text-stone-400">No Hebrew or Greek word has that meaning in its lexicon. Try a simpler word.</p>
          ) : (
            <>
              <p className="text-sm text-stone-500">Words whose short gloss matches come first, then words whose longer meaning does; most used first in each.</p>
              <ul className="mt-2 divide-y divide-stone-100 dark:divide-stone-800">
                {state.roots.map(({ hit: [s, w, t, g, n], viaMeaning }) => (
                  <li key={s}>
                    <Link to={`/root/${s}`} className="flex items-baseline gap-3 py-2.5 hover:bg-amber-50/60 dark:hover:bg-stone-800/60">
                      <span lang={isHebrew(s) ? "he" : "grc"} dir={isHebrew(s) ? "rtl" : undefined} className="w-28 shrink-0 font-scripture text-lg">
                        {w}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold">{g}</span> <span className="text-sm italic text-stone-600 dark:text-stone-400">{t}</span>
                        {viaMeaning && <span className="block text-xs text-stone-500">also means “{q}” in its longer meaning</span>}
                      </span>
                      <span className="shrink-0 text-xs text-stone-500">
                        {strongLabel(s)} · {n?.toLocaleString()} {n === 1 ? "verse" : "verses"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-stone-500">Lexicon: {STEPBIBLE.credit}.</p>
            </>
          )}
        </section>
      )}
      {state.ids && !state.note && index.data && (
        <section className="mt-6" aria-label="Search results">
          <p className="text-sm text-stone-500">
            {by === "meaning"
              ? "Closest in meaning first"
              : state.total === 0
                ? "No verses found."
                : `${state.total!.toLocaleString()} ${state.total === 1 ? "verse" : "verses"}${state.total! > state.ids.length ? `, first ${state.ids.length} shown` : ""}, in order`}
          </p>
          <VerseList index={index.data} ids={state.ids} highlight={() => (by === "words" ? state.terms ?? [] : [])} />
        </section>
      )}
    </div>
  );
}
