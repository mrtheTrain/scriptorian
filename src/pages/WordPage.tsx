import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { loadLibrary } from "../lib/scriptures";
import { loadVerseIndex, loadWord, type VerseIndex } from "../lib/stats";
import { INDEX_SKIP } from "../lib/textstats";
import { useAsync } from "../lib/useAsync";
import { Loading, PageTitle, Problem } from "../ui";
import VerseList from "../components/VerseList";
import { AskLink } from "../components/ask/AskLink";
import { ConnectButton, YourConnections } from "../components/notebook/Gathering";
import { wordItem } from "../lib/notebook";

const fmt = (n: number) => n.toLocaleString();
const PAGE = 20;

export default function WordPage() {
  const { word = "" } = useParams();
  const w = word.toLowerCase();
  const [params, setParams] = useSearchParams();
  const scope = params.get("in") ?? ""; // "", "bofm" or "bofm/alma"
  const [page, setPage] = useState(0);
  const [measure, setMeasure] = useState<"rate" | "count">("rate");
  useEffect(() => {
    setPage(0);
  }, [w]);

  const info = useAsync(() => loadWord(w), [w]);
  const index = useAsync(loadVerseIndex, []);
  const lib = useAsync(loadLibrary, []);

  const layout = index.data?.layout;
  const rows = useMemo(() => {
    if (!info.data || !layout) return [];
    return info.data.b.map(([i, n]) => ({ i, n, book: layout.books[i], rate: (10000 * n) / layout.books[i].words }));
  }, [info.data, layout]);
  const byVolume = useMemo(() => {
    const groups = new Map<string, typeof rows>();
    for (const r of rows) groups.set(r.book.v, [...(groups.get(r.book.v) ?? []), r]);
    return [...groups];
  }, [rows]);
  const maxValue = Math.max(1, ...rows.map((r) => (measure === "rate" ? r.rate : r.n)));

  const verseIds = useMemo(() => {
    if (!info.data || !index.data) return [];
    if (!scope) return info.data.v;
    const [v, b] = scope.split("/");
    return info.data.v.filter((id) => {
      const r = index.data!.ref(id);
      return r.volume === v && (!b || r.book === b);
    });
  }, [info.data, index.data, scope]);
  const pages = Math.ceil(verseIds.length / PAGE);
  const shown = verseIds.slice(page * PAGE, page * PAGE + PAGE);

  const setScope = (s: string) => {
    setPage(0);
    setParams(s ? { in: s } : {}, { replace: true });
  };
  const volTitle = (id: string) => lib.data?.volumes.find((v) => v.id === id)?.title ?? id;
  const scopeTitle = (() => {
    if (!scope) return "all the scriptures";
    const [v, b] = scope.split("/");
    return b ? (layout?.books.find((x) => x.v === v && x.b === b)?.t ?? b) : volTitle(v);
  })();

  if (info.loading || index.loading) return <Loading />;
  if (info.error || index.error) return <Problem>The word index couldn't be loaded. Run <code>npm run stats:build</code>.</Problem>;

  return (
    <>
      <PageTitle>{`“${w}” in the scriptures`}</PageTitle>
      <nav className="mb-4 text-sm text-stone-500">
        <Link to="/explore" className="hover:underline">Explore</Link> › Word
      </nav>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-4xl font-semibold">{w}</h1>
        <span className="flex flex-wrap items-center gap-2">
          <AskLink item={info.data ? wordItem(w) : null} name={`“${w}”`} />
          <ConnectButton item={wordItem(w)} name={`“${w}”`} />
          <Link to={`/dictionary/${encodeURIComponent(w)}`} className="text-sm font-medium text-amber-700 hover:underline dark:text-amber-400">
            Webster 1828 definition →
          </Link>
        </span>
      </div>
      <div className="mb-8 empty:hidden">
        <YourConnections item={wordItem(w)} />
      </div>

      {!info.data && (
        <p className="text-stone-600 dark:text-stone-400">
          {INDEX_SKIP.has(w) ? `“${w}” is too common to index (it appears in most verses).` : `“${w}” doesn't appear in the scriptures.`}
        </p>
      )}

      {info.data && layout && (
        <>
          <div className="mb-8 grid grid-cols-3 gap-2">
            {[
              ["Uses", info.data.n],
              ["Verses", info.data.v.length],
              ["Books", info.data.b.length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
                <div className="text-xs text-stone-500">{label}</div>
                <div className="text-lg font-semibold">{fmt(value as number)}</div>
              </div>
            ))}
          </div>

          {/* Where it appears: one bar per book, colored by volume, always labeled */}
          <section className="mb-10">
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Where it appears</h2>
                <p className="text-sm text-stone-500">
                  {measure === "rate" ? "Uses per 10,000 words of each book, so long and short books compare fairly." : "Number of uses in each book."} Select a book to list its verses.
                </p>
              </div>
              <div role="radiogroup" aria-label="Measure" className="flex rounded-lg border border-stone-200 p-0.5 text-xs dark:border-stone-800">
                {(["rate", "count"] as const).map((m) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={measure === m}
                    onClick={() => setMeasure(m)}
                    className={`rounded-md px-2.5 py-1 ${measure === m ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900" : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"}`}
                  >
                    {m === "rate" ? "Per 10,000 words" : "Uses"}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              {byVolume.map(([vol, list]) => (
                <div key={vol}>
                  <h3 className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-stone-500">
                    <span className="inline-block size-2.5 rounded-sm" style={{ background: `var(--vol-${vol})` }} />
                    {volTitle(vol)} · {fmt(list.reduce((s, r) => s + r.n, 0))} uses
                  </h3>
                  <ul>
                    {list.map((r) => {
                      const value = measure === "rate" ? r.rate : r.n;
                      const active = scope === `${r.book.v}/${r.book.b}`;
                      return (
                        <li key={r.i}>
                          <button
                            onClick={() => setScope(active ? "" : `${r.book.v}/${r.book.b}`)}
                            className={`group grid w-full grid-cols-[7.5rem_1fr_auto] items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-stone-100 sm:grid-cols-[10rem_1fr_auto] dark:hover:bg-stone-800 ${active ? "bg-amber-50 dark:bg-stone-800" : ""}`}
                            aria-pressed={active}
                          >
                            <span className="truncate">{r.book.t}</span>
                            <span className="h-3.5">
                              <span
                                className="block h-full rounded-r-[4px]"
                                style={{ width: `${Math.max(1.5, (100 * value) / maxValue)}%`, background: `var(--vol-${vol})` }}
                              />
                            </span>
                            <span className="tabular-nums text-xs text-stone-600 dark:text-stone-400">
                              {fmt(r.n)} · {r.rate.toFixed(1)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-stone-500">Numbers are uses · uses per 10,000 words. Books where it never appears are left out.</p>
          </section>

          {/* Across the chosen book, chapter by chapter */}
          {scope.includes("/") && <ChapterTrail word={w} scope={scope} ids={verseIds} index={index.data!} />}

          {/* Words that keep it company */}
          {info.data.c.length > 0 && (
            <section className="mb-10">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">Found together with</h2>
                <Link to={`/insights/web?w=${encodeURIComponent(w)}`} className="text-sm font-medium text-amber-700 hover:underline dark:text-amber-400">
                  See it as a word web →
                </Link>
              </div>
              <p className="mb-3 text-sm text-stone-500">Words that share verses with “{w}” more often than chance would predict, strongest first.</p>
              <ul className="flex flex-wrap gap-2">
                {info.data.c.map(([other, shared]) => (
                  <li key={other}>
                    <Link
                      to={`/word/${encodeURIComponent(other)}`}
                      className="inline-flex items-baseline gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1 text-sm hover:border-amber-400 dark:border-stone-800 dark:bg-stone-900"
                      title={`${shared} verses have both words`}
                    >
                      {other}
                      <span className="text-xs tabular-nums text-stone-500">{shared}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Every verse */}
          <section>
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Verses</h2>
                <p className="text-sm text-stone-500">
                  {fmt(verseIds.length)} verses in {scopeTitle}
                </p>
              </div>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                aria-label="Show verses from"
                className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-900"
              >
                <option value="">All the scriptures</option>
                {byVolume.map(([vol, list]) => (
                  <optgroup key={vol} label={volTitle(vol)}>
                    <option value={vol}>All of the {volTitle(vol)}</option>
                    {list.map((r) => (
                      <option key={r.i} value={`${r.book.v}/${r.book.b}`}>
                        {r.book.t} ({r.n})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            {index.data && shown.length > 0 && <VerseList index={index.data} ids={shown} highlight={() => [w]} />}
            {pages > 1 && (
              <nav className="mt-4 flex items-center justify-between text-sm">
                <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-md px-3 py-1.5 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
                  ← Previous
                </button>
                <span className="text-stone-500">
                  Page {page + 1} of {pages}
                </span>
                <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="rounded-md px-3 py-1.5 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
                  Next →
                </button>
              </nav>
            )}
          </section>
        </>
      )}
    </>
  );
}

/** Verses with the word in each chapter of one book: where it rises and falls. */
function ChapterTrail({ word, scope, ids, index }: { word: string; scope: string; ids: number[]; index: VerseIndex }) {
  const [v, b] = scope.split("/");
  const book = index.layout.books[index.bookIndex(v, b)];
  const [hover, setHover] = useState<number | null>(null);
  if (!book) return null;
  const counts = book.c.map(() => 0);
  for (const id of ids) counts[index.ref(id).chapter - 1]++;
  const max = Math.max(1, ...counts);
  const label = v === "dc" ? "Section" : "Chapter";
  const H = 90, w = Math.max(4, Math.min(22, 640 / counts.length));
  return (
    <section className="mb-10">
      <h2 className="text-lg font-semibold">
        Across {book.t}, {label.toLowerCase()} by {label.toLowerCase()}
      </h2>
      <p className="mb-2 text-sm text-stone-500" aria-live="polite">
        {hover !== null
          ? `${label} ${hover + 1}: ${counts[hover]} of ${book.c[hover]} verses have “${word}”`
          : `Verses with “${word}” in each ${label.toLowerCase()}. Select a bar to read that ${label.toLowerCase()}.`}
      </p>
      <div className="overflow-x-auto">
        <svg width={counts.length * (w + 2)} height={H + 18} role="img" aria-label={`Verses with ${word} in each ${label.toLowerCase()} of ${book.t}`}>
          <line x1={0} y1={H} x2={counts.length * (w + 2)} y2={H} stroke="var(--color-stone-300)" />
          {counts.map((n, i) => {
            const h = n ? Math.max(3, (H - 4) * (n / max)) : 0;
            return (
              <Link key={i} to={`/${v}/${b}/${i + 1}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} aria-label={`${label} ${i + 1}: ${n} verses`}>
                <rect x={i * (w + 2)} y={0} width={w + 2} height={H} fill="transparent" />
                {h > 0 && <rect x={i * (w + 2) + 1} y={H - h} width={w} height={h} rx={Math.min(3, w / 2)} fill={`var(--vol-${v})`} opacity={hover === null || hover === i ? 1 : 0.45} />}
                {(i === 0 || (i + 1) % (counts.length > 60 ? 20 : counts.length > 20 ? 10 : 5) === 0) && (
                  <text x={i * (w + 2) + w / 2 + 1} y={H + 13} textAnchor="middle" className="fill-stone-500 text-[10px]">
                    {i + 1}
                  </text>
                )}
              </Link>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
