// Downloads the OCR text of Noah Webster's "An American Dictionary of the English Language"
// (1828, 2 vols.), scanned from an original printing by the University of California Libraries
// for the Internet Archive. Public domain. Saved to data/raw/webster1828/ (not committed).
// Then run `npm run dict:build`.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { RAW_DIR } from "./volumes.mjs";

const WEBSTER_ITEMS = ["americandictiona01websrich", "americandictiona02websrich"];
const dir = join(RAW_DIR, "webster1828");
await mkdir(dir, { recursive: true });

for (const id of WEBSTER_ITEMS) {
  const url = `https://archive.org/download/${id}/${id}_djvu.txt`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status} ${res.statusText}`);
  const text = await res.text();
  await writeFile(join(dir, `${id}.txt`), text);
  console.log(`${id}.txt  ${(text.length / 1024 / 1024).toFixed(1)} MB`);
}
