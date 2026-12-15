import { describe, expect, it } from "vitest";
import { loadLibrary } from "./scriptures";
import { dayChapters, planStatus, scopeChapters, stepLabel, streak, type Plan } from "./plans";

describe("study plans", () => {
  it("splits a volume into even days that cover every chapter once", async () => {
    const lib = await loadLibrary();
    const chapters = scopeChapters(lib, "bofm");
    expect(chapters.length).toBe(239);
    const all = Array.from({ length: 90 }, (_, d) => dayChapters(chapters, 90, d)).flat();
    expect(all).toEqual(chapters);
    expect(stepLabel(dayChapters(chapters, 90, 0))).toBe("1 Nephi 1–2");
  });
  it("labels days that cross books or are one-chapter books", async () => {
    const lib = await loadLibrary();
    const ch = scopeChapters(lib, "bofm");
    const enos = ch.findIndex((c) => c.book === "enos");
    expect(stepLabel(ch.slice(enos, enos + 1))).toBe("Enos");
    expect(stepLabel(ch.slice(enos - 1, enos + 1))).toBe("Jacob 7 – Enos");
  });
  it("never has more days than chapters", async () => {
    const lib = await loadLibrary();
    const ch = scopeChapters(lib, "bofm/enos");
    expect(dayChapters(ch, 30, 0)).toHaveLength(1);
    expect(dayChapters(ch, 30, 1)).toHaveLength(0);
  });
  it("knows the next day and how far behind the calendar a plan is", () => {
    const ch = Array.from({ length: 10 }, (_, i) => ({ volume: "v", book: "b", title: "B", chapter: i + 1, single: false }));
    const plan: Plan = { id: "x", scope: "v", days: 10, start: "2026-12-01", done: [0, 1, 3], log: [] };
    expect(planStatus(plan, ch, "2026-12-05")).toMatchObject({ next: 2, finished: 3, behind: 2, complete: false });
  });
  it("counts a streak through yesterday, broken by a missed day", () => {
    expect(streak(["2026-12-12", "2026-12-13"], "2026-12-14")).toBe(2);
    expect(streak(["2026-12-12", "2026-12-13", "2026-12-14"], "2026-12-14")).toBe(3);
    expect(streak(["2026-12-11", "2026-12-13"], "2026-12-14")).toBe(1);
    expect(streak(["2026-12-10"], "2026-12-14")).toBe(0);
  });
});
