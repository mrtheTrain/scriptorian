/**
 * firestore.rules: owner-only study data with exact fields. Each write the app makes (src/lib/study.ts,
 * src/lib/notebook.ts, src/lib/askAccount.ts, src/lib/askHistory.ts) must pass, and anything else must fail.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { addDoc, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, increment, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-scriptorian",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8085 },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => env.clearFirestore());

const alice = () => env.authenticatedContext("alice").firestore();
const bob = () => env.authenticatedContext("bob").firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe("ownership", () => {
  it("lets a reader read and write only their own documents", async () => {
    await assertSucceeds(setDoc(doc(alice(), "users/alice/settings/study"), { track: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(getDoc(doc(alice(), "users/alice/settings/study")));
    await assertFails(getDoc(doc(bob(), "users/alice/settings/study")));
    await assertFails(setDoc(doc(bob(), "users/alice/settings/study"), { track: false, updatedAt: serverTimestamp() }));
    await assertFails(getDoc(doc(anon(), "users/alice/settings/study")));
  });
  it("denies everything outside users/{uid}", async () => {
    await assertFails(setDoc(doc(alice(), "public/x"), { a: 1 }));
    await assertFails(getDoc(doc(alice(), "users/alice")));
  });
});

describe("study map", () => {
  it("records chapters the way recordChapter does (merge + arrayUnion)", async () => {
    const ref = doc(alice(), "users/alice/reading/bofm.alma");
    await assertSucceeds(setDoc(ref, { chapters: arrayUnion(32), updatedAt: serverTimestamp() }, { merge: true }));
    await assertSucceeds(setDoc(ref, { chapters: arrayUnion(33), updatedAt: serverTimestamp() }, { merge: true }));
  });
  it("rejects bad book ids, extra fields and client timestamps", async () => {
    await assertFails(setDoc(doc(alice(), "users/alice/reading/not-a-book-id"), { chapters: [1], updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/reading/bofm.alma"), { chapters: [1], note: "x", updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/reading/bofm.alma"), { chapters: [1], updatedAt: new Date(2000, 0, 1) }));
  });
  it("counts lookups up by one only", async () => {
    const ref = doc(alice(), "users/alice/lookups/faith");
    await assertFails(setDoc(ref, { count: 5, updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(ref, { count: 1, updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(ref, { count: 2, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(ref, { count: 10, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/lookups/Not A Word!"), { count: 1, updatedAt: serverTimestamp() }));
  });
  it("counts lookups the way recordLookup does (merge + increment)", async () => {
    const ref = doc(alice(), "users/alice/lookups/charity");
    const look = () => setDoc(ref, { count: increment(1), updatedAt: serverTimestamp() }, { merge: true });
    await assertSucceeds(look());
    await assertSucceeds(look());
    await assertFails(setDoc(ref, { count: increment(2), updatedAt: serverTimestamp() }, { merge: true }));
  });
  it("lets the owner clear the map", async () => {
    await setDoc(doc(alice(), "users/alice/lookups/hope"), { count: 1, updatedAt: serverTimestamp() });
    await assertSucceeds(deleteDoc(doc(alice(), "users/alice/lookups/hope")));
    await assertFails(deleteDoc(doc(bob(), "users/alice/lookups/hope")));
  });
});

describe("study companion", () => {
  it("saves settings with exactly the allowed fields", async () => {
    await assertSucceeds(setDoc(doc(alice(), "users/alice/settings/ask"), { enabled: true, acknowledged: true, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/settings/ask"), { enabled: "yes", acknowledged: true, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/settings/other"), { enabled: true, acknowledged: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(alice(), "users/alice/settings/ask"), { enabled: true, acknowledged: true, history: false, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/settings/ask"), { enabled: true, acknowledged: true, history: "no", updatedAt: serverTimestamp() }));
  });
  it("keeps the owner's questions, unchanged, and lets the owner delete them", async () => {
    const ask = (over: object = {}) => ({ ref: "bofm.alma.32", heading: "Alma 32", question: "What is faith?", answer: "Faith is… [bofm.alma.32.21]", paraphrased: [], createdAt: serverTimestamp(), ...over });
    const saved = await assertSucceeds(addDoc(collection(alice(), "users/alice/asks"), ask()));
    await assertSucceeds(addDoc(collection(alice(), "users/alice/asks"), ask({ ref: "bofm.alma.32.21", paraphrased: ["a seed"] })));
    await assertSucceeds(getDoc(doc(alice(), `users/alice/asks/${saved.id}`)));
    await assertFails(getDoc(doc(bob(), `users/alice/asks/${saved.id}`)));
    await assertFails(addDoc(collection(bob(), "users/alice/asks"), ask()));
    await assertFails(addDoc(collection(alice(), "users/alice/asks"), ask({ ref: "Alma 32" })));
    for (const ref of ["word:faith", "word:well-beloved", "root:G4102G", "root:H157", "name:Joseph Smith, Jun.", "name:Nephi (son of Lehi)", "all"])
      await assertSucceeds(addDoc(collection(alice(), "users/alice/asks"), ask({ ref, thread: saved.id })));
    for (const ref of ["word:", "root:X1", "name:", "all things", "allword:faith"]) await assertFails(addDoc(collection(alice(), "users/alice/asks"), ask({ ref })));
    for (const thread of ["", "a/b", 7, "x".repeat(41)]) await assertFails(addDoc(collection(alice(), "users/alice/asks"), ask({ thread })));
    await assertFails(addDoc(collection(alice(), "users/alice/asks"), ask({ question: "x".repeat(501) })));
    await assertFails(addDoc(collection(alice(), "users/alice/asks"), ask({ notes: "private" })));
    await assertFails(updateDoc(doc(alice(), `users/alice/asks/${saved.id}`), { answer: "changed" }));
    await assertFails(deleteDoc(doc(bob(), `users/alice/asks/${saved.id}`)));
    await assertSucceeds(deleteDoc(doc(alice(), `users/alice/asks/${saved.id}`)));
  });
  it("counts questions up by one, to the daily limit of 20", async () => {
    const ref = doc(alice(), "users/alice/usage/2026-12-07");
    await assertFails(setDoc(ref, { count: 2, updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(ref, { count: 1, updatedAt: serverTimestamp() }));
    for (let n = 2; n <= 20; n++) await assertSucceeds(updateDoc(ref, { count: n, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { count: 21, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/usage/today"), { count: 1, updatedAt: serverTimestamp() }));
  });
});

describe("what a reader is learning", () => {
  const progress = { step: 0, due: "2026-12-24", last: "2026-12-23", updatedAt: serverTimestamp() };
  it("saves a passage or a word the way keep does, moves it on, and lets the owner remove it", async () => {
    for (const item of ["verse:bofm.alma.32.21-23", "verse:nt.john.3.16", "word:conversation"]) {
      const ref = doc(alice(), `users/alice/practice/${item}`);
      await assertSucceeds(setDoc(ref, progress));
      await assertSucceeds(setDoc(ref, { ...progress, step: 6, due: "2027-04-22" }));
      await assertFails(getDoc(doc(bob(), `users/alice/practice/${item}`)));
      await assertFails(setDoc(doc(bob(), `users/alice/practice/${item}`), progress));
      await assertSucceeds(deleteDoc(ref));
    }
  });
  it("rejects anything else", async () => {
    const ref = doc(alice(), "users/alice/practice/word:quick");
    for (const bad of [{ step: 7 }, { step: -1 }, { step: 1.5 }, { due: "tomorrow" }, { last: 20261223 }, { note: "x" }, { updatedAt: new Date(2000, 0, 1) }]) {
      await assertFails(setDoc(ref, { ...progress, ...bad }));
    }
    await assertFails(setDoc(ref, { step: 0, updatedAt: serverTimestamp() }));
    for (const id of ["name:Alma", "word:Quick", "verse:nt.john.3", "quick"]) await assertFails(setDoc(doc(alice(), `users/alice/practice/${id}`), progress));
  });
});

describe("study plans", () => {
  const plan = { scope: "bofm/alma", days: 30, start: "2026-12-14", done: [0, 1], log: ["2026-12-14"], updatedAt: serverTimestamp() };
  it("saves and updates a plan the way savePlan does, and lets the owner delete it", async () => {
    const ref = doc(alice(), "users/alice/plans/bofm-alma");
    await assertSucceeds(setDoc(ref, plan));
    await assertSucceeds(setDoc(ref, { ...plan, done: [0, 1, 2] }));
    await assertFails(getDoc(doc(bob(), "users/alice/plans/bofm-alma")));
    await assertSucceeds(deleteDoc(ref));
  });
  it("rejects bad scopes, sizes, extra fields and client timestamps", async () => {
    const ref = doc(alice(), "users/alice/plans/bofm");
    await assertFails(setDoc(ref, { ...plan, scope: "Not a scope!" }));
    await assertFails(setDoc(ref, { ...plan, days: 0 }));
    await assertFails(setDoc(ref, { ...plan, days: 2.5 }));
    await assertFails(setDoc(ref, { ...plan, start: "yesterday" }));
    await assertFails(setDoc(ref, { ...plan, note: "x" }));
    await assertFails(setDoc(ref, { ...plan, updatedAt: new Date(2000, 0, 1) }));
    await assertFails(setDoc(doc(alice(), "users/alice/plans/Bad Id"), plan));
  });
});

describe("deleting an account", () => {
  it("lets only the owner delete every kind of document they have", async () => {
    await assertSucceeds(setDoc(doc(alice(), "users/alice/settings/study"), { track: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(alice(), "users/alice/settings/ask"), { enabled: true, acknowledged: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(alice(), "users/alice/usage/2026-12-10"), { count: 1, updatedAt: serverTimestamp() }));
    for (const path of ["users/alice/settings/study", "users/alice/settings/ask", "users/alice/usage/2026-12-10"]) {
      await assertFails(deleteDoc(doc(bob(), path)));
      await assertFails(deleteDoc(doc(anon(), path)));
      await assertSucceeds(deleteDoc(doc(alice(), path)));
    }
  });
});

describe("notes and highlights", () => {
  it("accepts a valid note and highlight and rejects bad refs or colors", async () => {
    await assertSucceeds(setDoc(doc(alice(), "users/alice/notes/n1"), { ref: "bofm.alma.32.21", text: "Faith", tags: ["faith"], createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/notes/n2"), { ref: "alma 32:21", text: "x", tags: [], updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(alice(), "users/alice/highlights/bofm.alma.32.21"), { color: "yellow", updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(alice(), "users/alice/highlights/bofm.alma.32.21"), { color: "neon", updatedAt: serverTimestamp() }));
  });

  const now = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  const note = (over: object = {}) => ({ ref: "bofm.alma.32.21", text: "Faith", tags: ["faith"], ...now(), ...over });
  it("lets a note be changed the way saveNote does, keeping when it was made", async () => {
    const saved = await assertSucceeds(addDoc(collection(alice(), "users/alice/notes"), note({ endRef: "bofm.alma.32.23" })));
    const change = (over: object = {}) => updateDoc(saved, { ref: "bofm.alma.32.21", text: "Hope", tags: [], endRef: deleteField(), updatedAt: serverTimestamp(), ...over });
    await assertSucceeds(change());
    await assertFails(change({ createdAt: serverTimestamp() }));
    await assertFails(change({ text: "" }));
    await assertFails(change({ updatedAt: new Date(2020, 0, 1) }));
    await assertFails(change({ color: "pink" }));
  });
  it("rejects a note without words, too long, or with too many tags", async () => {
    const notes = collection(alice(), "users/alice/notes");
    await assertSucceeds(addDoc(notes, note({ text: "x".repeat(20000), tags: Array.from({ length: 20 }, () => "t".repeat(30)) })));
    for (const bad of [{ text: "" }, { text: "x".repeat(20001) }, { tags: Array.from({ length: 21 }, () => "t") }, { tags: ["t".repeat(700)] }, { tags: "faith" }, { endRef: "verse 23" }, { createdAt: new Date(2020, 0, 1) }])
      await assertFails(addDoc(notes, note(bad)));
  });
  it("keeps notes, highlights and connections from everyone else", async () => {
    for (const name of ["notes", "highlights", "connections"]) {
      await assertSucceeds(getDocs(collection(alice(), `users/alice/${name}`)));
      await assertFails(getDocs(collection(bob(), `users/alice/${name}`)));
      await assertFails(getDocs(collection(anon(), `users/alice/${name}`)));
    }
    await assertFails(addDoc(collection(bob(), "users/alice/notes"), note()));
  });

  const connection = (items: unknown, over: object = {}) => ({ items, text: "One teaching", tags: ["faith"], ...now(), ...over });
  it("saves connections of every kind of thing, and lets them be changed and deleted", async () => {
    const all = ["verse:bofm.alma.32.21", "verse:nt.heb.11.1-3", "word:faith", "word:beth-el", "root:H0157G", "root:G26", "name:Alma the Elder", "name:Joseph@ot", "name:Newel K. Whitney"];
    const saved = await assertSucceeds(addDoc(collection(alice(), "users/alice/connections"), connection(all)));
    await assertSucceeds(updateDoc(saved, { items: ["word:faith", "word:hope"], text: "", tags: [], updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(saved, { items: ["word:faith"], text: "", tags: [], updatedAt: serverTimestamp() }));
    await assertSucceeds(deleteDoc(saved));
    await assertSucceeds(addDoc(collection(alice(), "users/alice/connections"), connection(Array.from({ length: 12 }, (_, i) => `name:${"n".repeat(70)}${i}`))));
  });
  it("rejects connections of one thing, of thirteen, or of anything unknown", async () => {
    const connections = collection(alice(), "users/alice/connections");
    const two = ["word:faith", "word:hope"];
    for (const items of [["word:faith"], Array.from({ length: 13 }, (_, i) => `verse:bofm.alma.32.${i + 1}`), ["word:faith", "Alma 32:21"], ["word:faith", "word:Two Words"], ["word:faith", "name:"], ["word:faith", "link:https://example.com"], ["word:faith", 7], "word:faith"])
      await assertFails(addDoc(connections, connection(items)));
    await assertFails(addDoc(connections, connection(two, { shared: true })));
    await assertFails(addDoc(connections, connection(two, { createdAt: new Date(2020, 0, 1) })));
    await assertFails(addDoc(connections, connection(two, { text: 5 })));
  });
});
