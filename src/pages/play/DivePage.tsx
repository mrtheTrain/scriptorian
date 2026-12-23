import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Check, X } from "lucide-react";
import { ISSUES_URL } from "../../components/Footer";
import { link, primary, quiet } from "../../components/notebook/shared";
import { Arrived, Intro, outline, panel, WhereKept } from "../../components/play/shared";
import { SOURCE } from "../../lib/dictionary";
import { around, asChoice, choicesFor, loadDive, nextRound, ROUND, wordItem, type Choice, type DiveWord } from "../../lib/dive";
import { parseRef, passagePath } from "../../lib/notebook";
import { dueItems, whenDue, type Progress } from "../../lib/practice";
import { usePractice } from "../../lib/usePractice";
import { useAsync } from "../../lib/useAsync";
import { Breadcrumbs, Loading, PageTitle, Problem } from "../../ui";

const POS = { n: "noun", v: "verb", a: "adjective", d: "adverb" };
type Answered = { word: DiveWord; right: boolean; progress: Progress };

function Question({ word, all, place, again, last, onAnswer, onNext }: { word: DiveWord; all: DiveWord[]; place: string; again: boolean; last: boolean; onAnswer: (right: boolean) => void; onNext: () => void }) {
  const choices = useMemo(() => choicesFor(word, all), [word, all]);
  const [picked, setPicked] = useState<Choice | null>(null);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!picked) return;
    result.current?.focus({ preventScroll: true });
    result.current?.scrollIntoView?.({ block: "nearest" });
  }, [picked]);
  const [before, shown, after] = around(word);

  return (
    <section className={`${panel} space-y-4`}>
      <div>
        <p className="text-xs font-bold tracking-[0.14em] text-amber-700 uppercase dark:text-amber-400">{place}</p>
        <Arrived>
          {word.w} <span className="font-sans text-sm font-normal text-stone-500">{POS[word.pos]}</span>
        </Arrived>
      </div>
      <figure>
        <blockquote className="font-scripture text-lg leading-relaxed">
          {before}
          <strong className="rounded bg-amber-100 px-1 font-bold text-amber-900 dark:bg-amber-900/50 dark:text-amber-100">{shown}</strong>
          {after}
        </blockquote>
        <figcaption className="mt-1.5 text-sm text-stone-500">{word.r}</figcaption>
      </figure>
      <div role="group" aria-label={`What does “${word.f}” mean here?`} className="space-y-2">
        <p className="font-semibold">What does it mean here?</p>
        {choices.map((c) => {
          const chosen = picked === c;
          return (
            <button
              key={c.text}
              disabled={Boolean(picked)}
              onClick={() => (setPicked(c), onAnswer(Boolean(c.right)))}
              className={`flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left ${
                picked && c.right
                  ? "border-emerald-700 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40"
                  : chosen
                    ? "border-stone-500 bg-stone-100 dark:border-stone-400 dark:bg-stone-800"
                    : picked
                      ? "border-stone-200 text-stone-600 dark:border-stone-800 dark:text-stone-400"
                      : "border-stone-300 hover:border-amber-500 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800"
              }`}
            >
              <span className="min-w-0 flex-1">{c.text}</span>
              {picked && c.right && (
                <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                  <Check aria-hidden className="size-4" /> This one
                </span>
              )}
              {chosen && !c.right && (
                <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
                  <X aria-hidden className="size-4" /> Your pick
                </span>
              )}
            </button>
          );
        })}
      </div>
      {picked && (
        <div ref={result} tabIndex={-1} role="status" className="scroll-mb-28 space-y-3 outline-none md:scroll-mb-8">
          <p>
            <span className="font-semibold">{picked.right ? "Yes. " : "Not here. "}</span>
            {picked.right
              ? `That is Webster's meaning for “${word.w}” that fits this verse.`
              : picked.same
                ? `Webster gives “${word.w}” that meaning too, but it isn't the one that fits this verse.`
                : `That is Webster's meaning for “${picked.of}”.`}
            {!picked.right && !again && " You'll see this word once more before the end."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={onNext} className={primary}>
              {last ? "Finish" : "Next word"}
            </button>
            <Link to={`/dictionary/${word.w}`} className={quiet}>
              Everything Webster says
            </Link>
            <Link to={passagePath(parseRef(word.at))} className={quiet}>
              Read the chapter
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

function Summary({ answers, onAgain }: { answers: Answered[]; onAgain: () => void }) {
  const right = answers.filter((a) => a.right).length;
  return (
    <section className={`${panel} space-y-4`}>
      <div>
        <Arrived>{right === answers.length ? "You knew every one" : `You knew ${right} of ${answers.length}`}</Arrived>
        <p className="mt-1 text-stone-600 dark:text-stone-400">The words you missed come back tomorrow, the others a little later. The chapters below are where they live.</p>
      </div>
      <ul className="divide-y divide-stone-200 dark:divide-stone-800">
        {answers.map(({ word, right, progress }) => (
          <li key={word.w} className="py-3 first:pt-0">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3">
              <Link to={`/dictionary/${word.w}`} className="font-display text-lg font-semibold hover:underline">
                {word.w}
              </Link>
              <span className="text-sm text-stone-500">{`${right ? "Known" : "Still new"} · back ${whenDue(progress.due)}`}</span>
            </p>
            <p>{asChoice(word.s)}</p>
            <Link to={passagePath(parseRef(word.at))} className={`${link} text-sm`}>
              Read {word.r}
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button onClick={onAgain} className={primary}>
          Another round
        </button>
        <Link to="/play" className={outline}>
          That's enough for now
        </Link>
      </div>
      <WhereKept />
    </section>
  );
}

/** One round: each word once, and those missed once more at the end. */
function Round({ words, all, onAgain }: { words: DiveWord[]; all: DiveWord[]; onAgain: () => void }) {
  const { keep } = usePractice();
  const [queue, setQueue] = useState(words);
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Answered[]>([]);
  if (at >= queue.length) return <Summary answers={answers} onAgain={onAgain} />;
  const word = queue[at];
  const again = at >= words.length;
  const answer = (right: boolean) => {
    if (again) return; // the first answer is the one that counts
    // A word known at first sight waits three days, not one.
    const progress = keep(wordItem(word), right ? "yes" : "no", 1);
    setAnswers([...answers, { word, right, progress }]);
    if (!right) setQueue([...queue, word]);
  };
  return <Question key={at} word={word} all={all} place={again ? "Once more" : `Word ${at + 1} of ${words.length}`} again={again} last={at === queue.length - 1} onAnswer={answer} onNext={() => setAt(at + 1)} />;
}

function StartOver({ onYes }: { onYes: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure)
    return (
      <button onClick={() => setSure(true)} className={link}>
        Start the words over
      </button>
    );
  return (
    <p role="alert" className="flex flex-wrap gap-x-3">
      <span>Forget which words you've met?</span>
      <button onClick={onYes} autoFocus className="font-semibold text-red-700 hover:underline dark:text-red-400">
        Start over
      </button>
      <button onClick={() => setSure(false)} className="hover:underline">
        Keep them
      </button>
    </p>
  );
}

/** /play/dive: old words, met in their verses. */
export default function DivePage() {
  const { items, letGo } = usePractice();
  const { data: all, error } = useAsync(loadDive, []);
  const [round, setRound] = useState<{ n: number; words: DiveWord[] } | null>(null);
  if (error) return <Problem>The words couldn't be loaded. Please check your connection and try again.</Problem>;
  if (!all || !items) return <Loading />;

  const begin = () => {
    setRound({ n: (round?.n ?? 0) + 1, words: nextRound(all, items) });
    window.scrollTo?.(0, 0);
  };
  const met = all.filter((w) => items[wordItem(w)]).length;
  const due = dueItems(items, "word").length;
  return (
    <div className="space-y-5">
      <PageTitle>Dictionary Dive</PageTitle>
      <div>
        <Breadcrumbs items={[{ label: "Play", to: "/play" }, { label: "Dictionary Dive" }]} />
        {round ? (
          <h1 className="font-display text-3xl font-semibold">Dictionary Dive</h1>
        ) : (
          <Intro title="Dictionary Dive">Many words in the scriptures have changed their meaning since Joseph Smith's day. Read each one in its verse and pick what it meant then.</Intro>
        )}
      </div>
      {round ? (
        <Round key={round.n} words={round.words} all={all} onAgain={begin} />
      ) : (
        <>
          <section className={`${panel} space-y-3`}>
            <p>
              {met ? `You've met ${met} of ${all.length} words${due ? `, and ${due} ${due === 1 ? "is" : "are"} ready to see again` : ""}.` : `There are ${all.length} words here, ${ROUND} at a time.`}
            </p>
            <button onClick={begin} className={primary}>
              {met ? "Dive in again" : "Dive in"}
            </button>
          </section>
          <section className="space-y-2 text-sm text-stone-600 dark:text-stone-400">
            <h2 className="font-display text-lg font-semibold text-stone-800 dark:text-stone-200">About the words</h2>
            <p>
              Every meaning offered, right or wrong, is in Noah Webster's own words, from his{" "}
              <Link to="/dictionary" className={link}>
                {SOURCE.title}
              </Link>{" "}
              (1828). Which of his meanings fits a verse is a judgment. An AI chose these by reading each verse beside Webster's entry, and a person hasn't checked them all, so weigh them for yourself, and please{" "}
              <a href={ISSUES_URL} target="_blank" rel="noreferrer" className={link}>
                tell us
              </a>{" "}
              if one seems wrong.
            </p>
            {met > 0 && (
              <StartOver onYes={() => letGo(all.map(wordItem).filter((i) => items[i]))} />
            )}
          </section>
          <WhereKept />
        </>
      )}
    </div>
  );
}
