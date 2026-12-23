// @vitest-environment jsdom
/** Memorize and Dictionary Dive as a signed-out reader plays them, with the real scriptures and words. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import App from "./App";
import { AuthProvider } from "./lib/auth";
import { asChoice, loadDive, wordItem } from "./lib/dive";
import { today } from "./lib/plans";
import { addDays, forgetPractice, type Practice } from "./lib/practice";

const slow = { timeout: 15000 };
const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
const kept = () => JSON.parse(localStorage.getItem("scriptorian.practice") ?? "{}") as Practice;
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole("button", { name }, slow));
const main = () => document.querySelector("main")!;
/** What is on the page to see: a hidden word is there only to hold its place. */
const seen = () => {
  const copy = main().cloneNode(true) as HTMLElement;
  copy.querySelectorAll(".invisible, .sr-only").forEach((x) => x.remove());
  return copy.textContent!;
};
/** Something learned three days ago that is ready today, as another tab would leave it. */
const planted = (item: string) => {
  localStorage.setItem("scriptorian.practice", JSON.stringify({ ...kept(), [item]: { step: 1, due: today(), last: addDays(today(), -3) } }));
  window.dispatchEvent(new StorageEvent("storage", { key: "scriptorian.practice" }));
};

beforeEach(() => forgetPractice());
afterEach(cleanup);

describe("Memorize", () => {
  it("fades a passage step by step, gives it back on asking, and says when it returns", async () => {
    open("/play/memorize/nt.john.11.35");
    await screen.findByText(/Step 1 of 5/, {}, slow);
    expect(seen()).toContain("Jesus wept.");
    expect(kept()).toEqual({}); // looking isn't learning
    await press("I've read it");
    expect(document.activeElement?.textContent).toBe("A few words gone");
    await press("Next step");
    await press("Next step");
    expect(document.activeElement?.textContent).toBe("First letters");
    expect(seen()).toContain("J w.");
    expect(seen()).not.toContain("Jesus");
    await press("Show the words");
    expect(seen()).toContain("Jesus wept.");
    await press("Next step");
    expect(seen()).not.toMatch(/Jesus|wept/);
    await press("Check myself");
    expect(seen()).toContain("Jesus wept.");
    await press("I had it");
    await screen.findByText("It will be ready to go over again tomorrow.");
    expect(kept()).toEqual({ "verse:nt.john.11.35": { step: 0, due: addDays(today(), 1), last: today() } });
    expect(screen.getByRole("link", { name: "Read it in its chapter" }).getAttribute("href")).toBe("/nt/john/11#v35");
  });

  it("shows one hidden word when its blank is tapped", async () => {
    open("/play/memorize/bofm.alma.32.21");
    await press("I've read it");
    const blanks = () => main().querySelectorAll(".invisible");
    const n = blanks().length;
    expect(n).toBeGreaterThan(5);
    const word = blanks()[2].textContent!;
    fireEvent.click(blanks()[2].closest(".cursor-pointer")!);
    expect(blanks()).toHaveLength(n - 1);
    expect(seen()).toContain(word);
  });

  it("is typed by first letters: one slip gets a second try, a second shows the word", async () => {
    open("/play/memorize/nt.john.11.35");
    await press("I've read it");
    for (let i = 0; i < 3; i++) await press("Next step");
    await press("Type first letters instead");
    const box = screen.getByLabelText("First letter of the next word");
    const type = (value: string) => fireEvent.change(box, { target: { value } });
    type("x");
    expect(seen()).not.toContain("Jesus");
    type("j");
    expect(seen()).toContain("Jesus");
    expect(seen()).toContain("1 of 2 words");
    type("wept"); // swiped
    await screen.findByText("You know it");
    expect(seen()).toContain("Jesus wept.");
  });

  it("asks for a passage it has met before from memory, and a miss brings it back tomorrow", async () => {
    planted("verse:nt.john.11.35");
    open("/play/memorize");
    const ready = (await screen.findByRole("heading", { name: "Ready to go over again" }, slow)).parentElement!;
    fireEvent.click(within(ready).getByRole("link", { name: "John 11:35" }));
    await screen.findByText(/Step 5 of 5/, {}, slow);
    expect(seen()).not.toMatch(/Jesus|wept/);
    await press("Check myself");
    await press("Not yet");
    await screen.findByText("A good beginning");
    expect(kept()["verse:nt.john.11.35"]).toMatchObject({ step: 0, due: addDays(today(), 1) });
  });

  it("opens a verse or a passage by its reference, and says what is wrong with one it can't", async () => {
    open("/play/memorize");
    const box = await screen.findByLabelText("Which verse would you like to learn?", {}, slow);
    const say = async (typed: string, answer: RegExp) => {
      fireEvent.change(box, { target: { value: typed } });
      await press("Begin");
      expect((await screen.findByRole("alert")).textContent).toMatch(answer);
    };
    await say("hello there", /doesn't look like a reference/);
    await say("Alma 32", /Which verse of Alma 32/);
    await say("Alma 32:99", /has 43 verses/);
    await say("Alma 32:1-40", /up to 20 verses/);
    fireEvent.change(box, { target: { value: "alma 32:21-23" } });
    await press("Begin");
    await screen.findByRole("heading", { level: 1, name: "Alma 32:21–23" }, slow);
    fireEvent.change(await screen.findByLabelText("Learn through verse", {}, slow), { target: { value: "22" } });
    await screen.findByRole("heading", { level: 1, name: "Alma 32:21–22" }, slow);
  });

  it("begins from a verse in the reader, and lets a passage go", async () => {
    open("/nt/john/11");
    await press("Verse 35");
    await press("Learn this verse by heart");
    await screen.findByText(/Step 1 of 5/, {}, slow);
    cleanup();
    planted("verse:nt.john.11.35");
    open("/play/memorize");
    await press("Remove this passage");
    await press("Remove");
    await waitFor(() => expect(kept()).toEqual({}));
    expect(screen.queryByRole("heading", { name: "Ready to go over again" })).toBeNull();
  });
});

describe("Dictionary Dive", () => {
  it("plays a round: each word once, a missed one again, then what each meant and where it lives", async () => {
    const all = await loadDive();
    open("/play/dive");
    await press("Dive in");
    const asked: string[] = [];
    const answer = async (right: boolean) => {
      const heading = await screen.findByRole("heading", { level: 2 });
      const word = all.find((w) => w.w === heading.firstChild!.textContent)!;
      asked.push(word.w);
      const choices = within(screen.getByRole("group", { name: /mean here/ })).getAllByRole("button");
      expect(choices).toHaveLength(4);
      fireEvent.click(choices.find((c) => (c.textContent === asChoice(word.s)) === right)!);
      return word;
    };
    const missed = await answer(false);
    expect(screen.getByRole("status").textContent).toMatch(/^Not here\..*once more before the end/);
    for (let i = 1; i < 8; i++) {
      await press("Next word");
      await answer(true);
      expect(screen.getByRole("status").textContent).toMatch(/^Yes\./);
    }
    expect(new Set(asked).size).toBe(8);
    await press("Next word");
    expect(main().textContent).toContain("Once more");
    expect((await answer(false)).w).toBe(missed.w);
    expect(screen.getByRole("status").textContent).not.toMatch(/once more before/);
    await press("Finish");
    await screen.findByRole("heading", { name: "You knew 7 of 8" });
    expect(kept()[wordItem(missed)]).toMatchObject({ step: 0, due: addDays(today(), 1) });
    expect(Object.values(kept()).filter((p) => p.step === 1 && p.due === addDays(today(), 3))).toHaveLength(7);
    expect(screen.getByRole("link", { name: `Read ${missed.r}` })).toBeTruthy();
    await press("Another round");
    await screen.findByText("Word 1 of 8");
  });

  it("can be started over", async () => {
    planted("word:quick");
    open("/play/dive");
    await screen.findByText(/You've met 1 of \d+ words, and 1 is ready to see again/, {}, slow);
    await press("Start the words over");
    await press("Start over");
    await screen.findByText(/There are \d+ words here/);
    expect(kept()).toEqual({});
  });
});

describe("on the home page", () => {
  it("mentions what is ready to go over again only when something is", async () => {
    open("/");
    await waitFor(() => expect(document.querySelector('main a[href="/play"]')?.textContent).toMatch(/^Play/), slow);
    expect(main().textContent).not.toContain("Ready to go over again");
    cleanup();
    planted("verse:nt.john.11.35");
    planted("word:quick");
    open("/");
    const card = await screen.findByRole("link", { name: /Ready to go over again/ }, slow);
    expect(card.textContent).toContain("1 passage and 1 word you've been learning.");
  });
});
