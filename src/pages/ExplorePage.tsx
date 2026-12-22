import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Palette } from "lucide-react";
import { loadBook, loadLibrary } from "../lib/scriptures";
import { loadCorpus, loadScope, type ScopeStats } from "../lib/stats";
import { countWords, distinctiveWords, topWords } from "../lib/textstats";
import { useAsync } from "../lib/useAsync";
import { fontReady, layoutCloud, loadDesign, saveDesign, type CloudDesign, type CloudWord } from "../lib/cloud";
import { Breadcrumbs, Loading, PageTitle, Problem, type Crumb } from "../ui";
import WordCloud from "../components/WordCloud";
import CloudDesigner from "../components/CloudDesigner";

/** A chapter's cloud data, computed here from its text and the corpus counts. */
async function chapterScope(volume: string, book: string, chapter: number): Promise<ScopeStats> {
  const [b, corpus] = await Promise.all([loadBook(volume, book), loadCorpus()]);
  const ch = b.chapters.find((c) => c.n === chapter);
  if (!ch) throw new Error("No such chapter");
  const { counts, total } = countWords(ch.verses);
  const corpusCounts = new Map(Object.entries(corpus.counts));
  return {
    words: total,
    unique: counts.size,
    verses: ch.verses.length,
    chapters: 1,
    top: topWords(counts, 100).map((s) => [s.word, s.count]),
    distinctive: distinctiveWords(counts, total, corpusCounts, corpus.total, 100, 2).map((s) => [s.word, s.count, Math.round(s.score)]),
  };
}

const fmt = (n: number) => n.toLocaleString();

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
      <div className="text-xs text-stone-500">{label}</div>
      <div className="text-lg font-semibold">{fmt(value)}</div>
    </div>
  );
}

export default function ExplorePage() {
  const { volume, book, chapter } = useParams();
  const n = chapter ? Number(chapter) : undefined;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const lib = useAsync(loadLibrary, []);
  const stats = useAsync(() => (n ? chapterScope(volume!, book!, n) : loadScope(volume, book)), [volume, book, n]);

  const vol = lib.data?.volumes.find((v) => v.id === volume);
  const bk = vol?.books.find((b) => b.id === book);
  const canDistinguish = Boolean(volume);
  const view = canDistinguish && params.get("view") !== "frequent" ? "distinctive" : "frequent";
  const base = `/explore${volume ? `/${volume}` : ""}${book ? `/${book}` : ""}${n ? `/${n}` : ""}`;
  const scopeParam = volume ? `?in=${[volume, book].filter(Boolean).join("/")}` : "";

  const title = n ? `${bk?.title ?? book} ${n}` : (bk?.title ?? vol?.title ?? "All the scriptures");
  const crumbs: Crumb[] = [{ label: "All", to: volume ? "/explore" : undefined }];
  if (volume) crumbs.push({ label: vol?.title ?? volume, to: book ? `/explore/${volume}` : undefined });
  if (book) crumbs.push({ label: bk?.title ?? book, to: n ? `/explore/${volume}/${book}` : undefined });
  if (n) crumbs.push({ label: `${vol?.chapterLabel ?? "Chapter"} ${n}` });

  const s = stats.data;
  const words: CloudWord[] = useMemo(() => {
    if (!s) return [];
    const per1000 = (c: number) => ((1000 * c) / s.words).toFixed(1);
    return view === "distinctive"
      ? s.distinctive.map(([word, count, score]) => ({ word, value: score, detail: `${fmt(count)} uses · ${per1000(count)} per 1,000 words · keyness ${fmt(score)}` }))
      : s.top.map(([word, count]) => ({ word, value: count, detail: `${fmt(count)} uses · ${per1000(count)} per 1,000 words` }));
  }, [s, view]);
  const allRows = view === "distinctive" ? (s?.distinctive ?? []) : (s?.top ?? []);

  // The cloud's look: remembered in this browser, laid out once its font has loaded.
  const [design, setDesign] = useState<CloudDesign>(loadDesign);
  const [designing, setDesigning] = useState(false);
  const [fontTick, setFontTick] = useState(0);
  useEffect(() => {
    let live = true;
    fontReady(design.font).then(() => live && setFontTick((t) => t + 1));
    return () => {
      live = false;
    };
  }, [design.font]);
  const layout = useMemo(() => (fontTick && words.length ? layoutCloud(words, design) : null), [words, design, fontTick]);
  // The table lists exactly the words in the cloud, so its count matches the slider's.
  const rows = allRows.slice(0, Math.min(design.count, words.length));
  const changeDesign = (d: CloudDesign) => {
    setDesign(d);
    saveDesign(d);
  };
  const caption = {
    title,
    subtitle: `${view === "distinctive" ? "Most distinctive words" : "Most frequent words"}${volume && (book || n) ? ` · ${vol?.title ?? ""}` : ""}`,
  };

  return (
    <>
      <PageTitle>{`${title}: word cloud`}</PageTitle>
      <Breadcrumbs items={crumbs} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">{title}</h1>
          <p className="text-sm text-stone-500">Word cloud and word statistics</p>
        </div>
        {canDistinguish && (
          <div role="radiogroup" aria-label="Which words" className="flex rounded-lg border border-stone-200 p-0.5 text-sm dark:border-stone-800">
            {(["distinctive", "frequent"] as const).map((v) => (
              <button
                key={v}
                role="radio"
                aria-checked={view === v}
                onClick={() => setParams(v === "frequent" ? { view: "frequent" } : {}, { replace: true })}
                className={`rounded-md px-3 py-1 ${view === v ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900" : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"}`}
              >
                {v === "distinctive" ? "Most distinctive" : "Most frequent"}
              </button>
            ))}
          </div>
        )}
      </div>

      {stats.loading && <Loading />}
      {stats.error && <Problem>These statistics couldn't be loaded. Run <code>npm run stats:build</code>.</Problem>}
      {s && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Words" value={s.words} />
            <Stat label="Different words" value={s.unique} />
            <Stat label="Verses" value={s.verses} />
            {s.books ? <Stat label="Books" value={s.books} /> : n ? <Stat label="Words per verse" value={Math.round(s.words / s.verses)} /> : <Stat label="Chapters" value={s.chapters} />}
          </div>
          <p className="mb-2 text-sm text-stone-500">
            {view === "distinctive"
              ? `Sized by how much more ${title} uses each word than the rest of the scriptures do (log-likelihood).`
              : "Sized by number of uses. Common words (the, and, unto, thee, behold…) are left out."}{" "}
            Select a word to see where else it appears.
          </p>
          <div className="mb-3">
            {!words.length ? (
              <p className="rounded-2xl border border-stone-200 p-8 text-center text-stone-500 dark:border-stone-800">Too few words here for distinctive words. Try “Most frequent”.</p>
            ) : layout ? (
              <WordCloud layout={layout} design={design} label={`Word cloud for ${title}`} onSelect={(w) => navigate(`/word/${encodeURIComponent(w)}${scopeParam}`)} />
            ) : (
              <div className="aspect-[1200/760] animate-pulse rounded-2xl bg-amber-100/40 dark:bg-stone-900" />
            )}
          </div>
          {words.length > 0 && (
            <div className="mb-10">
              <button
                onClick={() => setDesigning(!designing)}
                aria-expanded={designing}
                className="mb-3 inline-flex items-center gap-2 rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800"
              >
                <Palette aria-hidden className="size-4 text-amber-700 dark:text-amber-400" /> {designing ? "Hide design options" : "Design & download"}
              </button>
              {designing && <CloudDesigner design={design} onChange={changeDesign} layout={layout} caption={caption} available={words.length} />}
            </div>
          )}

          <details className="mb-8">
            <summary className="cursor-pointer text-sm font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100">
              Table of the top {rows.length} words (the words in the cloud)
            </summary>
            <table className="mt-3 w-full text-sm">
              <thead className="text-left text-xs text-stone-500">
                <tr>
                  <th className="py-1 pr-2 font-medium">#</th>
                  <th className="py-1 pr-2 font-medium">Word</th>
                  <th className="py-1 pr-2 text-right font-medium">Uses</th>
                  <th className="py-1 pr-2 text-right font-medium">Per 1,000 words</th>
                  {view === "distinctive" && <th className="py-1 text-right font-medium">Keyness</th>}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {rows.map((r, i) => (
                  <tr key={r[0]} className="border-t border-stone-100 dark:border-stone-800">
                    <td className="py-1 pr-2 text-stone-400">{i + 1}</td>
                    <td className="py-1 pr-2">
                      <Link to={`/word/${encodeURIComponent(r[0])}${scopeParam}`} className="font-medium hover:underline">
                        {r[0]}
                      </Link>
                    </td>
                    <td className="py-1 pr-2 text-right">{fmt(r[1])}</td>
                    <td className="py-1 pr-2 text-right">{((1000 * r[1]) / s.words).toFixed(1)}</td>
                    {view === "distinctive" && <td className="py-1 text-right">{fmt((r as [string, number, number])[2])}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}

      {/* Go down a level */}
      {lib.data && !n && (
        <section>
          <h2 className="mb-2 font-sans text-sm font-bold uppercase tracking-wide text-stone-500">
            {!volume ? "Volumes" : !book ? "Books" : `${vol?.chapterLabel ?? "Chapter"}s`}
          </h2>
          <ul className={`grid gap-2 ${book ? "grid-cols-6 sm:grid-cols-10" : "grid-cols-2 sm:grid-cols-3"}`}>
            {!volume &&
              lib.data.volumes.map((v) => (
                <li key={v.id}>
                  <Link to={`/explore/${v.id}${params.get("view") ? `?view=${params.get("view")}` : ""}`} className="block rounded-md border border-stone-200 bg-white px-3 py-2 text-sm hover:border-amber-400 dark:border-stone-800 dark:bg-stone-900">
                    {v.title}
                  </Link>
                </li>
              ))}
            {volume && !book &&
              vol?.books.map((b) => (
                <li key={b.id}>
                  <Link to={`/explore/${volume}/${b.id}${params.get("view") ? `?view=${params.get("view")}` : ""}`} className="block rounded-md border border-stone-200 bg-white px-3 py-2 text-sm hover:border-amber-400 dark:border-stone-800 dark:bg-stone-900">
                    {b.title}
                  </Link>
                </li>
              ))}
            {book &&
              Array.from({ length: bk?.chapters ?? 0 }, (_, i) => (
                <li key={i}>
                  <Link to={`${base}/${i + 1}${params.get("view") ? `?view=${params.get("view")}` : ""}`} className="block rounded-md border border-stone-200 bg-white py-2 text-center text-sm tabular-nums hover:border-amber-400 dark:border-stone-800 dark:bg-stone-900">
                    {i + 1}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}
      {n && bk && (
        <nav className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-4 text-sm dark:border-stone-800">
          {n > 1 ? <Link to={`/explore/${volume}/${book}/${n - 1}`} className="hover:underline">← {n - 1}</Link> : <span />}
          <Link to={`/${volume}/${book}/${n}`} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
            Read {title}
          </Link>
          {n < bk.chapters ? <Link to={`/explore/${volume}/${book}/${n + 1}`} className="hover:underline">{n + 1} →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
