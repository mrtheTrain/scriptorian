// @vitest-environment jsdom
/**
 * Smoke tests: every insight page renders with the real data, and malformed links (bad books,
 * pairs, chapters, names) show a page or a gentle message instead of crashing.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AuthProvider } from "../../lib/auth";
import App from "../../App";

afterEach(cleanup);

async function renderAt(url: string) {
  const errors: unknown[] = [];
  const spy = vi.spyOn(console, "error").mockImplementation((...args) => errors.push(args));
  render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
  // Wait for the page's heading (lazy chunk + data loaded).
  await waitFor(() => expect(document.querySelector("main h1")).not.toBeNull(), { timeout: 15000 });
  // Give data-driven parts a moment to render too.
  await new Promise((r) => setTimeout(r, 300));
  spy.mockRestore();
  return errors;
}

const PAGES: [string, RegExp][] = [
  ["/insights", /Insights/],
  ["/insights/web?w=faith,hope", /Word web/],
  ["/insights/people?vol=bofm", /People & places/],
  ["/insights/quotations", /Shared passages/],
  ["/insights/timeline", /Book of Mormon timeline/],
  ["/insights/deity", /Names for Deity/],
  ["/insights/questions", /Every question asked/],
  ["/insights/chiasmus", /Mirrored passages/],
  ["/insights/chiasmus?tab=verse", /Mirrored passages/],
  ["/insights/chiasmus?tab=found", /Mirrored passages/],
  ["/insights/themes", /Theme profiles/],
  ["/insights/unique", /Words of one book/],
  ["/insights/compare", /Compare two books/],
  ["/insights/fingerprints", /Book fingerprints/],
  ["/insights/numbers", /Numbers in scripture/],
  ["/insights/nature", /Nature in scripture/],
  ["/insights/money", /Money in scripture/],
  ["/insights/narrators", /Narrators/],
  ["/insights/commandments", /Thou shalt/],
  ["/insights/formulas", /Signature phrases/],
  ["/insights/phrases", /Favorite phrases/],
  ["/insights/theme-trail", /A theme across a book/],
  ["/insights/new-words", /Words the Bible never uses/],
  ["/insights/conversations", /Conversations/],
  ["/insights/hymns", /Scripture in the hymns/],
  ["/insights/hymns?hymnal=gh&link=quotes&book=ot/ps", /Scripture in the hymns/],
  ["/insights/hymns?hymnal=nonsense&link=zzz&book=nonsense", /Scripture in the hymns/],
  ["/insights/hymn-words", /Words of the hymns/],
  ["/insights/hymn-words?hymnal=nonsense", /Words of the hymns/],
  ["/insights/me", /Your study map/],
];

describe("every insight page renders", () => {
  it.each(PAGES)("%s", async (url, heading) => {
    const errors = await renderAt(url);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(heading);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(errors).toEqual([]);
  });
});

describe("nature words counted in one sense", () => {
  it("shows only the verses where “bear” is the animal", async () => {
    const errors = await renderAt("/insights/nature");
    fireEvent.click(screen.getByRole("button", { name: /^bear, counted as the animal/ }));
    await waitFor(() => expect(screen.getByRole("heading", { name: /“bear”: the animal/ })).toBeTruthy());
    await waitFor(() => expect(document.querySelector("main")?.textContent).toMatch(/1 Samuel 17:34/), { timeout: 15000 });
    expect(document.querySelector("main")?.textContent).not.toMatch(/bear record/i);
    expect(errors).toEqual([]);
  });
});

describe("money in scripture", () => {
  it("opens a term's verses from the link, and states the text's own equivalences", async () => {
    const errors = await renderAt("/insights/money?group=coins&term=mite");
    await waitFor(() => expect(screen.getByRole("heading", { name: /“mite” \(3 verses\)/ })).toBeTruthy());
    const main = () => document.querySelector("main")?.textContent ?? "";
    await waitFor(() => expect(main()).toMatch(/Mark 12:42/), { timeout: 15000 });
    expect(main()).toMatch(/Two mites make a farthing/);
    expect(main()).toMatch(/3,000 shekels to a talent/);
    expect(main()).toMatch(/Alma 11:19/);
    expect(main()).not.toMatch(/\$\d|\bgrams?\b/);
    expect(errors).toEqual([]);
  });
  it("counts “leah” only as the Nephite measure", async () => {
    await renderAt("/insights/money?term=leah");
    await waitFor(() => expect(screen.getByRole("heading", { name: /“leah” \(1 verse\)/ })).toBeTruthy());
  });
});

describe("name pages render", () => {
  it.each([
    ["/names", /People & places/],
    ["/names/Moses", /Moses/],
    ["/names/Jacob?v=bofm", /Jacob/],
    ["/names/Nephi%20(son%20of%20Lehi)", /Nephi \(son of Lehi\)/],
    ["/names/Nobodyatall", /Nobodyatall/],
    ["/names/Moses?v=zz", /Moses/],
  ] as [string, RegExp][])("%s", async (url, heading) => {
    const errors = await renderAt(url);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(heading);
    expect(errors).toEqual([]);
  });
});

describe("malformed links don't crash", () => {
  it.each([
    "/insights/phrases?book=nonsense",
    "/insights/phrases?book=bofm/xyz",
    "/insights/quotations?pair=abc",
    "/insights/quotations?pair=999:1",
    "/insights/quotations?pair=5",
    "/insights/themes?books=bogus,nt/heb",
    "/insights/themes?books=bofm/alma,bofm/alma",
    "/insights/theme-trail?book=bad/book",
    "/insights/chiasmus?ch=nonsense",
    "/insights/chiasmus?ch=bofm/alma/999",
    "/insights/people?n=99999",
    "/insights/people?vol=bofm&name=Nobody",
    "/insights/compare?a=bad/book&b=bofm/alma",
    "/insights/numbers?n=-3",
    "/insights/narrators?v=zz:Nobody",
    "/insights/web?w=qwertyzz",
    "/insights/unique?book=nope",
    "/insights/conversations?vol=zz&s=Nobody",
    "/insights/conversations?s=a→b→c",
    "/insights/money?group=nonsense&term=doubloon",
  ])("%s", async (url) => {
    await renderAt(url);
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.queryByText(/Something went wrong on this page/)).toBeNull();
  });
});

describe("connections and exports", () => {
  it.each(PAGES.filter(([u]) => u !== "/insights" && u !== "/insights/me"))("%s links on and can export", async (url) => {
    await renderAt(url);
    const exportGroup = document.querySelector('main [aria-label="Export"]');
    expect(exportGroup?.querySelectorAll("button").length ?? 0).toBeGreaterThan(0);
    // Every chart that downloads as an image also downloads as an Instagram card.
    for (const group of document.querySelectorAll('main [aria-label="Export"]')) {
      const labels = [...group.querySelectorAll("button")].map((b) => b.textContent ?? "");
      expect(labels.some((l) => l.includes("Download for Instagram"))).toBe(labels.some((l) => l.includes("Download image")));
    }
    const links = document.querySelectorAll('main nav[aria-label="Keep exploring"] a');
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(a.getAttribute("href")).toMatch(/^\/insights\//);
  });
});
