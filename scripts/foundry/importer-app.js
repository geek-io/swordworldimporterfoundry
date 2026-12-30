/** Import window: choose files or paste, review what was found, write it to the compendiums. */
import { MODULE_ID, path, t } from "../constants.js";
import { KINDS } from "../core/kinds.js";
import { SCHEMA } from "../core/schema.js";
import { describe } from "../core/describe.js";
import { FORMAT } from "../core/parse-data.js";
import { entryKey, plainEntry } from "../core/build.js";
import { key, slug } from "../core/util.js";
import { SwiApp } from "./base-app.js";
import { ACCEPT, readFile, readPasted } from "./files.js";
import { attachPictures, IMAGE, matchPictures, readImages, withEarlierPages } from "./pictures.js";
import { pictureJournals } from "../core/pictures.js";
import { Ocr } from "./ocr.js";
import { iconFor } from "./icons.js";
import { importToWorld, leftovers, removeEntries, saveArt, writeEntries } from "./writer.js";

export class ImporterApp extends SwiApp {
  static DEFAULT_OPTIONS = {
    id: "swi-importer", tag: "form", window: { title: "SWI.Importer.Title", icon: "ra ra-scroll-unfurled" },
    form: { handler: ImporterApp.#nothing, submitOnChange: false, closeOnSubmit: false },
    actions: {
      browse: ImporterApp.#browse, removeFile: ImporterApp.#removeFile, read: ImporterApp.#read, back: ImporterApp.#back, all: ImporterApp.#all, edit: ImporterApp.#edit,
      saveJson: ImporterApp.#saveJson, import: ImporterApp.#import, again: ImporterApp.#again, openBrowser: ImporterApp.#openBrowser, removeOld: ImporterApp.#removeOld, toWorld: ImporterApp.#toWorld, stopOcr: ImporterApp.#stopOcr,
    },
  };
  static PARTS = { body: { template: path("templates/importer.hbs"), scrollable: [".swi-scroll"] } };

  step = "choose";
  files = [];
  books = [];
  report = null;
  options_ = { art: true, ocr: true, update: true, world: false, hint: "", paste: "", pasteName: "" };
  #urls = [];
  #stopped = false;

  async _prepareContext() {
    const kinds = Object.entries(KINDS).filter(([k]) => !["raw", "character", "picture"].includes(k)).map(([value]) => ({ value, label: t(`Kind.${value}`), selected: value === this.options_.hint }));
    const ctx = { step: this.step, isChoose: this.step === "choose", isBusy: this.step === "busy", isReview: this.step === "review", isDone: this.step === "done", files: this.files.map((f) => ({ name: f.name, size: `${(f.size / 1048576).toFixed(1)} MB` })), accept: ACCEPT, opt: this.options_, kinds, books: [] };
    if (this.step === "review") {
      this.#clearUrls();
      ctx.books = this.books.map((b, bi) => {
        const groups = new Map();
        b.entries.forEach((e, i) => {
          if (!groups.has(e.kind)) groups.set(e.kind, []);
          const art = b.art?.get(e.artKey ?? entryKey(e));
          let img = e.img || iconFor(e);
          if (!e.img && art) { img = URL.createObjectURL(art.blob); this.#urls.push(img); }
          groups.get(e.kind).push({ id: `${bi}.${i}`, name: e.name, img, isIcon: !e.img && !art, detail: e.kind === "picture" ? (e.used ? t("Importer.PictureUsed", { name: e.used }) : e.targets?.length ? t("Importer.PictureFor", { names: `${e.targets.slice(0, 3).join(", ")}${e.targets.length > 3 ? "…" : ""}` }) : t("Importer.PictureJournal", { name: e.group || b.name })) : describe(e), page: e.page, warnings: (e.warnings ?? []).join(" "), checked: e.selected !== false, canEdit: e.kind in SCHEMA, search: key(`${e.name} ${describe(e)}`) });
        });
        const order = Object.keys(KINDS);
        return { index: bi, name: b.name, notes: (b.notes ?? []).map((n) => t(`Note.${n}`)), groups: [...groups].sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0])).map(([kind, rows]) => ({ kind, icon: KINDS[kind].icon, label: t(`Kinds.${kind}`), rows, id: `${bi}.${kind}` })) };
      });
      ctx.empty = !this.books.some((b) => b.entries.length);
    }
    if (this.step === "done") ctx.report = { ...this.report, failedAny: this.report.failed.length > 0, any: this.report.uuids.length > 0, oldAny: this.report.old.some((e) => !e.keep) || this.report.showOld, oldCount: this.report.old.length };
    return ctx;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element, drop = el.querySelector(".swi-drop");
    if (drop) {
      const input = el.querySelector("input[type=file]");
      input.addEventListener("change", () => this.#add([...input.files]));
      for (const n of ["dragenter", "dragover"]) drop.addEventListener(n, (ev) => { ev.preventDefault(); drop.classList.add("over"); });
      drop.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); input.click(); } });
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", (ev) => { ev.preventDefault(); drop.classList.remove("over"); this.#dropped(ev.dataTransfer); });
    }
    el.querySelectorAll("[data-entry]").forEach((box) => box.addEventListener("change", () => { this.#entry(box.dataset.entry).selected = box.checked; this.#count(); }));
    el.querySelectorAll("[data-group]").forEach((box) => box.addEventListener("change", () => {
      box.closest(".swi-group").querySelectorAll("li:not([hidden]) [data-entry]").forEach((b) => { b.checked = box.checked; this.#entry(b.dataset.entry).selected = box.checked; });
      this.#count();
    }));
    el.querySelectorAll("[data-book]").forEach((i) => i.addEventListener("change", () => { this.books[Number(i.dataset.book)].name = i.value.trim() || "Imported"; }));
    el.querySelector("[data-filter]")?.addEventListener("input", (ev) => {
      const words = key(ev.target.value).split(" ").filter(Boolean);
      el.querySelectorAll("li[data-search]").forEach((li) => { li.hidden = !words.every((w) => li.dataset.search.includes(w)); });
      el.querySelectorAll(".swi-group").forEach((g) => { g.hidden = !g.querySelector("li:not([hidden])"); if (words.length) g.open = true; });
    });
    if (this.step === "review") this.#count();
    const old = [...el.querySelectorAll("[data-old]")], remove = el.querySelector("[data-action=removeOld]");
    const show = () => { const n = old.filter((b) => b.checked).length; remove.disabled = !n; remove.textContent = t("Importer.OldRemove", { n }); };
    old.forEach((b) => b.addEventListener("change", () => { this.report.old[Number(b.dataset.old)].keep = !b.checked; this.report.showOld = true; show(); }));
    if (remove) show();
  }
  _onClose(options) { super._onClose(options); this.#clearUrls(); }
  #clearUrls() { this.#urls.forEach((u) => URL.revokeObjectURL(u)); this.#urls = []; }

  #canStop(on) { const b = this.element?.querySelector("[data-action=stopOcr]"); if (b) b.hidden = !on; }
  #entry(id) { const [b, i] = id.split(".").map(Number); return this.books[b].entries[i]; }
  #count() {
    const n = this.books.reduce((s, b) => s + b.entries.filter((e) => e.selected !== false).length, 0);
    const btn = this.element.querySelector("[data-action=import]");
    if (btn) { btn.disabled = !n; btn.querySelector("span").textContent = t("Importer.Import", { n }); }
    this.element.querySelectorAll(".swi-group").forEach((g) => {
      const boxes = [...g.querySelectorAll("[data-entry]")], on = boxes.filter((b) => b.checked).length, head = g.querySelector("[data-group]");
      head.checked = on === boxes.length; head.indeterminate = on > 0 && on < boxes.length;
      g.querySelector(".swi-count").textContent = `${on}/${boxes.length}`;
    });
  }
  #keepOptions() {
    const el = this.element;
    for (const k of ["art", "ocr", "update", "world"]) { const i = el.querySelector(`[name="${k}"]`); if (i) this.options_[k] = i.checked; }
    for (const k of ["hint", "paste", "pasteName"]) { const i = el.querySelector(`[name="${k}"]`); if (i) this.options_[k] = i.value; }
  }
  #add(files) { this.#keepOptions(); for (const f of files) if (!this.files.some((x) => x.name === f.name && x.size === f.size && (x.dir ?? "") === (f.dir ?? ""))) this.files.push(f); this.render(); }

  /** Dropped files, and those inside dropped folders. */
  async #dropped(data) {
    const roots = [...data.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), plain = [...data.files], out = [], known = new RegExp(`(?:${ACCEPT.replaceAll(".", "\\.").replaceAll(",", "|")})$`, "i");
    const walk = async (e, dir) => {
      if (e.isFile) { const f = await new Promise((ok, no) => e.file(ok, no)); if (!dir || known.test(f.name)) { f.dir = dir; out.push(f); } return; }
      const reader = e.createReader();
      for (;;) { const part = await new Promise((ok, no) => reader.readEntries(ok, no)); if (!part.length) break; for (const c of part) await walk(c, dir ? `${dir}/${e.name}` : e.name); }
    };
    try { for (const r of roots) await walk(r, ""); } catch (err) { console.warn("Sword World Importer", err); }
    this.#add(out.length ? out : plain);
  }

  static #nothing() {}
  static #stopOcr(ev, btn) { this.#stopped = true; btn.disabled = true; }
  static #browse() { this.element.querySelector("input[type=file]").click(); }
  static #removeFile(ev, btn) { this.#keepOptions(); this.files.splice(Number(btn.dataset.index), 1); this.render(); }
  static #back() { this.#keepOptions(); this.step = "choose"; this.render(); }
  static #again() { Object.assign(this, { step: "choose", files: [], books: [], report: null }); this.options_.paste = ""; this.render(); }

  static async #read() {
    this.#keepOptions();
    const { hint, art, ocr: read, paste, pasteName } = this.options_;
    if (!this.files.length && !paste.trim()) return void ui.notifications.warn(t("Importer.NothingChosen"));
    this.step = "busy"; await this.render();
    const books = [], images = this.files.filter((f) => IMAGE.test(f.name));
    let made = null;
    this.#stopped = false;
    const ocr = read ? () => (made ??= Ocr.open()) : null, stop = () => this.#stopped;
    for (const f of this.files.filter((x) => !images.includes(x))) {
      try { books.push(await readFile(f, { hint, art, ocr, stop, progress: (what, n, all) => { this.#canStop(what === "ocr"); this._progress(t(`Importer.Busy.${what}`, { name: f.name }), n, all); } })); }
      catch (err) {
        console.error(`Sword World Importer | ${f.name}`, err);
        ui.notifications.error(t(err.message === "unsupported" ? "Importer.Unsupported" : /password/i.test(err.name ?? "") ? "Importer.Password" : "Importer.ReadFailed", { name: f.name, reason: err.message }), { permanent: true });
      }
    }
    if (images.length) {
      try {
        const roots = new Set(images.map((f) => (f.dir ?? "").split("/")[0]));
        this.#canStop(!!ocr);
        books.push(await readImages(images, roots.size === 1 && [...roots][0] ? [...roots][0] : t("Importer.Pictures"), { ocr: ocr ? await ocr() : null, stop, progress: (n, all) => this._progress(t("Importer.Busy.images"), n, all) }));
      } catch (err) { console.error("Sword World Importer", err); ui.notifications.error(t("Importer.ReadFailed", { name: t("Importer.Pictures"), reason: err.message }), { permanent: true }); }
    }
    if (made) try { await (await made).close(); } catch (err) { console.warn("Sword World Importer", err); }
    if (paste.trim()) books.push(await readPasted(paste, { hint, name: pasteName.trim() || t("Importer.PastedName") }));
    if (books.some((b) => b.pictures)) await matchPictures(books);
    this.books = books;
    this.step = books.length ? "review" : "choose";
    this.render();
  }

  static #all(ev, btn) {
    const on = btn.dataset.on === "true";
    this.element.querySelectorAll("li:not([hidden]) [data-entry]").forEach((b) => { b.checked = on; this.#entry(b.dataset.entry).selected = on; });
    this.#count();
  }
  static async #edit(ev, btn) {
    this.#keepOptions();
    const [b, i] = btn.dataset.id.split(".").map(Number), { BuilderApp } = await import("./builder-app.js");
    new BuilderApp({ entry: this.books[b].entries[i], onSave: (e) => { this.books[b].entries[i] = { ...e, artKey: this.books[b].entries[i].artKey, selected: true, warnings: [] }; this.render(); } }).render({ force: true });
  }
  static #saveJson() {
    for (const b of this.books) {
      const entries = b.entries.filter((e) => e.selected !== false && e.kind !== "picture").map((e) => (e.kind === "raw" ? e.data : plainEntry(e)));
      const data = b.entries.every((e) => e.kind === "raw") ? entries : { format: FORMAT, source: b.name, entries: b.entries.filter((e) => e.selected !== false && !["raw", "picture"].includes(e.kind)).map(plainEntry) };
      foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", `${slug(b.name) || "import"}.json`);
    }
  }

  static async #import() {
    this.#keepOptions();
    const { update, world } = this.options_, books = this.books;
    this.step = "busy"; await this.render();
    const total = { created: 0, updated: 0, skipped: 0, failed: [], uuids: [], old: [] };
    // books first: pictures are given to what is in the compendiums by then
    for (const b of [...books].sort((x, y) => !!x.pictures - !!y.pictures)) {
      const entries = b.entries.filter((e) => e.selected !== false);
      if (!entries.length) continue;
      try {
        const keys = new Set(entries.map((e) => e.artKey ?? entryKey(e)));
        const pics = new Map([...(b.art ?? [])].filter(([k]) => keys.has(k) || (k.startsWith("page:") && entries.some((e) => ["journal", "picture"].includes(e.kind)))));
        const artPaths = await saveArt(pics, b.name, (n, all) => this._progress(t("Importer.Busy.pictures"), n, all));
        const rest = entries.filter((e) => e.kind !== "picture");
        const pictures = entries.filter((e) => e.kind === "picture");
        const write = async (list) => {
          if (!list.length) return;
          const r = await writeEntries(list, { source: b.name, artPaths, update, all: b.entries.filter((e) => e.kind !== "picture"), progress: (n, all, pack) => this._progress(t("Importer.Busy.write", { pack }), n, all) });
          for (const k of ["created", "updated", "skipped"]) total[k] += r[k];
          total.failed.push(...r.failed); total.uuids.push(...r.uuids);
        };
        await write(rest);
        if (pictures.length) {
          const given = await attachPictures(pictures, artPaths);
          total.pictures = (total.pictures ?? 0) + given.count; total.failed.push(...given.failed);
          await write(await withEarlierPages(pictureJournals(pictures.filter((e) => !given.used.has(e)), b.name), b.name));
        }
        if (b.whole) total.old.push(...await leftovers(b.entries, b.name));   // only a whole book can tell what is no longer in it
      } catch (err) { console.error("Sword World Importer", err); total.failed.push({ name: b.name, reason: err.message }); }
    }
    this.report = total;
    if (world && total.uuids.length) await this.#copyToWorld();
    this.step = "done"; this.render();
  }
  async #copyToWorld() {
    try { this._progress(t("Importer.Busy.world")); this.report.world = (await importToWorld(this.report.uuids)).length; }
    catch (err) { console.error("Sword World Importer", err); this.report.failed.push({ name: t("Importer.World"), reason: err.message }); }
  }
  static async #removeOld() {
    const gone = this.report.old.filter((e) => !e.keep);
    this.step = "busy"; await this.render();
    try { this.report.removed = (this.report.removed ?? 0) + await removeEntries(gone); this.report.old = this.report.old.filter((e) => e.keep); this.report.showOld = false; }
    catch (err) { console.error("Sword World Importer", err); this.report.failed.push({ name: t("Importer.OldTitle"), reason: err.message }); }
    this.step = "done"; this.render();
  }
  static async #toWorld() { this.step = "busy"; await this.render(); await this.#copyToWorld(); this.step = "done"; this.render(); }
  static #openBrowser() { game.modules.get(MODULE_ID).api.browser(); }
}
