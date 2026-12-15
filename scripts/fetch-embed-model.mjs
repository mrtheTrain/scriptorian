// Downloads the sentence-embedding model used for search by meaning (all-MiniLM-L6-v2, Apache 2.0,
// 8-bit ONNX build by Xenova) into public/models/, so the browser loads it from our own site (CSP: self only) and caches it offline.
// The ONNX runtime is bundled by Vite (src/lib/meaning.ts).
// The same files embed the verses at build time (build-embeddings.mjs) and the reader's question in
// the browser (src/lib/meaning.ts): both sides must use the identical model.
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const MODEL = "Xenova/all-MiniLM-L6-v2";
const FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "onnx/model_quantized.onnx"];

for (const f of FILES) {
  const out = join(root, "public/models", MODEL, f);
  if (existsSync(out)) continue;
  const res = await fetch(`https://huggingface.co/${MODEL}/resolve/main/${f}`);
  if (!res.ok) throw new Error(`${f}: ${res.status}`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, Buffer.from(await res.arrayBuffer()));
  console.log("fetched", f);
}

console.log("model ready");
