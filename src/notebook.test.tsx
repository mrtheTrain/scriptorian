// @vitest-environment jsdom
/**
 * The notebook as a signed-in reader meets it: highlighting, noting and connecting in the reader, and the page
 * that gathers it all. Sign-in and saving are stood in for here; the rules tests cover what the server accepts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { Connection, ConnectionDraft, Highlight, Note, NoteDraft, Notebook } from "./lib/notebook";

const store = vi.hoisted(() => ({ notebook: null as unknown, listeners: new Set<() => void>(), n: 0, refuse: false }));

vi.mock("./lib/auth", () => ({ useAuth: () => ({ user: { uid: "reader", displayName: "A Reader" }, ready: true, available: true, signIn: async () => {}, signOut: async () => {} }) }));
vi.mock("./lib/notebook", async (original) => {
  const real = await original<typeof import("./lib/notebook")>();
  const { useSyncExternalStore } = await import("react");
  const change = async (f: (nb: Notebook) => Notebook) => {
    if (store.refuse) throw new Error("permission-denied");
    store.notebook = f(store.notebook as Notebook);
    store.listeners.forEach((l) => l());
  };
  const stamp = () => ({ createdAt: new Date(2026, 0, ++store.n), updatedAt: new Date(2026, 0, store.n), waiting: false });
  const put = <T extends { id: string }>(list: T[], id: string | undefined, body: object) =>
    id ? list.map((x) => (x.id === id ? { ...x, ...body } : x)) : [{ id: `id${store.n + 1}`, ...stamp(), ...body } as unknown as T, ...list];
  return {
    ...real,
    useNotebook: () => useSyncExternalStore((f) => (store.listeners.add(f), () => void store.listeners.delete(f)), () => store.notebook as Notebook),
    setHighlight: (_: string, ref: string, color: Highlight["color"] | null) =>
      change((nb) => {
        const highlights = new Map(nb.highlights);
        if (color) highlights.set(ref, { ref, color, updatedAt: new Date(), waiting: false });
        else highlights.delete(ref);
        return { ...nb, highlights };
      }),
    saveNote: (_: string, d: NoteDraft, id?: string) => change((nb) => ({ ...nb, notes: put<Note>(nb.notes, id, d) })),
    deleteNote: (_: string, id: string) => change((nb) => ({ ...nb, notes: nb.notes.filter((n) => n.id !== id) })),
    saveConnection: (_: string, d: ConnectionDraft, id?: string) => change((nb) => ({ ...nb, connections: put<Connection>(nb.connections, id, d) })),
    deleteConnection: (_: string, id: string) => change((nb) => ({ ...nb, connections: nb.connections.filter((c) => c.id !== id) })),
  };
});

const { default: App } = await import("./App");
const { EMPTY, getGathering, setGathering } = await import("./lib/drafts");
const nb = () => store.notebook as Notebook;
const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  );
const slow = { timeout: 15000 };

beforeEach(() => {
  store.notebook = { notes: [], connections: [], highlights: new Map() };
  store.refuse = false;
  localStorage.clear();
  setGathering(EMPTY);
});
afterEach(cleanup);

/** Opens Alma 32 with verse 21 chosen. */
async function chooseVerse() {
  open("/bofm/alma/32");
  fireEvent.click(await screen.findByRole("button", { name: "Verse 21" }, slow));
  return screen.findByRole("toolbar", { name: /Alma 32:21/ });
}

describe("in the reader", () => {
  it("highlights a verse, says so to a screen reader, and takes it off again", async () => {
    const bar = await chooseVerse();
    fireEvent.click(within(bar).getByRole("button", { name: "Highlight green" }));
    await screen.findByRole("button", { name: "Verse 21, highlighted green" });
    expect(document.querySelector<HTMLElement>("#v21 .marked")?.style.background).toBe("var(--mark-green)");
    fireEvent.click(within(bar).getByRole("button", { name: "Remove the green highlight" }));
    await waitFor(() => expect(document.querySelector(".marked")).toBeNull());
  });

  it("says when a highlight couldn't be saved", async () => {
    const bar = await chooseVerse();
    store.refuse = true;
    fireEvent.click(within(bar).getByRole("button", { name: "Highlight pink" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't be saved/);
  });

  it("saves a note on a passage, marks its verses, and changes and deletes it", async () => {
    fireEvent.click(within(await chooseVerse()).getByRole("button", { name: "Note" }));
    const panel = await screen.findByRole("dialog", { name: "Your notes on Alma 32:21" });
    fireEvent.change(within(panel).getByLabelText("Your note"), { target: { value: "Faith is not a perfect knowledge" } });
    fireEvent.change(within(panel).getByLabelText("About"), { target: { value: "22" } });
    fireEvent.change(within(panel).getByLabelText(/^Tags/), { target: { value: "faith, hope" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save note" }));
    expect(nb().notes[0]).toMatchObject({ ref: "bofm.alma.32.21", endRef: "bofm.alma.32.22", text: "Faith is not a perfect knowledge", tags: ["faith", "hope"] });
    await screen.findByRole("button", { name: "Your 1 note on verse 22" });

    fireEvent.click(within(panel).getByRole("button", { name: "Edit this note" }));
    fireEvent.change(within(panel).getByLabelText("Change your note"), { target: { value: "Changed" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save changes" }));
    expect(nb().notes).toHaveLength(1);
    expect(nb().notes[0].text).toBe("Changed");
    fireEvent.click(await within(panel).findByRole("button", { name: "Delete this note" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Delete" }));
    expect(nb().notes).toHaveLength(0);
  });

  it("keeps an unfinished note when its panel closes, and gives the words back when saving is refused", async () => {
    fireEvent.click(within(await chooseVerse()).getByRole("button", { name: "Note" }));
    fireEvent.change(await screen.findByLabelText("Your note"), { target: { value: "half a thought" } });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    cleanup();
    fireEvent.click(within(await chooseVerse()).getByRole("button", { name: "Note" }));
    expect(((await screen.findByLabelText("Your note")) as HTMLTextAreaElement).value).toBe("half a thought");
    store.refuse = true;
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't be saved/);
    await waitFor(() => expect((screen.getByLabelText("Your note") as HTMLTextAreaElement).value).toBe("half a thought"));
  });

  it("connects a verse with a related verse and a word, and shows the connection on both sides", async () => {
    fireEvent.click(within(await chooseVerse()).getByRole("button", { name: "Related" }));
    const related = await screen.findByRole("dialog", { name: /Related to Alma 32:21/ });
    fireEvent.click((await within(related).findAllByRole("button", { name: /^Connect Alma 32:21 and/ }, slow))[0]);
    expect(getGathering().items[0]).toBe("verse:bofm.alma.32.21");
    expect(getGathering().items).toHaveLength(2);
    fireEvent.click(within(related).getByRole("button", { name: "Finish connection" }));

    const panel = await screen.findByRole("dialog", { name: "A connection" });
    fireEvent.change(within(panel).getByLabelText("Add a verse, a word or a name"), { target: { value: "faith" } });
    fireEvent.click(await within(panel).findByRole("button", { name: /^Add faith/ }, slow));
    fireEvent.change(within(panel).getByLabelText("Why do these belong together?"), { target: { value: "One definition" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save connection" }));
    expect(nb().connections[0].items).toHaveLength(3);
    expect(getGathering()).toEqual(EMPTY);
    await screen.findByRole("button", { name: "Your 1 connection on verse 21" });
    cleanup();
    open("/word/faith");
    expect((await screen.findByRole("region", { name: "Your connections" }, slow)).textContent).toMatch(/One definition/);
  });
});

describe("the notebook page", () => {
  const stamp = { createdAt: new Date(2026, 0, 2), updatedAt: new Date(2026, 0, 2), waiting: false };
  beforeEach(() => {
    store.notebook = {
      notes: [{ id: "n1", ref: "bofm.alma.32.21", text: "Faith and hope", tags: ["faith"], ...stamp }],
      connections: [{ id: "c1", items: ["verse:nt.heb.11.1", "name:Alma"], text: "Paul and Alma", tags: ["teachers"], ...stamp, waiting: true }],
      highlights: new Map([["ot.gen.1.1", { ref: "ot.gen.1.1", color: "blue", ...stamp }]]),
    } satisfies Notebook;
  });

  it("shows everything, narrows by kind, words and tag, and says what hasn't synced", async () => {
    open("/notebook");
    const main = document.querySelector("main")!;
    await waitFor(() => expect(main.textContent).toMatch(/Faith and hope.*In the beginning God created|In the beginning God created.*Faith and hope/s), slow);
    expect(main.textContent).toMatch(/Paul and Alma/);
    expect(main.textContent).toMatch(/On this device for now/);
    fireEvent.click(screen.getByRole("button", { name: /^Notes/ }));
    await waitFor(() => expect(main.textContent).not.toMatch(/Paul and Alma/));
    fireEvent.click(screen.getByRole("button", { name: /^Everything/ }));
    fireEvent.change(screen.getByLabelText("Search your notebook"), { target: { value: "hebrews" } });
    await waitFor(() => expect(main.textContent).not.toMatch(/Faith and hope/));
    expect(main.textContent).toMatch(/Paul and Alma/);
    fireEvent.change(screen.getByLabelText("Search your notebook"), { target: { value: "zzz" } });
    await waitFor(() => expect(main.textContent).toMatch(/Nothing in your notebook matches/));
  });

  it("is reached from the home page, and changes a connection in place", async () => {
    open("/");
    fireEvent.click(await screen.findByText("Your notebook", {}, slow));
    fireEvent.click(await screen.findByRole("button", { name: "Edit this connection" }, slow));
    fireEvent.click(screen.getByRole("button", { name: /^Take out Alma/ }));
    expect((screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(true); // one thing connects nothing
    fireEvent.change(screen.getByLabelText("Add a verse, a word or a name"), { target: { value: "Ether 12:6" } });
    fireEvent.click(await screen.findByRole("button", { name: /^Add Ether 12:6/ }, slow));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(nb().connections[0].items).toEqual(["verse:nt.heb.11.1", "verse:bofm.ether.12.6"]);
  });
});
