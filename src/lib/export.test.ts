import { describe, expect, it } from "vitest";
import { csvText, fileSlug } from "./export";

describe("csvText", () => {
  it("writes a header and rows separated by CRLF", () => {
    expect(csvText({ header: ["Word", "Uses"], rows: [["faith", 3], ["hope", 1]] })).toBe("Word,Uses\r\nfaith,3\r\nhope,1");
  });
  it("quotes fields with commas, quotes or line breaks and doubles quotes", () => {
    const text = csvText({ header: ["A"], rows: [["Alma 32:21, 27"], ['said "faith"'], ["two\nlines"]] });
    expect(text.split("\r\n")).toEqual(["A", '"Alma 32:21, 27"', '"said ""faith"""', '"two\nlines"']);
  });
  it("keeps text a spreadsheet would run as a formula as plain text", () => {
    expect(csvText({ header: ["A"], rows: [["=SUM(1)"], ["+1"], ["@me"], [-3]] }).split("\r\n")).toEqual(["A", "'=SUM(1)", "'+1", "'@me", "-3"]);
  });
  it("keeps accents and dashes as text", () => {
    expect(csvText({ header: ["Book"], rows: [["Joseph Smith—History"]] })).toContain("Joseph Smith—History");
  });
});

describe("fileSlug", () => {
  it("makes a safe, prefixed file name", () => {
    expect(fileSlug("Names for Deity")).toBe("scriptorian-names-for-deity");
    expect(fileSlug("Compare: Alma & Helaman!")).toBe("scriptorian-compare-alma-helaman");
  });
  it("keeps names short", () => {
    expect(fileSlug("x".repeat(300)).length).toBeLessThanOrEqual("scriptorian-".length + 70);
  });
});
