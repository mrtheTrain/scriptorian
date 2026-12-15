/** Deleting an account must reach every collection a reader's data can live in. */
import rules from "../../firestore.rules?raw";
import { describe, expect, it } from "vitest";
import { USER_COLLECTIONS } from "./account";

describe("deleteUserData", () => {
  it("covers every collection under users/{uid} in firestore.rules", () => {
    const inRules = [...rules.matchAll(/match \/(\w+)\/\{\w+\}/g)].map((m) => m[1]).filter((c) => c !== "users" && c !== "databases");
    expect([...USER_COLLECTIONS].sort()).toEqual([...new Set(inRules)].sort());
  });
});

describe("plainData", async () => {
  const { plainData } = await import("./account");
  it("turns Firestore timestamps into ISO dates, deeply", () => {
    const ts = { toDate: () => new Date("2026-12-14T10:00:00Z") };
    expect(plainData({ a: ts, b: [ts, 1], c: { d: "x" } })).toEqual({ a: "2026-12-14T10:00:00.000Z", b: ["2026-12-14T10:00:00.000Z", 1], c: { d: "x" } });
  });
});
