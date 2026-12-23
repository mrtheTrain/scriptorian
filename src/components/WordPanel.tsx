import { useEffect, type MouseEvent } from "react";
import { Link } from "react-router";
import { MessageCircleQuestion } from "lucide-react";
import { lookup, SOURCE } from "../lib/dictionary";
import { useAsync } from "../lib/useAsync";
import DictionaryEntry from "./DictionaryEntry";
import { useAuth } from "../lib/auth";
import { recordLookup, useStudySettings } from "../lib/study";
import { loadNames, type NameKind } from "../lib/insights";
import { loadVerseIndex } from "../lib/stats";
import { type Around, KIND_LABEL, nameAtVerse, nameFacts, nodePath } from "../lib/names";
import { lookupEaston } from "../lib/easton";
import NameSwatch from "./NameSwatch";
import Sheet from "./Sheet";
import WordUses from "./WordUses";
import { LexEntryView } from "./OriginalWords";
import { loadOriginals, originalsFor, STEPBIBLE } from "../lib/originals";
import { nameItem, verseItem, wordItem } from "../lib/notebook";
import { ConnectButton, GatheredBar } from "./notebook/Gathering";

/** Where a word stands; `around` is the rest of its verse, which tells "Joseph Smith" from "Joseph Coe". */
export type VerseAt = { volume: string; book: string; chapter: number; verse: number; around?: Around };
type NameCard = { label: string; kind: NameKind; verses: number; path: string; meaning?: string };

/** The person, place or people a capitalized word names in this verse, if it is one. */
async function nameIn(word: string, at: VerseAt): Promise<NameCard | null> {
  if (!/^[A-Z]/.test(word)) return null;
  const [names, index] = await Promise.all([loadNames(), loadVerseIndex()]);
  const i = nameAtVerse(names, word, index.id(at.volume, at.book, at.chapter, at.verse), at.around);
  if (i === null) return null;
  const [label, kind, , verses] = names.nodes[i];
  // Easton's meaning of the name, for Bible names only (a Book of Mormon Lehi is not Judges' Lehi).
  const bible = at.volume === "ot" || at.volume === "nt" ? nameFacts(names, index, i).inBible : false;
  const meaning = bible ? (await lookupEaston(word.replace(/['’]s$/, "")).catch(() => []))[0]?.m : undefined;
  return { label, kind, verses: verses.length, path: nodePath(names, i), meaning };
}

/** Webster 1828 definition of a word tapped in the reader: a bottom sheet on phones, a side card on wide screens. */
export default function WordPanel({ word, at, onConnect, onAsk, onClose, onClickCapture }: { word: string; at?: VerseAt; /** Opens the connection being gathered. */ onConnect: () => void; /** Opens the companion for this verse with a question ready to send. */ onAsk?: (question: string) => void; onClose: () => void; onClickCapture?: (e: MouseEvent) => void }) {
  const { data, error, loading } = useAsync(() => lookup(word), [word]);
  const name = useAsync(() => (at ? nameIn(word, at).catch(() => null) : Promise.resolve(null)), [word, at?.volume, at?.book, at?.chapter, at?.verse, at?.around?.before]);
  const card = name.data;
  const roots = useAsync(
    () => (at ? loadOriginals(at.volume, at.book, at.chapter, at.verse).then((w) => originalsFor(word, w)).catch(() => []) : Promise.resolve([])),
    [word, at?.volume, at?.book, at?.chapter, at?.verse],
  );
  const { user } = useAuth();
  const study = useStudySettings(user?.uid);

  // Add the word to the reader's study map (signed in, map not paused).
  useEffect(() => {
    if (user && study?.track) void recordLookup(user.uid, word);
  }, [user, study?.track, word]);

  return (
    <Sheet
      label={`Webster 1828: ${word}`}
      title={card ? "Name · Webster 1828" : "Webster 1828"}
      onClose={onClose}
      onClickCapture={onClickCapture}
      width="lg:w-[28rem]"
      footer={
      <>
      <GatheredBar onFinish={onConnect} />
      <div className="flex items-center justify-between gap-3 text-xs text-stone-500">
        <span>
          {SOURCE.author}, {SOURCE.year}. Text from a scan; may contain errors.
        </span>
        {data && data.entries.length > 0 && (
          <Link to={`/dictionary/${encodeURIComponent(data.key)}`} className="shrink-0 font-medium text-amber-700 hover:underline dark:text-amber-400">
            Open
          </Link>
        )}
      </div>
      </>
      }
    >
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
        <WordUses word={word} volume={at?.volume} book={at?.book} />
        {/* The name when the word is one (once that is known), with the verse it stands in. */}
        {!name.loading && (
          <div className="mb-4 flex flex-wrap gap-2 empty:hidden">
            <ConnectButton item={card ? nameItem(card.path) : wordItem(word)} along={at && verseItem(at.volume, at.book, at.chapter, at.verse)} name={`“${card?.label ?? word}”${at ? " and this verse" : ""}`} />
            {onAsk && (
              <button
                onClick={() => onAsk(card ? `Who ${card.kind === "people" ? "are" : "is"} ${card.label}, and why does this verse speak of ${card.kind === "people" ? "them" : "this name"}?` : `What does “${word}” mean in this verse?`)}
                aria-label={`Ask about “${card?.label ?? word}” in this verse`}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-stone-300 px-2.5 py-1 text-xs font-semibold hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800"
              >
                <MessageCircleQuestion aria-hidden className="size-3.5 text-amber-700 dark:text-amber-400" /> Ask
              </button>
            )}
          </div>
        )}
        {roots.data && roots.data.length > 0 && (
          <section aria-label="Original language" className="mb-4 space-y-3 rounded-xl border border-stone-200 px-3 py-2.5 dark:border-stone-700">
            <h3 className="font-sans text-xs font-semibold tracking-wide text-stone-500 uppercase">Translates, in this verse</h3>
            {roots.data.map((o) => (
              <LexEntryView key={o[0]} strong={o[0]} />
            ))}
            <p className="text-xs text-stone-500">Matched on STEPBible's English glosses; {STEPBIBLE.credit}.</p>
          </section>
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
    </Sheet>
  );
}
