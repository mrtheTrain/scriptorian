import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { recoverPos, websterParagraphs } from "./webster-text.mjs";

const fix = (paras: string[]) => websterParagraphs(paras);

describe("recoverPos", () => {
  it("reads garbled parts of speech", () => {
    expect(recoverPos("nxn. That which attracts.")).toEqual({ pos: "n.", rest: "That which attracts." });
    expect(recoverPos("». t. [L. lorico.]")).toEqual({ pos: "v. t.", rest: "[L. lorico.]" });
    expect(recoverPos("». A mineral.")).toEqual({ pos: "n.", rest: "A mineral." });
    expect(recoverPos(", v. 7. To press in numbers.")).toEqual({ pos: "v. i.", rest: "To press in numbers." });
    expect(recoverPos(", v.t. [re and attempt.]")).toEqual({ pos: "v. t.", rest: "[re and attempt.]" });
    expect(recoverPos("a, Pertaining to Luther.")).toEqual({ pos: "a.", rest: "Pertaining to Luther." });
  });
  it("leaves real text and ambiguous garbles alone", () => {
    expect(recoverPos("A plant of the genus Primula.")).toBeNull();
    expect(recoverPos("2a. [L. adiposus.]")).toBeNull(); // adjectives and nouns both
    expect(recoverPos("n. A noun the parser found.")).toBeNull(); // nothing to recover
  });
});

describe("websterParagraphs", () => {
  it("restores the s as z. note and the respelling's stress mark", () => {
    expect(fix(["sasz. [Fr. abuser.]"])).toEqual(["s as z. [Fr. abuser.]"]);
    expect(fix(["s asz. To feed on shoots."])).toEqual(["s as z. To feed on shoots."]);
    expect(fix(["7. sas z. [L. arrodo.] A gnawing."])).toEqual(["s as z. [L. arrodo.] A gnawing."]);
    // The etymology's bracket stays, so the reader still folds it away.
    expect(fix(["[s as z. (Sax. bosm.]"])).toEqual(["s as z. [Sax. bosm.]"]);
    expect(fix(["[sasz. (Fr. divers.]"])).toEqual(["s as z. [Fr. divers.]"]);
    expect(fix(["s as z."])).toEqual(["s as z."]);
    expect(fix(["12. sasz. ([D. kruissen.] To sail"])).toEqual(["s as z. [D. kruissen.] To sail"]);
    expect(fix(["biz/ness. Employment."])).toEqual(["biz'ness. Employment."]);
    // Only the first paragraph, and "s as z." already right stays as it is.
    expect(fix(["s as z. [L.]", "sasz. later"])).toEqual(["s as z. [L.]", "sasz. later"]);
  });
  it("mends citations", () => {
    expect(fix(["In music. Encyc,"])).toEqual(["In music. Encyc."]);
    expect(fix(["To frown. Encye,"])).toEqual(["To frown. Encyc."]);
    expect(fix(["A. D. 381. Enajc."])).toEqual(["A. D. 381. Encyc."]);
    expect(fix(["Articles. Shak", "Winds. Shak, [See Taint.]"])).toEqual(["Articles. Shak.", "Winds. Shak. [See Taint.]"]);
    expect(fix(["Of a magazine.. Encyc."])).toEqual(["Of a magazine. Encyc."]);
    expect(fix(["A writer of ballads. Overbury,"])).toEqual(["A writer of ballads. Overbury."]);
  });
  it("keeps commas that carry on", () => {
    expect(fix(["The latter is called. Hence,"])).toEqual(["The latter is called. Hence,"]);
    expect(fix(["the Law; the Prophets,"])).toEqual(["the Law; the Prophets,"]);
    expect(fix(["the allotments of Providence,"])).toEqual(["the allotments of Providence,"]);
    expect(fix(["Shakspeare wrote it."])).toEqual(["Shakspeare wrote it."]);
  });
});

describe("the shipped dictionary", () => {
  const load = (f: string) => JSON.parse(readFileSync(`public/dictionary/${f}.json`, "utf8"));
  it("has the s as z. note, parts of speech and notes restored", () => {
    expect(load("ab").abuse[0].p[0]).toMatch(/^s as z\. \[Fr\. abuser/);
    expect(load("al").allicient[0]).toMatchObject({ pos: "n.", p: ["That which attracts. [Not used.] Robinson."] });
    expect(load("wh")["white-darnel"][0].pos).toBe("n.");
    expect(load("bl").blaze.some((e: { p: string[] }) => e.p.some((p) => p.includes("[Not used. See Blazon.]")))).toBe(true);
    expect(load("cl").clarity[0].p[1]).toContain("[Little used.]");
    expect(load("ha").hagiography[0].p[1]).toContain("the Prophets, or Nevim; and the Cetuvim");
    expect(load("di").divers[0].p[0]).toMatch(/^s as z\. \[Fr\. divers;/);
    expect(load("re").reside[0].p[0]).toMatch(/^s as z\. \[Fr\. resider;/);
  });
  it("keeps one copy of an entry scanned twice", () => {
    expect(load("se").seedling).toHaveLength(1);
  });
});
