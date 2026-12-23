// @vitest-environment jsdom
/**
 * The study companion as a signed-in reader meets it: asking, following up, following a citation and coming back,
 * connecting what an answer cites. Sign-in, saving and Gemini are stood in for here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { SavedAsk } from "./lib/askHistory";
import type { AskScope, Sources, Turn } from "./lib/askSources";

type Sent = { scope: AskScope; question: string; sources: Sources; before: Turn[] };
const world = vi.hoisted(() => ({
  settings: { enabled: true, acknowledged: true, history: true },
  remaining: 20,
  counted: 0,
  sent: [] as unknown[],
  saved: [] as unknown[][],
  history: [] as unknown[],
  /** What Gemini says next, or how it fails. */
  reply: async (_onText: (t: string) => void, _signal?: AbortSignal): Promise<string> => "",
}));

vi.mock("./lib/auth", () => ({ useAuth: () => ({ user: { uid: "reader", displayName: "A Reader" }, ready: true, available: true, signIn: async () => {}, signOut: async () => {} }) }));
vi.mock("./lib/firebase", async (original) => ({ ...(await original<object>()), isAskConfigured: true }));
vi.mock("./lib/askAccount", async (original) => ({
  ...(await original<object>()),
  useAskAccount: () => ({ settings: world.settings, remaining: world.remaining }),
  countQuestion: async () => void world.counted++,
}));
vi.mock("./lib/askHistory", async (original) => ({ ...(await original<object>()), saveAsk: async (...a: unknown[]) => void world.saved.push(a), useAskHistory: () => world.history }));
vi.mock("./lib/ask", async (original) => ({
  ...(await original<object>()),
  askQuestion: async (scope: AskScope, question: string, sources: Sources, before: Turn[], onText: (t: string) => void, signal?: AbortSignal) => {
    world.sent.push({ scope, question, sources, before });
    return world.reply(onText, signal);
  },
}));

const { default: App } = await import("./App");
const { startOver, getConversation } = await import("./lib/conversation");
const { EMPTY, getGathering, setGathering } = await import("./lib/drafts");
const sent = () => world.sent as Sent[];
const says = (text: string) => async (onText: (t: string) => void) => (onText(text.slice(0, 12)), onText(text), text);
const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  );
const slow = { timeout: 8000 };
const ANSWER = 'Faith is hope for "things which are not seen" [bofm.alma.32.21], as Paul also says [nt.heb.11.1]. It is not "a mustard seed" [bofm.alma.99.1].';

/** Screens as wide as a laptop's, where the panel stands beside the text. */
const wide = (on: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: on && q.includes("min-width"), media: q, addEventListener() {}, removeEventListener() {} }));

beforeEach(() => {
  Object.assign(world, { settings: { enabled: true, acknowledged: true, history: true }, remaining: 20, counted: 0, sent: [], saved: [], history: [], reply: says(ANSWER) });
  localStorage.clear();
  setGathering(EMPTY);
  startOver();
  wide(false);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Opens a chapter and the companion beside it. */
async function openAsk(at = "/bofm/alma/32", heading = "Alma 32") {
  open(at);
  fireEvent.click(await screen.findByRole("button", { name: "Ask about this chapter" }, slow));
  return screen.findByRole("dialog", { name: `Ask about ${heading}` });
}
async function ask(panel: HTMLElement, question: string) {
  fireEvent.change(await within(panel).findByLabelText("Your question"), { target: { value: question } });
  fireEvent.click(within(panel).getByRole("button", { name: "Ask" }));
}

describe("asking", () => {
  it("answers with links, marks what isn't a quotation, drops a verse that doesn't exist, and saves it", async () => {
    const panel = await openAsk();
    await ask(panel, "What is faith?");
    const cited = await within(panel).findByRole("link", { name: "Hebrews 11:1" }, slow);
    expect(cited.getAttribute("href")).toBe("/nt/heb/11#v1");
    await within(panel).findByText(/aren't a word-for-word quotation/);
    expect(within(panel).getByText("things which are not seen").tagName).toBe("Q");
    expect(within(panel).getByText("a mustard seed").tagName).not.toBe("Q");
    expect(panel.textContent).not.toContain("99");
    expect(world.counted).toBe(1);
    expect(world.saved).toHaveLength(1);
    const [, id, thread, scope, question, answer] = world.saved[0] as [string, string, string, AskScope, string, string];
    expect(thread).toBe(id);
    expect([scope.heading, question]).toEqual(["Alma 32", "What is faith?"]);
    expect(answer).not.toContain("alma.99");
    // Never anything of the reader's own.
    expect(sent()[0].sources.groups[0].passages).toHaveLength(43);
    expect(within(panel).getByText(/^What it looked at: 43 verses here/)).toBeTruthy();
  });

  it("shows where two tellings of a chapter part, each verse a link", async () => {
    const panel = await openAsk("/bofm/2-ne/12", "2 Nephi 12");
    await ask(panel, "Where else is this chapter found, and what is different?");
    const looked = (await within(panel).findByText(/^What it looked at/, {}, slow)).closest("details")!;
    expect(within(looked).getAllByRole("link", { name: "2 Nephi 12:16", hidden: true })[0].getAttribute("href")).toBe("/bofm/2-ne/12#v16");
    expect(looked.textContent).toContain("only here the sea, and upon all the ships of");
    expect(looked.textContent).not.toMatch(/\[(?:bofm|ot)\./);
  });

  it("sends the conversation along with a follow-up and keeps both in one thread", async () => {
    const panel = await openAsk();
    await ask(panel, "What is the seed?");
    await within(panel).findByRole("button", { name: /Connect these/ }, slow);
    await ask(panel, "Does Jesus ever say that?");
    await waitFor(() => expect(world.saved).toHaveLength(2), slow);
    expect(sent()[1].before.map((t) => t.question)).toEqual(["What is the seed?"]);
    expect(world.saved[1][2]).toBe(world.saved[0][1]);
  });

  it("offers ways on that lead somewhere", async () => {
    const panel = await openAsk();
    fireEvent.click(await within(panel).findByRole("button", { name: "What is this chapter about?" }));
    await within(panel).findByText("Go on asking", {}, slow);
    fireEvent.click(within(panel).getByRole("button", { name: /^How does this chapter compare with/ }));
    await waitFor(() => expect(sent()).toHaveLength(2), slow);
    expect(sent()[1].sources.groups.some((g) => g.kind === "named")).toBe(true);
  });

  it("costs nothing when it fails, says why, and tries again", async () => {
    world.reply = async () => Promise.reject(new Error("[503] overloaded"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const panel = await openAsk();
    await ask(panel, "What is faith?");
    expect((await within(panel).findByRole("alert", {}, slow)).textContent).toMatch(/very busy/);
    quiet.mockRestore();
    expect([world.counted, world.saved.length]).toEqual([0, 0]);
    world.reply = says(ANSWER);
    fireEvent.click(within(panel).getByRole("button", { name: "Try again" }));
    await within(panel).findByRole("link", { name: "Hebrews 11:1" }, slow);
    expect(getConversation()?.exchanges).toHaveLength(1);
  });

  it("stops when told to, keeps what came, and doesn't save it", async () => {
    world.reply = (onText, signal) => (onText("Faith is"), new Promise((_, no) => signal?.addEventListener("abort", () => no(new Error("aborted")))));
    const panel = await openAsk();
    await ask(panel, "What is faith?");
    await within(panel).findByText("Faith is", {}, slow);
    fireEvent.click(within(panel).getByRole("button", { name: "Stop" }));
    await within(panel).findByText("Stopped part way.");
    expect(within(panel).getByText("Faith is")).toBeTruthy();
    expect(world.saved).toHaveLength(0);
  });

  it("asks nothing more once the day's questions are used, and explains itself before the first", async () => {
    world.remaining = 0;
    const panel = await openAsk();
    expect((await within(panel).findByRole<HTMLButtonElement>("button", { name: "What is this chapter about?" })).disabled).toBe(true);
    cleanup();
    world.settings = { enabled: true, acknowledged: false, history: true };
    const first = await openAsk();
    expect(first.textContent).toMatch(/notes, highlights and saved connections are never sent/);
    expect(within(first).queryByLabelText("Your question")).toBeNull();
  });

  it("doesn't save when the reader turned that off", async () => {
    world.settings = { enabled: true, acknowledged: true, history: false };
    const panel = await openAsk();
    await ask(panel, "What is faith?");
    await within(panel).findByRole("button", { name: /Connect these/ }, slow);
    expect(world.saved).toHaveLength(0);
  });
});

describe("keeping your place", () => {
  it("leaves a way back to the answer after following a citation on a phone", async () => {
    const panel = await openAsk();
    await ask(panel, "What is faith?");
    fireEvent.click(await within(panel).findByRole("link", { name: "Hebrews 11:1" }, slow));
    await waitFor(() => expect(document.title).toMatch(/^Hebrews 11/), slow);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Back to your answer" }));
    const again = await screen.findByRole("dialog", { name: "Ask about Alma 32" });
    expect(within(again).getByText("What is faith?")).toBeTruthy();
  });

  it("keeps the answer open beside the passage on a wide screen", async () => {
    wide(true);
    const panel = await openAsk();
    await ask(panel, "What is faith?");
    fireEvent.click(await within(panel).findByRole("link", { name: "Hebrews 11:1" }, slow));
    await waitFor(() => expect(document.title).toMatch(/^Hebrews 11/), slow);
    expect(within(await screen.findByRole("dialog", { name: "Ask about Alma 32" })).getByText("What is faith?")).toBeTruthy();
  });

  it("offers the conversation again when Ask is opened somewhere else", async () => {
    const panel = await openAsk();
    await ask(panel, "What is faith?");
    await within(panel).findByRole("link", { name: "Hebrews 11:1" }, slow);
    cleanup();
    open("/nt/john/3");
    fireEvent.click(await screen.findByRole("button", { name: "Ask about this chapter" }, slow));
    const other = await screen.findByRole("dialog", { name: "Ask about John 3" });
    fireEvent.click(within(other).getByRole("button", { name: /Go back to your conversation/ }));
    await screen.findByRole("dialog", { name: "Ask about Alma 32" });
  });
});

describe("connections", () => {
  it("gathers everything an answer cites into one connection", async () => {
    const panel = await openAsk();
    await ask(panel, "What is faith?");
    fireEvent.click(await within(panel).findByRole("button", { name: "Connect these 2" }, slow));
    expect(getGathering().items).toEqual(["verse:bofm.alma.32.21", "verse:nt.heb.11.1"]);
    await screen.findByRole("dialog", { name: /connection/i });
  });
});

describe("the companion's own page", () => {
  it("asks about a word, from the word's page", async () => {
    open("/word/faith");
    fireEvent.click(await screen.findByRole("link", { name: "Ask about “faith”" }, slow));
    await screen.findByRole("heading", { name: "Ask about “faith”" }, slow);
    fireEvent.click(await screen.findByRole("button", { name: "What did “faith” mean in 1828?" }, slow));
    await waitFor(() => expect(world.saved).toHaveLength(1), slow);
    expect(sent()[0].scope).toEqual({ kind: "item", item: "word:faith", heading: "faith" });
    expect(sent()[0].sources.facts.some((f) => f.item === "word:faith")).toBe(true);
  });

  it("opens with a question ready to send, and with nonsense asked about", async () => {
    open("/ask?q=still%20small%20voice");
    expect((await screen.findByLabelText<HTMLTextAreaElement>("Your question", {}, slow)).value).toBe("still small voice");
    expect(sent()).toHaveLength(0);
    cleanup();
    open("/ask?about=nonsense");
    await screen.findByRole("heading", { name: "Ask about the scriptures" }, slow);
  });

  it("takes up a saved conversation where it left off", async () => {
    const saved = (id: string, question: string, day: number): SavedAsk => ({ id, thread: "one", ref: "bofm.alma.32", heading: "Alma 32", question, answer: "Yes [bofm.alma.32.21].", paraphrased: [], createdAt: new Date(2026, 11, day) });
    world.history = [saved("two", "And the seed?", 2), saved("one", "What is faith?", 1)];
    open("/my-questions");
    const card = (await screen.findByText("And the seed?", {}, slow)).closest("article")!;
    expect([...card.querySelectorAll("p.font-semibold")].map((p) => p.textContent)).toEqual(["What is faith?", "And the seed?"]);
    fireEvent.click(within(card).getByRole("button", { name: "Ask more" }));
    await screen.findByRole("heading", { name: "Ask about Alma 32" }, slow);
    fireEvent.change(await screen.findByLabelText("Your question"), { target: { value: "Who planted it?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(world.saved).toHaveLength(1), slow);
    expect(sent()[0].before.map((t) => t.question)).toEqual(["What is faith?", "And the seed?"]);
    expect(world.saved[0][2]).toBe("one");
  });
});
