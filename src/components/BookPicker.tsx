import { useState, type MouseEvent } from "react";
import { Link } from "react-router";
import { ChevronLeft } from "lucide-react";
import { loadLibrary, type Library } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";
import Sheet from "./Sheet";

export const VOLUME_SHORT: Record<string, string> = { ot: "OT", nt: "NT", bofm: "BoM", dc: "D&C", pgp: "PGP" };

/** Where a book's link goes: straight to the text when it has one chapter. */
const bookPath = (volume: string, book: string, chapters: number) => (chapters === 1 ? `/${volume}/${book}/1` : `/${volume}/${book}`);

/**
 * Volume → book → chapter, in one sheet. Opens on the book you're reading (its chapters), or on a
 * volume's books. Following a link closes the sheet with the page change.
 */
export default function BookPicker({
  volume,
  book,
  chapter,
  onClose,
  onClickCapture,
}: {
  volume: string;
  book?: string;
  /** The chapter being read, marked in the grid. */
  chapter?: number;
  onClose: () => void;
  onClickCapture?: (e: MouseEvent) => void;
}) {
  const lib = useAsync(loadLibrary, []);
  const [vol, setVol] = useState(volume);
  const [bk, setBk] = useState<string | undefined>(book);
  return (
    <Sheet label="Choose a book and chapter" title="Go to" onClose={onClose} onClickCapture={onClickCapture} tall bodyClassName="px-4 pb-4">
      {lib.data && <PickerBody lib={lib.data} vol={vol} setVol={(v) => (setVol(v), setBk(undefined))} bk={bk} setBk={setBk} here={{ volume, book, chapter }} />}
    </Sheet>
  );
}

function PickerBody({
  lib,
  vol,
  setVol,
  bk,
  setBk,
  here,
}: {
  lib: Library;
  vol: string;
  setVol: (v: string) => void;
  bk?: string;
  setBk: (b: string | undefined) => void;
  here: { volume: string; book?: string; chapter?: number };
}) {
  const volume = lib.volumes.find((v) => v.id === vol) ?? lib.volumes[0];
  // D&C is one book of sections: show its sections straight away.
  const book = volume.books.length === 1 ? volume.books[0] : volume.books.find((b) => b.id === bk);
  const label = volume.chapterLabel;
  return (
    <>
      <div role="tablist" aria-label="Volume" className="no-scrollbar sticky top-0 z-10 -mx-4 mb-3 flex gap-1 overflow-x-auto bg-white px-4 py-2.5 dark:bg-stone-900">
        {lib.volumes.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={v.id === volume.id}
            title={v.title}
            onClick={() => setVol(v.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${
              v.id === volume.id ? "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100" : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
            }`}
          >
            <span aria-hidden className="inline-block size-2 rounded-full" style={{ background: `var(--vol-${v.id})` }} />
            {VOLUME_SHORT[v.id] ?? v.title}
          </button>
        ))}
      </div>
      {book ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-2">
            {volume.books.length > 1 ? (
              <button onClick={() => setBk(undefined)} className="-ml-2 flex items-center gap-0.5 rounded-full px-2 py-1 text-sm font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-stone-800">
                <ChevronLeft aria-hidden className="size-4" /> {volume.title}
              </button>
            ) : (
              <span className="font-semibold text-stone-500">{volume.title}</span>
            )}
            {book.chapters > 1 && (
              <Link to={`/${volume.id}/${book.id}`} className="text-sm font-medium text-amber-700 hover:underline dark:text-amber-400">
                About this book
              </Link>
            )}
          </div>
          <h2 className="mb-3 font-display text-2xl font-semibold">{book.title}</h2>
          <ul className="grid grid-cols-6 gap-2 sm:grid-cols-8" aria-label={`${label}s`}>
            {Array.from({ length: book.chapters }, (_, i) => i + 1).map((n) => {
              const current = here.volume === volume.id && here.book === book.id && here.chapter === n;
              return (
                <li key={n}>
                  <Link
                    to={`/${volume.id}/${book.id}/${n}`}
                    aria-current={current ? "page" : undefined}
                    aria-label={`${book.title} ${n}`}
                    className={`grid h-11 place-items-center rounded-xl border text-sm font-medium tabular-nums ${
                      current
                        ? "border-amber-500 bg-amber-500 text-white dark:text-stone-950"
                        : "border-stone-200 bg-stone-50 hover:border-amber-400 hover:bg-amber-50 dark:border-stone-800 dark:bg-stone-950 dark:hover:border-amber-600"
                    }`}
                  >
                    {n}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {volume.books.map((b) => {
            const current = here.volume === volume.id && here.book === b.id;
            const cls = `flex h-full min-h-11 w-full items-center rounded-xl border px-3.5 py-2 text-left text-sm font-medium ${
              current ? "border-amber-400 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40" : "border-stone-200 bg-stone-50 hover:border-amber-300 hover:bg-amber-50 dark:border-stone-800 dark:bg-stone-950 dark:hover:border-amber-700"
            }`;
            return (
              <li key={b.id}>
                {b.chapters === 1 ? (
                  <Link to={bookPath(volume.id, b.id, 1)} className={cls}>
                    {b.title}
                  </Link>
                ) : (
                  <button onClick={() => setBk(b.id)} className={cls}>
                    {b.title}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
