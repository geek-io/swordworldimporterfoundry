/** Moves entries out of the shared compendiums that version 0.1.0 wrote into the compendiums of their own book. */
import { MODULE_ID, t } from "../constants.js";
import { KINDS, RAW_KINDS } from "../core/kinds.js";
import { folderOf } from "../core/build.js";
import { DialogV2 } from "./base-app.js";
import { chunks, classOf, ensureFolder, ensurePack, sidebarFolder } from "./writer.js";
import { syncWizardPacks } from "./wizard-packs.js";

const OLD = ["classes", "races", "feats", "checks", "techniques", "gear", "spells", "monsters", "characters", "tables", "rules", "other"];
const WIZARD = new Set(["classes", "races", "feats", "checks", "techniques"]);

// headings of Core Rulebook I that version 0.1.0 mistook for feats and tables; their text is in the rules journals now
const MISREAD = new Set(["feat:combat-feat-acquisition", "feat:how-to-use-combat-feats", "table:putting-together-a-profile", "table:growth-of-ability-scores"]);

/** The shared compendiums that still hold entries of this module: [{ pack, ids }]. */
async function findOld() {
  const out = [];
  for (const name of OLD.flatMap((n) => [n, `swi-${n}`])) {
    const pack = game.packs.get(`world.${name}`);
    if (!pack || pack.metadata.flags?.[MODULE_ID]?.sourceId) continue;
    const index = await pack.getIndex({ fields: [`flags.${MODULE_ID}`] });
    const ids = index.filter((i) => i.flags?.[MODULE_ID]?.key && !i.flags[MODULE_ID].mirrorOf).map((i) => i._id);
    if (ids.length) out.push({ pack, ids });
  }
  return out;
}

/** The entry's compendium name and folder path in the new layout. */
function placeOf(doc) {
  const f = doc.flags[MODULE_ID], names = [];
  for (let x = doc.folder; x; x = x.folder) names.unshift(x.name);
  if (f.entry) return [KINDS[f.entry.kind]?.pack ?? "other", folderOf(f.entry)];
  if (f.kind in KINDS) return [KINDS[f.kind].pack, f.kind === "character" ? folderOf({ kind: "character", race: doc.system.race }) : []];
  return [RAW_KINDS[doc.type] ?? { JournalEntry: "rules", RollTable: "tables" }[doc.documentName] ?? "other", names];
}

/** Move everything. An entry is only taken away once its copy is known to exist. Returns { moved, failed }. */
export async function sortOld(found, progress = () => {}) {
  const report = { moved: 0, failed: [] }, total = found.reduce((n, f) => n + f.ids.length, 0), folders = new Map();
  for (const { pack, ids } of found) {
    const locked = pack.locked, cls = classOf(pack.documentName);
    try {
      if (locked) await pack.configure({ locked: false });
      for (const part of chunks(ids)) {
        const byTarget = new Map(), wrong = [];
        for (const doc of await pack.getDocuments({ _id__in: part })) {
          if (MISREAD.has(doc.flags[MODULE_ID].key)) { wrong.push(doc.id); continue; }
          const [name, folder] = placeOf(doc), source = doc.flags[MODULE_ID].source || t("Builder.OwnSource"), to = await ensurePack(name, source);
          const data = doc.toObject();
          data.folder = await ensureFolder(to, to.documentName, folder, folders);
          if (!byTarget.has(to)) byTarget.set(to, []);
          byTarget.get(to).push(data);
        }
        if (wrong.length) await cls.deleteDocuments(wrong, { pack: pack.collection });
        for (const [to, list] of byTarget) {
          const index = await to.getIndex({ fields: [`flags.${MODULE_ID}.key`] });
          const known = new Set(index.map((i) => i.flags?.[MODULE_ID]?.key));
          const fresh = list.filter((d) => !index.has(d._id) && !known.has(d.flags[MODULE_ID].key));
          if (fresh.length) await cls.createDocuments(fresh, { pack: to.collection, keepId: true, keepEmbeddedIds: true });
          const after = await to.getIndex({ fields: [`flags.${MODULE_ID}.key`] }), there = new Set(after.map((i) => i.flags?.[MODULE_ID]?.key));
          const gone = list.filter((d) => there.has(d.flags[MODULE_ID].key)).map((d) => d._id);
          if (gone.length) await cls.deleteDocuments(gone, { pack: pack.collection });
          report.moved += gone.length;
          if (gone.length < list.length) report.failed.push(pack.title);
        }
        progress(report.moved, total);
      }
      await tidy(pack, locked);
    } catch (err) { console.error("Sword World Importer | sorting", pack.title, err); report.failed.push(`${pack.title}: ${err.message}`); if (locked) await pack.configure({ locked: true }); }
  }
  await syncWizardPacks();
  return report;
}

/** Remove folders that are left empty, then the compendium itself when nothing is in it. The wizard's five stay. */
async function tidy(pack, locked) {
  const index = await pack.getIndex(), full = new Set();
  for (const i of index) for (let f = pack.folders.get(i.folder); f; f = f.folder) full.add(f.id);
  const empty = pack.folders.filter((f) => !full.has(f.id)).map((f) => f.id);
  if (empty.length) await foundry.documents.Folder.implementation.deleteDocuments(empty, { pack: pack.collection });
  if (WIZARD.has(pack.metadata.name)) { await pack.setFolder(await sidebarFolder({ wizard: true }, t("WizardFolder"))); if (locked) await pack.configure({ locked: true }); }
  else if (!index.size) await pack.deleteCompendium();
  else if (locked) await pack.configure({ locked: true });
}

/** Offer the move when entries in the old layout are found. */
export async function offerSort() {
  const found = await findOld(), n = found.reduce((s, f) => s + f.ids.length, 0);
  if (!n) return;
  const ok = await DialogV2.confirm({ window: { title: t("Sort.Title") }, content: `<p>${t("Sort.Ask", { n })}</p>`, yes: { label: t("Sort.Now") }, no: { label: t("Sort.Later") }, rejectClose: false });
  if (!ok) return;
  const note = ui.notifications.info(t("Sort.Working"), { progress: true });
  const r = await sortOld(found, (done, all) => note.update({ pct: done / all }));
  note.update({ pct: 1 });
  if (r.failed.length) ui.notifications.error(t("Sort.Failed", { names: [...new Set(r.failed)].join(", ") }), { permanent: true });
  else ui.notifications.info(t("Sort.Done", { n: r.moved }));
}
