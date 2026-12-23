import { useState, type ReactNode } from "react";
import { useAuth } from "../../lib/auth";

/** The notebook's buttons and fields. */
export const primary = "rounded-full bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50 dark:bg-amber-600 dark:hover:bg-amber-500 dark:disabled:hover:bg-amber-600";
export const quiet = "rounded-full px-3 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800";
export const field = "w-full rounded-xl border border-stone-300 bg-white px-3 py-2 focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950/40";
export const link = "font-medium text-amber-700 hover:underline dark:text-amber-400";

/** Asks a signed-out reader to sign in, saying why. */
export function SignInFirst({ children }: { children: ReactNode }) {
  const { signIn } = useAuth();
  const [failed, setFailed] = useState(false);
  return (
    <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm dark:border-amber-900/60 dark:bg-amber-950/30">
      <p>{children}</p>
      <button onClick={() => (setFailed(false), signIn().catch((e: { code?: string }) => setFailed(!/popup-closed|cancelled-popup/.test(e?.code ?? ""))))} className={primary}>
        Sign in with Google
      </button>
      {failed && <p role="alert">Sign-in didn't open. Check your connection, or that pop-up windows are allowed.</p>}
    </div>
  );
}

/** "Delete", then "Delete this note? Delete · Keep". `verb` for something that isn't the reader's to delete ("Remove"). */
export function DeleteButton({ what, verb = "Delete", onDelete }: { what: string; verb?: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure)
    return (
      <button onClick={() => setSure(true)} className="text-stone-500 hover:underline" aria-label={`${verb} this ${what}`}>
        {verb}
      </button>
    );
  return (
    <span role="alert" className="flex flex-wrap items-center gap-x-3">
      <span>{`${verb} this ${what}?`}</span>
      <button onClick={onDelete} autoFocus className="font-semibold text-red-700 hover:underline dark:text-red-400">
        {verb}
      </button>
      <button onClick={() => setSure(false)} className="text-stone-500 hover:underline">
        Keep
      </button>
    </span>
  );
}

export function Tags({ tags, onTag }: { tags: string[]; onTag?: (tag: string) => void }) {
  if (!tags.length) return null;
  const chip = "rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700 dark:bg-stone-800 dark:text-stone-300";
  return (
    <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <li key={t}>
          {onTag ? (
            <button onClick={() => onTag(t)} className={`${chip} hover:bg-amber-100 dark:hover:bg-amber-900/40`}>
              {t}
            </button>
          ) : (
            <span className={chip}>{t}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
