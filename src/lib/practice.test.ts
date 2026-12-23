// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { addDays, dueItems, forgetPractice, GAPS, GROWTH, keep, letGo, merge, readPractice, review, whenDue, type Practice } from "./practice";
import { today } from "./plans";

const NOW = "2026-12-30";
const at = (step: number, due: string, last = "2026-12-01") => ({ step, due, last });

describe("when things come back", () => {
  it("counts days across months, years and a leap day", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("comes back in a day, then three, then a week, and on to four months", () => {
    let p = review(undefined, "yes", NOW);
    let now = NOW;
    const gaps: number[] = [];
    for (let i = 0; i < 9; i++) {
      gaps.push((Date.parse(p.due) - Date.parse(now)) / 86400000);
      now = p.due;
      p = review(p, "yes", now);
    }
    expect(gaps).toEqual([1, 3, 7, 14, 30, 60, 120, 120, 120]);
    expect(GROWTH).toHaveLength(GAPS.length);
  });

  it("a word known at first sight can start further on", () => {
    expect(review(undefined, "yes", NOW, 1)).toEqual({ step: 1, due: "2027-01-02", last: NOW });
    expect(review(undefined, "no", NOW, 1).step).toBe(0);
  });

  it("starts again tomorrow after a miss, and keeps its place after a near one", () => {
    expect(review(at(4, NOW), "no", NOW)).toEqual({ step: 0, due: "2026-12-31", last: NOW });
    expect(review(at(4, NOW), "almost", NOW)).toEqual({ step: 4, due: "2026-12-31", last: NOW });
  });

  it("going over something early doesn't hurry it on", () => {
    expect(review(at(2, "2027-01-04"), "yes", NOW)).toEqual({ step: 2, due: "2027-01-04", last: NOW });
  });

  it("missing days costs nothing", () => {
    expect(review(at(3, "2026-10-01"), "yes", NOW)).toMatchObject({ step: 4, due: "2027-01-29" });
  });

  it("lists what is ready, the longest waiting first", () => {
    const items: Practice = { "verse:nt.john.3.16": at(1, NOW), "verse:ot.ps.23.1": at(1, "2026-12-02"), "verse:ot.gen.1.1": at(1, "2026-12-31"), "word:quick": at(0, "2026-12-01") };
    expect(dueItems(items, "verse", NOW)).toEqual(["verse:ot.ps.23.1", "verse:nt.john.3.16"]);
    expect(dueItems(items, "word", NOW)).toEqual(["word:quick"]);
  });

  it("says when in plain words", () => {
    expect(["2026-12-01", NOW, "2026-12-31", "2027-01-02", "2027-01-13"].map((d) => whenDue(d, NOW))).toEqual(["today", "today", "tomorrow", "in 3 days", "on January 13"]);
  });
});

describe("keeping it", () => {
  beforeEach(() => forgetPractice());

  it("ignores anything malformed", () => {
    const good = at(2, NOW);
    expect(readPractice({ "verse:bofm.alma.32.21-23": good, "word:quick": { ...good, extra: 1 }, "name:Alma": good, nonsense: good, "word:meat": { ...good, step: 9 }, "word:let": { ...good, due: "soon" }, "word:tale": null })).toEqual({
      "verse:bofm.alma.32.21-23": good,
      "word:quick": good,
    });
    for (const x of [null, 3, "x", []]) expect(readPractice(x)).toEqual({});
  });

  it("joins two copies, keeping the later review of each", () => {
    const a: Practice = { "word:let": at(5, NOW, "2026-12-01"), "word:meat": at(1, NOW, "2026-12-09") };
    const b: Practice = { "word:let": at(0, NOW, "2026-12-08"), "word:meat": at(2, NOW, "2026-12-09"), "word:tale": at(0, NOW) };
    expect(merge(a, b)).toEqual({ ...b });
    expect(merge(b, a)).toEqual({ ...b });
  });

  it("signed out, is kept in this browser until it is let go", () => {
    expect(keep(undefined, "word:quick", "yes", 1).step).toBe(1);
    keep(undefined, "verse:nt.john.3.16", "no");
    expect(JSON.parse(localStorage.getItem("scriptorian.practice")!)["word:quick"]).toMatchObject({ step: 1, last: today() });
    letGo(undefined, ["word:quick", "word:never"]);
    expect(Object.keys(JSON.parse(localStorage.getItem("scriptorian.practice")!))).toEqual(["verse:nt.john.3.16"]);
    letGo(undefined, ["verse:nt.john.3.16"]);
    expect(localStorage.getItem("scriptorian.practice")).toBeNull();
  });

  it("two tabs don't write over each other", () => {
    keep(undefined, "word:quick", "yes");
    const other = { ...JSON.parse(localStorage.getItem("scriptorian.practice")!), "word:meat": at(2, NOW) };
    localStorage.setItem("scriptorian.practice", JSON.stringify(other));
    window.dispatchEvent(new StorageEvent("storage", { key: "scriptorian.practice" }));
    keep(undefined, "word:let", "yes");
    expect(Object.keys(JSON.parse(localStorage.getItem("scriptorian.practice")!)).sort()).toEqual(["word:let", "word:meat", "word:quick"]);
  });
});
