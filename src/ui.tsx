import type { ReactNode } from "react";
import { Link } from "react-router";
import { APP_NAME } from "./lib/brand";

const bar = "rounded-full bg-stone-200/80 dark:bg-stone-800/80";

/**
 * The page's name in the browser tab, history and bookmarks ("Alma 32 · Scriptorian"). React moves it into
 * <head>, ahead of index.html's own title, which stays for the home page and while a page loads. One per page.
 */
export const PageTitle = ({ children }: { children: string }) => <title>{`${children} · ${APP_NAME}`}</title>;

/** A quiet placeholder in the shape of a page while it loads. */
export function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-4 py-2">
      <span className="sr-only">Loading…</span>
      <div className={`h-8 w-2/3 ${bar}`} />
      <div className={`h-4 w-full ${bar}`} />
      <div className={`h-4 w-5/6 ${bar}`} />
      <div className="h-40 rounded-2xl bg-stone-200/60 dark:bg-stone-800/60" />
      <div className={`h-4 w-3/4 ${bar}`} />
    </div>
  );
}

/** The reader's placeholder: a title and lines of text. */
export function ReaderSkeleton() {
  return (
    <div role="status" className="animate-pulse space-y-3 py-2">
      <span className="sr-only">Loading…</span>
      <div className={`mb-6 h-9 w-1/2 ${bar}`} />
      {[100, 92, 97, 60, 0, 95, 88, 99, 45, 0, 94, 90, 70].map((w, i) => (w ? <div key={i} className={`h-4 ${bar}`} style={{ width: `${w}%` }} /> : <div key={i} className="h-2" />))}
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
      {children}
    </div>
  );
}

export type Crumb = { label: string; to?: string };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 text-sm text-stone-500">
      {items.map((c, i) => (
        <span key={i}>
          {i > 0 && <span className="mx-1.5">›</span>}
          {c.to ? (
            <Link to={c.to} className="hover:text-stone-900 hover:underline dark:hover:text-stone-100">
              {c.label}
            </Link>
          ) : (
            <span aria-current="page">{c.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
