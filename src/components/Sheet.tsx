import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * The reader's panels (Webster 1828, related verses, the study companion, the book picker…): a
 * bottom sheet on phones, a card at the side on wide screens.
 *
 * On phones it opens at about two thirds of the screen over a dimmed page. Drag the handle up for
 * the full screen, down to go back or to close; tap the dimmed page to close. Escape closes it
 * anywhere. Pair it with `useSheetHistory` so the Back button closes it too.
 */
export default function Sheet({
  label,
  title,
  onClose,
  children,
  footer,
  width = "lg:w-[30rem]",
  tall = false,
  onClickCapture,
  bodyClassName = "px-4 py-3",
  live,
}: {
  /** The dialog's accessible name. */
  label: string;
  /** The small heading in the sheet's top bar. */
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Card width on wide screens. */
  width?: string;
  /** Open at full height on phones (for content that needs the room, like a conversation). */
  tall?: boolean;
  onClickCapture?: (e: MouseEvent) => void;
  bodyClassName?: string;
  /** Announce changes in the body (streaming answers). */
  live?: boolean;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [full, setFull] = useState(tall);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const onHandle = useRef(false);

  // Focus moves into the sheet, and back to where it was (a word, a button) when the sheet closes.
  useEffect(() => {
    const before = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onDown = (e: PointerEvent) => {
    if ((e.target as Element).closest("button")) return;
    start.current = e.clientY;
    onHandle.current = Boolean((e.target as Element).closest("[data-handle]"));
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (start.current !== null) setDrag(e.clientY - start.current);
  };
  const onUp = () => {
    if (start.current === null) return;
    start.current = null;
    if (onHandle.current && Math.abs(drag) < 5) setFull((f) => !f);
    else if (drag < -50) setFull(true);
    else if (drag > 140 || (drag > 60 && !full)) onClose();
    else if (drag > 60) setFull(false);
    setDrag(0);
  };

  return (
    <>
      <div aria-hidden onClick={onClose} className="sheet-backdrop fixed inset-0 z-30 bg-stone-950/35 lg:hidden" />
      <aside
        role="dialog"
        aria-label={label}
        onClickCapture={onClickCapture}
        style={drag > 0 ? { transform: `translateY(${drag}px)`, transition: "none" } : undefined}
        className={`sheet fixed inset-x-0 bottom-0 z-40 flex flex-col rounded-t-3xl border border-stone-200 bg-white shadow-2xl transition-[max-height,height] duration-200 dark:border-stone-800 dark:bg-stone-900 ${
          full ? "h-[calc(100dvh-1.5rem)] max-h-[calc(100dvh-1.5rem)]" : "max-h-[64dvh]"
        } lg:inset-x-auto lg:right-6 lg:bottom-6 lg:h-auto lg:max-h-[calc(100dvh-7rem)] lg:rounded-2xl ${width}`}
      >
        <header
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="touch-none border-b border-stone-200 px-4 pt-2 pb-2 select-none dark:border-stone-800 lg:touch-auto lg:pt-2.5"
        >
          <div data-handle aria-hidden className="-mt-2 flex h-5 cursor-grab items-center lg:hidden">
            <span className="mx-auto block h-1.5 w-12 rounded-full bg-stone-300 dark:bg-stone-700" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-stone-500">{title}</div>
            <button
              ref={closeRef}
              onClick={onClose}
              className="-mr-2 grid size-9 shrink-0 place-items-center rounded-full text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              aria-label="Close"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </header>
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${bodyClassName} ${footer ? "" : "pb-[max(0.75rem,env(safe-area-inset-bottom))]"}`} aria-live={live ? "polite" : undefined}>
          {children}
        </div>
        {footer && <div className="border-t border-stone-200 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] dark:border-stone-800">{footer}</div>}
      </aside>
    </>
  );
}
