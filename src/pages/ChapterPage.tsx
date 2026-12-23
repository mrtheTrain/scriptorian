import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type TouchEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { ALargeSmall, ChevronDown, ChevronLeft, ChevronRight, Cloud, Headphones, Lightbulb, MessageCircleQuestion, NotebookPen, Waypoints, X } from "lucide-react";
import { loadBook, loadLibrary, verseRef, type Library } from "../lib/scriptures";
import { setLastRead } from "../lib/daily";
import { useAsync } from "../lib/useAsync";
import { Breadcrumbs, PageTitle, Problem, ReaderSkeleton } from "../ui";
import WordPanel from "../components/WordPanel";
import VersePanel from "../components/VersePanel";
import AskPanel from "../components/AskPanel";
import BookPicker from "../components/BookPicker";
import ChapterPanel from "../components/ChapterPanel";
import ReadingSettings from "../components/ReadingSettings";
import VerseActions from "../components/VerseActions";
import { ChapterSummaryBox } from "../components/Summaries";
import { useAuth } from "../lib/auth";
import { AnswerPill, useCanAsk } from "../components/ask/AskLink";
import { getConversation } from "../lib/conversation";
import { recordChapter, useStudySettings } from "../lib/study";
import { SIZES, SPACINGS, useReadingPrefs } from "../lib/readingPrefs";
import { useSheetHistory } from "../lib/useSheetHistory";
import { useSteadyText } from "../lib/useSteadyText";
import { scrollByQuietly, showChrome, useChromeHidden } from "../lib/chrome";
import { loadRelated } from "../lib/stats";
import { chapterCounts, loadChapterInsights } from "../lib/chapterInsights";
import { tokenize } from "../lib/textstats";
import { canReadAloud, splitVerse, useReadAloud } from "../lib/readAloud";
import ListenBar from "../components/ListenBar";
import { connectionsWith, notesOn, setHighlight, useNotebook, verseItem, type Notebook } from "../lib/notebook";
import { gather } from "../lib/drafts";
import NotesPanel from "../components/notebook/NotesPanel";
import ConnectPanel from "../components/notebook/ConnectPanel";
import { ConnectPill } from "../components/notebook/Gathering";

/**
 * A verse split into words (tappable) and the spaces and punctuation between them. In the verse the reader
 * has chosen the words are buttons Tab can reach; making every word one would bury the page in tab stops,
 * and have a screen reader say "button" after each.
 */
function VerseText({ text, verse, selected, spoken, buttons }: { text: string; verse: number; selected?: number; spoken?: number; buttons?: boolean }) {
  const parts = splitVerse(text);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span
            key={i}
            data-word={part}
            data-at={`${verse}:${i}`}
            role={buttons ? "button" : undefined}
            tabIndex={buttons ? 0 : undefined}
            className={`cursor-pointer rounded-sm hover:bg-amber-100 dark:hover:bg-amber-900/40 ${selected === i ? "bg-amber-200 dark:bg-amber-800/60" : ""} ${spoken === i ? "bg-amber-300/70 dark:bg-amber-700/60" : ""}`}
          >
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** "2 notes and 1 connection", or "" when a verse has neither. */
function ownWork(notebook: Notebook | null, volume: string, book: string, chapter: number, verse: number) {
  if (!notebook) return { notes: 0, connections: 0, label: "" };
  const notes = notesOn(notebook.notes, { volume, book, chapter, verse }).length;
  const connections = connectionsWith(notebook.connections, verseItem(volume, book, chapter, verse)).length;
  const count = (n: number, one: string) => (n ? [`${n} ${one}${n === 1 ? "" : "s"}`] : []);
  return { notes, connections, label: [...count(notes, "note"), ...count(connections, "connection")].join(" and ") };
}

type Step = { to: string; label: string };

/** The chapter before and after this one, running on into the next or previous book. */
function neighbors(lib: Library | undefined, volume: string, book: string, n: number, count: number, label: string): { prev?: Step; next?: Step } {
  const prev: Step | undefined = n > 1 ? { to: `/${volume}/${book}/${n - 1}`, label: `${label} ${n - 1}` } : undefined;
  const next: Step | undefined = n < count ? { to: `/${volume}/${book}/${n + 1}`, label: `${label} ${n + 1}` } : undefined;
  if ((prev && next) || !lib) return { prev, next };
  const all = lib.volumes.flatMap((v) => v.books.map((b) => ({ v, b })));
  const i = all.findIndex((x) => x.v.id === volume && x.b.id === book);
  const before = all[i - 1];
  const after = all[i + 1];
  return {
    prev: prev ?? (before && { to: `/${before.v.id}/${before.b.id}/${before.b.chapters}`, label: before.b.chapters === 1 ? before.b.title : `${before.b.title} ${before.b.chapters}` }),
    next: next ?? (after && { to: `/${after.v.id}/${after.b.id}/1`, label: after.b.chapters === 1 ? after.b.title : `${after.b.title} 1` }),
  };
}

const TIP_KEY = "scriptorian.readerTip";

type Panel = { kind: "word"; word: string; at: string } | { kind: "related"; verse: number } | { kind: "ask"; verse: number; /** Go on with the conversation, whatever it is about. */ resume?: boolean; /** A question already typed. */ draft?: string } | { kind: "notes"; verse: number } | { kind: "connect" } | { kind: "chapter" } | { kind: "picker" } | { kind: "settings" } | null;

const isWide = () => Boolean(window.matchMedia?.("(min-width: 64rem)").matches);

export default function ChapterPage() {
  const { volume = "", book = "", chapter = "" } = useParams();
  const { hash, state: came } = useLocation();
  const navigate = useNavigate();
  const n = Number(chapter);
  const lib = useAsync(loadLibrary, []);
  const { data, error, loading } = useAsync(() => loadBook(volume, book), [volume, book]);
  const insights = useAsync(() => loadChapterInsights(volume, book), [volume, book]);
  const vol = lib.data?.volumes.find((v) => v.id === volume);
  const ch = data?.chapters.find((c) => c.n === n);
  const [panel, setPanel] = useState<Panel>(null);
  /** The verse whose actions are showing. */
  const [selected, setSelected] = useState<number | null>(null);
  /** The verse a link or search opened, softly marked (`:target` only does this when the whole page loads). */
  const [linked, setLinked] = useState(0);
  const [tip, setTip] = useState(() => {
    try {
      return localStorage.getItem(TIP_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const { user, available } = useAuth();
  const notebook = useNotebook(user?.uid);
  const [notSaved, setNotSaved] = useState(false);
  const canAsk = useCanAsk();
  /** The reader came here from an answer's citation. */
  const [fromAnswer, setFromAnswer] = useState(false);
  const study = useStudySettings(user?.uid);
  const prefs = useReadingPrefs();
  const chromeHidden = useChromeHidden();
  const close = useCallback(() => setPanel(null), []);
  const sheetLink = useSheetHistory(panel !== null, close);
  const noVerses = useRef<string[]>([]).current;
  const reader = useReadAloud(ch?.verses ?? noVerses);
  const list = useRef<HTMLOListElement>(null);
  const holdVerse = useSteadyText(list, Boolean(ch) && !loading);

  // Keep the verse being read in view, unless the reader has scrolled away to read ahead.
  useEffect(() => {
    if (!reader.verse) return;
    const el = document.getElementById(`v${reader.verse}`);
    const r = el?.getBoundingClientRect();
    if (!el || !r || (r.top > 80 && r.bottom < window.innerHeight - 160)) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [reader.verse]);

  useEffect(() => {
    if (!notSaved) return;
    const t = setTimeout(() => setNotSaved(false), 6000);
    return () => clearTimeout(t);
  }, [notSaved]);

  const doneWithTip = () => {
    setTip(false);
    try {
      localStorage.setItem(TIP_KEY, "1");
    } catch {
      // fine
    }
  };

  // Selecting a verse puts it in the address without the router knowing, so the router's hash catches up only when
  // a sheet closes. That isn't a move to another verse: keep the verse selected, and the page where it is.
  const chosen = useRef("");
  useEffect(() => {
    chosen.current = "";
    setSelected(null);
    setLinked(0);
  }, [volume, book, chapter]);
  useEffect(() => {
    // From a citation: beside the text the answer stays open, over it a button leads back to it.
    const cited = came?.from === "ask" && getConversation() !== null;
    setFromAnswer(cited);
    setPanel(cited && isWide() ? { kind: "ask", verse: 0, resume: true } : null);
    // Once only, not each time Back returns to this page.
    if (cited) history.replaceState({ ...history.state, usr: null }, "");
    if (hash !== chosen.current) setSelected(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `came` belongs to the address, which is watched
  }, [volume, book, chapter, hash]);

  // After a sheet opened from the verse's actions closes, a keyboard is back at the verse.
  const hadPanel = useRef(false);
  useEffect(() => {
    if (hadPanel.current && !panel && selected && document.activeElement === document.body) {
      document.querySelector<HTMLElement>(`#v${selected} > button`)?.focus({ preventScroll: true });
    }
    hadPanel.current = panel !== null;
  }, [panel, selected]);

  // Add this chapter to the reader's study map (signed in, map not paused).
  useEffect(() => {
    if (user && study?.track && data && ch) void recordChapter(user.uid, volume, book, n);
  }, [user, study?.track, data, ch, volume, book, n]);

  // Remember this chapter for "Continue reading" on the home page.
  useEffect(() => {
    if (data && ch) setLastRead({ volume, book, chapter: n, title: data.chapters.length === 1 ? data.title : `${data.title} ${n}` });
  }, [data, ch, volume, book, n]);

  // Remember the verse at the top of the screen, so "Continue reading" opens there.
  useEffect(() => {
    if (!data || !ch) return;
    const title = data.chapters.length === 1 ? data.title : `${data.title} ${n}`;
    let t: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const top = [...document.querySelectorAll<HTMLElement>("li.verse")].find((el) => el.getBoundingClientRect().bottom > 80);
        const verse = top ? Number(top.id.slice(1)) : undefined;
        if (verse) setLastRead({ volume, book, chapter: n, title, verse });
      }, 400);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => (clearTimeout(t), window.removeEventListener("scroll", onScroll));
  }, [data, ch, volume, book, n]);

  // Fetch the book's related verses while the reader reads, so the panel opens at once.
  useEffect(() => {
    if (!ch) return;
    const t = setTimeout(() => void loadRelated(volume, book).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [ch, volume, book]);

  // Jump to a linked verse (#v7) once the text is on the page.
  useEffect(() => {
    if (!ch || !hash) return;
    const verse = document.getElementById(hash.slice(1));
    const r = verse?.getBoundingClientRect();
    if (hash === chosen.current && r && r.bottom > 80 && r.top < window.innerHeight) return;
    verse?.scrollIntoView({ block: "center" });
    setLinked(Number(hash.slice(2)) || 0);
    holdVerse(verse); // a link in a side card closes it, which can wrap the text again
  }, [ch, hash, holdVerse]);

  // On a phone, keep the verse a sheet is about above the sheet.
  const panelVerse = panel?.kind === "word" ? Number(panel.at.split(":")[0]) : panel?.kind === "related" || panel?.kind === "ask" || panel?.kind === "notes" ? panel.verse : 0;
  useEffect(() => {
    if (!panelVerse || !window.matchMedia || isWide()) return;
    const el = document.getElementById(`v${panelVerse}`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const room = window.innerHeight * 0.36;
    if (r.top < 8 || r.top > room - 24) window.scrollBy({ top: r.top - Math.min(24, room / 4), behavior: "smooth" });
  }, [panelVerse]);

  const onTextClick = (e: MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-word]");
    if (el && !window.getSelection()?.toString()) {
      setSelected(null);
      setPanel({ kind: "word", word: el.dataset.word!, at: el.dataset.at! });
      if (tip) doneWithTip();
    }
  };
  // Enter or Space on a word of the chosen verse. The verse stays chosen, so closing the card returns to the word.
  const onTextKey = (e: ReactKeyboardEvent) => {
    const el = e.target as HTMLElement;
    if ((e.key !== "Enter" && e.key !== " ") || !el.dataset.word) return;
    e.preventDefault();
    setPanel({ kind: "word", word: el.dataset.word, at: el.dataset.at! });
    if (tip) doneWithTip();
  };
  /** Bring a verse to the middle of the screen, if it isn't already showing. */
  const bringIntoView = (verse: number) => {
    const r = document.getElementById(`v${verse}`)?.getBoundingClientRect();
    if (r && (r.top < 80 || r.bottom > window.innerHeight - 40)) scrollByQuietly(r.top - Math.max(100, (window.innerHeight - r.height) / 2));
  };
  // Beside the text, "In this chapter" stays open while its verse links move the page; over it, a link closes it.
  const chapterLink = (e: MouseEvent) => {
    const verse = Number((e.target as Element).closest<HTMLElement>("[data-verse]")?.dataset.verse);
    if (!verse || !isWide() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return sheetLink(e);
    e.preventDefault();
    e.stopPropagation();
    setSelected(null);
    setLinked(verse);
    bringIntoView(verse);
  };
  /** The 1828 definition of a word "In this chapter" lists, at its place in the verse. */
  const openWord = (verse: number, word: string) => {
    const parts = splitVerse(ch?.verses[verse - 1] ?? "");
    const i = parts.findIndex((p, k) => k % 2 === 1 && tokenize(p).includes(word));
    setSelected(null);
    setLinked(0);
    setPanel({ kind: "word", word: parts[i] ?? word, at: `${verse}:${i}` });
    if (isWide()) bringIntoView(verse);
  };
  const selectVerse = (verse: number) => {
    setPanel(null);
    setSelected((s) => (s === verse ? null : verse));
    history.replaceState(history.state, "", `#v${verse}`);
    chosen.current = `#v${verse}`;
    setLinked(0);
    if (tip) doneWithTip();
    // The verse's actions open in a bar at the bottom of the screen: keep the verse above it.
    if (selected !== verse) showChrome(); // the verse's actions, even after scrolling down to it
    const el = selected === verse ? null : document.getElementById(`v${verse}`);
    const r = el?.getBoundingClientRect();
    const below = r ? Math.min(r.bottom - (window.innerHeight - 240), r.top - 100) : 0; // never past its first line
    if (below > 0) scrollByQuietly(below);
  };

  /** The connection being gathered, with the chosen verse added to it. */
  const connect = (verse?: number) => {
    if (verse) gather([verseItem(volume, book, n, verse)]);
    setPanel({ kind: "connect" });
  };
  const highlight = (verse: number) => ({
    color: notebook?.highlights.get(verseRef(volume, book, n, verse))?.color,
    set: (color: Parameters<typeof setHighlight>[2]) => {
      setNotSaved(false);
      setHighlight(user!.uid, verseRef(volume, book, n, verse), color).catch(() => setNotSaved(true));
    },
  });

  // Swipe sideways across the text to turn the page.
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const steps = data ? neighbors(lib.data, volume, book, n, data.chapters.length, vol?.chapterLabel ?? "Chapter") : {};
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    swipe.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || panel) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) * 0.5 || Date.now() - s.t > 600 || window.getSelection()?.toString()) return;
    const to = dx < 0 ? steps.next : steps.prev;
    if (to) navigate(to.to);
  };

  // ← and → turn the chapter (not while typing or with a panel open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (panel || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")) return;
      const to = e.key === "ArrowLeft" ? steps.prev : e.key === "ArrowRight" ? steps.next : undefined;
      if (to) (e.preventDefault(), navigate(to.to));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel, steps.prev, steps.next, navigate]);

  if (loading) return <ReaderSkeleton />;
  if (error || !data || !ch) return <Problem>That chapter wasn't found.</Problem>;

  const label = vol?.chapterLabel ?? "Chapter";
  const single = data.chapters.length === 1;
  const heading = single ? data.title : `${data.title} ${n}`;
  const refTitle = single ? `${data.title} 1` : heading;
  const paragraphs = prefs.layout === "paragraphs";
  const [pv, pi] = panel?.kind === "word" ? panel.at.split(":").map(Number) : [];
  const pvParts = splitVerse(ch.verses[pv - 1] ?? "");
  const toolButton =
    "inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-stone-600 hover:bg-stone-200/70 sm:px-3 dark:text-stone-300 dark:hover:bg-stone-800";
  const toolIcon = "size-5 text-amber-700 dark:text-amber-400";
  const { prev, next } = steps;

  return (
    <article className={panel ? "max-lg:pb-[60dvh]" : selected ? "pb-28" : undefined}>
      <PageTitle>{heading}</PageTitle>
      <div className="max-sm:hidden">
        <Breadcrumbs
          items={[
            { label: vol?.title ?? volume, to: "/" },
            { label: data.title, to: `/${volume}/${book}` },
            { label: `${label} ${n}` },
          ]}
        />
      </div>
      {/* The tools lose their labels where the column is narrow (a side card open), and go below a title that needs the room. */}
      <div className="@container mb-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <button
          onClick={() => setPanel({ kind: "picker" })}
          aria-label={`${heading}: choose another book or ${label.toLowerCase()}`}
          className="-ml-2 flex max-w-full min-w-0 items-center gap-1 rounded-xl px-2 py-1 text-left hover:bg-stone-200/60 dark:hover:bg-stone-800"
        >
          {/* A long title gives up its end, never the chapter number. */}
          <h1 className={`flex min-w-0 font-display font-semibold ${heading.length > 9 ? "text-2xl sm:text-3xl" : "text-3xl"}`}>
            <span className="truncate">{data.title}</span>
            {!single && <span className="shrink-0 whitespace-pre">{` ${n}`}</span>}
          </h1>
          <ChevronDown aria-hidden className="mt-1 size-6 shrink-0 text-amber-700 dark:text-amber-400" />
        </button>
        <div className="-mx-2.5 flex shrink-0 items-center" role="toolbar" aria-label="Reader tools">
          <button onClick={() => setPanel({ kind: "settings" })} className={toolButton} aria-label="Reading settings" title="Reading settings">
            <ALargeSmall aria-hidden className={toolIcon} />
          </button>
          {canReadAloud && (
            <button
              onClick={() => {
                const from = selected ?? 1;
                setSelected(null);
                setPanel(null);
                reader.start(from);
              }}
              className={toolButton}
              aria-label={selected ? `Read aloud from verse ${selected}` : `Read this ${label.toLowerCase()} aloud`}
              title="Read aloud"
            >
              <Headphones aria-hidden className={toolIcon} />
              <span className="@max-2xl:hidden">Listen</span>
            </button>
          )}
          <button onClick={() => setPanel({ kind: "chapter" })} className={toolButton} aria-label={`In this ${label.toLowerCase()}: names, questions and more`} title={`In this ${label.toLowerCase()}`}>
            <Lightbulb aria-hidden className={toolIcon} />
            <span className="@max-2xl:hidden">In this {label.toLowerCase()}</span>
          </button>
          <Link to={`/explore/${volume}/${book}/${n}`} className={`${toolButton} @max-md:hidden`} aria-label={`Word cloud for this ${label.toLowerCase()}`} title={`Word cloud for this ${label.toLowerCase()}`}>
            <Cloud aria-hidden className={toolIcon} />
            <span className="@max-2xl:hidden">Word cloud</span>
          </Link>
          {canAsk && (
            <button onClick={() => setPanel({ kind: "ask", verse: 0 })} className={toolButton} aria-label={`Ask about this ${label.toLowerCase()}`} title={`Ask about this ${label.toLowerCase()}`}>
              <MessageCircleQuestion aria-hidden className={toolIcon} />
              <span className="@max-2xl:hidden">Ask</span>
            </button>
          )}
        </div>
      </div>
      </div>
      {tip && (
        <p className="mb-4 flex items-start justify-between gap-2 rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-600 dark:bg-stone-900 dark:text-stone-400">
          <span>Tap a word for its 1828 meaning, or a verse number to {available ? "highlight it, write a note," : "share it"} or find related verses.</span>
          <button onClick={doneWithTip} aria-label="Hide this tip" className="-mr-1 grid size-6 shrink-0 place-items-center rounded-full hover:bg-stone-200 dark:hover:bg-stone-800">
            <X aria-hidden className="size-4" />
          </button>
        </p>
      )}
      <ChapterSummaryBox volume={volume} book={book} chapter={n} label={label} />
      <p className="sr-only">Choose a verse by its number for related verses and more. Then its words are buttons: press one for its 1828 meaning.</p>
      <ol
        ref={list}
        className={`font-scripture ${SIZES[prefs.size]} ${SPACINGS[prefs.spacing]} ${paragraphs ? "" : "space-y-3"}`}
        onClick={onTextClick}
        onKeyDown={onTextKey}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {ch.verses.map((text, i) => {
          const v = i + 1;
          const color = notebook?.highlights.get(verseRef(volume, book, n, v))?.color;
          const own = ownWork(notebook, volume, book, n, v);
          const words = <VerseText text={text} verse={v} selected={pv === v ? pi : undefined} spoken={reader.verse === v ? reader.word : undefined} buttons={selected === v} />;
          const on = selected === v || panelVerse === v || reader.verse === v;
          return (
            <li
              key={i}
              id={`v${v}`}
              data-on={on || undefined}
              className={`verse scroll-mt-20 transition-colors ${paragraphs ? "inline" : "-mx-2 rounded-lg px-2 py-0.5"} ${on || linked === v ? "bg-amber-100/80 dark:bg-amber-900/30" : ""}`}
            >
              <button
                onClick={(e) => (e.stopPropagation(), selectVerse(v))}
                aria-label={`Verse ${v}${color ? `, highlighted ${color}` : ""}`}
                aria-pressed={selected === v}
                className={`relative mr-1 rounded px-0.5 align-super font-sans text-xs font-bold text-amber-700 after:absolute after:-inset-x-2.5 after:-inset-y-3 after:content-[''] hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40 ${
                  selected === v ? "bg-amber-200 dark:bg-amber-800/60" : ""
                }`}
              >
                {v}
              </button>
              {color ? (
                <span className="marked" style={{ background: `var(--mark-${color})` }}>
                  {words}
                </span>
              ) : (
                words
              )}
              {own.label && (
                <button
                  onClick={(e) => (e.stopPropagation(), setSelected(null), setLinked(0), setPanel({ kind: "notes", verse: v }))}
                  aria-label={`Your ${own.label} on verse ${v}`}
                  title={`Your ${own.label}`}
                  className="relative ml-1.5 inline-flex gap-1 rounded align-middle text-amber-700 after:absolute after:-inset-2 after:content-[''] hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40"
                >
                  {own.notes > 0 && <NotebookPen aria-hidden className="size-4" />}
                  {own.connections > 0 && <Waypoints aria-hidden className="size-4" />}
                </button>
              )}
              {paragraphs && " "}
            </li>
          );
        })}
      </ol>

      <button
        onClick={() => setPanel({ kind: "chapter" })}
        className="mt-10 flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-left hover:border-amber-400 hover:bg-amber-100/70 dark:border-amber-900/60 dark:bg-amber-950/30 dark:hover:border-amber-700"
      >
        <Lightbulb aria-hidden className="size-6 shrink-0 text-amber-700 dark:text-amber-400" />
        <span>
          <span className="block font-semibold">In this {label.toLowerCase()}</span>
          <span className="block text-sm text-stone-600 dark:text-stone-400">{chapterCounts(insights.data?.[n - 1]) || "Its words, patterns and themes"}</span>
        </span>
        <ChevronRight aria-hidden className="ml-auto size-5 shrink-0 text-amber-700 dark:text-amber-400" />
      </button>
      <Link
        to={`/explore/${volume}/${book}/${n}`}
        className="mt-3 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 hover:border-amber-400 hover:bg-amber-100/70 dark:border-amber-900/60 dark:bg-amber-950/30 dark:hover:border-amber-700"
      >
        <Cloud aria-hidden className="size-6 shrink-0 text-amber-700 dark:text-amber-400" />
        <span>
          <span className="block font-semibold">See this {label.toLowerCase()}'s word cloud</span>
          <span className="block text-sm text-stone-600 dark:text-stone-400">The words {heading} uses most, and the ones that set it apart</span>
        </span>
        <ChevronRight aria-hidden className="ml-auto size-5 shrink-0 text-amber-700 dark:text-amber-400" />
      </Link>

      <nav aria-label={`${label}s`} className="mt-6 flex items-stretch justify-between gap-3 border-t border-stone-200 pt-5 dark:border-stone-800">
        {prev ? (
          <Link to={prev.to} className="flex min-h-12 items-center gap-1 rounded-2xl border border-stone-200 bg-white/70 py-2 pr-4 pl-2.5 text-sm font-semibold hover:border-amber-300 hover:bg-amber-50 dark:border-stone-800 dark:bg-stone-900/70 dark:hover:border-amber-700">
            <ChevronLeft aria-hidden className="size-5 text-amber-700 dark:text-amber-400" />
            {prev.label}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link to={next.to} className="flex min-h-12 items-center gap-1 rounded-2xl border border-stone-200 bg-white/70 py-2 pr-2.5 pl-4 text-right text-sm font-semibold hover:border-amber-300 hover:bg-amber-50 dark:border-stone-800 dark:bg-stone-900/70 dark:hover:border-amber-700">
            {next.label}
            <ChevronRight aria-hidden className="size-5 text-amber-700 dark:text-amber-400" />
          </Link>
        ) : (
          <span />
        )}
      </nav>

      {/* Room to read the last verses above the verse actions bar. */}
      {(selected || reader.verse) && !panel && <div aria-hidden className="h-44" />}

      {/* On phones, previous and next float just above the tab bar whenever it shows. */}
      {!panel && !selected && !reader.verse && !chromeHidden && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex justify-between px-3 md:hidden">
          {prev ? (
            <Link to={prev.to} aria-label={`Previous: ${prev.label}`} className="pointer-events-auto grid size-11 place-items-center rounded-full border border-stone-200 bg-white/90 shadow-md backdrop-blur dark:border-stone-700 dark:bg-stone-900/90">
              <ChevronLeft aria-hidden className="size-5 text-amber-700 dark:text-amber-400" />
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link to={next.to} aria-label={`Next: ${next.label}`} className="pointer-events-auto grid size-11 place-items-center rounded-full border border-stone-200 bg-white/90 shadow-md backdrop-blur dark:border-stone-700 dark:bg-stone-900/90">
              <ChevronRight aria-hidden className="size-5 text-amber-700 dark:text-amber-400" />
            </Link>
          )}
        </div>
      )}

      {notSaved && (
        <p role="alert" className="fixed inset-x-3 top-16 z-30 mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-900 shadow-lg dark:border-red-900 dark:bg-red-950 dark:text-red-100">
          That highlight couldn't be saved. Please try again.
        </p>
      )}
      {fromAnswer && !panel && canAsk ? <AnswerPill onOpen={() => setPanel({ kind: "ask", verse: 0, resume: true })} /> : <ConnectPill onOpen={() => connect()} />}
      {reader.verse && !panel && !selected && <ListenBar reader={reader} reference={refTitle} />}
      {selected && !panel && (
        <VerseActions
          verse={{ text: ch.verses[selected - 1], reference: `${refTitle}:${selected}`, path: `/${volume}/${book}/${n}#v${selected}` }}
          highlight={user && notebook ? highlight(selected) : undefined}
          onNote={available ? () => setPanel({ kind: "notes", verse: selected }) : undefined}
          onConnect={available ? () => connect(selected) : undefined}
          onRelated={() => setPanel({ kind: "related", verse: selected })}
          onAsk={canAsk ? () => setPanel({ kind: "ask", verse: selected }) : undefined}
          onLearn={() => navigate(`/play/memorize/${verseRef(volume, book, n, selected)}`)}
          onClose={() => setSelected(null)}
        />
      )}
      {panel?.kind === "word" && <WordPanel word={panel.word} at={{ volume, book, chapter: n, verse: pv, around: { before: pvParts.slice(0, pi).join(""), after: pvParts.slice(pi + 1).join("") } }} onConnect={() => connect()} onAsk={canAsk ? (draft) => setPanel({ kind: "ask", verse: pv, draft }) : undefined} onClose={close} onClickCapture={sheetLink} />}
      {panel?.kind === "related" && (
        <VersePanel
          volume={volume}
          book={book}
          chapter={n}
          verse={panel.verse}
          text={ch.verses[panel.verse - 1]}
          title={refTitle}
          onClose={close}
          onClickCapture={sheetLink}
          onAsk={canAsk ? () => setPanel({ kind: "ask", verse: panel.verse }) : undefined}
          onConnect={() => connect()}
        />
      )}
      {panel?.kind === "notes" && (
        <NotesPanel
          key={panel.verse}
          volume={volume}
          book={book}
          chapter={n}
          verse={panel.verse}
          lastVerse={ch.verses.length}
          title={refTitle}
          onConnect={() => connect()}
          onClose={close}
          onClickCapture={sheetLink}
        />
      )}
      {panel?.kind === "connect" && <ConnectPanel onClose={close} onClickCapture={sheetLink} />}
      {panel?.kind === "ask" && <AskPanel scope={{ kind: "chapter", volume, book, chapter: n, verse: panel.verse || undefined, heading: refTitle }} resume={panel.resume} draft={panel.draft} onConnect={() => connect()} onClose={close} onClickCapture={sheetLink} />}
      {panel?.kind === "chapter" && (
        <ChapterPanel
          volume={volume}
          book={book}
          bookTitle={data.title}
          chapter={n}
          heading={heading}
          label={label.toLowerCase()}
          onWord={openWord}
          onNotes={(verse) => setPanel({ kind: "notes", verse })}
          onClose={close}
          onClickCapture={chapterLink}
        />
      )}
      {panel?.kind === "picker" && <BookPicker volume={volume} book={book} chapter={n} onClose={close} onClickCapture={sheetLink} />}
      {panel?.kind === "settings" && <ReadingSettings onClose={close} onClickCapture={sheetLink} />}
    </article>
  );
}
