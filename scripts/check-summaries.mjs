/**
 * Checks every volume in public/summaries/index.json against the scripture text.
 * `npm run summaries:check`. Exits non-zero if anything is wrong.
 */
import { readFile } from "node:fs/promises";
import { checkVolume } from "./lib/summaries-check.mjs";

const root = process.cwd();
const index = JSON.parse(await readFile(`${root}/public/summaries/index.json`, "utf8"));
let failed = false;
for (const volume of Object.keys(index.volumes)) {
  const { problems, books, sentences } = await checkVolume(root, volume);
  console.log(`${volume}: ${books} books, ${sentences} chapter sentences, ${problems.length} problems`);
  for (const p of problems) console.log("  " + p);
  if (problems.length) failed = true;
}
if (failed) process.exit(1);
