// Downloads the public-domain scripture text (bcbooks/scriptures-json) into data/raw/.
// Run once, then `npm run data:build`. data/raw/ is not committed.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { RAW_DIR, SOURCE_BASE, VOLUMES } from "./volumes.mjs";

await mkdir(RAW_DIR, { recursive: true });

for (const vol of VOLUMES) {
  const url = SOURCE_BASE + vol.file;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status} ${res.statusText}`);
  const text = await res.text();
  JSON.parse(text); // fail now, not at build time, if it isn't JSON
  await writeFile(join(RAW_DIR, vol.file), text);
  console.log(`${vol.file}  ${(text.length / 1024 / 1024).toFixed(1)} MB`);
}
