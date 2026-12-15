// Downloads STEPBible's tagged Hebrew OT and Greek NT (TAHOT, TAGNT) and brief lexicons (TBESH, TBESG)
// into data/raw/stepbible/ (not committed). STEPBible data, Tyndale House Cambridge, CC BY 4.0:
// https://github.com/STEPBible/STEPBible-Data. Built by scripts/build-originals.mjs.
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "data/raw/stepbible");
const BASE = "https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/";
const T = "Translators Amalgamated OT+NT/";
export const FILES = {
  "tahot-1.txt": T + "TAHOT Gen-Deu - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
  "tahot-2.txt": T + "TAHOT Jos-Est - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
  "tahot-3.txt": T + "TAHOT Job-Sng - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
  "tahot-4.txt": T + "TAHOT Isa-Mal - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt",
  "tagnt-1.txt": T + "TAGNT Mat-Jhn - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt",
  "tagnt-2.txt": T + "TAGNT Act-Rev - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt",
  "tbesh.txt": "Lexicons/TBESH - Translators Brief lexicon of Extended Strongs for Hebrew - STEPBible.org CC BY.txt",
  "tbesg.txt": "Lexicons/TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt",
};

await mkdir(out, { recursive: true });
for (const [name, path] of Object.entries(FILES)) {
  if (existsSync(join(out, name))) continue;
  const res = await fetch(BASE + path.split("/").map(encodeURIComponent).join("/"));
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  await writeFile(join(out, name), Buffer.from(await res.arrayBuffer()));
  console.log("fetched", name);
}
