import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { Link, useLocation, useParams } from "react-router";
import { loadBook, loadLibrary } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";
import { Breadcrumbs, Loading, Problem } from "../ui";
import WordPanel from "../components/WordPanel";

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
  const close = useCallback(() => setPicked(null), []);

  useEffect(close, [volume, book, chapter, close]);

  const onTextClick = (e: MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-word]");
    if (el && !window.getSelection()?.toString()) setPicked({ word: el.dataset.word!, at: el.dataset.at! });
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
      <h1 className="mb-2 font-scripture text-3xl font-semibold">{heading}</h1>
      <p className="mb-6 text-sm text-stone-500">Tap a word for its meaning in Webster's 1828 dictionary.</p>
      <ol className="space-y-3 font-scripture text-lg leading-relaxed" onClick={onTextClick}>
        {ch.verses.map((text, i) => {
          const [pv, pi] = picked?.at.split(":").map(Number) ?? [];
          return (
            <li key={i} id={`v${i + 1}`} className="verse -mx-2 scroll-mt-20 px-2 py-0.5">
              <a href={`#v${i + 1}`} className="mr-1.5 align-super text-xs font-sans font-semibold text-amber-700 no-underline dark:text-amber-400">
                {i + 1}
              </a>
              <VerseText text={text} verse={i + 1} selected={pv === i + 1 ? pi : undefined} />
            </li>
          );
        })}
      </ol>
      {picked && <WordPanel word={picked.word} onClose={close} />}
      <nav className="mt-10 flex justify-between border-t border-stone-200 pt-4 text-sm dark:border-stone-800">
        {prev ? <Link to={`/${volume}/${book}/${prev.n}`} className="hover:underline">← {label} {prev.n}</Link> : <span />}
        {next ? <Link to={`/${volume}/${book}/${next.n}`} className="hover:underline">{label} {next.n} →</Link> : <span />}
      </nav>
    </article>
  );
}
