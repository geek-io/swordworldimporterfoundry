/**
 * The system ships Power Table rows for ratings 0, 10, 20 ... 100 only and rounds other ratings down, so a Bastard Sword
 * (17) would roll as 10. Rows printed in an imported book are kept in a world setting and added to the running system's
 * table. Rows the system already has, for example from a "Reference Data" journal, are never changed.
 */
import { MODULE_ID } from "../constants.js";
import { POWER_ROWS } from "../core/power.js";

let table = null;
async function systemTable() {
  if (table) return table;
  // only reuse the module instance the page has already loaded; never load a second copy of the system
  const tail = `systems/${game.system.id}/module/sw25.mjs`;
  const tag = [...document.querySelectorAll('script[type="module"][src]')].find((s) => new URL(s.src).pathname.endsWith(`/${tail}`));
  if (!tag) return null;
  table = (await import(tag.src)).rpt ?? null;
  return table;
}

export async function applyPowerRows() {
  try {
    const rpt = await systemTable();
    if (!rpt) return false;
    for (const [rating, row] of Object.entries({ ...POWER_ROWS, ...(game.settings.get(MODULE_ID, "powerRows") ?? {}) })) {
      const cur = rpt[rating];
      const empty = !Array.isArray(cur) || cur.length < 10 || cur.every((v) => !v || v === 99);
      if (empty && row.length === 10) rpt[rating] = [...row];
    }
    return true;
  } catch (err) { console.warn("Sword World Importer | the Power Table could not be extended", err); return false; }
}
