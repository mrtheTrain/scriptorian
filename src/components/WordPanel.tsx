import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { lookup, SOURCE } from "../lib/dictionary";
import { useAsync } from "../lib/useAsync";
import DictionaryEntry from "./DictionaryEntry";
import { useAuth } from "../lib/auth";
import { recordLookup, useStudySettings } from "../lib/study";
import { loadNames, type NameKind } from "../lib/insights";
import { loadVerseIndex } from "../lib/stats";
import { KIND_LABEL, nameAtVerse, nameFacts, nodePath } from "../lib/names";
import { lookupEaston } from "../lib/easton";
import NameSwatch from "./NameSwatch";

export type VerseAt = { volume: string; book: string; chapter: number; verse: number };
type NameCard = { label: string; kind: NameKind; verses: number; path: string; meaning?: string };

/** The person, place or people a capitalized word names in this verse, if it is one. */
async function nameIn(word: string, at: VerseAt): Promise<NameCard | null> {
  if (!/^[A-Z]/.test(word)) return null;
  const [names, index] = await Promise.all([loadNames(), loadVerseIndex()]);
  const i = nameAtVerse(names, word, index.id(at.volume, at.book, at.chapter, at.verse));
  if (i === null) return null;
  const [label, kind, , verses] = names.nodes[i];
  // Easton's meaning of the name, for Bible names only (a Book of Mormon Lehi is not Judges' Lehi).
  const bible = at.volume === "ot" || at.volume === "nt" ? nameFacts(names, index, i).inBible : false;
  const meaning = bible ? (await lookupEaston(word.replace(/['’]s$/, "")).catch(() => []))[0]?.m : undefined;
  return { label, kind, verses: verses.length, path: nodePath(names, i), meaning };
}

/** Webster 1828 definition of a word tapped in the reader: a bottom sheet on phones, a side card on wide screens. */
export default function WordPanel({ word, at, onClose }: { word: string; at?: VerseAt; onClose: () => void }) {
  const { data, error, loading } = useAsync(() => lookup(word), [word]);
  const name = useAsync(() => (at ? nameIn(word, at).catch(() => null) : Promise.resolve(null)), [word, at?.volume, at?.book, at?.chapter, at?.verse]);
  const card = name.data;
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
        <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{card ? "Name · Webster 1828" : "Webster 1828"}</p>
        <button ref={closeRef} onClick={onClose} className="rounded-md px-2 py-1 text-sm text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="Close">
          ✕
        </button>
      </header>
      <div className="overflow-y-auto px-4 py-3">
        {card && (
          <Link to={card.path} className="mb-4 block rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 hover:border-amber-400 dark:border-amber-900/60 dark:bg-amber-950/30">
            <span className="flex items-center gap-2 font-display text-lg font-semibold">
              <NameSwatch kind={card.kind} /> {card.label}
            </span>
            <span className="block text-sm text-stone-600 dark:text-stone-400">
              {KIND_LABEL[card.kind]} · {card.verses.toLocaleString()} {card.verses === 1 ? "verse" : "verses"}
              {card.meaning && <> · “{card.meaning}” (Easton)</>}
            </span>
            <span className="mt-0.5 block text-sm font-medium text-amber-700 dark:text-amber-400">Family, verses and more →</span>
          </Link>
        )}
        {loading && <p className="text-stone-500">Looking up “{word}”…</p>}
        {error && <p className="text-red-700 dark:text-red-400">The dictionary couldn't be loaded.</p>}
        {data && data.entries.length === 0 && !card && (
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
