// The checking page for the accuracy test, on this computer only: npm run accuracy:check -- [--name first]
// Shows each sampled paragraph beside its page scan and saves every answer to data/accuracy/<name>.marks.json.
// Page images come from the Internet Archive as they are needed and are kept in data/raw/.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { servePage } from "../lib/scan-page.mjs";

const { values: o } = parseArgs({ options: { name: { type: "string", default: "first" }, port: { type: "string", default: "4181" } } });
if (!/^[\w-]+$/.test(o.name)) throw new Error("--name may have only letters, digits, - and _");
const SAMPLE = `data/accuracy/${o.name}.sample.json`, MARKS = `data/accuracy/${o.name}.marks.json`;
const sample = JSON.parse(readFileSync(SAMPLE, "utf8"));
const ids = new Set([...sample.texts, ...sample.spots].map((x) => x.id));
const marks = existsSync(MARKS) ? JSON.parse(readFileSync(MARKS, "utf8")) : {};

const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
function save(m) {
  if (!ids.has(m?.id)) throw new Error("unknown item");
  marks[m.id] = m.id[0] === "t"
    ? { text: str(m.text, 20000), h: str(m.h, 200), pos: str(m.pos, 40), split: m.split === true, unreadable: m.unreadable === true, note: str(m.note, 1000) }
    : { h: str(m.h, 200), unreadable: m.unreadable === true, note: str(m.note, 1000) };
  writeFileSync(`${MARKS}.part`, JSON.stringify(marks, null, 1) + "\n");
  renameSync(`${MARKS}.part`, MARKS);
}

servePage({
  port: o.port, page: new URL("./page.html", import.meta.url), data: () => ({ sample, marks }), path: "/mark", save,
  ready: (url) => console.log(`Checking "${o.name}": ${url}  (answers saved to ${MARKS})`),
});
