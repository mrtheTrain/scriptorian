import { lastReadPath } from "./daily";
import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";
import { showChrome } from "./chrome";

export const VOLUMES = new Set(["ot", "nt", "bofm", "dc", "pgp"]);

/**
 * Where "Explore" should take you from here: the chapter, book or volume you are reading
 * (or the scope a word page is filtered to), so exploring starts from where you are.
 */
export function exploreTarget(pathname: string, search: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "explore") return pathname; // already exploring: stay
  if (VOLUMES.has(parts[0])) return `/explore/${parts.slice(0, 3).join("/")}`;
  if (parts[0] === "word") {
    const scope = new URLSearchParams(search).get("in");
    if (scope && /^[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(scope)) return `/explore/${scope}`;
  }
  return "/explore";
}

/** True on a page of the reader (a book's chapter list or a chapter). */
export const inReader = (pathname: string) => VOLUMES.has(pathname.split("/")[1]);

/**
 * Where "Read" should take you: the chapter you were last reading, or the library when there is
 * none or you are already reading (like a tab going back to its start).
 */
export function readTarget(pathname: string, last: { volume: string; book: string; chapter: number; verse?: number } | null) {
  const reading = pathname === "/" || inReader(pathname);
  return { to: reading || !last ? "/" : lastReadPath(last), active: reading };
}

const positions = new Map<string, number>();

/**
 * Scroll like a book: a new page opens at the top (or at its #verse), and Back returns to where you
 * were on the page you left, waiting a moment for its text to load if need be. Changes that keep
 * the page (a sheet opening, a hash) leave the scroll alone.
 */
export function useScrollMemory() {
  const location = useLocation();
  const type = useNavigationType();
  const prev = useRef({ key: location.key, page: location.pathname + location.search });

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  }, []);

  useEffect(() => {
    const page = location.pathname + location.search;
    const before = prev.current;
    prev.current = { key: location.key, page };
    if (before.page === page) return;
    positions.set(before.key, window.scrollY);
    showChrome();
    if (type !== "POP") {
      if (!location.hash) window.scrollTo(0, 0);
      return;
    }
    const y = positions.get(location.key) ?? 0;
    // The page may still be loading: try for a moment until it is tall enough to reach y.
    let tries = 0;
    const attempt = () => {
      if (document.documentElement.scrollHeight - window.innerHeight >= y || tries++ > 30) window.scrollTo(0, y);
      else requestAnimationFrame(attempt);
    };
    attempt();
  }, [location, type]);
}
