// Downloads the OCR text of the public-domain hymnals the hymn set is built from (scans on the
// Internet Archive), into data/raw/hymns/ (not committed). Then run `npm run hymns:build`.
// Each book is read from several copies, so that one scan's OCR slips can be outvoted by the others.
import { mkdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { RAW_DIR } from "./volumes.mjs";
import { HYMNALS } from "./lib/hymnals.mjs";

const dir = join(RAW_DIR, "hymns");
await mkdir(dir, { recursive: true });

for (const book of HYMNALS)
  for (const id of [...book.copies, ...(book.voters ?? [])]) {
    const file = join(dir, `${id}.txt`);
    if (await access(file).then(() => true, () => false)) {
      console.log(`${id}.txt  (already here)`);
      continue;
    }
    // The OCR text is usually <id>_djvu.txt; some items name it after the scanned file.
    const meta = await (await fetch(`https://archive.org/metadata/${id}`)).json();
    const name = meta.files?.find((f) => f.name.endsWith("_djvu.txt"))?.name;
    if (!name) throw new Error(`${id}: no OCR text on the Internet Archive`);
    const url = `https://archive.org/download/${id}/${encodeURIComponent(name)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} -> ${res.status} ${res.statusText}`);
    const text = await res.text();
    await writeFile(file, text);
    console.log(`${id}.txt  ${(text.length / 1024).toFixed(0)} KB`);
  }
