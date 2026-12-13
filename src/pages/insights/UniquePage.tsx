import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { loadUnique } from "../../lib/insights";
import { loadLayout } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, VolumeSwatch, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

export default function UniquePage() {
  const [params, setParams] = useSearchParams();
  const data = useAsync(() => Promise.all([loadUnique(), loadLayout()]), []);
  const picked = params.get("book") ?? "bofm/alma";

  const view = useMemo(() => {
    if (!data.data) return null;
    const [u, layout] = data.data;
    const rows = u.books.map((b) => ({ ...b, book: layout.books[b.i], perTenK: (10000 * b.onlyCount) / layout.books[b.i].words }));
    const current = rows.find((r) => `${r.book.v}/${r.book.b}` === picked) ?? rows[0];
    const maxN = Math.max(1, ...current.only.map((w) => w[1]));
    return { rows, current, maxN };
  }, [data.data, picked]);

  if (data.loading) return <Loading />;
  if (data.error || !view) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const { current } = view;
  const groups = Object.keys(VOLUME_NAMES).map((v) => [v, view.rows.filter((r) => r.book.v === v)] as const);

  return (
    <>
      <InsightHeader title="Words of one book">
        <p>Words that appear in only one book of all the scriptures, at least three times. They show what a book is about, and how each writer speaks.</p>
      </InsightHeader>
      <select
        value={`${current.book.v}/${current.book.b}`}
        onChange={(e) => setParams({ book: e.target.value }, { replace: true })}
        aria-label="Book"
        className="mb-4 rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
      >
        {groups.map(([v, rows]) => (
          <optgroup key={v} label={VOLUME_NAMES[v]}>
            {rows.map((r) => (
              <option key={r.i} value={`${r.book.v}/${r.book.b}`}>
                {r.book.t}
              </option>
            ))}
          </optgroup>
        ))}
      </select>

      <div className="mb-5 grid grid-cols-3 gap-2">
        {[
          ["Words only here (3+ uses)", current.onlyCount],
          ["Words used just once anywhere", current.hapax],
          ["Words in the book", current.book.words],
        ].map(([label, n]) => (
          <div key={label as string} className="rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
            <div className="text-xs text-stone-500">{label}</div>
            <div className="text-lg font-semibold tabular-nums">{(n as number).toLocaleString()}</div>
          </div>
        ))}
      </div>

      <div className="mb-8">
      <Exportable
        title="Words of one book"
        subtitle={current.book.t}
        note="Words used at least three times in this book and in no other book of the scriptures."
        csvScope="all books"
        csv={() => ({ header: ["Book", "Word", "Uses (all in this book)"], rows: view.rows.flatMap((r) => r.only.map(([w, n]) => [r.book.t, w, n])) })}
      >
      <section className="rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
          <VolumeSwatch vol={current.book.v} /> Only in {current.book.t}
        </h2>
        {current.only.length === 0 ? (
          <p className="text-stone-500">No word appears three or more times here and nowhere else.</p>
        ) : (
          <ul className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {current.only.map(([w, n]) => (
              <li key={w}>
                <Link
                  to={`/word/${encodeURIComponent(w)}`}
                  title={`${n} uses, all in ${current.book.t}`}
                  className="font-display text-stone-800 hover:text-amber-700 hover:underline dark:text-stone-200 dark:hover:text-amber-400"
                  style={{ fontSize: `${0.9 + 1.2 * Math.sqrt(n / view.maxN)}rem` }}
                >
                  {w}
                </Link>
                <span className="ml-0.5 text-xs text-stone-400 tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        )}
        {current.onlyCount > current.only.length && <p className="mt-3 text-xs text-stone-500">Showing the {current.only.length} most used of {current.onlyCount}.</p>}
      </section>

      </Exportable>
      </div>
      <h2 className="mb-1 text-lg font-semibold">Every book compared</h2>
      <p className="mb-3 text-sm text-stone-500">Words found only in that book, per 10,000 of its words. Select a book to see its words.</p>
      <div className="space-y-4">
        {groups.map(([v, rows]) => {
          const max = Math.max(...view.rows.map((r) => r.perTenK));
          return (
            <div key={v}>
              <h3 className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-stone-500">
                <VolumeSwatch vol={v} /> {VOLUME_NAMES[v]}
              </h3>
              <ul>
                {rows.map((r) => (
                  <li key={r.i}>
                    <button
                      onClick={() => setParams({ book: `${r.book.v}/${r.book.b}` }, { replace: true })}
                      aria-pressed={r === current}
                      className={`grid w-full grid-cols-[8rem_1fr_3.5rem] items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-stone-100 sm:grid-cols-[11rem_1fr_3.5rem] dark:hover:bg-stone-800 ${r === current ? "bg-amber-50 dark:bg-stone-800" : ""}`}
                    >
                      <span className="truncate">{r.book.t}</span>
                      <span className="h-3">
                        <span className="block h-full rounded-r-[4px]" style={{ width: `${Math.max(1, (100 * r.perTenK) / max)}%`, background: `var(--vol-${v})` }} />
                      </span>
                      <span className="text-right text-xs tabular-nums text-stone-600 dark:text-stone-400">{r.perTenK.toFixed(1)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <Connections links={[
          { to: `/insights/phrases?book=${current.book.v}/${current.book.b}`, label: `Favorite phrases of ${current.book.t}` },
          { to: `/insights/compare?a=${current.book.v}/${current.book.b}`, label: `Compare ${current.book.t} with another book` },
          ...(current.only[0] ? [{ to: `/insights/web?w=${current.only.slice(0, 4).map((w) => w[0]).join(",")}`, label: "These words as a word web" }] : []),
        ]} />
    </>
  );
}
