/** Reference data shared by the parsers, the builders and the user interface. */
import { key } from "./util.js";

/** Entry kinds, the compendium of their book each one goes to, and its RPG-Awesome glyph. */
export const KINDS = {
  class: { pack: "classes", type: "Item", icon: "ra-player" },
  raceability: { pack: "raceabilities", type: "Item", icon: "ra-pawprint" },
  language: { pack: "languages", type: "Item", icon: "ra-speech-bubble" },
  feat: { pack: "feats", type: "Item", icon: "ra-sword" },
  technique: { pack: "techniques", type: "Item", icon: "ra-lightning-bolt" },
  art: { pack: "songs", type: "Item", icon: "ra-aura" },
  check: { pack: "checks", type: "Item", icon: "ra-perspective-dice-six" },
  weapon: { pack: "weapons", type: "Item", icon: "ra-crossed-swords" },
  armor: { pack: "armor", type: "Item", icon: "ra-vest" },
  accessory: { pack: "accessories", type: "Item", icon: "ra-gem-pendant" },
  gear: { pack: "items", type: "Item", icon: "ra-potion" },
  spell: { pack: "spells", type: "Item", icon: "ra-crystal-wand" },
  monster: { pack: "monsters", type: "Actor", icon: "ra-monster-skull" },
  character: { pack: "characters", type: "Actor", icon: "ra-double-team" },
  npc: { pack: "npcs", type: "Actor", icon: "ra-aware" },
  table: { pack: "tables", type: "RollTable", icon: "ra-perspective-dice-random" },
  picture: { pack: null, type: null, icon: "ra-pawn" },
  journal: { pack: "rules", type: "JournalEntry", icon: "ra-book" },
  raw: { pack: "other", type: "Item", icon: "ra-gears" },
};

/** Compendiums a book can have: one for each Foundry document type. [name, document, label] */
export const PACKS = [
  ["classes", "Item", "Classes"], ["raceabilities", "Item", "Racial Abilities"], ["languages", "Item", "Languages"], ["feats", "Item", "Combat Feats"], ["techniques", "Item", "Techniques"], ["songs", "Item", "Spellsongs"], ["stunts", "Item", "Mounted Stunts"], ["evocations", "Item", "Evocations"], ["aspects", "Item", "Aspects"], ["stratagems", "Item", "Stratagems"], ["weavings", "Item", "Essence Weavings"], ["infusions", "Item", "Infusions"], ["checks", "Item", "Skill Checks"],
  ["weapons", "Item", "Weapons"], ["armor", "Item", "Armor"], ["accessories", "Item", "Accessories"], ["items", "Item", "Items"], ["spells", "Item", "Spells"], ["monsters", "Actor", "Monsters"], ["characters", "Actor", "Characters"], ["npcs", "Actor", "NPCs"],
  ["tables", "RollTable", "Tables"], ["rules", "JournalEntry", "Rules and Scenarios"], ["other", "Item", "Other Items"],
];

/** The compendium for a Foundry document that was imported as it is, by its type. */
export const RAW_KINDS = { weapon: "weapons", armor: "armor", accessory: "accessories", item: "items", resource: "items", spell: "spells", skill: "classes", raceability: "raceabilities", language: "languages", combatability: "feats", check: "checks", enhancearts: "techniques", magicalsong: "songs", ridingtrick: "stunts", alchemytech: "evocations", phasearea: "aspects", tactics: "stratagems", essenceweave: "weavings", infusion: "infusions", monster: "monsters", character: "characters", npc: "npcs" };

/** Compendiums the system's character wizard looks for by name, and the entry kinds each one lists. */
export const WIZARD_PACKS = [["classes", "Classes", ["class"]], ["races", "Races", ["raceability", "language"]], ["feats", "Combat Feats", ["feat"]], ["checks", "Skill Checks", ["check"]], ["techniques", "Techniques", ["technique"]], ["stunts", "Mounted Stunts", ["stunt"]]];

/** Class abilities other than spells and techniques: the system's item type, its compendium, and the class that uses them. */
export const ARTS = {
  song: { type: "magicalsong", pack: "songs", label: "Spellsong", cls: "Bard" }, finale: { type: "magicalsong", pack: "songs", label: "Finale", cls: "Bard" }, stunt: { type: "ridingtrick", pack: "stunts", label: "Mounted stunt", cls: "Rider" },
  evocation: { type: "alchemytech", pack: "evocations", label: "Evocation", cls: "Alchemist" }, aspect: { type: "phasearea", pack: "aspects", label: "Aspect", cls: "Geomancer" }, tactic: { type: "tactics", pack: "stratagems", label: "Stratagem", cls: "Tactician" },
  essence: { type: "essenceweave", pack: "weavings", label: "Essence weaving", cls: "Dark Hunter" }, infusion: { type: "infusion", pack: "infusions", label: "Infusion", cls: "Heritor" },
};

/** Class names the system's automation knows, with the experience table and class family of each. */
const C = (name, exp, type, ...alias) => ({ name, exp, type, alias });
export const CLASSES = [
  C("Fighter", "A", "fighterskill"), C("Grappler", "A", "fighterskill", "Martial Artist"), C("Fencer", "B", "fighterskill"), C("Marksman", "B", "fighterskill", "Shooter"), C("Battle Dancer", "A", "fighterskill"),
  C("Sorcerer", "A", "magicuserskill"), C("Conjurer", "A", "magicuserskill"), C("Priest", "A", "magicuserskill"), C("Artificer", "A", "magicuserskill", "Magitech", "Magitechnician"), C("Fairy Tamer", "A", "magicuserskill"),
  C("Druid", "A", "magicuserskill"), C("Demon Ruler", "A", "magicuserskill", "Daemon Ruler"), C("Abyss Gazer", "A", "magicuserskill"), C("Bibliomancer", "A", "magicuserskill"),
  C("Scout", "B", "otherskill"), C("Ranger", "B", "otherskill"), C("Sage", "B", "otherskill"), C("Enhancer", "B", "otherskill"), C("Bard", "B", "otherskill"), C("Rider", "B", "otherskill"),
  C("Alchemist", "B", "otherskill"), C("Geomancer", "B", "otherskill"), C("Tactician", "B", "otherskill", "Warleader"), C("Dark Hunter", "B", "otherskill"),
];
export const classInfo = (name) => { const k = key(name); return CLASSES.find((c) => key(c.name) === k || c.alias.some((a) => key(a) === k)) ?? null; };

export const SCHOOLS = [
  ["priest", /divine|priest|holy/, "Divine"], ["sorcerer", /sorcer|truespeech/, "Truespeech"], ["conjurer", /conjur|spiritualism/, "Spiritualism"], ["wizard", /wizard|deep magic/, "Wizardry"],
  ["magitech", /magitech|artificer/, "Magitech"], ["fairy", /fairy/, "Fairy Magic"], ["druid", /druid|nature|forest/, "Druidic"], ["daemon", /daemon|demon|summoning arts/, "Demonology"], ["abyssal", /abyss/, "Abyssal"], ["bibliomancer", /biblio/, "Bibliomancy"],
];
export const schoolOf = (t) => SCHOOLS.find(([, re]) => re.test(key(t)))?.[0] ?? "";
export const schoolLabel = (id) => SCHOOLS.find(([k]) => k === id)?.[2] ?? "Other";

/** Weapon category labels, also used as compendium folder names. */
export const WEAPON_CATEGORIES = { sword: "Swords", axe: "Axes", spear: "Spears", mace: "Maces", staff: "Staves", flail: "Flails", warhammer: "Warhammers", grapple: "Martial Arts", throw: "Thrown", bow: "Bows", crossbow: "Crossbows", gun: "Guns" };
export const ARMOR_CATEGORIES = { nonmetalarmor: "Non-Metallic Armor", metalarmor: "Metallic Armor", shield: "Shields", other: "Other" };
export const ITEM_TYPES = { herb: "Herbs", potion: "Potions", repair: "Repair", "": "Adventuring Gear" };
export const MONSTER_CLASSES = { Barbarous: "Barbarous", Animal: "Animals", Plant: "Plants", Undead: "Undead", MagicCreature: "Constructs", Machine: "Magitech", Eidolon: "Mythical Beasts", Fairie: "Fairies", Daemon: "Daemons", Human: "Humankin", Other: "Other" };
/** Places an accessory can be worn, by the system's own ids, and the printed words for them. */
const PARTS = { head: /head/, face: /face/, ear: /ear/, neck: /neck/, back: /back/, rhand: /hand|arm|finger/, waist: /waist/, leg: /feet|foot|leg/ };
export const partOf = (t) => Object.entries(PARTS).find(([, re]) => re.test(key(t)))?.[0] ?? "other";
export const CLASS_TYPES = { fighterskill: "Warrior-Type", magicuserskill: "Wizard-Type", otherskill: "Other Classes" };
export const ABILITIES = { dex: "Dexterity", agi: "Agility", str: "Strength", vit: "Vitality", int: "Intelligence", mnd: "Spirit" };
export const abilityOf = (t) => { const k = key(t); return Object.entries(ABILITIES).find(([, l]) => k.includes(l.toLowerCase()))?.[0] ?? (/fortitude/.test(k) ? "vit" : /willpower/.test(k) ? "mnd" : ""); };
