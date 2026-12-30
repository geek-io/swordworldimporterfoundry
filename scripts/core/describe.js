/** Short one-line summaries, for the review list. */
import { ARTS, ABILITIES, ARMOR_CATEGORIES, ITEM_TYPES, MONSTER_CLASSES, WEAPON_CATEGORIES, schoolLabel } from "./kinds.js";
import { has } from "./util.js";

const join = (...parts) => parts.filter(Boolean).join(" · ");
const price = (e) => (e.price ? `${e.price} G` : "");
const signed = (n) => (n > 0 ? `+${n}` : `${n ?? 0}`);

export function describe(e) {
  switch (e.kind) {
    case "class": return join(e.expTable === "A" ? "Heroic class" : "Common class", e.printed && e.printed !== e.name ? `printed as ${e.printed}` : "");
    case "raceability": return e.race;
    case "language": return join(e.race, [e.talk && "spoken", e.read && "read"].filter(Boolean).join(", "));
    case "feat": return join(e.learned ? "Class competency" : e.secret ? `School secret, reputation ${e.reputation}` : "Combat feat", e.prereq);
    case "check": return join(e.group, ABILITIES[e.ability] ?? e.ability, (e.classes ?? []).join(", ") || "Adventurer level");
    case "weapon": return join(WEAPON_CATEGORIES[e.category], e.usage, has(e.power) ? `power ${e.power}` : "", has(e.power) ? `critical ${e.crit}` : "", price(e));
    case "armor": return join(ARMOR_CATEGORIES[e.category], `defense ${e.defense}`, `evasion ${signed(e.evasion)}`, price(e));
    case "gear": return join(ITEM_TYPES[e.itemType ?? ""], has(e.power) ? `power ${e.power}` : "", price(e));
    case "accessory": return join(e.part, price(e));
    case "spell": return join(schoolLabel(e.school), `MP ${e.mp}`, e.range);
    case "technique": return join(`Level ${e.level}`, `MP ${e.mp}`);
    case "art": return join(ARTS[e.artType]?.label, `Level ${e.level}`, e.race, e.summary);
    case "monster": return join(`Level ${e.level}`, MONSTER_CLASSES[e.classType], `HP ${(e.parts ?? []).map((p) => p.hp).join("/")}`);
    case "character": return join(e.race, (e.classes ?? []).map((c) => `${c.name} ${c.level}`).join(", "));
    case "npc": return join(e.fellow ? "Fellow" : "", e.race, e.age, e.nick, e.job);
    case "table": return join(e.formula, `${e.results?.length ?? 0} results`);
    case "journal": return `${e.pages?.length ?? 0} pages`;
    case "raw": return `Foundry ${e.docType}`;
    default: return "";
  }
}
