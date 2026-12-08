// Downloads the OCR text of M. G. Easton's "Illustrated Bible Dictionary" (1893, Thomas Nelson),
// scanned from an original printing by the Library of Congress for the Internet Archive
// (item illustratedbible00east). Public domain. Saved to data/raw/easton/ (not committed).
// Then run `npm run easton:build`.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { RAW_DIR } from "./volumes.mjs";

const ID = "illustratedbible00east";
const dir = join(RAW_DIR, "easton");
await mkdir(dir, { recursive: true });

const url = `https://archive.org/download/${ID}/${ID}_djvu.txt`;
const res = await fetch(url);
if (!res.ok) throw new Error(`${url} -> ${res.status} ${res.statusText}`);
const text = await res.text();
await writeFile(join(dir, `${ID}.txt`), text);
console.log(`${ID}.txt  ${(text.length / 1024 / 1024).toFixed(1)} MB`);
