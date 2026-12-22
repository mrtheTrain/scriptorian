import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Music } from "lucide-react";
import VerseList from "../components/VerseList";
import { filterHymns, loadHymn, loadHymnIndex, type Hymn, type HymnBook, type HymnIndex } from "../lib/hymns";
import { loadVerseIndex, formatRef, refPath, type VerseIndex } from "../lib/stats";
import { isContentWord, tokenize } from "../lib/textstats";
import { useAsync } from "../lib/useAsync";
import { Breadcrumbs, PageTitle, Problem } from "../ui";

const SHOWN = 120;

/** /hymns (the list) and /hymns/:id (one hymn with the verses it draws on). */
export default function HymnsPage() {
  const { id } = useParams();
  const index = useAsync(loadHymnIndex, []);
  if (index.loading) return <p className="text-stone-500">Loading hymns…</p>;
  if (index.error || !index.data) return <Problem>The hymns couldn't be loaded. Check your connection and try again.</Problem>;
  return id ? <HymnView id={id} index={index.data} /> : <HymnList index={index.data} />;
}

function HymnList({ index }: { index: HymnIndex }) {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const book = index.books.some((b) => b.id === params.get("book")) ? params.get("book")! : undefined;
  const rows = useMemo(() => filterHymns(index.hymns, q, book), [index, q, book]);
  const setBook = (b?: string) => {
    const next = new URLSearchParams(params);
    if (b) next.set("book", b);
    else next.delete("book");
    setParams(next, { replace: true });
  };
  return (
    <div>
      <PageTitle>Hymns</PageTitle>
      <h1 className="font-display text-3xl font-semibold">Hymns</h1>
      <p className="mt-2 text-stone-700 dark:text-stone-300">
        Hymns from old hymnals now in the public domain, each with the verses it quotes or draws on. Open a hymn to read it beside the
        scriptures.
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
        <Link to="/insights/hymns" className="text-amber-700 hover:underline dark:text-amber-400">
          Scripture in the hymns →
        </Link>
        <Link to="/insights/hymn-words" className="text-amber-700 hover:underline dark:text-amber-400">
          Words of the hymns →
        </Link>
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Hymnal">
        <Chip active={!book} onClick={() => setBook()}>
          All ({index.hymns.length})
        </Chip>
        {index.books.map((b) => (
          <Chip key={b.id} active={book === b.id} onClick={() => setBook(b.id)}>
            {b.title} ({index.hymns.filter((h) => h[2] === b.id).length})
          </Chip>
        ))}
      </div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find a hymn by its words, author or number"
        aria-label="Find a hymn"
        className="mt-3 w-full rounded-md border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900"
      />
      {rows.length === 0 && <p className="mt-4 text-stone-600 dark:text-stone-400">No hymn matches “{q}”.</p>}
      <ol className="mt-3 divide-y divide-stone-100 dark:divide-stone-800">
        {rows.slice(0, SHOWN).map(([id, title, b, n, author, other]) => (
          <li key={id}>
            <Link to={`/hymns/${id}`} className="flex items-baseline gap-3 py-2.5 hover:bg-stone-100/60 dark:hover:bg-stone-900">
              <span className="w-10 shrink-0 text-right text-sm text-stone-500 tabular-nums">{n}</span>
              <span className="min-w-0">
                <span className="font-medium">{title}</span>
                {other && <span className="text-stone-500"> · {other}</span>}
                <span className="block text-xs text-stone-500">
                  {index.books.find((x) => x.id === b)?.title}
                  {author && ` · ${author}`}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {rows.length > SHOWN && <p className="mt-2 text-sm text-stone-500">Showing {SHOWN} of {rows.length}. Search to narrow the list.</p>}
      <Sources books={index.books} />
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3 py-1 text-sm font-medium ${active ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100" : "bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300"}`}
    >
      {children}
    </button>
  );
}

function HymnView({ id, index }: { id: string; index: HymnIndex }) {
  const data = useAsync(async () => {
    const [hymn, verses] = await Promise.all([loadHymn(id), loadVerseIndex()]);
    return hymn ? { hymn, verses } : null;
  }, [id]);
  if (data.loading) return <p className="text-stone-500">Loading the hymn…</p>;
  if (data.error) return <Problem>This hymn couldn't be loaded. Check your connection and try again.</Problem>;
  if (!data.data)
    return (
      <Problem>
        There's no hymn here. <Link to="/hymns" className="underline">See all hymns</Link>.
      </Problem>
    );
  const { hymn, verses } = data.data;
  const book = index.books.find((b) => b.id === hymn.b)!;
  return <HymnText hymn={hymn} book={book} verses={verses} />;
}

function HymnText({ hymn, book, verses }: { hymn: Hymn; book: HymnBook; verses: VerseIndex }) {
  // Verses each stanza quotes or echoes, quotations first.
  const byStanza = hymn.s.map((_, si) => [...hymn.q.filter((q) => q[1] === si).map((q) => q[0]), ...hymn.al.filter((a) => a[1] === si).map((a) => a[0])]);
  const quoteOf = new Map(hymn.q.map((q) => [q[0], q[2]]));
  const all = [...new Set(byStanza.flat())];
  return (
    <article>
      <Breadcrumbs items={[{ label: "Hymns", to: "/hymns" }, { label: `${book.title} ${hymn.n}` }]} />
      <PageTitle>{hymn.t}</PageTitle>
      <h1 className="mt-2 font-display text-2xl font-semibold md:text-3xl">{hymn.t}</h1>
      <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
        {book.title} ({book.year}), no. {hymn.n}
        {hymn.a && ` · ${hymn.a}`}
        {hymn.m && ` · ${hymn.m}`}
      </p>
      {all.length > 0 && (
        <p className="mt-3 text-sm">
          <span className="text-stone-600 dark:text-stone-400">Draws on </span>
          {all.slice(0, 8).map((v, i) => (
            <span key={v}>
              {i > 0 && " · "}
              <Link to={refPath(verses.ref(v))} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
                {formatRef(verses.ref(v))}
              </Link>
            </span>
          ))}
          {all.length > 8 && <span className="text-stone-500"> and {all.length - 8} more</span>}
        </p>
      )}
      <div className="mt-5 space-y-5">
        {hymn.s.map((s, si) => (
          <StanzaView key={si} stanza={s} ids={byStanza[si]} quoteOf={quoteOf} verses={verses} />
        ))}
      </div>
      {hymn.sim.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-xl font-semibold">Close in meaning</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">Verses an on-device language model finds nearest the whole hymn.</p>
          <VerseList index={verses} ids={hymn.sim.map((x) => x[0])} highlight={() => []} extra={(v) => `${Math.round((hymn.sim.find((x) => x[0] === v)?.[1] ?? 0) * 100)}% similar`} />
        </section>
      )}
      <p className="mt-8 rounded-lg bg-stone-100 p-3 text-xs text-stone-600 dark:bg-stone-900 dark:text-stone-400">
        The links are found by the words a stanza shares with a verse and by meaning. They are suggestions to weigh, not a claim about
        what the author had in mind. Text as printed in <em>{book.title}</em> ({book.edition}, {book.year}), read from{" "}
        <a href={book.scan} target="_blank" rel="noreferrer" className="underline">
          a scan of the book
        </a>
        ; public domain. The scan's reading may have small errors.
      </p>
    </article>
  );
}

function StanzaView({ stanza, ids, quoteOf, verses }: { stanza: Hymn["s"][number]; ids: number[]; quoteOf: Map<number, string>; verses: VerseIndex }) {
  const [open, setOpen] = useState(false);
  const words = useMemo(() => new Set(tokenize(stanza.l.join(" ")).filter(isContentWord)), [stanza]);
  return (
    <section>
      <div className={`flex gap-3 ${stanza.cho ? "pl-6 italic" : ""}`}>
        {stanza.n !== undefined && <span className="w-5 shrink-0 pt-0.5 text-right text-sm text-stone-500 tabular-nums">{stanza.n}</span>}
        <div className="font-scripture text-lg leading-relaxed">
          {stanza.cho && <span className="mb-0.5 block text-xs font-sans font-semibold tracking-wide text-stone-500 uppercase not-italic">Refrain</span>}
          {stanza.l.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      </div>
      {ids.length > 0 && (
        <div className={stanza.n !== undefined ? "pl-8" : "pl-6"}>
          <button onClick={() => setOpen(!open)} aria-expanded={open} className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-amber-700 hover:underline dark:text-amber-400">
            <Music aria-hidden className="size-3.5" />
            {open ? "Hide" : "Show"} {ids.length === 1 ? "the verse" : `${ids.length} verses`} it draws on
          </button>
          {open && (
            <VerseList
              index={verses}
              ids={ids}
              highlight={(v, t) => (quoteOf.has(v) ? tokenize(quoteOf.get(v)!).filter(isContentWord) : [...new Set(tokenize(t).filter((w) => words.has(w)))])}
              extra={(v) => (quoteOf.has(v) ? "shares a phrase" : "shares rare words")}
            />
          )}
        </div>
      )}
    </section>
  );
}

function Sources({ books }: { books: HymnBook[] }) {
  return (
    <section className="mt-8 text-xs text-stone-600 dark:text-stone-400">
      <h2 className="font-sans text-sm font-semibold text-stone-700 dark:text-stone-300">Sources</h2>
      <ul className="mt-1 space-y-1">
        {books.map((b) => (
          <li key={b.id}>
            <em>{b.title}</em> ({b.edition}, {b.year}), {b.publisher}.{" "}
            <a href={b.scan} target="_blank" rel="noreferrer" className="underline">
              Scan
            </a>
            . Public domain.
          </li>
        ))}
      </ul>
      <p className="mt-2">
        Read from scans of the printed books, so a word here and there may be misread. Today's hymnbooks are not used: their texts,
        arrangements and indexes are under copyright.
      </p>
    </section>
  );
}
