// For every verse, the 15 verses closest to it in meaning, worked out from the search model's vectors
// (public/embeddings/verses.i8, so run it after build-embeddings.mjs; `npm run embed:build` runs both).
// Writes public/embeddings/similar/<volume>/<book>.json: [chapter][verse] -> verse ids, closest first.
// The verse panel reads one small file instead of downloading all 16 MB of vectors.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

const K = 15;

if (!isMainThread) {
  const { shared, dims, count } = workerData;
  const vectors = new Int8Array(shared);
  parentPort.on("message", ([from, to]) => {
    const out = [];
    for (let a = from; a < to; a++) {
      const ids = [], scores = [];
      for (let b = 0; b < count; b++) {
        if (b === a) continue;
        let s = 0;
        for (let d = 0, i = a * dims, j = b * dims; d < dims; d++) s += vectors[i + d] * vectors[j + d];
        if (ids.length === K && s <= scores[K - 1]) continue;
        let at = ids.length;
        while (at > 0 && scores[at - 1] < s) at--;
        ids.splice(at, 0, b);
        scores.splice(at, 0, s);
        if (ids.length > K) (ids.pop(), scores.pop());
      }
      out.push(ids);
    }
    parentPort.postMessage([from, out]);
  });
} else {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const OUT = join(root, "public/embeddings/similar");
  const layout = JSON.parse(await readFile(join(root, "public/stats/layout.json"), "utf8"));
  const { dims, count } = JSON.parse(await readFile(join(root, "public/embeddings/meta.json"), "utf8"));
  const bytes = await readFile(join(root, "public/embeddings/verses.i8"));
  const verses = layout.books.reduce((n, b) => n + b.c.reduce((a, c) => a + c, 0), 0);
  if (verses !== count || bytes.length !== count * dims) throw new Error(`The vectors are for ${count} verses, the text has ${verses}. Run npm run embed:build.`);

  const shared = new SharedArrayBuffer(bytes.length);
  new Int8Array(shared).set(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length));
  const nearest = new Array(count);
  const STEP = 250;
  let next = 0, done = 0;
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism() - 1) }, () =>
      new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { shared, dims, count } });
        const give = () => {
          if (next >= count) return void worker.terminate().then(resolve);
          worker.postMessage([next, Math.min(count, next + STEP)]);
          next += STEP;
        };
        worker.on("error", reject);
        worker.on("message", ([from, lists]) => {
          lists.forEach((ids, i) => (nearest[from + i] = ids));
          done += lists.length;
          if (done % 10000 < STEP) console.log(`${done} / ${count} (${Math.round((Date.now() - t0) / 1000)}s)`);
          give();
        });
        give();
      }),
    ),
  );

  await rm(OUT, { recursive: true, force: true });
  let id = 0, size = 0;
  for (const b of layout.books) {
    const json = JSON.stringify(b.c.map((n) => Array.from({ length: n }, () => nearest[id++])));
    await mkdir(join(OUT, b.v), { recursive: true });
    await writeFile(join(OUT, b.v, `${b.b}.json`), json);
    size += json.length;
  }
  console.log(`wrote the closest ${K} verses to each of ${count}, ${(size / 1e6).toFixed(1)} MB`);
}
