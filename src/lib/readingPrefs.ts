import { useSyncExternalStore } from "react";

/** How the reader likes the text: size, line spacing, and verses as a list or as running paragraphs. */
export type ReadingPrefs = { size: 0 | 1 | 2 | 3; spacing: 0 | 1 | 2; layout: "verses" | "paragraphs" };

const KEY = "scriptorian.reading";
const DEFAULT: ReadingPrefs = { size: 1, spacing: 1, layout: "verses" };

export const SIZES = ["text-base", "text-lg", "text-xl", "text-2xl"] as const;
export const SPACINGS = ["leading-normal", "leading-relaxed", "leading-loose"] as const;

let current: ReadingPrefs | null = null;
const listeners = new Set<() => void>();

function read(): ReadingPrefs {
  if (current) return current;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    current = {
      size: [0, 1, 2, 3].includes(raw?.size) ? raw.size : DEFAULT.size,
      spacing: [0, 1, 2].includes(raw?.spacing) ? raw.spacing : DEFAULT.spacing,
      layout: raw?.layout === "paragraphs" ? "paragraphs" : "verses",
    };
  } catch {
    current = DEFAULT;
  }
  return current;
}

export function setReadingPrefs(patch: Partial<ReadingPrefs>) {
  current = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private browsing: the choice lasts for this visit.
  }
  listeners.forEach((l) => l());
}

export function useReadingPrefs(): ReadingPrefs {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    read,
    () => DEFAULT,
  );
}
