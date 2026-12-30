/** Browser window: search every Sword World compendium, preview, drag, copy to the world or give to a character. */
import { MODULE_ID, path, t } from "../constants.js";
import { ARTS, KINDS, ABILITIES, CLASS_TYPES, ARMOR_CATEGORIES, ITEM_TYPES, MONSTER_CLASSES, WEAPON_CATEGORIES, schoolLabel } from "../core/kinds.js";
import { has, key, stripHtml } from "../core/util.js";
import { SwiApp, DialogV2 } from "./base-app.js";
import { BuilderApp, entryFromDocument } from "./builder-app.js";
import { openCharacterWizard, openMonsterGenerator } from "./system-api.js";
import { importToWorld } from "./writer.js";

const BY_TYPE = { weapon: "weapon", armor: "armor", accessory: "accessory", item: "gear", spell: "spell", enhancearts: "technique", magicalsong: "art", ridingtrick: "art", alchemytech: "art", phasearea: "art", tactics: "art", infusion: "art", barbarousskill: "technique", essenceweave: "art", combatability: "feat", skill: "class", raceability: "raceability", language: "language", check: "check", monster: "monster", character: "character", npc: "npc" };
const FIELDS = ["type", "folder", "img", "formula", `flags.${MODULE_ID}.source`, `flags.${MODULE_ID}.page`, `flags.${MODULE_ID}.mirrorOf`, "system.category", "system.type", "system.usage", "system.rank", "system.price", "system.power", "system.usepower", "system.level", "system.basempcost", "system.pp", "system.accpart", "system.dodge", "system.checkabi", "system.checkskill", "system.classType", "system.monlevel", "system.race", "system.skilltype", "system.cond", "system.condtype", "system.secret"];
const LIMIT = 200;

/** The value each kind can be narrowed by, and the short detail line shown in the list. */
const SUB = {
  weapon: (s) => WEAPON_CATEGORIES[s.category] ?? s.category, armor: (s) => ARMOR_CATEGORIES[s.category] ?? s.category, gear: (s) => ITEM_TYPES[s.type ?? ""] ?? s.type, spell: (s) => schoolLabel(s.type), monster: (s) => MONSTER_CLASSES[s.classType] ?? s.classType,
  accessory: (s) => (s.accpart ? game.i18n.localize(CONFIG.SW25?.accparts?.[s.accpart] ?? s.accpart) : ""), character: (s) => s.race, npc: (s) => s.race, feat: (s) => (s.secret ? "School Secrets" : s.condtype === "learn" ? "Automatic" : s.type === "declaration" ? "Active" : "Passive"), class: (s) => CLASS_TYPES[s.skilltype] ?? "",
};
const price = (s) => (Number(s.price) ? `${s.price} G` : "");
const DETAIL = {
  weapon: (s) => [s.usage, has(s.power) && s.usepower ? `power ${s.power}` : "", price(s)], armor: (s) => [`defense ${s.pp ?? 0}`, price(s)], gear: (s) => [price(s)], accessory: (s) => [price(s)], spell: (s) => [`level ${s.level ?? 1}`, `MP ${s.basempcost ?? 0}`],
  monster: (s) => [`level ${s.monlevel ?? 1}`], check: (s) => [ABILITIES[s.checkabi] ?? "", s.checkskill === "adv" ? "Adventurer level" : s.checkskill], feat: (s) => [s.cond], technique: (s) => [`level ${s.level ?? 1}`, `MP ${s.basempcost ?? 0}`], art: (s) => [`level ${s.level ?? 1}`],
};
const levelOf = (r) => Number(r.kind === "monster" ? r.system.monlevel : r.system.level) || 0;

export class BrowserApp extends SwiApp {
  static DEFAULT_OPTIONS = {
    id: "swi-browser", window: { title: "SWI.Browser.Title", icon: "ra ra-telescope" }, position: { width: 1040, height: 760 },
    actions: {
      kind: BrowserApp.#kind, select: BrowserApp.#select, open: BrowserApp.#open, toWorld: BrowserApp.#toWorld, toActor: BrowserApp.#toActor, edit: BrowserApp.#edit, allToWorld: BrowserApp.#allToWorld,
      importer: () => game.modules.get(MODULE_ID).api.importer(), build: BrowserApp.#build, wizard: BrowserApp.#wizard, generator: BrowserApp.#generator, more: BrowserApp.#more,
    },
  };
  static PARTS = {
    header: { template: path("templates/browser-header.hbs") },
    list: { template: path("templates/browser-list.hbs"), scrollable: [""] },
    preview: { template: path("templates/browser-preview.hbs"), scrollable: [""] },
  };

  view = { kind: "all", search: "", source: "", sub: "", min: "", max: "", selected: null, limit: LIMIT };
  #rows = null;

  /** Forget the index, for example after an import. */
  refresh() { this.#rows = null; if (this.rendered) this.render(); }

  async #index() {
    if (this.#rows) return this.#rows;
    const packs = game.packs.filter((p) => p.visible && ["Item", "Actor", "RollTable", "JournalEntry"].includes(p.documentName) && (["Item", "Actor"].includes(p.documentName) ? !p.metadata.system || p.metadata.system === game.system.id : p.metadata.packageType === "world" || p.metadata.packageName === game.system.id));
    const rows = await Promise.all(packs.map(async (p) => {
      try {
        const index = await p.getIndex({ fields: FIELDS });
        return index.map((i) => {
          const kind = p.documentName === "RollTable" ? "table" : p.documentName === "JournalEntry" ? "journal" : BY_TYPE[i.type];
          if (!kind) return null;
          if (i.flags?.[MODULE_ID]?.mirrorOf) return null;   // the wizard's copy of an entry that is listed from its own book
          const f = i.flags?.[MODULE_ID] ?? {}, system = i.system ?? {}, folder = p.folders.get(i.folder);
          const sub = (kind === "art" ? (system.type === "final" ? ARTS.finale : Object.values(ARTS).find((a) => a.type === i.type))?.label : SUB[kind]?.(system)) || (["raceability", "language", "check"].includes(kind) ? folder?.name : "") || "";
          const detail = [...(DETAIL[kind]?.(system) ?? []), kind === "table" ? i.formula : ""].filter(Boolean).join(" · ");
          return { uuid: i.uuid, name: i.name, img: i.img || "icons/svg/book.svg", kind, type: p.documentName, system, sub, detail, source: f.source || p.title, page: f.page, search: key(`${i.name} ${sub} ${detail}`) };
        }).filter(Boolean);
      } catch (err) { console.warn(`Sword World Importer | ${p.title} could not be listed`, err); return []; }
    }));
    this.#rows = rows.flat().sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
    return this.#rows;
  }

  #filtered(rows) {
    const { kind, search, source, sub, min, max } = this.view, words = key(search).split(" ").filter(Boolean);
    const lv = ["monster", "spell"].includes(kind);
    return rows.filter((r) => (kind === "all" || r.kind === kind) && (!source || r.source === source) && (!sub || r.sub === sub) && words.every((w) => r.search.includes(w)) && (!lv || ((min === "" || levelOf(r) >= Number(min)) && (max === "" || levelOf(r) <= Number(max)))));
  }

  async _prepareContext() {
    const rows = await this.#index(), s = this.view, found = this.#filtered(rows);
    const counts = rows.reduce((m, r) => ({ ...m, [r.kind]: (m[r.kind] ?? 0) + 1 }), {});
    const inKind = rows.filter((r) => s.kind === "all" || r.kind === s.kind);
    const pick = (list, cur) => [...new Set(list)].filter(Boolean).sort((a, b) => a.localeCompare(b)).map((v) => ({ value: v, selected: v === cur }));
    const doc = s.selected ? await fromUuid(s.selected).catch(() => null) : null;
    const TE = foundry.applications.ux.TextEditor.implementation;
    let preview = null;
    if (doc) {
      const row = rows.find((r) => r.uuid === doc.uuid);
      const html = doc.documentName === "RollTable" ? `${doc.description ?? ""}<table><tbody>${[...doc.results].sort((a, b) => a.range[0] - b.range[0]).map((r) => `<tr><th>${r.range[0] === r.range[1] ? r.range[0] : `${r.range[0]}-${r.range[1]}`}</th><td>${r.description || foundry.utils.escapeHTML(r.name ?? "")}</td></tr>`).join("")}</tbody></table>`
        : doc.documentName === "JournalEntry" ? `<ul>${[...doc.pages].sort((a, b) => a.sort - b.sort).map((p) => `<li>${foundry.utils.escapeHTML(p.name)}</li>`).join("")}</ul>`
          : doc.system.description || (game.user.isGM && doc.system.gminfo) || doc.system.biography || "";
      preview = {
        uuid: doc.uuid, name: doc.name, img: doc.img || "icons/svg/book.svg", detail: [row?.sub, row?.detail].filter(Boolean).join(" · "), source: [row?.source, row?.page ? `p. ${row.page}` : ""].filter(Boolean).join(", "),
        html: await TE.enrichHTML(html, { relativeTo: doc, secrets: false }), items: doc.documentName === "Actor" ? [...doc.items].map((i) => ({ name: i.name, img: i.img, text: stripHtml(i.system.description ?? "").trim().slice(0, 300) })) : [],
        canWorld: game.user.isGM, canActor: doc.documentName === "Item" && doc.type !== "monsterability", canEdit: game.user.isGM && !!entryFromDocument(doc),
      };
    }
    return {
      gm: game.user.isGM, s, hasLevel: ["monster", "spell"].includes(s.kind), total: found.length, more: found.length > s.limit, empty: !rows.length, none: rows.length > 0 && !found.length,
      kinds: [{ id: "all", icon: "ra-book", label: t("Kinds.all"), n: rows.length, active: s.kind === "all" }, ...Object.entries(KINDS).filter(([k]) => counts[k]).map(([k, v]) => ({ id: k, icon: v.icon, label: t(`Kinds.${k}`), n: counts[k], active: s.kind === k }))],
      sources: pick(rows.map((r) => r.source), s.source), subs: s.kind === "all" ? [] : pick(inKind.map((r) => r.sub), s.sub),
      rows: found.slice(0, s.limit).map((r) => ({ ...r, kindLabel: t(`Kind.${r.kind}`), selected: r.uuid === s.selected })), preview,
      canWizard: game.user.can("ACTOR_CREATE") && typeof game.sw25?.chargen?.open === "function", canGenerator: game.user.isGM && typeof game.sw25?.monsterGen === "function",
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this._bindDrags();
    if (!options.parts || options.parts.includes("header")) {
      const search = this.element.querySelector("[name=search]");
      const later = foundry.utils.debounce(() => this.render({ parts: ["list"] }), 150);
      search.addEventListener("input", () => { this.view.search = search.value; this.view.limit = LIMIT; later(); });
      for (const n of ["source", "sub", "min", "max"]) this.element.querySelector(`[name=${n}]`)?.addEventListener("change", (ev) => { this.view[n] = ev.target.value; this.view.limit = LIMIT; this.render({ parts: ["list"] }); });
    }
    this.element.querySelectorAll(".swi-row").forEach((r) => {
      r.addEventListener("dblclick", async () => (await fromUuid(r.dataset.uuid))?.sheet.render({ force: true }));
      r.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); r.click(); } });
    });
  }

  static #kind(ev, btn) { Object.assign(this.view, { kind: btn.dataset.kind, sub: "", min: "", max: "", limit: LIMIT }); this.render({ parts: ["header", "list"] }); }
  static #more() { this.view.limit += LIMIT; this.render({ parts: ["list"] }); }
  static #select(ev, row) {
    this.view.selected = row.dataset.uuid;
    this.element.querySelectorAll(".swi-row.selected").forEach((r) => r.classList.remove("selected"));
    row.classList.add("selected");
    this.render({ parts: ["preview"] });
  }
  static async #open() { (await fromUuid(this.view.selected))?.sheet.render({ force: true }); }
  static async #toWorld() {
    const [doc] = await importToWorld([this.view.selected]);
    if (doc) { ui.notifications.info(t("Browser.Copied", { n: 1 })); doc.sheet.render({ force: true }); }
  }
  static async #allToWorld() {
    const uuids = this.#filtered(await this.#index()).map((r) => r.uuid);
    if (!uuids.length) return;
    const ok = await DialogV2.confirm({ window: { title: t("Browser.AllToWorld") }, content: `<p>${t("Browser.AllToWorldAsk", { n: uuids.length })}</p>`, rejectClose: false });
    if (ok) ui.notifications.info(t("Browser.Copied", { n: (await importToWorld(uuids)).length }));
  }
  static async #toActor() {
    const item = await fromUuid(this.view.selected);
    const actors = game.actors.filter((a) => a.isOwner);
    if (!item || !actors.length) return void ui.notifications.warn(t("Browser.NoActor"));
    const current = canvas.tokens?.controlled[0]?.actor?.id ?? game.user.character?.id;
    const options = actors.sort((a, b) => a.name.localeCompare(b.name)).map((a) => `<option value="${a.id}"${a.id === current ? " selected" : ""}>${foundry.utils.escapeHTML(a.name)}</option>`).join("");
    const id = await DialogV2.prompt({ window: { title: t("Browser.ToActor") }, content: `<div class="form-group"><label>${t("Browser.Actor")}</label><select name="actor" autofocus>${options}</select></div>`, ok: { label: t("Browser.Add"), callback: (e, b) => b.form.elements.actor.value }, rejectClose: false });
    if (!id) return;
    const actor = game.actors.get(id), data = game.items.fromCompendium(item, { clearFolder: true });
    await actor.createEmbeddedDocuments("Item", [data]);
    ui.notifications.info(t("Browser.Added", { item: item.name, actor: actor.name }));
  }
  static async #edit() {
    const doc = await fromUuid(this.view.selected), entry = entryFromDocument(doc);
    if (entry) new BuilderApp({ entry, source: doc.getFlag(MODULE_ID, "source") ?? "" }).render({ force: true });
  }
  static #build() { new BuilderApp({ kind: ["all", "character", "journal"].includes(this.view.kind) ? "monster" : this.view.kind }).render({ force: true }); }
  static #wizard() { openCharacterWizard(); }
  static #generator() { openMonsterGenerator(); }
}
