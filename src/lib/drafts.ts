/**
 * What the reader has begun but not saved, on this device only: the connection being gathered (its things can
 * come from many pages) and the note being written (closing its panel by accident must not lose it).
 */
import { useSyncExternalStore } from "react";
import { MAX_ITEMS, parseItem, sameItem, type ConnectionDraft, type NoteDraft } from "./notebook";

const CONNECTION = "scriptorian.connection";
const NOTE = "scriptorian.note";
export const EMPTY: ConnectionDraft = { items: [], text: "", tags: [] };

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    // Private browsing: it lasts as long as the page.
  }
}
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const text = (v: unknown) => (typeof v === "string" ? v : "");

const listeners = new Set<() => void>();
let gathering: ConnectionDraft | null = null;

export function getGathering(): ConnectionDraft {
  if (!gathering) {
    const v = read(CONNECTION) as Partial<ConnectionDraft> | null;
    gathering = v ? { items: strings(v.items).filter(parseItem).slice(0, MAX_ITEMS), text: text(v.text), tags: strings(v.tags) } : EMPTY;
  }
  return gathering;
}
export function setGathering(next: ConnectionDraft) {
  gathering = next;
  write(CONNECTION, next.items.length || next.text || next.tags.length ? next : null);
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
/** The connection being gathered, live. */
export const useGathering = () => useSyncExternalStore(subscribe, getGathering, () => EMPTY);

/** Adds things to the connection being gathered; those already there stay as they are. Returns whether all fit. */
export function gather(items: string[]): boolean {
  const g = getGathering();
  const fresh = items.filter((i, k) => items.indexOf(i) === k && !g.items.some((x) => sameItem(x, i)));
  if (g.items.length + fresh.length > MAX_ITEMS) return false;
  if (fresh.length) setGathering({ ...g, items: [...g.items, ...fresh] });
  return true;
}
export function letGo(item: string) {
  const g = getGathering();
  setGathering({ ...g, items: g.items.filter((i) => !sameItem(i, item)) });
}

/** The unsaved note for this place: a new note on a verse ("bofm.alma.32.21") or changes to a saved one (its id). */
export function getNoteDraft(place: string): NoteDraft | null {
  const v = read(NOTE) as (Partial<NoteDraft> & { place?: string }) | null;
  return v?.place === place && v.ref ? { ref: text(v.ref), endRef: v.endRef, text: text(v.text), tags: strings(v.tags) } : null;
}
export const keepNoteDraft = (place: string, note: NoteDraft | null) => {
  if (note?.text.trim()) write(NOTE, { place, ...note });
  else if ((read(NOTE) as { place?: string } | null)?.place === place) write(NOTE, null);
};

/** Signing out leaves nothing of the reader's behind. */
export function forgetDrafts() {
  write(NOTE, null);
  setGathering(EMPTY);
}
