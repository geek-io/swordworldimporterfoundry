# Sword World Importer for Foundry VTT

A Foundry VTT v14 module for the [Sword World 2.5](https://github.com/IIP0CTOy/sw25-ru) system (`sw25-ru`). It is a compendium **importer**, **builder** and **browser**: give it your own PDFs, JSON, spreadsheets or text, and it sorts what it finds into compendium folders, ready for making characters and monsters and for play.

**No book text or book art is included.** You import from files you own, and everything stays in your world.

- Module by: Geek IO Dev Team

[Official Geek IO Discord Link](https://www.geek-io.net/discord)  

All my work is always free, but a little bit of help is always appreciated!  
<a href="https://patreon.com/geekioshow"><img src="assets/Patreon-Logo.png" alt="All my work is always free, but a little bit of help is always appreciated" width="240"></a>

**Installing:** in Foundry, go to *Add-on Modules › Install Module* and paste this manifest URL:

```
https://github.com/geek-io/swordworldimporterfoundry/releases/latest/download/module.json
```

Then enable **Sword World Importer** in *Manage Modules* of a world that uses the Sword World 2.5 system.

**Importing a book** (GM):

1. Open the *Compendium* tab and press **Import**.
2. Drop your files, for example the *Sword World Primer 2026 V2* PDF, and press **Read files**. PDF, JSON, CSV, Excel, Word, HTML, Markdown and plain text all work, and you can paste text.
3. Look through the list. Untick what you do not want, and use the quill to check or correct an entry.
4. Press **Import**. The entries go to the book's own folder in the *Compendium* tab.

**Where things go.** Everything is sorted by book, then by Foundry type, then by subtype and further down:

```
Core Rulebook I
├── Spells › Truespeech › Level 1
├── Weapons › Swords › Rank B
├── Monsters › Barbarous › Level 2
└── …
Epic Treasury
├── Items › Potions
├── Monsters › Mounts › Animals › War Horse
└── …
Character creation
```

The name of the book is the one in the *Book* box in step 3, so you can change it before importing. *Character creation* holds copies of the classes, races, feats, checks and techniques of all your books, because the system's character wizard only looks in compendiums with those names. The module keeps them up to date by itself. Change entries in the book's folder, not there.

Importing the same book again replaces its entries but keeps their links. Turn that off in step 3 to leave existing entries alone. If an older version read something wrongly, the last step lists what is left of it and offers to delete it. Nothing is deleted until you press the button.

**Making characters and monsters.** *Create character* in the browser opens the system's own wizard, which picks up the imported classes, ancestry abilities, feats and checks. **Build a monster** opens a form for a monster of your own. Drop a monster on it to start from that one, or drop spells, feats and items to add them as skills and loot.

**Browsing.** Press **Browse Sword World** in the *Compendium* tab to search by name, book, type and level. Drag entries onto sheets or the map, give items to a character, or copy anything into the world. Players can browse too, but the monster, table and rules compendiums start hidden from them. You can change that in each compendium's ownership settings.

**Good to know**

- Scanned PDFs without readable text need text recognition (OCR) first.
- Core Rulebook I prints spell levels and the ready-made character sheets only as pictures. The module knows them for that book. In another book of the same layout, spells it does not know are imported as level 1 with a warning.
- Epic Treasury prints each mount with one line per level. Every line becomes a creature of its own, for example *War Horse (Level 5)*. A weapon with several grips is one entry for each grip.
- In Monstrous Lore, the values of *Revenant*, *High Revenant* and *Magireplica* that depend on another creature (printed as ※) are 0 with a warning. Fill them in for the creature you make.
- The Primer does not print spell levels, so its spells are imported as level 1.
- The Primer's *Martial Artist* is the class the system calls *Grappler*. It is imported under that name so that its automation works.
- The system has Power Table rows only for 0, 10, 20 and so on. The module adds the rows printed in your book, so that a weapon with power 17 rolls correctly. This needs the module to stay enabled.

**More:** [JSON and table formats](docs/json-format.md) · [Testing](docs/testing.md) · [Icon credits](ICON-CREDITS.md)

**Licences.** The module's code is under the [MIT License](LICENSE). Icons are from [RPG-Awesome](licenses/RPG-Awesome-BSD-2-Clause.txt) by Daniela Howe and Ivan Montiel (BSD 2-Clause "Simplified" License) and [game-icons.net](licenses/Game-icons-CC-BY-3.0.txt) (CC BY 3.0), see [Icon credits](ICON-CREDITS.md). PDFs are read with [PDF.js](vendor/pdfjs/LICENSE) (Apache License 2.0). This is an unofficial fan project. *Sword World* belongs to its respective owners.

# v 0.2.2

**Monster books import as monsters.**

- **Monstrous Lore.** *Sword World 2.5 - Monstrous Lore* gave only lore pages before, because its stat blocks stand in two columns and label the attack table differently from the Core Rulebook. All 401 monsters are now creatures with their level, attacks, sections, HP and MP, unique skills, loot and description. Skills that a chapter gives to all of its creatures, such as those of the undead, are added to each of them.
- **Daemons, golems and familiars.** The daemons' action charts are roll tables. Golems list their materials and enhancing items.
- **Druid and Daemonologist.** Both classes and their 109 spells are in, with the right levels. Before, spells that stand side by side in the book ran together.
- **Pictures.** 75 monsters get their picture from the book.
- **Cleaning up.** After you import a book again, the last step lists entries of that book that are no longer found in it, such as the old lore pages, and offers to delete them. Entries you made or changed by hand are not ticked.

# v 0.2.1

**The book is the top folder, and Epic Treasury can be imported.**

- **Folders.** Each book's folder is now at the top of the *Compendium* tab. The *Sword World Importer* folder is gone, also for copies in the world. Folders from v 0.2.0 are moved when the GM opens the world, and links to their entries keep working.
- **Epic Treasury.** *Sword World 2.5 - Epic Treasury* gave only one page of text before, because its headings are pictures and its item boxes use other labels than the Core Rulebook. The module now takes the headings from the PDF's bookmarks and gives 1,004 entries: weapons, armor, accessories, items, mounts at every level, treasure and other dice tables, and the rules text.
- **Pictures** of Epic Treasury's items and mounts are cut out of the page where the book shows one.
- **Weapons, armor and items** of the big tables also get the full description, look and era from the item's own box further on in the book.
- **Rules text** of both big books leaves out the printed table of contents.

# v 0.2.0

**Core Rulebook I and books laid out like it, and folders by book.**

- **New layout: the Core Rulebooks.** The importer now reads *Sword World 2.5 - Core Rulebook I* and books with the same page layout: classes (including Grappler), races, spells with their Power Tables, combat feats, skill checks, weapons, armor, accessories, items, monsters with their skills and loot, background and dice tables, the ready-made characters (including the Lykant Boxer) and the rules text. Before, this book gave 5 entries. It now gives 654.
- **Folders by book.** Each book has its own folder, with one compendium for each Foundry type, and folders for the subtype and level, rank or god inside. *Copy into the world* uses the same order.
- **Moving older imports.** When the world is opened, the GM is asked once whether entries imported with v 0.1.0 may be moved into the new folders. Four headings of Core Rulebook I that v 0.1.0 mistook for feats and tables are removed in that step. Links to moved compendium entries have to be made again.
- **Character wizard.** It lists the entries of all your books. The module keeps the compendiums it needs in *Character creation*.
- **Pictures** of the Core Rulebook's weapons, armor, monsters and characters are cut out of the page.
- **Ready-made characters** get their feats and every spell their class levels give them.
- **Browser.** Accessories can be filtered by where they are worn, feats by active, passive and automatic.

# v 0.1.0

**First version.** Importer, builder and browser for the Sword World 2.5 system.

- **Importer.** Reads PDF, JSON, CSV, Excel, Word, HTML, Markdown and pasted text. Finds classes, ancestry abilities, languages, combat feats, techniques, skill checks, weapons, armor, items, spells, monsters, characters, roll tables and rules text, and shows them for review before anything is written.
- **Sword World Primer 2026 V2.** The importer knows the layout of the Primer: character sheets, equipment cards with their Power Tables and critical values, monster sheets, spells, feats, backstory tables, rules and the scenario.
- **Pictures from your PDF.** Items, characters and monsters use the art printed next to them. Everything else gets an icon from game-icons.net.
- **Builder.** Forms for thirteen kinds of entries, including monsters with several parts, unique skills and loot.
- **Browser.** Search and filters across every Sword World compendium, with preview, drag and drop, *Give to a character* and *Copy into the world*.
- **Automation.** Feats, ancestry abilities, spells and monster weaknesses get the system's bonuses and effects where the printed wording is clear.
- **Power Table rows** that the system does not have are added from the imported book.
