import { useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Square, Volume2 } from "lucide-react";
import FirstLetters from "../../components/play/FirstLetters";
import { Arrived, Growth, outline, panel, WhereKept } from "../../components/play/shared";
import { primary, quiet } from "../../components/notebook/shared";
import { countWords, howWell, isHidden, MAX_VERSES, passageAt, splitWords, STAGES } from "../../lib/memorize";
import { itemLabel, passageLabel, passagePath, verseItem, type Passage } from "../../lib/notebook";
import { dueItems, whenDue, type How, type Progress } from "../../lib/practice";
import { usePractice } from "../../lib/usePractice";
import { canReadAloud, useReadAloud } from "../../lib/readAloud";
import { loadBook } from "../../lib/scriptures";
import { loadVerseIndex, type VerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Breadcrumbs, Loading, PageTitle, Problem } from "../../ui";

/** A hidden word keeps its place on the line, so the passage doesn't move as it fades. A tap shows it. */
function Blank({ word, letter, onPeek }: { word: string; letter?: boolean; onPeek: () => void }) {
  const shown = letter ? word.charAt(0) : "";
  return (
    // Not a button: a passage would have a hundred of them. The keyboard's way to look is "Show the words" below.
    <span onClick={onPeek} className="cursor-pointer rounded-sm border-b-2 border-dotted border-amber-600/70 dark:border-amber-500/70">
      <span className="sr-only">{letter ? `${shown}, blank` : "blank"}</span>
      <span aria-hidden>
        {shown}
        <span className="invisible">{word.slice(shown.length)}</span>
      </span>
    </span>
  );
}

function PassageText({ passage, verses, hide = 0, letters, start = 0 }: { passage: Passage; verses: string[]; hide?: number; letters?: boolean; start?: number }) {
  const [peeked, setPeeked] = useState<ReadonlySet<number>>(new Set());
  let word = -1;
  return (
    <div className="space-y-2 font-scripture text-lg leading-loose sm:text-xl sm:leading-loose">
      {verses.map((text, v) => (
        <p key={v}>
          {verses.length > 1 && <span className="mr-1.5 align-super font-sans text-xs font-bold text-amber-700 dark:text-amber-400">{passage.verse + v}</span>}
          {splitWords(text).map((part, i) => {
            if (i % 2 === 0) return part;
            const n = ++word;
            return isHidden(n, hide, start) && !peeked.has(n) ? <Blank key={i} word={part} letter={letters} onPeek={() => setPeeked(new Set(peeked).add(n))} /> : <span key={i}>{part}</span>;
          })}
        </p>
      ))}
    </div>
  );
}

function Listen({ verses }: { verses: string[] }) {
  const { verse, start, stop } = useReadAloud(verses);
  return (
    <button onClick={() => (verse ? stop() : start())} className={`${quiet} flex items-center gap-1.5`}>
      {verse ? <Square aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}
      {verse ? "Stop" : "Listen"}
    </button>
  );
}

/** Makes one verse a passage: "through verse 23". */
function Through({ passage, last }: { passage: Passage; last: number }) {
  const navigate = useNavigate();
  const { volume, book, chapter, verse, end } = passage;
  const ends = Array.from({ length: Math.min(MAX_VERSES, last - verse + 1) }, (_, i) => verse + i);
  if (ends.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400">
      Learn through verse
      <select
        value={end}
        onChange={(e) => navigate(`/play/memorize/${verseItem(volume, book, chapter, verse, Number(e.target.value)).slice("verse:".length)}`, { replace: true })}
        className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
      >
        {ends.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </label>
  );
}

const WELL: Record<How, [title: string, text: string]> = {
  yes: ["You know it", "It's yours. Letting it rest a while and then coming back is what makes it stay."],
  almost: ["Nearly there", "Most of it is with you already. One more look tomorrow will help it settle."],
  no: ["A good beginning", "This is how it grows. Come back to it tomorrow and it will be easier."],
};

function Done({ how, progress, passage, index, onAgain, children }: { how: How; progress: Progress; passage: Passage; index: VerseIndex; onAgain: () => void; children: ReactNode }) {
  const { items } = usePractice();
  const item = verseItem(passage.volume, passage.book, passage.chapter, passage.verse, passage.end);
  const next = items && dueItems(items, "verse").find((i) => i !== item && passageAt(i.slice("verse:".length), index));
  const [title, text] = WELL[how];
  return (
    <section className={`${panel} space-y-4`}>
      <div>
        <Arrived>{title}</Arrived>
        <p className="mt-1 text-stone-600 dark:text-stone-400">{text}</p>
        <p className="mt-2 font-medium">{`It will be ready to go over again ${whenDue(progress.due)}.`}</p>
      </div>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        {next && (
          <Link to={`/play/memorize/${next.slice("verse:".length)}`} className={primary}>
            Next: {itemLabel(next, index)}
          </Link>
        )}
        <Link to={passagePath(passage)} className={next ? outline : primary}>
          Read it in its chapter
        </Link>
        <button onClick={onAgain} className={quiet}>
          Go through it again
        </button>
        <Link to="/play/memorize" className={quiet}>
          Your passages
        </Link>
      </div>
      <WhereKept />
    </section>
  );
}

function Practice({ passage, verses, last, index, known }: { passage: Passage; verses: string[]; last: number; index: VerseIndex; known?: Progress }) {
  const { keep } = usePractice();
  // A passage learned before is asked for from memory straight away; the steps are there if it has slipped.
  const [stage, setStage] = useState(known ? STAGES.length - 1 : 0);
  const [moved, setMoved] = useState(false);
  const [start, setStart] = useState(Math.random);
  const [showAll, setShowAll] = useState(false);
  const [typing, setTyping] = useState(false);
  const [done, setDone] = useState<{ how: How; progress: Progress } | null>(null);
  const total = useMemo(() => verses.reduce((n, t) => n + countWords(t), 0), [verses]);

  const s = STAGES[stage];
  const final = stage === STAGES.length - 1;
  const go = (to: number) => (setStage(to), setMoved(true), setShowAll(false), setTyping(false));
  const finish = (how: How) => setDone({ how, progress: keep(verseItem(passage.volume, passage.book, passage.chapter, passage.verse, passage.end), how) });

  if (done)
    return (
      <Done {...done} passage={passage} index={index} onAgain={() => (setDone(null), setStart(Math.random()), go(0))}>
        <PassageText passage={passage} verses={verses} />
      </Done>
    );

  const step = `Step ${stage + 1} of ${STAGES.length}`;
  return (
    <section className={`${panel} space-y-4`}>
      <div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold tracking-[0.14em] text-amber-700 uppercase dark:text-amber-400">{step}</span>
          <span aria-hidden className="flex gap-1">
            {STAGES.map((_, i) => (
              <span key={i} className={`h-1.5 w-5 rounded-full ${i <= stage ? "bg-amber-600 dark:bg-amber-500" : "bg-stone-200 dark:bg-stone-700"}`} />
            ))}
          </span>
        </div>
        {moved ? <Arrived key={stage}>{s.name}</Arrived> : <h2 className="font-display text-2xl font-semibold">{s.name}</h2>}
        <p className="text-stone-600 dark:text-stone-400">{final && typing ? "Type the first letter of each word, and the word appears." : s.say}</p>
      </div>

      {!final ? (
        <PassageText key={`${stage}-${showAll}`} passage={passage} verses={verses} hide={showAll ? 0 : s.hide} letters={s.letters} start={start} />
      ) : typing ? (
        <FirstLetters verses={verses} first={passage.verse} onDone={(missed) => finish(howWell(missed, total))} />
      ) : showAll ? (
        <PassageText passage={passage} verses={verses} />
      ) : (
        <p className="rounded-xl bg-stone-100/80 px-4 py-6 text-center font-scripture text-lg dark:bg-stone-800/60">{`Say ${passageLabel(passage, index)}, aloud or in your heart.`}</p>
      )}

      {final && showAll && !typing && (
        <div role="group" aria-label="How did it go?" className="space-y-2">
          <p className="font-semibold">How did it go?</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => finish("yes")} className={primary}>
              I had it
            </button>
            <button onClick={() => finish("almost")} className={outline}>
              Almost
            </button>
            <button onClick={() => finish("no")} className={outline}>
              Not yet
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!final && (
          <button onClick={() => go(stage + 1)} className={primary}>
            {stage === 0 ? "I've read it" : "Next step"}
          </button>
        )}
        {final && !showAll && !typing && (
          <>
            <button onClick={() => setShowAll(true)} className={primary}>
              Check myself
            </button>
            <button onClick={() => setTyping(true)} className={outline}>
              Type first letters instead
            </button>
          </>
        )}
        {!final && s.hide > 0 && (
          <button onClick={() => setShowAll(!showAll)} aria-pressed={showAll} className={quiet}>
            {showAll ? "Hide the words" : "Show the words"}
          </button>
        )}
        {final && known && !moved ? (
          <button onClick={() => go(0)} className={quiet}>
            Read it first
          </button>
        ) : (
          stage > 0 && (
            <button onClick={() => go(stage - 1)} className={quiet}>
              Step back
            </button>
          )
        )}
        {stage === 0 && canReadAloud && <Listen verses={verses} />}
      </div>
      {stage === 0 && !known && <Through passage={passage} last={last} />}
      {!final && s.hide > 0 && !s.letters && <p className="text-sm text-stone-500">Stuck on a word? Tap its blank.</p>}
    </section>
  );
}

/** /play/memorize/bofm.alma.32.21-23: learning one passage, or going over it again. */
export default function PracticePage() {
  const { ref = "" } = useParams();
  const { items } = usePractice();
  const { data: index, error } = useAsync(loadVerseIndex, []);
  const passage = index && passageAt(ref, index);
  const book = useAsync(async () => (passage ? loadBook(passage.volume, passage.book) : null), [passage?.volume, passage?.book]);
  const chapter = passage && book.data?.id === passage.book ? book.data.chapters[passage.chapter - 1]?.verses : undefined;
  const verses = useMemo(() => (passage && chapter ? chapter.slice(passage.verse - 1, passage.end) : []), [chapter, passage?.verse, passage?.end]);
  // What was known when the page opened: finishing a round mustn't start another.
  const opened = useRef<{ ref: string; known?: Progress } | null>(null);
  if (items && opened.current?.ref !== ref) opened.current = { ref, known: items[`verse:${ref}`] };

  if (error || book.error) return <Problem>That passage couldn't be loaded. Please check your connection and try again.</Problem>;
  if (index && !passage)
    return (
      <div className="space-y-4">
        <PageTitle>Memorize</PageTitle>
        <h1 className="font-display text-3xl font-semibold">Memorize</h1>
        <Problem>{`There's no such passage to learn here. It may not exist, or be longer than ${MAX_VERSES} verses.`}</Problem>
        <Link to="/play/memorize" className="font-semibold text-amber-800 hover:underline dark:text-amber-300">
          Choose a verse
        </Link>
      </div>
    );
  if (!passage || !verses.length || !items || !chapter) return <Loading />;

  const label = passageLabel(passage, index);
  const now = items[`verse:${ref}`];
  return (
    <div className="space-y-4">
      <PageTitle>{`Memorize ${label}`}</PageTitle>
      <div>
        <Breadcrumbs items={[{ label: "Play", to: "/play" }, { label: "Memorize", to: "/play/memorize" }, { label }]} />
        <h1 className="font-display text-3xl font-semibold">{label}</h1>
        {now && <Growth progress={now} />}
      </div>
      <Practice key={ref} passage={passage} verses={verses} last={chapter.length} index={index!} known={opened.current?.known} />
    </div>
  );
}
