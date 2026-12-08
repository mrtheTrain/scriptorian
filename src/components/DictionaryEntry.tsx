import type { ReactNode } from "react";
import { Link } from "react-router";
import type { DictEntry } from "../lib/dictionary";
import { findCitations } from "../lib/citations";
import { loadLibrary, type Library } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";

/** Paragraph text with Webster's (or Easton's) scripture citations turned into links to the reader. */
export function Linked({ text, library }: { text: string; library?: Library }) {
  const chapters = (volume: string, book: string) =>
    library?.volumes.find((v) => v.id === volume)?.books.find((b) => b.id === book)?.chapters ?? (library ? 0 : undefined);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const c of findCitations(text, library ? chapters : undefined)) {
    if (c.start > at) parts.push(text.slice(at, c.start));
    parts.push(
      <Link
        key={c.start}
        to={`/${c.volume}/${c.book}/${c.chapter}${c.verse ? `#v${c.verse}` : ""}`}
        className="text-amber-700 underline decoration-amber-300 underline-offset-2 hover:decoration-amber-600 dark:text-amber-400 dark:decoration-amber-700"
      >
        {c.text}
      </Link>,
    );
    at = c.end;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

export default function DictionaryEntry({ entry }: { entry: DictEntry }) {
  const { data: library } = useAsync(loadLibrary, []);
  const [first, ...rest] = entry.p;
  const etymology = first?.startsWith("[") ? first : null;
  const body = etymology ? rest : entry.p;

  return (
    <article className="space-y-2">
      <h3 className="font-scripture text-xl">
        <span className="font-semibold tracking-wide">{entry.h}</span>
        {entry.pos && <span className="ml-2 text-base italic text-stone-500">{entry.pos}</span>}
      </h3>
      {etymology && (
        <details className="text-sm text-stone-500">
          <summary className="cursor-pointer select-none hover:text-stone-700 dark:hover:text-stone-300">Etymology</summary>
          <p className="mt-1">{etymology}</p>
          <p className="mt-1 text-xs italic">Words in Greek, Hebrew and other scripts did not survive the scan's text recognition.</p>
        </details>
      )}
      {body.map((p, i) => {
        const sense = /^\d{1,2}\.\s/.test(p);
        return (
          <p key={i} className={sense || i === 0 ? "leading-relaxed" : "border-l-2 border-stone-200 pl-3 font-scripture italic leading-relaxed text-stone-600 dark:border-stone-700 dark:text-stone-400"}>
            <Linked text={p} library={library} />
          </p>
        );
      })}
    </article>
  );
}
