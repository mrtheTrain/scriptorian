import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { loadHymnIndex, loadHymnVerseMap, tallyHymnScripture, type HymnIndex, type HymnVerseMap, type LinkKind } from "../../lib/hymns";
import { formatRef, loadVerseIndex, type VerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import VerseList from "../../components/VerseList";
import Exportable from "../../components/Exportable";
import { Loading, Problem } from "../../ui";
import { BookSelect, Connections, Filters, InsightHeader, Segmented, VOLUME_NAMES, VolumeSwatch } from "./InsightsHub";

const LINKS: Record<string, { kind: LinkKind; label: string; verb: string }> = {
  quotes: { kind: 0, label: "Quotes", verb: "quote" },
  echoes: { kind: 1, label: "Quotes and echoes", verb: "quote or echo" },
  meaning: { kind: 2, label: "Also close in meaning", verb: "quote, echo or come close in meaning to" },
};
const SHORT: Record<string, string> = { lds: "Sacred Hymns (1912)", gh: "Gospel Hymns (1884)" };
const BOOKS_SHOWN = 20;
const VERSES_SHOWN = 20;

/** Gospel Hymns' bars are striped, so the two hymnals differ by more than color. */
export const hymnalFill = (id: string) =>
  id === "gh" ? "repeating-linear-gradient(135deg, var(--hymnal-gh) 0 5px, color-mix(in srgb, var(--hymnal-gh) 55%, transparent) 5px 8px)" : "var(--hymnal-lds)";

export function HymnalKey({ ids }: { ids: string[] }) {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600 dark:text-stone-400">
      {ids.map((id) => (
        <span key={id} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-5 rounded-sm" style={{ background: hymnalFill(id) }} />
          {SHORT[id] ?? id}
        </span>
      ))}
    </p>
  );
}

/** Which books and verses of scripture the two hymnals quote, echo or come close to in meaning. */
export default function HymnScripturePage() {
  const data = useAsync(() => Promise.all([loadHymnIndex(), loadHymnVerseMap(), loadVerseIndex()]), []);
  if (data.loading) return <Loading />;
  if (data.error || !data.data) return <Problem>The hymns couldn't be loaded. Check your connection and try again.</Problem>;
  const [index, map, verses] = data.data;
  return <View index={index} map={map} verses={verses} />;
}

function View({ index, map, verses }: { index: HymnIndex; map: HymnVerseMap; verses: VerseIndex }) {
  const [params, setParams] = useSearchParams();
  const [allBooks, setAllBooks] = useState(false);
  const hymnal = index.books.some((b) => b.id === params.get("hymnal")) ? params.get("hymnal")! : undefined;
  const linkKey = params.get("link") && params.get("link")! in LINKS ? params.get("link")! : "echoes";
  const link = LINKS[linkKey];
  const layout = verses.layout;
  const scopeParam = params.get("book") ?? "";
  const scopeIdx = scopeParam ? layout.books.findIndex((b) => `${b.v}/${b.b}` === scopeParam) : -1;
  const scope = scopeIdx >= 0 ? scopeIdx : undefined;
  const set = (k: string, v?: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const bookOf = useMemo(() => {
    const memo = new Map<number, number>();
    return (id: number) => {
      let b = memo.get(id);
      if (b === undefined) {
        const r = verses.ref(id);
        b = verses.bookIndex(r.volume, r.book);
        memo.set(id, b);
      }
      return b;
    };
  }, [verses]);
  const tally = useMemo(() => tallyHymnScripture(index, map, bookOf, { kind: link.kind, hymnal, scope }), [index, map, bookOf, link.kind, hymnal, scope]);
  const overall = useMemo(() => (scope === undefined ? tally : tallyHymnScripture(index, map, bookOf, { kind: link.kind, hymnal })), [tally, scope, index, map, bookOf, link.kind, hymnal]);
  const ids = Object.keys(tally.totals);
  const share = (n: number, id: string) => (100 * n) / tally.totals[id];
  const linked = new Set(overall.hymns.map(([hi]) => hi));
  const volumes = Object.keys(VOLUME_NAMES).map((v) => {
    const hymns = new Set(tally.books.filter((b) => layout.books[b.book].v === v).flatMap((b) => b.ids));
    const by = Object.fromEntries(ids.map((id) => [id, [...hymns].filter((hi) => index.hymns[hi][2] === id).length]));
    return { v, by };
  });
  // The top books, plus the one picked below if it isn't among them.
  const books = allBooks ? tally.books : tally.books.filter((b, i) => i < BOOKS_SHOWN || b.book === scope);
  const max = Math.max(1, ...tally.books.flatMap((b) => ids.map((id) => share(b.hymns[id] ?? 0, id))));
  const scopeName = scope !== undefined ? layout.books[scope].t : "all the scriptures";
  const topVerses = tally.verses.slice(0, VERSES_SHOWN);
  const hymnLink = (hi: number, withYear = false) => {
    const [id, title, b, n] = index.hymns[hi];
    return (
      <Link key={id} to={`/hymns/${id}`} className="hover:text-amber-700 hover:underline dark:hover:text-amber-400" title={`${SHORT[b] ?? b}, no. ${n}`}>
        {title}
        {withYear && <span className="ml-1 text-xs text-stone-500">({index.books.find((x) => x.id === b)?.year})</span>}
      </Link>
    );
  };

  return (
    <>
      <InsightHeader title="Scripture in the hymns">
        <p>
          Which books and verses of scripture the hymns of two old hymnals quote, echo or come close to in meaning: <em>Sacred Hymns and Spiritual Songs</em> (Latter-day Saint,
          1912) and <em>Gospel Hymns Consolidated</em> (Moody and Sankey, 1884). A quotation shares a run of at least four words with a verse; an echo shares several of its rarer
          words; closeness in meaning comes from the on-device language model used by search.
        </p>
        <p>
          These are found by counting words, so they are suggestions to weigh, not claims about what an author had in mind. <em>Gospel Hymns</em> came from Protestant evangelists:
          its links to the Book of Mormon or the Doctrine and Covenants show wording the hymns share with them, not borrowing.
        </p>
      </InsightHeader>
      <Filters summary={`${hymnal ? SHORT[hymnal] : "Both hymnals"} · ${link.label.toLowerCase()}`}>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Hymnal"
            value={hymnal ?? "both"}
            onChange={(v) => set("hymnal", v === "both" ? undefined : v)}
            options={[["both", "Both hymnals"], ...index.books.map((b): [string, string] => [b.id, SHORT[b.id] ?? b.title])]}
          />
          <Segmented label="Links counted" value={linkKey} onChange={(v) => set("link", v === "echoes" ? undefined : v)} options={Object.entries(LINKS).map(([k, l]) => [k, l.label])} />
        </div>
      </Filters>
      <p className="mb-4 text-sm text-stone-600 dark:text-stone-400">
        {ids.map((id, i) => (
          <span key={id}>
            {i > 0 && "; "}
            {[...linked].filter((hi) => index.hymns[hi][2] === id).length} of the {tally.totals[id]} hymns in {SHORT[id] ?? id} {link.verb} at least one verse
          </span>
        ))}
        .
      </p>

      <Exportable
        title="Scripture in the hymns"
        subtitle={`${hymnal ? SHORT[hymnal] : "Two hymnals"} · ${link.label.toLowerCase()}`}
        note="Share of each hymnal's hymns that link to a book. Links are found by shared words and meaning."
        source="Sacred Hymns and Spiritual Songs (1912) and Gospel Hymns Consolidated (1884), public domain; links counted by Scriptorian"
        csv={() => ({
          header: ["Volume", "Book", ...ids.flatMap((id) => [`${SHORT[id] ?? id}: hymns`, `${SHORT[id] ?? id}: share %`])],
          rows: tally.books.map((b) => [VOLUME_NAMES[layout.books[b.book].v], layout.books[b.book].t, ...ids.flatMap((id) => [b.hymns[id] ?? 0, share(b.hymns[id] ?? 0, id).toFixed(1)])]),
        })}
      >
        <div className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <h2 className="font-display text-lg font-semibold">By volume</h2>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-stone-500">
                <th className="py-1 font-semibold">Volume</th>
                {ids.map((id) => (
                  <th key={id} className="py-1 text-right font-semibold">
                    {SHORT[id] ?? id}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {volumes.map(({ v, by }) => (
                <tr key={v} className="border-t border-stone-100 dark:border-stone-800">
                  <td className="py-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <VolumeSwatch vol={v} />
                      {VOLUME_NAMES[v]}
                    </span>
                  </td>
                  {ids.map((id) => (
                    <td key={id} className="py-1.5 text-right tabular-nums">
                      {Math.round(share(by[id], id))}% <span className="text-xs text-stone-500">({by[id]})</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          <h2 className="mt-5 font-display text-lg font-semibold">By book</h2>
          <div className="mb-2 mt-1">
            <HymnalKey ids={ids} />
          </div>
          <ol className="space-y-2">
            {books.map((b) => {
              const lb = layout.books[b.book];
              const key = `${lb.v}/${lb.b}`;
              return (
                <li key={b.book} className="grid grid-cols-[7.5rem_1fr] items-center gap-2 sm:grid-cols-[10rem_1fr]">
                  <button
                    onClick={() => set("book", scopeParam === key ? undefined : key)}
                    aria-pressed={scopeParam === key}
                    className={`flex min-w-0 items-center gap-1.5 text-left text-sm hover:underline ${scopeParam === key ? "font-bold text-amber-800 dark:text-amber-300" : ""}`}
                    title={`Show the verses and hymns for ${lb.t}`}
                  >
                    <VolumeSwatch vol={lb.v} />
                    <span className="truncate">{lb.t}</span>
                  </button>
                  <span className="space-y-0.5">
                    {ids.map((id) => {
                      const n = b.hymns[id] ?? 0;
                      const pct = share(n, id);
                      return (
                        <span key={id} className="flex items-center gap-2" title={`${n} hymns in ${SHORT[id] ?? id}`}>
                          <span className="h-3 rounded-sm" style={{ width: `${(70 * pct) / max}%`, minWidth: n ? 2 : 0, background: hymnalFill(id) }} />
                          <span className="shrink-0 text-xs tabular-nums text-stone-600 dark:text-stone-400">
                            {pct < 1 && n ? "<1" : Math.round(pct)}% · {n}
                          </span>
                        </span>
                      );
                    })}
                  </span>
                </li>
              );
            })}
          </ol>
          {tally.books.length > BOOKS_SHOWN && (
            <button onClick={() => setAllBooks(!allBooks)} className="mt-3 text-sm font-semibold text-amber-700 hover:underline dark:text-amber-400">
              {allBooks ? "Show fewer books" : `Show all ${tally.books.length} books`}
            </button>
          )}
        </div>
      </Exportable>

      <section className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">The verses most sung</h2>
          <BookSelect books={layout.books} value={scope !== undefined ? scopeParam : ""} onChange={(v) => set("book", v || undefined)} label="Book of scripture" empty="All the scriptures" />
        </div>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          The verses in {scopeName} that the most hymns {link.verb}.
        </p>
        {topVerses.length === 0 ? (
          <p className="mt-3 text-stone-600 dark:text-stone-400">No hymn here links to {scopeName} this way. Try counting more kinds of links.</p>
        ) : (
          <Exportable
            title="The verses most sung"
            subtitle={`${scopeName} · ${hymnal ? SHORT[hymnal] : "two hymnals"}`}
            image={false}
            csv={() => ({
              header: ["Verse", "Hymns", "Hymn titles"],
              rows: tally.verses.map(([v, hs]) => [formatRef(verses.ref(v)), hs.length, hs.map((hi) => `${index.hymns[hi][1]} (${index.hymns[hi][0]})`).join("; ")]),
            })}
          >
            <VerseList
              index={verses}
              ids={topVerses.map(([v]) => v)}
              highlight={() => []}
              extra={(v) => {
                const n = tally.verses.find((x) => x[0] === v)?.[1].length ?? 0;
                return `${n} hymn${n === 1 ? "" : "s"}`;
              }}
              below={(v) => (
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-stone-600 dark:text-stone-400">
                  {(tally.verses.find((x) => x[0] === v)?.[1] ?? []).slice(0, 6).map((hi) => hymnLink(hi, true))}
                </p>
              )}
            />
          </Exportable>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-display text-xl font-semibold">Hymns fullest of {scope !== undefined ? layout.books[scope].t : "scripture"}</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          The hymns that {link.verb} the most verses{scope !== undefined ? ` of ${layout.books[scope].t}` : ""}.
        </p>
        <ol className="mt-2 divide-y divide-stone-100 dark:divide-stone-800">
          {tally.hymns.slice(0, 15).map(([hi, n]) => (
            <li key={hi} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="font-medium">{hymnLink(hi)}</span>
                <span className="block text-xs text-stone-500">
                  {SHORT[index.hymns[hi][2]] ?? index.hymns[hi][2]}, no. {index.hymns[hi][3]}
                  {index.hymns[hi][4] && ` · ${index.hymns[hi][4]}`}
                </span>
              </span>
              <span className="shrink-0 text-sm tabular-nums text-stone-600 dark:text-stone-400">
                {n} verse{n === 1 ? "" : "s"}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <Connections
        links={[
          { to: "/insights/hymn-words", label: "Words of the hymns" },
          ...(scope !== undefined ? [{ to: `/insights/phrases?book=${scopeParam}`, label: `Favorite phrases of ${layout.books[scope].t}` }] : [{ to: "/insights/phrases?book=ot/ps", label: "Favorite phrases of Psalms" }]),
          { to: "/insights/quotations", label: "Shared passages" },
        ]}
      />
    </>
  );
}
