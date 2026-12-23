// For the pages the owner runs on this computer beside the scans of Webster's 1828 dictionary (npm run
// accuracy:check, npm run headwords): the page images, and a small server only that page can talk to.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";

const IMAGES = "data/raw/webster1828/accuracy-images";
const ITEMS = { "01": ["americandictiona01websrich", 1012], "02": ["americandictiona02websrich", 951] };

const loading = new Map();
/** A page's image, from the Internet Archive the first time and kept in data/raw/ after that. */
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

/**
 * Serves `page` (an HTML file) at http://localhost:<port>/, the scans at /image/<volume>/<n>, what `data()` returns at
 * /data, and gives what is posted to `path` to `save`, answering with what it returns.
 */
export function servePage({ port, page, data, path, save, ready }) {
  mkdirSync(IMAGES, { recursive: true });
  const host = `localhost:${port}`;
  return createServer(async (req, res) => {
    const send = (code, type, body) => res.writeHead(code, { "content-type": type }).end(body);
    try {
      // Only this page may talk to the server, not another site open in the browser.
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== `http://${host}`)) return send(403, "text/plain", "no");
      const img = /^\/image\/(01|02)\/(\d{1,4})$/.exec(req.url);
      if (img && Number(img[2]) <= ITEMS[img[1]][1]) return send(200, "image/jpeg", await image(img[1], Number(img[2])));
      if (req.url === "/data") return send(200, "application/json", JSON.stringify(data()));
      if (req.url === path && req.method === "POST") {
        let body = "";
        for await (const c of req) if ((body += c).length > 100000) return send(413, "text/plain", "too long");
        return send(200, "application/json", JSON.stringify(save(JSON.parse(body)) ?? {}));
      }
      if (req.url === "/") return send(200, "text/html; charset=utf-8", readFileSync(page));
      send(404, "text/plain", "not found");
    } catch (e) {
      send(500, "text/plain", String(e.message ?? e));
    }
  }).listen(Number(port), "localhost", () => ready?.(`http://${host}`));
}
