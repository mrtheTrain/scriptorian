/** Asking Gemini again when it turns a question away or breaks off part way, with a stand-in for Gemini. */
import { beforeEach, expect, it, vi } from "vitest";

const generate = vi.hoisted(() => vi.fn());
vi.mock("./firebase", () => ({ app: {}, isFirebaseConfigured: true }));
vi.mock("firebase/app-check", () => ({ initializeAppCheck: () => ({}), ReCaptchaEnterpriseProvider: class {} }));
vi.mock("firebase/ai", () => ({ getAI: () => ({}), GoogleAIBackend: class {}, getGenerativeModel: () => ({ generateContentStream: generate }) }));

import { askQuestion, NoAnswer } from "./ask";

const broken = () => new Error("AI: Failed to parse stream (AI/parse-failed)");
/** A reply that arrives in pieces, then fails if told to. */
function reply(pieces: string[], failure?: Error) {
  const stream = (async function* () {
    for (const p of pieces) yield { text: () => p };
    if (failure) throw failure;
  })();
  return { stream, response: failure ? Promise.reject(failure) : Promise.resolve({}) };
}
const ask = (onText: (t: string) => void = () => {}) => askQuestion({ kind: "all", heading: "the scriptures" }, "What is faith?", { groups: [], facts: [] }, [], onText);

beforeEach(() => {
  generate.mockReset();
  vi.stubGlobal("self", globalThis);
});

it("begins an answer again when it breaks off, and keeps none of the first", async () => {
  generate.mockResolvedValueOnce(reply(["Faith is ho"], broken())).mockResolvedValueOnce(reply(["Faith is ", "hope."]));
  const seen: string[] = [];
  expect(await ask((t) => seen.push(t))).toBe("Faith is hope.");
  expect(seen).toEqual(["Faith is ho", "Faith is ", "Faith is hope."]);
});
it("doesn't ask again for a failure that would only repeat", async () => {
  generate.mockRejectedValue(new Error("429 RESOURCE_EXHAUSTED"));
  await expect(ask()).rejects.toThrow(/429/);
  expect(generate).toHaveBeenCalledTimes(1);
});
it("says so when the answer is empty", async () => {
  generate.mockResolvedValue(reply([]));
  await expect(ask()).rejects.toBeInstanceOf(NoAnswer);
});
