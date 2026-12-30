/** Writes built documents into the world compendiums of their book, and into the world. */
import { MODULE_ID, TITLE, t } from "../constants.js";
import { PACKS } from "../core/kinds.js";
import { buildEntry, entryKey } from "../core/build.js";
import { iconFor } from "./icons.js";
import { syncWizardPacks } from "./wizard-packs.js";
import { key, slug } from "../core/util.js";

const CHUNK = 40;
export const chunks = (list, n = CHUNK) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));
const FP = () => foundry.applications.apps.FilePicker.implementation;

const Folder = () => foundry.documents.Folder.implementation;
const sidebar = (test) => game.folders.find((f) => f.type === "Compendium" && test(f));

/** A folder at the top of the Compendium tab: a book's own, or the one of the character wizard. Found by its flags, so that it may be renamed or moved. */
export async function sidebarFolder(flag, name, sorting = "a") {
  const [[key, value]] = Object.entries(flag);
  return sidebar((f) => f.getFlag(MODULE_ID, key) === value) ?? await Folder().create({ name, type: "Compendium", color: "#7a1f2b", sorting, flags: { [MODULE_ID]: flag } });
}

/**
 * Versions before 0.2.1 kept everything in a folder with the name of the module. Its book folders move to the top of the
 * tab, and the folder itself goes once nothing is left in it. The same is done for copies in the world.
 */
export async function liftFolders() {
  const books = new Set(bookPacks().map((p) => p.metadata.flags[MODULE_ID].source || t("Builder.OwnSource")));
  const old = game.folders.filter((f) => f.getFlag(MODULE_ID, "root") || (!f.folder && f.name === TITLE));
  for (const root of old) {
    const inside = () => game.folders.filter((f) => f.folder?.id === root.id);
    for (const f of inside()) {
      const ours = f.type === "Compendium" ? f.getFlag(MODULE_ID, "book") !== undefined || f.getFlag(MODULE_ID, "wizard") : books.has(f.name) && !game.folders.some((o) => o.type === f.type && !o.folder && o.name === f.name);
      if (ours) await f.update({ folder: null });
    }
    const held = root.type === "Compendium" ? game.packs.some((p) => p.folder?.id === root.id) : root.contents.length > 0;
    if (!held && !inside().length) await root.delete();
  }
}

/** Every compendium of a book this module made, or of every book. */
export const bookPacks = (sourceId = null) => game.packs.filter((p) => p.metadata.packageType === "world" && p.metadata.flags?.[MODULE_ID]?.sourceId && (!sourceId || p.metadata.flags[MODULE_ID].sourceId === sourceId));

/** A free compendium name. The name is also a directory on the server, so long book titles are cut. */
function freeName(base) {
  const short = base.slice(0, 60).replace(/-+$/, "");
  for (let n = 1; ; n++) { const name = n === 1 ? short : `${short}-${n}`; if (!game.packs.has(`world.${name}`)) return name; }
}

/** The compendium of a book for one document type, created on first use in the sidebar: Book > Type. */
export async function ensurePack(name, source) {
  const [, type, label] = PACKS.find(([n]) => n === name) ?? [], sourceId = slug(source);
  if (!type) throw new Error(`Unknown compendium: ${name}`);
  const mine = bookPacks(sourceId).find((p) => p.documentName === type && p.metadata.flags[MODULE_ID].pack === name);
  if (mine) return mine;
  const CC = foundry.documents.collections.CompendiumCollection;
  const pack = await CC.createCompendium({ name: freeName(`swi-${name}-${sourceId}`), label, type, flags: { [MODULE_ID]: { pack: name, sourceId, source } } });
  // stat blocks, scenarios and tables are for the GM until the GM shares them
  if (["monsters", "rules", "tables"].includes(name)) await pack.configure({ ownership: { PLAYER: "NONE", TRUSTED: "NONE", ASSISTANT: "OWNER" } });
  await pack.setFolder(await sidebarFolder({ book: sourceId }, source || t("Builder.OwnSource")));
  return pack;
}

/** Folder id for a path such as ["Swords", "Rank B"], in a compendium (three levels at most) or, with pack = null, in the world (four). */
export async function ensureFolder(pack, type, names, cache) {
  let parent = null;
  for (let i = 0; i < Math.min(names.length, pack ? 3 : 4); i++) {
    const k = `${pack?.collection ?? "world"}|${type}|${names.slice(0, i + 1).join("/")}`;
    if (!cache.has(k)) {
      const all = pack ? pack.folders : game.folders;
      const found = all.find((f) => f.type === type && f.name === names[i] && (f.folder?.id ?? null) === parent);
      cache.set(k, found?.id ?? (await foundry.documents.Folder.implementation.create({ name: names[i], type, folder: parent }, pack ? { pack: pack.collection } : {})).id);
    }
    parent = cache.get(k);
  }
  return parent;
}

/** Store extracted pictures in the world's folder. Returns Map(key -> path). */
export async function saveArt(art, source, progress = () => {}) {
  const out = new Map();
  if (!art?.size) return out;
  const dir = ["worlds", game.world.id, MODULE_ID, slug(source) || "import"];
  for (let i = 3; i <= dir.length; i++) { try { await FP().createDirectory("data", dir.slice(0, i).join("/")); } catch (err) { if (!/exist/i.test(err?.message ?? String(err))) throw err; } }
  let n = 0;
  for (const [key, { blob, name }] of art) {
    const file = new File([blob], `${name}.webp`, { type: "image/webp" });
    const res = await FP().upload("data", dir.join("/"), file, {}, { notify: false });
    if (res?.path) out.set(key, res.path);
    progress(++n, art.size);
  }
  return out;
}

/** Build context shared by every entry of one import. */
export function buildContext(entries, source, artPaths = new Map()) {
  return {
    entries, source, sourceId: slug(source), icon: iconFor,
    art: (e) => e.img || (artPaths.get(e.artKey ?? entryKey(e)) ?? null), pageImage: (n) => artPaths.get(`page:${n}`) ?? null,
    label: (key, fallback) => (game.i18n.has(key) ? game.i18n.localize(key) : fallback),
  };
}

export const classOf = (name) => CONFIG[name].documentClass;

/** Remember printed Power Table rows, so that ratings the system has no row for roll correctly (see power-rows.js). */
async function rememberPowerRows(entries) {
  const rows = foundry.utils.deepClone(game.settings.get(MODULE_ID, "powerRows") ?? {});
  let changed = false;
  for (const e of entries) if (Number.isInteger(e.power) && e.powerTable?.length === 10 && rows[e.power]?.join() !== e.powerTable.join()) { rows[e.power] = e.powerTable; changed = true; }
  if (changed) await game.settings.set(MODULE_ID, "powerRows", rows);
}

/** What the characters of a book carry and can do may be described in another book: its entries, by kind and name. */
async function libraryFor(entries) {
  const want = new Set(entries.filter((e) => e.kind === "character" && e.printed).flatMap((e) => [...e.equipment.flatMap((n) => [`weapon|${key(n)}`, `armor|${key(n)}`]), ...e.inventory.map((i) => `gear|${key(i.name)}`), ...e.feats.map((n) => `feat|${key(n)}`)])), out = new Map();
  if (!want.size) return out;
  for (const pack of bookPacks().filter((p) => p.documentName === "Item")) for (const i of await pack.getIndex({ fields: [`flags.${MODULE_ID}.kind`] })) {
    // "Bastard Sword (1H)" is what a "Bastard Sword" is found by
    const kind = i.flags?.[MODULE_ID]?.kind, k = [`${kind}|${key(i.name)}`, `${kind}|${key(i.name.replace(/\s*\([^)]*\)$/, ""))}`].find((x) => want.has(x) && !out.has(x));
    if (!k) continue;
    const e = (await pack.getDocument(i._id))?.getFlag(MODULE_ID, "entry");
    if (e) out.set(k, { ...e, img: i.img });
  }
  return out;
}

/**
 * Write entries into the compendiums. Entries of the same book that were imported before keep their id (and with it every
 * link to them) and are replaced when `update` is on, or skipped when it is off.
 */
export async function writeEntries(entries, { source = t("Builder.OwnSource"), artPaths, update = true, all = entries, byHand = false, progress = () => {} }) {
  const ctx = { ...buildContext(all, source, artPaths), byHand, library: await libraryFor(entries) }, report = { created: 0, updated: 0, skipped: 0, failed: [], uuids: [], packs: new Set() };
  const byPack = new Map();
  for (const e of entries) {
    try {
      const b = buildEntry(e, ctx);
      new (classOf(b.documentName))(foundry.utils.deepClone(b.data), { strict: true });   // validate before anything is written
      if (!byPack.has(b.pack)) byPack.set(b.pack, []);
      byPack.get(b.pack).push(b);
    } catch (err) { console.error(`${TITLE} | ${e.name}`, err); report.failed.push({ name: e.name, reason: err.message }); }
  }
  const total = [...byPack.values()].reduce((n, l) => n + l.length, 0);
  let done = 0;
  for (const [name, list] of byPack) {
    const pack = await ensurePack(name, source), cls = classOf(pack.documentName), folders = new Map(), locked = pack.locked;
    report.packs.add(pack.collection);
    if (locked) await pack.configure({ locked: false });
    try {
      const index = await pack.getIndex({ fields: [`flags.${MODULE_ID}`] });
      const known = new Map(index.filter((i) => i.flags?.[MODULE_ID]?.sourceId === ctx.sourceId).map((i) => [i.flags[MODULE_ID].key, i._id]));
      for (const part of chunks(list)) {
        const create = [], replace = [];
        for (const b of part) {
          const id = known.get(b.key);
          if (id && !update) { report.skipped++; continue; }
          const data = { ...b.data, folder: await ensureFolder(pack, pack.documentName, b.folder, folders) };
          if (id) replace.push({ ...data, _id: id }); else create.push(data);
        }
        if (replace.length) {
          const ids = replace.map((d) => d._id);
          const backup = (await pack.getDocuments({ _id__in: ids })).map((d) => d.toObject());
          // pictures that were given to an entry by name stay with it
          for (const d of replace) { const p = backup.find((b) => b._id === d._id)?.flags?.[MODULE_ID]?.pictures; if (!p) continue; if (p.img) d.img = p.img; if (d.prototypeToken && (p.token || p.img)) d.prototypeToken = { ...d.prototypeToken, texture: { src: p.token ?? p.img } }; d.flags[MODULE_ID] = { ...d.flags[MODULE_ID], pictures: p }; }
          await cls.deleteDocuments(ids, { pack: pack.collection });
          let docs;
          try { docs = await cls.createDocuments(replace, { pack: pack.collection, keepId: true }); }
          catch (err) { await cls.createDocuments(backup, { pack: pack.collection, keepId: true, keepEmbeddedIds: true }); throw err; }
          report.updated += docs.length; report.uuids.push(...docs.map((d) => d.uuid));
        }
        if (create.length) { const docs = await cls.createDocuments(create, { pack: pack.collection }); report.created += docs.length; report.uuids.push(...docs.map((d) => d.uuid)); }
        progress(done += part.length, total, pack.title);
      }
    } catch (err) {
      console.error(`${TITLE} | ${pack.title}`, err);
      report.failed.push({ name: pack.title, reason: err.message });
    } finally { if (locked) await pack.configure({ locked: true }); }
  }
  await rememberPowerRows(entries);
  await syncWizardPacks();
  return report;
}

/**
 * Entries of a book in the compendiums that the present reading of that book no longer contains, such as the lore pages an
 * older version made out of stat blocks. `keep` marks the ones that were made or changed by hand.
 */
export async function leftovers(entries, source) {
  const sourceId = slug(source), now = new Set(entries.map(entryKey)), out = [];
  for (const pack of bookPacks(sourceId)) {
    const index = await pack.getIndex({ fields: [`flags.${MODULE_ID}`, "_stats"] });
    for (const i of index) {
      const f = i.flags?.[MODULE_ID];
      if (f?.sourceId !== sourceId || now.has(f.key)) continue;
      const { createdTime, modifiedTime } = i._stats ?? {};
      const keep = !!f.byHand || !f.page || (!!createdTime && modifiedTime - createdTime > 60000);
      out.push({ uuid: i.uuid, id: i._id, pack: pack.collection, name: i.name, where: pack.title, page: f.page, keep });
    }
  }
  return out.sort((a, b) => a.where.localeCompare(b.where) || a.name.localeCompare(b.name));
}

/** Delete compendium entries given by { id, pack }, and the folders this leaves empty. Returns how many went. */
export async function removeEntries(list) {
  let n = 0;
  for (const name of new Set(list.map((e) => e.pack))) {
    const pack = game.packs.get(name), locked = pack.locked, ids = list.filter((e) => e.pack === name).map((e) => e.id);
    if (locked) await pack.configure({ locked: false });
    try {
      const used = async () => new Set((await pack.getIndex()).map((i) => i.folder).filter(Boolean));
      const before = await used();
      for (const part of chunks(ids)) n += (await classOf(pack.documentName).deleteDocuments(part, { pack: name })).length;
      const after = await used();
      for (const id of before) {
        // up the tree, as long as nothing is left in the folder
        for (let f = after.has(id) ? null : pack.folders.get(id); f && !after.has(f.id) && !pack.folders.some((o) => o.folder?.id === f.id);) { const up = f.folder; await f.delete(); f = up; }
      }
    } finally { if (locked) await pack.configure({ locked: true }); }
  }
  return n;
}

/** Copy compendium documents into the world, keeping their folders. Returns the created documents. */
export async function importToWorld(uuids) {
  const out = [], folders = new Map(), byType = new Map();
  for (const uuid of uuids) {
    const doc = await fromUuid(uuid);
    if (!doc) continue;
    const names = [], own = game.packs.get(doc.pack)?.metadata.flags?.[MODULE_ID];
    for (let f = doc.folder; f; f = f.folder) names.unshift(f.name);
    if (own?.sourceId) names.unshift(own.source, PACKS.find(([n]) => n === own.pack)?.[2] ?? own.pack);
    const coll = game.collections.get(doc.documentName);
    const data = coll.fromCompendium(doc, { clearFolder: true });
    data.folder = await ensureFolder(null, doc.documentName, names.length ? names : [t("Builder.OwnSource")], folders);
    if (!byType.has(doc.documentName)) byType.set(doc.documentName, []);
    byType.get(doc.documentName).push(data);
  }
  for (const [name, list] of byType) for (const part of chunks(list)) out.push(...await classOf(name).createDocuments(part));
  return out;
}

/** Create one entry directly as a world document. */
export async function createInWorld(entry, source = "") {
  const b = buildEntry(entry, buildContext([entry], source));
  const folder = await ensureFolder(null, b.documentName, [source || t("Builder.OwnSource"), PACKS.find(([n]) => n === b.pack)[2], ...b.folder], new Map());
  await rememberPowerRows([entry]);
  return classOf(b.documentName).create({ ...b.data, folder });
}

