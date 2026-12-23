/** Questions to begin with, and where to go next: each one the companion has the sources to answer. */
import type { AskScope, Sources } from "./askSources";

/** "chapter", "section" or "psalm". */
const partOf = (volume: string, book: string) => (volume === "dc" ? "section" : book === "ps" ? "psalm" : "chapter");

export function starters(scope: AskScope): string[] {
  if (scope.kind === "all") return ["Where is baptism compared to a burial?", "Where do we read about the tree of life?", "What do the scriptures say to someone who is grieving?"];
  if (scope.kind === "item") {
    if (scope.item.startsWith("word:")) return [`What did “${scope.heading}” mean in 1828?`, "How do the scriptures use this word?", "Which Hebrew and Greek words are behind it?"];
    if (scope.item.startsWith("root:")) return ["What does this word mean?", "How do the scriptures use it?"];
    return [`Who or what is ${scope.heading}?`, `What do the scriptures say about ${scope.heading}?`];
  }
  if (scope.verse) return ["What does this verse mean in its setting?", "Where else do the scriptures say something like this?", "What do the key words in this verse mean?"];
  const part = partOf(scope.volume, scope.book);
  return [`What is this ${part} about?`, `Which other scriptures does this ${part} connect with?`, `What do the key words in this ${part} mean?`, "Who is speaking here, and to whom?"];
}

/** Up to three ways on from an answer: a passage it was given, a word it can define, a name, then what hasn't been asked yet. */
export function nextQuestions(scope: AskScope, sources: Sources | undefined, asked: string[], cited: string[]): string[] {
  const here = scope.kind === "chapter" ? (scope.verse ? "this verse" : `this ${partOf(scope.volume, scope.book)}`) : null;
  const said = asked.join(" ").toLowerCase();
  const out: string[] = [];
  if (sources && here) {
    // Best of all a passage the answer leaned on; it can say more about how the two compare.
    const others = sources.groups.filter((g) => g.kind !== "here");
    const leaned = others.flatMap((g) => g.passages).find((p) => cited.includes(`verse:${p.ref}`)) ?? others.find((g) => g.kind === "close" || g.kind === "shared")?.passages[0];
    if (leaned && !said.includes(leaned.label.toLowerCase())) out.push(`How does ${here} compare with ${leaned.label}?`);
  }
  const word = sources?.facts.find((f) => f.kind === "word" && !said.includes(f.label.toLowerCase()));
  if (word && scope.kind !== "item") out.push(`What does “${word.label}” mean here?`);
  const name = sources?.facts.find((f) => f.kind === "name" && !said.includes(f.label.toLowerCase()) && f.item !== (scope.kind === "item" ? scope.item : ""));
  if (name) out.push(`Who is ${name.label}?`);
  for (const s of scope.kind === "all" ? [] : starters(scope)) if (!asked.includes(s)) out.push(s);
  return out.slice(0, 3);
}
