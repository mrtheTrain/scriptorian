import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { lookup, SOURCE } from "../lib/dictionary";
import { useAsync } from "../lib/useAsync";
import DictionaryEntry from "./DictionaryEntry";
import { useAuth } from "../lib/auth";
import { recordLookup, useStudySettings } from "../lib/study";

/** Webster 1828 definition of a word tapped in the reader: a bottom sheet on phones, a side card on wide screens. */
export default function WordPanel({ word, onClose }: { word: string; onClose: () => void }) {
  const { data, error, loading } = useAsync(() => lookup(word), [word]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { user } = useAuth();
  const study = useStudySettings(user?.uid);

  // Add the word to the reader's study map (signed in, map not paused).
  useEffect(() => {
    if (user && study?.track) void recordLookup(user.uid, word);
  }, [user, study?.track, word]);

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      role="dialog"
      aria-label={`Webster 1828: ${word}`}
      className="fixed inset-x-0 bottom-0 z-20 flex max-h-[65dvh] flex-col rounded-t-2xl border border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-900 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:max-h-[calc(100dvh-7rem)] lg:w-[28rem] lg:rounded-2xl"
    >
      <header className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5 dark:border-stone-800">
        <p className="text-xs font-medium uppercase tracking-wide text-stone-500">Webster 1828</p>
        <button ref={closeRef} onClick={onClose} className="rounded-md px-2 py-1 text-sm text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="Close">
          ✕
        </button>
      </header>
      <div className="overflow-y-auto px-4 py-3">
        {loading && <p className="text-stone-500">Looking up “{word}”…</p>}
        {error && <p className="text-red-700 dark:text-red-400">The dictionary couldn't be loaded.</p>}
        {data && data.entries.length === 0 && (
          <p className="text-stone-600 dark:text-stone-400">
            No entry for “{data.word}”. Webster rarely defines names, and some entries were lost in the scan's text recognition.
          </p>
        )}
        {data && data.entries.length > 0 && (
          <div className="space-y-5">
            {data.key !== data.word && (
              <p className="text-sm text-stone-500">
                “{data.word}” → <span className="font-medium">{data.key}</span>
              </p>
            )}
            {data.entries.map((e, i) => (
              <DictionaryEntry key={i} entry={e} />
            ))}
          </div>
        )}
      </div>
      <footer className="flex items-center justify-between gap-3 border-t border-stone-200 px-4 py-2 text-xs text-stone-500 dark:border-stone-800">
        <span>
          {SOURCE.author}, {SOURCE.year}. Text from a scan; may contain errors.
        </span>
        {data && data.entries.length > 0 && (
          <Link to={`/dictionary/${encodeURIComponent(data.key)}`} className="shrink-0 font-medium text-amber-700 hover:underline dark:text-amber-400">
            Open
          </Link>
        )}
      </footer>
    </aside>
  );
}
