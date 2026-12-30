/** Default icons (game-icons.net, CC BY 3.0) for documents that have no picture of their own. */
import { path } from "../constants.js";
import { key } from "../core/util.js";

const I = (n) => path(`assets/icons/${n}.svg`);
const NAMED = [
  [/life ?grass|herb/, "herbs-bundle"], [/potion/, "potion-ball"], [/crystal/, "crystal-growth"], [/holy symbol/, "holy-symbol"], [/arrow|quiver/, "quiver"], [/adventurer.*set|backpack/, "knapsack"], [/scout tool|thieves/, "lockpicks"], [/implement|staff|wand/, "wizard-staff"], [/rope/, "rope-coil"], [/torch|lantern/, "torch"],
  [/boots?\b/, "boots"], [/knuckle|gauntlet/, "gauntlet"], [/buckler/, "round-shield"], [/^throw$|throw attack/, "grab"],
  [/light/, "sun"], [/bolt|arrow/, "ice-bolt"], [/cure|heal/, "healing"], [/awaken/, "awareness"], [/protection|barrier/, "shield-echoes"], [/sense magic/, "magnifying-glass"], [/vitality/, "heart-plus"], [/soften|blunt/, "cracked-shield"],
  [/power strike/, "sword-clash"], [/cleave/, "sword-spin"], [/chain attack/, "fist"], [/evasive/, "dodging"], [/targeting/, "on-target"], [/proficiency|mastery/, "sword-brandish"], [/sense weakness/, "spyglass"], [/medicine/, "mortar"], [/beast/, "werewolf"], [/darkvision/, "night-vision"], [/sixth sense/, "third-eye"], [/water/, "water-drop"], [/change fate/, "perspective-dice-six-faces-random"],
];
const CLASS = { fighter: "sword-brandish", grappler: "fist", fencer: "sword-spin", marksman: "bow-arrow", sorcerer: "wizard-staff", priest: "holy-symbol", conjurer: "magic-swirl", artificer: "gears", scout: "lockpicks", ranger: "campfire", sage: "book-cover" };
const WEAPON = { sword: "crossed-swords", axe: "battle-axe", spear: "spears", mace: "flanged-mace", staff: "wizard-staff", flail: "flail", warhammer: "warhammer", grapple: "fist", throw: "thrown-knife", bow: "bow-arrow", crossbow: "crossbow", gun: "blunderbuss" };
const KIND = { weapon: "crossed-swords", armor: "leather-armor", accessory: "gem-pendant", gear: "swap-bag", spell: "magic-swirl", feat: "sword-brandish", raceability: "dna1", language: "conversation", class: "sword-brandish", check: "perspective-dice-six-faces-random", technique: "embrassed-energy", monster: "beast-eye", character: "visored-helm", npc: "conversation", table: "perspective-dice-six-faces-random", journal: "book-cover", picture: "book-cover", resist: "shield-echoes", attack: "claws", trait: "beast-eye" };
const ART = { song: "conversation", finale: "sun", stunt: "wolf-head", evocation: "gears", aspect: "perspective-dice-six-faces-random", tactic: "awareness", essence: "crystal-growth", infusion: "goblin-head" };
const MONSTER = { Barbarous: "goblin-head", Animal: "wolf-head", Plant: "carnivorous-plant", Undead: "skull-crossed-bones", MagicCreature: "gargoyle", Machine: "robot-golem", Eidolon: "dragon-head", Fairie: "fairy", Daemon: "daemon-skull", Human: "visored-helm" };

/** Icon path for an entry. */
export function iconFor(e) {
  const k = key(e.name);
  if (e.kind === "class") return I(CLASS[k] ?? KIND.class);
  if (e.kind === "art") return I(ART[e.artType] ?? KIND.technique);
  if (e.kind === "monster") return I(MONSTER[e.classType] ?? KIND.monster);
  if (e.kind === "armor") return I(e.category === "shield" ? "round-shield" : e.category === "metalarmor" ? "breastplate" : "leather-armor");
  if (["gear", "weapon", "spell", "feat", "raceability"].includes(e.kind)) {
    const hit = NAMED.find(([re]) => re.test(k));
    if (hit && !(e.kind === "weapon" && !["boots", "gauntlet", "grab"].includes(hit[1]))) return I(hit[1]);
    if (e.kind === "weapon") return I(WEAPON[e.category] ?? KIND.weapon);
  }
  return I(KIND[e.kind] ?? "swap-bag");
}
