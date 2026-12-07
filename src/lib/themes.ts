/**
 * Theme word families for the theme profiles (radar chart). Imported by scripts/build-insights.mjs
 * and the browser, so keep it plain JavaScript syntax. Each theme is scored per book as uses of
 * its words per 10,000 words. The families are ours: simple, transparent word lists, shown on the
 * page so readers can see what was counted.
 */
export const THEMES = [
  { id: "faith", label: "Faith", words: ["faith", "believe", "believed", "believeth", "belief", "trust", "hope"] },
  { id: "repentance", label: "Repentance", words: ["repent", "repentance", "repented", "repenteth", "forgive", "forgiveness", "forgiven"] },
  { id: "covenant", label: "Covenant", words: ["covenant", "covenants", "covenanted", "oath", "promise", "promised", "promises"] },
  { id: "law", label: "Law", words: ["law", "laws", "commandment", "commandments", "statutes", "ordinances", "judgments"] },
  { id: "prophecy", label: "Prophecy", words: ["prophecy", "prophesy", "prophesied", "prophet", "prophets", "vision", "visions", "revelation", "revelations"] },
  { id: "christ", label: "Christ", words: ["christ", "jesus", "redeemer", "messiah", "savior", "saviour", "lamb"] },
  { id: "worship", label: "Worship", words: ["temple", "altar", "sacrifice", "sacrifices", "offering", "offerings", "worship", "pray", "prayer", "prayed"] },
  { id: "joy", label: "Joy", words: ["joy", "rejoice", "rejoiced", "rejoicing", "glad", "gladness", "happy", "happiness"] },
  { id: "sorrow", label: "Sorrow", words: ["sorrow", "sorrows", "mourn", "mourned", "mourning", "weep", "wept", "grief", "affliction", "afflictions"] },
  { id: "war", label: "War", words: ["war", "wars", "battle", "battles", "sword", "swords", "army", "armies", "slain", "fought"] },
];
