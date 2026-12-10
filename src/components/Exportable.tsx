import { useRef, useState, type ReactNode } from "react";
import { downloadCsv, downloadImage, type Csv } from "../lib/export";

/**
 * Wraps an insight's main chart so it can be shared: "Download image" saves a PNG of the chart printed
 * on paper (light, whatever the app's theme) with a title, subtitle (the scope: a book, a word) and a
 * credit line naming the source; "Download spreadsheet" saves its data as CSV. Pass `image={false}`
 * for list-only insights, or omit `csv` for image-only ones. `source` overrides the default credit.
 */
export default function Exportable({
  title,
  subtitle,
  source,
  csvScope,
  csv,
  image = true,
  children,
}: {
  title: string;
  subtitle?: string;
  source?: string;
  /** What the spreadsheet covers, when that's more than the subtitle (e.g. "all books"); names the file. */
  csvScope?: string;
  csv?: () => Csv;
  image?: boolean;
  children?: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<"png" | "csv" | null>(null);

  const savePng = async () => {
    if (!frame.current) return;
    setBusy("png");
    try {
      await downloadImage(frame.current, { title, subtitle, source });
    } finally {
      setBusy(null);
    }
  };
  const saveCsv = () => {
    if (!csv) return;
    setBusy("csv");
    try {
      const scope = csvScope ?? subtitle;
      downloadCsv(scope ? `${title} ${scope}` : title, csv());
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
        {csv && (
          <button onClick={saveCsv} disabled={busy !== null} className={button}>
            <span aria-hidden>📊</span> Download spreadsheet
          </button>
        )}
      </div>
    </div>
  );
}
