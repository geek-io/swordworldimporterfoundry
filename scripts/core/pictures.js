/** Pictures brought in as files: what each one shows, by its name, and where it goes. No Foundry globals. */
import { goodWords, linesHtml } from "./ocr-entries.js";
import { clean, key } from "./util.js";

/** Kinds of entries a picture can belong to, in the order in which a name is looked up. */
export const PICTURED = ["monster", "character", "npc", "weapon", "armor", "accessory", "gear", "spell", "class"];

const singular = (k) => k.replace(/(?:ies)$/, "y").replace(/([^s])s$/, "$1");
/** Names a file may stand for, the likeliest first: "Goblin 2", "Gargoyle_token" and "Magireplica (Wolf)". */
export function namesOf(file) {
  const base = clean(String(file).replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ")), bare = base.replace(/\b(?:token|portrait|card|front|back|image|picture|art|copy)\b/gi, " ").replace(/\s*[-(]?\d+\)?\s*$/, "");
  return [...new Set([base, bare, bare.replace(/\s*\([^)]*\)\s*$/, ""), bare.replace(/\((.*)\)/, "$1")].map(key).flatMap((k) => [k, singular(k)]).filter((k) => k.length > 2))];
}

/** Whether two names differ in one letter only, as in "Giant Bohr" and "Giant Boar". */
function oneOff(a, b) {
  if (a.length < 7 || Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  return a.length - i - j <= 1 && b.length - i - j <= 1;
}

/** Things in `index`, a Map of name key to a list, that a file is the picture of. */
export function targetsOf(file, index) {
  const names = namesOf(file), near = names.some((n) => index.has(n)) ? [] : [...index.keys()].filter((k) => !/\d/.test(k) && names.some((n) => !/\d/.test(n) && oneOff(n, k)));
  for (const n of [...names, ...near.slice(0, 1)]) {
    const hit = index.get(n);
    if (!hit) continue;
    const kind = PICTURED.find((k) => hit.some((h) => h.kind === k));
    if (kind) return hit.filter((h) => h.kind === kind);
  }
  return [];
}
/** Name index over things that have a name: a creature printed as "Goblin (Level 2)" is found as "Goblin" too. */
export function nameIndex(list) {
  const out = new Map(), add = (k, x) => { if (!out.has(k)) out.set(k, []); if (!out.get(k).includes(x)) out.get(k).push(x); };
  for (const x of list) { if (!PICTURED.includes(x.kind)) continue; add(key(x.name), x); add(singular(key(x.name)), x); const bare = key(x.name.replace(/\s*\([^)]*\)\s*/g, " ")); if (bare) add(bare, x); }
  return out;
}

/** Journals for pictures that belong to nothing else: a journal for each folder, a page for each picture and one for its text. */
export function pictureJournals(list, title) {
  const out = new Map();
  for (const e of list) {
    const name = e.group || title;
    if (!out.has(name)) out.set(name, { kind: "journal", name, pages: [], text: "", warnings: [] });
    out.get(name).pages.push({ name: e.name, level: 1, image: e.num, html: "" }, ...(e.html ? [{ name: `${e.name} (text)`, level: 2, html: e.html }] : []));
  }
  return [...out.values()];
}

/** Text that stands in the pictures of a book, as a page after each picture. */
export function addPictureText(entries, reads) {
  const said = new Map(reads.filter((r) => !r.forms.length && goodWords(r.lines) >= 20).map((r) => [r.num, r]));
  for (const e of entries) if (e.kind === "journal") e.pages = e.pages.flatMap((p) => { const html = p.image && said.has(p.image) ? linesHtml(said.get(p.image).lines) : ""; return html ? [p, { name: `${p.name} (text)`, level: Math.min(3, (p.level ?? 1) + 1), page: p.page, html }] : [p]; });
  return entries;
}
