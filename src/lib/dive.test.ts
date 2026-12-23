import { describe, expect, it } from "vitest";
import { around, asChoice, choicesFor, loadDive, nextRound, ROUND, wordItem } from "./dive";
import { lookup } from "./dictionary";
import { parseItem } from "./notebook";
import { addDays, type Practice } from "./practice";
import { today } from "./plans";
import { loadBook } from "./scriptures";

/** The same "random" numbers every time. */
const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

describe("the words of Dictionary Dive", () => {
  it("each stands in its verse, word for word as we have it, with a meaning that is Webster's own", async () => {
    const all = await loadDive();
    expect(all.length).toBeGreaterThan(200);
    expect(new Set(all.map((w) => w.w)).size).toBe(all.length);
    for (const w of all) {
      const [volume, book, chapter, verse] = w.at.split(".");
      const b = await loadBook(volume, book);
      expect(b.chapters[Number(chapter) - 1].verses[Number(verse) - 1], w.w).toBe(w.v);
      expect(w.r).toBe(`${b.title} ${chapter}:${verse}`);
      const [before, word, after] = around(w);
      expect(word).toBe(w.f);
      expect(before + word + after).toBe(w.v);
      const { entries } = await lookup(w.w);
      for (const s of [w.s, ...(w.o ? [w.o] : [])]) expect(entries.some((e) => e.p.some((p) => p.includes(s))), `${w.w}: ${s}`).toBe(true);
      expect(parseItem(wordItem(w))?.kind).toBe("word");
    }
  });

  it("always offers four different meanings, one of them right, and no near synonym", async () => {
    const all = await loadDive();
    for (let seed = 1; seed <= 5; seed++)
      for (const w of all) {
        const c = choicesFor(w, all, seeded(seed * 7919));
        expect(new Set(c.map((x) => x.text)).size, w.w).toBe(4);
        expect(c.filter((x) => x.right).map((x) => x.text)).toEqual([asChoice(w.s)]);
        expect(c.filter((x) => x.same)).toHaveLength(w.o ? 1 : 0);
        for (const x of c.filter((x) => x.of !== w.w)) {
          const from = all.find((a) => a.w === x.of)!;
          expect(from.pos).toBe(w.pos);
          expect(from.k.some((k) => w.k.includes(k)), `${w.w} against ${x.of}`).toBe(false);
        }
      }
  });

  it("never waits on a servant told to “Occupy till I come” with “to wait” as a wrong answer", async () => {
    const all = await loadDive();
    const occupy = all.find((w) => w.w === "occupy")!;
    for (let seed = 1; seed <= 60; seed++) expect(choicesFor(occupy, all, seeded(seed)).some((c) => /wait|sojourn|dwell/i.test(c.text))).toBe(false);
  });
});

describe("a round", () => {
  it("brings back what is ready, then new words, then what comes back soonest", async () => {
    const all = await loadDive();
    const now = today();
    const practice: Practice = {};
    for (const w of all.slice(0, 5)) practice[wordItem(w)] = { step: 1, due: now, last: addDays(now, -3) };
    for (const w of all.slice(5, all.length - 1)) practice[wordItem(w)] = { step: 2, due: addDays(now, 5), last: now };
    practice[wordItem(all[20])].due = addDays(now, 1);
    practice[wordItem(all[21])].due = addDays(now, 2);
    const round = nextRound(all, practice, seeded(3));
    expect(new Set(round)).toEqual(new Set([...all.slice(0, 5), all[all.length - 1], all[20], all[21]]));
    expect(nextRound(all, {}, seeded(4))).toHaveLength(ROUND);
    expect(nextRound(all, {}, seeded(4))).not.toEqual(nextRound(all, {}, seeded(5)));
  });
});
