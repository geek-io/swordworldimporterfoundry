export { MODULE_ID } from "./core/build.js";
export const TITLE = "Sword World Importer";
export const SYSTEM_IDS = ["sw25-ru", "sw25"];
export const path = (p) => `modules/swordworldimporter/${p}`;
/** English text from lang/en.json, with optional {name} values. */
export const t = (key, data) => (data ? game.i18n.format(`SWI.${key}`, data) : game.i18n.localize(`SWI.${key}`));
