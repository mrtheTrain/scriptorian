# Scriptorian

A web app for diving deeper into the scriptures of The Church of Jesus Christ of
Latter-day Saints: the Old and New Testaments, Book of Mormon, Doctrine and Covenants,
and Pearl of Great Price.

React 19 + TypeScript + Vite + Tailwind v4, on Firebase (Hosting, Auth, Firestore).

Most of the work is in the data. The app is static files built by pipelines in this repo from public-domain
and openly licensed sources, and the hardest of them is a dictionary.

## The data problem: a dictionary that exists only as page scans

Tap a word in the reader and you get its definition from Webster's 1828 dictionary, the American English
closest to these texts' own. The dictionary is public domain, but the digital copies I found are unlicensed
or share-alike. So this one is rebuilt from page scans: nearly 2,000 images of dense three-column pages, with small
type, a barred C that OCR reads as an E, and rules between the columns that it reads as letters.

**Result:** 73,000 entries under 63,000 headwords, covering 99.3% of the word uses in the scriptures
(proper names aside).

### How it works

```mermaid
flowchart LR
  scan[Page scans] --> a[Archive's OCR]
  scan --> b[Our OCR, columns cut<br>along the printed rules]
  scan --> c[Gemini, worst pages only]
  a --> pick[Choose or merge<br>page by page]
  b --> pick
  c --> pick
  pick --> parse[Parse entries,<br>recover headwords]
  parse --> repair[Repair words]
  repair --> json[Static JSON]
  json --> measure[Count errors<br>on every build]
  scan --> test[Random sample,<br>checked by a person]
  json --> test
```

| Problem | Approach |
| --- | --- |
| No single OCR reading is good enough | Two independent readings of every page. The build takes the one with fewer unrecognized words, unless the other keeps clearly more entries apart. Each also serves as a second witness for the other's headwords. |
| A language model may write what it expects, not what is printed | Gemini reads only the worst pages (22 so far), and a vote decides which of its words to accept. It can settle a doubtful word but never add or drop one. |
| A misread headword hides a whole entry inside the one before it | A dictionary is alphabetical, so a damaged headword can only be a word that fits between its neighbors. `€LU MAX`, between *climate* and *climb*, is CLIMAX. |
| Automatic correction can damage good text | A word is changed only toward a far more common one that is a known misreading away. Words that recur are left alone, and so is a guess that is nearly a tie. |
| A hand fix can go stale when its source changes | Each fix names the text it expects. If that text is gone, the build stops. |

### How accurate is it?

Every build counts the words it doesn't recognize (1.2% now). That is quick, but it can't see a misreading that
makes another real word, or an entry that is missing. So there is also a
[test against the printed page](docs/dictionary-accuracy.md): a fixed random sample that I check by hand
beside the scans.

**Provisional figures**, with 62 of 200 paragraphs and 14 of 100 spots checked, for the build the sample was drawn from:

| | Rate | 95% range |
| --- | --- | --- |
| Words wrong, missing or extra | 4.1% (28 of 687) | 1.8% to 7.5% |
| Paragraphs with every word right | 76% (47 of 62) | 64% to 85% |
| Printed entries missing | 14% (2 of 14) | 4% to 40% |

The ranges are wide because the sample is still small.

### What the test found

The first paragraphs checked showed faults the automatic count could not see: whole entries were missing. They
weren't lost, though. Their headwords had been misread, so each entry had run into the one before it. Looking for
that pattern across the whole dictionary, instead of fixing the sampled entries, gave this:

| | Before | After |
| --- | --- | --- |
| Entries seen hidden inside another | about 1,080 | 207 |
| Paragraphs stored under two words | 656 | 425 |
| Entries with a lone "1.", which the book rarely prints | 12,473 | 124 |
| Unrecognized words | 1.3% | 1.2% |

CLIMAX, TRUTH, the noun BREAD and the main entry for the verb FALL came back this way. On the passages already checked,
the new build has 2.0% word errors. That flatters it, since those passages led to the fixes, so a fair figure needs a new sample.

**Still wrong:** [197 headwords](docs/dictionary-unresolved.md) the build can see but not name, Greek and Hebrew
type in the etymologies, and some real headwords the new rules lost or misspelled.

### Where to look

| | |
| --- | --- |
| [`scripts/ocr/`](scripts/ocr) | Column cutting, OCR and the vote (Python, Tesseract) |
| [`scripts/build-webster1828.mjs`](scripts/build-webster1828.mjs) | The build: parse, recover, repair, write |
| [`scripts/lib/webster-heads.mjs`](scripts/lib/webster-heads.mjs) | Damaged headwords and the choice between two readings |
| [`scripts/lib/ocr-repair.mjs`](scripts/lib/ocr-repair.mjs) | Word repair |
| [`scripts/accuracy/`](scripts/accuracy) | The sample, the side-by-side checking page and the scorer |

### The other pipelines

- **Search by meaning:** 41,995 verses embedded ahead of time by a small open model, which also runs in the
  browser on the reader's words. Nothing typed leaves the device.
- **Related verses and shared passages:** computed from rare words and repeated phrases.
- **Hebrew and Greek:** STEPBible's tagged texts (CC BY 4.0), matched to the King James verses.
- **Hymns:** two public-domain hymnals from OCR, with several copies voting on misread words, linked to the verses they quote.

Tests pin facts that must survive any tuning: that Isaiah and 2 Nephi share the most text, for example.

## Getting started

```sh
npm install
npm run data:fetch     # download the public-domain scripture text into data/raw/
npm run data:build     # write the app's static files to public/scriptures/
npm run dict:fetch     # download the OCR text of Webster's 1828 dictionary (public domain scan)
npm run dict:build     # parse it into public/dictionary/
npm run games:build    # check and build the words of Dictionary Dive into public/games/
npm run stats:build    # word clouds, word index, related verses into public/stats/
npm run dev
```

The app runs without Firebase configured: reading (and later search) work, sign-in and
personal study data are hidden. To turn those on:

1. Create a Firebase project (or reuse one), add a web app, enable **Google** sign-in
   and **Cloud Firestore**.
2. `cp .env.example .env.local` and fill in the web app's config.
3. `cp .firebaserc.example .firebaserc` and set the project id. Create a Hosting site
   named `scriptorian` (or change `hosting.site` in `firebase.json`).
4. `npm run deploy`

For local development against emulators: `npm run emulators` and set
`VITE_USE_EMULATORS=true` in `.env.local`.

## Roadmap

### 1. Read (in place)
- [x] Library → book → chapter reader, verse links (`/bofm/alma/32#v21`)
- [x] Remember last position (the verse you were reading), ← → to turn chapters
- [x] Read aloud (the browser's own voices), highlighting each verse and word as it is spoken
- [x] Offline reading (service worker), installable PWA

### 2. Search & cross-references
- [x] Search by meaning: describe a topic in your own words; an open model (MiniLM) on the device ranks every verse, offline
- [x] Type a reference in search ("Alma 32:21", "1 Ne 3:7", "D&C 76") to open it
- [x] Word and phrase search across all volumes, with a volume filter (word index; "quoted phrases" checked against the text)
- [x] Related verses for every verse, computed from shared distinctive words and phrases (finds Isaiah in 2 Nephi, the Sermon on the Mount in 3 Nephi)
- [x] Shared passages: long word-for-word quotations between books, as an arc diagram and side-by-side texts

### 3. Word & theme study
- [x] Webster's 1828 dictionary: tap any word in the reader; Webster's own scripture citations link back to the text
- [ ] Improve the 1828 text: the remaining OCR errors, and the [entries still missing](docs/dictionary-unresolved.md)
- [x] In this chapter: the names, questions, shared passages and mirrored wording of the chapter you're reading, and the words Webster defines by citing it
- [x] Word clouds for all the scriptures, each volume, book and chapter (most frequent or most distinctive)
- [x] Word cloud designer: themes, heart/circle shapes, lettering; download as PNG or SVG
- [x] Word pages: distribution by book, words found together, every verse (concordance)
- [x] Compare two books side by side (the words each uses far more than the other)
- [x] Book fingerprints, numbers, nature words, narrators, “thou shalt”, signature and favorite phrases, words the Bible never uses, a theme across a book
- [x] Word use over the course of a book (chapter by chapter); word web of companion words
- [x] People, places and peoples network, with family lines from the text
- [x] Book of Mormon timeline from the text's own dates
- [x] Names for Deity by book, every question asked, words found in only one book, theme profiles
- [x] Chiasmus candidates and a mirror map for any chapter
- [ ] Theme trails: follow a topic through the Standard Works (within one book: done)
- [x] Hebrew and Greek behind every Bible verse, and the root of a tapped word (STEPBible tagged texts and lexicons, CC BY)

### 4. Notes & study journal (Firestore, per user)
- [x] Highlights (colors) and notes on verses or passages, with tags
- [x] Saved connections: verses, words, Hebrew and Greek roots and names set side by side, with why they belong together
- [x] Your notebook: everything you've written, connected and highlighted, searchable; works offline and syncs later
- [x] Study map: chapters read and words looked up (private, can be paused or cleared)
- [x] Study plans: a volume or book over N days, with progress and a streak (no push reminders)
- [ ] Study journal
- [x] Export your data (Settings → Download my data, one JSON file)

### 4b. More insights
- [x] Conversations: who speaks most, and who speaks to whom
- [x] Every insight exports (image and/or spreadsheet) and links to related insights

### 4c. Learn by playing (`/play`, signed in or not, no scores or streaks)
- [x] Memorize: a verse or passage whose words fade step by step, said back or typed by first letters, then reviewed after 1, 3, 7, 14, 30, 60 and 120 days
- [x] Dictionary Dive: 241 old words in their verses, each with four meanings in Webster's own words
- [ ] Have a person check every Dictionary Dive word against its verse
- [x] A clean-up game for the dictionary's unread headwords, beside the page scans (`npm run headwords`, on the owner's computer only)
- [ ] Read the 290 unread headwords with it, then rebuild the dictionary

### 5. AI study companion
- [x] Ask questions about a chapter or verse; answers grounded in and citing the scripture text, quotations checked against it
- [x] "Find related passages" by meaning, not just words (embeddings): Similar meaning in the verse panel, and Ask reads verses close to the question in meaning
- [x] Answers draw on Webster 1828, the Hebrew and Greek, names and passages named in the question, not only verses
- [x] Follow-up questions, asking about a word, root, name or all the scriptures (`/ask`), and gathering an answer's citations into a connection
- [x] Gemini through Firebase AI Logic (free tier) with App Check; no API key in the client
- [ ] Optional "use your own Gemini key" setting for heavy use

### 6. Future: General Conference
- [ ] Bring General Conference talks into the data (talks, speakers, dates), checking the Church's
  terms of use first: unlike the scripture text, talks are copyrighted
- [ ] Link talks to the verses they cite, both ways: from a verse, the talks that quote it; from a
  talk, its scripture references in the reader
- [ ] Conference in the insights: most-cited verses by decade, speakers' favorite passages, themes
  over time

## Content & copyright
The verse text comes from [bcbooks/scriptures-json](https://github.com/bcbooks/scriptures-json)
(public domain). The Church's own study helps (footnotes, chapter summaries, Topical
Guide, Bible Dictionary, Guide to the Scriptures) are copyrighted by Intellectual
Reserve, Inc., so Scriptorian does not copy them. Cross-references and study aids are
built independently.

Webster's *An American Dictionary of the English Language* (1828) is public domain. Scriptorian's
copy is built from the
[University of California's scan](https://archive.org/details/americandictiona01websrich) of the
original two volumes, so some recognition errors remain.
