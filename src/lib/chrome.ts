import { useSyncExternalStore } from "react";

/**
 * Whether the header and tab bar are tucked away. On phones they slide away while the reader
 * scrolls down through the text and come back as soon as they scroll up, or reach the top or end.
 */
let hidden = false;
let lastY = 0;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === hidden) return;
  hidden = next;
  listeners.forEach((l) => l());
}

function onScroll() {
  const y = window.scrollY;
  const nearEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 40;
  if (y < 80 || nearEnd) set(false);
  else if (y > lastY + 6) set(true);
  else if (y < lastY - 6) set(false);
  lastY = y;
}

function subscribe(l: () => void) {
  if (listeners.size === 0) {
    lastY = window.scrollY;
    window.addEventListener("scroll", onScroll, { passive: true });
  }
  listeners.add(l);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) window.removeEventListener("scroll", onScroll);
  };
}

/** Bring the header and tab bar back (after a page change, say). */
export const showChrome = () => set(false);

export function useChromeHidden() {
  return useSyncExternalStore(subscribe, () => hidden, () => false);
}
