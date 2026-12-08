import { useRef, useState, type ReactNode } from "react";
import { downloadCsv, downloadPng, type Csv } from "../lib/export";

/**
 * Wraps an insight's main chart so it can be shared: "Download image" saves a PNG of the chart with a
 * title, subtitle and credit (shown only in the image), and "Download spreadsheet" saves its data as
 * CSV. Pass `image={false}` for list-only insights, or omit `csv` for image-only ones.
 */
export default function Exportable({
  title,
  subtitle,
  csv,
  image = true,
  children,
}: {
  title: string;
  subtitle?: string;
  csv?: () => Csv;
  image?: boolean;
  children?: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState<"png" | "csv" | null>(null);

  const savePng = async () => {
    if (!frame.current) return;
    setBusy("png");
    setExporting(true);
    // Let the caption render before the picture is taken.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      await downloadPng(subtitle ? `${title} ${subtitle}` : title, frame.current);
    } finally {
      setExporting(false);
      setBusy(null);
    }
  };
  const saveCsv = () => {
    if (!csv) return;
    setBusy("csv");
    try {
      downloadCsv(subtitle ? `${title} ${subtitle}` : title, csv());
    } finally {
      setBusy(null);
    }
  };

  const button =
    "inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1 text-sm font-semibold hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800";

  return (
    <div>
      {children && (
        <div ref={frame} className={exporting ? "w-max min-w-full space-y-2 p-4 [&_.overflow-x-auto]:overflow-visible" : undefined}>
          {exporting && (
            <div>
              <div className="font-display text-xl font-semibold">{title}</div>
              {subtitle && <div className="text-sm text-stone-500">{subtitle}</div>}
            </div>
          )}
          {children}
          {exporting && <div className="text-right text-xs text-stone-500">Scriptorian · counted from the text of the scriptures</div>}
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
