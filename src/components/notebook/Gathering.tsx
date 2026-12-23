import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Check, Waypoints } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { gather, letGo, useGathering } from "../../lib/drafts";
import { allTags, connectionsWith, deleteConnection, MAX_ITEMS, sameItem, saveConnection, useNotebook } from "../../lib/notebook";
import { ConnectionView } from "./ConnectionEditor";
import { link } from "./shared";

const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"} gathered`;

/**
 * Adds something to the connection being gathered, or takes it out again. `along` comes with it: the verse a
 * word was tapped in, the verse a related verse was found from.
 */
export function ConnectButton({ item, along, name, className = "" }: { item: string | null; along?: string; /** What is being connected, for a screen reader. */ name: string; className?: string }) {
  const { available } = useAuth();
  const { items } = useGathering();
  const [full, setFull] = useState(false);
  if (!available || !item) return null;
  const on = items.some((i) => sameItem(i, item));
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Connect ${name}`}
      onClick={() => (on ? letGo(item) : setFull(!gather(along ? [along, item] : [item])))}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
        on ? "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-100" : "border-stone-300 hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800"
      } ${className}`}
    >
      {on ? <Check aria-hidden className="size-3.5" /> : <Waypoints aria-hidden className="size-3.5 text-amber-700 dark:text-amber-400" />}
      {full && !on ? `Full (${MAX_ITEMS})` : on ? "Gathered" : "Connect"}
    </button>
  );
}

/** Inside a panel: how much is gathered, and the way to finish. */
export function GatheredBar({ onFinish }: { onFinish: () => void }) {
  const { items } = useGathering();
  if (!items.length) return null;
  return (
    <div className="-mx-4 -mt-2 mb-2 flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-sm dark:border-amber-900/60 dark:bg-amber-950/40">
      <span aria-live="polite">{things(items.length)}</span>
      <button onClick={onFinish} className="rounded-full px-2 py-1 font-semibold text-amber-800 hover:underline dark:text-amber-300">
        {items.length > 1 ? "Finish connection" : "Add more"}
      </button>
    </div>
  );
}

/**
 * While something is gathered, a small reminder at the foot of every page, so the reader can go on looking and
 * come back to it. It steps aside for the reader's own bars and panels (`[data-bar]`, `.sheet` in index.css).
 */
export function ConnectPill({ onOpen }: { /** Opens the panel; a link to the page without it. */ onOpen?: () => void }) {
  const { items } = useGathering();
  if (!items.length) return null;
  const look =
    "pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full border border-amber-300 bg-white/95 px-4 text-sm font-semibold whitespace-nowrap shadow-lg backdrop-blur hover:bg-amber-50 dark:border-amber-800 dark:bg-stone-900/95 dark:hover:bg-stone-800";
  const inside = (
    <>
      <Waypoints aria-hidden className="size-4 text-amber-700 dark:text-amber-400" />
      {things(items.length)}
      <span className="sr-only">, finish the connection</span>
    </>
  );
  return (
    <div className="connect-pill pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex justify-center px-16 md:bottom-6">
      {onOpen ? (
        <button onClick={onOpen} className={look}>
          {inside}
        </button>
      ) : (
        <Link to="/notebook/connect" className={look}>
          {inside}
        </Link>
      )}
    </div>
  );
}

/** How many connections a page shows before its own content; the rest on asking. */
const FIRST = 2;

/** The reader's saved connections with something in them: on its page, or in a verse's notes. Nothing when there are none. */
export function YourConnections({ item, heading }: { item: string | null; heading?: ReactNode }) {
  const { user } = useAuth();
  const notebook = useNotebook(user?.uid);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  const list = notebook && item ? connectionsWith(notebook.connections, item) : [];
  if (!user || !notebook || !list.length) return null;
  const known = allTags(notebook).map(([t]) => t);
  const act = (write: Promise<unknown>) => void write.catch(() => mounted.current && setFailed(true));
  return (
    <section aria-label="Your connections" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        {heading ?? <h2 className="font-display text-lg font-semibold">Your connections</h2>}
        <Link to="/notebook?show=connections" className={`text-sm ${link}`}>
          All of them
        </Link>
      </div>
      {failed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          That change couldn't be saved. Please try again.
        </p>
      )}
      <ul className="space-y-3">
        {list.slice(0, all ? undefined : FIRST).map((c) => (
          <li key={c.id} className="rounded-xl border border-stone-200 p-3.5 dark:border-stone-700">
            <ConnectionView connection={c} known={known} onSave={(next) => act(saveConnection(user.uid, next, c.id))} onDelete={() => act(deleteConnection(user.uid, c.id))} />
          </li>
        ))}
      </ul>
      {!all && list.length > FIRST && (
        <button onClick={() => setAll(true)} className={`text-sm ${link}`}>
          Show {list.length - FIRST} more
        </button>
      )}
    </section>
  );
}
