import { useMemo, useRef, useState } from "react";
import { quiet } from "../notebook/shared";
import { firstLetter, splitWords, typedLetter } from "../../lib/memorize";

/**
 * Says a passage back by typing the first letter of each word. A wrong letter gets a second try, then the word is
 * shown, so one slip never puts the rest out of step. `onDone` gets how many words needed help.
 */
export default function FirstLetters({ verses, first, onDone }: { verses: string[]; first: number; onDone: (missed: number) => void }) {
  const split = useMemo(() => verses.map(splitWords), [verses]);
  const words = useMemo(() => split.flatMap((parts) => parts.filter((_, i) => i % 2)), [split]);
  const [at, setAt] = useState(0);
  const [missed, setMissed] = useState<ReadonlySet<number>>(new Set());
  const [said, setSaid] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const before = useRef("");

  const next = (slips: ReadonlySet<number>) => {
    setMissed(slips);
    setAt(at + 1);
    if (at + 1 === words.length) onDone(slips.size);
  };
  const type = (key: string) => {
    if (!/[\p{L}\p{N}]/u.test(key)) return;
    if (firstLetter(key) === firstLetter(words[at])) {
      setSaid(words[at]);
      next(missed);
    } else if (missed.has(at)) {
      setSaid(`The word was “${words[at]}”.`);
      next(missed);
    } else {
      setMissed(new Set(missed).add(at));
      setSaid("Not that letter. Try once more.");
    }
  };
  const help = () => {
    setSaid(`The word was “${words[at]}”.`);
    next(new Set(missed).add(at));
    input.current?.focus();
  };

  let n = -1;
  return (
    <div className="space-y-3">
      <div aria-hidden className="min-h-24 space-y-2 rounded-xl bg-stone-100/80 px-4 py-3 font-scripture text-lg leading-loose sm:text-xl sm:leading-loose dark:bg-stone-800/60" onClick={() => input.current?.focus()}>
        {split.map((parts, v) => {
          const begins = n + 1;
          const shown = parts.map((part, i) => {
            if (i % 2 === 0) return n < at - 1 || (n === at - 1 && i > 0) ? part : "";
            const k = ++n;
            if (k >= at) return "";
            return missed.has(k) ? (
              <span key={i} className="border-b-2 border-amber-600 dark:border-amber-500">
                {part}
              </span>
            ) : (
              <span key={i}>{part}</span>
            );
          });
          return begins <= at ? (
            <p key={v}>
              {verses.length > 1 && <span className="mr-1.5 align-super font-sans text-xs font-bold text-amber-700 dark:text-amber-400">{first + v}</span>}
              {shown}
              {at <= n && <span className="ml-0.5 inline-block h-[1.1em] w-0.5 translate-y-0.5 bg-amber-600 dark:bg-amber-500" />}
            </p>
          ) : null;
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          autoFocus
          value=""
          onChange={(e) => {
            const letter = typedLetter(e.target.value, before.current);
            before.current = e.target.value;
            if (!(e.nativeEvent as InputEvent).inputType?.startsWith("delete")) type(letter);
          }}
          aria-label="First letter of the next word"
          placeholder="First letter"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="w-32 rounded-xl border border-stone-300 bg-white px-3 py-2 focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950/40"
        />
        <button onClick={help} className={quiet}>
          Show this word
        </button>
        <span className="text-sm text-stone-500">{`${at} of ${words.length} words`}</span>
      </div>
      <p aria-live="polite" className="min-h-5 text-sm text-stone-600 dark:text-stone-400">
        {said}
      </p>
    </div>
  );
}
