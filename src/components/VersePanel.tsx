import type { MouseEvent } from "react";
import { Link } from "react-router";
import { loadRelated, loadVerseIndex } from "../lib/stats";
import { isContentWord, tokenize } from "../lib/textstats";
import { useAsync } from "../lib/useAsync";
import VerseList from "./VerseList";
import ShareVerse from "./ShareVerse";
import Sheet from "./Sheet";
import OriginalWords from "./OriginalWords";
import { loadOriginals } from "../lib/originals";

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
  onClickCapture?: (e: MouseEvent) => void;
}) {
  const data = useAsync(async () => {
    const [related, index] = await Promise.all([loadRelated(volume, book), loadVerseIndex()]);
    return { list: related[chapter - 1]?.[verse - 1] ?? [], index };
  }, [volume, book, chapter, verse]);
  const originals = useAsync(() => loadOriginals(volume, book, chapter, verse).catch(() => []), [volume, book, chapter, verse]);
  const shared = new Set(tokenize(text).filter(isContentWord));

  const scores = new Map(data.data?.list ?? []);

  return (
    <Sheet
      label={`Related to ${title}:${verse}`}
      title={`Related to ${title}:${verse}`}
      onClose={onClose}
      onClickCapture={onClickCapture}
      bodyClassName="px-4 py-1"
      footer={
        <div className="flex items-center justify-between gap-3 text-xs text-stone-500">
          <span>Matched on shared distinctive words and phrases.</span>
          <span className="flex shrink-0 gap-3">
            {onAsk && (
              <button onClick={onAsk} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
                Ask about this verse
              </button>
            )}
            <Link to={`/explore/${volume}/${book}/${chapter}`} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
              Chapter word cloud
            </Link>
          </span>
        </div>
      }
    >
      <div className="border-b border-stone-100 py-2.5 dark:border-stone-800">
        <ShareVerse verse={{ text, reference: `${title}:${verse}`, path: `/${volume}/${book}/${chapter}#v${verse}` }} />
      </div>
      {originals.data && originals.data.length > 0 && <OriginalWords words={originals.data} />}
      {data.loading && <p className="py-3 text-stone-500">Finding related verses…</p>}
      {data.error && <p className="py-3 text-red-700 dark:text-red-400">Related verses couldn't be loaded.</p>}
      {data.data && data.data.list.length === 0 && <p className="py-3 text-stone-600 dark:text-stone-400">No closely related verses found.</p>}
      {data.data && data.data.list.length > 0 && (
        <VerseList
          index={data.data.index}
          ids={data.data.list.map(([id]) => id)}
          highlight={(_, t) => [...new Set(tokenize(t).filter((w) => shared.has(w)))]}
          extra={(id) => `${Math.round((scores.get(id) ?? 0) * 100)}% similar`}
        />
      )}
    </Sheet>
  );
}
