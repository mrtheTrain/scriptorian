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

In these hymns the scan cut across columns or skipped type, so whole lines are fragments. They need the
text keyed in from a clean copy, or hiding until then:

- lds-194 *Redeemer of Israel*: fixed, and stanza 4 split back out.
- gh-76 *Fully persuaded*, stanza 2.
- gh-81 *Yet there is room*, and the *Armor-bearer* hymn the scan ran into it (stanza 2 mixes lines of
  the two hymns; the rest is fixed).
- gh-106 *Sinners, turn*.
- gh-116 *Come, Thou Fount* and *Nearer, my God*. Stanza 1 has another hymn's half-lines mixed in.
- gh-139 *All my doubts*.
- gh-147 *The sands of time*.
- gh-153 *Call them in*.
- gh-166 *We're marching to Canaan*, the line `i>/i, who is there among us`.
- gh-370 *Sowing in the morning*, stanzas 4 and 5. These came from the neighboring hymn "Saints, arise".
- gh-375 *I am waiting for the morning*.
- gh-379 *Jesus is coming*.
- gh-384 *No works of law*. Also *When the Lord to Bethany comes*.
- gh-391 *Sound the alarm*, last stanza.
- gh-392 *Beautiful morning*.
- gh-409 *Saviour, visit Thy plantation*.

Also missing: LDS hymn 337 (its heading was lost; its text is probably inside hymn 336), and Gospel Hymns 168–282
(not in the scan).
