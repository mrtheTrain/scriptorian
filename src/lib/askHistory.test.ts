import { describe, expect, it } from "vitest";
import { conversations, newAskId, refPath, savedTitle, scopeOf, scopeRef, type SavedAsk } from "./askHistory";
import type { AskScope } from "./askSources";

const chapter = (verse?: number): AskScope => ({ kind: "chapter", volume: "bofm", book: "alma", chapter: 32, verse, heading: "Alma 32" });

describe("saved questions", () => {
  it("keeps what was asked about as a chapter or verse ref, and links back to it", () => {
    expect(scopeRef(chapter())).toBe("bofm.alma.32");
    expect(scopeRef(chapter(21))).toBe("bofm.alma.32.21");
    expect(refPath("bofm.alma.32")).toBe("/bofm/alma/32");
    expect(refPath("dc.dc.4.2")).toBe("/dc/dc/4#v2");
    expect(savedTitle({ ref: "bofm.alma.32.21", heading: "Alma 32" })).toBe("Alma 32:21");
    expect(savedTitle({ ref: "bofm.alma.32", heading: "Alma 32" })).toBe("Alma 32");
  });
  it("keeps words, roots, names and all the scriptures too", () => {
    expect(refPath("word:faith")).toBe("/word/faith");
    expect(refPath("all")).toBe("/ask");
    expect(savedTitle({ ref: "name:Joseph Smith, Jun.", heading: "Joseph Smith, Jun." })).toBe("Joseph Smith, Jun.");
  });
  it.each<AskScope>([chapter(), chapter(21), { kind: "item", item: "word:faith", heading: "faith" }, { kind: "all", heading: "the scriptures" }])("takes %j up again", (scope) => {
    expect(scopeOf({ ref: scopeRef(scope), heading: scope.heading })).toEqual(scope);
  });
  it("puts a conversation's questions together in the order they were asked, the newest conversation first", () => {
    const saved = (id: string, thread = id) => ({ id, thread }) as SavedAsk;
    const newestFirst = [saved("d", "a"), saved("c"), saved("b", "a"), saved("a")];
    expect(conversations(newestFirst).map((t) => t.map((a) => a.id))).toEqual([["a", "b", "d"], ["c"]]);
  });
  it("makes ids the database accepts", () => {
    const ids = Array.from({ length: 50 }, newAskId);
    expect(new Set(ids).size).toBe(50);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9]{20}$/);
  });
});
