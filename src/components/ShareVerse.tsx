import { useRef, useState } from "react";
import { Copy, ImageDown, Share2 } from "lucide-react";
import { download, verseCardBlob, verseFileName, verseShareText, verseUrl, type VerseShare } from "../lib/export";

/**
 * Sharing a verse: `share` opens the phone's or computer's share sheet with a picture of the verse
 * (or its words and link where pictures can't be shared), `save` downloads the 1080 × 1350 card, and
 * `copy` copies the words, reference and link. The card is drawn when the reader first reaches for
 * Share (`prepare`), so the share sheet can still open once they tap it.
 */
export function useVerseShare(verse: VerseShare) {
  const card = useRef<Promise<Blob | null> | null>(null);
  const key = useRef(verse.path);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  // A new verse needs a new card.
  if (key.current !== verse.path) {
    key.current = verse.path;
    card.current = null;
  }

  const prepare = () => (card.current ??= verseCardBlob(verse).catch(() => null));
  const flash = (msg: string) => {
    setSaid(msg);
    setTimeout(() => setSaid(null), 2500);
  };

  const share = async () => {
    setBusy(true);
    try {
      const blob = await prepare();
      const file = blob && new File([blob], verseFileName(verse), { type: "image/png" });
      const text = verseShareText(verse);
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, title: verse.reference });
      else await navigator.share({ text, url: verseUrl(verse), title: verse.reference });
    } catch (e) {
      // Closing the share sheet isn't an error worth showing.
      if ((e as Error)?.name !== "AbortError") flash("Couldn't open sharing here. Try Download image.");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      const blob = await prepare();
      if (blob) download(blob, verseFileName(verse));
      else flash("Couldn't draw the picture. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(verseShareText(verse));
      flash("Copied");
    } catch {
      flash("Couldn't copy here");
    }
  };
  return { canShare, busy, said, prepare, share, save, copy };
}

/** Share, Download image and Copy buttons for a verse. */
export default function ShareVerse({ verse, tone = "plain" }: { verse: VerseShare; tone?: "plain" | "warm" }) {
  const { canShare, busy, said, prepare, share, save, copy } = useVerseShare(verse);

  const button =
    tone === "warm"
      ? "inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-white/70 px-3 py-1.5 text-sm font-semibold text-stone-700 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-800 dark:bg-stone-900/60 dark:text-stone-200 dark:hover:bg-stone-800"
      : "inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1.5 text-sm font-semibold hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800";
  const icon = "size-4 text-amber-700 dark:text-amber-400";

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Share ${verse.reference}`}>
      {canShare && (
        <button onClick={share} onPointerEnter={prepare} onFocus={prepare} disabled={busy} className={button}>
          <Share2 aria-hidden className={icon} /> Share
        </button>
      )}
      <button onClick={save} disabled={busy} className={button}>
        <ImageDown aria-hidden className={icon} /> {busy && !canShare ? "Preparing…" : "Download image"}
      </button>
      <button onClick={copy} className={button}>
        <Copy aria-hidden className={icon} /> Copy
      </button>
      <span aria-live="polite" className="text-sm text-stone-600 dark:text-stone-400">
        {said}
      </span>
    </div>
  );
}
