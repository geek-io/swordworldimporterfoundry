# Testing

What has been checked for v 0.2.4, and what has not. Counts of the library are from v 0.2.3.

**Automated tests** (`node --test tests/core.test.mjs`, Node 22): CSV, Excel, Word, HTML, Markdown, loose JSON and Foundry exports, every builder form, multi-part monsters, Power Table recognition, the interface texts, a made-up book in the Core Rulebook layout, the folder order, headings from bookmarks and item boxes as in Epic Treasury, stat blocks in two columns and action charts as in Monstrous Lore, gear lists with a Power Table for each weapon, starting languages, matching picture files by name, and a character sheet read from a picture. 19 of 19 pass.

**The library of 94 PDFs** (v 0.2.3): every book was read without an error and gives 8,452 entries, not counting those read with OCR. The entries were looked over by kind and book, not one by one.

| Kind | Entries | Kind | Entries |
| --- | --- | --- | --- |
| Monsters | 1,400 | Class abilities | 421 |
| Spells | 1,347 | Non-player characters | 297 |
| Weapons (each grip is one) | 1,159 | Roll tables | 249 |
| Items | 1,138 | Armor and shields | 210 |
| Journals | 894 | Ancestry abilities and languages | 203 |
| Combat feats and techniques | 577 | Characters | 48 |
| Accessories | 445 | Classes and checks | 64 |

Core Rulebook II, Magus Arts and Barbarous Rage were also imported through the window in Chromium, with stand-ins for the Foundry client. The Primer, Core Rulebook I, Epic Treasury and Monstrous Lore still give every entry they gave in v 0.2.2.

**OCR**: the 14 sample characters of Core Rulebook III, the sheets of Arcane Relic, the four sample characters of Tales of the Dragon's Remains Blade, the cards of the Starter Set and a scanned PDF. Names, classes and levels are right on nearly all of them. Single scores and names of feats or gear are misread now and then. 281 of 285 token files find their monster by name.

**Pages where something is in the way** (v 0.2.4), in Chromium with stand-ins for the Foundry client: *Vice City* gives its 122 entries with `subarray` added to every list, with another copy of PDF.js on the page, and with background workers blocked in part or completely. Twelve pictures are imported with OCR working, blocked, without its language file, and with one picture that never comes back. v 0.2.3 failed or stopped in these cases. Which module adds `subarray` on the server that reported it is not known.

**Known gaps**: *Classes Breakdown* could not be downloaded and was not tried. A few stat blocks in unusual layouts stay text in the journal, for example in Bellfishers and Eris.

**Sword World Primer 2026 V2**, read and imported by the real module code in Chromium, with stand-ins for the Foundry client: 129 entries, 0 errors. Importing the same book again replaced all 129 and kept their ids. The browser, preview, builder, *Create in the world*, *Give to a character* and *Save as JSON* were clicked through in the same test.

**Sword World 2.5 - Core Rulebook I**, read, imported and imported again in the same way: 654 entries, 0 errors, same ids the second time. Compared with the book's own indexes, all 103 spells, all 47 combat feats and all monsters are there.

| Kind | Entries | Kind | Entries |
| --- | --- | --- | --- |
| Classes | 11 | Accessories | 63 |
| Racial abilities | 12 | Items | 95 |
| Languages | 12 | Spells | 103 |
| Combat feats | 47 | Monsters | 61 |
| Skill checks | 37 | Characters | 7 |
| Weapons (each grip is one) | 146 | Roll tables | 13 |
| Armor and shields | 25 | Rules and scenarios | 22 |

The spell levels and the seven character sheets are pictures in this book and were typed over by eye.

**Sword World 2.5 - Epic Treasury**, read and imported in the same way after Core Rulebook I: 1,004 entries, 0 errors. All 286 names in the book's 262 item boxes have an entry. The 46 entries with a picture were looked at one by one.

| Kind | Entries | Kind | Entries |
| --- | --- | --- | --- |
| Weapons (each grip is one) | 310 | Mounts (each level is one) | 97 |
| Armor and shields | 74 | Roll tables | 19 |
| Accessories | 152 | Rules | 14 |
| Items | 338 | | |

**Sword World 2.5 - Monstrous Lore**, read and imported in the same way over an import of v 0.2.1: 582 entries, 0 errors, same ids the second time. All 401 rows of the book's index of monsters by level have a creature. The index and the stat block give different levels for Blood Swamp, Caron and Dreadbar; the stat block is used. The 24 lore pages and run-together spells left from v 0.2.1 were listed and deleted, and a page made by hand was kept. The 75 pictures were looked at one by one. The spell levels are pictures in this book and were typed over by eye; Mud Spot, Ash Burn and Sandstorm have none and are imported with a warning.

| Kind | Entries | Kind | Entries |
| --- | --- | --- | --- |
| Monsters | 401 | Roll tables (action charts) | 37 |
| Spells | 109 | Items | 12 |
| Classes | 2 | Weapons | 3 |
| Rules | 18 | | |

**Moving v 0.2.0 folders** out of the *Sword World Importer* folder was tried with four compendium folders and a world folder: all were moved to the top, and the empty folder was removed.

**Moving v 0.1.0 imports** was tried with the 141 entries of the first version's test: all were moved, and the shared compendiums were left empty and removed.

Sword World Primer 2026 V2:

| Kind | Entries | Kind | Entries |
| --- | --- | --- | --- |
| Classes | 8 | Items | 9 |
| Ancestry abilities | 5 | Spells | 9 |
| Languages | 10 | Monsters | 4 |
| Combat feats | 12 | Characters | 4 |
| Skill checks | 38 | Roll tables | 3 |
| Weapons | 6 | Rules and scenarios | 16 |
| Armor and shields | 5 | | |

**Foundry v14.371 data rules.** All 8,452 documents of the 94 books, the ones made from pictures, and in v 0.2.2 the builder forms and the wizard copies, were accepted by Foundry's own document classes in strict mode, with the item and actor types of `sw25-ru` 2.4.1-ru.12.6.

**Release zip.** Opened and unpacked with `unzipper` 0.12.5, the library and version Foundry v14.371 installs packages with. It fails with `FILE_ENDED` on a zip comment longer than 58 characters, which `git archive` writes when given a commit of this repository.

**Not checked yet**

- Using the module inside a running Foundry world: the windows in Foundry's own styling, the character wizard with the imported compendiums, rolls with the added Power Table rows, and automation of the imported feats and spells.
- ytsheet monster exports.
