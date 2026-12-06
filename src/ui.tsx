import type { ReactNode } from "react";
import { Link } from "react-router";

export function Loading() {
  return <p className="py-12 text-center text-stone-500">Loading…</p>;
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
    <nav aria-label="Breadcrumb" className="mb-4 text-sm text-stone-500">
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
