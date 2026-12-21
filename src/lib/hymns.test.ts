import { describe, expect, it } from "vitest";
import { filterHymns, hymnsForVerse, loadHymn, loadHymnIndex, loadHymnVerseMap, loadHymnWords, parseHymnId, tallyHymnScripture } from "./hymns";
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

  it("tallies the scripture the hymnals draw on", async () => {
    const [index, map, verses] = await Promise.all([loadHymnIndex(), loadHymnVerseMap(), loadVerseIndex()]);
    const bookOf = (v: number) => verses.bookIndex(verses.ref(v).volume, verses.ref(v).book);
    const title = (b: number) => verses.layout.books[b].t;
    const both = tallyHymnScripture(index, map, bookOf, { kind: 1 });
    expect(both.totals).toEqual({ lds: 384, gh: 300 });
    // Psalms is among the books most drawn on by both hymnals; the D&C by the Latter-day Saint one.
    const top = (hymnal: string) =>
      tallyHymnScripture(index, map, bookOf, { kind: 1, hymnal }).books.slice(0, 3).map((b) => title(b.book));
    expect(top("lds")).toEqual(expect.arrayContaining(["Psalms", "Doctrine and Covenants"]));
    expect(top("gh")).toContain("Psalms");
    // Counting fewer kinds of link never finds more; limiting to a book keeps only its verses.
    const quotes = tallyHymnScripture(index, map, bookOf, { kind: 0 });
    expect(quotes.verses.length).toBeLessThan(both.verses.length);
    const job = verses.bookIndex("ot", "job");
    const inJob = tallyHymnScripture(index, map, bookOf, { kind: 0, scope: job });
    expect(inJob.verses.every(([v]) => bookOf(v) === job)).toBe(true);
    expect(inJob.verses.some(([v]) => formatRef(verses.ref(v)) === "Job 19:25")).toBe(true);
    expect(inJob.books.length).toBe(quotes.books.length); // the book chart still covers every book
  });

  it("finds the words each hymnal favors over the scriptures", async () => {
    const w = await loadHymnWords();
    const favs = (id: string) => w.books[id].favorites.map((f) => f[0]);
    expect(favs("lds").slice(0, 10)).toContain("saints");
    expect(favs("gh").slice(0, 5)).toContain("jesus");
    for (const id of ["lds", "gh"]) expect(favs(id).some((x) => /'|^(tis|oer|thro|etc)$/.test(x))).toBe(false);
    // The Gospel Hymns speak of Christ far more often than the scriptures as a whole.
    expect(w.books.gh.themes.christ).toBeGreaterThan(3 * w.scripture.themes.christ);
  });

  // OCR misreadings fixed from the other scanned copies (scripts/lib/hymn-fixes.mjs, second pass): keep them fixed.
  it("keeps the readings the other copies of each hymnal agree on", async () => {
    const text = async (id: string) => (await loadHymn(id))!.s.map((s) => s.l.join("\n")).join("\n\n");
    expect(await text("lds-5")).toContain("righteousness are taught");
    expect(await text("lds-282")).toContain("Stain Illinois, while the earth lauds his fame.");
    expect(await text("lds-293")).toContain("Shrink not from your duty");
    expect(await text("gh-109")).toContain("While all the armies of the sky\nConspire to raise the sound.");
    // The split contractions the scan made ("we ll", "they ve") are rejoined everywhere.
    const { hymns } = await loadHymnIndex();
    const all = await Promise.all(hymns.map((h) => text(h[0])));
    expect(all.filter((t) => /\b(?:we|you|they)(?: |[’'] )(?:ll|ve|re)\b/i.test(t))).toEqual([]);
  });

  it("gives Gospel Hymns run into the hymn before them their own number back", async () => {
    const text = async (id: string) => (await loadHymn(id))!.s.map((s) => s.l.join("\n")).join("\n\n");
    // The scan lost these numbers, so each hymn was read as more stanzas of the one before.
    const pairs: [string, string, string][] = [
      ["gh-14", "gh-15", "There is a gate that stands ajar"],
      ["gh-116", "gh-117", "My faith looks up to Thee"],
      ["gh-116", "gh-118", "Nearer, my God, to Thee"],
      ["gh-160", "gh-161", "Oh for the peace that floweth as a river"],
      ["gh-160", "gh-162", "My hope is built on nothing less"],
      ["gh-409", "gh-410", "Jesus, hail! enthroned in glory"],
    ];
    for (const [host, lost, first] of pairs) {
      expect((await loadHymn(lost))!.s[0].l[0]).toContain(first);
      expect(await text(host)).not.toContain(first);
    }
    // No Gospel Hymn holds another's first line, and the rebuilt hymns keep their refrains.
    const { hymns } = await loadHymnIndex();
    const gh = await Promise.all(hymns.filter((h) => h[2] === "gh").map(async (h) => [h[0], (await loadHymn(h[0]))!] as const));
    const firsts = gh.map(([id, h]) => [id, h.s[0].l[0]] as const).filter(([, l]) => l.length > 24);
    for (const [id, h] of gh) {
      const body = h.s.slice(1).flatMap((s) => s.l);
      expect([id, firsts.filter(([other, l]) => other !== id && body.includes(l)).map(([other]) => other)]).toEqual([id, []]);
    }
    expect((await loadHymn("gh-162"))!.s.find((s) => s.cho)?.l[0]).toBe("On Christ the solid Rock I stand:");
  });
});

