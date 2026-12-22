import { useState } from "react";
import { Link } from "react-router";
import { BookOpenText, ChevronRight, Map as MapIcon, Music, Music2, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { CircleHelp, Coins, Compass, Fingerprint, FlipHorizontal2, Gem, Hash, Hourglass, Leaf, MessageSquareQuote, MessagesSquare, Network, PenLine, Quote, Scale, ScrollText, Signpost, Sparkles, Sprout, TrendingUp, Users } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { getLastRead } from "../../lib/daily";
import { PageTitle } from "../../ui";

type Card = { to: string; icon: LucideIcon; title: string; text: string };

const SECTIONS: { title: string; cards: Card[] }[] = [
  {
    title: "People & story",
    cards: [
      { to: "/insights/people", icon: Users, title: "People & places", text: "Who appears with whom, where they went, and the family lines the text records." },
      { to: "/insights/timeline", icon: Hourglass, title: "Book of Mormon timeline", text: "Every verse that tells the year, on one line from Lehi leaving Jerusalem to Moroni's farewell." },
      { to: "/insights/conversations", icon: MessagesSquare, title: "Conversations", text: "Who speaks most, and who speaks to whom: the Lord and Moses, Alma and Zeezrom, Jesus and his disciples." },
      { to: "/insights/narrators", icon: PenLine, title: "Narrators", text: "“I, Nephi”, “I, Mormon”, “I John”: the voices who name themselves, book by book." },
      { to: "/hymns", icon: Music, title: "Hymns", text: "Hymns from old hymnals, each beside the verses it quotes, echoes or comes close to in meaning." },
      { to: "/insights/hymns", icon: BookOpenText, title: "Scripture in the hymns", text: "The books and verses two old hymnals draw on most, side by side: Psalms, Isaiah, the Doctrine and Covenants…" },
      { to: "/insights/quotations", icon: Quote, title: "Shared passages", text: "Where one book quotes another at length: Isaiah in Nephi, Malachi in 3 Nephi, the Gospels side by side." },
    ],
  },
  {
    title: "Words & phrases",
    cards: [
      { to: "/insights/web", icon: Network, title: "Word web", text: "Start from any word and see the words that keep it company, then follow the threads." },
      { to: "/insights/compare", icon: Scale, title: "Compare two books", text: "The words each book uses far more than the other, and the words they share." },
      { to: "/insights/phrases", icon: MessageSquareQuote, title: "Favorite phrases", text: "The turns of speech each book repeats that the others rarely use." },
      { to: "/insights/formulas", icon: ScrollText, title: "Signature phrases", text: "“And it came to pass”, “Thus saith the Lord”, “Verily, verily”: each book's set phrases." },
      { to: "/insights/deity", icon: Sparkles, title: "Names for Deity", text: "Lord, Jehovah, Redeemer, Lamb, Holy One of Israel: how each book speaks of God." },
      { to: "/insights/unique", icon: Gem, title: "Words of one book", text: "The words each book alone uses: each writer's own vocabulary." },
      { to: "/insights/new-words", icon: Sprout, title: "Words the Bible never uses", text: "Plan, happiness, sacred, partake…: the vocabulary of the Restoration scriptures." },
      { to: "/insights/nature", icon: Leaf, title: "Nature in scripture", text: "Animals, trees, colors, stones, sky and water: the natural world in every volume." },
      { to: "/insights/money", icon: Coins, title: "Money in scripture", text: "Shekels, talents, pennies, mites and the Nephite senine: what the text says each is worth, and the stories to read." },
      { to: "/insights/hymn-words", icon: Music2, title: "Words of the hymns", text: "Home, sweet, weary, celestial: the words hymns love that scripture rarely uses, and their themes beside each volume." },
      { to: "/insights/numbers", icon: Hash, title: "Numbers in scripture", text: "Seven, twelve, forty, seventy: every number written in the text, and where." },
    ],
  },
  {
    title: "Themes & structure",
    cards: [
      { to: "/insights/themes", icon: Compass, title: "Theme profiles", text: "Faith, covenant, war, joy, sorrow… compare the shape of any books on one web." },
      { to: "/insights/theme-trail", icon: TrendingUp, title: "A theme across a book", text: "Follow joy, sorrow, war or faith chapter by chapter through any book." },
      { to: "/insights/chiasmus", icon: FlipHorizontal2, title: "Mirrored passages", text: "Chiasmus candidates: wording that turns and mirrors itself, and a mirror map for any chapter." },
      { to: "/insights/fingerprints", icon: Fingerprint, title: "Book fingerprints", text: "Verse, sentence and word length, and vocabulary range: how each book is written." },
      { to: "/insights/questions", icon: CircleHelp, title: "Every question asked", text: "All the questions in the scriptures, including the ones God asks." },
      { to: "/insights/commandments", icon: Signpost, title: "Thou shalt…", text: "Every “thou shalt” and “thou shalt not”, and the books that speak this way most." },
    ],
  },
];

const iconBox = "grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";

function CardLink({ c }: { c: Card }) {
  const Icon = c.icon;
  return (
    <Link
      to={c.to}
      className="group flex h-full items-center gap-3 rounded-2xl border border-stone-200 bg-white/80 p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md sm:items-start sm:p-4 dark:border-stone-800 dark:bg-stone-900/80 dark:hover:border-amber-700"
    >
      <span aria-hidden className={iconBox}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg leading-snug font-semibold group-hover:text-amber-800 dark:group-hover:text-amber-300">{c.title}</span>
        <span className="block text-sm text-stone-600 max-sm:line-clamp-1 dark:text-stone-400">{c.text}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-stone-400 sm:hidden" />
    </Link>
  );
}

/** Insights that can start from the book you were last reading. */
function FromYourReading() {
  const last = getLastRead();
  if (!last) return null;
  const book = `${last.volume}/${last.book}`;
  const inVol = `vol=${last.volume}&book=${last.book}`;
  const title = last.title.replace(/ \d+$/, "");
  const links = [
    { to: `/insights/phrases?book=${book}`, label: "Favorite phrases" },
    { to: `/insights/unique?book=${book}`, label: "Words of one book" },
    { to: `/insights/theme-trail?book=${book}`, label: "Themes chapter by chapter" },
    { to: `/insights/questions?${inVol}`, label: "Every question" },
    { to: `/insights/people?${inVol}`, label: "People & places" },
  ];
  return (
    <section className="mb-6 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
      <h2 className="font-display text-lg font-semibold">From your reading: {title}</h2>
      <ul className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 sm:flex-wrap">
        {links.map((l) => (
          <li key={l.to} className="shrink-0">
            <Link to={l.to} className="block rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-amber-900 shadow-sm hover:bg-amber-100 dark:bg-stone-900 dark:text-amber-200 dark:hover:bg-stone-800">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function InsightsHub() {
  const { user, available } = useAuth();
  const [only, setOnly] = useState<string | null>(null);
  const chip = (on: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${on ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900" : "bg-stone-200/70 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300"}`;
  return (
    <>
      <PageTitle>Insights</PageTitle>
      <h1 className="font-display text-3xl font-semibold">Insights</h1>
      <p className="mb-4 mt-1 text-stone-600 dark:text-stone-400">
        Patterns found by counting the words of the scriptures themselves. Every chart leads back to the verses, so you can read and weigh them for yourself.
      </p>
      <FromYourReading />
      <div role="group" aria-label="Show" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <button aria-pressed={only === null} onClick={() => setOnly(null)} className={chip(only === null)}>
          All
        </button>
        {SECTIONS.map((sec) => (
          <button key={sec.title} aria-pressed={only === sec.title} onClick={() => setOnly(only === sec.title ? null : sec.title)} className={chip(only === sec.title)}>
            {sec.title}
          </button>
        ))}
      </div>
      {SECTIONS.filter((sec) => !only || sec.title === only).map((sec) => (
        <section key={sec.title} className="mb-6">
          <h2 className="mb-2 font-sans text-sm font-bold uppercase tracking-wide text-stone-500">{sec.title}</h2>
          <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3">
            {sec.cards.map((c) => (
              <li key={c.to}>
                <CardLink c={c} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <ul className="grid gap-3 sm:grid-cols-2">
        {available && (
          <li className="sm:col-span-2">
            <Link
              to="/insights/me"
              className="group flex gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm transition hover:border-amber-400 dark:border-amber-900/50 dark:bg-amber-950/30"
            >
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-200 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                <MapIcon className="size-5" />
              </span>
              <span>
                <span className="block font-display text-lg font-semibold">Your study map</span>
                <span className="text-sm text-stone-600 dark:text-stone-400">
                  {user ? "The chapters you've read and the words you've looked up, across all the scriptures." : "Sign in to keep a map of the chapters you've read and the words you've looked up."}
                </span>
              </span>
            </Link>
          </li>
        )}
      </ul>
    </>
  );
}

/**
 * Small shared pieces for the insight pages. On a phone the introduction shows two lines with a
 * "How this works" link to the rest, so the chart comes into view without scrolling.
 */
export function InsightHeader({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const measure = (el: HTMLDivElement | null) => {
    if (el && !open) setLong(el.scrollHeight > el.clientHeight + 4);
  };
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-stone-500">
        <Link to="/insights" className="hover:underline">
          Insights
        </Link>{" "}
        › {title}
      </nav>
      <PageTitle>{title}</PageTitle>
      <h1 className="font-display text-3xl font-semibold">{title}</h1>
      <div className="mb-5 mt-1">
        <div ref={measure} className={`space-y-1 text-stone-600 dark:text-stone-400 ${open ? "" : "max-sm:line-clamp-2"}`}>
          {children}
        </div>
        {(long || open) && (
          <button onClick={() => setOpen(!open)} aria-expanded={open} className="mt-1 text-sm font-semibold text-amber-700 hover:underline sm:hidden dark:text-amber-400">
            {open ? "Show less" : "How this works"}
          </button>
        )}
      </div>
    </>
  );
}

/**
 * A page's options (book, filters, sliders). Always shown on wide screens; on a phone they fold
 * behind one "Options" button so the chart leads.
 */
export function Filters({ summary, children }: { summary?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white/70 px-3.5 py-2.5 text-left text-sm font-semibold sm:hidden dark:border-stone-800 dark:bg-stone-900/70"
      >
        <span className="flex min-w-0 items-center gap-2">
          <SlidersHorizontal aria-hidden className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
          Options
          {summary && <span className="truncate font-normal text-stone-500">· {summary}</span>}
        </span>
        <ChevronRight aria-hidden className={`size-4 shrink-0 text-stone-400 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      <div className={`${open ? "mt-3" : "max-sm:hidden"} space-y-3`}>{children}</div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-stone-200 p-0.5 text-sm dark:border-stone-800">
      {options.map(([v, text]) => (
        <button
          key={v}
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-2.5 py-1 ${value === v ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900" : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export const VOLUME_NAMES: Record<string, string> = {
  ot: "Old Testament",
  nt: "New Testament",
  bofm: "Book of Mormon",
  dc: "Doctrine and Covenants",
  pgp: "Pearl of Great Price",
};

export function VolumeSwatch({ vol }: { vol: string }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-sm" style={{ background: `var(--vol-${vol})` }} />;
}

type LayoutBookLite = { v: string; b: string; t: string };

/** A book picker grouped by volume; values are "vol/book". */
export function BookSelect({ books, value, onChange, label, empty }: { books: LayoutBookLite[]; value: string; onChange: (v: string) => void; label: string; empty?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-900">
      {empty !== undefined && <option value="">{empty}</option>}
      {Object.keys(VOLUME_NAMES).map((v) => (
        <optgroup key={v} label={VOLUME_NAMES[v]}>
          {books.filter((b) => b.v === v).map((b) => (
            <option key={b.b} value={`${b.v}/${b.b}`}>
              {b.t}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

/** Previous / next paging under a list. */
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-3 flex items-center justify-between text-sm">
      <button disabled={page === 0} onClick={() => onPage(page - 1)} className="rounded-full px-3 py-1 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
        ← Previous
      </button>
      <span className="text-stone-500">
        Page {page + 1} of {pages}
      </span>
      <button disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className="rounded-full px-3 py-1 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
        Next →
      </button>
    </nav>
  );
}

/** "Keep exploring": links from one insight into others, carrying what the reader picked. */
export function Connections({ links }: { links: { to: string; label: string }[] }) {
  if (!links.length) return null;
  return (
    <nav aria-label="Keep exploring" className="mt-6 flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4 text-sm dark:border-stone-800">
      <span className="font-semibold text-stone-500">Keep exploring:</span>
      {links.map((l) => (
        <Link key={l.to + l.label} to={l.to} className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-900 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/70">
          {l.label} →
        </Link>
      ))}
    </nav>
  );
}
