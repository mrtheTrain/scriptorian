// Hand corrections to the hymn texts, applied by scripts/build-hymns.mjs after the votes, the OCR repair
// and the general mending. Each restores what the printed hymnal says where the scan garbled it and the
// reading is plain from the meter, the rhyme, the scripture quoted or the same hymn in other hymnals.
// Unsure readings are not guessed here: they are listed in docs/hymns-review.md for the owner to decide.
//
// { "<book>-<n>": { r: [[from, to], ...], a?: author } }
//   from must occur once (or, starting with "=", be one whole line) in the hymn (lines joined by "\n", stanzas by "\n\n"); to === null drops the
//   whole line containing from; a sets the author ("" clears one that is junk). The build warns about any
//   fix that no longer applies.

/** @type {Record<string, { r?: [string, string | null][], a?: string }>} */
export const HYMN_FIXES = {
  // ---- Sacred Hymns and Spiritual Songs (1912) ----
  "lds-7": { r: [["And glory teo.", "And glory too."]] },
  "lds-3": { r: [["cov ring", "cov’ring"]] },
  "lds-4": { r: [["a kingdom gTOWS.", "a kingdom grows."]] },
  "lds-23": { r: [["rsalmody No.", null]] },
  "lds-28": { r: [["Be it my. only wisdom", "Be it my only wisdom"]] },
  "lds-30": { r: [["spirit wor!d", "spirit world"]] },
  "lds-32": { r: [["‘*Lo here", "‘Lo here"]] },
  "lds-38": { r: [["harmonious name li charms", "harmonious name, It charms"]] },
  "lds-39": { r: [["WV esley’s Collection.", null]], a: "Wesley's Collection" },
  "lds-56": { r: [["He counts their naaberes calls their names;", "He counts their numbers, calls their names;"]] },
  "lds-58": { r: [["Tune: ‘‘STAR-SPANGLED BANNER.", null], ["we \"joyfully hail", "we joyfully hail"]] },
  "lds-64": { r: [["For this lét men", "For this let men"]] },
  "lds-69": { r: [["heaven. oss 2 BO:", "heaven."]] },
  "lds-71": { r: [["With immortality. eas peti ae ‘Nig sive 8 tye", "With immortality."], ["rest of heaven. aeodet i.", "rest of heaven."]] },
  "lds-74": { r: [["my Savior? § praise", "my Savior’s praise"]] },
  "lds-78": { r: [["Be ee ral os", null]] },
  "lds-82": { r: [["Williams. ae oo '", null]], a: "Williams" },
  "lds-85": { r: [["=He can create; He can destroy", "He can create; He can destroy."], ["without our ai4,", "without our aid,"]] },
  "lds-86": { r: [["EK. L. Sloan.", null], ["Be Ns en;", null]], a: "E. L. Sloan" },
  "lds-87": { r: [["be o erthrown.", "be o’erthrown."]] },
  "lds-88": { r: [["Ra ss", null], ["Come, yé faithful", "Come, ye faithful"], ["Take the\\crown", "Take the crown"]] },
  "lds-94": { r: [["from darknesssprung,", "from darkness sprung,"]] },
  "lds-95": { r: [["al Once more we come", "Once more we come"]] },
  "lds-96": { r: [["With j joy we own", "With joy we own"]] },
  "lds-105": { r: [["the mountain’stop appearing", "the mountain’s top appearing"]] },
  "lds-106": { r: [["Oo Then let us", "Then let us"]] },
  "lds-109": { r: [["their pomp’ and power a faa thoughts all vanish in an hour.", "their pomp and power,\nAnd thoughts all vanish in an hour."]] },
  "lds-115": { r: [["al How sweet communion", "How sweet communion"]] },
  "lds-117": { r: [["You've foes too ’ercome", "You've foes to o’ercome"], ["If 30 base", "If so base"]] },
  "lds-119": { r: [["to swerve. shia:", "to swerve."], ["Ae el aia", null]] },
  "lds-120": { r: [["OM ON", null]] },
  "lds-122": { r: [["my slumb ring minstrel", "my slumb’ring minstrel"]] },
  "lds-123": { r: [["6 ~—s‘In Deseret", "In Deseret"]] },
  "lds-124": { r: [["‘*Come, all ye faithful. reign with me.’’", "‘Come, all ye faithful, reign with me.’"]] },
  "lds-128": { r: [["warning creed. oy ow,’’ is the word", "warning creed.\n‘Now,’ is the word"], ["Now,’’ is the voice that nature breathes", "‘Now,’ is the voice that nature breathes"]] },
  "lds-132": { r: [["A The night is wearing", "The night is wearing"]] },
  "lds-133": { r: [["thrones of p»uwer", "thrones of power"], ["Pai is 8's ed etae Hee", null]] },
  "lds-134": { r: [["VW esley’s Collection.", null]], a: "Wesley's Collection" },
  "lds-135": { r: [["from above. a Paseinranl s Sh", "from above."]] },
  "lds-137": { r: [["Da ee ae ee Lt nl IY Og SO ae Siesneaoe", null]] },
  "lds-141": {
    r: [
      ["written on His hands. piiihiae Gaaretaesniani aio", "written on His hands."],
      ["With confidence\nAnd *‘Father, Abba, Father,’”’ ury. now draw nigh,", "With confidence I now draw nigh,\nAnd ‘Father, Abba, Father,’ cry."],
      ["They strongly plead forms;", "They strongly plead for me;"],
      ["forgive!’’ they cry,", "forgive!’ they cry,"],
      ["sinner die!’’", "sinner die!’"],
    ],
  },
  "lds-144": { r: [["sansa el apa", null], ["See Be eee ne a ee ee ae", null]] },
  "lds-146": { r: [["our gifts around ie", "our gifts around"]] },
  "lds-149": { r: [["Sava Ss", null]] },
  "lds-151": { r: [["forth till 4 tomorrow;", "forth till tomorrow;"]] },
  "lds-155": { r: [["Kelly. a al a han tj la i", null]], a: "Kelly" },
  "lds-157": { r: [["AY it aa ri", null]] },
  "lds-159": { r: [["a fadesess crown.", "a fadeless crown."]] },
  "lds-164": { r: [["PP. Prat", null]], a: "P. P. Pratt" },
  "lds-166": { r: [["and listen to wf your Shepherd", "and listen to your Shepherd"], ["to waitZthe resurrection", "to wait the resurrection"]] },
  "lds-171": { r: [["A mighty conqu’ ror", "A mighty conqu’ror"], ["PPS Prat:", null]], a: "P. P. Pratt" },
  "lds-172": {
    r: [
      ["evening cold. a Paes! 2 ae", "evening cold."],
      ["die away. a Yet these", "die away. Yet these"],
      ["from the tomb, i With lustre", "from the tomb, With lustre"],
      ["Lira wlnade ne enermane ee Ee", null],
    ],
  },
  "lds-176": { r: [["four winds of 3 heaven;", "four winds of heaven;"]] },
  "lds-178": { r: [["EEN LEBEN ta", null]] },
  "lds-182": { r: [["the garden of Eden, fhome.\nAnd Jesus will say to all Israel, Come", "the garden of Eden,\nAnd Jesus will say to all Israel, “Come home.”"]] },
  "lds-184": { r: [["Per rr.", null]] },
  "lds-185": { r: [["WE adel", null]] },
  "lds-186": { r: [["aS ae aa. Oe", null]] },
  "lds-194": { r: [["be free. de As children of iin:", "be free.\n\nAs children of Zion,"], ["For the kingdom i iS ours;", "For the kingdom is ours;"]] },
  "lds-195": { r: [["the cov nants He", "the cov’nants He"]] },
  "lds-197": { r: [["build Jerusalem.2", "build Jerusalem."]] },
  "lds-201": { r: [["the wond ring eyes.", "the wond’ring eyes."]] },
  "lds-203": { r: [["W atis.", null]], a: "Watts" },
  "lds-217": { r: [["OD Farewell, farewell", "Farewell, farewell"]] },
  "lds-219": { r: [["That diey have made", "That they have made"]] },
  "lds-228": { r: [["But still 1’ remember", "But still I’ll remember"]] },
  "lds-235": { r: [["EHarth, with her", "Earth, with her"]] },
  "lds-258": { r: [["al Ye wondering nations", "Ye wondering nations"], ["NPR SO ae Maar i ink la ee", null]] },
  "lds-267": { r: [["PsP.ePratt.", null]], a: "P. P. Pratt" },
  "lds-269": { r: [["down together ee", "down together"], ["PS POsPran:", null]], a: "P. P. Pratt" },
  "lds-272": { r: [["Seg dh ae la", null]] },
  "lds-273": { r: [["Poh Prot:", null]], a: "P. P. Pratt" },
  "lds-275": { r: [["Oo How long, O Lord", "How long, O Lord"]] },
  "lds-276": { r: [["new year. SAR ag of", "new year."]] },
  "lds-288": { r: [["Ho. ho, for the Temple’s", "Ho, ho, for the Temple’s"]] },
  "lds-289": { r: [["sanctified hill, oe yes on", "sanctified hill, yes, on"]] },
  "lds-290": { r: [["The Seer. the Seer, Joseph", "The Seer, the Seer, Joseph"]] },
  "lds-295": { r: [["be blest. vee i, drat.", "be blest."]] },
  "lds-303": { r: [["4 °Tis well", "’Tis well"]] },
  "lds-304": { r: [["can try; Lanna oem", "can try;"]] },
  "lds-305": { r: [["‘*Zion is free!”’", "‘Zion is free!’"]] },
  "lds-308": { r: [["“ong, long in Babel", "“Long, long in Babel"]] },
  "lds-310": { r: [["TH serve the Lord while I am young,.", "I’ll serve the Lord while I am young,"], ["Hliza fh. Snow.", null]], a: "Eliza R. Snow" },
  "lds-314": { r: [["1l “‘Farewell!", "“‘Farewell!"]] },
  "lds-315": { r: [["revoke. a 7All glory", "revoke. All glory"], ["Who sénds His", "Who sends His"]] },
  "lds-317": { r: [["with thee. es ae:", "with thee."]] },
  "lds-338": { r: [["Come. follow me,’’ the Savior said", "“Come, follow me,” the Savior said"], ["Rete De Se", null]] },
  "lds-339": { r: [["firmness and enfulded", "firmness and enfolded"]] },
  "lds-342": { r: [["The hall>lujas of", "The hallelujahs of"]] },
  "lds-346": { r: [["O Lord. preserve Thy chosen", "O Lord, preserve Thy chosen"]] },
  "lds-347": { r: [["HH. W. Naisbitt", null]], a: "H. W. Naisbitt" },
  "lds-356": { r: [["‘*Nevermore to part again!” o Oh,", "‘Nevermore to part again!” Oh,"]] },
  "lds-358": { r: [["Omnipotentreigneth", "Omnipotent reigneth"], ["The day of redemption. so near is at bands", "The day of redemption, so near, is at hand"], ["Ras oh Ss me", null]] },
  "lds-360": { r: [["App ae eee be", null]] },
  "lds-363": { r: [["Uphold the right. though fierce", "Uphold the right, though fierce"]] },
  "lds-366": { r: [["CE TD SURES LONE Ot eee ee Pe ae area", null]] },
  "lds-374": { r: [["go x PRL Ae ep Sera so", "go!"]] },
  "lds-375": { r: [["Let me hide anysetFs in Thee,", "Let me hide myself in Thee,"]] },
  "lds-378": { r: [["QO make me Thine", "O make me Thine"]] },
  "lds-380": { r: [["Harth has no sorrow", "Earth has no sorrow"], ["tenderly say-Earth has no sorrow that heav’n cannot cure.", "tenderly saying,\nEarth has no sorrow that heav’n cannot cure."], ["see water flow-Forth from", "see water flowing\nForth from"], ["but heav n can remove", "but heav’n can remove"]] },
  "lds-383": { r: [["=BANNER.", null], ["What so ‘proudly we hailed", "What so proudly we hailed"], ["last gleaming, bigs came", "last gleaming,"], ["Ontheshore, dimly", "On the shore, dimly"], ["Tis the star- spangled banner", "’Tis the star-spangled banner"], ["brave.\nAnd where is that band", "brave.\n\nAnd where is that band"], ["should leave us more?", "should leave us no more?"], ["their foul; footsteps’ pollution,", "their foul footsteps’ pollution."], ["And the an spangled banner in nD doth wave", "And the star-spangled banner in triumph doth wave"], ["\nOh, thus be it ever", "\n\nOh, thus be it ever"], ["the war's: desolation;", "the war’s desolation!"], ["with viet’ry and peace", "with vict’ry and peace"], ["‘‘In God is our trust!", "‘In God is our trust!’"], ["the free amd the han. of the brave..", "the free and the home of the brave."]] },
  "lds-384": { r: [["virtue -landered", "virtue slandered"], ["Fajl upon the cuwering foe.", "Fall upon the cowering foe."], ["Immanuel,earthward", "Immanuel, earthward"]] },

  // ---- Gospel Hymns Consolidated (1884) ----
  "gh-8": { r: [["there's refuge uiglu", "there's refuge nigh"], ["has panned &y.", "has passed by."]] },
  "gh-10": { r: [["over vale and riffle", "over vale and hill"], ["\"Whosoever will,'* 'tis", "\"Whosoever will,\" 'tis"]] },
  "gh-12": { r: [["'Who is this!Nazarene?,,Pharisees say;", "'Who is this Nazarene?' Pharisees say;"]] },
  "gh-13": { r: [["know there 11 be", "know there'll be"]] },
  "gh-16": { r: [["K ow are we free", "Now are we free"]] },
  "gh-18": { r: [["XL Care for the dying", "Care for the dying"]] },
  "gh-26": { r: [["Help metfhe cross", "Help me the cross"]] },
  "gh-41": { r: [["Light hasdawrid upon me", "Light has dawned upon me"]] },
  "gh-44": { r: [["TIT\" IT H harps and with viols, there", "With harps and with viols, there"]] },
  "gh-45": { r: [["nails in Huf hand.", "nails in His hand."], ["Sing ofjlis mighty", "Sing of His mighty"]] },
  "gh-46": { r: [["OH. bliss of the purified", "Oh, bliss of the purified"], ["I jg OT now, my child, — a little more i ll rough tossing,", "\"Not now, my child,\" — a little more rough tossing,"], ["yet a little A> while?", "yet a little while?"]] },
  "gh-48": { r: [["C Aviottr, more than life to me", "Saviour, more than life to me"]] },
  "gh-50": { r: [["follower I woittd be", "follower I would be"]] },
  "gh-56": { r: [["'■'Sweetest note", "Sweetest note"]] },
  "gh-61": { r: [["Is ow droop", "Now droop"]] },
  "gh-64": { r: [["the sin f ul and fair", "the sinful and fair"]] },
  "gh-65": { r: [["our Father's merFrom His", "our Father's mercy\nFrom His"]] },
  "gh-66": { r: [["be thine Vr", "be thine?"]] },
  "gh-67": { r: [["Time— Rathbun. 8s&7s. EcyC.", null]] },
  "gh-69": { r: [["Till He come /\"—Oh", "\"Till He come!\"—Oh"], ["golden light be see;", "golden light be seen;"]] },
  "gh-70": { r: [["Ortonville. CM. KeyBb.", null]] },
  "gh-71": { r: [["IX In a believer's ear;", "In a believer's ear;"]] },
  "gh-75": { r: [["it A LMOST persuaded\" now to be A lieve;", "\"Almost persuaded\" now to believe;"]] },
  "gh-77": { r: [["To'Him whose truth", "To Him whose truth"]] },
  "gh-78": { r: [["\"1NE offer of salvation,", "One offer of salvation,"], ["known,- TiqJesus Christ the First a nd Last,", "known,\nTis Jesus Christ the First and Last,"]] },
  "gh-79": { r: [["SOWING- the seed by", "Sowing the seed by"], ["eternity, uret ah, sure will", "eternity, Sure, ah, sure will"], ["come, ia!adly to gather", "come, Gladly to gather"], ["shed it, thoumayest at once", "shed it, thou mayest at once"]] },
  "gh-81": { r: [["Ye T there is room the Lamb's", "Yet there is room! the Lamb's"], ["Tet there is room", "Yet there is room"]] },
  "gh-83": {
    r: [
      ["sailor, now almesfe", "sailor, now almost o'er,"],
      ["sailor, pull fe? the shore.", "sailor, pull for the shore."],
      ["pull for tM shore!", "pull for the shore!"],
      ["fiercer £h gale", "fiercer the gale"],
      ["though loud$- ly they roar", "though loudly they roar"],
      ["sailor, sing eve. more;", "sailor, sing evermore;"],
      ["bend U the oar,- Safe in the life-boat, sailor, cling to m no more!", "bend to the oar,\nSafe in the life-boat, sailor, cling to self no more!"],
      ["\"bright and morning stan and pull", "\"bright and morning star,\" and pull"],
    ],
  },
  "gh-91": { r: [["Lo&e all their guilty. stains.", "Lose all their guilty stains."], ["That fountain mliis day;", "That fountain in his day;"], ["JEei since by faith", "E'er since by faith"]] },
  "gh-95": { r: [["to be gracious,Oturnnotaway,", "to be gracious, O turn not away,"]] },
  "gh-103": { r: [["SVnen His salvation reigns within, nd grace", "When His salvation reigns within, And grace"]] },
  "gh-105": { r: [["'tune— Benevento. 7s. 8 lines. Key F.", null]] },
  "gh-109": { r: [["=Th. spacious earth around,", "The spacious earth around,"], ["S&rYstion! O Thou", "Salvation! O Thou"]] },
  "gh-110": { r: [["fOY to the world", "Joy to the world"], ["the nations proA^e", "the nations prove"]] },
  "gh-111": { r: [["A Las and did", "Alas! and did"]] },
  "gh-113": { r: [["Xj\"OT all the blood", "Not all the blood"]] },
  "gh-115": { r: [["the Lamb, llii i; nd shall I fear", "the Lamb?\nAnd shall I fear"]] },
  "gh-116": { r: [["Bethany. 6s St", null], ["NEARER, my God, to l%ee,", "Nearer, my God, to Thee,"], ["it be ft cross", "it be a cross"]] },
  "gh-119": { r: [["I5ttfore the throne", "Before the throne"], ["-Forgive him, oh, forgive, they cry,:", "Forgive him, oh, forgive, they cry,"], ["\"Your Mission.\" KeyF.", null]] },
  "gh-120": { r: [["Standing hi^h on", "Standing high on"], ["with your bor ties", "with your bounties"], ["I can do.'*~", "I can do.'"]] },
  "gh-123": {
    r: [
      ["ry down, thou we^l y one. lay down", "Lay down, thou weary one, lay down"],
      ["give he livingwater — thirsty one", "give The living water; thirsty one"],
      ["my soul revived<&.", "my soul revived,"],
    ],
  },
  "gh-124": { r: [["Yes, we.ll gather", "Yes, we'll gather"], ["feet have trod^j", "feet have trod;"], ["robe and crown- 4 ] At the smiling", "robe and crown.\nAt the smiling"]] },
  "gh-125": { r: [["song in my inoutfo,", "song in my mouth,"]] },
  "gh-126": { r: [["H'&v our use", "For our use"], ["fflfear, Oh hear us", "Hear, oh hear us"], ["BSeasecS Lord", "Blessed Lord"]] },
  "gh-127": { r: [["Kor of fitness", "Nor of fitness"], ["Jdl the fitness", "All the fitness"], ["AOME Holy Spirit", "Come, Holy Spirit"]] },
  "gh-129": { r: [["VJ And hope", "And hope"]] },
  "gh-130": { r: [["Ix the Christian's home m glory", "In the Christian's home in glory"]] },
  "gh-132": { r: [["When Jesus iva$bed my sins", "When Jesus washed my sins"]] },
  "gh-134": { r: [["joyful soun\n", "joyful sound,\n"], ["our Lord and Kln&", "our Lord and King"], ["the song agah", "the song again"], ["good will to niexv,", "good will to men,"]] },
  "gh-135": { r: [["Christian s<& dier", "Christian soldier"], ["nor sheathe thyswouft,", "nor sheathe thy sword,"]] },
  "gh-136": { r: [["T^ow Thee alone", "Now Thee alone"]] },
  "gh-137": { r: [["Eor Thou, O Christ", "For Thou, O Christ"], ["XlIlou hast bought me", "Thou hast bought me"], ["and free. lAllnr", "and free."]] },
  "gh-138": { r: [["that I ca not know", "that I cannot know"]] },
  "gh-140": { r: [["Iiife Full atonement,\"", "\"Full atonement!\""], ["I ow in heaven", "Now in heaven"]] },
  "gh-141": { r: [["'roni north to south", "From north to south"], ["realms ol every tongue", "realms of every tongue"]] },
  "gh-142": { r: [["Lamb of Go4,", "Lamb of God,"]] },
  "gh-143": { r: [["Nor eh rink the lion's den", "Nor shrink the lion's den"]] },
  "gh-145": { r: [["in tl strength", "in the strength"], ["our labc reward", "our labor reward"], ["our d well ing shall be", "our dwelling shall be"]] },
  "gh-146": { r: [["with thorn: lu crown", "with thorn-crowned head"]] },
  "gh-148": { r: [["night, bint cheering", "night, but cheering"], ["troubled waveafe He will", "troubled wave,\nHe will"], ["Jow at the helm", "Now at the helm"]] },
  "gh-149": { r: [["Ne'er shalfhalt till", "Ne'er shall halt till"]] },
  "gh-151": { r: [["faint; flhe rainbow", "faint; The rainbow"]] },
  "gh-153": { r: [["All them in,\" — the poor", "\"Call them in,\" — the poor"]] },
  "gh-154": { r: [["Ko real joy", "No real joy"], ["in the '* harvest home.\"", "in the 'harvest home.'\""]] },
  "gh-156": { r: [["ToThee,mySaviourandmyKing.", "To Thee, my Saviour and my King."]] },
  "gh-157": { r: [["Tes, yes, yes", "Yes, yes, yes"]] },
  "gh-158": { r: [["I 2 Many mighty", "Many mighty"]] },
  "gh-160": {
    r: [
      ["IT Y hope is built on nothing les3,", "My hope is built on nothing less"],
      ["JI Than Jesus'blood", "Than Jesus' blood"],
      ["j dare not trust", "I dare not trust"],
      ["3but wholly lean", "But wholly lean"],
      ["4y anchor holds", "My anchor holds"],
      ["would I 4ever", "would I ever"],
    ],
  },
  "gh-164": { r: [["Trust llini evermore", "Trust Him evermore"]] },
  "gh-166": { r: [["\"Ttte're marching", "\"We're marching"], ["with banf V ner and song", "with banner and song"], ["Who- 11 stand", "Who'll stand"]] },
  "gh-167": { r: [["For 6such a worm", "For such a worm"]] },
  "gh-284": { r: [["your load oftsin;", "your load of sin;"]] },
  "gh-289": { r: [["By amd by", "By and by"]] },
  "gh-295": { r: [["O there i^s joy", "O there is joy"]] },
  "gh-298": { r: [["itTITUST I go", "\"Must I go"]] },
  "gh-300": { r: [["my song emplo3r.", "my song employ."]] },
  "gh-301": { r: [["the MorningStar,", "the Morning Star,"]] },
  "gh-302": { r: [["liJiiseup and walk.\"", "\"Rise up and walk.\""]] },
  "gh-303": { r: [["OK\" Jordan's stormy", "On Jordan's stormy"]] },
  "gh-308": { r: [["far be ond earthly", "far beyond earthly"], ["G-ospei Hymns Consolidated,", null]] },
  "gh-309": { r: [["the •' Come\" of Jesus", "the 'Come' of Jesus"], ["O 30ul! why", "O soul! why"]] },
  "gh-310": { r: [["W'.&ot half has", "Not half has"]] },
  "gh-315": { r: [["guilt ';on Him '•( was laid?", "guilt on Him was laid?"]] },
  "gh-316": {
    r: [
      ["roar a- bove me", "roar above me"],
      ["my Father! ] and my soul", "my Father! and my soul"],
      ["Father, j take mv j hand", "Father, take my hand"],
      ["rough, my Father! ny a thorn", "rough, my Father! Many a thorn"],
      ["great/my Father! ny a doubt", "great, my Father! Many a doubt"],
      ["foes op- press me", "foes oppress me"],
    ],
  },
  "gh-317": { r: [["A§ among Thy saints", "As among Thy saints"]] },
  "gh-318": { r: [["mercyVfree.", "mercy's free."]] },
  "gh-323": { r: [["OHOLY Spirit come", "O Holy Spirit, come"]] },
  "gh-327": { r: [["fTHE gospel of Thy grace", "The gospel of Thy grace"], ["For 4god so loved", "For God so loved"]] },
  "gh-329": { r: [["people Jesus3 reigns", "people Jesus reigns"]] },
  "gh-331": { r: [["His precious nam6;", "His precious name;"]] },
  "gh-334": { r: [["blessed hour of prayW;", "blessed hour of prayer;"], ["sweet tp be there?", "sweet to be there!"]] },
  "gh-336": { r: [["YI7HEN *ne I^ord from heav'n apV? pearls,", "When the Lord from heav'n appears,"], ["Partners of Hi s j oy", "Partners of His joy"]] },
  "gh-337": { r: [["Come, sin sr, my soul", "Come, sinner, my soul"], ["standing onEedemption ground", "standing on Redemption ground"]] },
  "gh-338": { r: [["that *' blessed hope \" before", "that 'blessed hope' before"]] },
  "gh-339": { r: [["Te children of the wilderness, our Ume", "Ye children of the wilderness, our time"], ["Xo more can they", "No more can they"], ["Kow resting in glory", "Now resting in glory"]] },
  "gh-340": { r: [["come unto me.'*", "come unto me.'"], ["=\"For of such is the kingdom of Hea", "\"For of such is the kingdom of Heaven.\""]] },
  "gh-342": { r: [["a \\TOT my own,\"", "\"Not my own,\""], ["Not mv own!\"", "\"Not my own!\""]] },
  "gh-347": { r: [["my Saviour flotvcd,- And still", "my Saviour flowed,\nAnd still"]] },
  "gh-349": { r: [["the Lamb,:\\\\ Overcome", "the Lamb,\nOvercome"]] },
  "gh-355": { r: [["than tongue cantellrW", "than tongue can tell"]] },
  "gh-368": { r: [["And^Thou canst", "And Thou canst"]] },
  "gh-373": { r: [["All now tftat makes it hard to say, liThy will be done!''1", "All now that makes it hard to say,\n'Thy will be done!'"]] },
  "gh-377": { r: [["within ' l4There is me cy no more.\"", "within, 'There is mercy no more.'\""], ["of thenj Ho confessed", "of them He confessed"]] },
  "gh-378": { r: [["3beyond the parting", "Beyond the parting"]] },
  "gh-381": { r: [["Je3us, Thou hast", "Jesus, Thou hast"]] },
  "gh-384": { r: [["Vto works of law", "No works of law"]] },
  "gh-388": { r: [["Not vZ. at this toiling", "Not what this toiling"]] },
  "gh-391": {
    r: [
      ["Sound the alaAn!", "Sound the alarm!"],
      ["the wrath to m\\i come!", "the wrath to come!"],
      ["wither andfaU at", "wither and fall at"],
      ["truth em- IP\" brace", "truth embrace"],
    ],
  },
  "gh-395": { r: [["hope to cheer ils,", "hope to cheer us,"]] },
  "gh-396": { r: [["beyond the «skies", "beyond the skies"]] },
  "gh-399": { r: [["and He shal OL come;", "and He shall come;"]] },
  "gh-400": { r: [["the wondrous cro5", "the wondrous cross"], ["of Christ my Go<3", "of Christ my God"]] },
  "gh-401": { r: [["Tli at soul-destroying", "That soul-destroying"]] },
  "gh-402": { r: [["JTor the summer tide", "For the summer tide"]] },
  "gh-403": { r: [["they stumTfcey are bruised", "they stumble,\nThey are bruised"]] },
  "gh-405": { r: [["i <T) EDEEMED!\" \"Redeemed V*", "\"Redeemed!\" \"Redeemed!\""], ["ZJy guilty soul", "My guilty soul"]] },
  "gh-407": { r: [["each moment somadlyisthreat- 'ning", "each moment so madly is threat'ning"], ["sad heart are troubO waken", "sad heart are troubled;\nO waken"], ["the terror is ov J", "the terror is over,"], ["elements sweetly rel\n", "elements sweetly rest;\n"], ["ITo water can swallow", "No water can swallow"]] },
  "gh-408": { r: [["=He shall be saved, he shall be sa", "He shall be saved, he shall be saved"]] },
  "gh-411": { r: [["LOXGr the River of Time", "Along the River of Time"], ["INo fear, no doubt", "No fear, no doubt"]] },
  "gh-412": { r: [["thousand hearts»to give", "thousand hearts to give"]] },
  "gh-414": { r: [["Oto be over yonder!", "O to be over yonder!"]] },
  "gh-418": { r: [["Te who have felt", "Ye who have felt"]] },
  "gh-419": { r: [["Father! aU glorious", "Father! all glorious"], ["Spirit of j>ower!", "Spirit of power!"]] },
  "gh-421": { r: [["love like Thee9", "love like Thee?"]] },
};

// ---- Second pass (December 2026) ----
// Each reading below is what the other scanned copies of the same hymnal print, in the same words (two or
// three copies agree), or for a dropped line, scanner noise with no words of the hymn in it. Merged into
// HYMN_FIXES below, after any fixes the first pass made for the same hymn.
const SECOND_PASS = {
  "lds-5": { r: [["righteousness are arent", "righteousness are taught"]] },
  "lds-40": { r: [["O tas each in the day of His coming may Say,", "O that each in the day of His coming may say,"], ["‘T have fought my way fhroneae", "‘I have fought my way through;"]] },
  "lds-45": { r: [["V esley’s Collection.", null]], a: "Wesley's Collection" },
  "lds-58": { r: [["Desicd et Pralt.", null]], a: "P. P. Pratt" },
  "lds-66": { r: [["Nor ait to save.", "Nor impotent to save."]] },
  "lds-83": { r: [["yoke we'l ee,", "yoke we'll bear,"], ["the burden: Hehe", "the burden light."]] },
  "lds-85": { r: [["Bt be se ‘ i=", null]] },
  "lds-96": { r: [["Shepherd of the anvey,", "Shepherd of the sheep,"], ["=Meena Rota", null]] },
  "lds-105": { r: [["boasted triumphs oma.", "boasted triumphs end."]] },
  "lds-114": { r: [["T’ll sing the wonders of Thy word; ll sing Thy truth and mercy, Lord,", "I’ll sing Thy truth and mercy, Lord,\nI’ll sing the wonders of Thy word;"]] },
  "lds-117": { r: [["They are cect dn that linger behind.", "They are cowards who linger behind."]] },
  "lds-125": { r: [["are wrought, es en shall be blest indeed.", "are wrought,\nThey shall be blest indeed."], ["=Pons", null], ["The heey light divine.", "The heavenly light divine."]] },
  "lds-126": { r: [["BY F Foarn Lee though life", "Fear not, though life"]] },
  "lds-139": { r: [["Sigs hey’re treasures you’ve laid", "They’re treasures you’ve laid"]] },
  "lds-146": { r: [["grace imparts, a Happy type of ddifies to come,", "grace imparts,\nHappy type of things to come,"]] },
  "lds-167": { r: [["PALA ree:", null]] },
  "lds-192": { r: [["the ransomed merine:", "the ransomed throng,"]] },
  "lds-199": { r: [["shall descend, eh all the glorious, nae throng,", "shall descend,\nWith all the glorious, heavenly throng,"]] },
  "lds-219": { r: [["=His alk", "His fame;"]] },
  "lds-222": { r: [["PoP “bro,", null]] },
  "lds-224": { r: [["The eae the highway of Zion Bes", "The ransomed the highway of Zion pursuing,"], ["blessings, Lonce free,", "blessings, once free,"]] },
  "lds-229": { r: [["PUP rae", null]] },
  "lds-247": {
    r: [
      ["there cometh tomorpies", "there cometh tomorrow,"],
      ["in ee and highlands;", "in valleys and highlands;"],
      ["Go, sete the willing, and ria them together,", "Go, gather the willing, and push them together,"],
    ],
  },
  "lds-257": { r: [["Ss POP orTra", null]] },
  "lds-263": { r: [["Now\nJesus’ love is all my theme, ll take no further trouble,", "Now I’ll take no further trouble,\nJesus’ love is all my theme,"]] },
  "lds-277": { r: [["Oe jie that unite all the children of", "Sweet bonds, that unite all the children of peace,"]] },
  "lds-282": {
    r: [
      ["Jesus anointed that ‘‘Prophet and", "Jesus anointed “that Prophet and Seer”—"],
      ["which was shed by fate whe earth lauds. his", "which was shed by assassins,\nStain Illinois, while the earth lauds his fame."],
      ["endless his Priest-. hood,", "endless his Priesthood,"],
      ["‘fame.\nFaithful and true, he will enter his king-Crowned in the midst of the Prophets of", "Faithful and true, he will enter his kingdom,\nCrowned in the midst of the Prophets of old."],
      ["Earth eo, ‘atone for the blood of that", "Earth must atone for the blood of that man;"],
      ["Wake Hil ‘the world", "Wake up the world"],
      ["Hail to Ai Prophet", "Hail to the Prophet"],
    ],
  },
  "lds-283": {
    r: [
      ["Where the Aen is perfect", "Where the system is perfect"],
      ["And the life is oa with God. Come S me", "And the life is eternal with God. Come to me."],
      ["the bliss and the isisadedi the light", "the bliss and the knowledge, the light"],
    ],
  },
  "lds-293": { r: [["Shrink net from your atte however unpleasant,", "Shrink not from your duty, however unpleasant,"], ["But fellow the Savior", "But follow the Savior"], ["hairs of your hese", "hairs of your heads"]] },
  "lds-304": { r: [["the Father and the ies", "the Father and the Son"]] },
  "lds-305": { r: [["on land or the we BRA,", "on land or the sea,"]] },
  "lds-306": {
    r: [
      ["to His will; oe now remaineth", "to His will;\nYour rest now remaineth"],
      ["Though oe persecuted", "Though now persecuted"],
      ["While Banyo under God’sanger shall", "While Babylon under God’s anger shall"],
      ["‘i cha will remember", "When you will remember"],
      ["To aio on the mountains", "To dwell on the mountains"],
    ],
  },
  "lds-308": {
    r: [
      ["etc. o Away, away to Zion’s", "etc.\nAway, far away to Zion’s"],
      ["in the West; pene a away to yonder gushing founWhere faithful", "in the West;\nAway, far away to yonder gushing fountains,\nWhere faithful"],
      ["Cheer, Saints, hese: etc. do FO Balt,", "Cheer, Saints, cheer! etc."],
    ],
  },
  "lds-317": { r: [["to your bosom to fla", "to your bosom to flee."], ["as the Foe ets foretold,", "as the Prophets foretold,"]] },
  "lds-335": { r: [["and led the ik", "and led the way,"]] },
  "lds-346": { r: [["Jesus is sovereign’ eine.", "Jesus is sovereign King."], ["Zion’ s redeemed", "Zion’s redeemed"]] },
  "lds-349": {
    r: [
      ["keep away from my door, me", "keep away from my door,"],
      ["life-giving bloom fat home.\nAnd dimple the cheeks of my loved ones", "life-giving bloom,\nAnd dimple the cheeks of my loved ones at home."],
      ["souls who are tried, f reside!\nO, rest for awhile where my loved ones", "souls who are tried,\nO, rest for awhile where my loved ones reside!"],
    ],
  },
  "lds-356": { r: [["HH. B. Wells. einige! ears z is Madina ea", null]], a: "H. B. Wells" },
  "lds-358": { r: [["“But a rest for ins Saints yet reins eth, a\nSo we'll sing and rejoice in our own moun-- fain home, lieth.’?", "“But a rest for the Saints yet remaineth,”\nSo we'll sing and rejoice in our own mountain home,"]] },
  "lds-362": { r: [["Take pongee. Saints, and faint not by the", "Take courage, Saints, and faint not by the way,"]] },
  "lds-367": { r: [["Thou gay st an nee", "Thou gav’st an off’ring—"], ["the emblems the puiaities of our Lord.", "the emblems\nOf the sufferings of our Lord."]] },
  "lds-381": { r: [["And wait for thee, sweet hour of prayer ll cast on Him my every care", "I’ll cast on Him my every care,\nAnd wait for thee, sweet hour of prayer!"], ["sweet hour of rayer!", "sweet hour of prayer!"]] },

  // ---- Gospel Hymns Consolidated (1884): readings from the other Gospel Hymns printings ----
  "gh-2": { r: [["full salvation\n1- to give", "full salvation to give"]] },
  "gh-7": { r: [["sweetness oer v", "sweetness o'er"]] },
  "gh-12": { r: [["Where are the nine f", "Where are the nine?"], ["Where are the nine t\n", "Where are the nine?\n"], ["not ten cleansed!", "not ten cleansed?"]] },
  "gh-37": { r: [["tones, and grave f", "tones, and grave;"]] },
  "gh-53": { r: [["He makes me u white as snow\"", "He makes me \"white as snow.\""]] },
  "gh-69": { r: [["Dennis. S. M. Key F.", null]] },
  "gh-76": { r: [["F chic*- £p^vl.Lord) hear my cry!", "Fully persuaded—Lord, hear my cry!"], ["Ft': f ^f^m Ca^s me not hy;", "Fully persuaded—pass me not by;"]] },
  "gh-79": { r: [["Mt&okl look look and live!", "Look! look! look and live!"]] },
  "gh-81": {
    r: [
      ["Rooni, room, still room", "Room, room, still room"],
      ["Londer and sweeter", "Louder and sweeter"],
      ["Day is declining, an sht is low;", "Day is declining, and the sun is low;"],
      ["The shadows lengthy rrctci. makes haste to go:", "The shadows lengthen, light makes haste to go:"],
      ["Room, room, still ro.othing, now!.j hand;", "Room, room, still room! oh, enter, enter now!"],
      ["oh, enter, <u>ter", "oh, enter, enter now!"],
      ["Waiting#c v at the King's command;1 JjM", "Waiting to follow at the King's command;"],
      ["Marching.\" jjjggiward\" shall the order be,", "Marching \"onward\" shall the order be,"],
      ["Standing^%j^my Captain, serving faithHearymS&battle cry! \"Forward\" the call!", "Standing by my Captain, serving faithfully.\nHear ye the battle cry! \"Forward\" the call!"],
      ["bearer,yetmaylshare", "bearer, yet may I share"],
      ["to my trust I'm true, gtgf Mine shall", "to my trust I'm true,\nMine shall"],
    ],
  },
  "gh-105": {
    r: [
      ["a sure retreat; tis found beneath", "a sure retreat;\n'Tis found beneath"],
      ["I There is a place, where Jesus sheds he oil of gladness on our heads; l^lace than all besides more sweet, t is the blood-bought mercy-seat.", "There is a place, where Jesus sheds\nThe oil of gladness on our heads;\nA place than all besides more sweet,—\nIt is the blood-bought mercy-seat."],
    ],
  },
  "gh-109": { r: [["Mk all the armies of the sky", "While all the armies of the sky"], ["Essnire to raise", "Conspire to raise"], ["I Salvation! let the echo", "Salvation! let the echo"]] },
  "gh-120": { r: [["with trembling faandJjJ", "with trembling hand,"], ["send me, send me V", "send me, send me!\""]] },
  "gh-126": { r: [["Blessed Jesus, blessed Jesus, lifer wiR early turn to Thee.: i Early let us", "Blessed Jesus, blessed Jesus,\nWe will early turn to Thee.\nEarly let us"], ["Thine we are.:", "Thine we are."]] },
  "gh-137": { r: [["='IshaL", null]] },
  "gh-138": { r: [["Throne Impend,", "Throne I spend,"], ["When I kneel in pray 'r and with The my God,", "When I kneel in pray'r, and with Thee, my God,"]] },
  "gh-141": { r: [["'ill moons shall wax", "Till moons shall wax"], ["the princes meet, hei", "the princes meet,"]] },
  "gh-142": { r: [["'U sing the grace", "I'll sing the grace"]] },
  "gh-145": { r: [["exalted sha", "exalted shall be"], ["ransom'd V Sa vation is free I\"", "ransom'd \"Salvation is free!\""]] },
  "gh-153": { r: [["The si hi I fkn a hi k", null], ["=JGfl", null]] },
  "gh-307": { r: [["He knows, He knows f He knows.", "He knows, He knows, He knows."]] },
  "gh-316": { r: [["O Father, f take my I hand;", "O Father, take my hand;"]] },
  "gh-334": { r: [["when\nJL our hearts lowly bend.", "when our hearts lowly bend,"]] },
  "gh-348": { r: [["white and fair f", "white and fair?"], ["kingdom,,", "kingdom,"], ["written there f", "written there?"]] },
  "gh-353": { r: [["Say are you ready, O are you ready f", "Say, are you ready? O are you ready?"], ["Say are you ready? O are you ready f", "Say, are you ready? O are you ready?"]] },
  "gh-354": { r: [["Onward go onward go f", "Onward go! onward go!"]] },
  "gh-378": { r: [["M yond the shining and the shading,\nV yond the hoping and the dreading, shall be soon, I shall be soon.", "Beyond the shining and the shading,\nBeyond the hoping and the dreading,\nI shall be soon, I shall be soon."]] },
  "gh-391": { r: [["till the light is past iilU ittlit; jiff i ierepn meel", "till the light is past!"]] },
  "gh-407": { r: [["I shall makl harbor,", "I shall make the blest harbor,"]] },
  "gh-416": { r: [["\"And by thvfeiv enthroned!", "And by the few enthroned!"]] },
  // Capitalized misreadings, found by a scan for capitalized words that are neither words nor scripture names.
  "lds-76": { r: [["Brin all that dwell below the skies", "From all that dwell below the skies"]] },
  "lds-87": { r: [["long has Bonkisct’", "long has flourished,"]] },
  "lds-116": { r: [["while you Aine", "while you sleep,"]] },
  "lds-140": { r: [["=Carte", null]] },
  "lds-150": { r: [["done.”! e el", "done.”"], ["=Se", null]] },
  "lds-176": { r: [["Beready, O islands", "Be ready, O islands"]] },
  "lds-177": { r: [["shout, the Redsenthr while", "shout, the Redeemer, while"]] },
  "lds-226": { r: [["PoP Trae", null]] },
  "lds-227": { r: [["bright Mlillennial morn", "bright millennial morn"], ["=Put Peale", null]] },
  "lds-244": { r: [["We'll sing and Wolk shout, etc.", "We'll sing and we'll shout, etc."]] },
  "lds-253": { r: [["the heavenly choir. a Se", "the heavenly choir."]] },
  "lds-301": { r: [["Huza h. Snow.", null]], a: "Eliza R. Snow" },
  "lds-311": { r: [["Havel the faith divine", "Have I the faith divine"]] },
  "lds-313": { r: [["=Borat", null]] },
  "lds-342": { r: [["For the Sattits are marching", "For the Saints are marching"]] },
  "lds-348": { r: [["Time and Kternity.", "Time and Eternity."]] },
  "lds-350": { r: [["Harth’s woes", "Earth’s woes"]] },
  "lds-360": { r: [["placed in your keeping, Lright,\nTo help with your might whatsoever is", "placed in your keeping;\nTo help with your might whatsoever is right,"]] },
  "lds-376": { r: [["Heav'’n’s morning breaks", "Heav’n’s morning breaks"]] },
  "lds-384": { r: [["Isit now ye quake", "Is it now ye quake"]] },
  "lds-385": { r: [["Fieedom waves", "Freedom waves"]] },
  "gh-6": { r: [["'Rejoicel I have found", "'Rejoice! I have found"]] },
  "gh-28": { r: [["pain for Jinn is sweet", "pain for Him is sweet"]] },
  "gh-35": { r: [["Siti had left", "Sin had left"]] },
  "gh-50": { r: [["Whateer I do, whereer I be,", "Whate'er I do, where'er I be,"]] },
  "gh-66": { r: [["hoping that Jesuswasmine.", "hoping that Jesus was mine."]] },
  "gh-71": { r: [["on which Ibuiid,", "on which I build,"]] },
  "gh-102": { r: [["Ofor a thousand tongues", "O for a thousand tongues"]] },
  "gh-106": { r: [["Vhv, ye thankless creatures, why rill ye cross", "Why, ye thankless creatures, why\nWill ye cross"], ["Hiy, ye ransomed sinners, why", "Why, ye ransomed sinners, why"]] },
  "gh-108": { r: [["Ofor a faith that will not shrink", "O for a faith that will not shrink"]] },
  "gh-110": { r: [["Lefc earth receive her King", "Let earth receive her King"]] },

};
for (const [id, f] of Object.entries(SECOND_PASS)) {
  const had = HYMN_FIXES[id] ?? {};
  HYMN_FIXES[id] = { ...had, r: [...(had.r ?? []), ...(f.r ?? [])], ...(f.a !== undefined ? { a: f.a } : {}) };
}

// Gospel Hymns rebuilt from the cleanest scan (gospelhymnsconso00harr), checked against the others: hymns whose
// columns the OCR cut across are retyped whole (`text`, which replaces the hymn and its earlier fixes), and
// hymns run into the one before them because the scan lost their number get it back (`text` for the lost
// number, `cut` on the hymn that swallowed it). A stanza starting "Refrain:" is the refrain.
const REBUILT = {
  "gh-14": { cut: "is a gate that stands ajar" },
  "gh-15": {
    text: `There is a gate that stands ajar,
And through its portals gleaming,
A radiance from the cross afar,
The Saviour's love revealing.

Refrain:
Oh, depth of mercy! can it be
That gate was left ajar for me?
For me, for me?
Was left ajar for me?

That gate ajar stands free for all
Who seek through it salvation;
The rich and poor, the great and small,
Of every tribe and nation.

Press onward, then, though foes may frown,
While mercy's gate is open;
Accept the cross, and win the crown,
Love's everlasting token.

Beyond the river's brink we'll lay
The cross that here is given,
And bear the crown of life away,
And love Him more in heaven.`,
  },
  "gh-24": { cut: "E praise Thee, O God! for the Son" },
  "gh-25": {
    text: `We praise Thee, O God! for the Son of Thy love,
For Jesus who died, and is now gone above.

Refrain:
Hallelujah! Thine the glory, Hallelujah! amen;
Hallelujah! Thine the glory, revive us again.

We praise Thee, O God! for Thy Spirit of light,
Who has shown us our Saviour, and scattered our night.

All glory and praise to the Lamb that was slain,
Who has borne all our sins, and has cleans'd every stain.

All glory and praise to the God of all grace,
Who has bought us, and sought us, and guided our ways.

Revive us again; fill each heart with Thy love;
May each soul be rekindled with fire from above.`,
  },
  "gh-76": {
    text: `Fully persuaded, Lord, I believe!
Fully persuaded, Thy Spirit give;
I will obey Thy call;
Low at Thy feet I fall;
Now I surrender all,
Christ to receive.

Fully persuaded—Lord, hear my cry!
Fully persuaded—pass me not by;
Just as I am, I come,
I will no longer roam,
O make my heart Thy home;
Save, or I die!

Fully persuaded, no more opprest,
Fully persuaded, now I am blest;
Jesus is now my Guide,
I will in Christ abide;
My soul is satisfied
In Him to rest!

Fully persuaded, Jesus is mine;
Fully persuaded, Lord I am Thine!
O make my love to Thee
Like Thine own love to me,
So rich, so full and free,—
Saviour divine!`,
  },
  "gh-79": {
    text: `Sowing the seed by the daylight fair,
Sowing the seed by the noonday glare,
Sowing the seed by the fading light,
Sowing the seed in the solemn night;
Oh, what shall the harvest be?
Oh, what shall the harvest be?

Refrain:
Sown in the darkness or sown in the light,
Sown in our weakness or sown in our might,
Gathered in time or eternity,
Sure, ah, sure will the harvest be.

Sowing the seed by the wayside high,
Sowing the seed on the rocks to die,
Sowing the seed where the thorns will spoil,
Sowing the seed in the fertile soil;
Oh, what shall the harvest be?
Oh, what shall the harvest be?

Sowing the seed of a lingering pain,
Sowing the seed of a maddened brain,
Sowing the seed of a tarnished name,
Sowing the seed of eternal shame;
Oh, what shall the harvest be?
Oh, what shall the harvest be?

Sowing the seed with an aching heart,
Sowing the seed while the tear-drops start,
Sowing in hope till the reapers come,
Gladly to gather the harvest home;
Oh, what shall the harvest be?
Oh, what shall the harvest be?`,
  },
  "gh-80": {
    text: `There is life for a look at the Crucified One,
There is life at this moment for thee;
Then look, sinner, look unto Him and be saved,
Unto Him who was nailed to the tree.

Refrain:
Look! look! look and live!
There is life for a look at the Crucified One,
There is life at this moment for thee.

Oh, why was He there as the Bearer of sin,
If on Jesus thy guilt was not laid?
Oh, why from His side flowed the sin cleansing blood,
If His dying thy debt has not paid?

It is not thy tears of repentance and prayers,
But the Blood, that atones for the soul;
On Him, then, who shed it, thou mayest at once
Thy weight of iniquities roll.

Then doubt not thy welcome, since God has declared
There remaineth no more to be done;
That once in the end of the world He appeared,
And completed the work He begun.

Then take with rejoicing from Jesus at once
The life everlasting He gives;
And know with assurance thou never canst die
Since Jesus thy righteousness, lives.`,
  },
  "gh-81": {
    text: `Yet there is room! the Lamb's bright hall of song,
With its fair glory, beckons thee along:
Room, room, still room! oh, enter, enter now!

Day is declining, and the sun is low;
The shadows lengthen, light makes haste to go:
Room, room, still room! oh, enter, enter now!

The bridal hall is filling for the feast:
Pass in, pass in, and be the Bridegroom's guest;
Room, room, still room! oh, enter, enter now!

It fills, it fills, that hall of jubilee!
Make haste, make haste; 'tis not too full for thee:
Room, room, still room! oh, enter, enter now!

Yet there is room! still open stands the gate,
The gate of love; it is not yet too late:
Room, room, still room! oh, enter, enter now!

Pass in, pass in! that banquet is for thee;
That cup of everlasting love is free;
Room, room, still room! oh, enter, enter now!

All heaven is there, all joy! go in, go in;
The angels beckon thee the prize to win:
Room, room, still room! oh, enter, enter now!

Louder and sweeter, sounds the loving call;
Come, lingerer, come; enter that festal hall:
Room, room, still room! oh, enter, enter now!

Ere night that gate may close, and seal thy doom;
Then the last, low, long cry:—"No room, no room!"
No room, no room:—oh, woful cry, "No room!"`,
  },
  "gh-82": {
    text: `Only an armor-bearer, proudly I stand,
Waiting to follow at the King's command;
Marching "onward" shall the order be,
Standing by my Captain, serving faithfully.

Refrain:
Hear ye the battle cry! "Forward" the call!
See! see the faltering ones! backward they fall.
Surely the Captain may depend on me,
Though but an armor-bearer I may be.

Only an armor-bearer, now in the field,
Guarding a shining helmet, sword, and shield,
Waiting to hear the thrilling battle-cry,
Ready then to answer, "Master, here am I."

Only an armor-bearer, yet may I share
Glory immortal, and a bright crown wear:
If, in the battle, to my trust I'm true,
Mine shall be the honors in the Grand Review.`,
  },
  "gh-91": { cut: "think of the home over there", r: [["Thy power to save, hen this poor", "Thy power to save;\nWhen this poor"]] },
  "gh-92": {
    text: `Oh, think of the home over there,
By the side of the river of light,
Where the saints all immortal and fair,
Are robed in their garments of white.
Over there, over there,
Oh, think of the friends over there.

Oh, think of the friends over there,
Who before us the journey have trod,
Of the songs that they breathe on the air,
In their home in the palace of God.
Over there, over there,
Oh, think of the friends over there.

My Saviour is now over there,
There my kindred and friends are at rest;
Then away from my sorrow and care,
Let me fly to the land of the blest.
Over there, over there,
My Saviour is now over there.

I'll soon be at home over there,
For the end of my journey I see;
Many dear to my heart, over there,
Are watching and waiting for me.
Over there, over there,
I'll soon be at home over there.`,
  },
  "gh-97": {
    text: `When He cometh, when He cometh
To make up His jewels,
All His jewels, precious jewels,
His loved and His own.

Refrain:
Like the stars of the morning,
His bright crown adorning,
They shall shine in their beauty,
Bright gems for His crown.

He will gather, He will gather
The gems for His kingdom:
All the pure ones, all the bright ones,
His loved and His own.

Little children, little children,
Who love their Redeemer,
Are the jewels, precious jewels,
His loved and His own.`,
  },
  "gh-98": {
    text: `"Go work in My vineyard:" there's plenty to do;
The harvest is great, and the lab'rers are few;
There's weeding, and fencing, and clearing of roots,
And plowing, and sowing, and gathering the fruits.
There are foxes to take, there are wolves to destroy,
All ages and ranks I can fully employ:
I've sheep to be tended, and lambs to be fed;
The lost must be gathered, the weary ones led.

Refrain:
Go work, go work, go work in My vineyard;
There's plenty to do;
Go work, go work, the harvest is great,
And the lab'rers are few.

"Go work in My vineyard;" I claim thee as Mine;
With blood did I buy thee and all that is thine—
Thy time and thy talents, thy loftiest powers,
Thy warmest affections, thy sunniest hours.
I willingly yielded My kingdom for thee,
The songs of archangels—to hang on the tree,
In pain and temptation, in anguish and shame,
I paid thy full ransom; My purchase I claim.

"Go work in My vineyard;" oh, work while 'tis day!
The bright hours of sunshine are hastening away,
And night's gloomy shadows are gathering fast;
Then the time for our labor shall ever be past.
Begin in the morning and toil all the day;
Thy strength I'll supply, and thy wages I'll pay;
And blessed, thrice blessed, the diligent few,
Who'll finish the labor I've given them to do.`,
  },
  "gh-106": {
    text: `Sinners, turn; why will ye die?
God, your maker, asks you why?
God, who did your being give,
Made you with Himself to live;
He the fatal cause demands;
Asks the work of His own hands,—
Why, ye thankless creatures, why
Will ye cross His love, and die?

Sinners, turn; why will ye die?
God, your Saviour, asks you why?
He, who did your souls retrieve,
Died himself, that ye might live.
Will ye let Him die in vain?
Crucify your Lord again?
Why, ye ransomed sinners, why
Will ye slight His grace and die?

Sinners, turn; why will ye die?
God, the Spirit, asks you why?
He who all your lives hath strove,
Urged you to embrace His love.
Will ye not His grace receive?
Will ye still refuse to live?
O ye dying sinners, why,
Why will ye forever die?`,
  },
  "gh-116": {
    text: `Come Thou Fount of every blessing,
Tune my heart to sing Thy grace;
Streams of mercy, never ceasing,
Call for songs of loudest praise;
Teach me some melodious sonnet,
Sung by flaming tongues above;
Praise the mount—I'm fixed upon it,
Mount of Thy redeeming love.

Here I'll raise my Ebenezer,
Hither by Thy help I'm come;
And I hope by thy good pleasure,
Safely to arrive at home.
Jesus sought me when a stranger,
Wandering from the fold of God;
He to rescue me from danger,
Interposed His precious blood.

Oh, to grace how great a debtor,
Daily I'm constrained to be!
Let Thy goodness as a fetter,
Bind my wandering heart to Thee;
Prone to wander, Lord, I feel it,
Prone to leave the God I love—
Here's my heart, oh, take and seal it,
Seal it for Thy courts above.`,
  },
  "gh-117": {
    text: `My faith looks up to Thee,
Thou Lamb of Calvary;
Saviour divine;
Now hear me while I pray;
Take all my guilt away;
O let me from this day,
Be wholly Thine.

May Thy rich grace impart
Strength to my fainting heart;
My zeal inspire;
As Thou hast died for me,
O may my love to Thee
Pure, warm, and changeless be—
A living fire.

While life's dark maze I tread,
And griefs around me spread,
Be Thou my guide;
Bid darkness turn to day;
Wipe sorrow's tears away,
Nor let me ever stray
From Thee aside.

When ends life's transient dream;
When death's cold, sullen stream
Shall o'er me roll;
Blest Saviour, then in love,
Fear and distrust remove;
O bear me safe above—
A ransomed soul.`,
  },
  "gh-118": {
    text: `Nearer, my God, to Thee,
Nearer to Thee!
E'en though it be a cross
That raiseth me;
Still all my song shall be—
Nearer, my God, to Thee!
Nearer to Thee!

Though, like a wanderer,
The sun gone down;
Darkness be over me,
My rest a stone;
Yet in my dreams I'd be—
Nearer, my God, to Thee!
Nearer to Thee!

There let the way appear,
Steps unto heaven;
All that Thou sendest me,
In mercy given;
Angels to beckon me—
Nearer, my God, to Thee!
Nearer to Thee!

Then with my waking thoughts,
Bright with Thy praise,
Out of my stony griefs,
Bethel I'll raise;
So by my woes to be—
Nearer, my God, to Thee!
Nearer to Thee!

Or if on joyful wing,
Cleaving the sky,
Sun, moon and stars forgot,
Upward I fly,
Still all my song shall be—
Nearer, my God, to Thee!
Nearer to Thee!`,
  },
  "gh-127": { cut: "Holy Spirit, Heavenly Dove", r: [["Not the righteous,- Sinners", "Not the righteous,—\nSinners"], ["linger j;", "linger;"], ["glimm'ring beam, i", "glimm'ring beam."], ["doubt no more.:", "doubt no more."]] },
  "gh-128": {
    text: `Come, Holy Spirit, Heavenly Dove!
With all Thy quickening powers;
Kindle a flame of heavenly love
In these cold hearts of ours.

Dear Lord! and shall we ever live
At this poor dying rate?
Our love so faint, so cold to Thee?
And Thine to us so great?

Come, Holy Spirit, Heavenly Dove!
With all Thy quickening powers;
Come shed abroad a Saviour's love,
And that shall kindle ours.`,
  },
  "gh-132": { cut: "Happy Bay", r: [["Helllrenew you", "He'll renew you"]] },
  "gh-133": {
    text: `O happy day, that fixed my choice
On Thee, my Saviour and my God!
Well may this glowing heart rejoice
And tell its raptures all abroad.

Refrain:
Happy day, happy day,
When Jesus washed my sins away;
He taught me how to watch and pray,
And live rejoicing every day;
Happy day, happy day,
When Jesus washed my sins away.

'Tis done, the great transaction's done—
I am my Lord's, and He is mine;
He drew me, and I followed on,
Charmed to confess the voice divine.

Now rest, my long divided heart:
Fixed on this blissful centre, rest;
Nor ever from thy Lord depart,
With Him of every good possessed.

High heaven that heard the solemn vow,
That vow renewed, shall daily hear,
Till in life's latest hour I bow,
And bless in death, a bond so dear.`,
  },
  "gh-139": {
    text: `All my doubts I give to Jesus!
I've His gracious promise heard—
"I shall never be confounded"—
I am trusting in that word.

Refrain:
I am trusting, fully trusting,
Sweetly trusting in His word.
I am trusting, fully trusting,
Sweetly trusting in His word.

All my sin I lay on Jesus!
He doth wash me in His blood;
He will keep me pure and holy,
He will bring me home to God.

All my fears I give to Jesus!
Rests my weary soul on Him;
Tho' my way be hid in darkness,
Never can His light grow dim.

All my joys I give to Jesus!
He is all I want of bliss;
He of all the worlds is Master—
He has all I need in this.

All I am I give to Jesus!
All my body, all my soul,
All I have, and all I hope for,
While eternal ages roll.`,
  },
  "gh-147": {
    text: `The sands of time are sinking,
The dawn of heaven breaks;
The summer morn I've sighed for—
The fair, sweet morn awakes.
Dark, dark hath been the midnight,
But day-spring is at hand,
And glory—glory dwelleth
In Immanuel's land.

I've wrestled on toward heaven,
'Gainst storm and wind and tide,
Now, like a weary trav'ler,
That leaneth on his guide,
Amid the shades of evening,
While sinks life's lingering sand,
I hail the glory dawning,
From Immanuel's land.

Deep waters crossed life's pathway,
The hedge of thorns was sharp;
Now these lie all behind me—
O! for a well tuned harp!
O, to join the hallelujah
With yon triumphant band!
Who sing where glory dwelleth,
In Immanuel's land.`,
  },
  "gh-153": {
    text: `"Call them in,"—the poor, the wretched,
Sin-stained wand'rers from the fold;
Peace and pardon freely offer;
Can you weigh their worth with gold?
"Call them in,"—the weak, the weary,
Laden with the doom of sin;
Bid them come and rest in Jesus;
He is waiting—"call them in."

"Call them in"—the Jew, the Gentile;
Bid the stranger to the feast;
"Call them in"—the rich, the noble,
From the highest to the least:
Forth the Father runs to meet them,
He hath all their sorrows seen;
Robe, and ring, and royal sandals,
Wait the lost ones—"call them in."

"Call them in"—the mere professors,
Slumbering, sleeping, on death's brink:
Nought of life are they possessors,
Yet of safety vainly think;
Bring them in—the careless scoffers,
Pleasure seekers of the earth;
Tell of God's most gracious offers,
And of Jesus priceless worth.

"Call them in"—the broken-hearted,
Cowering 'neath the brand of shame;
Speak Love's message low and tender,
'Twas for sinners Jesus came:
See, the shadows lengthen round us,
Soon the day-dawn will begin;
Can you leave them lost and lonely?
Christ is coming—"call them in."`,
  },
  "gh-154": { cut: "where are the reapers that garner" },
  // The first line ends "garner" in both scans; "in", rhyming with "sin", is the refrain's own wording.
  "gh-155": {
    text: `Oh, where are the reapers that garner in
The sheaves of the good from the fields of sin?
With sickles of truth must the work be done,
And no one may rest till the "harvest home."

Refrain:
Where are the reapers? Oh, who will come
And share in the glory of the "harvest home"?
Oh, who will help us to garner in
The sheaves of good from the fields of sin?

Go out in the by-ways and search them all;
The wheat may be there, though the weeds are tall;
Then search in the highway, and pass none by,
But gather from all for the home on high.

The fields all are ripening, and far and wide
The world now is waiting the harvest tide;
But reapers are few, and the work is great,
And much will be lost should the harvest wait.

So come with your sickles, ye sons of men,
And gather together the golden grain;
Toil on till the Lord of the harvest come,
Then share ye His joy in the "harvest home."`,
  },
  "gh-160": {
    text: `At the feet of Jesus;
List'ning to His word,
Learning wisdom's lesson
From her loving Lord,
Mary, led by heav'nly grace,
Choose the meek disciple's place,
At the feet of Jesus is the place for me,
There a humble learner would I choose to be.

At the feet of Jesus,
Pouring perfume rare,
Mary did her Saviour
For the grave prepare;
And, from love the "good work" done,
She her Lord's approval won,
At the feet of Jesus is the place for me,
There in sweetest service would I ever be.

At the feet of Jesus,
In the morning hour,
Loving hearts receiving
Resurrection power,
Haste with joy to preach the word;
"Christ is risen, Praise the Lord!"
At the feet of Jesus risen now for me,
I shall sing His praises through eternity.`,
  },
  "gh-161": {
    text: `Oh for the peace that floweth as a river,
Making life's desert places bloom and smile;
Oh, for the faith to grasp "Heaven's bright forever,"
Amid the shadows of earth's "little while."

"A little while" for patient vigil-keeping,
To face the storm and wrestle with the strong;
"A little while" to sow the seed with weeping,
Then bind the sheaves and sing the harvest song.

"A little while" the earthen pitcher taking,
To wayside brooks, from far off fountains fed;
Then the parched lip its thirst forever slaking
Beside the fullness of the Fountain-head.

"A little while" to keep the oil from failing,
"A little while" faith's flickering lamp to trim;
And then the Bridegroom's coming footsteps hailing,
We'll haste to meet Him with the bridal hymn.`,
  },
  "gh-162": {
    text: `My hope is built on nothing less
Than Jesus' blood and righteousness;
I dare not trust the sweetest frame,
But wholly lean on Jesus' name.

Refrain:
On Christ the solid Rock I stand:
All other ground is sinking sand,
All other ground is sinking sand.

When darkness veils His lovely face,
I rest on His unchanging grace;
In every high and stormy gale,
My anchor holds within the vail.

His oath, His covenant, His blood,
Support me in the whelming flood;
When all around my soul gives way,
He then is all my hope and stay.

When He shall come with trumpet sound,
O, may I then in Him be found;
Drest in His righteousness alone,
Faultless to stand before the throne!`,
  },
  "gh-166": {
    text: `We're marching to Canaan with banner and song,
We're soldiers enlisted to fight 'gainst the wrong,
But, lest in the conflict our strength should divide,
We ask, who among us is on the Lord's side?

Refrain:
Oh, who is there among us, the true and the tried,
Who'll stand by his colors—who's on the Lord's side?
Who, who is there among us, the true and the tried,
Who'll stand by his colors—who's on the Lord's side?

The sword may be burnished, the armor be bright,
For Satan appears as an angel of light;
Yet darkly the bosom may treachery hide,
While lips are professing, "I'm on the Lord's side."

Who is there among us yet under the rod,
Who knows not the pardoning mercy of God?
Oh, bring to Him humbly the heart in its pride;
Oh, haste, while He's waiting and seek the Lord's side.

Oh, heed not the sorrow, the pain and the wrong,
For soon shall our sighing be changed into song;
So, bearing the cross of our covenant Guide,
We'll shout, as we triumph, "I'm on the Lord's side."`,
  },
  "gh-305": {
    cut: "a pilgrim and I'm a stranger",
    r: [
      ["The land of corn and wine", "I've reach'd the land of corn and wine"],
      ["Beulah land, sweet Beulah land", "O Beulah land, sweet Beulah land"],
      ["shining glory show", "shining glory shore"],
      ["life forever how", "life forever flow"],
      ["wHite-robed", "white-robed"],
    ],
  },
  "gh-306": {
    text: `I'm a pilgrim and I'm a stranger,
I can tarry, I can tarry but a night;
Do not detain me, for I am going
To where streamlets are ever flowing:

Refrain:
I'm a pilgrim and I'm a stranger,
I can tarry, I can tarry but a night.

Of that city, to which I journey,
My Redeemer, my Redeemer is the light;
There is no sorrow, nor any sighing,
Nor any tears there, nor any dying:

There the sunbeams are ever shining,
O my longing heart, my longing heart is there;
Here in this country, so dark and dreary,
I long have wander'd, forlorn and weary:`,
  },
  "gh-323": { cut: "O Holy Spirit, come" },
  "gh-324": {
    text: `O Holy Spirit, come,
And Jesus' love declare;
O tell us of our heavenly home,
And guide us safely there.

Our unbelief remove
By Thine almighty breath;
O work the wondrous work of love,
The mighty work of faith.

Come with resistless power,
Come with almighty grace,
Come with the long-expected shower,
And fall upon this place.`,
  },
  "gh-344": { cut: "left it all with Jesus, long ago" },
  "gh-345": {
    text: `O I left it all with Jesus, long ago;
All my sins I brought Him and my woe,
When by faith I saw Him bleeding on the tree;
Heard His still small whisper, "'Tis for Thee!"
From my weary heart the burden rolled away,
Happy day! happy day!

O I leave it all with Jesus, for He knows,
How to steal the bitter from life's woes;
How to gild the tear of sorrow with His smile,
Make the desert garden bloom awhile.
Then with all my weakness leaning on His might,
All is light! all is light!

O I leave all with Jesus, day by day;
Faith can firmly trust Him, come what may;
Hope has dropp'd for aye her anchor, found her rest,
In the calm, sure haven of His breast.
Love esteems it joy of heaven to abide
At His side! at His side!

Leave, O leave it all with Jesus, drooping soul;
Tell not half thy story, but the whole;
Worlds on worlds are hanging ever on His hand,
Life and death are waiting His command.
Yes, His tender, loving mercy makes thee room:
O come home! O come home!`,
  },
  "gh-357": { cut: "way is often rugged" },
  "gh-358": {
    text: `Our way is often rugged
While here on earth we roam,
And thorns are in the pathway:
But we are going home.

Refrain:
We're going, going,
Yes, we are going home;
We soon shall cross the river,
And be with Christ at home.

To Marah's bitter waters
We oft have murm'ring come,
But God the cup has sweetened;
And so we're going home.

When of the desert weary,
Our God His grace has shown,
By resting us at Elim,
With sweet foretastes of home.

With hunger often fainting,
We've made complaining moan;
But, fed by heavenly manna,
We still are going home.

Some stand to-day on Nebo,
The journey nearly done,
And some are in the valley;
But all are going home.`,
  },
  "gh-365": { cut: "and weary, lone and dreary" },
  "gh-366": {
    text: `Sad and weary, lone and dreary,
Lord, I would Thy call obey;
Thee believing, Christ receiving,
I would come to Thee to-day.

Refrain:
I am coming, I am coming,
Coming, Saviour, to be blessed;
I am coming, I am coming,
Coming, Lord, to Thee for rest.

Thou, the Holy, meek and lowly,
Jesus, unto Thee I come;
Keep me ever, let me never
From Thy blessed keeping roam.

Here abiding, in Thee hiding,
Seeks my weary soul to rest,
Till the dawning of the morning,
When I wake among the blest.

Be Thou near me, keep and cheer me,
Thro' life's dark and stormy way;
Turn my sadness into gladness,
Turn my darkness into day.`,
  },
  "gh-370": {
    text: `Sowing in the morning, sowing seeds of kindness,
Sowing in the noontide and the dewy eve;
Waiting for the Harvest, and the time of reaping,
We shall come rejoicing, bringing in the sheaves.

Refrain:
Bringing in the sheaves,
Bringing in the sheaves,
We shall come rejoicing,
Bringing in the sheaves.

Sowing in the sunshine, sowing in the shadows,
Fearing neither clouds nor winter's chilling breeze;
By and by the harvest, and the labor ended,
We shall come rejoicing, bringing in the sheaves.

Going forth with weeping, sowing for the Master,
Tho' the loss sustain'd our spirit often grieves;
When our weeping's over, He will bid us welcome,
We shall come rejoicing, bringing in the sheaves.`,
  },
  "gh-371": {
    text: `Soon shall we see the glorious morning,
Saints arise! saints arise!
Sinners, attend the notes of warning,
Saints arise! saints arise!
The resurrection day draws near,
The King of Saints shall soon appear,
And high His royal standard rear,
Saints arise! saints arise!

Hear ye the trump of God resounding,
Saints arise! saints arise!
Through all the vault of death rebounding,
Saints arise! saints arise!
To meet the Bridegroom, haste, prepare,
Put on your bridal garments fair,
And hail your Saviour in the air,
Saints arise! saints arise!

The saints who sleep, with joy awaken,
All arise! all arise!
Their beds of death are quick forsaken,
All arise! all arise!
Not one of all the faithful few
Who here on earth the Saviour knew,
But starts with bliss his Lord to view,
All arise! all arise!

Fast by the throne of God behold them,
Crowned with bliss! crowned with bliss!
See in His arms the Saviour fold them,
Crowned with bliss! crowned with bliss!
With wreaths of glory round their head,
No tears of sorrow now are shed,
In joy's full fountain all are led,
Crowned at last! crowned at last!`,
  },
  "gh-375": {
    text: `I am waiting for the morning
Of the blessed day to dawn,
When the sorrow and the sadness
Of this changeful life are gone.

Refrain:
I am waiting, only waiting,
Till this weary life is o'er;
Only waiting for my welcome,
From my Saviour on the other shore.

I am waiting: worn and weary
With the battle and the strife,
Hoping when the warfare's over
To receive a crown of life.

Waiting, hoping, trusting ever,
For a home of boundless love;
Like a pilgrim looking forward
To the land of bliss above.

Hoping soon to meet the loved ones
Where the "many mansions" be;
Listening for the happy welcome
Of my Saviour calling me.`,
  },
  "gh-377": {
    text: `When the King in His beauty shall come to His throne,
And around Him are gathered His loved ones, His own;
There be some who will knock at His fair palace door,
To be answered within, "There is mercy no more."

Refrain:
"I have never known you,
I have never, I have never,
I have never known you."

They had known whence He came, and the grace which He brought;
In their presence He healed, in their streets He had taught;
They had mentioned His name and their friendship professed;
But they never believed, for of them He confessed:

Now the righteous are reigning with Abraham there;
But for these is appointed an endless despair,
It is vain that they call: He once knock'd at their gate,
But they welcomed Him not; so now this is their fate:

O sinner, give heed to this story of gloom,
For the hour is fast nearing that fixes your doom;
Will you still reject mercy? still harden your heart?
O then, what will you do as the King cries—"Depart!"`,
  },
  "gh-379": {
    text: `Jesus is coming! sing the glad word!
Coming for those He redeemed by His blood,
Coming to reign as the glorified Lord,
Jesus is coming again!

Refrain:
Jesus is coming, is coming again!
Jesus is coming again!
Shout the glad tidings o'er mountain and plain!
Jesus is coming again!

Jesus is coming! the dead shall arise,
Loved ones shall meet in a joyful surprise,
Caught up together to Him in the skies,
Jesus is coming again!

Jesus is coming! His saints to release;
Coming to give to the warring earth peace;
Sinning and sighing, and sorrow, shall cease,
Jesus is coming again!

Jesus is coming! the promise is true,
Who are the chosen, the faithful, the few,
Waiting and watching, prepared for review?
Jesus is coming again!`,
  },
  // Stanza 4 is unreadable in every scan; it is left out rather than guessed.
  "gh-384": {
    text: `No works of law have we to boast,
By nature ruined, guilty, lost;
Condemned already, but Thy hand
Provided what Thou didst demand.

Refrain:
We take the guilty sinner's name,
The guilty sinner's Saviour claim;
We take the guilty sinner's name,
The guilty sinner's Saviour claim.

No faith we bring, 'tis Christ alone,
'Tis what He is—what He has done;
He is for us as given by God,
It was for us He shed His blood.

We do not feel our sins are gone,
We know it by Thy word alone;
We know that there our sins didst lay
On Him who has put sin away.

Because we know our sins forgiven,
We happy feel—our home is heaven;
O help us now as sons of God,
To tread the path that Jesus trod.`,
  },
  "gh-385": {
    text: `There is love, true love, and the heart grows warm,
When the Lord to Bethany comes;
And the word of life has a wondrous charm,
When the Lord to Bethany comes;
There is joy, glad joy, and a feast is spread,
When the Lord to Bethany comes;
For His heavenly voice brings to life the dead,
When the Lord to Bethany comes.

Refrain:
'Twas a happy, happy day, in the olden time,
When the Lord to Bethany came;
Open wide the door, let Him enter now!
For His love is ever the same!
His love is ever the same!
Open wide the door, let Him enter now!
For His love is ever the same.

There is peace, sweet peace, and the life grows calm,
When the Lord to Bethany comes;
And the trusting soul sings a sweet soft psalm,
When the Lord to Bethany comes;
There is faith, strong faith, and our home seems near,
When the Lord to Bethany comes;
And the crown more bright, and the cross more dear,
When the Lord to Bethany comes.`,
  },
  "gh-391": {
    text: `Sound the alarm! Let the watchman cry!
"Up! for the day of the Lord is nigh;
Who will escape from the wrath to come?
Who have a place in the soul's bright home?"

Refrain:
Sound the alarm, watchman! Sound the alarm!
For the Lord will come with a conquering arm;
And the hosts of sin, as their ranks advance,
Shall wither and fall at His glance.

Sound the alarm! Let the cry go forth,
Swift as the wind, o'er the realms of earth;
"Flee to the Rock where the soul may hide!
Flee to the Rock! in its cleft abide!"

Sound the alarm on the mountain's brow!
Plead with the lost by the wayside now;
Warn them to come and the truth embrace;
Urge them to come and be saved by grace.

Sound the alarm in the youthful ear,
Sound it aloud that the old may hear;
Blow ye the trump while the day-beams last!
Blow ye the trump till the light is past!`,
  },
  "gh-392": {
    text: `Beautiful morning! Day of hope,
Dawn of a better life;
Now in the peaceful hours we rest,
Far from earth's noise and strife.

Refrain:
Morning of resurrection joy,
Day when the Saviour rose,
Singing shall greet thy opening hours,
Singing shall mark thy close.

Beautiful morning! All the week
Waiteth thy welcome light,
Since thy first dawning, calm and clear,
Out of the darkest night.

Beautiful morning! Grief and pain,
Weeping before the tomb,
Fly at thy dawning, Jesus rose,
Jesus dispelled the gloom.`,
  },
  "gh-409": {
    text: `Saviour! visit Thy plantation;
Grant us, Lord, a gracious rain:
All will come to desolation,
Unless Thou return again.

Keep no longer at a distance;
Shine upon us from on high,
Lest for want of Thine assistance,
Every plant should droop and die.

Let our mutual love be fervent,
Make us prevalent in prayers;
Let each one, esteemed Thy servant,
Shun the world's enticing snares.

Break the tempter's fatal power;
Turn the stony heart to flesh;
And begin from this good hour,
To revive Thy work afresh.`,
  },
  "gh-410": {
    text: `Jesus, hail! enthroned in glory,
There forever to abide;
All the heavenly hosts adore Thee,
Seated at Thy Father's side.

There for sinners Thou art pleading,
There Thou dost our place prepare;
Ever for us interceding,
Till in glory we appear.

Worship, honor, power and blessing,
Thou art worthy to receive;
Loudest praises, without ceasing,
Meet it is for us to give.

Help, ye bright angelic spirits!
Bring your sweetest, noblest lays;
Help to bring our Saviour's merits,
Help to chant Immanuel's praise.`,
  },
};
for (const [id, f] of Object.entries(REBUILT)) {
  const had = HYMN_FIXES[id] ?? {};
  HYMN_FIXES[id] = f.text
    ? { ...(had.a !== undefined ? { a: had.a } : {}), ...f }
    : { ...had, r: [...(had.r ?? []), ...(f.r ?? [])], ...(f.cut ? { cut: f.cut } : {}) };
}
