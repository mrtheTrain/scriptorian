import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

/** Runs `public/sw.js` with a stand-in cache and network, and answers requests the way the browser would ask it to. */
function worker(network: (path: string, init?: RequestInit) => Promise<Response>) {
  const stores = new Map<string, Map<string, Response>>();
  const path = (r: Request | string) => new URL(typeof r === "string" ? r : r.url, "https://scriptorian.test").pathname;
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const s = stores.get(name)!;
    return {
      match: async (r: Request | string) => s.get(path(r))?.clone(),
      put: async (r: Request | string, res: Response) => void s.set(path(r), res),
      addAll: async (paths: string[]) => void (await Promise.all(paths.map(async (p) => s.set(p, await network(p))))),
    };
  };
  const listeners = new Map<string, (e: unknown) => void>();
  const self = { location: { origin: "https://scriptorian.test" }, addEventListener: (type: string, f: (e: unknown) => void) => listeners.set(type, f), skipWaiting: () => {}, clients: { claim: () => {} } };
  const caches = { open, match: async (r: string, { cacheName }: { cacheName: string }) => (await open(cacheName)).match(r), keys: async () => [...stores.keys()], delete: async (n: string) => stores.delete(n) };
  const calls: (RequestInit | undefined)[] = [];
  const fetch = (r: Request, init?: RequestInit) => (calls.push(init), network(path(r), init));
  new Function("self", "caches", "fetch", readFileSync("public/sw.js", "utf8"))(self, caches, fetch);
  const pending: Promise<unknown>[] = [];
  const get = (p: string): Promise<Response> => {
    let answer: Promise<Response> | undefined;
    listeners.get("fetch")!({ request: new Request(`https://scriptorian.test${p}`), respondWith: (r: Promise<Response>) => (answer = r), waitUntil: (w: Promise<unknown>) => pending.push(w) });
    if (!answer) throw new Error(`${p} was left to the browser`);
    return answer;
  };
  const install = () => listeners.get("install")!({ waitUntil: (w: Promise<unknown>) => pending.push(w) });
  return { get, calls, install, settled: () => Promise.all(pending) };
}

const NAMES = "/insights/names.json";

describe("how long browsers keep the data", () => {
  const { headers } = JSON.parse(readFileSync("firebase.json", "utf8")).hosting as { headers: { source: string; headers: { key: string; value: string }[] }[] };
  const rules = headers.map((h) => [h.source, h.headers.find((x) => x.key === "Cache-Control")?.value]);

  it("is never without asking, and only Firebase's servers may answer for the site", () => {
    expect(rules).toEqual([
      ["**", "no-cache"],
      ["/assets/**", "public, max-age=31536000, immutable"],
      ["**/*.@(json|i8|onnx)", "public, max-age=0, must-revalidate, s-maxage=86400"],
    ]);
  });
});

describe("the offline copy of the data", () => {
  afterEach(() => vi.useRealTimers());

  it("shows a correction the first time it's asked for, and checks past the browser's own copy", async () => {
    let text = "old";
    const w = worker(async () => new Response(text));
    expect(await (await w.get(NAMES)).text()).toBe("old");
    text = "new";
    expect(await (await w.get(NAMES)).text()).toBe("new");
    expect(w.calls.every((init) => init?.cache === "no-cache")).toBe(true);
  });

  it("opens what was read before when there is no connection, or the server has trouble", async () => {
    let network = async () => new Response("saved");
    const w = worker(() => network());
    await w.get(NAMES);
    network = async () => Promise.reject(new TypeError("offline"));
    expect(await (await w.get(NAMES)).text()).toBe("saved");
    network = async () => new Response("trouble", { status: 503 });
    expect(await (await w.get(NAMES)).text()).toBe("saved");
    expect((await w.get("/insights/never-opened.json")).status).toBe(503);
  });

  it("keeps the logo for reading offline", async () => {
    let network = async () => new Response("logo");
    const w = worker(() => network());
    w.install();
    await w.settled();
    network = async () => Promise.reject(new TypeError("offline"));
    expect(await (await w.get("/favicon.svg")).text()).toBe("logo");
  });

  it("doesn't wait long for a slow connection, and keeps the newer copy for next time", async () => {
    let text = "old", delay = 0;
    const w = worker(() => new Promise((done) => setTimeout(() => done(new Response(text)), delay)));
    await w.get(NAMES);
    vi.useFakeTimers();
    [text, delay] = ["new", 5000];
    const slow = w.get(NAMES);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await (await slow).text()).toBe("old");
    await vi.advanceTimersByTimeAsync(5000);
    await w.settled();
    const next = w.get(NAMES);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await (await next).text()).toBe("new");
  });

  it("doesn't hold up a search for the large model files", async () => {
    let network: () => Promise<Response> = async () => new Response("vectors");
    const w = worker(() => network());
    await w.get("/embeddings/verses.i8");
    network = () => new Promise(() => {}); // never answers
    expect(await (await w.get("/embeddings/verses.i8")).text()).toBe("vectors");
  });
});
