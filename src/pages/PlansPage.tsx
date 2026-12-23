import { useState } from "react";
import { Link } from "react-router";
import { Check, Flame, Trash2 } from "lucide-react";
import { useAuth } from "../lib/auth";
import { soon } from "../lib/firebase";
import { loadLibrary, type Library } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";
import { DAY_CHOICES, dayChapters, deletePlan, markDay, planId, planStatus, savePlan, scopeChapters, scopeTitle, stepLabel, streak, today, usePlans, type Plan } from "../lib/plans";
import { Loading, PageTitle, Problem } from "../ui";

const button = "rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60 dark:bg-amber-600 dark:hover:bg-amber-500";
const field = "rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900";

/** One plan: today's reading, progress, streak. */
function PlanCard({ plan, lib, uid }: { plan: Plan; lib: Library; uid: string }) {
  const chapters = scopeChapters(lib, plan.scope);
  const s = planStatus(plan, chapters);
  const reading = s.next === undefined ? [] : dayChapters(chapters, plan.days, s.next);
  const days = streak(plan.log);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const act = async (f: () => Promise<void>) => {
    setBusy(true);
    try {
      await f();
    } finally {
      setBusy(false);
    }
  };
  const pct = Math.round((s.finished / s.total) * 100);

  return (
    <li className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">{scopeTitle(lib, plan.scope)}</h2>
          <p className="text-sm text-stone-500">
            {s.total} days · started {new Date(plan.start + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
          </p>
        </div>
        {days > 0 && (
          <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-sm font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" title="Days in a row">
            <Flame aria-hidden className="size-4" /> {days} {days === 1 ? "day" : "days"}
          </span>
        )}
      </div>
      <div className="mt-3 h-2 rounded-full bg-stone-100 dark:bg-stone-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
        <div className="h-2 rounded-full bg-amber-600 dark:bg-amber-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
        {s.finished} of {s.total} days read
        {!s.complete && (s.behind > 1 ? ` · ${s.behind - 1} behind the calendar, no hurry` : s.behind < 0 ? ` · ${-s.behind} ahead` : " · on pace")}
      </p>
      {s.complete ? (
        <p className="mt-3 font-medium">Finished. Well done.</p>
      ) : (
        <div className="mt-3 rounded-xl bg-stone-50 p-3 dark:bg-stone-800/60">
          <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Day {s.next! + 1}</p>
          <p className="mt-0.5 font-display text-lg font-semibold">{stepLabel(reading)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Link to={`/${reading[0].volume}/${reading[0].book}/${reading[0].chapter}`} className="rounded-xl border border-amber-600 px-3 py-1.5 text-sm font-semibold text-amber-800 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-stone-800">
              Read
            </Link>
            <button disabled={busy} onClick={() => act(() => soon(markDay(uid, plan, s.next!, true)))} className={`${button} flex items-center gap-1.5`}>
              <Check aria-hidden className="size-4" /> Mark read
            </button>
          </div>
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-sm">
        {s.finished > 0 ? (
          <button
            disabled={busy}
            onClick={() => act(() => soon(markDay(uid, plan, Math.max(...plan.done), false)))}
            className="text-stone-500 hover:underline"
          >
            Undo last day
          </button>
        ) : (
          <span />
        )}
        {confirm ? (
          <span className="flex items-center gap-2">
            <span className="text-stone-600 dark:text-stone-400">Remove this plan?</span>
            <button onClick={() => act(() => soon(deletePlan(uid, plan.id)))} className="font-semibold text-red-700 hover:underline dark:text-red-400">
              Remove
            </button>
            <button onClick={() => setConfirm(false)} className="text-stone-500 hover:underline">
              Keep
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirm(true)} className="flex items-center gap-1 text-stone-500 hover:underline" aria-label={`Remove the ${scopeTitle(lib, plan.scope)} plan`}>
            <Trash2 aria-hidden className="size-4" /> Remove
          </button>
        )}
      </div>
    </li>
  );
}

/** Start a plan: a volume or one book, over a number of days. */
function NewPlan({ lib, uid, taken }: { lib: Library; uid: string; taken: Set<string> }) {
  const [volume, setVolume] = useState(lib.volumes.find((v) => v.id === "bofm")?.id ?? lib.volumes[0].id);
  const [book, setBook] = useState("");
  const [days, setDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const scope = book ? `${volume}/${book}` : volume;
  const chapters = scopeChapters(lib, scope).length;
  const vol = lib.volumes.find((v) => v.id === volume)!;
  const choices = [...new Set([...DAY_CHOICES.filter((d) => d < chapters), chapters])];
  const n = Math.min(days, chapters);
  const exists = taken.has(planId(scope));

  return (
    <section className="rounded-2xl border border-dashed border-stone-300 p-4 dark:border-stone-700">
      <h2 className="font-display text-xl font-semibold">Start a plan</h2>
      <div className="mt-3 flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          Read
          <select value={volume} onChange={(e) => (setVolume(e.target.value), setBook(""))} className={field}>
            {lib.volumes.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Book
          <select value={book} onChange={(e) => setBook(e.target.value)} className={field}>
            <option value="">The whole volume</option>
            {vol.books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          In
          <select value={n} onChange={(e) => setDays(Number(e.target.value))} className={field}>
            {choices.map((d) => (
              <option key={d} value={d}>
                {d === chapters ? `${d} days (a ${vol.chapterLabel.toLowerCase()} a day)` : `${d} days`}
              </option>
            ))}
          </select>
        </label>
        <button
          disabled={busy || exists}
          onClick={async () => {
            setBusy(true);
            await soon(savePlan(uid, { id: planId(scope), scope, days: n, start: today(), done: [], log: [] })).finally(() => setBusy(false));
          }}
          className={button}
        >
          Start
        </button>
      </div>
      <p className="mt-2 text-sm text-stone-500">
        {exists ? "You already have this plan." : `${chapters} ${chapters === 1 ? "chapter" : "chapters"}, about ${Math.ceil(chapters / n)} a day.`}
      </p>
    </section>
  );
}

/** Study plans: read a volume or book over a set number of days, with progress and a streak. */
export default function PlansPage() {
  const { user, ready, available, signIn } = useAuth();
  const plans = usePlans(user?.uid);
  const lib = useAsync(loadLibrary, []);

  if (!available) return <p className="text-stone-600 dark:text-stone-400">Sign-in isn't set up on this copy of Scriptorian.</p>;
  if (!ready || lib.loading) return <Loading />;
  if (lib.error || !lib.data) return <Problem>The list of books couldn't be loaded. Please reload the page.</Problem>;

  return (
    <div className="space-y-5">
      <div>
        <PageTitle>Study plans</PageTitle>
        <h1 className="font-display text-3xl font-semibold">Study plans</h1>
        <p className="mt-1 text-stone-600 dark:text-stone-400">Read a volume or a book a little each day. Your plans are kept with your account, just for you.</p>
      </div>
      {!user ? (
        <button onClick={signIn} className="rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700">
          Sign in to start a plan
        </button>
      ) : !plans ? (
        <Loading />
      ) : (
        <>
          {plans.length > 0 && (
            <ul className="space-y-4">
              {plans.map((p) => (
                <PlanCard key={p.id} plan={p} lib={lib.data!} uid={user.uid} />
              ))}
            </ul>
          )}
          <NewPlan lib={lib.data} uid={user.uid} taken={new Set(plans.map((p) => p.id))} />
        </>
      )}
    </div>
  );
}
