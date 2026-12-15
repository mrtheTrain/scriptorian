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
