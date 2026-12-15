import { useEffect } from "react";
import { Copy, ImageDown, Link2, MessageCircleQuestion, Share2, X } from "lucide-react";
import type { VerseShare } from "../lib/export";
import { useChromeHidden } from "../lib/chrome";
import { useVerseShare } from "./ShareVerse";

/**
 * What you can do with a selected verse, in one bar at the bottom of the screen: related verses,
 * ask about it, share it, copy it.
 */
export default function VerseActions({ verse, onRelated, onAsk, onClose }: { verse: VerseShare; onRelated: () => void; onAsk?: () => void; onClose: () => void }) {
  const hidden = useChromeHidden();
  const { canShare, busy, said, prepare, share, save, copy } = useVerseShare(verse);

  // Draw the share card ahead of the tap, so the share sheet can open straight away.
  useEffect(() => {
    if (!canShare) return;
    const t = setTimeout(prepare, 300);
    return () => clearTimeout(t);
  }, [verse.path, canShare]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const action = "flex min-w-14 flex-1 flex-col items-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[0.7rem] font-semibold text-stone-700 hover:bg-amber-50 disabled:opacity-50 dark:text-stone-200 dark:hover:bg-stone-800";
  const icon = "size-5 text-amber-700 dark:text-amber-400";

  return (
    <div
      role="toolbar"
      aria-label={`Verse ${verse.reference}`}
      inert={hidden}
      // While the reader scrolls down through the text the bar slides out of the way (it covered
      // the verses), and it comes back as soon as they scroll up or stop at the end.
      className={`rise-in fixed inset-x-3 z-20 mx-auto max-w-md rounded-2xl border border-stone-200 bg-white/95 p-1.5 shadow-xl backdrop-blur transition-[bottom,transform,opacity] duration-300 motion-reduce:transition-none dark:border-stone-700 dark:bg-stone-800/95 ${
        hidden
          ? "pointer-events-none bottom-[max(0.75rem,env(safe-area-inset-bottom))] translate-y-[calc(100%+1.5rem)] opacity-0"
          : "bottom-[calc(4.5rem+env(safe-area-inset-bottom))]"
      } md:bottom-6`}
    >
      <div className="flex items-center justify-between px-2 pt-0.5 pb-1">
        <span className="font-display text-sm font-semibold">{verse.reference}</span>
        <span aria-live="polite" className="text-xs text-stone-500">
          {said}
        </span>
        <button onClick={onClose} aria-label="Done with this verse" className="-mr-1 grid size-8 place-items-center rounded-full text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div className="flex gap-1">
        <button onClick={onRelated} className={action}>
          <Link2 aria-hidden className={icon} /> Related
        </button>
        {onAsk && (
          <button onClick={onAsk} className={action}>
            <MessageCircleQuestion aria-hidden className={icon} /> Ask
          </button>
        )}
        {canShare ? (
          <button onClick={share} onPointerEnter={prepare} onFocus={prepare} disabled={busy} className={action}>
            <Share2 aria-hidden className={icon} /> Share
          </button>
        ) : (
          <button onClick={save} disabled={busy} className={action}>
            <ImageDown aria-hidden className={icon} /> {busy ? "Preparing…" : "Image"}
          </button>
        )}
        <button onClick={copy} className={action}>
          <Copy aria-hidden className={icon} /> Copy
        </button>
      </div>
    </div>
  );
}
