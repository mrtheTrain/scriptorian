# Scriptorian

A web app for diving deeper into the scriptures of The Church of Jesus Christ of
Latter-day Saints: the Old and New Testaments, Book of Mormon, Doctrine and Covenants,
and Pearl of Great Price.

React 19 + TypeScript + Vite + Tailwind v4, on Firebase (Hosting, Auth, Firestore).

## Getting started

```sh
npm install
npm run data:fetch     # download the public-domain scripture text into data/raw/
npm run data:build     # write the app's static files to public/scriptures/
npm run dict:fetch     # download the OCR text of Webster's 1828 dictionary (public domain scan)
npm run dict:build     # parse it into public/dictionary/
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
- [ ] Offline reading (service worker), installable PWA

### 2. Search & cross-references
- [x] Search by meaning: describe a topic in your own words; an open model (MiniLM) on the device ranks every verse, offline
- [x] Word and phrase search across all volumes, with a volume filter (word index; "quoted phrases" checked against the text)
- [x] Related verses for every verse, computed from shared distinctive words and phrases (finds Isaiah in 2 Nephi, the Sermon on the Mount in 3 Nephi)
- [x] Shared passages: long word-for-word quotations between books, as an arc diagram and side-by-side texts

### 3. Word & theme study
- [x] Webster's 1828 dictionary: tap any word in the reader; Webster's own scripture citations link back to the text
- [ ] Improve the 1828 text: the remaining OCR errors, and entries lost in the scan (e.g. *truth*, *woman*, *thing*)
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
- [ ] Theme trails: follow a topic through the Standard Works
- [x] Hebrew and Greek behind every Bible verse, and the root of a tapped word (STEPBible tagged texts and lexicons, CC BY)

### 4. Notes & study journal (Firestore, per user)
- [ ] Highlights (colors) and notes on verses or passages, with tags
- [x] Study map: chapters read and words looked up (private, can be paused or cleared)
- [x] Study plans: a volume or book over N days, with progress and a streak (no push reminders)
- [ ] Study journal
- [x] Export your data (Settings → Download my data, one JSON file)

### 4b. More insights
- [x] Conversations: who speaks most, and who speaks to whom
- [x] Every insight exports (image and/or spreadsheet) and links to related insights

### 5. AI study companion
- [x] Ask questions about a chapter or verse; answers grounded in and citing the scripture text, quotations checked against it
- [x] "Find related passages" by meaning, not just words (embeddings): Similar meaning in the verse panel, and Ask reads verses close to the question in meaning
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
copy is parsed from the OCR text of the
[University of California's scan](https://archive.org/details/americandictiona01websrich) of the
original two volumes, so some recognition errors remain.
