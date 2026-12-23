/** Structured input: this module's own JSON, Foundry document exports, and rows from JSON, CSV or spreadsheets. */
import { KINDS, classInfo, schoolOf, abilityOf } from "./kinds.js";
import { weaponCategory, monsterClass, modFixed, monsterSkills } from "./parse-sheets.js";
import { ratingOf } from "./power.js";
import { clean, has, int, key, stripHtml } from "./util.js";

export const FORMAT = "swordworldimporter";

const KIND_WORDS = [
  ["weapon", /^weapons?$/], ["armor", /^armou?rs?$|^shields?$/], ["accessory", /^accessor(y|ies)$/], ["gear", /^(gear|items?|equipment|consumables?|potions?|herbs?|goods)$/],
  ["spell", /^(spells?|magic)$/], ["feat", /^(combat )?(feats?|abilit(y|ies)|talents?)$|^combatability$/], ["raceability", /^(racial|race|ancestry) ?abilit(y|ies)$/], ["language", /^languages?$/],
  ["class", /^(class(es)?|skills?)$/], ["check", /^(skill )?checks?$/], ["technique", /^(techniques?|enhancearts|enhancer arts?)$/], ["monster", /^(monsters?|enem(y|ies)|creatures?|bestiary|stat ?blocks?)$/], ["table", /^(roll ?)?tables?$/], ["journal", /^(journals?|rules?|notes?|lore)$/],
];
/** Entry kind for a word such as "Weapons" or "racial ability". */
export const kindOf = (w) => { const k = key(w); return k in KINDS && k !== "raw" ? k : KIND_WORDS.find(([, re]) => re.test(k))?.[0] ?? ""; };

/** Case-insensitive access to a record by any of several column names. */
function reader(rec) {
  const map = new Map(Object.entries(rec).map(([k, v]) => [key(k).replace(/\s/g, ""), v]));
  return (...names) => { for (const n of names) { const v = map.get(key(n).replace(/\s/g, "")); if (has(v)) return typeof v === "string" ? v.trim() : v; } return ""; };
}

/** One loose record to an entry, or null when it has no name or kind. */
export function entryFromRecord(rec, hint = "") {
  if (!rec || typeof rec !== "object") return null;
  const g = reader(rec);
  const name = clean(g("name", "title"));
  if (!name) return null;
  let kind = kindOf(g("kind", "entry type")) || kindOf(hint) || kindOf(g("type"));
  if (!kind) {
    if (has(g("obscurity", "initiative", "preemptive")) && has(g("hp"))) kind = "monster";
    else if (has(g("mp", "mp cost", "consumption")) && has(g("target", "range"))) kind = "spell";
    else if (has(g("power")) && has(g("min strength", "minstr", "reqstr"))) kind = "weapon";
    else if (has(g("defense", "defence", "evasion"))) kind = "armor";
    else if (has(g("prerequisites", "prereq", "risk"))) kind = "feat";
    else if (has(g("price", "cost"))) kind = "gear";
    else return null;
  }
  const text = clean(g("text", "effect", "description", "summary", "overview")).length ? stripHtml(String(g("text", "effect", "description", "summary", "overview"))).trim() : "";
  const base = { kind, name, text, page: int(g("page"), 0) || null, warnings: [] };
  const table = g("power table", "powertable");
  const powerTable = Array.isArray(table) ? table.map(Number).slice(-10) : typeof table === "string" && table ? table.split(/[\s,/|]+/).slice(-10).map((n) => Number(n) || 0) : null;
  const power = has(g("power", "power rating")) ? int(g("power", "power rating")) : ratingOf(powerTable);
  const num = (...n) => int(g(...n));
  switch (kind) {
    case "class": { const c = classInfo(name); return { ...base, name: c?.name ?? name, printed: name, expTable: /^(a|heroic|major)/i.test(g("exp table", "exptable", "tier", "exp")) ? "A" : has(g("exp table", "exptable", "tier", "exp")) ? "B" : c?.exp ?? "B", classType: g("class type", "classtype") || c?.type || "otherskill" }; }
    case "weapon": return { ...base, ...weaponCategory(g("category", "weapon category") || name), usage: clean(g("usage", "hands", "use")).toUpperCase().match(/^(S2H|P2H|2HT|[12]H[BRTN#]?)/)?.[0] ?? "1H", rank: clean(g("rank") || "B").toUpperCase(), minStr: num("min strength", "minstr", "reqstr", "strength"), accuracy: num("accuracy", "hit", "acc"), damage: num("damage", "extra damage", "dmod"), power, powerTable, crit: int(g("critical", "crit", "cvalue"), 10), range: String(g("range")), price: num("price", "cost") };
    case "armor": { const cat = key(g("category", "armor type", "armortype", "type")); return { ...base, category: /shield/.test(`${cat} ${key(name)}`) ? "shield" : /non/.test(cat) ? "nonmetalarmor" : /metal/.test(cat) ? "metalarmor" : "nonmetalarmor", rank: clean(g("rank") || "B").toUpperCase(), minStr: num("min strength", "minstr", "reqstr", "strength"), defense: num("defense", "defence", "def", "pp"), evasion: num("evasion", "dodge", "eva"), magicDefense: num("magic defense", "magicdefense", "mpp"), price: num("price", "cost") }; }
    case "accessory": return { ...base, part: String(g("part", "slot")), price: num("price", "cost") };
    case "gear": { const t = key(`${g("item type", "itemtype", "category")} ${name}`); return { ...base, itemType: /herb|grass/.test(t) ? "herb" : /potion/.test(t) ? "potion" : /repair/.test(t) ? "repair" : "", price: num("price", "cost"), power, powerTable, restores: power !== null ? (/mp/i.test(g("restores")) || /\bmp\b/i.test(text) ? "mp" : "hp") : "", useTime: String(g("use time", "usetime", "time")), special: String(g("special", "notes")) }; }
    case "spell": return { ...base, school: schoolOf(g("school", "magic", "class", "spell type")) || "", level: int(g("level", "lv"), 1), mp: num("mp", "mp cost", "mpcost", "cost", "consumption"), target: String(g("target")), range: String(g("range")), format: String(g("format", "shape")), duration: String(g("duration", "time")), resistance: String(g("resistance", "resist")), attribute: String(g("attribute", "element")), power, powerTable, crit: 10, heals: /\b(?:restores?|recovers?|heals?)\b[^.]*\bhp\b/i.test(text) || g("heals") === true, warnings: schoolOf(g("school", "magic", "class", "spell type")) ? [] : ["The magic type was not found. Choose it before importing."] };
    case "feat": return { ...base, prereq: String(g("prerequisites", "prereq", "requirement", "requirements")), use: String(g("use", "usage")), applies: String(g("applies", "application")), risk: String(g("risk")), learned: g("learned") === true || /^(yes|true|1)$/i.test(g("learned")) };
    case "raceability": case "language": return { ...base, race: clean(g("race", "ancestry")), talk: !/^(no|false|0|)$/i.test(String(g("talk", "speak", "conversation"))), read: !/^(no|false|0|)$/i.test(String(g("read", "reading"))) };
    case "check": return { ...base, ability: abilityOf(g("ability", "attribute", "score")) || clean(g("ability")).toLowerCase(), classes: (Array.isArray(g("classes")) ? g("classes") : String(g("classes", "class")).split(/[,/;]|\bor\b/)).map(clean).filter(Boolean), group: clean(g("group", "package")), note: String(g("note")) };
    case "technique": return { ...base, level: int(g("level"), 1), mp: int(g("mp", "mp cost", "cost"), 3), duration: String(g("duration", "time")) };
    case "monster": {
      const list = (v) => (Array.isArray(v) ? v : has(v) ? String(v).split(/\n|;/).map((x) => x.trim()).filter(Boolean) : []);
      const parts = Array.isArray(g("parts", "sections")) ? g("parts", "sections") : [{ name: String(g("attack", "attack method", "style")), hit: modFixed(g("accuracy", "hit")).mod, damage: int(String(g("damage")).replace(/^\s*2d6?/i, "") || 0), dodge: modFixed(g("evasion", "dodge")).mod, defense: num("defense", "defence", "pp"), hp: num("hp"), mp: num("mp") }];
      return { ...base, level: int(g("level", "lv"), 1), classType: monsterClass(g("class type", "classtype", "category", "classification", "type")), intelligence: String(g("intelligence", "intellect")), perception: String(g("perception")), disposition: String(g("disposition", "reaction")), soulscars: num("soulscars", "impurity"), language: String(g("language", "languages")), habitat: String(g("habitat")), obscurity: num("obscurity", "reputation", "popularity"), vulnerability: num("vulnerability", "weakpoint"), weakness: String(g("weakness")), initiative: num("initiative", "preemptive"), move: String(g("move", "movement", "movement speed")), fortitude: modFixed(g("fortitude", "vit")).mod, willpower: modFixed(g("willpower", "mnd")).mod, parts,
        abilities: list(g("abilities", "unique skills", "skills")).flatMap((a) => (typeof a === "string" ? monsterSkills([a]) : [{ name: clean(a.name), text: clean(a.text ?? a.description), kind: a.kind }])),
        loot: list(g("loot", "spoils")).map((l) => (typeof l === "string" ? { roll: l.match(/^([^:]+):/)?.[1] ?? "", text: l.replace(/^[^:]+:\s*/, "") } : l)), extra: null };
    }
    case "table": {
      const results = (Array.isArray(g("results", "rows")) ? g("results", "rows") : String(g("results", "rows")).split("\n")).filter(has).map((r, i) => (typeof r === "string" ? { range: [i + 1, i + 1], text: r } : { range: Array.isArray(r.range) ? r.range : [int(r.range ?? r.roll, i + 1), int(r.range ?? r.roll, i + 1)], text: clean(r.text ?? r.name) }));
      return results.length ? { ...base, formula: String(g("formula", "roll")) || `1d${Math.max(...results.map((r) => r.range[1]))}`, results } : null;
    }
    case "journal": return { ...base, pages: Array.isArray(g("pages")) ? g("pages").map((p) => ({ name: clean(p.name) || name, level: p.level ?? 1, html: String(p.html ?? p.text ?? "") })) : [{ name, level: 1, html: String(g("html", "text", "description")) }], text: "" };
    default: return null;
  }
}

const ITEM_TYPES = new Set(["weapon", "armor", "accessory", "item", "spell", "enhancearts", "magicalsong", "ridingtrick", "alchemytech", "phasearea", "tactics", "infusion", "barbarousskill", "essenceweave", "otherfeature", "check", "resource", "combatability", "skill", "raceability", "language", "monsterability", "action", "session"]);
const ACTOR_TYPES = new Set(["character", "npc", "monster"]);
/** Which Foundry document an exported object is, or "". */
export function foundryType(o) {
  if (!o || typeof o !== "object" || !o.name) return "";
  if (o.system && typeof o.system === "object" && ACTOR_TYPES.has(o.type)) return "Actor";
  if (o.system && typeof o.system === "object" && ITEM_TYPES.has(o.type)) return "Item";
  if (Array.isArray(o.results) && has(o.formula) && !o.kind && !o.entries) return "RollTable";
  if (Array.isArray(o.pages) && !o.kind && (o._id || o._stats || o.ownership || o.pages.some((p) => p?.type === "text" || p?.type === "image"))) return "JournalEntry";
  return "";
}
export const isYtsheet = (o) => !!o && typeof o === "object" && ("monsterName" in o || ("lv" in o && "statusNum" in o));

/** Entries from parsed JSON of any supported shape. `other` collects ytsheet objects for the system's own reader. */
export function parseJson(json, hint = "", depth = 0) {
  const entries = [], other = [];
  const put = (r) => { entries.push(...r.entries); other.push(...r.other); };
  if (depth > 4 || !json || typeof json !== "object") return { entries, other };
  if (Array.isArray(json)) { for (const x of json) put(parseJson(x, hint, depth + 1)); return { entries, other }; }
  if (json.format === FORMAT && Array.isArray(json.entries)) return { entries: json.entries.filter((e) => e && e.name && e.kind in KINDS).map((e) => ({ ...e, warnings: e.warnings ?? [] })), other, source: clean(json.source) };
  if (isYtsheet(json)) return { entries, other: [json] };
  const doc = foundryType(json);
  if (doc) return { entries: [{ kind: "raw", documentName: doc, docType: json.type ?? doc, name: clean(json.name), data: json, text: "", warnings: [] }], other };
  const e = entryFromRecord(json, hint);
  if (e) return { entries: [e], other };
  for (const [k, v] of Object.entries(json)) if (v && typeof v === "object") put(parseJson(v, kindOf(k) || hint, depth + 1));
  return { entries, other };
}
