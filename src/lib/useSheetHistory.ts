import { useEffect, useRef, type MouseEvent } from "react";
import { useNavigate } from "react-router";

/**
 * Lets the phone's Back button close a sheet. While `open`, one extra history entry sits on top of
 * the page (same URL); Back pops it and calls `onClose`, and closing the sheet any other way pops it
 * for you. Switching from one sheet to another keeps the same entry, so pass one `open` for all the
 * sheets a page shows.
 *
 * Returns a click handler for the sheet: a link followed from inside a sheet replaces that extra
 * entry instead of piling another page on top of it, so Back from where it leads returns to the page
 * the sheet was opened on. A link's `data-from` goes along as `location.state.from`, as a page's own link would carry it.
 */
export function useSheetHistory(open: boolean, onClose: () => void) {
  const navigate = useNavigate();
  const pushed = useRef(false);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) {
      // Step back only while our entry is still the current one: a Back press may already have left
      // it (and the router can close the sheet before our popstate listener hears about it).
      if (pushed.current) {
        pushed.current = false;
        if (history.state?.sheet) history.back();
      }
      return;
    }
    if (!pushed.current) {
      history.pushState({ ...history.state, sheet: true }, "");
      pushed.current = true;
    }
    const onPop = () => {
      pushed.current = false;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);

  return (e: MouseEvent) => {
    if (!pushed.current || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || a.target || a.origin !== location.origin || a.hasAttribute("download")) return;
    e.preventDefault();
    pushed.current = false;
    navigate(a.pathname + a.search + a.hash, { replace: true, state: a.dataset.from ? { from: a.dataset.from } : undefined });
  };
}
