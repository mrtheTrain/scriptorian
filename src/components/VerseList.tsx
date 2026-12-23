import { Link } from "react-router";
import { loadBook } from "../lib/scriptures";
import { formatRef, refPath, type VerseIndex, type VerseRef } from "../lib/stats";
import { useAsync } from "../lib/useAsync";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Verse text with the given words highlighted (whole words, possessives included). */
export function Highlighted({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`\\b(${words.map(escape).join("|")})(?:['’]s)?\\b`, "gi");
  const parts: (string | { hit: string })[] = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    parts.push(text.slice(at, m.index), { hit: m[0] });
    at = m.index! + m[0].length;
  }
  parts.push(text.slice(at));
  return (
    <>
      {parts.map((p, i) =>
        typeof p === "string" ? p : (
          <mark key={i} className="rounded-sm bg-amber-200 px-0.5 text-inherit dark:bg-amber-800/70">
            {p.hit}
          </mark>
        ),
      )}
    </>
  );
}

/** Loads the text of the given verses (fetching only the books they are in). */
async function verseTexts(index: VerseIndex, ids: number[]) {
  const refs = ids.map((id) => index.ref(id));
  const books = new Map<string, Awaited<ReturnType<typeof loadBook>>>();
  await Promise.all(
    [...new Set(refs.map((r) => `${r.volume}/${r.book}`))].map(async (k) => {
      const [v, b] = k.split("/");
      books.set(k, await loadBook(v, b));
    }),
  );
  return refs.map((r, i) => ({ id: ids[i], ref: r, text: books.get(`${r.volume}/${r.book}`)!.chapters[r.chapter - 1].verses[r.verse - 1] }));
}

/** A list of verses with references, text and highlighted words. `extra` adds a note per verse, `below` anything under its text, `action` a button beside it. */
export default function VerseList({
  index,
  ids,
  highlight,
  extra,
  below,
  action,
}: {
  index: VerseIndex;
  ids: number[];
  highlight: (id: number, text: string) => string[];
  extra?: (id: number) => string | undefined;
  below?: (id: number) => React.ReactNode;
  action?: (ref: VerseRef) => React.ReactNode;
}) {
  const { data, error, loading } = useAsync(() => verseTexts(index, ids), [index, ids.join(",")]);
  if (loading) return <p className="py-4 text-stone-500">Loading verses…</p>;
  if (error || !data) return <p className="py-4 text-red-700 dark:text-red-400">These verses couldn't be loaded.</p>;
  return (
    <ol className="divide-y divide-stone-100 dark:divide-stone-800">
      {data.map(({ id, ref, text }) => (
        <li key={id} className="py-3">
          <div className="mb-0.5 flex items-baseline justify-between gap-2 text-sm">
            <Link to={refPath(ref)} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
              {formatRef(ref)}
            </Link>
            <span className="flex shrink-0 items-center gap-2">
              {extra?.(id) && <span className="text-xs text-stone-500">{extra(id)}</span>}
              {action?.(ref)}
            </span>
          </div>
          <p className="font-scripture leading-relaxed">
            <Highlighted text={text} words={highlight(id, text)} />
          </p>
          {below?.(id)}
        </li>
      ))}
    </ol>
  );
}
