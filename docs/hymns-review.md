# Hymn typos that need a decision

The typo pass (December 2026) fixed what was plain from the meter, the rhyme, the scripture quoted, or the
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
| lds-105 On the mountain's top appearing | Here their boasted triumphs **oma**. | ? (rhymes with the stanza) |
| lds-117 Up, arouse thee, O beautiful Zion | They are **cect dn** that linger behind. | ? |
| lds-120 How great the joy | How great the joy, that **Pa** day | "that glorious day"? (also the title) |
| lds-125 Except the Lord conduct the plan | But if our works in Thee are wrought, **es en** shall be blest indeed. | "They then shall be blest indeed"? |
| lds-125 | The **heey** light divine. | "heav'nly"? |
| lds-132 The night is wearing fast away | Be **As** living lustre **ears**: | ? |
| lds-146 Gently raise the sacred strain | Happy type of **ddifies** to come | "things"? |
| lds-192 Come, O Thou King of kings | From all the ransomed **merine**: | ? |
| lds-199 What glorious scenes mine eyes behold | descend, **eh** all the glorious, **nae** throng | "With all the glorious, shining throng"? |
| lds-219 How often in sweet meditation | His **alk** (a line of its own) | ? |
| lds-224 Adieu to the city | The **eae** the highway of Zion **Bes** | ? |
| lds-247 There's a feast of fat things | there cometh **tomorpies** | "tomorrow"? |
| lds-247 | To Jews and to Gentiles, in **ee** and highlands | "lowlands"? |
| lds-247 | Go, **sete** the willing, and **ria** them together | "seek … bring"? |
| lds-272 How fleet the precious moments roll | While **Bie** and heaven show forth their | "earth"? |
| lds-277 'Mid scenes of confusion | **Oe jie** that unite all the children of | "The ties" / "Sweet bonds"? |
| lds-293 The time is far spent | Shrink **net** from your **atte** however unpleasant | "not … duty"? |
| lds-293 | Go, brethren be **Tat** the promise is sure. | ? |
| lds-293 | the hairs of your **hese** are all numbered | "head"? |
| lds-304 Prayer is the soul's sincere desire | While with the Father and the **ies** | "Son"? |
| lds-305 Ye Elders of Israel | on land or the **we BRA** | "sea"? |
| lds-306 The Shepherds have lifted | **oe** now remaineth; Though **oe** persecuted; **‘i cha** will remember; To **aio** on the mountains | ? |
| lds-308 Cheer, Saints, cheer | **pene a** away to yonder gushing **founWhere** … ; Cheer, Saints, **hese**: etc. do FO Balt | ? (a turnover garbled) |
| lds-314 Great Spirit, listen to the red man's wail | wail! **Lw** woe, (also the title) | ? |
| lds-317 O ye mountains high | to your bosom to **fla**; as the **Foe ets** foretold | "fly"? "prophets"? |
| lds-322 Deseret, Deseret | a land that for **fiche** has lain as a waste | "ages"? |
| lds-335 How great the wisdom and the love | led the **ik** | "way"? |
| lds-342 How swift the months have passed away | We've **re taa** and trust | ? |
| lds-346 O Lord, preserve Thy chosen seed | Jesus is sovereign' **eine**. | ? |
| lds-358 The day of redemption | "But a rest for **ins** Saints yet **reins eth**, a / … our own **moun-- fain** home, **lieth**.'? | "for the Saints yet remaineth … our own mountain home"? |
| lds-362 Take courage, Saints (title reads "Take pongee") | Take **pongee**. Saints, and faint not by the | "courage"? |
| lds-367 (title is a junk line) | When Thyself Thou **gay st an nee**; the **puiaities** of our Lord | ? |
| lds-40 Come, let us anew | O **tas** each in the day; I have fought my way **fhroneae** | "may each"? "through"? |
| lds-5 Great is the Lord | righteousness are **arent** | ? |
| lds-66 (title is a junk line) | Nor **ait** to save. | "aid"? |
| lds-83 Come hither, all ye weary souls | Thine easy yoke we'l **ee** | "bear"? |
| lds-96 With joy we own Thy servants | Great Shepherd of the **anvey** | "flock"? |
| gh-2 'Tis the promise of God | **1- to give** (a line of its own) | ? |
| gh-109 Salvation! O the joyful sound | **Mk** all the armies of the sky | "And"? |
| gh-120 Hark! the voice of Jesus crying | You have led with trembling **faandJjJ** | "hand"? |
| gh-126 Saviour, like a shepherd lead us | **lifer wiR** early turn to Thee.: i Early let us seek | "Let us early turn to Thee"? |
| gh-137 | **'IshaL** (a line of its own) | ? |
| gh-140 "Man of sorrows," what a name | **Ul** His ransomed home to bring, i **Cai** then anew | ? |
| gh-145 To the work! | **Hon is freer'**; exalted **sha**; ransom'd **V Sa vation is free I"** | "Salvation is free!"? |
| gh-334 'Tis the blessed hour of prayer | **JL** our hearts lowly bend | "Let"? |
| gh-361 They're gathering homeward | the home of the **undented** | "undefiled"? |
| gh-377 When the King in His beauty | "• **it** they welcomed Him not | "But"? |
| gh-79 Sowing the seed | **Mt&okl** look look and live! | ? |
| gh-83 Pull for the shore | Drear was the voyage, sailor, now almost o'er (a guess, check) | |
| gh-97 When He cometh | **it jfi** O work in My vineyard," **there^a** | ? |
| gh-407 Master, the tempest is raging | And with joy I shall **makl** harbor | "make the blest harbor"? |
| gh-416 Our Lord is now rejected | "And by **thvfeiv** enthroned! | ? |

## Authors to confirm

- lds-222, lds-229, lds-257 and lds-275 end with a garbled line (`PoP “bro`, `PUP rae`, `Ss POP orTra`,
  `Py POP rail:`) that looks like "P. P. Pratt". Likewise lds-167 (`PALA ree:`), lds-163 (`Lis:`),
  lds-58 (`Desicd et Pralt.`) and lds-356 (`B. Wells`). They are left as text.

## Damaged beyond word fixes

In these hymns the scan cut across columns or skipped type, so whole lines are fragments. They need the
text keyed in from a clean copy, or hiding until then:

- lds-194 *Redeemer of Israel*: fixed, and stanza 4 split back out.
- lds-282 *Praise to the man*, stanzas 3 and 5 (`fate whe earth lauds`, `Earth eo`, `Wake Hil`).
- lds-283 *Come to me* (`the Aen is perfect`, `the life is oa with God`, `isisadedi`).
- gh-76 *Fully persuaded*, stanza 2.
- gh-81 *Yet there is room*, and the *Armor-bearer* hymn the scan ran into it.
- gh-105 *From every stormy wind*.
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
