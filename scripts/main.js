/** Sword World Importer: compendium builder, browser and importer for the Sword World 2.5 system. */
import { MODULE_ID, SYSTEM_IDS, t } from "./constants.js";
import { applyPowerRows } from "./foundry/power-rows.js";

let browser = null;

const api = {
  /** Open the importer (GM). */
  async importer() {
    if (!game.user.isGM) return null;
    const { ImporterApp } = await import("./foundry/importer-app.js");
    const open = foundry.applications.instances.get("swi-importer");
    return (open ?? new ImporterApp()).render({ force: true });
  },
  /** Open the builder (GM), for example api.builder("monster"). */
  async builder(kind = "monster", entry = null) {
    if (!game.user.isGM) return null;
    const { BuilderApp } = await import("./foundry/builder-app.js");
    return new BuilderApp({ kind, entry }).render({ force: true });
  },
  /** Open the browser, for example api.browser("spell"). */
  async browser(kind = null) {
    const { BrowserApp } = await import("./foundry/browser-app.js");
    browser ??= new BrowserApp();
    if (kind) browser.view.kind = kind;
    return browser.render({ force: true });
  },
  /** Write entries in the module's JSON format without opening a window. */
  async importEntries(entries, options = {}) {
    if (!game.user.isGM) return null;
    const { writeEntries } = await import("./foundry/writer.js");
    return writeEntries(entries, { source: "Imported", ...options });
  },
};

Hooks.once("init", () => {
  game.modules.get(MODULE_ID).api = api;
  game.settings.register(MODULE_ID, "powerRows", { scope: "world", config: false, type: Object, default: {}, onChange: () => applyPowerRows() });
  game.keybindings.register(MODULE_ID, "browser", { name: "SWI.Browser.Title", editable: [], onDown: () => { api.browser(); return true; } });
});

Hooks.once("ready", async () => {
  if (!SYSTEM_IDS.includes(game.system.id)) return void (game.user.isGM && ui.notifications.warn(t("WrongSystem")));
  await applyPowerRows();
  if (game.user !== game.users.activeGM) return;
  const { liftFolders } = await import("./foundry/writer.js");
  await liftFolders();
  await (await import("./foundry/sort-old.js")).offerSort();
  await liftFolders();
});

// an entry changed by hand in a book's compendium is changed for the character wizard too
const syncWizard = foundry.utils.debounce(async () => (await import("./foundry/wizard-packs.js")).syncWizardPacks(), 1500);
for (const what of ["create", "update", "delete"]) Hooks.on(`${what}Item`, (item, ...args) => {
  if (item.pack && !item.parent && args.at(-1) === game.user.id && game.packs.get(item.pack)?.metadata.flags?.[MODULE_ID]?.sourceId) syncWizard();
});

function addButtons(root, buttons) {
  if (!root || root.querySelector(".swi-buttons")) return;
  const bar = document.createElement("div");
  bar.className = "swi-buttons";
  for (const [icon, label, run] of buttons) {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<i class="ra ${icon}" inert></i> <span></span>`;
    b.querySelector("span").textContent = label;
    b.addEventListener("click", run);
    bar.append(b);
  }
  (root.querySelector(".directory-header") ?? root).append(bar);
}
Hooks.on("renderCompendiumDirectory", (app, html) => {
  if (!SYSTEM_IDS.includes(game.system.id)) return;
  const gm = game.user.isGM;
  addButtons(html, [["ra-telescope", t("Button.Browse"), () => api.browser()], ...(gm ? [["ra-scroll-unfurled", t("Button.Import"), () => api.importer()], ["ra-anvil", t("Button.Build"), () => api.builder()]] : [])]);
});
Hooks.on("renderActorDirectory", (app, html) => {
  if (!SYSTEM_IDS.includes(game.system.id) || !game.user.isGM) return;
  addButtons(html, [["ra-anvil", t("Button.BuildMonster"), () => api.builder("monster")], ["ra-telescope", t("Button.BrowseMonsters"), () => api.browser("monster")]]);
});

// keep an open browser current when compendium contents change
const refresh = foundry.utils.debounce(() => browser?.refresh(), 400);
for (const doc of ["Item", "Actor", "RollTable", "JournalEntry"]) for (const what of ["create", "update", "delete"]) Hooks.on(`${what}${doc}`, (d) => { if (d.pack && !d.parent) refresh(); });
