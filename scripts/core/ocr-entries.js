/** Entries from what text recognition found: filled-in forms, spell cards, and plain text. */
import { CLASSES, WEAPON_CATEGORIES } from "./kinds.js";
import { monsterClass, weaponCategory } from "./parse-sheets.js";
import { FEAT_NAMES, GEAR_NAMES } from "./names.js";
import { clean, esc, int, joinLines, key } from "./util.js";

const CHECK = "Read from a picture. Check the numbers against the book.";
const RACES = ["Human", "Elf", "Dwarf", "Tabbit", "Runefolk", "Nightmare", "Lykant", "Lildraken", "Grassrunner", "Meria", "Tiens", "Leprechaun", "Spriggan", "Soleil", "Shadow", "Drake", "Basilisk", "Alv", "Centaur", "Lamia", "Kobold", "Harpy", "Weaver", "Lesser Ogre", "Dryad", "Mimic", "Kadzuchi", "Yukibito", "Bakeneko", "Weakling (Garuda)", "Weakling (Minotaur)", "Weakling (Basilisk)", "Weakling (Medusa)", "Arboren", "Large Herbivore Lykant", "Small Herbivore Lykant", "Garuda", "Miacis", "Ghast", "Barbarous", "Arbor", "Reincarnated", "Asteria"];
const TONGUES = ["Trade Common", "Regional", "Ancient Celestial", "Arcana", "Magitech", "Sylvan", "Daemonic", "Barbaric", "Elven", "Dwarven", "Shadow", "Giant", "Draconic", "Youma", "Grassrunner", "Lildraken", "Ryugai Language", "Goblin", "Lykant", "Regional Dialect", "Sea Beast", "Merrow", "Gnoll"];
const JOBS = [...CLASSES.map((c) => c.name), "Heritor", "Samurai", "Ninja", "Jujutsushi", "Fugeki"];

/** Number of single letters to change to turn one word into the other. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
/** The known word a misread one stands for, or the word itself. */
export function nearestWord(text, words, slack = 0.3) {
  const k = key(text);
  if (!k) return "";
  const [best, d] = words.map((w) => [w, distance(k, key(w))]).sort((a, b) => a[1] - b[1])[0] ?? [];
  return best && d <= Math.max(1, Math.floor(key(best).length * slack)) ? best : tidy(text);
}
/** Text of a box without the specks around it. */
const tidy = (t) => clean(t).replace(/[‘’`]/g, "'").replace(/^[^\p{L}\d([+"']+|[^\p{L}\d)\].!?%"'+]+$/gu, "").replace(/\s+([,.;:)\]])/g, "$1").trim();
const texts = (v) => (Array.isArray(v) ? v.map((l) => tidy(l.t ?? l)).filter(Boolean) : tidy(v ?? "") ? [tidy(v)] : []);
const cols = (values, name) => Object.keys(values).filter((k) => k.startsWith(`${name}.`)).sort((a, b) => a.split(".")[1] - b.split(".")[1]).map((k) => values[k]);
/** "4(11)", also where the brackets were lost: a fixed value is always 7 more than its bonus. */
export function bonusOf(t) {
  const s = clean(t).replace(/[^\d()+-]/g, ""), m = s.match(/^([+-]?\d+)\((\d+)\)?$/);
  if (m) return Number(m[2]) - 7 === Number(m[1]) || Number(m[2]) > 99 ? Number(m[1]) : Number(m[2]) - 7;
  const d = s.replace(/\D/g, "");
  for (let i = 1; i < d.length; i++) if (Number(d.slice(0, i)) + 7 === Number(d.slice(i))) return Number(d.slice(0, i));
  return int(s, 0);
}
/** "Weapon Prof. A/Bows" and its misreadings, or the nearest known feat or technique. */
function featName(t) {
  const s = tidy(t).replace(/^Technique\s*/i, "").replace(/^[[({]+|[\])}J]+$/g, "").trim(), p = s.match(/^\W*(?:(\w?eapon|\w?eapen|wecpon)|armou?r)\s+pr\S*(?:\s*[;:.])?\s*([AS5#])?\s*[/;:#w'.]*\s*(.*)$/i);
  if (p) {
    const kind = p[3].replace(/^[/#\\]/, ""), of = p[1] ? nearestWord(kind, Object.values(WEAPON_CATEGORIES), 0.45) : /n[oe]n/i.test(kind) ? "Non-Metallic Armor" : /shi/i.test(kind) ? "Shields" : "Metallic Armor";
    return `${p[1] ? "Weapon" : "Armor"} Proficiency ${/[S5]/.test(p[2] ?? "") ? "S" : "A"}/${of}`;
  }
  return nearestWord(s, FEAT_NAMES);
}
const gearName = (t) => { const s = tidy(t).replace(/^[[({]|[\])}]$/g, ""), plus = /\s\+1?$/.test(s) ? " +1" : ""; return (key(s).length > 2 ? nearestWord(s.replace(/\s\+1?$/, ""), GEAR_NAMES) : "") + (plus && key(s) ? plus : ""); };
const junk = (t) => key(t).length < 4 || /^(?:\p{L}{1,2}\s)+\p{L}{0,2}$/u.test(key(t));
const bracketed = (lines) => joinLines(lines).split(/[[\](){}<>|]+/).map((t) => tidy(t.replace(/\/ /g, "/"))).filter((t) => key(t).length > 3 && !/^techn\w*$|^spellsongs?$/i.test(key(t)));
const money = (t) => int(clean(t).replace(/(\d)[,.](?=\d{3})/g, "$1").replace(/^(\d+)6$/, "$1").replace(/[oO]/g, "0"), 0);   // the G of "90G" often looks like a 6

/** A number in running text, where an old-style 1 is read as a letter. */
const num = (t) => int(clean(t).replace(/[Il|]/g, "1"), 0);

function item(t) {
  const s = tidy(t).replace(/^-\s*/, ""), a = s.match(/^(\d+)\s*x\s+(.+)$/i), b = s.match(/^(.+?)\s*x\s*(\d+)$/i);
  return a ? { name: tidy(a[2]), qty: Number(a[1]) } : b ? { name: tidy(b[1]), qty: Number(b[2]) } : { name: s, qty: 1 };
}

const languages = (v, sides) => sides.flatMap((s) => cols(v, `lang${s}`).map((n, i) => ({ name: nearestWord(clean(n).replace(/\(\s*\)?\s*$|\s+\)$/, ""), TONGUES), talk: v[`talk${s}.${i}`] === true, read: v[`read${s}.${i}`] === true }))).filter((l) => l.name && (l.talk || l.read));

/** Six scores with the bonus printed beside each, which tells whether the score was read well. */
function scoresOf(v, warnings) {
  const out = {}, names = { dex: "Dexterity", agi: "Agility", str: "Strength", vit: "Vitality", int: "Intelligence", mnd: "Spirit" };
  for (const k of Object.keys(names)) {
    const t = clean(v[`score.${k}`]), sum = t.split("+").filter(Boolean).reduce((s, n) => s + int(n, 0), 0), mod = v[`mod.${k}`] ? int(v[`mod.${k}`], null) : null;
    out[k] = sum;
    if (!sum && mod) { out[k] = mod * 6; warnings.push(`${names[k]} could not be read. ${mod * 6} is the lowest score with the printed bonus.`); }
    else if (!sum) warnings.push(`${names[k]} could not be read.`);
    else if (mod !== null && Math.floor(sum / 6) !== mod) {
      const fixed = [10, 20].map((n) => n + (sum % 10)).find((n) => Math.floor(n / 6) === mod);
      if (sum < 10 && fixed) out[k] = fixed; else warnings.push(`${names[k]} was read as ${sum}, which does not fit the printed bonus of ${mod}.`);
    }
  }
  return out;
}

/** The ancestry, which the name of a sample character often repeats. */
function raceName(t, name) {
  const near = nearestWord(t, RACES);
  return RACES.includes(near) ? near : RACES.find((r) => key(name).split(" ").includes(key(r))) ?? near;
}

function frontOf(f, page) {
  const v = f.values, warnings = [CHECK], race = raceName(v.race, v.name), abilities = scoresOf(v, warnings);
  const classes = (v.classes ?? []).map((c, i) => ({ name: nearestWord(tidy(c.t).replace(/\s*[\d|]+$/, "").replace(/\s*\(.*$/, ""), JOBS), god: tidy(tidy(c.t).match(/\(([^)]{3,})/)?.[1] ?? ""), level: int(v.levels?.[i], 0) })).filter((c) => key(c.name).length > 2);
  const level = int(v.level, 0) || Math.max(1, ...classes.map((c) => c.level));
  for (const c of classes) if (!c.level || c.level > 15) { c.unread = c.level === 0; c.level = c.level > 15 ? c.level % 10 || 1 : 1; warnings.push(`The level of ${c.name} could not be read.`); }
  const god = classes.find((c) => c.god)?.god ?? "";
  for (const c of classes) delete c.god;
  const learned = [...texts(v.auto), ...texts(v.arts)];
  const feats = [...new Set([...cols(v, "feat").map((t) => String(t ?? "").replace(/[[\]{}|]/g, " ")), ...bracketed(texts(v.auto)), ...bracketed(texts(v.arts))].filter((t) => !junk(t)).map(featName))];
  return {
    kind: "character", printed: true, name: tidy(v.name), race, god, level, abilities, classes, languages: languages(v, ["", "2"]), feats, hp: 0, mp: 0, money: 0, equipment: [], inventory: [], page, warnings,
    text: [texts(v.background).length && `Background: ${texts(v.background).map((t) => t.replace(/^\W*[OA](?=\p{Lu}\p{Ll})/u, "")).join(", ")}`, texts(v.racial).length && `Racial abilities: ${texts(v.racial).join(" ")}`, learned.length && `Techniques and other abilities: ${learned.join(" ")}`].filter(Boolean).join("\n"),
  };
}

function backOf(e, f) {
  const v = f.values, name = (t) => tidy(t).replace(/^[[({]|[\])}]$/g, "");
  e.hp = int(v.hp, 0); e.mp = int(v.mp, 0); e.money = money(v.money);
  e.equipment = [...new Set([...cols(v, "weapon"), v.armor, v.shield].filter((t) => !junk(name(t))).map(gearName))];
  e.inventory = [...cols(v, "worn").filter((t) => !junk(name(t))).map((t) => ({ name: gearName(t), qty: 1 })), ...texts(v.items).map(item), ...cols(v, "use").map(item)].filter((i) => key(i.name).length > 2).map((i) => ({ ...i, name: gearName(i.name) }));
}
function finish(e) {
  const casts = (c) => CLASSES.find((k) => k.name === c.name)?.type === "magicuserskill";
  if (!RACES.includes(e.race)) e.race = RACES.find((r) => key(e.title || e.name).split(" ").includes(key(r))) ?? e.race;
  // the printed MP tell the levels of magic classes that could not be read
  const lost = e.classes.filter((c) => c.unread && casts(c)), points = (e.mp - e.abilities.mnd) / 3 - e.classes.filter((c) => casts(c) && !c.unread).reduce((s, c) => s + c.level, 0), each = points / lost.length;
  if (lost.length && Number.isInteger(each) && each > 0 && each < 16) for (const c of lost) { c.level = each; e.warnings = e.warnings.map((w) => (w === `The level of ${c.name} could not be read.` ? `The level of ${c.name} was worked out from the MP.` : w)); }
  e.level = Math.max(e.level, ...e.classes.map((c) => c.level));
  for (const c of e.classes) delete c.unread;
  if (e.hp && e.hp < e.level + e.abilities.vit) { e.warnings.push(`HP was read as ${e.hp} and was worked out from Vitality and level instead.`); e.hp = e.level * 3 + e.abilities.vit; }
  if (e.mp && e.mp < e.abilities.mnd - 1) e.mp = 0;
  const caster = e.classes.filter(casts).reduce((s, c) => s + c.level, 0);
  if (!e.hp) { e.hp = e.level * 3 + e.abilities.vit; e.warnings.push("HP could not be read and were worked out."); }
  if (!e.mp || e.mp > (caster * 3 + e.abilities.mnd) * 2) { if (e.mp) e.warnings.push(`MP was read as ${e.mp} and was worked out from Spirit and classes instead.`); e.mp = caster * 3 + e.abilities.mnd; }
  e.learnsSpells = caster > 0;
  delete e.open;
  return e;
}

function pcCard(f, page, file) {
  const v = f.values, warnings = [CHECK], [race, gender, age] = clean(v.race).split("/").map(tidy);
  const levels = cols(v, "clslevel"), classes = cols(v, "class").map((n, i) => ({ name: nearestWord(n, JOBS), level: int(levels[i], 1) })).filter((c) => key(c.name).length > 2);
  const stage = file.match(/(?:^|[\s_-])(\d-?[AB]|\d-initial)$/i)?.[1]?.replace(/-initial/i, "");
  return finish({ kind: "character", printed: true, name: `${tidy(v.name)}${stage ? ` (${stage === "1" ? "Start" : stage.toUpperCase()})` : ""}`, race: nearestWord(race, RACES), god: "", level: int(v.level, 1), abilities: scoresOf(v, warnings), classes, languages: languages(v, [""]), feats: bracketed(texts(v.feats)).map(featName), hp: int(v.hp, 0), mp: int(v.mp, 0), money: 0, equipment: [], inventory: [], page, warnings, text: [[gender, age].filter(Boolean).join(", "), texts(v.racial).length && `Racial abilities: ${texts(v.racial).join(" ")}`].filter(Boolean).join("\n") });
}

const LABELS = ["Intelligence", "Perception", "Disposition", "Language", "Habitat", "Soulscars", "Movement Speed", "Initiative"], USES = ["Passive", "Active", "Declared", "Declaration", "Major Action", "Minor Action", "Preparation"];
function monsterCard(f, page, file) {
  const v = f.values, info = joinLines(texts(v.info)).replace(/((?:Movement )?[\p{L}\d]{6,14})\s*[:;]/gu, (all, w) => { const l = nearestWord(w, LABELS, 0.4); return LABELS.includes(l) ? `${l}:` : all; }), get = (n) => { const m = info.match(new RegExp(`${n}\\s*[:;.]\\s*(.*?)(?=\\s*(?:Intelligence|Perception|Disposition|Language|Habitat|Soulscars?|Movement Speed|Init\\w*tive)\\s*[:;.]|$)`, "i")); return m ? tidy(m[1]) : ""; };
  const abilities = [];
  for (const l of texts(v.skills)) {
    const m = l.match(/^(.{3,70}?)\s*[[({]\s*(\p{Lu}[\p{L} ]{4,14})[\])}]?$/u), use = m ? nearestWord(m[2], USES, 0.35) : "";
    if (USES.includes(use)) abilities.push({ name: tidy(m[1]), kind: { "Major Action": "main", Active: "main", "Minor Action": "aux", Declared: "decla", Declaration: "decla", Preparation: "prep" }[use] ?? "constant", text: "" });
    else if (abilities.length) abilities.at(-1).text = joinLines([abilities.at(-1).text, l]);
    else if (!/^none$/i.test(l)) abilities.push({ name: "Unique Skill", kind: "constant", text: l });
  }
  const rolls = cols(v, "roll"), loot = cols(v, "loot").map((l, i) => { const [value, ...what] = texts(l), t = clean(rolls[i]).replace(/[~—–=]+/g, "-").replace(/\s/g, ""), n = t.match(/^(\d+)-?(\d+)?/); return { roll: /al|way/i.test(t) || !n ? "Always" : n[2] && Number(n[2]) >= Number(n[1]) ? `${n[1]}-${n[2]}` : /-$/.test(t) ? `${n[1]}+` : n[1], text: joinLines([/\d/.test(value ?? "") ? value.replace(/[oO]/g, "0") : value ?? "", ...what]) }; }).filter((l) => key(l.text).length > 2 && !/^none$/i.test(l.text));
  return {
    kind: "monster", name: cardName(v.name, file.replace(/\s*\d$/, "")), page, level: int(v.level, 1), classType: monsterClass(v.type), typeText: tidy(v.type), intelligence: get("Intelligence"), perception: get("Perception"), disposition: get("Disposition"), language: get("Language"), habitat: get("Habitat"), soulscars: int(get("Soulscars?"), 0),
    obscurity: int(v.obscurity, 0), vulnerability: int(v.vulnerability, 0), weakness: tidy(clean(v.weakness).replace(/^.*?Point\s*[:;.]?\s*/i, "")), initiative: int(get("Init\\w*tive"), 0), move: get("Movement Speed"), fortitude: bonusOf(v.fortitude), willpower: bonusOf(v.willpower),
    parts: [{ name: texts(v["style.0"])[0] ?? "", hit: bonusOf(v.hit), damage: int(clean(v.damage).replace(/^2?d/i, ""), 0), dodge: bonusOf(v.dodge), defense: int(v.defense, 0), hp: int(v.hp, 0), mp: int(v.mp, 0) }], abilities, loot, extra: null, text: "", warnings: [CHECK],
  };
}

/** The name on a card. A name that is nowhere in the books is held against the name of the file. */
function cardName(lines, file) {
  const t = tidy(texts(lines).filter((l) => key(l).length > 2).join(" ")).replace(/\s*\([^)]*\)?$/, ""), name = nearestWord(t, GEAR_NAMES), bare = (s) => key(s).replace(/ /g, "");
  if (bare(file).length > 3 && distance(bare(file), bare(t)) <= 1) return t.length >= file.length ? t : tidy(file);
  return GEAR_NAMES.includes(name) && Math.abs(name.length - t.length) < 3 ? name : GEAR_NAMES.find((n) => bare(n) === bare(file)) ?? (key(file).length > 3 && distance(bare(file), bare(t)) < bare(file).length * 0.5 ? tidy(file) : name);
}

function itemCard(f, page, whole, file) {
  const v = f.values, name = cardName(v.name, file), note = joinLines(texts(v.note)), all = `${note} ${texts(v.price).join(" ")} ${whole} ${texts(v.power).join(" ")}`, price = money(all.match(/Price\s*[:;.]?\s*([\d,]+)/i)?.[1] ?? "0"), power = all.match(/Power\s*[:;.]?\s*([\dIl|]{1,3})/i);
  const row = cols(v, "row").map((t) => int(t, null)), table = row.length === 10 && row.every((n, i) => n !== null && (!i || n >= row[i - 1])) ? row : null, art = { page, whole: true }, base = { name, page, price, power: power ? num(power[1]) : null, powerTable: table, art, warnings: [CHECK] };
  if (/Minimum Strength|handed/i.test(all)) {
    const kind = note.match(/^\W*([A-Za-z]+)/)?.[1] ?? "", crit = int(v.crit, 10);
    return { kind: "weapon", ...base, ...weaponCategory(WEAPON_CATEGORIES[key(kind)] ? kind : `${kind} ${name}`), usage: /two-?\s?handed/i.test(all) ? "2H" : "1H", rank: "B", minStr: num(all.match(/Strength\s*[:;.]?\s*([\dIl|]{1,2})/i)?.[1]), range: all.match(/Range\s*(\d\s*\(\d+\s*m\))/i)?.[1] ?? "", accuracy: int(v.accuracy, 0), damage: int(v.damage, 0), crit: crit >= 8 && crit <= 12 ? crit : 10, text: "" };
  }
  const herb = /herb|grass/i.test(name), potion = /potion/i.test(name);
  return { kind: "gear", ...base, itemType: herb ? "herb" : potion ? "potion" : "", restores: "", text: "", crit: undefined };
}
function armorCard(f, page, whole, file) {
  const v = f.values, shield = /\bshield\b/i.test(whole);
  whole = `${joinLines(texts(v.note))} ${whole}`;
  return { kind: "armor", name: cardName(v.name, file), page, category: shield ? "shield" : /non-?\s?met/i.test(whole) ? "nonmetalarmor" : /metal/i.test(whole) ? "metalarmor" : "nonmetalarmor", rank: "B", minStr: num(whole.match(/Strength\s*[:;.]?\s*([\dIl|]{1,2})/i)?.[1]), defense: int(v.defense, 0), evasion: int(v.evasion, 0), magicDefense: 0, price: money(whole.match(/Price\s*[:;.]?\s*([\d,]+)/i)?.[1] ?? "0"), text: "", art: { page, whole: true }, warnings: [CHECK] };
}

/** Text of recognised lines, without specks and rows of nonsense. */
export function plainLines(lines) {
  return lines.map((l) => {
    const words = l.words.filter((w) => w.c > 40 && clean(w.t)), sure = words.filter((w) => w.c > 70 && /\p{L}{2}|\d/u.test(w.t));
    return { ...l, text: words.map((w) => w.t).join(" "), good: sure.length > 0 && sure.length >= words.length * 0.45 };
  }).filter((l) => l.good);
}
export const goodWords = (lines) => lines.flatMap((l) => l.words).filter((w) => w.c > 75 && /\p{L}{3}/u.test(w.t)).length;

/** Recognised lines as paragraphs of HTML: a gap or a change of size starts a new one. */
export function linesHtml(lines) {
  const out = [];
  let last = null;
  for (const l of plainLines(lines)) {
    const h = l.b[3] - l.b[1], near = last && l.b[1] - last.b[3] < h * 0.9 && l.b[1] > last.b[1] && Math.abs(l.b[0] - last.b[0]) < h * 4;
    if (near) out[out.length - 1] = joinLines([out.at(-1), l.text]); else out.push(l.text);
    last = l;
  }
  return out.map((t) => `<p>${esc(tidy(t) || t)}</p>`).join("");
}

/** Recognised lines as the positioned text a PDF page would give, so that the parsers of books can read a scan. */
export function pageFromLines(num, width, height, lines, k = 1) {
  const items = [];
  for (const l of plainLines(lines)) for (const w of l.words) if (w.c > 40 && clean(w.t)) items.push({ x: w.b[0] * k, y: (l.b[3] - (l.b[3] - l.b[1]) * 0.22) * k, w: (w.b[2] - w.b[0]) * k, s: Math.round(Math.min(l.size, l.b[3] - l.b[1]) * k * 0.72 * 2) / 2, f: "OCR", t: w.t });
  return { num, width: width * k, height: height * k, items, cells: [], pics: [], marks: [], scanned: true };
}

/** Names, descriptions and portraits for sheets whose own page does not say who they are: books print them on the pages before. */
export function nameSheets(reads, pages) {
  const at = new Map(pages.map((p) => [p.num, p])), forms = new Set(reads.filter((r) => r.forms.length).map((r) => r.num));
  for (const r of reads) {
    if (r.title || !r.forms.some((f) => /^front/.test(f.id))) continue;
    for (let n = r.num - 1; n >= r.num - 6 && at.has(n) && !(r.title || (forms.has(n) && r.about)); n--) {
      const p = at.get(n), print = p.items.filter((i) => /\p{L}/u.test(i.t)), text = joinLines(print.map((i) => i.t));
      if (/^character description/i.test(text)) r.about = clean(text.replace(/^character description/i, "")).replace(/ -(?= )/g, "-").replace(/\s+([,.;:!?])/g, "$1");
      else if (p.marks?.length || (print.length && text.length < 60)) { r.title = clean(p.marks?.[0]?.text ?? text); r.portrait = n; }
    }
  }
  return reads;
}

/**
 * Characters, monsters and items on the forms of a document. `reads` are { num, forms, lines, title, file } in reading
 * order: the two halves of a character sheet may stand on facing pages.
 */
export function formEntries(reads) {
  const out = [], blank = (e) => e.kind === "character" && !e.classes.length && Object.values(e.abilities).filter(Boolean).length < 4;
  let sheet = null;
  for (const r of reads) {
    const whole = plainLines(r.lines ?? []).map((l) => l.text).join(" ");
    for (const f of r.forms ?? []) {
      if (/^front/.test(f.id)) { sheet = frontOf(f, r.num); sheet.open = true; sheet.title = r.title ?? ""; if (r.about) sheet.text = `${r.about}\n${sheet.text}`; if (r.portrait) sheet.art = { page: r.portrait, portrait: true }; out.push(sheet); }
      else if (/^back/.test(f.id)) { if (sheet?.open && r.num - sheet.page <= 1) { backOf(sheet, f); sheet.open = false; } }
      else if (f.id === "pcCard") out.push({ ...pcCard(f, r.num, r.file ?? ""), art: { page: r.num, crop: [0.027, 0.027, 0.427, 0.427] } });
      else if (f.id === "monsterCard") out.push(monsterCard(f, r.num, r.file ?? ""));
      else if (f.id === "itemCard") out.push(itemCard(f, r.num, whole, r.file ?? ""));
      else if (f.id === "armorCard") out.push(armorCard(f, r.num, whole, r.file ?? ""));
    }
  }
  for (let n = out.length - 1; n >= 0; n--) if (blank(out[n])) out.splice(n, 1);
  const sheets = out.filter((e) => e.kind === "character" && "title" in e).map(finish), names = new Map();
  for (const e of sheets) {
    const top = [...e.classes].sort((a, b) => b.level - a.level)[0]?.name ?? "Adventurer";
    e.base = e.name || tidy(e.title) || `${e.race || "Sample"} ${top}`;
    delete e.title;
    names.set(key(e.base), (names.get(key(e.base)) ?? 0) + 1);
  }
  const used = new Set();
  for (const e of sheets) {
    let n = names.get(key(e.base)) > 1 ? `${e.base} (Level ${e.level})` : e.base;
    for (let i = 2; used.has(key(n)); i++) n = `${e.base} (Level ${e.level}, ${i})`;
    used.add(key(n)); e.name = n; delete e.base;
  }
  return out.filter((e) => key(e.name)).map((e) => ({ ...e, ocr: true }));
}
