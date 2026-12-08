/**
 * Exports for the Insights pages: an image (PNG) of what's on screen with a caption, or a spreadsheet
 * (CSV, which Excel, Numbers and Google Sheets all open). html-to-image is loaded only when someone
 * downloads an image.
 */

export type Csv = { header: string[]; rows: (string | number)[][] };

/** A file name from a title: "Names for Deity – Alma" -> "scriptorian-names-for-deity-alma". */
export const fileSlug = (title: string) =>
  `scriptorian-${title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70)}`;

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Downloads a CSV (with a byte-order mark, so Excel reads accents and dashes correctly). */
/** CSV text: fields with commas, quotes or line breaks are quoted, with quotes doubled. */
export const csvText = (csv: Csv) => [csv.header, ...csv.rows].map((r) => r.map(cell).join(",")).join("\r\n");

export function downloadCsv(title: string, csv: Csv) {
  const text = csvText(csv);
  download(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }), `${fileSlug(title)}.csv`);
}

/** Downloads a PNG of an element at twice its size, on the page's own background. */
export async function downloadPng(title: string, node: HTMLElement) {
  const { toBlob } = await import("html-to-image");
  const bg = getComputedStyle(document.body).backgroundColor;
  const blob = await toBlob(node, { pixelRatio: 2, backgroundColor: bg, cacheBust: true });
  if (blob) download(blob, `${fileSlug(title)}.png`);
}
