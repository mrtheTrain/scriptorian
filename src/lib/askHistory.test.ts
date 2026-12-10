import { describe, expect, it } from "vitest";
import { refPath, savedTitle, scopeRef } from "./askHistory";

describe("saved questions", () => {
  it("keeps what was asked about as a chapter or verse ref, and links back to it", () => {
    expect(scopeRef({ volume: "bofm", book: "alma", chapter: 32 })).toBe("bofm.alma.32");
    expect(scopeRef({ volume: "bofm", book: "alma", chapter: 32, verse: 21 })).toBe("bofm.alma.32.21");
    expect(refPath("bofm.alma.32")).toBe("/bofm/alma/32");
    expect(refPath("dc.dc.4.2")).toBe("/dc/dc/4#v2");
    expect(savedTitle({ ref: "bofm.alma.32.21", heading: "Alma 32" })).toBe("Alma 32:21");
    expect(savedTitle({ ref: "bofm.alma.32", heading: "Alma 32" })).toBe("Alma 32");
  });
});
