import { useState } from "react";
import { Link } from "react-router";
import { loadBookSummaries, loadSummaryIndex, verseRange, type ChapterSummary } from "../lib/summaries";
import { useAsync } from "../lib/useAsync";

const OPEN_KEY = "scriptorian.summaryOpen";
const NOTE = "Drafted with AI help and checked against the verses. The verses themselves tell it best.";

/** Each sentence, followed by a link to the verses it covers. */
function Sentences({ ch, link }: { ch: ChapterSummary; link: (verse: number) => string }) {
  return (
    <>
      {ch.s.map((x, i) => (
        <span key={i}>
          {i > 0 && " "}
          {x.text}{" "}
          <Link to={link(x.from)} className="whitespace-nowrap font-sans text-xs font-semibold text-amber-700 hover:underline dark:text-amber-400">
            ({verseRange(x)})
          </Link>
        </span>
      ))}
    </>
  );
}

/**
 * A chapter's summary in the reader, folded until the reader opens it. Whether it's open is
 * remembered, so a reader who likes summaries sees them on every chapter.
 */
export function ChapterSummaryBox({ volume, book, chapter, label }: { volume: string; book: string; chapter: number; label: string }) {
  const { data } = useAsync(() => loadBookSummaries(volume, book), [volume, book]);
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) === "1");
  const ch = data?.chapters.find((c) => c.n === chapter);
  if (!ch) return null;
  return (
    <details
      open={open}
      onToggle={(e) => {
        const now = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(now);
        localStorage.setItem(OPEN_KEY, now ? "1" : "0");
      }}
      className="mb-6 rounded-xl border border-amber-200/70 bg-amber-50/60 px-4 py-2.5 dark:border-amber-900/40 dark:bg-stone-900"
    >
      <summary className="cursor-pointer font-sans text-sm font-semibold text-amber-800 dark:text-amber-300">{label} summary</summary>
      <p className="mt-2 leading-relaxed text-stone-700 dark:text-stone-300">
        <Sentences ch={ch} link={(v) => `#v${v}`} />
      </p>
      <p className="mt-2 text-xs text-stone-500">{NOTE}</p>
    </details>
  );
}

/** A book's summary and, folded below it, every chapter's summary. */
export function BookSummaryBox({ volume, book, label }: { volume: string; book: string; label: string }) {
  const { data } = useAsync(() => loadBookSummaries(volume, book), [volume, book]);
  if (!data) return null;
  return (
    <section className="mb-8 space-y-3">
      <p className="max-w-2xl text-lg leading-relaxed text-stone-700 dark:text-stone-300">{data.summary.text}</p>
      <details className="rounded-xl border border-stone-200 bg-white/70 px-4 py-2.5 dark:border-stone-800 dark:bg-stone-900/70">
        <summary className="cursor-pointer font-sans text-sm font-semibold text-amber-800 dark:text-amber-300">{label} by {label.toLowerCase()}</summary>
        <ol className="mt-3 space-y-3">
          {data.chapters.map((ch) => (
            <li key={ch.n}>
              <Link to={`/${volume}/${book}/${ch.n}`} className="font-display font-semibold hover:underline">
                {label} {ch.n}
              </Link>
              <p className="leading-relaxed text-stone-700 dark:text-stone-300">
                <Sentences ch={ch} link={(v) => `/${volume}/${book}/${ch.n}#v${v}`} />
              </p>
            </li>
          ))}
        </ol>
      </details>
      <p className="text-xs text-stone-500">{NOTE}</p>
    </section>
  );
}

/** A volume's summary, folded under its name on the home page. */
export function VolumeSummary({ volume, title }: { volume: string; title: string }) {
  const { data } = useAsync(loadSummaryIndex, []);
  const text = data?.volumes[volume]?.text;
  if (!text) return null;
  return (
    <details className="mb-3 max-w-2xl">
      <summary className="cursor-pointer font-sans text-sm font-semibold text-amber-800 dark:text-amber-300">About the {title}</summary>
      <p className="mt-1.5 leading-relaxed text-stone-700 dark:text-stone-300">{text}</p>
    </details>
  );
}
