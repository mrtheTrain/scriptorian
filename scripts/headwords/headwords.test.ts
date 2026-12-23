import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript, no types
import { ANSWERS, LIST, boxOnPage, isFirstHalf, openAnswers, orderDoubt, placeAnswers, readHead, readJson } from "./lib.mjs";
// @ts-expect-error plain JavaScript, no types
import { servePage } from "../lib/scan-page.mjs";

describe("reading a typed headword", () => {
  it("files it as the dictionary does", () => {
    expect(readHead("abdom’inous,")).toEqual({ h: "ABDOM'INOUS", key: "abdominous" });
    expect(readHead(" Bone'-Ace ")).toEqual({ h: "BONE'-ACE", key: "bone-ace" });
    expect(readHead("Æ'gilops")).toEqual({ h: "Æ'GILOPS", key: "aegilops" });
  });

  it("files one with several forms under the first", () => {
    expect(readHead("bal'ass or bal'as")).toEqual({ h: "BAL'ASS or BAL'AS", key: "balass" });
    expect(readHead("bat'enites, bat'enists, or bate'nians")).toEqual({ h: "BAT'ENITES, BAT'ENISTS, or BATE'NIANS", key: "batenites" });
    expect(readHead("oration")).toEqual({ h: "ORATION", key: "oration" });
  });

  it("refuses what can't be a headword", () => {
    for (const bad of ["", "  ", "x", "123", "ab<b>", "€ARE", "'", undefined, null, 7]) expect(readHead(bad)).toBeNull();
  });

  it("asks about one that doesn't fit between its neighbors", () => {
    expect(orderDoubt("abdominous", "abdominal-ring", "abduce")).toBeNull();
    expect(orderDoubt("bone-ace", "bone", "bone-ache")).toBeNull();
    expect(orderDoubt("abduct", "abdominal-ring", "abduce")).toMatch(/ABDUCT would come after ABDUCE/);
    expect(orderDoubt("juvenile", "kalif", "kalmia")).toMatch(/JUVENILE would come before KALIF/);
  });

  it("knows the first half of a name left on the line above", () => {
    expect(isFirstHalf("BONE. ", "BONE'-ACE")).toBe(true);
    expect(isFirstHalf("MON EY. ", "MON'EY-BROKER")).toBe(true);
    expect(isFirstHalf("INTRIN'SI€. ", "INTRIN'SICALLY")).toBe(true);
    expect(isFirstHalf("AMORTIZA'TION or AMORTIZE-", "AMORTIZA'TION or AMOR'TIZEMENT")).toBe(true);
    // Only one of its two names was typed: the other must not be lost.
    expect(isFirstHalf("AMORTIZA'TION or AMORTIZE-", "AMOR'TIZEMENT")).toBe(false);
    for (const line of ["manner. Halliwell.", "In the state of the dead. Shak.", "", "S", "1. "]) expect(isFirstHalf(line, "BEWITCH'MENT")).toBe(false);
  });
});

describe("the owner's answers", () => {
  let dir = "", file = "";
  const items = [
    { id: "01-n0099-a", page: "01-n0099", line: "AEDOM'INOUS, a. Pertaining to the abdo-", before: "abdominal-ring", after: "abduce" },
    { id: "02-n0003-b", page: "02-n0003", line: "JUVENILE, a. [L. juvenilis, from juvenis,", before: "kalif", after: "kalmia" },
    { id: "02-n0200-c", page: "02-n0200", line: "OAK, n. [Sax. ac, aec;", before: "nymph", after: "nymph" },
  ];
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "headwords-"));
    file = join(dir, "new", "answers.json");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("are saved one by one and still there next time", () => {
    const first = openAnswers(items, file);
    expect(first.answers).toEqual({});
    expect(first.save({ id: items[0].id, h: "abdom'inous" })).toEqual({ answer: { page: "01-n0099", line: items[0].line, h: "ABDOM'INOUS" } });
    first.save({ id: items[2].id, kind: "unclear" });
    const again = openAnswers(items, file);
    expect(Object.keys(again.answers)).toEqual([items[0].id, items[2].id]);
    again.save({ id: items[2].id, kind: "none" });
    expect(readJson(file)[items[2].id]).toEqual({ page: "02-n0200", line: items[2].line, none: true });
    expect(again.save({ id: items[0].id, kind: "clear" })).toEqual({ answer: null });
    expect(Object.keys(openAnswers(items, file).answers)).toEqual([items[2].id]);
  });

  it("are asked about, not refused, when out of order", () => {
    const { save } = openAnswers(items, file);
    expect(save({ id: items[1].id, h: "juvenile" }).ask).toMatch(/before KALIF/);
    expect(readJson(file, null)).toBeNull();
    expect(save({ id: items[1].id, h: "juvenile", sure: true }).answer.h).toBe("JUVENILE");
    expect(save({ id: items[1].id, h: "???", sure: true })).toMatchObject({ never: true });
    expect(readJson(file)[items[1].id].h).toBe("JUVENILE");
    expect(() => save({ id: "nobody", h: "WORD" })).toThrow();
  });

  it("aren't lost when the list no longer has their entry", () => {
    openAnswers(items, file).save({ id: items[0].id, h: "abdominous" });
    openAnswers(items.slice(1), file).save({ id: items[2].id, kind: "unclear" });
    expect(Object.keys(readJson(file)).sort()).toEqual([items[0].id, items[2].id]);
  });
});

describe("putting the answers in the dictionary", () => {
  const lines = [
    { page: "01-n0099", line: "the uterus in women.   Med. Dict." },
    { page: "01-n0099", line: "AEDOM'INOUS,  a. Pertaining to the abdo-" },
    { page: "01-n0100", line: "AEDOM'INOUS, a. Pertaining to the abdo-" },
    { page: "01-n0100", line: "ABDUC'TION, n. In a general sense, the" },
  ];
  const at = (page: string, line: string, more: object = { h: "ABDOM'INOUS" }) => placeAnswers({ id: { page, line, ...more } }, lines);

  it("finds the very line, on its own page", () => {
    expect(at("01-n0099", "AEDOM'INOUS, a. Pertaining to the abdo-").placed[0][0]).toBe(1);
    expect(at("01-n0100", "AEDOM'INOUS, a. Pertaining to the abdo-").placed[0][0]).toBe(2);
  });

  it("finds a line that has been read again since", () => {
    expect(at("01-n0099", "ABD0M'IN0US, a. Pertaining to tho abdo-").placed[0][0]).toBe(1);
  });

  it("reports one whose line is gone, and leaves the unread ones alone", () => {
    expect(at("01-n0099", "OAK, n. [Sax. ac, aec;")).toEqual({ placed: [], stale: ["id"] });
    expect(at("01-n0101", "AEDOM'INOUS, a. Pertaining to the abdo-")).toEqual({ placed: [], stale: ["id"] });
    expect(at("01-n0099", "OAK, n.", { unclear: true })).toEqual({ placed: [], stale: [] });
  });

  it("never gives one line to two answers", () => {
    const a = { page: "01-n0099", line: "AEDOM'INOUS, a. Pertaining to the abdo-", h: "ABDOM'INOUS" };
    const { placed, stale } = placeAnswers({ one: a, two: a }, lines);
    expect(placed).toHaveLength(1);
    expect(stale).toEqual(["two"]);
  });
});

describe("where a headword stands on its scan", () => {
  // Three columns, 300 wide; a line every 20, a word every 40.
  const words = (rows: string[], col: number) => rows.flatMap((text, r) => text.split(" ").map((t, i) => ({ t, box: [col * 300 + 10 + i * 40, 10 + r * 20, col * 300 + 45 + i * 40, 20 + r * 20] })));
  const scan = [
    ...words(["herring and carp with a large", "the men of a belly", "a way to the abdo"], 0),
    ...words(["inguinal ring in both groins", "uterus in women med dict", "abdominous a pertaining to the abdo", "men having a large belly cowper", "abduce to draw from"], 1),
    ...words(["aberrant wandering", "to the men"], 2),
  ];
  const lines = ["INGUINAL ring in both groins", "uterus in women. Med. Dict.", "AEDOM'INOUS, a. Pertaining to the abdo-", "men; having a large belly. Cowper.", "ABDUCE, to draw from"];

  it("outlines the line and the next, as wide as the column", () => {
    expect(boxOnPage(scan, lines, 2, 900)).toEqual({ box: [310, 50, 545, 80], column: 1, sure: true });
  });

  it("guesses from the lines around it when the scan reads this one otherwise", () => {
    const place = boxOnPage(scan, [lines[0], lines[1], "BABA, n. [Spe balaxr", "Vr. balais.] zz", lines[4]], 2, 900);
    expect(place).toMatchObject({ column: 1, sure: false });
    expect(boxOnPage(scan, ["nothing", "like", "it"], 1, 900)).toBeNull();
  });
});

describe("the list and the answers as committed", () => {
  const list = readJson(LIST) as { id: string; page: string; line: string; box: number[] | null; before: string; after: string }[];
  it("gives every unread headword a place on a page", () => {
    expect(list.length).toBeGreaterThan(200);
    expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    for (const x of list) {
      expect(x.page).toMatch(/^0[12]-n\d{4}$/);
      expect(x.box, x.id).toHaveLength(4);
      expect(x.line && x.before && x.after, x.id).toBeTruthy();
    }
  });

  it("has only answers the build can use", () => {
    for (const [id, a] of Object.entries(readJson(ANSWERS, {}) as Record<string, { h?: string; page: string; line: string }>)) {
      expect(a.page && a.line, id).toBeTruthy();
      if (a.h) expect(readHead(a.h)?.h, id).toBe(a.h);
    }
  });
});

describe("the page's server", () => {
  it("answers only its own page", async () => {
    const free = servePage({ port: 0, page: "", data: () => ({}), path: "/x", save: () => null });
    await new Promise((r) => free.once("listening", r));
    const port = (free.address() as AddressInfo).port;
    await new Promise((r) => free.close(r));
    const saved: unknown[] = [];
    const server = servePage({ port, page: new URL("./page.html", import.meta.url), data: () => ({ items: [] }), path: "/answer", save: (x: unknown) => (saved.push(x), { ok: true }) });
    await new Promise((r) => server.once("listening", r));
    const ask = (path: string, headers: Record<string, string> = {}, body?: string) =>
      new Promise<[number, string]>((resolve, reject) => {
        const q = request({ host: "localhost", port, path, method: body ? "POST" : "GET", headers }, (res) => {
          let text = "";
          res.on("data", (c) => (text += c)).on("end", () => resolve([res.statusCode!, text]));
        });
        q.on("error", reject).end(body);
      });
    try {
      expect((await ask("/"))[1]).toContain("<title>Lost headwords</title>");
      expect(await ask("/data")).toEqual([200, '{"items":[]}']);
      expect(await ask("/answer", { origin: `http://localhost:${port}` }, '{"id":"a"}')).toEqual([200, '{"ok":true}']);
      expect((await ask("/answer", { origin: "https://example.com" }, '{"id":"b"}'))[0]).toBe(403);
      expect((await ask("/data", { host: "example.com" }))[0]).toBe(403);
      expect((await ask("/image/01/9999"))[0]).toBe(404);
      expect((await ask("/../package.json"))[0]).toBe(404);
      expect(saved).toEqual([{ id: "a" }]);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });

  it("asks nothing it gives the answer to", () => {
    const page = readFileSync(new URL("./page.html", import.meta.url), "utf8");
    const examples = [...page.matchAll(/\b[A-Z]+'[A-Z]+\b|\bGR[AE]Y\b/g)].map((m) => m[0]);
    expect(examples.length).toBeGreaterThan(0);
    for (const x of readJson(LIST) as { token: string }[]) for (const e of examples) expect(x.token.replace(/\W/g, "")).not.toBe(e.replace(/\W/g, ""));
  });
});
