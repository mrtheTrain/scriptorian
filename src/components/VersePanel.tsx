import { useState, type MouseEvent } from "react";
import { Link } from "react-router";
import { loadRelated, loadSimilar, loadVerseIndex } from "../lib/stats";
import { isContentWord, tokenize } from "../lib/textstats";
import { useAsync } from "../lib/useAsync";
import VerseList from "./VerseList";
import ShareVerse from "./ShareVerse";
import Sheet from "./Sheet";
import OriginalWords from "./OriginalWords";
import { loadOriginals } from "../lib/originals";
import { hymnsForVerse, LINK_LABEL } from "../lib/hymns";
import { verseItem } from "../lib/notebook";
import { formatRef, type VerseRef } from "../lib/stats";
import { ConnectButton, GatheredBar } from "./notebook/Gathering";

/**
 * Verses related to one verse, found by shared distinctive words and phrases (built by
 * scripts/build-stats.mjs). Same sheet layout as the dictionary panel.
 */
export default function VersePanel({
  volume,
  book,
  chapter,
  verse,
  text,
  title,
  onClose,
  onAsk,
  onConnect,
  onClickCapture,
}: {
  volume: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  title: string;
  onClose: () => void;
  /** Opens the study companion for this verse (absent when the companion is off). */
  onAsk?: () => void;
  /** Opens the connection being gathered. */
  onConnect: () => void;
  onClickCapture?: (e: MouseEvent) => void;
}) {
  const data = useAsync(async () => {
    const [related, index] = await Promise.all([loadRelated(volume, book), loadVerseIndex()]);
    return { list: related[chapter - 1]?.[verse - 1] ?? [], index };
  }, [volume, book, chapter, verse]);
  const originals = useAsync(() => loadOriginals(volume, book, chapter, verse).catch(() => []), [volume, book, chapter, verse]);
  const [by, setBy] = useState<"words" | "meaning">("words");
  const meaning = useAsync(
    async () => {
      if (by !== "meaning") return null;
      const [similar, index] = await Promise.all([loadSimilar(volume, book), loadVerseIndex()]);
      return { ids: similar[chapter - 1]?.[verse - 1] ?? [], index };
    },
    [by, volume, book, chapter, verse],
  );
  const shared = new Set(tokenize(text).filter(isContentWord));
  const hymns = useAsync(
    async () => hymnsForVerse((await loadVerseIndex()).id(volume, book, chapter, verse)).catch(() => []),
    [volume, book, chapter, verse],
  );

  const scores = new Map(data.data?.list ?? []);
  const here = verseItem(volume, book, chapter, verse);
  const connect = (r: VerseRef) => <ConnectButton item={verseItem(r.volume, r.book, r.chapter, r.verse)} along={here} name={`${title}:${verse} and ${formatRef(r)}`} />;

  return (
    <Sheet
      label={`Related to ${title}:${verse}`}
      title={`Related to ${title}:${verse}`}
      onClose={onClose}
      onClickCapture={onClickCapture}
      bodyClassName="px-4 py-1"
      footer={
        <>
        <GatheredBar onFinish={onConnect} />
        <div className="flex items-center justify-between gap-3 text-xs text-stone-500">
          <span>{by === "words" ? "Matched on shared distinctive words and phrases." : "Matched on meaning by a small open model; suggestions to weigh."}</span>
          <span className="flex shrink-0 flex-wrap justify-end gap-x-3 gap-y-1">
            {onAsk && (
              <button onClick={onAsk} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
                Ask about this verse
              </button>
            )}
            <Link to={`/play/memorize/${here.slice("verse:".length)}`} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
              Learn by heart
            </Link>
            <Link to={`/explore/${volume}/${book}/${chapter}`} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
              Chapter word cloud
            </Link>
          </span>
        </div>
        </>
      }
    >
      <div className="border-b border-stone-100 py-2.5 dark:border-stone-800">
        <ShareVerse verse={{ text, reference: `${title}:${verse}`, path: `/${volume}/${book}/${chapter}#v${verse}` }} />
      </div>
      {originals.data && originals.data.length > 0 && <OriginalWords words={originals.data} />}
      {hymns.data && hymns.data.length > 0 && (
        <section className="border-b border-stone-100 py-2.5 dark:border-stone-800" aria-label="In hymns">
          <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">In hymns</h3>
          <ul className="mt-1 space-y-0.5 text-sm">
            {hymns.data.slice(0, 6).map(({ row, kind, book: hymnal }) => (
              <li key={row[0]}>
                <Link to={`/hymns/${row[0]}`} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
                  {row[1]}
                </Link>
                <span className="text-stone-500">
                  {" "}
                  · {LINK_LABEL[kind]} · <em>{hymnal}</em>
                </span>
              </li>
            ))}
          </ul>
          {hymns.data.length > 6 && <p className="text-xs text-stone-500">and {hymns.data.length - 6} more</p>}
        </section>
      )}
      <div role="tablist" aria-label="Related by" className="mt-3 inline-flex rounded-full bg-stone-100 p-0.5 text-sm dark:bg-stone-800">
        {(["words", "meaning"] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={by === k}
            onClick={() => setBy(k)}
            className={`rounded-full px-3 py-1 font-medium ${by === k ? "bg-white shadow-sm dark:bg-stone-700" : "text-stone-600 dark:text-stone-400"}`}
          >
            {k === "words" ? "Shared words" : "Similar meaning"}
          </button>
        ))}
      </div>
      {by === "meaning" && (
        <>
          {meaning.loading && <p className="py-3 text-stone-500">Finding verses close in meaning…</p>}
          {meaning.error && <p className="py-3 text-red-700 dark:text-red-400">Verses by meaning couldn't be loaded.</p>}
          {meaning.data && <VerseList index={meaning.data.index} ids={meaning.data.ids} highlight={() => []} action={connect} />}
        </>
      )}
      {by === "words" && data.loading && <p className="py-3 text-stone-500">Finding related verses…</p>}
      {by === "words" && data.error && <p className="py-3 text-red-700 dark:text-red-400">Related verses couldn't be loaded.</p>}
      {by === "words" && data.data && data.data.list.length === 0 && <p className="py-3 text-stone-600 dark:text-stone-400">No closely related verses found.</p>}
      {by === "words" && data.data && data.data.list.length > 0 && (
        <VerseList
          index={data.data.index}
          ids={data.data.list.map(([id]) => id)}
          highlight={(_, t) => [...new Set(tokenize(t).filter((w) => shared.has(w)))]}
          extra={(id) => `${Math.round((scores.get(id) ?? 0) * 100)}% similar`}
          action={connect}
        />
      )}
    </Sheet>
  );
}
