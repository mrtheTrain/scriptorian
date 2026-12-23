import { useEffect } from "react";
import { Pause, Play, SkipBack, SkipForward, Square } from "lucide-react";
import { RATES, type ReadAloud } from "../lib/readAloud";

/** The read-aloud controls, in the verse actions bar's place at the bottom of the screen. */
export default function ListenBar({ reader, reference }: { reader: ReadAloud; reference: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && reader.stop();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reader]);

  const button = "grid size-11 place-items-center rounded-full text-stone-700 hover:bg-amber-50 dark:text-stone-200 dark:hover:bg-stone-800";
  const icon = "size-5 text-amber-700 dark:text-amber-400";

  return (
    <div
      role="toolbar"
      aria-label="Reading aloud"
      data-bar
      className="rise-in fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-md items-center gap-1 rounded-2xl border border-stone-200 bg-white/95 p-1.5 shadow-xl backdrop-blur md:bottom-6 dark:border-stone-700 dark:bg-stone-800/95"
    >
      <span aria-live="polite" className="min-w-0 flex-1 truncate px-2 font-display text-sm font-semibold">
        {reference}:{reader.verse}
      </span>
      <button onClick={() => reader.skip(-1)} className={button} aria-label="Previous verse" title="Previous verse">
        <SkipBack aria-hidden className={icon} />
      </button>
      <button onClick={reader.toggle} className={button} aria-label={reader.paused ? "Resume" : "Pause"} title={reader.paused ? "Resume" : "Pause"}>
        {reader.paused ? <Play aria-hidden className={icon} /> : <Pause aria-hidden className={icon} />}
      </button>
      <button onClick={() => reader.skip(1)} className={button} aria-label="Next verse" title="Next verse">
        <SkipForward aria-hidden className={icon} />
      </button>
      <button
        onClick={() => reader.setRate(RATES[(RATES.indexOf(reader.rate as (typeof RATES)[number]) + 1) % RATES.length])}
        className="h-11 min-w-12 rounded-full px-2 text-sm font-bold text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-stone-800"
        aria-label={`Speed ${reader.rate} times; change speed`}
        title="Speed"
      >
        {reader.rate}×
      </button>
      <button onClick={reader.stop} className={button} aria-label="Stop reading aloud" title="Stop">
        <Square aria-hidden className={icon} />
      </button>
    </div>
  );
}
