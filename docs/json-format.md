# JSON and table formats

The importer reads these structured files. PDFs, Word, HTML, Markdown and plain text need no special layout, but clear headings and `Label: value` lines give the best results.

## The module's own format

*Save as JSON* in the importer writes this format, so the easiest way to see every field is to save an import and open the file.

```json
{
  "format": "swordworldimporter",
  "source": "My Book",
  "entries": [
    { "kind": "weapon", "name": "Test Blade", "category": "sword", "weaponType": "blade", "usage": "1H", "rank": "B", "minStr": 10, "accuracy": 0, "damage": 1, "power": 10, "crit": 10, "price": 100, "text": "A short description." },
    { "kind": "monster", "name": "Test Beast", "level": 2, "classType": "Animal", "obscurity": 5, "vulnerability": 9, "initiative": 10, "move": "12/-", "fortitude": 4, "willpower": 3,
      "parts": [{ "name": "Fangs", "hit": 3, "damage": 2, "dodge": 3, "defense": 1, "hp": 18, "mp": 8 }],
      "abilities": [{ "name": "Pounce", "kind": "main", "text": "What it does." }],
      "loot": [{ "roll": "2-9", "text": "Fur (20G)" }] }
  ]
}
```

Kinds: `class`, `raceability`, `language`, `feat`, `technique`, `check`, `weapon`, `armor`, `accessory`, `gear`, `spell`, `monster`, `character`, `table`, `journal`.

- `kind` in a monster ability is `constant`, `main`, `aux`, `prep` or `decla`. The first entry in `parts` is the core part.
- `power` is the power rating. `powerTable` is the printed row for results 3 to 12, needed only for ratings the system has no row for.
- `race` on `raceability` and `language` is the ancestry name. The character wizard uses it to find them.

## Loose JSON, CSV and Excel

A list of objects, or rows with a header line, also works. Column names are matched loosely ("Min Strength", "minStr" and "reqstr" are the same). Say what the rows are with a `kind` column, the file or sheet name (for example `weapons.csv`), or the *Tables contain* choice in the importer.

## Other JSON

- Foundry exports of items, actors, roll tables and journals are imported as they are.
- ytsheet monster exports are read by the Sword World 2.5 system's own reader.

## From a macro

```js
const api = game.modules.get("swordworldimporter").api;
api.importer(); api.builder("monster"); api.browser("spell");
await api.importEntries(entries, { source: "My Book" });
```
