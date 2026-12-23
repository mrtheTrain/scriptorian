import { useEffect, useRef, type ReactNode } from "react";
import { Sprout } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { GROWTH, whenDue, type Progress } from "../../lib/practice";

/** The look the pages at /play share. */
export const panel = "rounded-2xl border border-stone-200 bg-white/80 p-4 shadow-sm sm:p-5 dark:border-stone-800 dark:bg-stone-900/80";
export const outline = "rounded-full border border-amber-600 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-50 dark:border-amber-500 dark:text-amber-300 dark:hover:bg-stone-800";

/** How far along something is, and when it comes back. */
export function Growth({ progress }: { progress: Progress }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-stone-600 dark:text-stone-400">
      <Sprout aria-hidden className="size-4 text-amber-700 dark:text-amber-400" />
      {`${GROWTH[progress.step]} · ready ${whenDue(progress.due)}`}
    </span>
  );
}

/**
 * The heading of a step, question or result that has just replaced another: it takes the focus, so the keyboard and
 * a screen reader follow along, and comes into view when the reader had scrolled down.
 */
export function Arrived({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const h = ref.current!;
    h.focus({ preventScroll: true });
    const { top } = h.getBoundingClientRect();
    if (top < 80 || top > window.innerHeight - 120) h.scrollIntoView?.({ block: "start" });
  }, []);
  return (
    <h2 ref={ref} tabIndex={-1} className="scroll-mt-28 font-display text-2xl font-semibold outline-none">
      {children}
    </h2>
  );
}

/** Where the reader's progress is kept, and how to have it everywhere. */
export function WhereKept() {
  const { available, ready, user, signIn } = useAuth();
  if (!ready || user) return null;
  return (
    <p className="text-sm text-stone-600 dark:text-stone-400">
      What you learn is remembered in this browser.
      {available && (
        <>
          {" "}
          <button onClick={() => void signIn().catch(() => {})} className="font-semibold text-amber-800 underline-offset-2 hover:underline dark:text-amber-300">
            Sign in
          </button>{" "}
          to have it on your other devices too.
        </>
      )}
    </p>
  );
}

export function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold">{title}</h1>
      <p className="mt-1.5 max-w-xl text-stone-600 dark:text-stone-400">{children}</p>
    </div>
  );
}
