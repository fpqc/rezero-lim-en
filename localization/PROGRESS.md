# Progress

- [x] **Textbox-fit recheck through project chapter 3.** Checked the prologue (0), tutorial (919), and Chapters 1–3 in translation order against the published English viewer.

Measured 39,137 text fields using the viewer’s font metrics and panel dimensions. Opened 40 representative story lines in English play mode to confirm the displayed strings, including the longest bodies by panel style, long nameplates and choice text. Opened the longest choice reply in each unit. Previously tightened lines at 1:12, 1:68, 1:90, 919002:75, 1016:237, 1026:118, 1049:25 and 2611:44 fit on playback.

| Unit | Original body overflows | Original nameplate overflows | Original choice caption overflows | Original choice reply overflows |
| --- | ---: | ---: | ---: | ---: |
| Prologue (0) | 0 | 0 | 0 | 0 |
| Tutorial (919) | 1 | 0 | 4 | 0 |
| Chapter 1 | 142 | 0 | 334 | 3 |
| Chapter 2 | 154 | 0 | 92 | 0 |
| Chapter 3 | 116 | 0 | 55 | 0 |

The [textbox-fit register](TEXTBOX_FIT.csv) keeps the baseline measurements for all 901 original overflows alongside the verified dimensions, font sizes and status. Width and height are rounded to whole logical pixels. Choice options are zero-based. All 901 entries now fit in the built viewer.

English choice captions now resize and wrap within the viewer’s label row. The caption fit check covered 1,149 unique published strings at both the standard and locked label widths. Tutorial playback confirmed “Stop the dragon carriage” fits at 919002:85 and still leads to 300088.

English narration and choice replies now shrink to fit when needed. The viewer measured all 413 registered narration bodies and all three registered replies with the full wording intact. Play mode confirmed narration at 919002:79, 1049:131, 2024:1 and 3022:70 and opened all three replies at 1002:295, 1010:159 and 1029:121. The smallest font sizes among the rechecked bodies and replies were 29 and 36.25 logical pixels, respectively.

Chapter 2 playback at 2031:106 confirmed that “Money!” fits beside its lock icon and rejects selection while locked. The viewer now applies the static lock animation once, which prevents a freeze when the option appears.

All 22 manifest units are complete on `localization/en` from upstream v1.2. Project coverage is 152,395/152,395 fields (100.00%), with zero Japanese fallback fields.

**Chapter 919 (Tutorial):** Section 919002, scene 1 has 152/152 validated dialogue and narration entries (100.00%). All 326 chapter fields are published. English playback passed for opening narration, text fit on line 75 (the longest dialogue body), and both choice captions at line 85. Selecting the dragon carriage reached line 300088 and recorded the English reply in the backlog.

**Source limits:** Section 919002, scene 1, lines 135, 138, 140 and 141 cut off in the release. English preserves the fragments. The word beginning 主人 at line 140 is rendered tentatively as “hero” in the villain’s address. Line 136 follows the release’s question お祝い？. No missing endings were reconstructed.

**Chapter 1 · A Day in the Capital:** All 155 scenes, 6,683 dialogue and narration entries, and 14,548 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Play mode passed for narration and dialogue in section 1001, both choice captions at line 3, the transition to line 116, and the English reply in the backlog. The published chapter title, text fit at 1026:118, 1016:237 and 1049:25, and the nameplate change at 1048:315–317 also passed. Clip adv_movie_10109 in section 1009 displayed its timed English subtitle and cleared it after playback.

**Source readings in 1014:** Scene 2, line 22 uses the recorded 糧 (“fuel”) for the XP joke. In line 30 the final cry is garbled and rendered as an extended plea for his life. Scene 3, line 56, option 0 ends after まだ in both the release and its recorded reply. The English ends at “still—”.

**Chapter 2 · A Week at the Mansion:** All 113 scenes, 7,824 dialogue and narration entries, and 15,845 localizable fields are published. Complete validation passed with zero Japanese fallback fields.

**Source reading in 2012:** Scene 51, line 130 cuts off midsentence in the release. The English preserves the cutoff.

**Editorial notes in Chapter 2:** Puck's utterance at 2031 scene 20, line 72 is unclear in the release and rendered as a brief vocalization. At 2033 scene 60, line 114, Subaru is cut off before he finishes the word beginning だい. The English leaves the thought unfinished. Dain (2023:5) and Meili (2023:50075) are provisional spellings.

**Chapter 2 QA:** English play mode passed in section 2041 for narration at 31, both captions at 35, the transition to 257, and the English reply in the backlog. In section 2611, the chapter title, narration fit at 44, both captions at 60, the transition to 63, and Reinhard’s nameplate passed. The narration at 2611:44 was shortened to fit after the first playback check. At 2064:162, clip adv_movie_11102 displayed its timed English subtitle and cleared it after playback.

**Chapter 3 · New Chapter 1: Prisoner 459, Subaru Natsuki:** All 69 scenes, 4,981 dialogue and narration entries, and 10,051 localizable fields are published. Complete validation passed with zero Japanese fallback fields. English playback confirmed the chapter title, narration fit at 3011:1, both invitation captions at 3011:28, the transition to 3011:31, and the English reply in the backlog. Zelga’s English nameplate and dialogue fit at 3051:292 also passed.

**Editorial notes in Chapter 3:** Count Keor, Rudar Iglesia, Zelga Iglesia, and Godorov are provisional spellings. Subaru’s comment about metal and lightning in 3022 scene 70 is presented as his own remembered claim.

**Chapter 4 · Chapter 3, Part 1: Disgrace and Disarray in the Capital:** All 69 scenes, 7,401 dialogue and narration entries, and 14,135 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Play mode passed for the title, narration fit at 4011:6, both choices at 4011:17, the branch to 4011:176, and the English reply in the backlog. Wilhelm’s nameplate and dialogue fit passed at 4102:116. At 4061:132, adv_movie_11702 displayed its timed English subtitle and cleared it after playback. The narration at 4011:6 was shortened to fit after the first playback check. Felt IF playback also passed for Reinhard at 4513:184 and Felt at 4514:74, including both English nameplates.

**Chapter 4 source readings:** The retained text of adv_movie_11302 (4023) carries fragments of Captain Marcos’s name. The cues in adv_movie_11704 and adv_movie_11706 are nameplates only, with a closing name fragment in adv_movie_11707 (4062). The retained cues in adv_movie_12005 (4091) and adv_movie_12102 (4102) are nameplates only. At 4012:187 the source assigns the line to Subaru although adjacent lines are Emilia’s. The original attribution is preserved. Lane, Schiller, Bosch, Conwood, and Ryushika are provisional spellings.

**Chapter 5 · Chapter 3, Part 2: Battle and Reunion on the Plains:** All 42 scenes, 5,182 dialogue and narration entries, and 9,643 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Play mode passed for the title, narration fit at 5011:1, both choice captions at 5011:63, the transition to 5011:64, the English reply in the backlog, and Ram’s nameplate and dialogue fit at 5021:61. The opening narration was tightened to fit the panel. Priscilla IF playback passed for Al at 5213:163 and Emilia at 5214:257, including both English nameplates.

**Chapter 5 editorial notes:** Frufoo (5042:46) and Kety Muttart (5213) are provisional spellings. The nameplate at 5112:149 uses 学生リーダー where the same speaker is introduced as 学者リーダー. English uses “Lead Scholar” for both. Al’s command at 5213:163 preserves “Domain” without explaining his ability.

**Chapter 6 · New Chapter 2: A Life of Atonement in Another World from Zero:** All 44 scenes, 5,137 dialogue and narration entries, and 9,188 localizable fields are published. Complete validation passed with zero Japanese fallback fields. English playback passed for the title, opening narration fit at 6011:1, both choice captions at 6011:68, the branch to 6011:69, the English reply in the backlog, and Rem’s nameplate at 6011:5. The opening narration was tightened to fit. The Elsa and Ferris endings also passed for dialogue fit and English nameplates at 6163:113 and 6263:127.

**Chapter 6 editorial notes:** Degilta (6022:129), Bichito (6041:117), Ribark (6051:29), Majira (6051:105), Zeam (6053:33), and Molgar (6042:431) are provisional spellings. The loot house password at 6021:8 reads 貫き where 1021:15 reads 青き. English follows the Chapter 6 text and preserves the remaining password responses. The broken exchange at 6064:54–56, 6163:44–45 and 6263:39–40 reflects Subaru and Petelgeuse sharing the line attribution.

**Chapter 7 · OVA 1: Memory Snow:** All 27 scenes, 1,990 dialogue and narration entries, and 4,018 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Playback passed for the chapter title, narration fit at 7011:1, both choice captions at 7011:134, the branch to 7011:146, the reply in the English backlog, and Roswaal’s English nameplate at 7012:74. The opening narration was tightened after the first playback check.

**Chapter 7 editorial notes:** Subaru’s mock English at 7011:2–10 uses grandiose English and casual asides. The nickname “Subawaal” combines Subaru and Roswaal at 7014:108. “Mana season” renders 発魔期. Mimi reverses the syllables of the Japanese word for a draw at 7412:15, rendered as “a ward.”

**Chapter 8 · New Chapter 3: Elegy for the Dog Devil:** All 49 scenes, 6,890 dialogue and narration entries, and 12,189 localizable fields are published. Complete validation passed with zero Japanese fallback fields.

**Chapter 8 playback:** The published title, opening narration fit at 8011:1, both choice captions at 8012:87, the branch to 8012:205, the English reply in the backlog, and Rem’s English nameplate at 8011:10 passed in the viewer. The True-route epilogue passed for narration fit at 8314:1 and Tarco’s nameplate and dialogue fit at 8314:32. The epilogue opening was shortened to fit after the first playback check.

**Chapter 8 editorial notes:** “Tarco,” “Melio Agama,” “Lobos Highlands,” “Zergev,” “Belushi,” “Colleen,” and “Eshir” are provisional spellings. At 8042:82 the source calls the felled soldier a Demi-Human Alliance soldier, but 8042:77–79 identifies him as Royal Army. English uses “the soldier.” At 8044:32, “3·8 Knight” preserves the notation without interpreting it. The realization at 8045:159 keeps the pun on Madara and mottled fur. The siege lasts nine years at 8053:21, and the war is called eight years at 8013:131. Both readings are preserved. The cutoff at 8057:34 is retained. Additional provisional spellings include Tarco Urlaat, Poa, Lott, Shabel Plains, and Castool. In 8311:90–91 the two titles sound identical in Japanese. English has Poa hear “Devil” and assume Madara means the Sword Devil.

**Chapter 9 · New Chapter 4: Subaru the Great Detective:** All 41 scene listings, 179 section-level notice and synopsis bodies, and 347 localizable fields are published. Complete validation passed with zero Japanese fallback fields. The release contains scene labels and outlines for the Main Story, Ram IF, and Reinhard main-story variant. Playback passed for the chapter title, release notice at 9011:1, and synopsis fit at 9011:6.

**Chapter 9 editorial notes:** Reginald Turner, Marlock, Cordelia, and Morse are provisional spellings. The wordplay in the titles at 9031 and 9032 is rendered as “Elementary Ronpa” and “A Straightforward Turnabout.” Outline headings can differ from their scene listings, as at 9024 and 9211. Both labels are preserved in their respective fields.

**Chapter 910 · Re:Zero Lost in Memories: Summer Party!:** All 24 scenes, 1,713 dialogue and narration entries, and 3,340 localizable fields are published. Complete validation passed with zero Japanese fallback fields.

**Chapter 910 playback:** Play mode passed for the chapter title, narration fit at 910028:1, both choice captions at 910021:16, the branch to 910021:100017, and the English reply in the backlog. Rem's nameplate and dialogue fit passed at 910028:18. The epilogue passed for narration at 910011:1, Roswaal's nameplate and dialogue fit at 910011:54, and Subaru's closing line at 910011:132.

**Chapter 910 editorial notes:** “Rozzie” renders Subaru's casual nickname for Roswaal. The two ship names are “Go Get 'Em, Volcanica” and “Run Like the Wind, Astrea” (910025:24). Daisukiyaki, busha fruit, Torgalodon, and Torgaprion are provisional spellings. The “Barusu” and eye gag at 910003:68–72 and Subaru's scrambled words at 910023:100056 are preserved.

**Chapter 911 · Short Stories:** All 224 scenes, 4,749 dialogue and narration entries, and 9,736 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Play mode passed for the chapter title, Emilia's nameplate and dialogue at 911123:1, and the event notice at 911123:5 after a fit edit. The May farewell passed at 911151:1, 108–109, and 111, including Shion's nameplate, the line transition, and the English backlog.

**Chapter 911 editorial notes, opening stories:** “Tamperer” and “Oblivion Spirit” are provisional for 改竄者 and 忘霊 (911188:9–12). Griffaret and Chocolata are provisional creature names (911071:9 and 911148:7–8). “Realm Quests” abbreviates the Realm of Recollection mode in timed event notices. Julius’s line at 911216:3 and Wilhelm’s lines at 911154:11–12 reuse the earlier English readings where the memories echo the original scenes.

**Chapter 911 editorial notes, spring and summer:** Hero Emilia class names are Hero, Gadabout, Dancer, and Priest (911184 and 911196). The second-anniversary countdown is authored eight days out through the main show. At 911007:11, Luva, Fne, and Mira preserve Typhon's nicknames. The phrasing at 911162:6–11 keeps both Lyra's insult and Tisera's celebratory reading. The shout at 911039:4–7 uses a drawn-out “home” to preserve Rem's call and response. Tamaya is kept as Subaru's fireworks call at 911198:10.

**Chapter 911 editorial notes, final stories:** The previews use Heart-Pounding Amusement Park Date!! and Heart-Pounding☆Hollow Panic! (911067 and 911160). Marontale, Puckoo Land, Puckoo Kitty, and Love 'n' Kill are provisional (911067 and 911218). San-Kyuu remains phonetic when the cast does not understand the name (911047 and 911102). Tisera's “thenk you” and Alcor's correction preserve the repeated exchange at 911151:63–64 and 85–86. Shion promises to explain her name once they know they can leave safely (911151:96–111).

**Chapter 912 editorial notes:** The Altered are re-creations whose existence has been rewritten. Shion distinguishes them from their controller at 912025:8, clarifying the provisional “Tamperer” used in 911188:9. Od is the power of the soul (912005:13–15), and El Musa is provisional (912005:74). Kof is provisional for the local coffee-like drink (912022:13). The flower meanings of the name Shion are given at 912002:75–104. The recounted dialogue at 912003:81–84 follows the matching Chapter 6 lines. Tisera uses “thenk you,” echoed in the Chapter 911 farewell.

**Chapter 912 · Realm of Recollection Quests:** All 47 scenes, 3,972 dialogue and narration entries, and 7,517 localizable fields are published. Complete validation passed with zero Japanese fallback fields. English playback passed for the chapter title and narration at 912029:1, and for Shion at 912029:4. The final quest at 912034 passed the dialogue fit and nameplate checks for Lyra at 37 and Shion at 118, the transition from 117 to 118, and the English backlog.

**Chapter 913 · Heart-Pounding Amusement Park Date!!:** All 35 scenes, 3,292 dialogue and narration entries, and 6,381 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Playback passed for the title and opening narration at 913018:1, both choice captions at 913016:98, the second choice and transition to 100099, its English reply in the backlog, and Rem's dialogue and nameplate at 913030:3.

**Source readings in 913:** The Marontale title changes from Count (913019:64) to Marquess (913030:13 and 913025:22, among others). English follows the individual source records. Episode titles retain the source's 20A on Rem's route and 20B on Ram's route. The provisional Sawenge and Prette Porte spellings are logged in the glossary. The interlude's empty Puckoo Kitty costume follows its source even though Ferris previously used the costume.

**Chapter 914 · Heart-Pounding☆Hollow Panic!:** All 33 scenes, 2,349 dialogue and narration entries, and 4,579 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Playback passed for the title and opening narration at 914002:1, both choice captions at 914025:76, the alternate transition to 100079 and its English backlog reply, and Rem's nameplate and dialogue at 914024:46. Edwow's farewell at 914011:21 and 99–100 passed dialogue fit, nameplate, transition, and backlog checks.

**Editorial notes in 914:** Chosmak retains the sound of Edwow's apology, with its meaning given at 914011:51–58. Edwow, Barbaros, and Torgaprios are provisional. The Crown's public domain (914029:30) differs from the Public Waterfall outside national boundaries (914027:36–37). Crusch's Divine Protection of Wind Indication follows the earlier chapters (914020:84 and 914008:17). Chapter 913 used the variant Wind Reading (913002:56–57 and 913001:55, among others).

**Chapter 915 · Chocolate Paradise!:** All 26 scenes, 2,701 dialogue and narration entries, and 5,332 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Churo's reunion at 915016:125 and 127–128 passed play mode checks for dialogue fit, the Masked Man and Churo nameplates, the transition, and the English backlog.

**Editorial notes in 915:** Churo, Namon, Bitter, Sours, Cream, and Lettrois Village are provisional spellings. The local honey-chestnut bun and Subaru's proposed Mont Blanc retain different names. The Pure White Sweet is Namon's stiroberry shortcake. Churo's final entry combines it with chocolate cake (915003 and 915016).

**Chapter 916 · Hero Emilia: Land of Sky, Dreams, and Hope:** All 28 scenes, 2,260 dialogue and narration entries, and 4,426 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Playback passed for the title, opening narration at 916001:1 after shortening for fit, both poker choices at 916011:53, the alternate transition to 100054 and English backlog reply, and Shion's closing dialogue and nameplate at 916025:153.

**Editorial notes in 916:** This is the second Hero Emilia event in story order. Chapter 917, first in story order, follows it in the manifest. Count Bron and Pahupa Crystal are provisional. The count's nameplate alternates ブロン伯爵 and プロン伯爵 for the same speaker (916010:86–97); both use Count Bron in English. The scene synopsis at 916017:1 trails off in the release.

**Chapter 917 · Hero Emilia: The Party Assembles:** All 16 scenes, 1,268 dialogue and narration entries, and 2,535 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Playback passed for the title, opening narration at 917006:1, both throne-room choices at 917006:71, the alternate transition to 100073 and English backlog reply, and Beatrice's dialogue and nameplate at 917022:22.

**Editorial notes in 917:** This event precedes 916 in story order. The second half of Episode 11 is listed as 11-1 in the Japanese labels for 917022. English uses 11-2 to match its part number and position after 917013. The spelling slip in King Roswaal's strategy-guide reference remains in 917006:65 and 101 so Subaru's correction at 66 still follows. The song at 917011:162648–123279 preserves music cues and vocal roles.

**Chapter 918 · Showdown with the Sword Saint?! Lost in Memories All-Star Ballgame!:** All 20 scenes, 2,183 dialogue and narration entries, and 4,294 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Playback passed for the title, opening narration at 918009:1, both pinch-hitting choices at 918006:22, the alternate transition to 100023 and English backlog reply, and Reinhard's line and nameplate at 918016:139.

**Editorial notes in 918:** Giant Killers, Me and Baseball, Us and Baseball, and Baseball with Everyone retain the names and progression of the teams and Reinhard's memory. The one-player side cannot reach base. The balk and intentional-walk exchanges (918017:49–96) follow the game's special rules. Line 918016:175 repeats the call from 43, including the first-out count, in the release. The localized text preserves it.

**Chapter 920 · Transcendent Re-enactment:** Both scenes, 149 dialogue and narration entries, and 305 localizable fields are published. Complete validation passed with zero Japanese fallback fields. Playback passed for the title, Reinhard's line and nameplate at 920001:1, and Emilia's nameplate, dialogue fit, transition, and English backlog at 920002:3–4. The section labels use The Sword Saint's Aid, Sword Dance of Conviction, and Angel in Nightwear as the card titles.

**Shared resources:** All 13,479/13,479 fields are validated and published, including interface and prefab text, gallery and card voice labels, Home voice subtitles, and Home character text.

**Translation checkpoint:** No outstanding localizable fields. The dialogue ledger has no active scenario.

**Order:** 0 → 919 (tutorial) → 1–9 → 910–918 → 920. The short tutorial establishes UI vocabulary early. Chapters 1–9 follow the viewer's story numbering; 9 preserves notices and synopses. Keep the paired hero Emilia events 916 and 917 in sequence. Shared home, gallery and UI assets follow the chapter queue in a separately scoped pass.

**Clip fragment:** In section 1009, adv_movie_10109 cue 0 begins mid-utterance. The English preserves a fragment before Subaru’s promise in cues 1–2.

**Source readings in 1004:** Scene 52, line 502 option 0 retains the source caption “A” with “Poison” as the separate reply. Clip adv_movie_10202 cues 0–3 contain only fragments of Ton’s nameplate.

**Source reading in 1015:** Scene 6, line 155 uses 夢 where the surrounding gardening dialogue and the following scene use 芽 for the sprouts. The English follows that context.

**Layout edit in 1049:** Scene 16, line 25 uses the fighters’ names without their titles to fit the three-line narration panel.

**Clip fragments in 2055:** adv_movie_10901 includes incomplete nameplates and dialogue; adv_movie_10902 cue 1 contains an incomplete protest. The English preserves the cutoffs.

**Editorial notes in 2712:** Ravunkil (7040) and Saldoftein (7050) are provisional romanizations. The brief decline at 7040:69 reads like Subaru’s reply, but the release assigns it to Roswaal. The English keeps that nameplate.

**Source reading in 2025:** Scene 9070, line 194 has stray syllables at both ends. The English follows the clear condition about finding a place with few people and retains the trailing pause.

**Editorial notes in Petra IF:** The village chief is Milde Arlam (2511:287). The nameplate changes from ミルデ to ミルテ in 2814:131–135, where her role, voice and mannerisms identify the same speaker. The English uses Milde throughout. The cloth name lusilk (2812:54) is provisional.

**Shared playback:** Final playback passed for Emilia’s Home tap subtitle and matching voice clip, the Gallery card title and English card voice menu, the Home character menu, and Bordeaux’s unvoiced tap quote. Both tested Home lines fit the ordinary speech balloon. The playback check prompted a shorter English subtitle for Emilia. Bordeaux Zellgef is a provisional full-name spelling. For Emilia’s ASR, `emilia_nemaki03/touch/6/t` reads タン as the affectionate ending “-tan”; `emilia_queen01/noon/0/t` reads the garbled 無駄なら as an invitation to eat if the listener is free. The shop name in `emilia_magical01/idle/2/t` remains uncertain.

**Home voice source readings:** The saved Japanese is unchanged. Ram’s `ram_hood01/touch/1/t` appears to describe matching wavelengths and mana affinities. Reinhard’s `reinhard_sports01/touch/2/t` uses “nine-way player” for his baseball pun. The wording of Crusch’s armor blessing at `crusch_armor01/touch/6/t` is unclear, so the English gives the protective effect without naming a specific blessing.

**Other Home voice source readings:** The ASR in Priscilla’s `priscilla_2022swimsuit01/touch/2/t` is read as a reference to Hollows, in keeping with the Great Waterfall story. `priscilla_nemaki01/touch/2/t` uses the contrast between elegance and wildness, with some words unclear. The exact insult in `priscilla_xmas01/touch/1/t` is uncertain. Petelgeuse’s `petelgeuse01/touch/4/t`, `touch/6/t`, and `present/0/t` use the recurring language of bestowed love and favor where the ASR is garbled. Garfiel’s “palmals” at `garfiel01/idle/1/t` and Daphne’s “Chu-Chu” at `daphne01/christmas/0/t` are provisional. Plum’s `green01/touch/5/t` preserves the ridged ten-yen coin in the ASR.
