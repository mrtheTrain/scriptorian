import { Link } from "react-router";
import { ChevronRight, Shell, Sprout, type LucideIcon } from "lucide-react";
import { Intro, WhereKept } from "../../components/play/shared";
import { dueItems } from "../../lib/practice";
import { usePractice } from "../../lib/usePractice";
import { PageTitle } from "../../ui";

function Game({ to, title, icon: Icon, note, children }: { to: string; title: string; icon: LucideIcon; note?: string; children: string }) {
  return (
    <Link to={to} className="group flex items-start gap-4 rounded-2xl border border-stone-200 bg-white/80 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md motion-reduce:transform-none sm:p-5 dark:border-stone-800 dark:bg-stone-900/80 dark:hover:border-amber-700">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
        <Icon className="size-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-xl font-semibold group-hover:text-amber-800 dark:group-hover:text-amber-300">{title}</span>
        <span className="mt-0.5 block text-stone-600 dark:text-stone-400">{children}</span>
        {note && <span className="mt-2 block text-sm font-semibold text-amber-800 dark:text-amber-300">{note}</span>}
      </span>
      <ChevronRight aria-hidden className="mt-3 size-5 shrink-0 text-stone-400" />
    </Link>
  );
}

/** /play: the ways to learn by playing. */
export default function PlayPage() {
  const { items } = usePractice();
  const [passages, words] = [items ? dueItems(items, "verse").length : 0, items ? dueItems(items, "word").length : 0];
  return (
    <div className="space-y-5">
      <PageTitle>Play</PageTitle>
      <Intro title="Play">Learn a passage by heart, or find out what old words meant. A few minutes is plenty.</Intro>
      <div className="space-y-3">
        <Game to="/play/memorize" title="Memorize" icon={Sprout} note={passages ? `${passages} ${passages === 1 ? "passage is" : "passages are"} ready to go over again` : undefined}>
          Choose a verse and watch its words fade, a few at a time, until you can say it on your own.
        </Game>
        <Game to="/play/dive" title="Dictionary Dive" icon={Shell} note={words ? `${words} ${words === 1 ? "word is" : "words are"} ready to see again` : undefined}>
          Meet a word in its verse and pick what it meant in Joseph Smith's day.
        </Game>
      </div>
      <WhereKept />
    </div>
  );
}
