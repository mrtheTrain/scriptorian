import { useState } from "react";
import { Link } from "react-router";
import { isGrammar, isHebrew, loadLexEntry, STEPBIBLE, strongLabel, type Original } from "../lib/originals";
import { useAsync } from "../lib/useAsync";

/** A brief lexicon entry (STEPBible) for one Strong's number. */
export function LexEntryView({ strong, link = true }: { strong: string; link?: boolean }) {
  const { data, loading, error } = useAsync(() => loadLexEntry(strong), [strong]);
  if (loading) return <p className="text-sm text-stone-500">Looking up {strongLabel(strong)}…</p>;
  if (error || !data) return <p className="text-sm text-stone-500">No lexicon entry for {strongLabel(strong)}.</p>;
  return (
    <div className="text-sm">
      <p>
        <span lang={isHebrew(strong) ? "he" : "grc"} dir={isHebrew(strong) ? "rtl" : undefined} className="font-scripture text-lg">
          {data.w}
        </span>{" "}
        <span className="italic text-stone-600 dark:text-stone-400">{data.t}</span> · <span className="font-semibold">{data.g}</span>{" "}
        <span className="text-xs text-stone-500">{strongLabel(strong)}</span>
      </p>
      {data.m && <p className="mt-1 leading-relaxed text-stone-700 dark:text-stone-300">{data.m}</p>}
      {link && data.n ? (
        <Link to={`/root/${strong}`} className="mt-1 inline-block font-medium text-amber-700 hover:underline dark:text-amber-400">
          All {data.n.toLocaleString()} {data.n === 1 ? "verse" : "verses"} with this word →
        </Link>
      ) : null}
    </div>
  );
}

/** The Hebrew or Greek words of a verse in order; tap one for its lexicon entry. */
export default function OriginalWords({ words }: { words: Original[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const shown = words.map((w, i) => [w, i] as const).filter(([w]) => !isGrammar(w));
  if (!shown.length) return null;
  const hebrew = isHebrew(words[0][0]);
  return (
    <section aria-label={hebrew ? "Hebrew words" : "Greek words"} className="border-b border-stone-100 py-3 dark:border-stone-800">
      <h3 className="mb-2 font-sans text-sm font-semibold text-stone-600 dark:text-stone-400">{hebrew ? "Hebrew" : "Greek"} behind this verse</h3>
      <ol className="flex flex-wrap gap-1.5" dir={hebrew ? "rtl" : undefined}>
        {shown.map(([w, i]) => (
          <li key={i}>
            <button
              onClick={() => setOpen(open === i ? null : i)}
              aria-expanded={open === i}
              className={`flex flex-col items-center rounded-lg border px-2 py-1 text-center ${
                open === i ? "border-amber-400 bg-amber-50 dark:bg-amber-950/40" : "border-stone-200 hover:border-amber-300 dark:border-stone-700"
              }`}
            >
              <span lang={hebrew ? "he" : "grc"} className="font-scripture text-base">
                {w[1]}
              </span>
              <span dir="ltr" className="text-xs text-stone-600 dark:text-stone-400">
                {w[3]}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {open !== null && (
        <div className="mt-3 rounded-xl bg-stone-50 p-3 dark:bg-stone-900">
          <LexEntryView strong={words[open][0]} />
        </div>
      )}
      <p className="mt-2 text-xs text-stone-500">
        Tagged text and lexicon:{" "}
        <a href={STEPBIBLE.url} target="_blank" rel="noreferrer" className="underline">
          {STEPBIBLE.credit}
        </a>
        .
      </p>
    </section>
  );
}
