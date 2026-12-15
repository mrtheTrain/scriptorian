// Embeds every verse for search by meaning (run after data:build and stats:build, and after
// `node scripts/fetch-embed-model.mjs`). Writes public/embeddings/verses.i8: one 384-number vector per
// verse in verse-id order (layout.json), as signed bytes scaled by meta.json's `scale`, and meta.json.
// Vectors are unit length before scaling, so ranking by dot product is ranking by cosine.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { env, pipeline } from "@huggingface/transformers";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = "Xenova/all-MiniLM-L6-v2";
env.localModelPath = join(root, "public/models") + "/";
env.allowRemoteModels = false;

const layout = JSON.parse(await readFile(join(root, "public/stats/layout.json"), "utf8"));
const verses = [];
for (const b of layout.books) {
  const book = JSON.parse(await readFile(join(root, "public/scriptures", b.v, `${b.b}.json`), "utf8"));
  book.chapters.forEach((c, i) => {
    if (c.verses.length !== b.c[i]) throw new Error(`${b.b} ${i + 1}: layout says ${b.c[i]} verses, text has ${c.verses.length}`);
    verses.push(...c.verses);
  });
}
console.log(`${verses.length} verses`);

const embed = await pipeline("feature-extraction", MODEL, { dtype: "q8" });
const DIMS = 384;
const all = new Float32Array(verses.length * DIMS);
const BATCH = 64;
const t0 = Date.now();
for (let i = 0; i < verses.length; i += BATCH) {
  const out = await embed(verses.slice(i, i + BATCH), { pooling: "mean", normalize: true });
  all.set(out.data, i * DIMS);
  if ((i / BATCH) % 50 === 0) console.log(`${i} / ${verses.length} (${Math.round((Date.now() - t0) / 1000)}s)`);
}

let max = 0;
for (const x of all) max = Math.max(max, Math.abs(x));
const scale = max / 127;
const bytes = new Int8Array(all.length);
for (let i = 0; i < all.length; i++) bytes[i] = Math.round(all[i] / scale);

await mkdir(join(root, "public/embeddings"), { recursive: true });
await writeFile(join(root, "public/embeddings/verses.i8"), bytes);
await writeFile(join(root, "public/embeddings/meta.json"), JSON.stringify({ model: MODEL, dims: DIMS, count: verses.length, scale }));
console.log(`wrote ${(bytes.length / 1e6).toFixed(1)} MB`);
