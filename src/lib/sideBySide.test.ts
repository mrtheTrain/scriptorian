import { describe, expect, it } from "vitest";
import { differences, sameness } from "./sideBySide";

describe("differences", () => {
  it("finds nothing where only case, stops and hyphens differ", () => {
    expect(differences("they shall beat their swords into plow-shares—nation", "They shall beat their swords into plowshares: nation")).toEqual([]);
    expect(differences("which today is, and tomorrow; forever", "which to day is, and to morrow; for ever")).toEqual([]);
  });
  it("gives what each has where they part, in order", () => {
    expect(differences("And it shall come to pass in the last days, when the mountain", "And it shall come to pass in the last days, that the mountain")).toEqual([{ here: "when", there: "that" }]);
    expect(differences("upon all the ships of the sea, and upon all the ships of Tarshish", "And upon all the ships of Tarshish")).toEqual([{ here: "upon all the ships of the sea", there: "" }]);
    expect(differences("O house of Jacob", "O house of Jacob, come ye")).toEqual([{ here: "", there: "come ye" }]);
  });
  it("tells a retelling from a new verse", () => {
    expect(sameness("the lofty looks of man shall be humbled", "The lofty looks of man shall be humbled")).toBe(1);
    expect(sameness("the lofty looks of man", "In the beginning God created")).toBeLessThan(0.2);
  });
});
