/** Form fields of every entry kind, used by the builder and by the importer's review step. */
import { ABILITIES, ARMOR_CATEGORIES, CLASSES, ITEM_TYPES, MONSTER_CLASSES, SCHOOLS, WEAPON_CATEGORIES } from "./kinds.js";
import { has, int } from "./util.js";

const T = (name, label, o = {}) => ({ name, label, type: "text", ...o });
const N = (name, label, o = {}) => ({ name, label, type: "number", def: 0, ...o });
const A = (name, label, o = {}) => ({ name, label, type: "textarea", wide: true, ...o });
const S = (name, label, options, o = {}) => ({ name, label, type: "select", options, def: Object.keys(options)[0], ...o });
const B = (name, label, o = {}) => ({ name, label, type: "checkbox", def: false, ...o });
const R = (name, label, fields, o = {}) => ({ name, label, type: "rows", fields, wide: true, def: [], ...o });

const schools = Object.fromEntries(SCHOOLS.map(([k, , l]) => [k, l]));
const POWER = [T("power", "Power rating", { type: "number", def: null, hint: "Leave empty when nothing is rolled on the Power Table." }), T("powerTable", "Power Table row (3 to 12)", { type: "numbers", hint: "Ten numbers. Needed only for ratings the system has no row for." })];
const TEXT = A("text", "Text");
const NAME = T("name", "Name", { required: true });

export const SCHEMA = {
  weapon: [NAME, S("category", "Category", WEAPON_CATEGORIES), S("weaponType", "Damage type", { blade: "Edged", blow: "Blunt" }), S("usage", "Usage", Object.fromEntries(["1H", "1HB", "1HR", "1HT", "1HN", "1H#", "2H", "S2H", "P2H", "2HT", "2H#"].map((u) => [u, u]))), T("rank", "Rank", { def: "B" }), N("minStr", "Minimum strength"), N("accuracy", "Accuracy"), N("damage", "Extra damage"), ...POWER, N("crit", "Critical value", { def: 10 }), T("range", "Range"), N("price", "Price (G)"), TEXT],
  armor: [NAME, S("category", "Category", ARMOR_CATEGORIES), T("rank", "Rank", { def: "B" }), N("minStr", "Minimum strength"), N("defense", "Defense"), N("evasion", "Evasion"), N("magicDefense", "Magic defense"), N("price", "Price (G)"), TEXT],
  accessory: [NAME, T("part", "Worn on"), N("price", "Price (G)"), TEXT],
  gear: [NAME, S("itemType", "Type", ITEM_TYPES, { def: "" }), N("price", "Price (G)"), ...POWER, S("restores", "Restores", { "": "Nothing", hp: "HP", mp: "MP" }), T("useTime", "Time to use"), T("special", "Special"), TEXT],
  spell: [NAME, S("school", "Magic", schools), N("level", "Level", { def: 1 }), N("mp", "MP cost"), T("target", "Target"), T("range", "Range"), T("format", "Format"), T("duration", "Duration"), T("resistance", "Resistance"), T("attribute", "Attribute"), ...POWER, N("crit", "Critical value", { def: 10 }), B("heals", "Heals instead of damaging"), TEXT],
  feat: [NAME, T("prereq", "Prerequisites"), T("use", "Use"), T("applies", "Applies to"), T("risk", "Risk"), B("secret", "Secret of a fighting school"), N("reputation", "Reputation cost (secrets)"), B("learned", "Gained automatically from a class"), TEXT],
  raceability: [NAME, T("race", "Ancestry", { required: true, hint: "The character wizard offers it to this ancestry." }), TEXT],
  language: [NAME, T("race", "Ancestry", { required: true }), B("talk", "Spoken", { def: true }), B("read", "Read and written", { def: true })],
  class: [NAME, S("expTable", "Experience table", { A: "A (heroic)", B: "B (common)" }), S("classType", "Class family", { fighterskill: "Warrior", magicuserskill: "Magic user", otherskill: "Other" }), TEXT],
  check: [NAME, S("ability", "Ability", ABILITIES), T("classes", "Classes", { type: "list", list: CLASSES.map((c) => c.name), hint: "Separated by commas. Empty means adventurer level." }), T("group", "Group", { hint: "For example Technique, Movement, Observation or Knowledge." }), T("note", "Note"), TEXT],
  technique: [NAME, N("level", "Level", { def: 1 }), N("mp", "MP cost", { def: 3 }), T("duration", "Duration"), TEXT],
  art: [NAME, S("artType", "Ability", { song: "Spellsong", finale: "Finale", stunt: "Mounted stunt", evocation: "Evocation", aspect: "Aspect", tactic: "Stratagem", essence: "Essence weaving", infusion: "Infusion" }), N("level", "Level", { def: 1 }), T("needs", "Prerequisites"), T("cost", "Cost"), T("target", "Target"), T("range", "Range"), T("duration", "Duration"), T("resistance", "Resistance"), T("attribute", "Attribute"), T("race", "Ancestry", { hint: "Infusions only. Empty means any." }), T("cards", "Material cards", { hint: "Evocations only." }), T("mounts", "Mounts", { hint: "Mounted stunts only." }), T("part", "Body part"), T("line", "Line", { hint: "Stratagems only: Attack, Evasion, Defense, Resistance or Inspirational." }), T("rank", "Rank"), B("minor", "Minor action"), B("prep", "Preparation"), B("major", "Major action"), B("declared", "Declared"), T("summary", "Summary"), ...POWER, N("crit", "Critical value", { def: 10 }), B("heals", "Heals instead of damaging"), TEXT],
  monster: [NAME, N("level", "Level", { def: 1 }), S("classType", "Classification", MONSTER_CLASSES), T("intelligence", "Intelligence"), T("perception", "Perception"), T("disposition", "Disposition"), N("soulscars", "Soulscars"), T("language", "Languages"), T("habitat", "Habitat"), N("obscurity", "Obscurity"), N("vulnerability", "Weakness value"), T("weakness", "Weakness"), N("initiative", "Initiative"), T("move", "Movement speed"), N("fortitude", "Fortitude (bonus)"), N("willpower", "Willpower (bonus)"),
    R("parts", "Attacks and parts", [T("name", "Name"), N("hit", "Accuracy"), N("damage", "Damage 2d+"), N("dodge", "Evasion"), N("defense", "Defense"), N("hp", "HP", { def: 10 }), N("mp", "MP")], { min: 1 }),
    R("abilities", "Unique skills", [T("name", "Name"), S("kind", "Use", { constant: "Always active", main: "Major action", aux: "Minor action", prep: "Preparation", decla: "Declared" }), A("text", "Text")]),
    R("loot", "Loot", [T("roll", "2d roll", { hint: "2-7, 8+, Always" }), T("text", "Item and value")]), TEXT],
  npc: [NAME, T("nick", "Known as"), T("job", "Role"), T("race", "Ancestry"), T("gender", "Gender"), T("age", "Age"), N("level", "Adventurer level"), T("classes", "Classes"), T("languages", "Languages"), N("hp", "HP"), N("mp", "MP"), TEXT],
  table: [NAME, T("formula", "Roll", { def: "1d6" }), R("results", "Results", [N("from", "From", { def: 1 }), N("to", "To", { def: 1 }), A("text", "Result")], { min: 1 }), TEXT],
};
/** Kinds the builder can create. */
export const BUILDABLE = Object.keys(SCHEMA);

const defOf = (f) => (f.type === "rows" ? [] : f.type === "numbers" ? null : f.type === "list" ? [] : f.def !== undefined ? f.def : "");
const blankRow = (f) => Object.fromEntries(f.fields.map((x) => [x.name, defOf(x)]));
export function blankEntry(kind) {
  const e = { kind, name: "", warnings: [] };
  for (const f of SCHEMA[kind]) { e[f.name] = defOf(f); if (f.min) e[f.name] = Array.from({ length: f.min }, () => blankRow(f)); }
  return e;
}
export const addRow = (kind, name, entry) => { const f = SCHEMA[kind].find((x) => x.name === name); (entry[name] ??= []).push(blankRow(f)); };

/** Table results are stored as { range: [from, to] } and edited as two numbers. */
const rowsOut = (f, e) => (e[f.name] ?? []).map((r) => (f.name === "results" ? { from: r.range?.[0] ?? r.from, to: r.range?.[1] ?? r.to, text: r.text } : r));

/** Field list with current values, ready for the form template. */
export function formFields(entry, prefix = "") {
  const field = (f, src, path) => {
    const v = src?.[f.name] ?? defOf(f);
    const options = f.options ? Object.entries(f.options).map(([value, label]) => ({ value, label, selected: String(v ?? "") === value })) : null;
    if (options && has(v) && !options.some((o) => o.selected)) options.push({ value: v, label: v, selected: true });
    return { ...f, path, options, value: Array.isArray(v) ? v.join(f.type === "numbers" ? " " : ", ") : v ?? "", checked: f.type === "checkbox" && !!v, isRows: f.type === "rows", isArea: f.type === "textarea", isSelect: f.type === "select", isCheck: f.type === "checkbox", isNumber: f.type === "number" };
  };
  return SCHEMA[entry.kind].map((f) => {
    const out = field(f, entry, prefix + f.name);
    if (out.isRows) out.rows = rowsOut(f, entry).map((r, i) => ({ index: i, fields: f.fields.map((x) => field(x, r, `${f.name}.${i}.${x.name}`)) }));
    return out;
  });
}

const parse = (f, raw) => {
  if (f.type === "checkbox") return raw === true || raw === "on" || raw === "true";
  if (f.type === "number") return has(raw) ? int(raw) : f.def === null ? null : 0;
  if (f.type === "numbers") { const l = String(raw ?? "").split(/[\s,;/|]+/).filter(Boolean).map(Number); return l.length ? l : null; }
  if (f.type === "list") return String(raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return String(raw ?? "").trim();
};

/** Merge flat form values ("parts.0.hp" and so on) into an entry. Returns { entry, errors }. */
export function readForm(entry, values) {
  const e = { ...entry }, errors = [];
  for (const f of SCHEMA[entry.kind]) {
    if (f.type === "rows") {
      const rows = [];
      for (let i = 0; i < (entry[f.name] ?? []).length; i++) rows.push({ ...(f.name === "results" ? {} : entry[f.name][i]), ...Object.fromEntries(f.fields.map((x) => [x.name, parse(x, values[`${f.name}.${i}.${x.name}`])])) });
      e[f.name] = f.name === "results" ? rows.map((r) => ({ range: [Math.min(r.from, r.to), Math.max(r.from, r.to)], text: r.text })) : rows;
    } else e[f.name] = parse(f, values[f.name]);
    if (f.required && !e[f.name]) errors.push(`${f.label} is missing.`);
    if (f.type === "numbers" && e[f.name] && (e[f.name].length !== 10 || e[f.name].some((n) => !Number.isFinite(n)))) errors.push(`${f.label}: enter exactly ten numbers, or leave it empty.`);
  }
  return { entry: e, errors };
}
