import { useState, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { ChevronRight } from "lucide-react";
import { loadChapterInsights, type ChapterName } from "../lib/chapterInsights";
import { KIND_LABEL, namePath } from "../lib/names";
import { formatRange, loadVerseIndex, refPath, type VerseIndex } from "../lib/stats";
import { SOURCE } from "../lib/dictionary";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "../lib/auth";
import { itemLabel, parseItem, parseRef, useNotebook, type Notebook } from "../lib/notebook";
import NameSwatch from "./NameSwatch";
import Sheet from "./Sheet";

const link = "font-medium text-amber-700 hover:underline dark:text-amber-400";
/** The verse numbers down the side of a list; wider where they can be ranges. */
const margin = "shrink-0 pt-0.5 text-right text-sm tabular-nums";

/** One kind of insight: its first few items, and the rest when asked for. */
function Section<T>({ title, items, first, note, children }: { title: string; items: T[] | undefined; first: number; note?: ReactNode; children: (shown: T[]) => ReactNode }) {
  const [all, setAll] = useState(false);
  if (!items?.length) return null;
  const more = items.length > first + 1; // never a button for a single item
  return (
    <section aria-label={title} className="border-b border-stone-100 py-3.5 last:border-0 dark:border-stone-800">
      <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{title}</h3>
      {note && <p className="mt-0.5 text-xs text-stone-500">{note}</p>}
      <div className="mt-2">{children(more && !all ? items.slice(0, first) : items)}</div>
      {more && (
        <button onClick={() => setAll(!all)} aria-expanded={all} className={`mt-2 text-sm ${link}`}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}

/** A link to a verse of this chapter. `data-verse` lets the reader go there without closing a side card. */
const Verse = ({ from, to = from }: { from: number; to?: number }) => (
  <Link to={`#v${from}`} data-verse={from} aria-label={to > from ? `Verses ${from} to ${to}` : `Verse ${from}`} className={`whitespace-nowrap ${link}`}>
    {to > from ? `${from}–${to}` : from}
  </Link>
);

function Names({ names }: { names: ChapterName[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {names.map(([label, kind, n, volume]) => (
        <li key={`${label} ${volume}`}>
          <Link
            to={namePath(label, volume)}
            className="flex items-center gap-1.5 rounded-full border border-stone-200 px-2.5 py-1 text-sm hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-amber-950/40"
          >
            <NameSwatch kind={kind} />
            <span className="sr-only">{KIND_LABEL[kind]}: </span>
            {label}
            {n > 1 && <span className="text-xs text-stone-500" title={`In ${n} verses here`}>{n}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

type Own = { id: string; verse: number; end: number; text: string; with?: string };
/** The reader's notes on this chapter, and the connections its verses are in, in verse order. */
function ownWork(notebook: Notebook | null, volume: string, book: string, chapter: number, index?: VerseIndex): Own[] {
  if (!notebook) return [];
  const here = (p: { volume: string; book: string; chapter: number }) => p.volume === volume && p.book === book && p.chapter === chapter;
  const notes = notebook.notes.map((n) => ({ n, p: parseRef(n.ref, n.endRef) })).filter(({ p }) => here(p)).map(({ n, p }) => ({ id: n.id, verse: p.verse, end: p.end, text: n.text }));
  const connections = notebook.connections.flatMap((c) => {
    const at = c.items.findIndex((i) => {
      const x = parseItem(i);
      return x?.kind === "verse" && here(x);
    });
    const p = parseItem(c.items[at] ?? "");
    return p?.kind === "verse" ? [{ id: c.id, verse: p.verse, end: p.end, text: c.text, with: c.items.filter((_, k) => k !== at).map((i) => itemLabel(i, index)).join(", ") }] : [];
  });
  return [...notes, ...connections].sort((a, b) => a.verse - b.verse);
}

/** Where else a passage is found: each other book's verses, linked. */
function Elsewhere({ ranges, index }: { ranges: [number, number][]; index: VerseIndex }) {
  return (
    <>
      {ranges.map(([a, b], i) => (
        <span key={a}>
          {i > 0 && ", "}
          <Link to={refPath(index.ref(a))} className={link}>
            {formatRange(index, a, b)}
          </Link>
        </span>
      ))}
    </>
  );
}

/**
 * "In this chapter": what the insights know about the chapter being read (public/chapters/, built by
 * scripts/build-chapters.mjs), each with a way to the verse and on to the insight it comes from.
 */
export default function ChapterPanel({
  volume,
  book,
  bookTitle,
  chapter,
  heading,
  label,
  onWord,
  onNotes,
  onClose,
  onClickCapture,
}: {
  volume: string;
  book: string;
  bookTitle: string;
  chapter: number;
  /** "Alma 32". */
  heading: string;
  /** "chapter", "section" or "psalm". */
  label: string;
  /** Opens the 1828 definition of a word where it stands in a verse. */
  onWord: (verse: number, word: string) => void;
  /** Opens the reader's own notes on a verse. */
  onNotes: (verse: number) => void;
  onClose: () => void;
  onClickCapture?: (e: MouseEvent) => void;
}) {
  const { data, error, loading } = useAsync(async () => {
    const [chapters, index] = await Promise.all([loadChapterInsights(volume, book), loadVerseIndex()]);
    return { here: chapters[chapter - 1] ?? {}, index };
  }, [volume, book, chapter]);
  const here = data?.here;
  const { user } = useAuth();
  const own = ownWork(useNotebook(user?.uid), volume, book, chapter, data?.index);
  const empty = here && Object.keys(here).length === 0;
  const mirrors = here ? [...(here.mirrored ? [here.mirrored] : []), ...(here.mirrors ?? [])] : [];
  const scope = `${volume}/${book}`;

  return (
    <Sheet
      label={`In this ${label}: ${heading}`}
      title={`In ${heading}`}
      onClose={onClose}
      onClickCapture={onClickCapture}
      bodyClassName="px-4 py-1"
      footer={<p className="text-xs text-stone-500">Found by counting and comparing words: a starting place for your own study.</p>}
    >
      {loading && <p className="py-3 text-stone-500">Gathering what's here…</p>}
      {error && <p className="py-3 text-red-700 dark:text-red-400">This couldn't be loaded. Please try again.</p>}
      {empty && <p className="pt-3.5 text-stone-600 dark:text-stone-400">No names, questions or shared passages were found in this {label}. Its words may still have something to show you:</p>}
      {data && here && (
        // Another chapter starts folded again.
        <div key={`${scope}/${chapter}`}>
          <Section title="In your notebook" items={own} first={4}>
            {(list) => (
              <ul className="space-y-2">
                {list.map((o) => (
                  <li key={o.id} className="flex gap-2.5">
                    <span className={`${margin} w-12`}><Verse from={o.verse} to={o.end} /></span>
                    <button onClick={() => onNotes(o.verse)} className="min-w-0 text-left hover:underline">
                      {o.with && <span className="block text-sm font-medium text-amber-700 dark:text-amber-400">Connected with {o.with}</span>}
                      {o.text && <span className="line-clamp-2 break-words">{o.text}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="People and places" items={here.names} first={10}>
            {(names) => <Names names={names} />}
          </Section>

          <Section title="Questions asked" items={here.questions} first={4}>
            {(questions) => (
              <ul className="space-y-2">
                {questions.map(([verse, text], i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className={`${margin} w-6`}><Verse from={verse} /></span>
                    <span className="font-scripture leading-relaxed">{text}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Shared with other books" items={here.shared} first={4} note="Wording that stands almost word for word in another book.">
            {(shared) => (
              <ul className="space-y-2.5">
                {shared.map(([from, to, opening, ranges], i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className={`${margin} w-12`}><Verse from={from} to={to} /></span>
                    <span>
                      <span className="block font-scripture leading-relaxed">“{opening}…”</span>
                      <span className="block text-sm text-stone-600 dark:text-stone-400">Also in <Elsewhere ranges={ranges} index={data.index} /></span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Mirrored wording" items={mirrors} first={4} note="Words given in one order, then in reverse. Candidates to weigh, not claims.">
            {(rows) => (
              <ul className="space-y-1.5">
                {rows.map((row, i) =>
                  typeof row[2] === "number" ? (
                    <li key={i}>
                      Verses <Verse from={row[1]} to={row[2]} /> mirror each other in {row[0]} levels.{" "}
                      <Link to={`/insights/chiasmus?tab=map&ch=${scope}/${chapter}`} className={link}>
                        See the map
                      </Link>
                    </li>
                  ) : (
                    <li key={i} className="flex gap-2.5">
                      <span className={`${margin} w-12`}><Verse from={row[0]} to={row[0] + row[1] - 1} /></span>
                      <span className="font-scripture">{row[2].join(" · ")} <span aria-label="then" className="font-sans text-stone-400">↔</span> {[...row[2]].reverse().join(" · ")}</span>
                    </li>
                  ),
                )}
              </ul>
            )}
          </Section>

          <Section
            title="In Webster's 1828 dictionary"
            items={here.webster}
            first={5}
            note={`Words he defines by pointing to this ${label}. He seldom gives the verse, so it is matched by its words.`}
          >
            {(words) => (
              <ul className="space-y-2.5">
                {words.map(([key, pos, sense, verses, surface], i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className={`${margin} w-6`}><Verse from={verses[0]} /></span>
                    <span>
                      <button onClick={() => onWord(verses[0], surface ?? key)} className={`font-display font-semibold ${link}`}>
                        {key}
                      </button>{" "}
                      {pos && <span className="text-sm text-stone-500 italic">{pos}</span>}
                      <span className="block text-[0.95rem] leading-relaxed text-stone-700 dark:text-stone-300">{sense}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <nav aria-label="Look further" className="py-3.5">
            <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Look further</h3>
            <ul className="mt-1">
              {[
                { to: `/explore/${scope}/${chapter}`, label: `Word cloud of this ${label}` },
                { to: `/insights/chiasmus?tab=map&ch=${scope}/${chapter}`, label: `Mirror map of this ${label}` },
                { to: `/insights/theme-trail?book=${scope}`, label: `Themes across ${bookTitle}` },
                { to: `/insights/quotations?book=${scope}`, label: `Passages ${bookTitle} shares` },
              ].map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className={`flex min-h-9 items-center justify-between gap-2 text-sm ${link}`}>
                    {l.label}
                    <ChevronRight aria-hidden className="size-4 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
            {here.webster && <p className="mt-3 text-xs text-stone-500">Definitions: {SOURCE.author}, {SOURCE.year}. Text from a scan; may contain errors.</p>}
          </nav>
        </div>
      )}
    </Sheet>
  );
}
