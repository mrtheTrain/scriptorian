import { useRef, useState, type ReactNode } from "react";
import { downloadCard, downloadCsv, downloadImage, type Csv } from "../lib/export";

/**
 * Wraps an insight's main chart so it can be shared: "Download image" saves a PNG of the chart printed
 * on paper (light, whatever the app's theme) with a title, subtitle (the scope: a book, a word) and a
 * credit line naming the source; "Download spreadsheet" saves its data as CSV. Pass `image={false}`
 * for list-only insights, or omit `csv` for image-only ones. `source` overrides the default credit.
 * `more` adds further spreadsheets (another cut of the same data), each with its own button.
 * "Download for Instagram" saves a 1080 × 1350 card of the same chart and offers its description as
 * alt text. `note` is one short line saying what the numbers measure, printed on both images.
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

  const savePng = async () => {
    if (!frame.current) return;
    setBusy("png");
    try {
      await downloadImage(frame.current, { title, subtitle, note, source });
    } finally {
      setBusy(null);
    }
  };
  const saveCard = async () => {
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
    setBusy("csv");
    try {
      const scope = csvScope ?? subtitle;
      downloadCsv(scope ? `${name} ${scope}` : name, make());
    } finally {
      setBusy(null);
    }
  };

  const button =
    "inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1 text-sm font-semibold hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800";

  return (
    <div>
      {children && (
        <div ref={frame}>
          {children}
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Export">
        {image && children && (
          <button onClick={savePng} disabled={busy !== null} className={button}>
            <span aria-hidden>🖼️</span> {busy === "png" ? "Preparing…" : "Download image"}
          </button>
        )}
        {image && children && (
          <button onClick={saveCard} disabled={busy !== null} className={button}>
            <span aria-hidden>📱</span> {busy === "card" ? "Preparing…" : "Download for Instagram"}
          </button>
        )}
        {csv && (
          <button onClick={() => saveCsv(title, csv)} disabled={busy !== null} className={button}>
            <span aria-hidden>📊</span> Download spreadsheet
          </button>
        )}
        {more.map((m) => (
          <button key={m.label} onClick={() => saveCsv(m.title, m.csv)} disabled={busy !== null} className={button}>
            <span aria-hidden>📊</span> {m.label}
          </button>
        ))}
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
