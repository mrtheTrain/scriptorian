import { Link } from "react-router";
import { ChevronRight } from "lucide-react";
import { loadVerseIndex, loadWord } from "../lib/stats";
import { tokenize } from "../lib/textstats";
import { useAsync } from "../lib/useAsync";

/**
 * From a definition to the word itself: how often the scriptures use it (and the open book, when there is
 * one), linking to its page with every verse and the words found with it. Nothing for words too common to
 * index, or that the scriptures never use.
 */
export default function WordUses({ word, volume, book }: { word: string; volume?: string; book?: string }) {
  const parts = tokenize(word);
  const w = parts.length === 1 ? parts[0] : ""; // "Beth-el" is indexed as its parts, which aren't the word
  const { data } = useAsync(async () => {
    const [info, index] = await Promise.all([w ? loadWord(w) : null, loadVerseIndex()]);
    if (!info) return null;
    const i = volume && book ? index.bookIndex(volume, book) : -1;
    return { uses: info.n, books: info.b.length, here: info.b.find(([b]) => b === i)?.[1], title: index.layout.books[i]?.t };
  }, [w, volume, book]);
  if (!data) return null;
  const times = `${data.uses.toLocaleString()} ${data.uses === 1 ? "time" : "times"}`;
  // "in Alma" is worth saying only when other books use the word too.
  const where = data.books === 1 ? "in one book" : `in ${data.books} books${data.here ? `, ${data.here.toLocaleString()} in ${data.title}` : ""}`;
  return (
    <Link
      to={`/word/${encodeURIComponent(w)}`}
      title="Every verse with this word, and the words found with it"
      className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 hover:border-amber-400 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <span className="min-w-0">
        “{w}” appears {times} {where}
      </span>
      <ChevronRight aria-hidden className="ml-auto size-4 shrink-0 text-amber-700 dark:text-amber-400" />
    </Link>
  );
}
