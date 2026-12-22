/**
 * Test setup: requests for the app's static data ("/scriptures/…", "/stats/…", "/insights/…",
 * "/dictionary/…") are answered from public/, so tests run against the real data without a server.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const path = url.replace(/^https?:\/\/[^/]+/, "");
  if (path.startsWith("/")) {
    try {
      const body = await readFile(join(process.cwd(), "public", decodeURIComponent(path.split("?")[0])));
      return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  }
  return realFetch(input, init);
}) as typeof fetch;

// jsdom doesn't lay pages out, so it has no scrollIntoView.
if (typeof Element !== "undefined") Element.prototype.scrollIntoView ??= () => {};
