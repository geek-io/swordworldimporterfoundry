/** Builder window: a form for one entry, saved to a compendium, to the world, or back to the importer. */
import { MODULE_ID, path, t } from "../constants.js";
import { ARTS, KINDS } from "../core/kinds.js";
import { BUILDABLE, addRow, blankEntry, formFields, readForm } from "../core/schema.js";
import { MONSTER_CLASSES } from "../core/kinds.js";
import { POWER_ROWS, ratingOf } from "../core/power.js";
import { has, stripHtml } from "../core/util.js";
import { SwiApp } from "./base-app.js";
import { iconFor } from "./icons.js";
import { createInWorld, writeEntries } from "./writer.js";

/** An entry for a document that this module did not write, as far as its fields can be read. Null when unsupported. */
export function entryFromDocument(doc) {
  const own = doc.getFlag?.(MODULE_ID, "entry");
  if (own) return { ...foundry.utils.deepClone(own), img: doc.img, warnings: [] };
  const s = doc.system ?? {}, text = stripHtml(s.description || s.biography || s.overview || "").trim(), base = { name: doc.name, img: doc.img, text, page: null, warnings: [] };
  const roll = { power: s.usepower ? Number(s.power) || 0 : null, powerTable: null, crit: Number(s.cvalue) || 10 };
  switch (doc.type) {
    case "weapon": return { ...blankEntry("weapon"), ...base, ...roll, category: s.category, weaponType: s.type, usage: s.usage, rank: s.rank, minStr: parseInt(s.reqstr) || 0, accuracy: s.hit, damage: s.dmod, range: s.range, price: s.price };
    case "armor": return { ...blankEntry("armor"), ...base, category: s.category, rank: s.rank, minStr: parseInt(s.reqstr) || 0, defense: s.pp, evasion: s.dodge, magicDefense: s.mpp, price: s.price };
    case "accessory": return { ...blankEntry("accessory"), ...base, part: s.accpart, price: s.price };
    case "item": return { ...blankEntry("gear"), ...base, ...roll, itemType: s.type, price: s.price, restores: s.usepower ? (s.pwmrbt ? "mp" : "hp") : "" };
    case "spell": return { ...blankEntry("spell"), ...base, ...roll, school: s.type, level: parseInt(s.level) || 1, mp: s.basempcost, target: s.target, range: String(s.rangeshape ?? "").split("/")[0], format: String(s.rangeshape ?? "").split("/")[1] ?? "", duration: s.time, heals: !!s.pwhrbt };
    case "combatability": return { ...blankEntry("feat"), ...base, prereq: s.cond, use: s.use, applies: s.app, risk: s.risk, learned: s.condtype === "learn", secret: !!s.secret, reputation: s.honercost ?? 0 };
    case "raceability": return { ...blankEntry("raceability"), ...base, race: doc.folder?.name ?? "" };
    case "language": return { ...blankEntry("language"), ...base, race: doc.folder?.name ?? "", talk: !!s.conversation, read: !!s.reading };
    case "skill": return { ...blankEntry("class"), ...base, expTable: s.exptable, classType: s.skilltype };
    case "check": return { ...blankEntry("check"), ...base, ability: s.checkabi, classes: s.checkskill && s.checkskill !== "adv" ? String(s.checkskill).split(/\s+or\s+/) : [], group: "" };
    case "enhancearts": return { ...blankEntry("technique"), ...base, level: parseInt(s.level) || 1, mp: s.basempcost, duration: s.time };
    case "magicalsong": case "ridingtrick": case "alchemytech": case "phasearea": case "tactics": case "essenceweave": case "infusion":
      return { ...blankEntry("art"), ...base, ...roll, artType: s.type === "final" ? "finale" : Object.keys(ARTS).find((k) => ARTS[k].type === doc.type), level: parseInt(s.level) || 1, needs: s.premise ?? "", target: s.target ?? "", range: s.rangeshape ?? "", minor: !!s.aux, prep: !!s.prep, major: !!s.main, declared: !!s.decla, race: doc.type === "infusion" ? s.race ?? "" : "", mounts: s.support ?? "", part: s.rtpart ?? s.itpart ?? "", rank: s.rank ?? "" };
    case "npc": return { ...blankEntry("npc"), ...base, race: s.race ?? "", gender: s.attributes?.gender ?? "", age: s.attributes?.age ?? "", level: parseInt(s.attributes?.advlevel?.value) || 0, hp: s.hp?.max ?? 0, mp: s.mp?.max ?? 0 };
    case "monster": {
      const abil = [...doc.items].filter((i) => i.type === "monsterability"), dice = abil.filter((i) => i.system.label3 || i.system.usedice3), sec = doc.flags?.sw25?.sections;
      const parts = sec?.length ? sec.map((p) => ({ name: p.name, hit: p.hit, damage: parseInt(String(p.dmg).replace(/^\s*2d6?/i, "")) || 0, dodge: p.dodge, defense: p.pp, hp: p.hp?.max, mp: p.mp?.max }))
        : [{ name: dice[0]?.name.match(/[（(](.+)[）)]/)?.[1] ?? "", hit: dice[0]?.system.checkbasemod1 ?? 0, damage: dice[0]?.system.checkbasemod2 ?? 0, dodge: dice[0]?.system.checkbasemod3 ?? 0, defense: s.ppbase, hp: s.hpbase || s.hp?.max, mp: s.mpbase || s.mp?.max }];
      const resist = abil.find((i) => i.system.usedice1 && i.system.usedice2 && !i.system.usedice3);
      return { ...blankEntry("monster"), ...base, level: s.monlevel, classType: s.classType, intelligence: s.intelligence, perception: s.perception, disposition: s.reaction, soulscars: s.impurity, language: s.language, habitat: s.habitat, obscurity: s.popularity, vulnerability: s.weakpoint, weakness: s.weakness, initiative: s.preemptive, move: s.move,
        fortitude: resist?.system.checkbasemod1 ?? 0, willpower: resist?.system.checkbasemod2 ?? 0, parts,
        abilities: abil.filter((i) => i !== resist && !dice.includes(i)).map((i) => ({ name: i.name, kind: ["main", "aux", "prep", "decla"].find((k) => i.system[k]) ?? "constant", text: stripHtml(i.system.description || i.system.overview || "").trim() })),
        loot: String(s.loot ?? "").split(/<br\s*\/?>|\n/i).filter(Boolean).map((l) => ({ roll: l.match(/^([^:]+):/)?.[1] ?? "", text: l.replace(/^[^:]+:\s*/, "") })) };
    }
  }
  if (doc.documentName === "RollTable") return { ...blankEntry("table"), ...base, text: stripHtml(doc.description).trim(), formula: doc.formula, results: [...doc.results].map((r) => ({ range: [...r.range], text: stripHtml(r.description || r.name || "").trim() })) };
  return null;
}

export class BuilderApp extends SwiApp {
  static DEFAULT_OPTIONS = {
    id: "swi-builder-{id}", tag: "form", window: { title: "SWI.Builder.Title", icon: "ra ra-anvil" }, position: { width: 760, height: 760 },
    form: { handler: BuilderApp.#submit, submitOnChange: false, closeOnSubmit: false },
    actions: { addRow: BuilderApp.#addRow, removeRow: BuilderApp.#removeRow, pickImage: BuilderApp.#pickImage, clear: BuilderApp.#clear },
  };
  static PARTS = { body: { template: path("templates/builder.hbs"), scrollable: [".swi-scroll"] } };

  constructor({ entry = null, kind = "monster", source = "", onSave = null, ...options } = {}) {
    super(options);
    this.entry = entry ? foundry.utils.deepClone({ ...entry, warnings: entry.warnings ?? [] }) : blankEntry(kind);
    this.onSave = onSave;
    this.source = source || t("Builder.OwnSource");
  }

  _prepareContext() {
    return {
      entry: this.entry, img: this.entry.img || iconFor(this.entry), fields: formFields(this.entry), source: this.source, fromImporter: !!this.onSave, warnings: this.entry.warnings,
      isMonster: this.entry.kind === "monster", kinds: BUILDABLE.map((k) => ({ value: k, label: t(`Kind.${k}`), selected: k === this.entry.kind })), kindLabel: t(`Kind.${this.entry.kind}`), icon: KINDS[this.entry.kind].icon,
    };
  }
  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    el.querySelector("[name=kind]")?.addEventListener("change", (ev) => {
      const { name, text, img } = this.#collect().entry;
      this.entry = { ...blankEntry(ev.target.value), name, img, ...(has(text) ? { text } : {}) };
      this.render();
    });
    el.addEventListener("dragover", (ev) => ev.preventDefault());
    el.querySelector(".swi-scroll").addEventListener("drop", (ev) => this.#drop(ev));
  }

  #collect() {
    const fd = new foundry.applications.ux.FormDataExtended(this.element, { disabled: true });
    const r = readForm(this.entry, fd.object);
    this.source = fd.object.source?.trim() || this.source;
    this.entry = r.entry;
    return r;
  }

  /** Dropping a document of the same kind starts from it. Dropping other things on a monster adds a unique skill or loot. */
  async #drop(ev) {
    ev.preventDefault(); ev.stopPropagation();
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
    const doc = data?.uuid ? await fromUuid(data.uuid) : null;
    if (!doc) return;
    this.#collect();
    if (this.entry.kind === "monster" && doc.documentName === "Item") {
      const s = doc.system;
      if (["weapon", "armor", "accessory", "item"].includes(doc.type)) this.entry.loot.push({ roll: "", text: `${doc.name}${s.price ? ` (${s.price}G)` : ""}` });
      else this.entry.abilities.push({ name: doc.name, kind: ["main", "aux", "prep", "decla"].find((k) => s[k]) ?? "constant", text: stripHtml(s.description || s.overview || "").trim() });
      return this.render();
    }
    const e = entryFromDocument(doc);
    if (!e) return void ui.notifications.warn(t("Builder.CannotUse", { name: doc.name }));
    this.entry = e;
    this.render();
  }

  static #addRow(ev, btn) { this.#collect(); addRow(this.entry.kind, btn.dataset.rows, this.entry); this.render(); }
  static #removeRow(ev, btn) { this.#collect(); this.entry[btn.dataset.rows].splice(Number(btn.dataset.index), 1); this.render(); }
  static #clear() { this.entry = blankEntry(this.entry.kind); this.render(); }
  static #pickImage() {
    this.#collect();
    new foundry.applications.apps.FilePicker.implementation({ type: "image", current: this.entry.img ?? "", callback: (p) => { this.entry.img = p; this.render(); } }).render({ force: true });
  }

  static async #submit(ev) {
    const { entry, errors } = this.#collect();
    if (entry.kind === "table") {
      if (!entry.results.length) errors.push(t("Builder.NoResults"));
      if (!Roll.validate(entry.formula)) errors.push(t("Builder.BadFormula", { formula: entry.formula }));
    }
    if (entry.kind === "monster") { if (!entry.parts.length) errors.push(t("Builder.NoParts")); entry.classType ||= Object.keys(MONSTER_CLASSES)[0]; }
    if (errors.length) return void ui.notifications.warn(errors.join(" "));
    if (entry.powerTable && !has(entry.power)) entry.power = ratingOf(entry.powerTable, game.settings.get(MODULE_ID, "powerRows"));
    else if (has(entry.power) && !entry.powerTable) entry.powerTable = POWER_ROWS[entry.power] ?? game.settings.get(MODULE_ID, "powerRows")?.[entry.power] ?? null;
    const target = ev.submitter?.dataset.target ?? (this.onSave ? "importer" : "compendium");
    if (target === "importer") { this.onSave(entry); return this.close(); }
    try {
      let doc;
      if (target === "world") doc = await createInWorld(entry, this.source);
      else {
        const r = await writeEntries([entry], { source: this.source, byHand: true });
        if (r.failed.length) throw new Error(r.failed[0].reason);
        doc = await fromUuid(r.uuids[0]);
      }
      ui.notifications.info(t(target === "world" ? "Builder.SavedWorld" : "Builder.SavedPack", { name: entry.name }));
      doc?.sheet?.render({ force: true });
    } catch (err) { console.error("Sword World Importer", err); ui.notifications.error(t("Builder.Failed", { reason: err.message })); }
  }
}
