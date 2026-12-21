// Reads a build of the dictionary, from the working copy or from a commit.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = "public/dictionary";
const isShard = (f) => f.endsWith(".json") && !f.endsWith("forms.json");
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });

/** Map of key → entries, in alphabetical order. `ref` is a commit, or "" for the files as they are now. */
export function readDictionary(ref = "") {
  const texts = ref
    ? git("ls-tree", "--name-only", ref, `${DIR}/`).split(/\r?\n/).filter(isShard).map((f) => git("show", `${ref}:${f}`))
    : readdirSync(DIR).filter(isShard).map((f) => readFileSync(join(DIR, f), "utf8"));
  const all = texts.flatMap((t) => Object.entries(JSON.parse(t)));
  return new Map(all.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

export const commit = (ref) => git("rev-parse", "--short", ref).trim();
