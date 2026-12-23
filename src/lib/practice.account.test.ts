// @vitest-environment jsdom
/**
 * What a reader is learning when signed in. Firestore is stood in for by a small store that answers as it does: a
 * write shows at once and settles when the server has it. The rules tests cover what the server accepts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { Practice } from "./practice";

type Doc = Record<string, unknown>;
const server = vi.hoisted(() => ({ docs: new Map<string, Doc>(), watch: new Set<() => void>(), offline: false, closed: false, user: null as { uid: string } | null }));

vi.mock("./auth", () => ({ useAuth: () => ({ user: server.user, ready: true, available: true, signIn: async () => {}, signOut: async () => {} }) }));
vi.mock("./firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", async (original) => {
  const tell = () => server.watch.forEach((f) => f());
  const settle = () => (server.offline ? new Promise<void>(() => {}) : Promise.resolve());
  const write = (f: () => void) => {
    f();
    queueMicrotask(tell);
    return settle();
  };
  return {
    ...(await original<typeof import("firebase/firestore")>()),
    serverTimestamp: () => "now",
    collection: (_: unknown, ...path: string[]) => path.join("/"),
    doc: (_: unknown, ...path: string[]) => path.join("/"),
    setDoc: (at: string, d: Doc) => write(() => server.docs.set(at, d)),
    deleteDoc: (at: string) => write(() => server.docs.delete(at)),
    writeBatch: () => {
      const all: [string, Doc][] = [];
      return { set: (at: string, d: Doc) => void all.push([at, d]), commit: () => write(() => all.forEach(([at, d]) => server.docs.set(at, d))) };
    },
    onSnapshot: (at: string, _: unknown, next: (s: unknown) => void, fail: () => void) => {
      if (server.closed) return queueMicrotask(fail), () => {};
      const f = () =>
        next({ docs: [...server.docs].filter(([k]) => k.startsWith(`${at}/`)).map(([k, d]) => ({ id: k.slice(at.length + 1), data: () => d })), metadata: { fromCache: server.offline } });
      server.watch.add(f);
      queueMicrotask(f);
      return () => void server.watch.delete(f);
    },
  };
});

const { addDays, forgetPractice, keep } = await import("./practice");
const { usePractice } = await import("./usePractice");
const { today } = await import("./plans");
const now = today();
const old = { step: 3, due: now, last: addDays(now, -14) };
const here = () => JSON.parse(localStorage.getItem("scriptorian.practice") ?? "{}") as Practice;
const account = () => Object.fromEntries([...server.docs].filter(([k]) => k.startsWith("users/ruth/practice/")).map(([k, d]) => [k.slice(20), d]));
const put = (item: string, d: object) => server.docs.set(`users/ruth/practice/${item}`, { ...d, updatedAt: "then" });

beforeEach(() => {
  forgetPractice();
  server.docs.clear();
  Object.assign(server, { offline: false, closed: false, user: null });
});
afterEach(cleanup);

describe("signed in", () => {
  it("takes along what was learned before signing in, and leaves nothing behind in the browser", async () => {
    keep(undefined, "word:quick", "yes", 1);
    keep(undefined, "word:meat", "yes", 1);
    put("word:meat", { ...old, last: now }); // further along in the account the same day
    put("verse:nt.john.3.16", old);
    server.user = { uid: "ruth" };
    const { result } = renderHook(() => usePractice());
    expect(result.current.items).toBeNull(); // not "nothing": it hasn't been read yet
    await waitFor(() => expect(here()).toEqual({}));
    expect(account()["word:quick"]).toEqual({ step: 1, due: addDays(now, 3), last: now, updatedAt: "now" });
    expect(account()["word:meat"]).toMatchObject({ step: 3, updatedAt: "then" });
    expect(Object.keys(result.current.items!).sort()).toEqual(["verse:nt.john.3.16", "word:meat", "word:quick"]);
  });

  it("keeps a review in the account, from where it stood, and lets it go", async () => {
    put("verse:nt.john.3.16", old);
    server.user = { uid: "ruth" };
    const { result } = renderHook(() => usePractice());
    await waitFor(() => expect(result.current.items).not.toBeNull());
    act(() => void expect(result.current.keep("verse:nt.john.3.16", "yes")).toEqual({ step: 4, due: addDays(now, 30), last: now }));
    expect(account()["verse:nt.john.3.16"]).toEqual({ step: 4, due: addDays(now, 30), last: now, updatedAt: "now" });
    await waitFor(() => expect(result.current.items!["verse:nt.john.3.16"].step).toBe(4));
    act(() => result.current.letGo(["verse:nt.john.3.16"]));
    await waitFor(() => expect(result.current.items).toEqual({}));
    expect(here()).toEqual({});
  });

  it("offline, shows both and keeps the browser's copy until the server has it", async () => {
    keep(undefined, "word:quick", "yes", 1);
    put("verse:nt.john.3.16", old);
    Object.assign(server, { offline: true, user: { uid: "ruth" } });
    const { result } = renderHook(() => usePractice());
    await waitFor(() => expect(Object.keys(result.current.items ?? {}).sort()).toEqual(["verse:nt.john.3.16", "word:quick"]));
    expect(Object.keys(here())).toEqual(["word:quick"]);
    server.offline = false;
    act(() => server.watch.forEach((f) => f()));
    await waitFor(() => expect(here()).toEqual({}));
    expect(account()["word:quick"]).toBeDefined();
  });

  it("carries on in the browser when the account can't be read", async () => {
    Object.assign(server, { closed: true, user: { uid: "ruth" } });
    const { result } = renderHook(() => usePractice());
    await waitFor(() => expect(result.current.items).toEqual({}));
    act(() => void result.current.keep("word:quick", "no"));
    expect(here()["word:quick"].step).toBe(0);
    expect(result.current.items!["word:quick"].step).toBe(0);
    expect(account()).toEqual({});
  });

  it("signing out leaves nothing of the reader's on the device", async () => {
    keep(undefined, "word:quick", "yes", 1);
    Object.assign(server, { offline: true, user: { uid: "ruth" } });
    const { result, rerender } = renderHook(() => usePractice());
    await waitFor(() => expect(result.current.items).not.toBeNull());
    server.user = null;
    act(() => forgetPractice());
    rerender();
    expect(result.current.items).toEqual({});
    expect(localStorage.getItem("scriptorian.practice")).toBeNull();
  });
});
