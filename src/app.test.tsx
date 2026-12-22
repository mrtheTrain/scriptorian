// @vitest-environment jsdom
/** Smoke tests for the reader: each main page renders with the real data, and the reader's panels open. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AuthProvider } from "./lib/auth";
import App from "./App";
import { lookup, normalizeWord } from "./lib/dictionary";

afterEach(cleanup);

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("the reader", () => {
  it.each([
    ["/", /Scriptorian|Today's verse/i],
    ["/bofm/alma", /Alma/],
    ["/bofm/alma/32", /Alma 32/],
    ["/dc/dc/4", /Doctrine and Covenants 4|Section 4/],
    ["/word/faith", /faith/],
    ["/dictionary/faith", /faith/i],
    ["/search", /search by meaning/i],
    ["/plans", /study plans|sign-in isn't set up/i],
    ["/root/G25", /to love/i],
    ["/root/nonsense", /isn't a Strong's number/i],
    ["/settings", /Sign-in isn't set up|Settings/],
    ["/my-questions", /Sign-in isn't set up|Your questions/],
    ["/about", /not made, sponsored or endorsed/],
    ["/privacy", /Nothing about you is sent anywhere/],
    ["/terms", /without warranty/],
    ["/hymns", /Hymns from old hymnals/],
    ["/hymns/lds-244", /Spirit of God like a fire/],
    ["/hymns/nonsense", /no hymn here/i],
    ["/hymns/lds-9999", /no hymn here/i],
  ])("%s renders", async (url, text) => {
    const errors: unknown[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...a) => errors.push(a));
    renderAt(url);
    await waitFor(() => expect(document.querySelector("main")?.textContent).toMatch(text), { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 200));
    spy.mockRestore();
    expect(screen.queryByText(/Something went wrong on this page/)).toBeNull();
    expect(errors).toEqual([]);
  });

  it.each([
    ["/", "Scriptorian"],
    ["/bofm/alma/32", "Alma 32 · Scriptorian"],
    ["/bofm/alma", "Alma · Scriptorian"],
    ["/word/faith", "“faith” in the scriptures · Scriptorian"],
    ["/dictionary/faith", "faith: Webster 1828 · Scriptorian"],
    ["/explore/bofm/alma/32", "Alma 32: word cloud · Scriptorian"],
    ["/insights/money", "Money in scripture · Scriptorian"],
    ["/names/Nephi", "Nephi · Scriptorian"],
    ["/hymns/lds-244", /Spirit of God like a fire.* · Scriptorian/],
    ["/root/G26", "Greek word G26 · Scriptorian"],
    ["/no/such/page/here", "Page not found · Scriptorian"],
  ])("%s has its own title in the browser tab", async (url, title) => {
    document.head.innerHTML = "<title>Scriptorian</title>"; // as in index.html
    renderAt(url);
    if (typeof title === "string") await waitFor(() => expect(document.title).toBe(title), { timeout: 15000 });
    else await waitFor(() => expect(document.title).toMatch(title), { timeout: 15000 });
  });

  it("shows a friendly message for a chapter or page that doesn't exist", async () => {
    renderAt("/bofm/alma/999");
    await waitFor(() => expect(document.querySelector("main")?.textContent).toMatch(/wasn't found/), { timeout: 15000 });
    cleanup();
    renderAt("/no/such/page/here");
    await waitFor(() => expect(document.querySelector("main")?.textContent?.length).toBeGreaterThan(0), { timeout: 15000 });
  });

  it("opens Webster 1828 when a word is tapped, and a verse's actions and related verses from its number", async () => {
    renderAt("/bofm/alma/32");
    await waitFor(() => expect(document.querySelector('[data-word="faith"]')).not.toBeNull(), { timeout: 15000 });
    fireEvent.click(document.querySelector('[data-word="faith"]')!);
    await waitFor(() => expect(screen.getByRole("dialog", { name: /Webster 1828: faith/ })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Verse 21" }));
    await waitFor(() => expect(screen.getByRole("toolbar", { name: /Verse Alma 32:21/ })).toBeTruthy());
    expect(screen.queryByRole("dialog", { name: /Webster 1828/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Related" }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: /Related to Alma 32:21/ })).toBeTruthy());
    await waitFor(() => expect(screen.getByRole("dialog", { name: /Related to Alma 32:21/ }).textContent).toMatch(/similar/), { timeout: 15000 });
  });

  it("reaches the words of a chosen verse by keyboard, and returns to the word when its card closes", async () => {
    renderAt("/bofm/alma/32");
    const number = await screen.findByRole("button", { name: "Verse 21" }, { timeout: 15000 });
    const word = document.querySelector<HTMLElement>('#v21 [data-word="faith"]')!;
    expect(word.tabIndex).toBe(-1);
    fireEvent.click(number); // Enter on a button is a click
    expect(word.tabIndex).toBe(0);
    expect(document.querySelectorAll('[data-word][role="button"]').length).toBe(document.querySelectorAll("#v21 [data-word]").length);
    word.focus();
    fireEvent.keyDown(word, { key: "Enter" });
    await screen.findByRole("dialog", { name: /Webster 1828: faith/ });
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Close");
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(word);
  });

  it("lists verses close in meaning from the ready-made file", async () => {
    renderAt("/nt/john/3");
    fireEvent.click(await screen.findByRole("button", { name: "Verse 16" }, { timeout: 15000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Related" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Similar meaning" }));
    const panel = screen.getByRole("dialog", { name: /Related to John 3:16/ });
    await waitFor(() => expect(panel.textContent).toMatch(/Doctrine and Covenants 49:5/), { timeout: 15000 });
  });
});

describe("from a word or a reference to its verses", () => {
  it("links a definition to every verse that uses the word, in the reader and the dictionary", async () => {
    renderAt("/bofm/alma/32");
    await waitFor(() => expect(document.querySelector('[data-word="faith"]')).not.toBeNull(), { timeout: 15000 });
    fireEvent.click(document.querySelector('[data-word="faith"]')!);
    const panel = await screen.findByRole("dialog", { name: /Webster 1828: faith/ });
    await waitFor(() => expect(panel.querySelector('a[href="/word/faith"]')?.textContent).toMatch(/“faith” appears 626 times in 42 books, 86 in Alma/), { timeout: 15000 });
    cleanup();
    renderAt("/dictionary/faith");
    await waitFor(() => expect(document.querySelector('main a[href="/word/faith"]')).not.toBeNull(), { timeout: 15000 });
  });

  it("opens a reference typed in search, and offers a book by name", async () => {
    renderAt("/search");
    const box = await screen.findByLabelText("What are you looking for?", {}, { timeout: 15000 });
    await waitFor(() => expect(screen.getByRole("option", { name: "Book of Mormon" })).toBeTruthy(), { timeout: 15000 });
    fireEvent.change(box, { target: { value: "alma 32:21" } });
    fireEvent.submit(screen.getByRole("search"));
    await waitFor(() => expect(document.querySelector("#v21")).not.toBeNull(), { timeout: 15000 });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Alma 32");
    await waitFor(() => expect(document.querySelector("#v21")!.className).toMatch(/bg-amber/));
    cleanup();
    renderAt("/search?q=Alma+99");
    await waitFor(() => expect(document.querySelector("main")?.textContent).toMatch(/Alma has 63 chapters/), { timeout: 15000 });
    expect(document.querySelector('main a[href="/bofm/alma"]')).not.toBeNull();
    cleanup();
    renderAt("/search?q=Job&by=words");
    await waitFor(() => expect(document.querySelector('main a[href="/ot/job"]')).not.toBeNull(), { timeout: 15000 });
    await waitFor(() => expect(document.querySelector("main")?.textContent).toMatch(/verses.*in order/), { timeout: 15000 });
  });
});

describe("hymns", () => {
  it("lists the hymns linked to a verse in its panel, and a hymn links back to its verses", async () => {
    renderAt("/hymns/gh-398");
    await waitFor(() => expect(document.querySelector("main")?.textContent).toMatch(/Draws on|Close in meaning/), { timeout: 15000 });
    expect(document.querySelector("main")?.textContent).toMatch(/Job 19:25/);
    cleanup();
    renderAt("/ot/job/19");
    await waitFor(() => expect(screen.getByRole("button", { name: "Verse 25" })).toBeTruthy(), { timeout: 15000 });
    fireEvent.click(screen.getByRole("button", { name: "Verse 25" }));
    fireEvent.click(await screen.findByRole("button", { name: "Related" }));
    const panel = await screen.findByRole("dialog", { name: /Related to Job 19:25/ });
    await waitFor(() => expect(panel.textContent).toMatch(/In hymns.*I know that my Redeemer lives/), { timeout: 15000 });
  });
});

describe("summaries", () => {
  const mainText = () => document.querySelector("main")?.textContent ?? "";

  it("shows a chapter's summary in the reader, with links to its verses", async () => {
    renderAt("/bofm/alma/32");
    await waitFor(() => expect(mainText()).toMatch(/Chapter summary/), { timeout: 15000 });
    expect(mainText()).toMatch(/hill Onidah/);
    expect(document.querySelector('main a[href="/bofm/alma/32#v26"]')).not.toBeNull();
  });

  it("shows a book's summary and every chapter's on the book page", async () => {
    renderAt("/bofm/1-ne");
    await waitFor(() => expect(mainText()).toMatch(/Chapter by chapter/), { timeout: 15000 });
    expect(mainText()).toMatch(/Lehi/);
    expect(document.querySelector('main a[href="/bofm/1-ne/22#v23"]')).not.toBeNull();
  });

  it("shows a Doctrine and Covenants section's summary", async () => {
    renderAt("/dc/dc/4");
    await waitFor(() => expect(mainText()).toMatch(/Section summary/), { timeout: 15000 });
    expect(mainText()).toMatch(/eye single to God's glory/);
    expect(document.querySelector('main a[href="/dc/dc/4#v4"]')).not.toBeNull();
  });

  it("shows the volume summary on the home page, and Bible chapters have summaries too", async () => {
    renderAt("/");
    await waitFor(() => expect(mainText()).toMatch(/About .*Book of Mormon/), { timeout: 15000 });
    expect(mainText()).toMatch(/About .*Old Testament/);
    cleanup();
    renderAt("/ot/gen/1");
    await waitFor(() => expect(mainText()).toMatch(/Chapter summary/), { timeout: 15000 });
  });
});

describe("dictionary", () => {
  it("normalizes words as they appear in verses", () => {
    expect(normalizeWord("Lord’s,")).toBe("lord's");
    expect(normalizeWord("“Faith")).toBe("faith");
  });
  it("finds inflected scripture forms through their headword", async () => {
    const r = await lookup("sleepeth");
    expect(r.key).toBe("sleep");
    expect(r.entries.length).toBeGreaterThan(0);
  });
  it("returns no entries for a word it doesn't have", async () => {
    expect((await lookup("qwertyzz")).entries).toEqual([]);
  });
});
