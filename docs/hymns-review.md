# Hymn typos that need a decision

The second pass (December 2026) took each remaining garbled word from the other scanned copies of the same
hymnal, where they agree. Those fixes are in the `SECOND_PASS` block of `hymn-fixes.mjs`, and the rows they
settled are gone from the table below.

The first typo pass (December 2026) fixed what was plain from the meter, the rhyme, the scripture quoted, or the
same hymn in other hymnals. These general fixes run in `scripts/build-hymns.mjs`:

- OCR specks at line ends.
- Stanza numbers left inside stanzas.
- Repeat signs (`:\\`).
- Look-alike letters (`hoiv` → how, `stiU` → still).
- Words run together (`livingwater`).
- Tune-reference lines.
- I'll / I'm misread as `Til` / `Fm`.

Hand fixes are in `scripts/lib/hymn-fixes.mjs`. Together they cut unrecognized words from 1.43% to 1.02%.

The items below are left as the scan has them, because a guess could put words in a hymn's mouth. For
each, check the printed page (Internet Archive, the copy named in `scripts/lib/hymnals.mjs`). Then add a
fix to `hymn-fixes.mjs` and run `npm run hymns:build`, or tell Claude the reading. A **suggested**
reading is only a likely one.

## Single words or phrases

| Hymn | Line as it stands | Suggested |
|---|---|---|
| lds-120 How great the joy | How great the joy, that **Pa** day | "that glorious day"? (also the title) |
| lds-132 The night is wearing fast away | Be **As** living lustre **ears**: | ? |
| lds-272 How fleet the precious moments roll | While **Bie** and heaven show forth their | "earth"? |
| lds-293 | Go, brethren be **Tat** the promise is sure. | ? |
| lds-314 Great Spirit, listen to the red man's wail | wail! **Lw** woe, (also the title) | ? |
| lds-322 Deseret, Deseret | a land that for **fiche** has lain as a waste | "ages"? |
| lds-342 How swift the months have passed away | We've **re taa** and trust | ? |
| gh-140 "Man of sorrows," what a name | **Ul** His ransomed home to bring, i **Cai** then anew | ? |
| gh-361 They're gathering homeward | the home of the **undented** | "undefiled"? |
| gh-377 When the King in His beauty | "• **it** they welcomed Him not | "But"? |
| gh-83 Pull for the shore | Drear was the voyage, sailor, now almost o'er (a guess, check) | |
| gh-97 When He cometh | **it jfi** O work in My vineyard," **there^a** | ? |

## Authors to confirm

- lds-222, lds-229, lds-257 and lds-167 ended with a garbled line (`PoP “bro`, `PUP rae`, `Ss POP orTra`,
  `PALA ree:`) that looks like "P. P. Pratt". The lines are dropped; the author stays blank until checked.
  lds-275 (`Py POP rail:`) and lds-163 (`Lis:`) are still left as text. lds-58 is now P. P. Pratt (the
  book's index), and lds-356 H. B. Wells (its own author line).

## Damaged beyond word fixes

The rebuild (December 2026) retyped the Gospel Hymns whose columns the scan cut across from the cleanest copy
(`gospelhymnsconso00harr`), checked against the others. These are in the `REBUILT` block of `hymn-fixes.mjs`:
gh-76, 79, 81, 97, 106, 116, 139, 147, 153, 160, 166, 370, 375, 377, 379, 384, 391, 392 and 409. The same pass
gave 22 hymns back their own numbers. The scan had lost those numbers, so each was read as more stanzas of the
hymn before it: gh-15, 25, 80, 82, 92, 98, 117, 118, 128, 133, 155, 161, 162, 306, 324, 345, 358, 366, 371,
385 and 410. The hymnal's own index agrees where it names them (15 *Gate ajar*, 25 *Revive us again*, 358
*going home*, 385 *Bethany*). lds-194 *Redeemer of Israel* was fixed earlier, with stanza 4 split back out.

Still open:

- gh-44 to gh-47 are tangled: gh-45 *Near the Cross* ends with half of *Mighty to save*, and gh-46 holds its
  last stanza and then *Not now, my child* (hymn 47). They need the pages read side by side.
- gh-24 *Rejoice and be glad*, stanza 6 ends "on His throne in the". The last word is lost in every scan.
- gh-384 *No works of law*: stanza 4 is unreadable in every scan, so it is left out.
- gh-155 *Where are the reapers*: both scans end the first line at "garner". "in" is added from the refrain's
  "garner in", for the rhyme with "sin". Check the page.

Also missing: LDS hymn 337 (its heading was lost; its text is probably inside hymn 336). Gospel Hymns 168–282
are not in the scan. Ten more numbers aren't in our copy at all and weren't found inside a neighbor: 34, 39,
51, 96, 104, 122, 163, 374, 393 and 394. The clean scan has most of them, so they could be keyed in.
