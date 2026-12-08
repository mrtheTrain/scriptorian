import { useState } from "react";
import { EASTON, type EastonEntry } from "../lib/easton";
import { loadLibrary } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";
import { Linked } from "./DictionaryEntry";

/**
 * Easton's article on a Bible name, quoted as printed and clearly attributed: it is a 19th-century
 * Protestant reference work, not the app's own voice. Long articles open folded.
 */
export default function EastonArticle({ entries, compact = false }: { entries: EastonEntry[]; compact?: boolean }) {
  const { data: library } = useAsync(loadLibrary, []);
  const [open, setOpen] = useState(!compact);
  const paras = entries.flatMap((e) => e.p);
  const long = paras.join(" ").length > 900;
  const shown = open || !long ? paras : paras.slice(0, 1);
  return (
    <section className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4 dark:border-stone-800 dark:bg-stone-900/50">
      <h2 className="mb-1 font-display text-lg font-semibold">From Easton's Bible Dictionary</h2>
      <p className="mb-3 text-xs text-stone-500">
        {EASTON.author}, <cite>{EASTON.title}</cite> ({EASTON.year}). Quoted as printed, from a scan; may contain errors. Easton wrote as a Protestant scholar of his day, and his views are his own.
      </p>
      {entries[0]?.m && (
        <p className="mb-2 text-sm">
          <span className="text-stone-500">Meaning of the name, by Easton: </span>
          <span className="italic">“{entries[0].m}”</span>
        </p>
      )}
      <div className="space-y-2 font-scripture text-[0.95rem] leading-relaxed">
        {shown.map((p, i) => (
          <p key={i}>
            <Linked text={p} library={library} />
          </p>
        ))}
      </div>
      {long && (
        <button onClick={() => setOpen(!open)} className="mt-2 text-sm font-medium text-amber-700 hover:underline dark:text-amber-400">
          {open ? "Show less" : `Read the whole article (${paras.length} paragraphs)`}
        </button>
      )}
      <p className="mt-3 text-xs text-stone-500">
        <a href={EASTON.scan} target="_blank" rel="noreferrer" className="underline hover:text-stone-700 dark:hover:text-stone-300">
          The scan
        </a>{" "}
        (Library of Congress, public domain).
      </p>
    </section>
  );
}
