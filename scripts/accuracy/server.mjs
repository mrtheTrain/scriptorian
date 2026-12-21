// The checking page for the accuracy test, on this computer only: npm run accuracy:check -- [--name first]
// Shows each sampled paragraph beside its page scan and saves every answer to data/accuracy/<name>.marks.json.
// Page images come from the Internet Archive as they are needed and are kept in data/raw/.
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values: o } = parseArgs({ options: { name: { type: "string", default: "first" }, port: { type: "string", default: "4181" } } });
if (!/^[\w-]+$/.test(o.name)) throw new Error("--name may have only letters, digits, - and _");
const SAMPLE = `data/accuracy/${o.name}.sample.json`, MARKS = `data/accuracy/${o.name}.marks.json`;
const IMAGES = "data/raw/webster1828/accuracy-images";
const ITEMS = { "01": ["americandictiona01websrich", 1012], "02": ["americandictiona02websrich", 951] };
const sample = JSON.parse(readFileSync(SAMPLE, "utf8"));
const ids = new Set([...sample.texts, ...sample.spots].map((x) => x.id));
const marks = existsSync(MARKS) ? JSON.parse(readFileSync(MARKS, "utf8")) : {};
mkdirSync(IMAGES, { recursive: true });

const loading = new Map();
function image(vol, n) {
  const file = `${IMAGES}/${vol}-n${n}.jpg`;
  if (existsSync(file)) return Promise.resolve(readFileSync(file));
  if (!loading.has(file)) {
    loading.set(file, (async () => {
      const r = await fetch(`https://archive.org/download/${ITEMS[vol][0]}/page/n${n}.jpg`, { signal: AbortSignal.timeout(60000) });
      if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) throw new Error(`The Internet Archive answered ${r.status}`);
      const data = Buffer.from(await r.arrayBuffer());
      writeFileSync(`${file}.part`, data);
      renameSync(`${file}.part`, file);
      return data;
    })().finally(() => loading.delete(file)));
  }
  return loading.get(file);
}

const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
function save(m) {
  if (!ids.has(m?.id)) throw new Error("unknown item");
  marks[m.id] = m.id[0] === "t"
    ? { text: str(m.text, 20000), h: str(m.h, 200), pos: str(m.pos, 40), split: m.split === true, unreadable: m.unreadable === true, note: str(m.note, 1000) }
    : { h: str(m.h, 200), unreadable: m.unreadable === true, note: str(m.note, 1000) };
  writeFileSync(`${MARKS}.part`, JSON.stringify(marks, null, 1) + "\n");
  renameSync(`${MARKS}.part`, MARKS);
}

const host = `localhost:${o.port}`;
createServer(async (req, res) => {
  const send = (code, type, body) => res.writeHead(code, { "content-type": type }).end(body);
  try {
    // Only this page may talk to the server, not another site open in the browser.
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== `http://${host}`)) return send(403, "text/plain", "no");
    const img = /^\/image\/(01|02)\/(\d{1,4})$/.exec(req.url);
    if (img && Number(img[2]) <= ITEMS[img[1]][1]) return send(200, "image/jpeg", await image(img[1], Number(img[2])));
    if (req.url === "/data") return send(200, "application/json", JSON.stringify({ sample, marks }));
    if (req.url === "/mark" && req.method === "POST") {
      let body = "";
      for await (const c of req) if ((body += c).length > 100000) return send(413, "text/plain", "too long");
      save(JSON.parse(body));
      return send(200, "application/json", "{}");
    }
    if (req.url === "/") return send(200, "text/html; charset=utf-8", readFileSync(new URL("./page.html", import.meta.url)));
    send(404, "text/plain", "not found");
  } catch (e) {
    send(500, "text/plain", String(e.message ?? e));
  }
}).listen(Number(o.port), "localhost", () => console.log(`Checking "${o.name}": http://${host}  (answers saved to ${MARKS})`));
