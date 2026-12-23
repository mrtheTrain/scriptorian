// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});
const load = () => import("./drafts");

describe("the connection being gathered", () => {
  it("lasts through a reload, without repeats, up to twelve things", async () => {
    let d = await load();
    expect(d.gather(["verse:bofm.alma.32.21", "word:faith"])).toBe(true);
    d.gather(["word:faith"]);
    vi.resetModules();
    d = await load();
    expect(d.getGathering().items).toEqual(["verse:bofm.alma.32.21", "word:faith"]);
    expect(d.gather("abcdefghijk".split("").map((c) => `word:${c}`))).toBe(false); // eleven more: too many
    expect(d.getGathering().items).toHaveLength(2);
    d.letGo("verse:bofm.alma.32.21");
    expect(d.getGathering().items).toEqual(["word:faith"]);
  });
  it("ignores anything damaged in the browser's storage", async () => {
    localStorage.setItem("scriptorian.connection", '{"items":["word:faith","junk",7],"text":3,"tags":"x"}');
    expect((await load()).getGathering()).toEqual({ items: ["word:faith"], text: "", tags: [] });
    localStorage.setItem("scriptorian.connection", "{not json");
    vi.resetModules();
    expect((await load()).getGathering().items).toEqual([]);
  });
});

describe("the note being written", () => {
  it("is kept for its own verse until saved, and gone after signing out", async () => {
    const d = await load();
    d.keepNoteDraft("bofm.alma.32.21", { ref: "bofm.alma.32.21", text: "half a thought", tags: [] });
    expect(d.getNoteDraft("bofm.alma.32.21")?.text).toBe("half a thought");
    expect(d.getNoteDraft("bofm.alma.32.22")).toBeNull();
    d.keepNoteDraft("bofm.alma.32.22", null); // another verse's empty note doesn't remove it
    expect(d.getNoteDraft("bofm.alma.32.21")).not.toBeNull();
    d.gather(["word:faith"]);
    d.forgetDrafts();
    expect(d.getNoteDraft("bofm.alma.32.21")).toBeNull();
    expect(Object.keys(localStorage)).toEqual([]);
  });
});
