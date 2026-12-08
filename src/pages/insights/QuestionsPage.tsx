import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { loadQuestions, VOLUME_IDS } from "../../lib/insights";
import { formatRef, loadVerseIndex, refPath } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

const PAGE = 40;
const STARTERS = ["where art thou", "what is man", "why", "who shall", "how long", "what lack I", "lovest thou me"];

export default function QuestionsPage() {
  const [params, setParams] = useSearchParams();
  const vol = (params.get("vol") ?? "bofm") as (typeof VOLUME_IDS)[number];
  const book = params.get("book") ?? "";
  const q = params.get("q") ?? "";
  const [page, setPage] = useState(0);
  const data = useAsync(() => Promise.all([loadQuestions(vol), loadVerseIndex()]), [vol]);

  const set = (patch: Record<string, string>) => {
    setPage(0);
    const next = { vol, book, q, ...patch };
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)), { replace: true });
  };

  const view = useMemo(() => {
    if (!data.data) return null;
    const [list, index] = data.data;
    const books = new Map<string, { title: string; n: number }>();
    const rows = list.map(([id, text]) => ({ id, text, ref: index.ref(id) }));
    for (const r of rows) {
      const cur = books.get(r.ref.book) ?? { title: r.ref.title, n: 0 };
      cur.n++;
      books.set(r.ref.book, cur);
    }
    const needle = q.toLowerCase();
    const shown = rows.filter((r) => (!book || r.ref.book === book) && (!needle || r.text.toLowerCase().includes(needle)));
    return { books: [...books], shown, total: rows.length };
  }, [data.data, book, q]);

  return (
    <>
      <InsightHeader title="Every question asked">
        <p>Every sentence in the scriptures that ends with a question mark. Some of the most searching are the ones God asks.</p>
      </InsightHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented label="Volume" value={vol} onChange={(v) => set({ vol: v, book: "" })} options={VOLUME_IDS.map((v) => [v, VOLUME_NAMES[v].replace("Doctrine and Covenants", "D&C").replace("Pearl of Great Price", "PGP")])} />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {view && (
          <select
            value={book}
            onChange={(e) => set({ book: e.target.value })}
            aria-label="Book"
            className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-900"
          >
            <option value="">All books ({view.total.toLocaleString()})</option>
            {view.books.map(([id, b]) => (
              <option key={id} value={id}>
                {b.title} ({b.n})
              </option>
            ))}
          </select>
        )}
        <input
          type="search"
          value={q}
          onChange={(e) => set({ q: e.target.value })}
          placeholder="Search the questions"
          aria-label="Search the questions"
          className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-900"
        />
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5 text-sm">
        {STARTERS.map((s) => (
          <button key={s} onClick={() => set({ q: s })} className="rounded-full border border-stone-300 px-2.5 py-0.5 hover:border-amber-500 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-amber-900/30">
            {s}
          </button>
        ))}
      </div>

      {data.loading && <Loading />}
      {data.error && <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>}
      {view && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-stone-500">{view.shown.length.toLocaleString()} questions</p>
            <Exportable
              title="Every question asked"
              subtitle={[VOLUME_NAMES[vol], book && view.books.find(([id]) => id === book)?.[1].title, q && `“${q}”`].filter(Boolean).join(" · ")}
              image={false}
              csv={() => ({ header: ["Verse", "Question"], rows: view.shown.map((r) => [formatRef(r.ref), r.text]) })}
            />
          </div>
          <ol className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white px-4 dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
            {view.shown.slice(page * PAGE, page * PAGE + PAGE).map((r, k) => (
              <li key={`${r.id}-${k}`} className="py-3">
                <p className="font-scripture text-lg leading-relaxed">{r.text}</p>
                <Link to={refPath(r.ref)} className="text-sm font-medium text-amber-700 hover:underline dark:text-amber-400">
                  {formatRef(r.ref)}
                </Link>
              </li>
            ))}
          </ol>
          {view.shown.length > PAGE && (
            <nav className="mt-3 flex items-center justify-between text-sm">
              <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-full px-3 py-1 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
                ← Previous
              </button>
              <span className="text-stone-500">
                Page {page + 1} of {Math.ceil(view.shown.length / PAGE)}
              </span>
              <button disabled={(page + 1) * PAGE >= view.shown.length} onClick={() => setPage(page + 1)} className="rounded-full px-3 py-1 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
                Next →
              </button>
            </nav>
          )}
        </>
      )}
      <Connections
        links={[
          ...(book ? [{ to: `/insights/phrases?book=${vol}/${book}`, label: `Favorite phrases of ${view?.books.find(([id]) => id === book)?.[1].title ?? "this book"}` }] : []),
          ...(q ? [{ to: `/insights/web?w=${encodeURIComponent(q.split(/\s+/).filter((w) => w.length > 3).slice(0, 3).join(",") || q)}`, label: `Word web for “${q}”` }] : []),
          { to: "/insights/commandments", label: "Thou shalt… (every commandment)" },
          { to: "/insights/narrators", label: "Narrators" },
        ]}
      />
    </>
  );
}
