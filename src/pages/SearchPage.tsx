import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { Search } from "lucide-react";
import { searchByMeaning, type Hit } from "../lib/meaning";
import { loadVerseIndex, type VerseIndex } from "../lib/stats";
import { useAsync } from "../lib/useAsync";
import VerseList from "../components/VerseList";
import { Problem } from "../ui";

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

/** Search by meaning: verses about what the reader describes, even when they share none of its words. */
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q")?.trim() ?? "";
  const scope = params.get("in") ?? "";
  const [text, setText] = useState(q);
  const index = useAsync(loadVerseIndex, []);
  const [state, setState] = useState<{ hits?: Hit[]; error?: boolean; busy?: boolean }>({});

  useEffect(() => setText(q), [q]);
  useEffect(() => {
    if (!q || !index.data) return setState({});
    let live = true;
    setState({ busy: true });
    searchByMeaning(q, 30, keeper(index.data, scope)).then(
      (hits) => live && setState({ hits }),
      () => live && setState({ error: true }),
    );
    return () => {
      live = false;
    };
  }, [q, scope, index.data]);

  const go = (e?: FormEvent, value = text) => {
    e?.preventDefault();
    const next = new URLSearchParams(params);
    if (value.trim()) next.set("q", value.trim());
    else next.delete("q");
    setParams(next);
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
      <h1 className="font-display text-3xl font-semibold">Search by meaning</h1>
      <p className="mt-1 text-stone-600 dark:text-stone-400">
        Describe what you're looking for in your own words. Verses are found by what they're about, even when they share none of your words.
      </p>
      <form onSubmit={go} role="search" className="mt-4 flex gap-2">
        <label className="sr-only" htmlFor="meaning-q">
          What are you looking for?
        </label>
        <input
          id="meaning-q"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. comfort when someone has died"
          enterKeyHint="search"
          className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900"
        />
        <button type="submit" className="flex items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800 dark:bg-amber-600 dark:hover:bg-amber-500">
          <Search aria-hidden className="size-4" />
          Search
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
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

      {!q && (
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
          Searching… the first search takes a moment to get the model ready.
        </p>
      )}
      {state.error && <Problem>Search by meaning couldn't start on this device. Check your connection and try again.</Problem>}
      {state.hits && index.data && (
        <section className="mt-6" aria-label="Verses closest in meaning">
          <p className="text-sm text-stone-500">Closest in meaning first</p>
          <VerseList index={index.data} ids={state.hits.map((h) => h.id)} highlight={() => []} />
        </section>
      )}
    </div>
  );
}
