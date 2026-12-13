import { describe, expect, it } from "vitest";
import { NO_COMPANIONS, pairsCsv, peopleCsv, type PeopleRow } from "./peopleCsv";

const row = (id: number, label: string, verses: number, kind = "Person", entry = "Book of Mormon"): PeopleRow => ({ id, label, kind, entry, verses });
const rows = [row(1, "Nephi", 50), row(2, "Lehi", 30), row(3, "Zarahemla", 30, "Place"), row(4, "Omnipotent", 5, "Person", "All volumes"), row(5, "Laman", 20)];
// Pair keys are "low:high"; 6 is a name not shown, so its pair is left out.
const weights = new Map([
  ["1:2", 12],
  ["1:3", 4],
  ["1:5", 4],
  ["2:5", 3],
  ["3:6", 9],
]);

describe("peopleCsv", () => {
  const csv = peopleCsv(rows, weights, "Book of Mormon");
  it("names what each column means, including the scope and how many names are shown", () => {
    expect(csv.header).toEqual([
      "Name",
      "Kind",
      "Entry covers",
      "Scope",
      "Verses naming them in scope",
      "Most often in the same verse, among the 5 names shown (verses together)",
    ]);
  });
  it("sorts by verses, ties alphabetically, and keeps counts as numbers", () => {
    expect(csv.rows.map((r) => r[0])).toEqual(["Nephi", "Lehi", "Zarahemla", "Laman", "Omnipotent"]);
    expect(csv.rows[0][4]).toBe(50);
    expect(csv.rows[0][3]).toBe("Book of Mormon");
  });
  it("counts each pair from both sides, with ties alphabetical", () => {
    expect(csv.rows[0][5]).toBe("Lehi (12); Laman (4); Zarahemla (4)");
    expect(csv.rows[1][5]).toBe("Nephi (12); Laman (3)");
  });
  it("says so when a name shares no verse with the names shown", () => {
    expect(csv.rows[4][5]).toBe(NO_COMPANIONS);
  });
  it("lists at most five companions", () => {
    const many = [row(0, "Hub", 99), ...Array.from({ length: 8 }, (_, i) => row(i + 1, `N${i + 1}`, 10))];
    const w = new Map(many.slice(1).map((r) => [`0:${r.id}`, r.id] as [string, number]));
    expect(String(peopleCsv(many, w, "x").rows[0][5]).split("; ")).toHaveLength(5);
  });
});

describe("pairsCsv", () => {
  it("lists every pair once, most shared verses first, the more-named name first", () => {
    const csv = pairsCsv(rows, weights, "Alma");
    expect(csv.header).toEqual(["Name A", "Kind A", "Name B", "Kind B", "Verses with both", "Scope"]);
    expect(csv.rows).toEqual([
      ["Nephi", "Person", "Lehi", "Person", 12, "Alma"],
      ["Nephi", "Person", "Laman", "Person", 4, "Alma"],
      ["Nephi", "Person", "Zarahemla", "Place", 4, "Alma"],
      ["Lehi", "Person", "Laman", "Person", 3, "Alma"],
    ]);
  });
});
