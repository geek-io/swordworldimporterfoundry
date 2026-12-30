/**
 * The system's character wizard reads Item compendiums that are named exactly classes, races, feats, checks,
 * techniques and stunts, and there can be only one of each. This keeps those six as copies of what the books' own compendiums hold.
 */
import { MODULE_ID, t } from "../constants.js";
import { WIZARD_PACKS } from "../core/kinds.js";
import { key } from "../core/util.js";
import { bookPacks, chunks, ensureFolder, sidebarFolder } from "./writer.js";

const FIELDS = [`flags.${MODULE_ID}`, "_stats.modifiedTime", "system.checkabi", "system.checkskill", "system.secret"];
const Item_ = () => CONFIG.Item.documentClass;
const flagsOf = (i) => i.flags?.[MODULE_ID] ?? {};

async function mirrorPack(name, label) {
  const old = game.packs.get(`world.${name}`);
  if (old) return old.documentName === "Item" ? old : null;
  const pack = await foundry.documents.collections.CompendiumCollection.createCompendium({ name, label, type: "Item", flags: { [MODULE_ID]: { wizard: name } } });
  await pack.setFolder(await sidebarFolder({ wizard: true }, t("WizardFolder")));
  return pack;
}

async function sync() {
  for (const [name, label, kinds] of WIZARD_PACKS) {
    // one entry per name (and race, or ability score for a check): the one changed last is used when several books have it
    const want = new Map();
    for (const p of bookPacks().filter((q) => q.documentName === "Item")) for (const i of await p.getIndex({ fields: FIELDS })) {
      const f = flagsOf(i), kind = i.type === "ridingtrick" ? "stunt" : i.system?.secret ? "" : f.kind?.replace(/^raw-/, "").replace(/^skill$/, "class").replace(/^combatability$/, "feat").replace(/^enhancearts$/, "technique");
      if (!kinds.includes(kind)) continue;
      const race = ["raceability", "language"].includes(kind) ? p.folders.get(i.folder)?.name ?? "" : "", id = `${kind}|${key(i.name)}|${key(race)}${kind === "check" ? `${i.system?.checkabi}|${i.system?.checkskill === "adv"}` : ""}`, time = i._stats?.modifiedTime ?? 0, old = want.get(id);
      if (!old || old.time < time) want.set(id, { uuid: i.uuid, time, race });
    }
    if (!want.size && !game.packs.has(`world.${name}`)) continue;
    const pack = await mirrorPack(name, label);
    if (!pack) { ui.notifications.warn(t("WizardTaken", { name })); continue; }
    const stale = [], have = new Set();
    for (const i of await pack.getIndex({ fields: FIELDS })) {
      const f = flagsOf(i);
      if (!f.mirrorOf) continue;
      const w = want.get(f.mirrorKey);
      if (w && w.uuid === f.mirrorOf && w.time === f.mirrorTime && !have.has(f.mirrorKey)) have.add(f.mirrorKey); else stale.push(i._id);
    }
    const missing = [...want].filter(([id]) => !have.has(id));
    if (!stale.length && !missing.length) continue;
    const locked = pack.locked, folders = new Map();
    if (locked) await pack.configure({ locked: false });
    try {
      for (const ids of chunks(stale)) await Item_().deleteDocuments(ids, { pack: pack.collection });
      for (const part of chunks(missing)) {
        const data = [];
        for (const [id, w] of part) {
          const doc = await fromUuid(w.uuid);
          if (!doc) continue;
          const d = game.items.fromCompendium(doc, { clearFolder: true });
          d.folder = w.race ? await ensureFolder(pack, "Item", [w.race], folders) : null;
          d.flags = foundry.utils.mergeObject(d.flags ?? {}, { [MODULE_ID]: { mirrorOf: w.uuid, mirrorKey: id, mirrorTime: w.time } });
          data.push(d);
        }
        if (data.length) await Item_().createDocuments(data, { pack: pack.collection });
      }
    } finally { if (locked) await pack.configure({ locked: true }); }
  }
}

let queue = Promise.resolve();
/** Bring the wizard's compendiums up to date. Calls wait for one another. */
export function syncWizardPacks() {
  queue = queue.then(sync).catch((err) => { console.error("Sword World Importer | character wizard compendiums", err); ui.notifications.error(t("WizardFailed", { reason: err.message })); });
  return queue;
}
