/** Everything the module asks of the Sword World 2.5 system, through its public API only. */
import { clean } from "../core/util.js";

/** Open the system's character creation wizard. It lists the imported classes, checks, ancestries and feats itself. */
export function openCharacterWizard() {
  const open = game.sw25?.chargen?.open;
  if (typeof open !== "function") return false;
  open();
  return true;
}
export function openMonsterGenerator() {
  const open = game.sw25?.monsterGen;
  if (typeof open !== "function") return false;
  open();
  return true;
}

/** A ytsheet monster export, read by the system's own reader, as a monster entry. Null when the reader is not there. */
export async function fromSystemMonster(json) {
  try {
    const gen = await import(foundry.utils.getRoute(`systems/${game.system.id}/module/helpers/monstergen.mjs`));
    const m = gen.parseYtsheet?.(json);
    if (!m?.name) return null;
    // the core part comes first, as in the module's own monsters
    const rows = [...m.rows].sort((a, b) => (b.name === m.coreName) - (a.name === m.coreName));
    return {
      kind: "monster", name: clean(m.name), page: null, text: m.description ?? "", level: m.level, classType: m.classType || "Other", intelligence: m.intelligence, perception: m.perception, disposition: m.disposition, soulscars: m.impurity,
      language: m.language, habitat: m.habitat, obscurity: m.popularity, vulnerability: m.weakpoint, weakness: m.weakness === "—" ? "" : m.weakness, initiative: m.initiative, move: m.move, fortitude: m.vit, willpower: m.mnd,
      parts: rows.map((r) => ({ name: r.name, hit: r.hit, damage: r.dmgMod, dodge: r.dodge, defense: r.pp, hp: r.hp, mp: r.mp })), abilities: m.abilities.map((a) => ({ name: a.name, text: a.text, kind: a.kind })),
      loot: String(m.loot ?? "").split("\n").filter(Boolean).map((l) => ({ roll: l.match(/^([^:]+):/)?.[1] ?? "", text: l.replace(/^[^:]+:\s*/, "") })), extra: null, warnings: [],
    };
  } catch (err) { console.warn("Sword World Importer | ytsheet monster could not be read", err); return null; }
}

