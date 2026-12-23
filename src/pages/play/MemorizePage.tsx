import { useId, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Growth, Intro, panel, WhereKept } from "../../components/play/shared";
import { DeleteButton, field, primary } from "../../components/notebook/shared";
import { DAILY_VERSES } from "../../lib/daily";
import { MAX_VERSES, passageAt } from "../../lib/memorize";
import { itemLabel, verseItem } from "../../lib/notebook";
import { dueItems, type Practice } from "../../lib/practice";
import { usePractice } from "../../lib/usePractice";
import { parseReference, referencesIn } from "../../lib/reference";
import { loadVerseIndex, type VerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Breadcrumbs, Loading, PageTitle, Problem } from "../../ui";

const practicePath = (item: string) => `/play/memorize/${item.slice("verse:".length)}`;

/** Where a typed reference leads, or what to say about it. */
function find(typed: string, index: VerseIndex): { item: string } | { problem: string } {
  const books = index.layout.books;
  const range = referencesIn(typed, books).find((r) => r.verse);
  const r = range ?? parseReference(typed, books);
  if (!r) return { problem: "That doesn't look like a reference. Try “Alma 32:21” or “John 14:26-27”." };
  if (r.problem) return { problem: r.problem };
  if (!r.chapter || !r.verse) return { problem: `Which verse of ${r.book.t}${r.chapter ? ` ${r.chapter}` : ""}? Try “${r.book.t} ${r.chapter ?? 1}:1”.` };
  const item = verseItem(r.book.v, r.book.b, r.chapter, r.verse, range?.end);
  return passageAt(item.slice("verse:".length), index) ? { item } : { problem: `That's a long one. Try up to ${MAX_VERSES} verses at a time.` };
}

function Add({ index }: { index: VerseIndex }) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const navigate = useNavigate();
  const id = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return;
    const found = find(typed, index);
    if ("problem" in found) setProblem(found.problem);
    else navigate(practicePath(found.item));
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor={id} className="block font-semibold">
        Which verse would you like to learn?
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={typed}
          onChange={(e) => (setTyped(e.target.value), setProblem(""))}
          placeholder="Alma 32:21"
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-invalid={Boolean(problem)}
          autoComplete="off"
          className={field}
        />
        <button className={`${primary} shrink-0`}>Begin</button>
      </div>
      {problem && (
        <p id={`${id}-problem`} role="alert" className="text-sm">
          {problem}
        </p>
      )}
    </form>
  );
}

function Passages({ items, list, index, onRemove }: { items: Practice; list: string[]; index: VerseIndex; onRemove: (item: string) => void }) {
  return (
    <ul className="divide-y divide-stone-200 dark:divide-stone-800">
      {list.map((item) => (
        <li key={item} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
          <div>
            <Link to={practicePath(item)} className="font-display text-lg font-semibold hover:text-amber-800 hover:underline dark:hover:text-amber-300">
              {itemLabel(item, index)}
            </Link>
            <div>
              <Growth progress={items[item]} />
            </div>
          </div>
          <div className="text-sm">
            <DeleteButton what="passage" verb="Remove" onDelete={() => onRemove(item)} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** /play/memorize: the passages being learned, those ready today first, and a place to begin another. */
export default function MemorizePage() {
  const { items, letGo } = usePractice();
  const { data: index, error } = useAsync(loadVerseIndex, []);
  if (error) return <Problem>The list of books couldn't be loaded. Please reload the page.</Problem>;
  if (!index || !items) return <Loading />;

  const due = dueItems(items, "verse");
  const later = Object.keys(items)
    .filter((i) => i.startsWith("verse:") && !due.includes(i) && passageAt(i.slice("verse:".length), index))
    .sort((a, b) => items[a].due.localeCompare(items[b].due));
  const ready = due.filter((i) => passageAt(i.slice("verse:".length), index));
  const ideas = DAILY_VERSES.map(([v, b, c, n]) => verseItem(v, b, c, n)).filter((i) => !items[i]);
  // A few from different volumes, a fresh handful as those are learned.
  const some = ideas.filter((_, i) => i % Math.max(1, Math.floor(ideas.length / 6)) === 0).slice(0, 6);

  return (
    <div className="space-y-5">
      <PageTitle>Memorize</PageTitle>
      <div>
        <Breadcrumbs items={[{ label: "Play", to: "/play" }, { label: "Memorize" }]} />
        <Intro title="Memorize">A passage's words fade a few at a time until you can say it on your own. Then it comes back after a day, three days, a week, and further apart as it takes root.</Intro>
      </div>
      {ready.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 shadow-sm sm:p-5 dark:border-amber-800/70 dark:bg-amber-950/40">
          <h2 className="mb-3 font-display text-xl font-semibold">Ready to go over again</h2>
          <Passages items={items} list={ready} index={index} onRemove={(i) => letGo([i])} />
        </section>
      )}
      <section className={panel}>
        <Add index={index} />
        {some.length > 0 && (
          <div className="mt-4">
            <p className="text-sm text-stone-600 dark:text-stone-400">Or start with one of these:</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {some.map((i) => (
                <li key={i}>
                  <Link to={practicePath(i)} className="block rounded-full border border-stone-300 px-3 py-1.5 text-sm font-medium hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800">
                    {itemLabel(i, index)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      {later.length > 0 && (
        <section className={panel}>
          <h2 className="mb-3 font-display text-xl font-semibold">Growing</h2>
          <Passages items={items} list={later} index={index} onRemove={(i) => letGo([i])} />
        </section>
      )}
      <p className="text-sm text-stone-600 dark:text-stone-400">While you read, tap a verse's number and choose “Learn” to begin it here.</p>
      <WhereKept />
    </div>
  );
}
