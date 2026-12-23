// The headword game, on this computer only: npm run headwords [-- --port 4182]
// Shows each headword of Webster's 1828 dictionary that the build couldn't read on its page scan, and keeps what the
// owner reads there in data/headwords/answers.json, one answer at a time. `npm run dict:build` puts them in.
import { parseArgs } from "node:util";
import { servePage } from "../lib/scan-page.mjs";
import { ANSWERS, LIST, openAnswers, readJson } from "./lib.mjs";

const { values: o } = parseArgs({ options: { port: { type: "string", default: "4182" }, answers: { type: "string", default: ANSWERS } } });
const items = readJson(LIST, null);
if (!items) throw new Error(`${LIST} is missing: run npm run headwords:find first`);
const { answers, save } = openAnswers(items, o.answers);

servePage({
  port: o.port, page: new URL("./page.html", import.meta.url), data: () => ({ items, answers }), path: "/answer", save,
  ready: (url) => console.log(`Read the lost headwords: ${url}  (answers saved to ${o.answers})`),
});
