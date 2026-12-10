import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { loadPhrases } from "../../lib/insights";
import { loadBook } from "../../lib/scriptures";
import { loadVerseIndex } from "../../lib/stats";
import { tokenize } from "../../lib/textstats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, BookSelect, InsightHeader } from "./InsightsHub";
import Exportable from "../../components/Exportable";

/** The verses of one book that contain a phrase (matched on words, ignoring punctuation and case). */
function PhraseVerses({ volume, book, phrase }: { volume: string; book: string; phrase: string }) {
  const verses = useAsync(async () => {
    const b = await loadBook(volume, book);
    const needle = ` ${phrase} `;
    const out: { ch: number; v: number; text: string }[] = [];
    for (const c of b.chapters) c.verses.forEach((text, i) => ` ${tokenize(text).join(" ")} `.includes(needle) && out.push({ ch: c.n, v: i + 1, text }));
    return out;
  }, [volume, book, phrase]);
  if (!verses.data) return <p className="py-2 text-sm text-stone-500">Finding verses…</p>;
  return (
    <ul className="space-y-2 py-2">
      {verses.data.slice(0, 12).map((x) => (
        <li key={`${x.ch}:${x.v}`} className="font-scripture leading-relaxed">
          <Link to={`/${volume}/${book}/${x.ch}#v${x.v}`} className="mr-1.5 font-sans text-xs font-semibold text-amber-700 hover:underline dark:text-amber-400">
            {x.ch}:{x.v}
          </Link>
          {x.text}
        </li>
      ))}
      {verses.data.length > 12 && <li className="font-sans text-xs text-stone-500">…and {verses.data.length - 12} more</li>}
    </ul>
  );
}

export default function PhrasesPage() {
  const [params, setParams] = useSearchParams();
  const pick = params.get("book") ?? "bofm/alma";
  const open = params.get("p");
  const data = useAsync(() => Promise.all([loadPhrases(), loadVerseIndex()]), []);

  const view = useMemo(() => {
    if (!data.data) return null;
    const [ph, index] = data.data;
    // A book that doesn't exist (a bad link) falls back to Alma.
    let [v, b] = pick.split("/");
    let i = index.bookIndex(v ?? "", b ?? "");
    if (i < 0) [v, b, i] = ["bofm", "alma", index.bookIndex("bofm", "alma")];
    return { books: index.layout.books, book: index.layout.books[i], phrases: ph[i]?.phrases ?? [], v, b, key: `${v}/${b}` };
  }, [data.data, pick]);

  if (data.loading) return <Loading />;
  if (data.error || !view) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const max = Math.max(1, ...view.phrases.map((p) => p[1]));

  return (
    <>
      <InsightHeader title="Favorite phrases">
        <p>The three-to-five-word phrases each book repeats that the rest of the scriptures rarely use: a book's own turns of speech. Open one to read its verses.</p>
      </InsightHeader>
      <div className="mb-4">
        <BookSelect books={view.books} value={pick} onChange={(v) => setParams({ book: v }, { replace: true })} label="Book" />
      </div>
      <div className="mb-3">
        <Exportable title="Favorite phrases" subtitle={view.book.t} csvScope="all books" image={false} csv={() => ({ header: ["Book", "Phrase", "Times in this book", "Books that use it"], rows: data.data![0].flatMap((bp) => bp.phrases.map(([p, n, k]) => [view.books[bp.i].t, p, n, k])) })} />
      </div>
      {view.phrases.length === 0 ? (
        <p className="text-stone-500">This book has no phrase it repeats three times that others rarely use.</p>
      ) : (
        <ol className="space-y-2">
          {view.phrases.map(([p, n, booksUsing]) => (
            <li key={p} className="rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
              <button
                onClick={() => setParams(open === p ? { book: pick } : { book: pick, p }, { replace: true })}
                aria-expanded={open === p}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-4 py-2.5 text-left"
              >
                <span>
                  <span className="font-scripture text-lg">“{p}”</span>
                  <span className="mt-1 block h-1.5 rounded-r-[4px] bg-amber-500/80" style={{ width: `${Math.max(4, (100 * n) / max)}%` }} />
                </span>
                <span className="text-right text-xs tabular-nums text-stone-500">
                  {n} times
                  <br />
                  {booksUsing === 1 ? "only here" : `in ${booksUsing} books`}
                </span>
              </button>
              {open === p && (
                <div className="border-t border-stone-100 px-4 dark:border-stone-800">
                  <PhraseVerses volume={view.v} book={view.b} phrase={p} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <Connections links={[
          { to: `/insights/compare?a=${pick}`, label: `Compare ${view.book.t} with another book` },
          { to: `/insights/theme-trail?book=${pick}`, label: `Themes across ${view.book.t}` },
          ...(open ? [{ to: `/insights/web?w=${open.split(" ").filter((w) => w.length > 3).slice(0, 3).join(",")}`, label: `Word web for “${open}”` }] : []),
        ]} />
    </>
  );
}
