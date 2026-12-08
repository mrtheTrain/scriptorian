import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { Link, useLocation, useParams } from "react-router";
import { loadBook, loadLibrary } from "../lib/scriptures";
import { setLastRead } from "../lib/daily";
import { useAsync } from "../lib/useAsync";
import { Breadcrumbs, Loading, Problem } from "../ui";
import WordPanel from "../components/WordPanel";
import VersePanel from "../components/VersePanel";
import AskPanel from "../components/AskPanel";
import { ChapterSummaryBox } from "../components/Summaries";
import { useAuth } from "../lib/auth";
import { useAskAccount } from "../lib/askAccount";
import { isAskConfigured } from "../lib/firebase";
import { recordChapter, useStudySettings } from "../lib/study";

/** A verse split into words (tappable) and the spaces and punctuation between them. */
function VerseText({ text, verse, selected }: { text: string; verse: number; selected?: number }) {
  const parts = text.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span
            key={i}
            data-word={part}
            data-at={`${verse}:${i}`}
            className={`cursor-pointer rounded-sm hover:bg-amber-100 dark:hover:bg-amber-900/40 ${selected === i ? "bg-amber-200 dark:bg-amber-800/60" : ""}`}
          >
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

export default function ChapterPage() {
  const { volume = "", book = "", chapter = "" } = useParams();
  const { hash } = useLocation();
  const n = Number(chapter);
  const lib = useAsync(loadLibrary, []);
  const { data, error, loading } = useAsync(() => loadBook(volume, book), [volume, book]);
  const vol = lib.data?.volumes.find((v) => v.id === volume);
  const ch = data?.chapters.find((c) => c.n === n);
  const [picked, setPicked] = useState<{ word: string; at: string } | null>(null);
  const [relatedTo, setRelatedTo] = useState<number | null>(null);
  /** The Ask panel: about the chapter (0) or one verse. */
  const [askAbout, setAskAbout] = useState<number | null>(null);
  const { user } = useAuth();
  const { settings } = useAskAccount(user?.uid);
  const canAsk = isAskConfigured && (!user || settings?.enabled === true);
  const study = useStudySettings(user?.uid);
  const close = useCallback(() => {
    setPicked(null);
    setRelatedTo(null);
    setAskAbout(null);
  }, []);

  useEffect(close, [volume, book, chapter, close]);

  // Add this chapter to the reader's study map (signed in, map not paused).
  useEffect(() => {
    if (user && study?.track && data && ch) void recordChapter(user.uid, volume, book, n);
  }, [user, study?.track, data, ch, volume, book, n]);

  // Remember this chapter for "Continue reading" on the home page.
  useEffect(() => {
    if (data && ch) setLastRead({ volume, book, chapter: n, title: data.chapters.length === 1 ? data.title : `${data.title} ${n}` });
  }, [data, ch, volume, book, n]);

  const onTextClick = (e: MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-word]");
    if (el && !window.getSelection()?.toString()) {
      setRelatedTo(null);
      setAskAbout(null);
      setPicked({ word: el.dataset.word!, at: el.dataset.at! });
    }
  };
  const openAsk = (verse: number) => {
    setPicked(null);
    setRelatedTo(null);
    setAskAbout(verse);
  };
  const openRelated = (verse: number) => {
    setPicked(null);
    setAskAbout(null);
    setRelatedTo(verse);
    history.replaceState(null, "", `#v${verse}`);
  };

  // Jump to a linked verse (#v7) once the text is on the page, otherwise start at the top.
  useEffect(() => {
    if (!ch) return;
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (target) target.scrollIntoView({ block: "center" });
    else window.scrollTo(0, 0);
  }, [ch, hash]);

  if (loading) return <Loading />;
  if (error || !data || !ch) return <Problem>That chapter wasn't found.</Problem>;

  const label = vol?.chapterLabel ?? "Chapter";
  const heading = data.chapters.length === 1 ? data.title : `${data.title} ${n}`;
  const prev = data.chapters.find((c) => c.n === n - 1);
  const next = data.chapters.find((c) => c.n === n + 1);

  return (
    <article>
      <Breadcrumbs
        items={[
          { label: vol?.title ?? volume, to: "/" },
          { label: data.title, to: `/${volume}/${book}` },
          { label: `${label} ${n}` },
        ]}
      />
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-3xl font-semibold">{heading}</h1>
        <div className="flex items-baseline gap-4 text-sm font-medium">
          {canAsk && (
            <button onClick={() => openAsk(0)} className="text-amber-700 hover:underline dark:text-amber-400">
              Ask about this {label.toLowerCase()}
            </button>
          )}
          <Link to={`/explore/${volume}/${book}/${n}`} className="text-amber-700 hover:underline dark:text-amber-400">
            Word cloud
          </Link>
        </div>
      </div>
      <p className="mb-4 text-sm text-stone-500">Tap a word for its 1828 meaning, or a verse number for related verses.</p>
      <ChapterSummaryBox volume={volume} book={book} chapter={n} label={label} />
      <ol className="space-y-3 font-scripture text-lg leading-relaxed" onClick={onTextClick}>
        {ch.verses.map((text, i) => {
          const [pv, pi] = picked?.at.split(":").map(Number) ?? [];
          return (
            <li key={i} id={`v${i + 1}`} className="verse -mx-2 scroll-mt-20 px-2 py-0.5">
              <button
                onClick={(e) => (e.stopPropagation(), openRelated(i + 1))}
                aria-label={`Verses related to verse ${i + 1}`}
                className={`mr-1.5 rounded align-super font-sans text-xs font-semibold text-amber-700 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40 ${relatedTo === i + 1 ? "bg-amber-200 dark:bg-amber-800/60" : ""}`}
              >
                {i + 1}
              </button>
              <VerseText text={text} verse={i + 1} selected={pv === i + 1 ? pi : undefined} />
            </li>
          );
        })}
      </ol>
      {picked && <WordPanel word={picked.word} at={{ volume, book, chapter: n, verse: Number(picked.at.split(":")[0]) }} onClose={close} />}
      {relatedTo && (
        <VersePanel volume={volume} book={book} chapter={n} verse={relatedTo} text={ch.verses[relatedTo - 1]} title={data.chapters.length === 1 ? `${data.title} 1` : heading} onClose={close} onAsk={canAsk ? () => openAsk(relatedTo) : undefined} />
      )}
      {askAbout !== null && (
        <AskPanel scope={{ volume, book, chapter: n, verse: askAbout || undefined, heading: data.chapters.length === 1 ? `${data.title} 1` : heading }} onClose={close} />
      )}
      <nav className="mt-10 flex justify-between border-t border-stone-200 pt-4 text-sm dark:border-stone-800">
        {prev ? <Link to={`/${volume}/${book}/${prev.n}`} className="hover:underline">← {label} {prev.n}</Link> : <span />}
        {next ? <Link to={`/${volume}/${book}/${next.n}`} className="hover:underline">{label} {next.n} →</Link> : <span />}
      </nav>
    </article>
  );
}
