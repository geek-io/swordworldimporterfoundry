// Run with: node --test tests/core.test.mjs
import { hideAdditions } from "../scripts/foundry/background.js";
import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { parsePages, parseText } from "../scripts/core/parse-document.js";
import { parseJson, entryFromRecord } from "../scripts/core/parse-data.js";
import { htmlToText, readCsv, readDocx, readXlsx, rowsToRecords } from "../scripts/core/readers.js";
import { buildEntry } from "../scripts/core/build.js";
import { BUILDABLE, addRow, blankEntry, formFields, readForm } from "../scripts/core/schema.js";
import { KINDS } from "../scripts/core/kinds.js";
import { ratingOf } from "../scripts/core/power.js";
import { itemBoxes, withBookmarks } from "../scripts/core/parse-supplement.js";
import { actionCharts } from "../scripts/core/parse-bestiary.js";
import { cardLists, languagesIn } from "../scripts/core/parse-lists.js";
import { nameIndex, targetsOf } from "../scripts/core/pictures.js";
import { bonusOf, formEntries, nearestWord } from "../scripts/core/ocr-entries.js";

/** A small zip file, enough for the DOCX and XLSX readers. */
function zip(files) {
  const local = [], central = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = deflateRawSync(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    local.push(h, n, body); central.push(c, n); at += 30 + n.length + body.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  const all = Buffer.concat([...local, dir, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}
const find = (list, kind, name) => list.find((e) => e.kind === kind && e.name === name);

test("CSV with quoted cells", () => {
  const [axe] = rowsToRecords(readCsv('Kind,Name,Category,Power,Accuracy,Price,Effect\nweapon,"Test, Axe",Axe,20,1,"1,200","Line one\nline two"')).map((r) => entryFromRecord(r));
  assert.equal(axe.name, "Test, Axe"); assert.equal(axe.category, "axe"); assert.equal(axe.power, 20); assert.equal(axe.price, 1200);
});
test("Excel sheet named after its contents", async () => {
  const s = (t) => `<c r="${t[0]}" t="inlineStr"><is><t>${t[1]}</t></is></c>`;
  const sheets = await readXlsx(zip({
    "xl/workbook.xml": '<workbook><sheets><sheet name="Weapons" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row r="1">${s(["A1", "Name"])}${s(["B1", "Category"])}${s(["C1", "Power"])}</row><row r="2">${s(["A2", "Club"])}${s(["B2", "Mace"])}<c r="C2"><v>5</v></c></row></sheetData></worksheet>`,
  }));
  assert.deepEqual(Object.keys(sheets), ["Weapons"]);
  const [club] = rowsToRecords(sheets.Weapons).map((r) => entryFromRecord(r, "weapon"));
  assert.equal(club.category, "mace"); assert.equal(club.power, 5);
});
test("Word document with a feat", async () => {
  const p = (t, style) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t>${t}</w:t></w:r></w:p>`;
  const text = await readDocx(zip({ "word/document.xml": `<w:document><w:body>${p("Combat Feats", "Heading1")}${p("Shield Bash", "Heading2")}${p("Prerequisites: Fighter Class Level 3")}${p("Declare this feat before an attack. It deals 2 more damage.")}</w:body></w:document>` }));
  const feat = find(parseText(text).entries, "feat", "Shield Bash");
  assert.ok(feat); assert.match(feat.prereq, /Level 3/);
});
test("Markdown and HTML headings", () => {
  const md = "## Combat Feats\n\n### Shield Bash\nPrerequisites: Fighter Class Level 3\nIt deals 2 more damage.";
  assert.ok(find(parseText(md).entries, "feat", "Shield Bash"));
  const html = "<h2>Combat Feats</h2><h3>Shield Bash</h3><p>Prerequisites: Fighter Class Level 3</p><p>It deals 2 more damage.</p>";
  assert.ok(find(parseText(htmlToText(html)).entries, "feat", "Shield Bash"));
});
test("loose JSON and Foundry exports", () => {
  const { entries } = parseJson({ weapons: [{ name: "Club", category: "mace", power: "5" }], x: { name: "Sword", type: "weapon", system: { power: 3 } } });
  assert.equal(find(entries, "weapon", "Club").power, 5);
  const raw = entries.find((e) => e.kind === "raw"), doc = buildEntry(raw, {});
  assert.equal(doc.pack, "weapons"); assert.equal(doc.data.system.power, 3);
});
test("every builder form makes a document and survives a round trip", () => {
  for (const kind of BUILDABLE) {
    const e = { ...blankEntry(kind), name: "Sample", race: kind === "raceability" || kind === "language" ? "Human" : undefined };
    if (kind === "monster") { addRow(kind, "abilities", e); addRow(kind, "loot", e); }
    const values = {};
    for (const f of formFields(e)) { if (f.isRows) for (const r of f.rows) for (const x of r.fields) values[x.path] = x.isCheck ? x.checked : x.value; else values[f.path] = f.isCheck ? f.checked : f.value; }
    const { entry, errors } = readForm(e, values);
    assert.deepEqual(errors, [], kind);
    const b = buildEntry(entry, { source: "Test", sourceId: "test" });
    assert.equal(b.pack, KINDS[kind].pack); assert.equal(b.data.name, "Sample");
    assert.equal(b.data.flags.swordworldimporter.entry.kind, kind);
  }
});
test("multi-part monster", () => {
  const e = { ...blankEntry("monster"), name: "Hydra", parts: [{ name: "Body", hit: 1, damage: 2, dodge: 3, defense: 4, hp: 50, mp: 5 }, { name: "Head", hit: 5, damage: 6, dodge: 7, defense: 8, hp: 20, mp: 0 }] };
  const { data } = buildEntry(e, {});
  assert.equal(data.flags.sw25.sections.length, 2); assert.equal(data.system.hp.max, 50); assert.equal(data.items.length, 3);
});
test("power ratings are recognized by their printed row", () => assert.equal(ratingOf([1, 2, 3, 4, 5, 5, 6, 7, 7, 8]), 17));
test("additions of other modules to every list are hidden and keep working", () => {
  const list = [1, 2, 3], thing = {};
  Array.prototype.subarray = Array.prototype.slice; Object.prototype.extra = () => 1;
  try {
    assert.deepEqual(hideAdditions(), ["subarray", "extra"]);
    const seen = [];
    for (const k in []) seen.push(k);
    for (const k in thing) seen.push(k);
    assert.deepEqual(seen, []); assert.deepEqual(list.subarray(1), [2, 3]); assert.equal(thing.extra(), 1);
  } finally { delete Array.prototype.subarray; delete Object.prototype.extra; }
});
test("every text key used by the code and templates exists", () => {
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url))).SWI;
  for (const f of ["main.js", "foundry/importer-app.js", "foundry/builder-app.js", "foundry/browser-app.js", "foundry/writer.js"]) {
    const src = readFileSync(new URL(`../scripts/${f}`, import.meta.url), "utf8");
    for (const [, k] of src.matchAll(/\bt\("([\w.]+)"/g)) assert.equal(typeof k.split(".").reduce((o, p) => o?.[p], lang), "string", `${f}: ${k}`);
  }
});

/** A made-up page in the layout of the Core Rulebooks: headings in their own font, tables whose cells carry their boxes. */
function page(num, width = 420) {
  const items = [], cells = [];
  const put = (t, x, y, s = 8, f = "Body") => items.push({ t, x, y, s, f: `ABCDEF+${f}`, w: t.length * s * 0.45 });
  const row = (y, h, cols, x = 60) => { for (const [t, w] of cols) { cells.push([x, y, x + w, y + h]); if (t) put(t, x + 3, y + h / 2 + 3); x += w + 0.5; } };
  return { num, width, height: width === 420 ? 595 : 842, items, cells, put, row };
}
const strip = ({ put, row, ...p }) => p;
function rulebook() {
  const a = page(1);
  a.put("Testing Part", 60, 40, 24, "Head"); a.put("Some words about the test book, long enough to be kept as a page.", 60, 62, 10);
  a.put("Clubs", 60, 90, 16, "Head"); a.put("B-Rank Maces", 60, 112, 10, "Head");
  const w = [90, 24, 14, 14, 14, ...Array(10).fill(12), 14, 14, 24];
  a.row(120, 20, ["Name", "Stance", "Min STR", "Accuracy", "Power", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "Crit Value", "Add'l Dmg", "Price"].map((t, i) => [t, w[i]]));
  a.row(140.5, 10, ["Test Club", "1H", "5", "+1", "10", "1", "1", "2", "3", "3", "4", "5", "5", "6", "7", "⑫", "-", "1,200"].map((t, i) => [t, w[i]]));
  a.row(151, 10, ["Other Club", "2H", "9", "-", "20", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "⑫", "+1", "80"].map((t, i) => [t, w[i]]));
  const monster = (num, level, name) => {
    const p = page(num);
    p.put("Animals", 60, 40, 24, "Head"); p.put(String(level), 65, 70, 12, "Head"); p.put(name, 90, 70, 12, "Head");
    for (const [n, t] of ["Intelligence: Low Perception: Five senses Disposition: Neutral", "Language: None Habitat: Tests", "Rep/Weak: 5/9 Weak Point: Fire damage +3 points", "Initiative: 9 Movement Speed: 12/- Fortitude: 4 (11) Willpower: 3 (10)"].entries()) p.put(t, 65, 85 + n * 9);
    const c = [84, 44, 40, 39, 41, 24, 24];
    p.row(120, 9, ["Fight. Style (section)", "Accuracy", "Damage", "Evasion", "Defense", "HP", "MP"].map((t, i) => [t, c[i]]));
    p.row(129.5, 9, ["Bite", "4 (11)", "2d+3", "3 (10)", "2", "21", "9"].map((t, i) => [t, c[i]]));
    p.row(143, 9, [["Unique Skills", 300]]);
    p.row(152.5, 30, [["", 150], ["", 150]]);
    p.put("○Test Hide", 63, 160); p.put("It takes less harm from tests", 68, 170); p.put("than others do.", 213, 160);
    p.row(186, 9, [["Loot", 300]]);
    p.row(195.5, 9, [["2–7", 32], ["Nothing", 117], ["8+", 30], ["Test Hide (20G/Red B)", 120]]);
    p.put("A beast that lives in tests.", 65, 220);
    return p;
  };
  return [a, monster(2, 2, "Test Boar"), monster(3, 3, "Test Bear")].map(strip);
}
test("pages in the Core Rulebook layout", () => {
  const { entries } = parsePages(rulebook());
  const club = find(entries, "weapon", "Test Club"), other = find(entries, "weapon", "Other Club"), boar = find(entries, "monster", "Test Boar");
  assert.deepEqual([club.category, club.usage, club.minStr, club.accuracy, club.power, club.crit, club.price], ["mace", "1H", 5, 1, 10, 12, 1200]);
  assert.deepEqual([other.usage, other.damage, other.powerTable.at(-1)], ["2H", 1, 10]);
  assert.deepEqual([boar.level, boar.classType, boar.vulnerability, boar.parts[0].damage, boar.parts[0].hp], [2, "Animal", 9, 3, 21]);
  assert.equal(boar.abilities.length, 1); assert.match(boar.abilities[0].text, /harm from tests than others do/);
  assert.deepEqual(boar.loot.map((l) => l.roll), ["2–7", "8+"]);
  assert.ok(find(entries, "monster", "Test Bear")); assert.ok(find(entries, "journal", "Testing Part"));
});
test("folders inside a book's compendiums: subtype first, three levels at most", () => {
  const at = (e) => { const b = buildEntry({ name: "X", text: "", warnings: [], ...e }, {}); return [b.pack, ...b.folder].join(" > "); };
  assert.equal(at({ kind: "spell", school: "sorcerer", level: 1 }), "spells > Truespeech > Level 1");
  assert.equal(at({ kind: "spell", school: "priest", god: "Testor", level: 4 }), "spells > Divine > Testor > Level 4");
  assert.equal(at({ kind: "weapon", category: "sword", rank: "A" }), "weapons > Swords > Rank A");
  assert.equal(at({ kind: "monster", classType: "Undead", level: 3, abilities: [], parts: [] }), "monsters > Undead > Level 3");
  assert.equal(at({ kind: "monster", mount: "Test Pony", classType: "Animal", level: 3, abilities: [], parts: [] }), "monsters > Mounts > Animals > Test Pony");
  assert.equal(at({ kind: "accessory", part: "Foot" }), "accessories > Feet");
  assert.equal(at({ kind: "raceability", race: "Elf" }), "raceabilities > Elf");
  assert.equal(at({ kind: "gear", itemType: "", subfolder: ["Clothing", "Hats", "Too deep"] }).split(" > ").length, 4);
});
test("headings that are pictures come from the bookmarks of the PDF", () => {
  const pages = Array.from({ length: 12 }, (_, n) => { const p = page(n + 1); p.put("Only body text here.", 60, 100); return { ...strip(p), marks: [{ text: `Chapter ${n + 1}`, level: 1, x: 40, y: 50 }] }; });
  const found = withBookmarks(pages, "Head");
  assert.deepEqual([found[4].items[0].t, found[4].items[0].mark, found[4].items.length], ["Chapter 5", true, 2]);
  const printed = pages.map((p, n) => ({ ...p, items: [{ t: `Chapter ${n + 1}`, x: 40, y: 60, s: 24, w: 90, f: "Head" }, ...p.items] }));
  assert.equal(withBookmarks(printed, "Head"), printed);
});
test("item boxes with a popularity, summary and effect row", () => {
  const p = page(1);
  p.put("Test Lantern", 60, 95, 10, "Head"); p.put("Base Price: 9,000 G", 250, 95, 9);
  p.row(100, 14, [["Popularity", 60], ["12", 40], ["App.", 60], ["A small lamp", 120]]);
  p.row(114.5, 14, [["Summary", 60], ["Lights up tests", 100]]);
  p.row(129, 14, [["Effect", 60], ["Shows every failing test.", 220]]);
  const [box] = itemBoxes(p, p.items, (i) => i.f.endsWith("Head"));
  assert.deepEqual(box.names, [{ name: "Test Lantern", price: "9,000 G" }]);
  assert.equal(box.summary, "Lights up tests"); assert.match(box.text, /Shows every failing test\.\nAppearance: A small lamp\./);
});

/** Two made-up pages of a monster book: an "F Style" table in two columns, one block that goes on in the next column. */
function monsterBook() {
  const block = (p, x, y, level, name, foot = true) => {
    p.put(String(level), x, y, 16); p.put(name, x + 22, y, 12, "Head"); p.put("CR I p. 9", x + 190, y, 9);
    for (const [n, t] of ["Intelligence: Low Perception: Magic Disposition: Hostile", "Language: None Habitat: Tests", "Rep/Weak: 7/12 W.P.: Fire damage +3 points", "Initiative: 11 Movement Speed: 12/-", "Fortitude: 5 (12) Willpower: 4 (11)"].entries()) p.put(t, x, y + 13 + n * 9);
    const c = [68, 44, 38, 38, 22, 20, 20];
    const line = (yy, texts) => p.row(yy, 9, texts.map((t, i) => [t, c[i]]), x);
    line(y + 60, ["F Style", "Accuracy", "Damage", "Evasion", "Def.", "HP", "MP"]);
    line(y + 69.5, ["Claw (Body)", "5 (12)", "2d+4", "4 (11)", "3", "25", "8"]);
    p.put("Unique Skills", x, y + 90, 11, "Head");
    if (foot) skills(p, x, y + 102);
  };
  const skills = (p, x, y) => {
    p.put("◯Test Shell", x, y); p.put("Half of the tests do no harm", x + 6, y + 10); p.put("to it at all.", x, y + 19);
    p.put("Loot", x, y + 32, 9, "Head");
    p.row(y + 36, 9, [["2-7", 40], ["Nothing", 180]], x); p.row(y + 45.5, 9, [["8+", 40], ["Test Shell (30G/Red B)", 180]], x);
    p.put("Description", x, y + 68, 11, "Head"); p.put("It lives under tests.", x + 6, y + 80);
  };
  const one = page(1, 595), two = page(2, 595);
  one.put("Constructs", 50, 40, 24, "Head"); one.put("Common Abilities of Constructs", 50, 60, 11, "Head"); one.put("◯Test Immunity", 50, 74); one.put("No test can poison it.", 56, 84);
  block(one, 50, 120, 3, "Test Crab"); block(one, 50, 400, 4, "Test Shrimp", false); skills(one, 310, 60); block(one, 310, 200, 5, "Test Lobster");
  block(two, 50, 60, 6, "Test Whelk"); block(two, 310, 60, 7, "Test Clam");
  const three = page(3, 595); block(three, 50, 60, 8, "Test Squid");
  return [one, two, three].map(strip);
}
test("monster books with stat blocks in two columns", () => {
  const { entries } = parsePages(monsterBook()), m = entries.filter((e) => e.kind === "monster");
  assert.deepEqual(m.map((e) => [e.name, e.level]), [["Test Crab", 3], ["Test Shrimp", 4], ["Test Lobster", 5], ["Test Whelk", 6], ["Test Clam", 7], ["Test Squid", 8]]);
  for (const e of m) {
    assert.deepEqual([e.classType, e.vulnerability, e.fortitude, e.parts.length, e.parts[0].hit, e.parts[0].damage, e.parts[0].hp], ["MagicCreature", 12, 5, 1, 5, 4, 25], e.name);
    assert.deepEqual(e.abilities.map((a) => a.name), ["Test Shell", "Test Immunity"], e.name);
    assert.deepEqual(e.loot.map((l) => l.roll), ["2-7", "8+"], e.name); assert.match(e.text, /lives under tests/);
  }
});
test("action charts become roll tables", () => {
  const p = page(1, 595), c = [["1d", 24], ["Target", 80], ["Action", 120]];
  p.put("Test Imp", 40, 60, 12, "Head");
  p.row(80, 9, c, 40); for (const [n, r] of ["1-2", "3-5", "6"].entries()) p.row(89.5 + n * 9.5, 9, [[r, 24], [`Foe ${n}`, 80], ["Attack", 120]], 40);
  const [t] = actionCharts(strip(p), p.items, (i) => i.f.endsWith("Head"), new Set());
  assert.equal(t.name, "Test Imp: Action Chart"); assert.deepEqual(t.results.map((r) => r.range), [[1, 2], [3, 5], [6, 6]]); assert.equal(t.results[0].text, "Target: Foe 0; Action: Attack");
});
test("gear lists with a card and a Power Table for each weapon", () => {
  const p = page(1), c = [70, 90, 40, 60, 40];
  const line = (y, texts) => { let x = 40; texts.forEach((t, i) => { if (t) p.put(t, x, y, 8); x += c[i]; }); };
  line(80, ["Name", "Subcategory", "Min STR", "Range", "Price"]); line(92, ["Test Blade", "Sword B", "9", "-", "150"]);
  p.put("Stance", 40, 104, 8); p.put("Acc.", 74, 104, 8); p.put("Spacing Modifiers (0/1/2/3)", 180, 104, 8);
  [["+1", 78], ["+1", 123], ["+1", 194], ["0", 268], ["-1", 339]].forEach(([t, x]) => p.put(t, x, 115, 8));
  p.put("1H", 40, 126, 8); p.put("Power", 68, 126, 8);
  "③④⑤⑥⑦⑧⑨⑩⑪⑫".split("").forEach((t, i) => { p.put(t, 100 + i * 24, 126, 8); p.put(String(i), 102 + i * 24, 137, 8); });
  p.put("CritV", 340, 126, 8); p.put("ExtrD", 366, 126, 8); p.put("9", 72, 137, 8); p.put("⑩", 344, 137, 8); p.put("+1", 370, 137, 8);
  const used = new Set(), [w] = cardLists(strip(p), p.items, used);
  assert.deepEqual([w.name, w.category, w.rank, w.minStr, w.price, w.power, w.accuracy, w.crit, w.damage, w.usage], ["Test Blade", "sword", "B", 9, 150, 9, 1, 10, 1, "1H"]);
  assert.deepEqual(w.powerTable, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); assert.match(w.text, /: \+1 \/ \+1 \/ 0 \/ -1/); assert.equal(used.size, p.items.length);
});
test("starting languages in running text", () => {
  const said = (t) => languagesIn(t).map((l) => `${l.name}${l.talk ? " t" : ""}${l.read ? " r" : ""}`);
  assert.deepEqual(said("Tests can speak Sylvan, as well as speak, read and write Trade Common."), ["Sylvan t", "Trade Common t r"]);
  assert.deepEqual(said("Tests can read and write Trade Common, as well as any one other language."), ["Trade Common r"]);
  assert.deepEqual(said("Tests can speak , read , and write Barbaric and Trade Common . They can also speak Youma."), ["Barbaric t r", "Trade Common t r", "Youma t"]);
});
test("picture files are matched to entries by name", () => {
  const index = nameIndex([{ kind: "monster", name: "Test Boar" }, { kind: "monster", name: "Goblin Tester (Level 3)" }]);
  assert.deepEqual(targetsOf("Test Boar.png", index).map((e) => e.name), ["Test Boar"]);
  assert.deepEqual(targetsOf("Test Bohr.png", index).map((e) => e.name), ["Test Boar"]);
  assert.deepEqual(targetsOf("City Map.jpg", index), []);
});
test("a character sheet that was read from a picture", () => {
  const values = { name: "", race: "Hunan", level: "3", classes: [{ t: "Fightcr" }, { t: "Priest (Test God)" }], levels: ["3", ""], "score.dex": "12+3", "mod.dex": "2", "score.agi": "14", "mod.agi": "2", "score.str": "18", "mod.str": "3", "score.vit": "15", "mod.vit": "2", "score.int": "10", "mod.int": "1", "score.mnd": "12", "mod.mnd": "2" };
  const [e] = formEntries([{ num: 1, title: "Test Hero", lines: [], forms: [{ id: "front", values }] }, { num: 2, lines: [], forms: [{ id: "back", values: { hp: "24", mp: "18", money: "906" } }] }]);
  assert.deepEqual([e.name, e.race, e.god, e.level, e.hp, e.mp, e.money, e.ocr], ["Test Hero", "Human", "Test God", 3, 24, 18, 90, true]);
  assert.deepEqual(e.classes, [{ name: "Fighter", level: 3 }, { name: "Priest", level: 2 }]);   // the second level comes from the MP
  assert.equal(e.abilities.dex, 15); assert.match(e.warnings.join(" "), /Read from a picture/);
  assert.equal(bonusOf("4(11)"), 4); assert.equal(bonusOf("411"), 4); assert.equal(nearestWord("Grapplcr", ["Fighter", "Grappler"]), "Grappler");
});
