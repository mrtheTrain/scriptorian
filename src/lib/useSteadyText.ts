import { useCallback, useEffect, useRef, type RefObject } from "react";
import { scrollByQuietly } from "./chrome";

/**
 * Keeps the verse the reader is on where it was when the text column changes width. Opening or closing a
 * side card can narrow the page (`.page` in index.css), which wraps the text again and would push the verse
 * they tapped off the screen; browsers skip their own scroll anchoring when the page's margins change.
 *
 * `ready` is whether the list is on the page yet. Returns `hold(verse)`, for a verse the app has just
 * scrolled to while a card is closing.
 */
export function useSteadyText(list: RefObject<HTMLElement | null>, ready: boolean) {
  const held = useRef<{ verse: Element; top: number } | null>(null);
  const hold = useCallback((verse: Element | null | undefined) => {
    held.current = verse ? { verse, top: verse.getBoundingClientRect().top } : null;
  }, []);

  useEffect(() => {
    const el = list.current;
    if (!ready || !el || typeof ResizeObserver === "undefined") return;
    let width = el.offsetWidth;

    const showing = (c: Element) => {
      const r = c.getBoundingClientRect();
      return r.bottom > 80 && r.top < window.innerHeight;
    };
    // Whatever opens or closes a card starts with one of these. Hold the verse tapped, else the marked one
    // (selected, or the card's), else the first one showing.
    const onAct = (e: Event) => {
      if (el.offsetWidth !== width) return; // the text has just wrapped again, and is about to be put right
      const tapped = e.target instanceof Element ? e.target.closest("li.verse") : null;
      hold(tapped ?? [...el.querySelectorAll("[data-on]")].find(showing) ?? [...el.children].find(showing));
    };
    // The reader has scrolled on since.
    const onScroll = () => {
      if (el.offsetWidth === width) held.current = null;
    };
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      const moved = held.current ? held.current.verse.getBoundingClientRect().top - held.current.top : 0;
      if (Math.abs(moved) > 1) scrollByQuietly(moved, true);
    });

    observer.observe(el);
    const acts = ["pointerdown", "click", "keydown", "popstate"];
    for (const t of acts) window.addEventListener(t, onAct, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      for (const t of acts) window.removeEventListener(t, onAct, true);
      window.removeEventListener("scroll", onScroll);
    };
  }, [list, ready, hold]);

  return hold;
}
