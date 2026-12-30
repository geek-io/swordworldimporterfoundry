/**
 * Two layouts of the supplements: gear lists where every weapon is a small card of its own with one Power Table for each
 * way to hold it ("Name, Subcategory, Min STR, Range, Price"), and ancestries described in two columns.
 */
import { cellsWith, cellText, linesOf } from "./parse-rulebook.js";
import { columns } from "./parse-supplement.js";
import { weaponCategory } from "./parse-sheets.js";
import { clean, int, joinLines } from "./util.js";

const mid = (i) => i.x + i.w / 2;
/** "⑩" is 10. */
const digit = (t) => { const c = clean(t).codePointAt(0) - 0x245f; return c > 0 && c < 21 ? c : int(t); };
const signed = (t) => (/\d/.test(t) ? int(clean(t).replace(/\s/g, "")) : 0);
const USAGE = { "1H": "1H", "1H†": "1HB", "1H*": "1HT", "1HW": "1HN", "1H#": "1H#", "2H": "2H", "2HIai": "2H", "2H*": "2HT", "2H#": "2H#", "2Hᵴ": "S2H", "2Hᵱ": "P2H" };

/** The text of `rows` under each heading of `head`: { heading: text }. A heading of two words is one item. */
function under(items, rows) {
  const out = {}, head = [];
  // a heading that was set in pieces ("Subc", "ategory") is put together first
  for (const i of items) { const p = head.at(-1); if (p && i.x - p.x - p.w < 1.2) { p.t += i.t; p.w = i.x + i.w - p.x; } else head.push({ ...i }); }
  for (const i of rows.flatMap((r) => r.items)) {
    const h = [...head].sort((a, b) => Math.abs(mid(a) - mid(i)) - Math.abs(mid(b) - mid(i)))[0];
    (out[clean(h.t)] ??= []).push(i);
  }
  return Object.fromEntries(Object.entries(out).map(([k, l]) => [k, linesOf(l).map((r) => r.text)]));
}

/** "Sword B" as { what: "Sword", rank: "B" }. */
const rankOf = (t) => { const m = clean(t).match(/^(.+?)\s*\b(SS|[SAB])$|^(.+\p{Ll})(SS|[SAB])$/u); return { what: m?.[1] ?? m?.[3] ?? clean(t), rank: m?.[2] ?? m?.[4] ?? "B" }; };

/** Weapons and armor printed as such lists. The items they use go to `used`. */
export function cardLists(page, items, used) {
  const rows = linesOf(items), out = [];
  const take = (...l) => { for (const r of l) for (const i of r.items) used.add(i); };
  rows.forEach((r, n) => {
    if (/^Name\s+Subcategory\s+(?:Notes\s+)?Min STR\s+Range\s+Price$/.test(r.text)) {
      const end = rows.findIndex((q, k) => k > n && /^Name\s+Subcategory/.test(q.text)), mine = rows.slice(n + 1, end < 0 ? undefined : end);
      const first = mine.findIndex((q) => /^Stance\s+Acc/.test(q.text));
      if (first < 1) return;
      const v = under(r.items, mine.slice(0, first)), name = (v.Name ?? []).join(" ");
      if (!name) return;
      const kinds = (v.Subcategory ?? []).map(rankOf), grips = [];
      const about = mine.findIndex((q) => /^Notes\b/.test(q.text));
      let last = first;
      mine.forEach((q, k) => {
        if (!/^Stance\s+Acc/.test(q.text) || !mine[k + 3]) return;
        const head = mine[k + 2].items, at = head.find((i) => /^Power$/.test(i.t.trim())), values = mine[k + 3].items.filter((i) => /\S/.test(i.t));
        if (!at) return;
        const cell = (i) => values.filter((o) => Math.abs(mid(o) - mid(i)) < 9).map((o) => o.t).join("");
        const table = head.filter((i) => /^[③-⑫]$/u.test(i.t.trim())).map((i) => int(cell(i))), nums = mine[k + 1].items;
        const spacing = q.items.find((i) => /^Spacing/.test(i.t.trim())), acc = nums.filter((i) => i.x < at.x + at.w + 6).map((i) => i.t).join("");
        const steps = spacing ? linesOf(nums.filter((i) => i.x > at.x + at.w + 6))[0]?.items.reduce((l, i) => { const p = l.at(-1); if (p && i.x - p.x2 < 3) { p.t += i.t; p.x2 = i.x + i.w; } else l.push({ t: i.t, x2: i.x + i.w }); return l; }, []).map((s) => clean(s.t)) : [];
        const crit = values.filter((i) => i.x > (head.find((o) => /^⑫$/u.test(o.t.trim()))?.x ?? 0) + 12);
        grips.push({ stance: clean(head.filter((i) => i.x < at.x).map((i) => i.t).join(" ")), accuracy: signed(acc), steps, power: int(cell(at)), table, crit: digit(crit[0]?.t ?? "10") || 10, damage: signed(crit.slice(1).map((i) => i.t).join("")) });
        last = k + 3;
      });
      if (!grips.length) return;
      const said = about < 0 ? [] : mine.slice(about).filter((q, k, l) => !k || q.y - l[k - 1].y < 12 && !/^Weapon Category/.test(q.text) && q.items[0].s < 9);
      const text = [...(v.Notes ?? []), joinLines(said.map((q) => q.text)).replace(/^Notes\s*/, "")].filter(Boolean).join(" ").replace(/\s*\(Translator's Note:[^)]*\)/, "");
      for (const g of grips) {
        const thrown = /^1H\*/.test(g.stance), kind = kinds.find((k) => thrown === /^throw/i.test(k.what)) ?? kinds[0] ?? { what: "", rank: "B" };
        const cat = /wrestl/i.test(kind.what) ? { category: "grapple", weaponType: "blow" } : /^throw/i.test(kind.what) ? weaponCategory("Throwing") : weaponCategory(kind.what);
        const modes = grips.length > 1 ? ` (${g.stance.replace(/\s*ᵴ/u, " slash").replace(/\s*ᵱ/u, " pierce").replace(/^(\d) H/, "$1H").replace(/†$/, "").replace(/^1H\*$/, "thrown")})` : "";
        const whole = g.table.length === 10;
        out.push({ kind: "weapon", name: name + modes, page: page.num, ...cat, usage: USAGE[g.stance.replace(/\s/g, "")] ?? (/^2H/.test(g.stance) ? "2H" : "1H"), rank: kind.rank, minStr: int((v["Min STR"] ?? [])[0]), accuracy: g.accuracy, damage: g.damage, power: g.power, powerTable: whole ? g.table : null, crit: g.crit, range: clean((v.Range ?? []).find((t) => /\d/.test(t)) ?? "").replace(/\s+\(/, "("), price: Math.max(0, int((v.Price ?? [])[0])), text: [text, g.steps?.length === 4 ? `Spacing modifiers (0/1/2/3): ${g.steps.join(" / ")}.` : ""].filter(Boolean).join("\n"), warnings: whole ? [] : ["The Power Table of this weapon could not be read."] });
      }
      take(r, ...mine.slice(0, last + 1), ...said);
    }
    if (/^Name\s+Min STR\s+Evasion\s+Defense\s+Price\s+Subcategory$/.test(r.text)) {
      take(r);
      for (let k = n + 1; k < rows.length && !/^(?:Armor Category|Name)\b/.test(rows[k].text); k++) {
        const v = under(r.items, [rows[k]]), kind = rankOf(v.Subcategory?.[0] ?? "");
        take(rows[k]);
        if (!v.Name || !/armor|shield/i.test(kind.what)) continue;
        const say = [];
        for (const q of rows.slice(k + 1)) { if (!/^[^\d]*$|※/u.test(q.text) && under(r.items, [q]).Subcategory || /^Armor Category|^Name\b/.test(q.text)) break; say.push(q.text); }
        out.push({ kind: "armor", name: v.Name[0], page: page.num, category: /shield/i.test(kind.what) ? "shield" : /non/i.test(kind.what) ? "nonmetalarmor" : "metalarmor", rank: kind.rank, minStr: int(v["Min STR"]?.[0]), defense: signed(v.Defense?.[0] ?? ""), evasion: signed(v.Evasion?.[0] ?? ""), magicDefense: 0, price: int(v.Price?.[0]), text: say.map((s) => s.replace(/^※/u, "").replace(/([^.])$/, "$1.")).join(" "), warnings: [] });
      }
    }
  });
  return out;
}

/** "can speak, read and write Dwarven and Trade Common" as [{ name, talk, read }]. */
export function languagesIn(t) {
  const out = [], VERBS = "(?:\\b(?:speak|read|write)\\b\\s*(?:,\\s*)?(?:and\\s+(?=speak|read|write))?)+";
  for (const m of clean(t).replace(/\s+([,.])/g, "$1").matchAll(new RegExp(`(${VERBS})(?:in\\s+)?(.*?)(?=[,.]?\\s*(?:\\band\\s+|\\bas well as\\s+)?(?:they\\s+)?(?:can\\s+)?(?:also\\s+)?\\b(?:speak|read|write)\\b|$)`, "gi")))
    for (const n of m[2].split(/,|\band\b|\bas well as\b|\.\s/)) {
      const name = clean(n).replace(/^(?:an?|the|in) /i, "").replace(/\.$/, "").replace(/ languages?$/i, "").replace(/Dialects$/, "Dialect").replace(/^Elvish$/, "Elven");
      if (/^\p{Lu}[\p{L}' -]{2,28}$/u.test(name)) out.push({ name, talk: /speak/i.test(m[1]), read: /read/i.test(m[1]) });
    }
  return out;
}

const HEADING = /^(?:.{0,30}\b(?:Backgrounds?|Backgrounds and .*|Weak Point|Enhanced Racial Abilities|Ability Scores? (?:Corrections?|Determination))|Ability Scores?|Character Description|Reference: .*|Sample Character.*)$/;

/** An ancestry told in two columns: abilities, languages, and its background tables. Null when the page has none. */
export function ancestry(page, items, after) {
  const read = (p, it) => columns(p, it).flatMap((c) => linesOf(c).map((r, _, l) => ({ ...r, left: Math.min(...l.map((q) => q.x)) })));
  const own = read(page, items), lang = own.findIndex((r) => /^Starting Languages\b/.test(r.text)), at = own.findIndex((r, n) => n > lang && /^Racial Abilities$/.test(r.text));
  if (lang < 0 || at < 0) return null;
  let rows = own;
  if (after && !own.slice(at).some((r) => /\bBackgrounds?$/.test(r.text))) { const next = read(...after), k = next.findIndex((r) => /\bBackgrounds?$/.test(r.text)); if (k > 0 && !next.some((r) => /^Starting Languages/.test(r.text))) rows = [...own, ...next]; }
  const subject = clean(rows[lang].text.replace(/^Starting Languages:?/, "")).match(/^(\p{Lu}[\p{L} ]*?) can\b/u)?.[1];
  const race = rows.map((r) => r.text.match(/^(\p{Lu}[\p{L} ]+?) Backgrounds?$/u)?.[1]).find(Boolean) ?? (page.marks ?? []).map((m) => clean(m.text).match(/^(.+) PC$/)?.[1]).find(Boolean) ?? subject ?? (page.marks?.length === 1 ? clean(page.marks[0].text).replace(/\s*\(.*$/, "") : undefined);
  if (!race) return null;
  const people = race.replace(/^Alves$/, "Alv").replace(/([^s])(?<!Tien)s$/, "$1");
  const base = { race: people, page: page.num, warnings: [] }, blocks = [];
  let cur = null, extra = false;
  for (const r of rows.slice(at + 1)) {
    const h = r.text.match(/^\[(.+?)\]\s*(?::\s*(.*)|(\(see .+\)))$/);
    if (/^(.{0,30} )?Enhanced Racial Abilities$/.test(r.text)) { cur = { name: "Enhanced Racial Abilities", body: [] }; blocks.push(cur); extra = true; continue; }
    if (HEADING.test(r.text) || extra && /^\(see character/.test(r.text)) { cur = null; continue; }
    if (/^Part \d+\b/.test(r.text)) continue;
    if (h && !extra) { cur = { name: h[1], body: [[h[2] ?? h[3]]] }; blocks.push(cur); continue; }
    if (!cur) continue;
    if (!cur.body.length || r.x - r.left > 8 || /^\d+th Level:/.test(r.text)) cur.body.push([r.text]); else cur.body.at(-1).push(r.text);
  }
  const list = blocks.filter((b) => b.body.length).map((b) => ({ kind: "raceability", name: b.name, ...base, text: b.body.map(joinLines).join("\n") }));
  if (!list.length) return null;
  const said = joinLines(rows.slice(lang, at).map((r) => r.text)).replace(/\bRestricted Classes:.*$/, "").replace(/\bSoulscars:.*$/, "");
  for (const l of languagesIn(said)) list.push({ kind: "language", ...l, ...base, text: "" });
  return [...list, ...backgrounds([[page, items], ...(rows !== own ? [after] : [])], people)];
}

/** Background tables without a heading over the dice: 2–4, 5–6, 7, 8–9 and 10–12, the results of 2d. */
function backgrounds(sheets, race) {
  const out = [];
  for (const [page, items] of sheets) for (const [h, boxes] of [cellsWith(page, items)].flatMap((boxes) => boxes.filter((b) => cellText(b) === "Background").sort((a, b) => Math.round((a.x1 - b.x1) / 40) || a.y1 - b.y1).map((h) => [h, boxes]))) {
    const heads = boxes.filter((b) => Math.abs(b.y1 - h.y1) < 2 && b.x1 >= h.x1 && b.x1 < h.x1 + page.width * 0.42).sort((a, b) => a.x1 - b.x1), results = [];
    for (const d of boxes.filter((b) => Math.abs(b.x2 - h.x1) < 3 && b.y1 > h.y1 + 3).sort((a, b) => a.y1 - b.y1)) {
      const m = cellText(d).replace(/\s/g, "").match(/^(\d+)(?:[–-](\d+))?$/), y = (d.y1 + d.y2) / 2;
      if (!m || Number(m[1]) !== (results.at(-1)?.range[1] ?? 1) + 1) break;
      results.push({ range: [Number(m[1]), Number(m[2] ?? m[1])], text: heads.map((c) => [cellText(c), cellText(boxes.find((b) => b.y1 < y && b.y2 > y && Math.abs(b.x1 - c.x1) < 3))]).filter((c) => c[1]).map((c) => c.join(": ")).join("; ") });
    }
    if (results.at(-1)?.range[1] === 12 && results.every((r) => r.text)) out.push({ kind: "table", name: `${race} Background${out.length ? ` ${out.length + 1}` : ""}`, page: page.num, formula: "2d6", results, text: "", warnings: [], plain: true });
  }
  return out;
}
