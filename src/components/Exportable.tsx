import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ImageDown, Maximize2, Minimize2, Share2, Smartphone, Table } from "lucide-react";
import { downloadCard, downloadCsv, downloadImage, type Csv } from "../lib/export";

/**
 * Wraps an insight's main chart so it can be shared: "Download image" saves a PNG of the chart printed
 * on paper (light, whatever the app's theme) with a title, subtitle (the scope: a book, a word) and a
 * credit line naming the source; "Download spreadsheet" saves its data as CSV. Pass `image={false}`
 * for list-only insights, or omit `csv` for image-only ones. `source` overrides the default credit.
 * `more` adds further spreadsheets (another cut of the same data), each with its own button.
 * "Download for Instagram" saves a 1080 × 1350 card of the same chart and offers its description as
 * alt text. `note` is one short line saying what the numbers measure, printed on both images.
 * The downloads sit in one "Share" menu; "Full screen" opens a picture-bearing chart to fill the
 * screen (turn a phone sideways for room).
 */
export default function Exportable({
  title,
  subtitle,
  note,
  source,
  csvScope,
  csv,
  more = [],
  image = true,
  children,
}: {
  title: string;
  subtitle?: string;
  /** What the numbers measure, in a sentence ("Uses per 10,000 words; darker is more."). */
  note?: string;
  source?: string;
  /** What the spreadsheet covers, when that's more than the subtitle (e.g. "all books"); names the file. */
  csvScope?: string;
  csv?: () => Csv;
  more?: { label: string; title: string; csv: () => Csv }[];
  image?: boolean;
  children?: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<"png" | "card" | "csv" | null>(null);
  const [alt, setAlt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [menu, setMenu] = useState(false);
  const [full, setFull] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Open full screen at the middle of a chart wider than the screen.
  useEffect(() => {
    const el = frame.current;
    if (full && el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [full]);

  useEffect(() => {
    if (!menu && !full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      setFull(false);
    };
    const onDown = (e: PointerEvent) => {
      if (menu && !menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [menu, full]);

  const savePng = async () => {
    setMenu(false);
    if (!frame.current) return;
    setBusy("png");
    try {
      await downloadImage(frame.current, { title, subtitle, note, source });
    } finally {
      setBusy(null);
    }
  };
  const saveCard = async () => {
    setMenu(false);
    if (!frame.current) return;
    setBusy("card");
    try {
      setAlt(await downloadCard(frame.current, { title, subtitle, note, source }));
      setCopied(false);
    } finally {
      setBusy(null);
    }
  };
  const copyAlt = async () => {
    if (!alt) return;
    try {
      await navigator.clipboard.writeText(alt);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const saveCsv = (name: string, make?: () => Csv) => {
    if (!make) return;
    setMenu(false);
    setBusy("csv");
    try {
      const scope = csvScope ?? subtitle;
      downloadCsv(scope ? `${name} ${scope}` : name, make());
    } finally {
      setBusy(null);
    }
  };

  const button =
    "inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1.5 text-sm font-semibold hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800";
  const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold hover:bg-amber-50 disabled:opacity-50 dark:hover:bg-stone-800";
  const icon = "size-4 shrink-0 text-amber-700 dark:text-amber-400";
  const pictures = image && Boolean(children);

  return (
    <div>
      {children && (
        <div ref={frame} className={full ? "chart-full" : undefined}>
          {children}
        </div>
      )}
      {full && (
        <button onClick={() => setFull(false)} className={`${button} fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-[51] bg-white shadow-md dark:bg-stone-900`}>
          <Minimize2 aria-hidden className={icon} /> Close full screen
        </button>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Export">
        <div ref={menuRef} className="relative">
          <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-haspopup="menu" disabled={busy !== null} className={button}>
            <Share2 aria-hidden className={icon} /> {busy ? "Preparing…" : "Share"} <ChevronDown aria-hidden className="size-4 text-stone-500" />
          </button>
          <div
            role="menu"
            hidden={!menu}
            className="rise-in absolute bottom-full left-0 z-30 mb-2 w-64 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xl dark:border-stone-700 dark:bg-stone-900"
          >
            {pictures && (
              <button role="menuitem" onClick={savePng} disabled={busy !== null} className={item}>
                <ImageDown aria-hidden className={icon} /> Download image
              </button>
            )}
            {pictures && (
              <button role="menuitem" onClick={saveCard} disabled={busy !== null} className={item}>
                <Smartphone aria-hidden className={icon} /> Download for Instagram
              </button>
            )}
            {csv && (
              <button role="menuitem" onClick={() => saveCsv(title, csv)} disabled={busy !== null} className={item}>
                <Table aria-hidden className={icon} /> Download spreadsheet
              </button>
            )}
            {more.map((m) => (
              <button key={m.label} role="menuitem" onClick={() => saveCsv(m.title, m.csv)} disabled={busy !== null} className={item}>
                <Table aria-hidden className={icon} /> {m.label}
              </button>
            ))}
          </div>
        </div>
        {pictures && !full && (
          <button onClick={() => setFull(true)} className={button} aria-label={`Show ${title} full screen`}>
            <Maximize2 aria-hidden className={icon} /> <span className="max-sm:sr-only">Full screen</span>
          </button>
        )}
      </div>
      {alt && (
        <div className="mt-2 max-w-2xl rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm dark:border-stone-800 dark:bg-stone-900">
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor={`alt-${title}`} className="font-semibold">
              Alt text for your post
            </label>
            <button onClick={() => setAlt(null)} className="text-stone-500 hover:text-stone-800 dark:hover:text-stone-200" aria-label="Close alt text">
              ✕
            </button>
          </div>
          <textarea id={`alt-${title}`} readOnly value={alt} rows={3} className="w-full resize-none rounded-lg border border-stone-200 bg-white p-2 text-stone-700 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-300" />
          <button onClick={copyAlt} className={`${button} mt-1`}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
    </div>
  );
}
