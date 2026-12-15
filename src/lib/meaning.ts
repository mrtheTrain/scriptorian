/**
 * Search by meaning: the reader's words and every verse are turned into vectors by the same small
 * open model (all-MiniLM-L6-v2, Apache 2.0), and verses are ranked by how close their vector is.
 * Verse vectors are built ahead of time (scripts/build-embeddings.mjs → public/embeddings/); the
 * question is embedded here, in the browser, from files on our own site (public/models, bundled runtime),
 * so nothing leaves the device and it works offline once cached.
 */
// The ONNX runtime (loader and WebAssembly) is bundled by Vite, so it is served from our own site.
import ortLoader from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url";
import ortWasm from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url";

export type EmbedMeta = { model: string; dims: number; count: number; scale: number };
export type Hit = { id: number; score: number };

/** The `k` verses whose vectors are closest to `q` (dot product of unit vectors = cosine). */
export function topMatches(q: Float32Array, vectors: Int8Array, meta: EmbedMeta, k: number, keep?: (id: number) => boolean): Hit[] {
  const { dims, count, scale } = meta;
  const best: Hit[] = [];
  let floor = -Infinity;
  for (let id = 0; id < count; id++) {
    if (keep && !keep(id)) continue;
    let s = 0;
    const o = id * dims;
    for (let d = 0; d < dims; d++) s += q[d] * vectors[o + d];
    s *= scale;
    if (best.length < k || s > floor) {
      best.push({ id, score: s });
      best.sort((a, b) => b.score - a.score);
      if (best.length > k) best.pop();
      floor = best[best.length - 1].score;
    }
  }
  return best;
}

let data: Promise<{ meta: EmbedMeta; vectors: Int8Array }> | null = null;
/** The verse vectors (about 16 MB, fetched once). */
export function loadVectors() {
  return (data ??= (async () => {
    const [meta, buf] = await Promise.all([
      fetch("/embeddings/meta.json").then((r) => (r.ok ? (r.json() as Promise<EmbedMeta>) : Promise.reject(new Error("meta")))),
      fetch("/embeddings/verses.i8").then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("vectors")))),
    ]);
    return { meta, vectors: new Int8Array(buf) };
  })().catch((e) => {
    data = null;
    throw e;
  }));
}

type Embedder = (text: string) => Promise<Float32Array>;
let embedder: Promise<Embedder> | null = null;
/** The model, loaded on first search (transformers.js is a separate chunk). */
export function loadEmbedder(model = "Xenova/all-MiniLM-L6-v2") {
  return (embedder ??= (async () => {
    const { env, pipeline } = await import("@huggingface/transformers");
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.localModelPath = "/models/";
    const wasm = env.backends.onnx.wasm!;
    wasm.wasmPaths = { mjs: ortLoader, wasm: ortWasm };
    wasm.numThreads = 1;
    const extract = await pipeline("feature-extraction", model, { dtype: "q8", device: "wasm" });
    return async (text: string) => (await extract(text, { pooling: "mean", normalize: true })).data as Float32Array;
  })().catch((e) => {
    embedder = null;
    throw e;
  }));
}

/** Verses closest in meaning to one verse, using its own stored vector (no model needed). */
export async function similarVerses(id: number, k = 20): Promise<Hit[]> {
  const { meta, vectors } = await loadVectors();
  const q = Float32Array.from(vectors.subarray(id * meta.dims, (id + 1) * meta.dims), (x) => x * meta.scale);
  return topMatches(q, vectors, meta, k + 1, (other) => other !== id).slice(0, k);
}

/** Verses closest in meaning to the reader's words. */
export async function searchByMeaning(text: string, k = 30, keep?: (id: number) => boolean): Promise<Hit[]> {
  const [{ meta, vectors }, embed] = await Promise.all([loadVectors(), loadEmbedder()]);
  return topMatches(await embed(text), vectors, meta, k, keep);
}
