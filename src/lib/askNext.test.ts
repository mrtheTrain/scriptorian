import { describe, expect, it } from "vitest";
import { nextQuestions, starters } from "./askNext";
import type { AskScope, Sources } from "./askSources";

const alma: AskScope = { kind: "chapter", volume: "bofm", book: "alma", chapter: 32, heading: "Alma 32" };
const passage = (ref: string, label: string) => ({ ref, label, text: "" });
const sources: Sources = {
  groups: [{ kind: "close", why: "Closest", passages: [passage("bofm.ether.12.6", "Ether 12:6"), passage("nt.heb.11.1", "Hebrews 11:1")] }],
  facts: [
    { kind: "word", item: "word:substance", label: "substance", text: "" },
    { kind: "name", item: "name:Zoram@bofm", label: "Zoram", text: "" },
  ],
};

describe("where to go next", () => {
  it("offers a passage the answer leaned on, a word and a name", () => {
    expect(nextQuestions(alma, sources, ["What is this chapter about?"], ["verse:nt.heb.11.1"])).toEqual(["How does this chapter compare with Hebrews 11:1?", "What does “substance” mean here?", "Who is Zoram?"]);
  });
  it("offers nothing already asked", () => {
    const asked = ["How does this chapter compare with Ether 12:6?", "What does “substance” mean here?", "Who is Zoram?", starters(alma)[0]];
    const next = nextQuestions(alma, sources, asked, []);
    expect(next).toHaveLength(3);
    for (const q of next) expect(asked).not.toContain(q);
  });
  it("calls a chapter what its book calls it", () => {
    expect(starters({ ...alma, volume: "dc", book: "dc" })[0]).toBe("What is this section about?");
    expect(starters({ ...alma, volume: "ot", book: "ps" })[0]).toBe("What is this psalm about?");
  });
});
