import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { loadRelated, loadVerseIndex } from "../lib/stats";
import { isContentWord, tokenize } from "../lib/textstats";
import { useAsync } from "../lib/useAsync";
import VerseList from "./VerseList";
import ShareVerse from "./ShareVerse";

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
}) {
  const data = useAsync(async () => {
    const [related, index] = await Promise.all([loadRelated(volume, book), loadVerseIndex()]);
    return { list: related[chapter - 1]?.[verse - 1] ?? [], index };
  }, [volume, book, chapter, verse]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const shared = new Set(tokenize(text).filter(isContentWord));

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const scores = new Map(data.data?.list ?? []);

  return (
    <aside
      role="dialog"
      aria-label={`Related to ${title}:${verse}`}
      className="fixed inset-x-0 bottom-0 z-20 flex max-h-[65dvh] flex-col rounded-t-2xl border border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-900 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:max-h-[calc(100dvh-7rem)] lg:w-[30rem] lg:rounded-2xl"
    >
      <header className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5 dark:border-stone-800">
        <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
          Related to {title}:{verse}
        </p>
        <button ref={closeRef} onClick={onClose} className="rounded-md px-2 py-1 text-sm text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="Close">
          ✕
        </button>
      </header>
      <div className="overflow-y-auto px-4 py-1">
        <div className="border-b border-stone-100 py-2.5 dark:border-stone-800">
          <ShareVerse verse={{ text, reference: `${title}:${verse}`, path: `/${volume}/${book}/${chapter}#v${verse}` }} />
        </div>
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
      </div>
      <footer className="flex items-center justify-between gap-3 border-t border-stone-200 px-4 py-2 text-xs text-stone-500 dark:border-stone-800">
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
      </footer>
    </aside>
  );
}
