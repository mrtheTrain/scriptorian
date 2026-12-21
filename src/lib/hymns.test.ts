import { describe, expect, it } from "vitest";
import { filterHymns, hymnsForVerse, loadHymn, loadHymnIndex, parseHymnId } from "./hymns";
import { formatRef, loadVerseIndex } from "./stats";

/** Every verse a hymn links to, as references ("Job 19:25"). */
async function refsOf(id: string) {
  const [hymn, index] = await Promise.all([loadHymn(id), loadVerseIndex()]);
  const ids = [...hymn!.q.map((q) => q[0]), ...hymn!.al.map((a) => a[0]), ...hymn!.sim.map((s) => s[0])];
  return new Set(ids.map((v) => formatRef(index.ref(v))));
}

describe("hymns", () => {
  it("parses hymn ids and refuses anything else", () => {
    expect(parseHymnId("lds-244")).toEqual({ book: "lds", n: 244 });
    expect(parseHymnId("../x")).toBeNull();
  });

  it("finds hymns by words, author or number", async () => {
    const { hymns } = await loadHymnIndex();
    expect(filterHymns(hymns, "spirit god fire")[0][0]).toBe("lds-244");
    expect(filterHymns(hymns, "phelps").length).toBeGreaterThan(20);
    expect(filterHymns(hymns, "244", "lds").map((h) => h[0])).toEqual(["lds-244"]);
  });

  // Links that must survive any tuning of the build.
  it("links hymns to the passages they plainly draw on", async () => {
    expect(await refsOf("gh-398")).toContain("Job 19:25"); // I know that my Redeemer lives
    expect(await refsOf("lds-237")).toContain("Isaiah 41:10"); // How firm a foundation: "Fear not, I am with thee"
    expect(await refsOf("lds-375")).toContain("Exodus 33:22"); // Rock of Ages: "a clift of the rock"
  });

  it("lists the hymns linked to a verse, quotations first", async () => {
    const index = await loadVerseIndex();
    const list = await hymnsForVerse(index.id("ot", "job", 19, 25));
    expect(list.some((h) => h.row[0] === "gh-398")).toBe(true);
    expect(list.map((h) => h.kind)).toEqual([...list.map((h) => h.kind)].sort());
  });
});
