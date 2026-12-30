/**
 * Turns pages or plain text into importable entries: spells, feats, ancestry abilities, items, checks, classes, tables,
 * monsters, characters and journals. An entry is { kind, name, page, text, ... }; build.js turns it into documents.
 */
import { sectionsFromPages, sectionsFromText, readFields, rowsText, powerTable } from "./sections.js";
import { contentItems } from "./layout.js";
import { isCharacterSheet, isMonsterSheet, parseCharacterSheet, parseMonsterSheet, modFixed, monsterClass, monsterSkills, weaponCategory } from "./parse-sheets.js";
import { abilityOf, classInfo, schoolOf } from "./kinds.js";
import { contentOf, isRulebook, parseRulebook } from "./parse-rulebook.js";
import { markedJournals, rulebookJournals } from "./rulebook-journals.js";
import { people } from "./parse-people.js";
import { MONSTER_WORDS } from "./rulebook-data.js";
import { ratingOf } from "./power.js";
import { clean, esc, int, key, titleCase, has, joinLines } from "./util.js";

const ancestors = (s) => { const out = []; for (let p = s.parent; p; p = p.parent) out.push(p); return out; };
const parentMatch = (s, re) => ancestors(s).find((p) => re.test(key(p.title)));

/** A printed Power Table as { power, powerTable }: the rating when the row is known, otherwise only the row. */
function powerOf(values, warnings) {
  if (!values) return { power: null, powerTable: null };
  const power = ratingOf(values);
  if (power === null) warnings.push("The power rating of this Power Table is not known. Enter it before importing.");
  return { power, powerTable: values };
}

/** Spell statistics from labelled fields. */
function spellFrom(name, f, power, section) {
  const warnings = [];
  const school = schoolOf(f.school ?? "") || schoolOf(ancestors(section).map((p) => p.title).join(" "));
  if (!school) warnings.push("The magic type was not found. Choose it before importing.");
  const level = has(f.level) ? int(f.level, 1) : 1;
  if (!has(f.level)) warnings.push("No spell level is printed, so level 1 is used.");
  const heals = /\b(?:restores?|recovers?|heals?)\b[^.]*\bhp\b/i.test(f.effect ?? "");
  return { kind: "spell", name, school, level, mp: int(f.mp), target: f.target ?? "", range: f.range ?? "", format: f.format ?? "", duration: f.duration ?? "", resistance: f.resistance ?? "", attribute: f.attribute ?? "", ...powerOf(power, warnings), crit: heals ? 13 : 10, heals, text: f.effect ?? "", warnings };
}

function gearFrom(name, f, power, section) {
  const text = f.effect ?? "", k = key(`${name} ${parentMatch(section, /./)?.title ?? ""}`);
  const itemType = /herb|grass/.test(key(name)) ? "herb" : /potion/.test(key(name)) ? "potion" : /repair/.test(k) ? "repair" : "";
  const warnings = [];
  return { kind: "gear", name, itemType, price: int(f.cost), useTime: f.time ?? "", ...powerOf(power, warnings), special: f.special ?? "", restores: power ? (/\bmp\b/i.test(text) ? "mp" : /\bhp\b/i.test(text) ? "hp" : "") : "", text, warnings };
}

function weaponFrom(name, f, power, section) {
  const cat = weaponCategory(`${f.category ?? ""} ${section.parent?.title ?? ""} ${name}`);
  return { kind: "weapon", name, ...cat, usage: clean(f.use ?? "").match(/^[12]H[B#]?/i)?.[0].toUpperCase() ?? (/2h/i.test(name) ? "2H" : "1H"), rank: clean(f.rank ?? "B").toUpperCase().match(/^(SS|S|A|B)/)?.[0] ?? "B", minStr: int(f.minStr), accuracy: int(f.accuracy), damage: int(f.damage), power: has(f.power) ? int(f.power) : null, powerTable: power, crit: int(f.crit, 10), range: f.range ?? "", price: int(f.cost), text: f.effect ?? "", warnings: [] };
}

function featFrom(name, section, data, learned) {
  const it = section.rows.find((r) => r.italic && /^prerequisites?/i.test(r.text));
  const prereq = data.fields.prereq ? data.fields.prereq.split("\n")[0] : it ? clean(it.text.replace(/^prerequisites?:?/i, "")) : "";
  const body = section.rows.filter((r) => !/^prerequisites?\s*:/i.test(r.text));
  const named = ["use", "applies", "risk"].filter((k) => data.fields[k]);
  const text = named.length ? data.fields.effect ?? data.intro : rowsText(body);
  return { kind: "feat", name: clean(name), prereq, use: data.fields.use ?? "", applies: data.fields.applies ?? "", risk: data.fields.risk ?? "", learned, text, warnings: [] };
}

/** Table rows under a header: cells are assigned to the header's columns; a first-column cell starts a record. */
function gridRows(rows, headRe) {
  const at = rows.findIndex((r) => r.cells.length >= 2 && headRe.test(key(r.cells[0].text)));
  if (at < 0) return null;
  // column positions are kept relative to the text column, because long tables run on into the next one
  const cols = rows[at].cells.map((c) => ({ x: c.x - rows[at].margin, name: key(c.text) }));
  const out = [];
  for (const r of rows.slice(at + 1)) {
    const vals = {};
    for (const c of r.cells) { const col = [...cols].reverse().find((h) => c.x - r.margin >= h.x - 7) ?? cols[0]; vals[col.name] = joinLines([vals[col.name] ?? "", c.text]); }
    if (vals[cols[0].name] && vals[cols[1].name]) out.push(vals);
    else if (/^\*/.test(r.text)) out.note = joinLines([out.note ?? "", r.text.replace(/^\*\s*/, "")]);
    else if (out.length) for (const [k, v] of Object.entries(vals)) out.at(-1)[k] = joinLines([out.at(-1)[k] ?? "", v]);
  }
  return { cols: cols.map((c) => c.name), records: out };
}

function checksFrom(section) {
  const grid = gridRows(section.rows, /^(skill|check) name$/);
  if (!grid) return [];
  const intro = section.rows[0]?.text ?? "";
  const note = grid.records.note ?? "";
  const group = titleCase(section.raw).replace(/\s*(Skills|Checks)$/i, "") || section.title;
  return grid.records.map((r) => {
    const classes = clean(r.class ?? "").replace(/\*/g, "").split(/[,/]|\bor\b/).map(clean).filter(Boolean);
    const ability = abilityOf(r.ability ?? r.modifier ?? "") || abilityOf(intro);
    return { kind: "check", name: titleCase(r["skill name"] ?? r["check name"]), ability, classes, group, starred: /\*/.test(r.class ?? ""), note, text: r.description ?? "", warnings: ability ? [] : ["The ability score was not found."] };
  });
}

/** Dice tables: a die column header ("2D", "1d6") with one result per row, or rows numbered from 1. */
function tableFrom(section) {
  const rows = section.rows;
  const headAt = rows.findIndex((r) => r.cells.length === 2 && /^[12]d\d*(?: result)?$/i.test(r.cells[0].text));
  const numbered = rows.filter((r) => r.cells.length === 2 && /^\d{1,2}$/.test(r.cells[0].text));
  if (numbered.length >= 4 && numbered.every((r, i) => Number(r.cells[0].text) === i + int(numbered[0].cells[0].text))) {
    const from = int(numbered[0].cells[0].text), n = numbered.length;
    const formula = from === 1 ? `1d${n}` : from === 2 && n === 11 ? "2d6" : "";
    if (formula) return { kind: "table", name: section.title, formula, results: numbered.map((r) => ({ range: [int(r.cells[0].text), int(r.cells[0].text)], text: r.cells[1].text })), text: "", warnings: [] };
  }
  if (headAt < 0) return null;
  const results = [];
  let prev = null, col = null;
  for (const r of rows.slice(headAt)) {
    if (r.cells.length === 2 && /^[12]d/i.test(r.cells[0].text)) { col = r.cells[1].x; prev = null; continue; }
    const c = r.cells.at(-1);
    if (Math.abs(c.x - col) > 8) continue;
    if (prev && r.col === prev.col && r.y - prev.y < r.size * 1.35 && !(/[.!?]$/.test(prev.text) && /^\p{Lu}/u.test(c.text))) results.at(-1).text = joinLines([results.at(-1).text, c.text]);
    else results.push({ text: c.text });
    prev = r;
  }
  if (results.length !== 36) return results.length === 6 ? { kind: "table", name: section.title, formula: "1d6", results: results.map((r, i) => ({ range: [i + 1, i + 1], text: r.text })), text: rowsText(rows.slice(0, headAt)), warnings: [] } : null;
  results.forEach((r, i) => { const n = (Math.floor(i / 6) + 1) * 10 + (i % 6) + 1; r.range = [n, n]; });
  return { kind: "table", name: section.title, formula: "1d6 * 10 + 1d6", results, text: rowsText(rows.slice(0, headAt)), warnings: [] };
}

/** "Heroic Classes | Common Classes" lists. */
function classesFrom(section) {
  const head = section.rows.find((r) => r.cells.length === 2 && /heroic|major/i.test(r.cells[0].text) && /common|minor/i.test(r.cells[1].text));
  if (!head) return [];
  const out = [];
  for (const r of section.rows) {
    if (r === head || r.cells.length !== 2 || r.y < head.y || r.col !== head.col) continue;
    r.cells.forEach((c, i) => {
      if (!/^\p{Lu}[\p{L} ]{2,24}$/u.test(c.text)) return;
      const info = classInfo(c.text);
      out.push({ kind: "class", name: info?.name ?? c.text, printed: c.text, expTable: i ? "B" : "A", classType: info?.type ?? (i ? "otherskill" : "fighterskill"), text: "", warnings: info ? [] : ["The system does not know this class name, so its automation will not apply."] });
    });
  }
  return out;
}

/** A monster written as plain labelled text. */
export function monsterFromText(name, text) {
  const get = (re) => { const m = text.match(new RegExp(`(?:^|[|\\n])\\s*(?:${re})\\s*[:.]?\\s+([^|\\n]+)`, "im")); return m ? clean(m[1]) : ""; };
  const lv = text.match(/\b(?:level|lv\.?)\s*[:.]?\s*(\d+)/i);
  const ov = text.match(/(?:obscurity|reputation|popularity|rep)\s*\/\s*(?:vulnerability(?: value)?|weak(?:ness|point)?(?: value)?|wp)\s*[:.]?\s*(\d+)\s*\/\s*(\d+)/i);
  const parts = [];
  const lines = text.split("\n");
  const at = lines.findIndex((l) => /\b(accuracy|hit)\b/i.test(l) && /\bdamage\b/i.test(l) && /\bhp\b/i.test(l));
  let end = at;
  if (at >= 0) for (const l of lines.slice(at + 1)) {
    const m = clean(l.replace(/[|\t]/g, "  ")).match(/^(.*?)\s*([+-]?\d+\s*\(\d+\)|-)\s+(2d6?\s*[+-]\s*\d+|2d6?|-)\s+([+-]?\d+\s*\(\d+\)|-)\s+(\d+|-)\s+(\d+)\s+(\d+|-)\s*$/i);
    if (!m) break;
    end++;
    parts.push({ name: clean(m[1]), hit: modFixed(m[2]).mod, damage: int(m[3].replace(/^2d6?/i, "").replace(/\s/g, "") || 0), damageText: m[3], dodge: modFixed(m[4]).mod, defense: int(m[5]), hp: int(m[6]), mp: int(m[7]) });
  }
  if (!lv || !parts.length) return null;
  const skillsAt = lines.findIndex((l, i) => i > end && /unique skills?|special abilit|abilities/i.test(l));
  const lootAt = lines.findIndex((l, i) => i > end && /^\W*(loot|spoils)\b/i.test(l));
  const slice = (a, b) => (a < 0 ? [] : lines.slice(a + 1, b > a ? b : undefined)).map(clean).filter(Boolean);
  const blocks = [];
  for (const l of slice(skillsAt, lootAt)) { if (!blocks.length || /^(?:\[|[●○◯►≫△🗨•>-])|^[A-Z][^.:]{2,40}[:.]\s/u.test(l)) blocks.push([l.replace(/^[●○◯►≫△🗨•>-]+\s*/u, "")]); else blocks.at(-1).push(l); }
  const loot = slice(lootAt, -1).map((l) => l.match(/^(auto\w*|\d+(?:\s*[-–]\s*\d+|\+)?)\s*[:.]?\s+(.+)$/i)).filter(Boolean).map((m) => ({ roll: /auto/i.test(m[1]) ? "Auto" : m[1], text: m[2] }));
  const type = get("type|classification|category");
  return {
    kind: "monster", name, level: Number(lv[1]), classType: monsterClass(type), typeText: type, intelligence: get("intellect|intelligence|int"), perception: get("perception"), disposition: get("disposition|reaction"), soulscars: int(get("soulscars?|impurity")),
    language: get("languages?"), habitat: get("habitat"), obscurity: ov ? int(ov[1]) : int(get("obscurity|reputation|popularity")), vulnerability: ov ? int(ov[2]) : int(get("vulnerability|weak ?point value")), weakness: get("weakness|weak point"),
    initiative: int(get("initiative")), move: get("movement speed|movement|move"), fortitude: modFixed(get("fortitude")).mod, willpower: modFixed(get("willpower")).mod,
    parts, abilities: monsterSkills(blocks.map(joinLines)), loot, extra: null, text: "", warnings: [],
  };
}

/** Entries found in one section, with `null` when it is ordinary prose. */
function entriesFrom(section) {
  if (section.level === 1 || section.sidebar && !section.rows.some((r) => /^cost\s*:/i.test(r.text))) return [];
  const data = readFields(section), f = data.fields;
  const chapter = ancestors(section).find((p) => p.level === 1)?.title;
  const base = { page: section.page, ...(chapter ? { chapters: [chapter] } : {}) };
  const tag = (list) => list.map((e) => ({ ...e, ...base }));
  if (/\d/.test(f.mp?.split("\n")[0] ?? "") && (has(f.range) || has(f.target)) && has(f.effect)) return tag([spellFrom(section.title, f, data.power, section)]);
  if (has(f.minStr) && has(f.power)) return tag([weaponFrom(section.title, f, data.power, section)]);
  if (has(f.cost) && (has(f.defense) || has(f.evasion))) {
    const shield = /shield|buckler/i.test(`${f.category ?? ""} ${section.title}`);
    return tag([{ kind: "armor", name: section.title, category: shield ? "shield" : /non/i.test(f.category ?? "") ? "nonmetalarmor" : /metal/i.test(f.category ?? "") ? "metalarmor" : "nonmetalarmor", minStr: int(f.minStr), defense: int(f.defense), evasion: int(f.evasion), magicDefense: 0, rank: "B", price: int(f.cost), text: f.effect ?? "", warnings: [] }]);
  }
  if (has(f.cost) && (has(f.effect) || has(f.time))) return tag([gearFrom(section.title, f, data.power, section)]);
  const checks = checksFrom(section);
  if (checks.length) return tag(checks);
  const classes = classesFrom(section);
  if (classes.length) return tag(classes);
  const table = tableFrom(section);
  if (table) return tag([table]);
  const up = section.parent ? key(section.parent.title) : "";
  if (section.rows.length) {
    if (/ancestry abilit|racial abilit/.test(up)) {
      const race = ancestors(section).find((p) => p.level === 1)?.title ?? "";
      return tag([{ kind: "raceability", name: section.title, race, text: data.text, warnings: race ? [] : ["The ancestry was not found."] }]);
    }
    if (/competenc/.test(up)) return tag([featFrom(section.title, section, data, true)]);
    if (/combat feats?$/.test(up)) return tag([featFrom(section.title, section, data, false)]);
    if (section.rows.some((r) => /^prerequisites?\s*:/i.test(r.text))) return tag([featFrom(section.title, section, data, false)]);
  }
  return [];
}

/** HTML for a section body: paragraphs, bullet lists, tables. */
function sectionHtml(section) {
  const out = [];
  const pt = powerTable(section.rows);
  let run = [], grid = [];
  const flushRun = () => {
    if (!run.length) return;
    const paras = rowsText(run).split("\n");
    let list = [];
    const flushList = () => { if (list.length) out.push(`<ul>${list.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`); list = []; };
    for (const p of paras) { const m = p.match(/^[•▪●]\s*(.*)$/); if (m) list.push(m[1]); else { flushList(); if (p) out.push(`<p>${esc(p).replace(/^([A-Z][^.:]{2,40}:)(?=\s)/, "<strong>$1</strong>")}</p>`); } }
    flushList();
    run = [];
  };
  const flushGrid = () => {
    if (grid.length >= 2) { flushRun(); out.push(`<table><tbody>${grid.map((r) => `<tr>${r.cells.map((c) => `<td>${esc(c.text)}</td>`).join("")}</tr>`).join("")}</tbody></table>`); }
    else run.push(...grid);
    grid = [];
  };
  for (const r of section.rows) {
    if (r.cells.length >= 2 || pt?.used.has(r)) grid.push(r);
    else { flushGrid(); run.push(r); }
  }
  flushGrid(); flushRun();
  return out.join("");
}

/** Journals: one per top-level chapter, one page per second- or third-level heading. */
function journalsFrom(sections, imagePages) {
  const chapters = [];
  let chapter = null, page = null;
  for (const s of sections) {
    if (s.level === 1 || !chapter) {
      const name = [s.eyebrow?.replace(/:.*$/, ""), s.title].filter(Boolean).join(": ");
      chapter = { kind: "journal", name: name || s.title, page: s.page, pages: [], text: "", warnings: [] };
      chapters.push(chapter);
      page = { name: s.title, level: 1, html: "", page: s.page };
      chapter.pages.push(page);
      page.html += sectionHtml(s);
      continue;
    }
    if (s.level <= 3 && !s.sidebar) { page = { name: s.title, level: s.level - 1, html: sectionHtml(s), page: s.page }; chapter.pages.push(page); continue; }
    const body = sectionHtml(s);
    if (s.sidebar) page.html += `<aside class="swi-box"><h4>${esc(s.title)}</h4>${body}</aside>`;
    else page.html += `<h3>${esc(s.title)}</h3>${body}`;
  }
  for (const num of imagePages) {
    const c = [...chapters].reverse().find((x) => x.page <= num) ?? chapters[0];
    c?.pages.push({ name: `Page ${num}`, level: 2, image: num, page: num, html: "" });
  }
  for (const c of chapters) c.pages = c.pages.filter((p) => p.html || p.image).sort((a, b) => (a.image || b.image ? a.page - b.page : 0));
  return chapters.filter((c) => c.pages.length && key(c.name) !== "contents" && key(c.name) !== "table of contents");
}

/** Merge entries that describe the same thing (a card and a rules entry, or the same card on two sheets). */
export function mergeEntries(list) {
  const out = new Map();
  for (const e of list) {
    const k = `${e.kind}|${e.docType ?? ""}|${key(e.name)}|${key(e.race ?? "")}|${e.kind === "check" ? key(e.group) : e.kind === "weapon" ? e.category : ""}`;
    const old = out.get(k);
    if (!old) { out.set(k, { ...e }); continue; }
    if (old.chapters || e.chapters) old.chapters = [...new Set([...(old.chapters ?? []), ...(e.chapters ?? [])])];
    if (!e.fromList) delete old.fromList;
    for (const [f, v] of Object.entries(e)) if (f !== "fromList" && !has(old[f]) || (Array.isArray(old[f]) && !old[f].length)) old[f] = v;
    if (e.kind === "gear" && e.useTime && !old.special) Object.assign(old, { text: e.text || old.text, special: e.special, useTime: e.useTime, restores: e.restores || old.restores });
    old.warnings = [...new Set([...(old.warnings ?? []), ...(e.warnings ?? [])])];
  }
  return [...out.values()];
}

/** Everything the character sheets imply: languages per ancestry, classes and the gear on the cards. */
function fromCharacters(chars) {
  const out = [];
  for (const c of chars) {
    for (const l of c.languages) out.push({ kind: "language", name: l.name, race: c.race, talk: l.talk, read: l.read, page: c.page, text: "", warnings: [] });
    for (const k of c.classes) {
      const info = classInfo(k.name);
      out.push({ kind: "class", name: info?.name ?? k.name, printed: k.name, expTable: info?.exp ?? "B", classType: info?.type ?? "otherskill", page: c.page, text: "", warnings: info ? [] : ["The system does not know this class name, so its automation will not apply."] });
    }
    for (const b of c.inventory) out.push({ kind: "gear", name: b.name, itemType: /herb|grass/i.test(b.name) ? "herb" : /potion/i.test(b.name) ? "potion" : "", price: 0, power: null, restores: "", text: b.text ?? "", page: c.page, warnings: [], fromList: true });
  }
  return out;
}

/** The kind of a creature whose book does not print it, from what its stat block says and from its name. */
export function guessMonster(e) {
  const skills = (e.abilities ?? []).map((a) => key(a.name)).join(" | "), words = key(e.name).split(" "), said = key(`${e.language} ${e.intelligence}`);
  if (/mechanical body/.test(skills) || /mechan|magitech/.test(key(e.perception))) return "Machine";
  if (/undead body|body of the dead|undeath/.test(skills)) return "Undead";
  if (/(?:magic(?:al)? creature|construct|golem|stone|created) body/.test(skills)) return "MagicCreature";
  for (const w of words) for (const [type, list] of Object.entries(MONSTER_WORDS)) if (list.split(" ").includes(w)) return type;
  if (/daemonic/.test(said) && !e.soulscars) return "Daemon";
  if (/animal/.test(key(e.intelligence))) return "Animal";
  if (e.soulscars >= 5) return "Undead";
  if (e.soulscars >= 2 && !/^none$/.test(key(e.language))) return "Barbarous";
  if (/trade common/.test(said)) return "Human";
  return /servant|command|instructed/.test(key(`${e.intelligence} ${e.disposition}`)) ? "MagicCreature" : "Other";
}

/** The journals of a book: by its printed headings, or by the bookmarks of the PDF where the headings do not divide the text. */
function bookJournals(printed, pages, used) {
  if (printed.length > 4) return printed;
  const marked = markedJournals(pages, used);
  return marked.length > printed.length ? marked : printed;
}

/** Parse a paginated document. Returns { entries, pages, textPages }. */
export function parsePages(pages) {
  if (isRulebook(pages)) {
    const book = parseRulebook(pages);
    // a weapon listed in two categories, such as a dagger that can be thrown, stays two entries
    const seen = new Map();
    for (const e of book.entries) if (e.kind === "weapon") { const k = key(e.name); if (seen.has(k) && seen.get(k) !== e.category) e.variant = e.category; else seen.set(k, e.category); }
    for (const e of book.entries) if (e.kind === "monster" && e.classType === "Other") { e.classType = guessMonster(e); e.warnings = [...e.warnings, e.classType === "Other" ? "The book does not print what kind of monster this is." : "The book does not print what kind of monster this is. It was worked out from its name and values."]; }
    const named = new Set(book.entries.filter((e) => ["character", "monster"].includes(e.kind)).map((e) => key(e.name)));
    return { entries: [...mergeEntries(book.entries), ...people(book.pages, contentOf).filter((e) => !named.has(key(e.name))), ...bookJournals(rulebookJournals(book.pages, book.used, book.isHeading), book.pages, book.used)], pages: pages.length, textPages: pages.filter((p) => p.items.length > 8).length };
  }
  const entries = [], skip = new Set(), chars = [];
  const textPages = pages.filter((p) => p.items.length > 8).length;
  for (const p of pages) {
    try {
      if (isCharacterSheet(p)) { skip.add(p.num); const r = parseCharacterSheet(p); chars.push(r.character); entries.push(...r.gear); }
      else if (isMonsterSheet(p)) { skip.add(p.num); entries.push(parseMonsterSheet(p)); }
    } catch (err) { console.warn(`Sword World importer | page ${p.num}`, err); }
  }
  const imagePages = pages.filter((p) => p.num > 1 && p.items.some((i) => /^(?:\S ){5,}/.test(i.t.trim())) && !contentItems(p).some((i) => /\p{L}{4}/u.test(i.t) && !/^(?:\S ){5,}/.test(i.t.trim()))).map((p) => p.num);
  const titled = pages.filter((p) => !skip.has(p.num) && !imagePages.includes(p.num));
  const sections = sectionsFromPages(titled, skip);
  // a page holding only headings is a map or a full-page picture: keep the picture
  for (const p of titled) {
    const here = sections.filter((s) => s.page === p.num);
    if (p.num > 1 && here.some((s) => s.level === 1) && !sections.some((s) => s.rows.some((r) => r.page === p.num)) && here.length > 1) { imagePages.push(p.num); }
  }
  const found = sections.flatMap(entriesFrom);
  // the footnote for starred classes is printed once, after the last check table
  const footnote = found.find((e) => e.kind === "check" && e.note)?.note ?? "";
  for (const e of found) if (e.kind === "check") { e.note = e.starred ? footnote : ""; delete e.starred; }
  const merged = mergeEntries([...found.filter((e) => e.kind === "class"), ...entries, ...found.filter((e) => e.kind !== "class"), ...fromCharacters(chars)]);
  // list items such as "Mana Crystal (5pts)" that are only a variant of a full entry are not separate things
  const named = merged.filter((e) => !(e.fromList && merged.some((o) => o !== e && !o.fromList && key(e.name).startsWith(`${key(o.name)} `))));
  return { entries: [...named, ...chars, ...people(titled, contentOf), ...bookJournals(journalsFrom(sections, imagePages), pages)], pages: pages.length, textPages };
}

/** Parse plain text, Markdown or text taken out of HTML or DOCX. */
export function parseText(text, name = "Pasted text") {
  const sections = sectionsFromText(text);
  const entries = [];
  const blocks = String(text).replace(/\r\n?/g, "\n").split(/\n(?=#{1,6} )|\n{2,}(?=[^\n]{2,70}\n?(?:[^\n]*\n)?[^\n]*\b(?:level|lv)\b)/i);
  for (const b of blocks) {
    const lines = b.trim().split("\n");
    const title = titleCase(clean((lines[0] ?? "").replace(/^#+\s*|\*\*/g, "").replace(/[,(]?\s*\b(?:level|lv\.?)\s*\d+\)?.*$/i, "")));
    const m = title && monsterFromText(title, b);
    if (m) entries.push(m);
  }
  const monsters = new Set(entries.map((e) => key(e.name)));
  entries.push(...sections.filter((s) => !monsters.has(key(s.title)) && !ancestors(s).some((p) => monsters.has(key(p.title)))).flatMap(entriesFrom));
  const journals = journalsFrom(sections, []);
  // when real entries were found, the running text is offered as well but not selected
  const optional = entries.length > 0;
  for (const j of journals) entries.push({ ...j, name: key(j.name) === "notes" ? name : j.name, ...(optional ? { selected: false } : {}) });
  return { entries: mergeEntries(entries), pages: 1, textPages: 1 };
}
