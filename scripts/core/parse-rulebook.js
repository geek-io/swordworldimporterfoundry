/**
 * Reads the rulebook layout used by the Core Rulebook translations: bordered blocks labelled "Tar. / Sum. / Eff." for
 * magic, "Prer. / Sum. / Effect" for combat feats, "Pop. / Sum. / Effect" for magic items, "Fight. Style (section)" for
 * monsters, and equipment tables under a "Name" header. Cells are centred vertically, which is what tells rows apart.
 */
import { fontFamily } from "./layout.js";
import { abilityOf, classInfo, schoolOf } from "./kinds.js";
import { modFixed, monsterClass, weaponCategory } from "./parse-sheets.js";
import { ratingOf } from "./power.js";
import { SAMPLES, SPELL_LEVELS, PICTURES, MISPRINTS } from "./rulebook-data.js";
import { captions, columns, itemBoxes, spellBoxes, mounts, pairTables, withBookmarks } from "./parse-supplement.js";
import { actionCharts, bestiary } from "./parse-bestiary.js";
import { clean, int, joinLines, key } from "./util.js";

const num = (t) => int(clean(t).replace(/±/, ""));
const byPos = (a, b) => a.y - b.y || a.x - b.x;

/** Items of a page without the page number in the outer margin. */
export const contentOf = (page) => page.items.filter((i) => i.t.trim() && !(i.y > page.height * 0.94 && /^\d{1,3}$/.test(i.t.trim())) && !(/^\d{1,3}$/.test(i.t.trim()) && (i.x < page.width * 0.07 || i.x > page.width * 0.92) && !page.items.some((o) => o !== i && Math.abs(o.y - i.y) < 1 && Math.abs(o.x + o.w - i.x) < 30)));

/** Pages without running heads: words that stand at the same place at the top of many pages. */
function withoutRunningHeads(pages) {
  const at = (p, i) => (i.y < p.height * 0.08 ? `${clean(i.t)}|${Math.round(i.x / 4)}|${Math.round(i.y / 4)}` : ""), n = new Map();
  for (const p of pages) for (const k of new Set(p.items.map((i) => at(p, i)))) if (k) n.set(k, (n.get(k) ?? 0) + 1);
  return pages.map((p) => (p.items.some((i) => (n.get(at(p, i)) ?? 0) > 9) ? { ...p, items: p.items.filter((i) => !((n.get(at(p, i)) ?? 0) > 9)) } : p));
}

/** Neighbouring items joined; a space is added where a gap is visible. */
function join(items) {
  let out = "", prev = null;
  for (const i of items) {
    if (prev && i.x - (prev.x + prev.w) > i.s * 0.14 && !/\s$/.test(out) && !/^\s/.test(i.t)) out += " ";
    out += i.t; prev = i;
  }
  return clean(out);
}
/** Baseline rows: [{ y, x, x2, items, text }]. */
export function linesOf(items, tol = 2.6) {
  const rows = [];
  for (const i of [...items].sort(byPos)) { const r = rows.at(-1); if (r && i.y - r.y <= tol) r.items.push(i); else rows.push({ y: i.y, items: [i] }); }
  for (const r of rows) { r.items.sort((a, b) => a.x - b.x); r.x = r.items[0].x; r.x2 = r.items.at(-1).x + r.items.at(-1).w; r.text = join(r.items); }
  return rows;
}
const flat = (items) => joinLines(linesOf(items).map((l) => l.text));
/** Paragraphs: a line that starts to the right of the text margin opens a new one. */
export function paras(items, margin) {
  const out = [], rows = linesOf(items);
  const m = margin ?? Math.min(...rows.map((r) => r.x));
  rows.forEach((r, n) => { if (!n || r.x - m > 4.5 || /^(?:[•※-] ?\S|\d\) )/.test(r.text) && !/^-\d/.test(r.text)) out.push([r.text]); else out.at(-1).push(r.text); });
  return out.map(joinLines).join("\n");
}

/** The heading font: the family most large text is set in, when it is not the body font. */
function headingFont(pages) {
  const big = new Map(), all = new Map();
  const add = (m, i) => m.set(fontFamily(i.f), (m.get(fontFamily(i.f)) ?? 0) + i.t.length);
  for (const p of pages) for (const i of p.items) { add(all, i); if (i.s >= 13.5) add(big, i); }
  const top = (m) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
  return top(big) !== top(all) ? top(big) ?? null : null;
}

/** Whether pages use this layout. */
export function isRulebook(pages) {
  let n = 0;
  for (const p of pages) {
    const t = new Set(p.items.map((i) => clean(i.t).replace(/\.$/, "")));
    if ((t.has("Sum") && (t.has("Eff") || t.has("Effect"))) || (t.has("Popularity") && t.has("Effect")) || [...t].some((x) => /^(?:Fight\.|F) Style/.test(x))) n++;
  }
  return n >= 2 && !!headingFont(pages);
}

/**
 * Rows of a bordered block. Each row has a label at the left, centred on the row: the row therefore ends as far below
 * its label as it starts above it. Returns { Label: { y, items } }.
 */
function labelRows(items, H, re, left) {
  const labels = items.filter((i) => H(i) && i.x < left + 24 && re.test(i.t.trim())).sort(byPos);
  const out = {};
  let rest = items.filter((i) => !labels.includes(i)).sort(byPos);
  labels.forEach((l, n) => {
    if (!rest.length) return;
    const first = Math.min(rest[0].y, l.y), last = n === labels.length - 1;
    const end = Math.min(2 * l.y - first + (last ? 7 : 3.5), labels[n + 1]?.y - 1 || Infinity);
    out[l.t.trim().match(/[A-Za-z]+/)[0]] ??= { y: l.y, items: rest.filter((i) => i.y <= end) };
    rest = rest.filter((i) => i.y > end);
  });
  return { rows: out, rest, labels };
}
/** Split a row at its inner labels: { "": items before the first, Label: items }. */
function innerLabels(items, H, names) {
  const found = [];
  for (const l of linesOf(items.filter(H), 1.5)) {
    let run = [];
    const flush = () => { if (run.length) { const t = join(run).replace(/\.$/, ""); const n = names.find((x) => key(x) === key(t) || (x.length > 3 && key(t).startsWith(key(x)))); if (n) found.push({ name: n, x: run[0].x }); } run = []; };
    for (const i of l.items) { if (run.length && i.x - (run.at(-1).x + run.at(-1).w) > 5) flush(); run.push(i); }
    flush();
  }
  found.sort((a, b) => a.x - b.x);
  const out = { "": [] };
  for (const i of items) if (!H(i)) { const f = [...found].reverse().find((x) => x.x <= i.x + 1); (out[f?.name ?? ""] ??= []).push(i); }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, flat(v)]));
}

/** A Power Table inside a text cell: "Power 3 4 … 12 Crit Value" above "10 1 1 2 …". */
function powerIn(items) {
  const rows = linesOf(items, 4);
  const at = rows.findIndex((r) => /3 4 5 6 7 8 9 10 11 12/.test(r.text));
  if (at < 0) return null;
  const v = rows[at + 1]?.text.match(/^(\d+)((?: \d+){10})(?: (.*))?$/);
  if (!v) return null;
  return { power: Number(v[1]), powerTable: v[2].trim().split(" ").map(Number), critText: v[3] ?? "", used: new Set([...rows[at].items, ...rows[at + 1].items]) };
}

const GODS = /specialized divine spells of (.+)$/i;
const godOf = (t) => clean(t).replace(/^the /i, "").replace(/^divine ancestor /i, "").split(",")[0].trim();

/** The printed level of a spell, or 0. Levels are pictures in these books. */
const spellLevel = (school, name) => (SPELL_LEVELS[school]?.findIndex((l) => l.includes(name)) ?? -1) + 1;

function spells(page, items, H, state, used) {
  const out = [], heads = items.filter((i) => H(i) && i.t.trim() === "Cost" && i.s < 10.5).sort(byPos);
  heads.forEach((c, n) => {
    const nameItems = items.filter((i) => H(i) && i.s >= 11.4 && i.x < c.x && Math.abs(i.y - c.y) <= 9).sort((a, b) => a.x - b.x);
    if (!nameItems.length) return;
    const top = nameItems[0].y;
    for (const l of linesOf(items.filter((i) => H(i) && i.y < top - 6))) { const g = l.text.match(GODS); if (g) state.god = godOf(g[1]); else if (/basic divine/i.test(l.text)) state.god = ""; }
    const nextTop = heads[n + 1] ? heads[n + 1].y - 13 : Infinity;
    const block = items.filter((i) => i.y > Math.max(top, c.y) - 9 && i.y < nextTop);
    const headRow = block.filter((i) => Math.abs(i.y - top) <= 11.5 && (i.x >= c.x - 1 ? Math.abs(i.y - c.y) < 6 : true) && !/^Tar/.test(i.t));
    const body = block.filter((i) => !headRow.includes(i));
    const left = nameItems[0].x - 24;
    const { rows, rest } = labelRows(body, H, /^(Tar|Sum|Eff)\b/, left);
    if (!rows.Tar || !rows.Eff) return;
    const lead = headRow.filter((i) => i.x < c.x && !nameItems.includes(i)).sort(byPos);
    const marks = lead.map((i) => i.t).join(" ") + nameItems.map((i) => i.t).join("");
    const name = join(nameItems).replace(/[⏩△]\s*/gu, "").trim();
    const mp = flat(headRow.filter((i) => i.x > c.x && !H(i)));
    const t = innerLabels(rows.Tar.items, H, ["Range/Area", "Duration", "Resistance"]);
    const s = innerLabels(rows.Sum?.items ?? [], H, ["Type"]);
    const pow = powerIn(rows.Eff.items.filter((i) => !H(i)));
    const margin = Math.min(...(rows.Sum?.items ?? rows.Eff.items).filter((i) => !H(i)).map((i) => i.x));
    const effect = paras(rows.Eff.items.filter((i) => !H(i) && !pow?.used.has(i)), margin);
    const sphere = clean(lead.map((i) => i.t).join(" ")).match(/magisphere\s*:\s*(.+)$/i)?.[1];
    const area = t["Range/Area"] ?? "", cut = area.lastIndexOf("/");
    const level = SPELL_LEVELS[state.school]?.findIndex((l) => l.includes(name)) ?? -1;
    const heals = /\b(?:heals?|restores?|recovers?)\b/i.test(effect) && !!pow && !/\bdeals? Power \d+[^.]*damage if\b/i.test(effect) || /N\/A/i.test(pow?.critText ?? "");
    const crit = /^\d+$/.test(pow?.critText ?? "") ? Number(pow.critText) : pow && num(pow.critText) < 0 ? 10 + num(pow.critText) : 10;
    const notes = [/⏩/u.test(marks) ? "It can be cast with a Minor Action." : "", /△/u.test(marks) ? "It can be used during Combat Preparation." : "", state.god && state.school === "priest" ? `Specialized divine spell of ${state.god}.` : "", sphere ? `Magisphere: ${sphere}.` : ""].filter(Boolean).join(" ");
    out.push({
      kind: "spell", name, page: page.num, school: state.school, level: level < 0 ? 1 : level + 1, mp: int(mp.replace(/^MP/i, "")), target: t[""], range: cut > 0 ? area.slice(0, cut).trim() : area, format: cut > 0 ? area.slice(cut + 1).replace(/^-$/, "").trim() : "",
      duration: t.Duration ?? "", resistance: (t.Resistance ?? "").replace(/^Neg$/i, "Negates").replace(/^Can't$/i, "Cannot be resisted"), attribute: s.Type ?? "",
      power: pow?.power ?? null, powerTable: pow?.powerTable ?? null, crit, heals, god: state.school === "priest" ? state.god : "", minor: /⏩/u.test(marks), prep: /△/u.test(marks), text: [notes, effect].filter(Boolean).join("\n"),
      warnings: level < 0 ? ["The spell level is printed as a picture and is not known for this spell. Set it before importing."] : [],
    });
    const gone = new Set(rest);
    for (const i of block) if (!gone.has(i)) used.add(i);
    for (const i of nameItems) used.add(i);
  });
  for (const l of linesOf(items.filter(H))) { const g = l.text.match(GODS); if (g) state.god = godOf(g[1]); }
  return out;
}

function feats(page, items, H, used) {
  const out = [], names = linesOf(items.filter((i) => H(i) && i.s >= 11.4 && i.s < 13), 3).filter((l) => items.some((i) => H(i) && /^(Prer|Gain)/.test(i.t) && i.y > l.y && i.y - l.y < 40));
  names.forEach((l, n) => {
    const block = items.filter((i) => i.y > l.y + 5 && i.y < (names[n + 1]?.y ?? Infinity) - 6);
    const { rows, rest } = labelRows(block, H, /^(Prer|Gain|Appl|Sum|Effect)/, l.x);
    const mark = items.filter((i) => Math.abs(i.y - l.y) < 4 && /△/u.test(i.t));
    if (!rows.Effect || !(rows.Prer || rows.Gain)) return;
    const a = innerLabels((rows.Prer ?? rows.Gain).items, H, ["Use"]), b = innerLabels(rows.Appl?.items ?? [], H, ["Risk"]);
    const dash = (v) => (/^[-–]?$/.test(v ?? "") ? "" : v);
    const own = (r) => r.items.filter((i) => !H(i));
    const margin = Math.min(...own(rows.Sum ?? rows.Effect).map((i) => i.x));
    out.push({ kind: "feat", name: l.text.replace(/△\s*/u, "").trim(), page: page.num, prereq: (/^none$/i.test(a[""]) ? "" : a[""]).replace(/^(.+)$/, rows.Gain ? "Gained at $1" : "$1"), use: dash(a.Use), applies: dash(b[""]), risk: /^none$/i.test(b.Risk ?? "") ? "" : dash(b.Risk), learned: !!rows.Gain, summary: flat(own(rows.Sum ?? { items: [] })), text: [mark.length || /△/u.test(l.text) ? "It can be used during Combat Preparation." : "", paras(own(rows.Effect), margin)].filter(Boolean).join("\n"), warnings: [] });
    const gone = new Set(rest);
    for (const i of [...l.items, ...mark, ...block]) if (!gone.has(i)) used.add(i);
  });
  return out;
}

/** "Detailed Data" of magic items: Map(key(name) -> text), to be added to the entries of the equipment tables. */
function details(page, items, H, used, out) {
  const heads = linesOf(items.filter((i) => H(i) && i.s >= 11.4 && i.s < 13), 3);
  const bases = items.filter((i) => /^Base Price:?/.test(i.t)).sort(byPos);
  bases.forEach((b, n) => {
    // names that wrap start above the price and end below it
    const names = heads.filter((l) => Math.abs(l.y - b.y) < 13).sort((p, q) => p.y - q.y);
    const block = items.filter((i) => i.y > b.y - 13 && i.y < (bases[n + 1]?.y ?? Infinity) - 16 && !(names.some((l) => l.items.includes(i))) && !(Math.abs(i.y - b.y) < 4));
    if (!names.length) return;
    const { rows, rest } = labelRows(block, H, /^(Pop|Sum|Effect)/, Math.min(...names.map((l) => l.x)) - 12);
    if (!rows.Effect) return;
    const own = rows.Effect.items.filter((i) => !H(i));
    const p = innerLabels(rows.Pop?.items ?? [], H, ["App", "Category", "Item Class"]), s = innerLabels(rows.Sum?.items ?? [], H, ["Era"]);
    const margin = Math.min(...own.map((i) => i.x));
    const text = [p.App ? `Appearance: ${p.App.replace(/^\.\s*/, "")}.` : "", s.Era ? `Era: ${s.Era}.` : ""].filter(Boolean).join(" ");
    const info = { text: [paras(own, margin), text].filter(Boolean).join("\n"), page: page.num };
    for (const nm of joinLines(names.map((l) => l.text)).split("/")) out.set(key(nm), info);
    const gone = new Set(rest);
    for (const i of [...names.flatMap((l) => l.items), ...block, ...items.filter((x) => Math.abs(x.y - b.y) < 4)]) if (!gone.has(i)) used.add(i);
  });
}

const NUMBER = /^[\d,③-⑫]+$/;
/** Segments of a line; cells of dense tables are only a few points apart. */
function cellsOf(line) {
  const out = [];
  for (const i of line.items) { const p = out.at(-1); if (p && i.x - p.x2 < (NUMBER.test(i.t.trim()) && NUMBER.test(p.items.at(-1).t.trim()) || /[③-⑫]/.test(p.items.at(-1).t) ? 1.2 : 3.2)) { p.items.push(i); p.x2 = i.x + i.w; } else out.push({ x: i.x, x2: i.x + i.w, y: i.y, items: [i] }); }
  return out;
}

const TURNED = /^(?:Min STR|Accuracy|Power|Crit Value|Add'l Dmg|Max Magazine)$/;
/** The page's table cells with the text in them, smallest cell first where they overlap. */
export function cellsWith(page, items) {
  const boxes = (page.cells ?? []).map(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2, items: [] }));
  if (!boxes.length) return [];
  for (const i of items) {
    const at = (x) => boxes.filter((b) => x >= b.x1 - 0.5 && x <= b.x2 + 0.5 && i.y - 2 >= b.y1 - 1 && i.y - 2 <= b.y2 + 1).sort((a, b) => (a.x2 - a.x1) * (a.y2 - a.y1) - (b.x2 - b.x1) * (b.y2 - b.y1))[0];
    // turned headings start at the foot of their cell, with x on the baseline: the letters are to the left of it
    let b = at(i.x + Math.min(3, i.w / 2));
    if (b && b.y2 - b.y1 > 40 && TURNED.test(i.t.trim())) b = at(i.x - 2.5);
    b?.items.push(i);
  }
  return boxes;
}
export const cellText = (b) => (b ? joinLines(linesOf(b.items, 3).map((l) => l.text)) : "");

/** Column headings differ a little from book to book. */
const COLUMN = { Acc: "Accuracy", "Crit Rate": "Crit Value", Note: "Notes", "Purchase Price": "Price", Item: "Name" };
const columnName = (t) => { const k = clean(t).replace(/\.$/, ""); return COLUMN[k] ?? (/^Price \(/.test(k) ? "Price" : k); };

/** Equipment tables: every "Name" header with its rows, as { title, heading, records: [{ Name, Stance, … }], foot }. */
function tables(page, items, H) {
  const boxes = cellsWith(page, items), text = cellText;
  if (!boxes.length) return [];
  const full = boxes.filter((b) => b.items.length || b.y2 - b.y1 < 60);
  const rows = linesOf(items);
  return full.filter((b) => text(b) === "Name" || (text(b) === "Item" && full.some((c) => Math.abs(c.y1 - b.y1) < 2 && /^Price \(/.test(text(c))))).sort((a, b) => a.y1 - b.y1).flatMap((h, n, heads) => {
    const cols = full.filter((b) => Math.abs(b.y1 - h.y1) < 2 && Math.abs(b.y2 - h.y2) < 2).sort((a, b) => a.x1 - b.x1).map((b) => ({ ...b, name: columnName(text(b)) })).filter((c, k, l) => { const own = l.findIndex((q) => q.x1 === h.x1); return k >= own && l.slice(own + 1, k + 1).every((q, j) => q.x1 - l[own + j].x2 < 4); });
    if (cols.length < 2 || !cols.some((c) => c.name === "Price" || c.name === "Power")) return [];
    const tall = cols.some((c) => c.name === "3"), end = cols.at(-1).x2, next = heads.slice(n + 1).find((o) => o.x1 > h.x1 - 5 && o.x1 < end)?.y1 ?? Infinity;
    const body = [];
    let bottom = h.y2;
    for (const b of full.filter((x) => x.y1 > h.y2 - 2 && x.y2 <= next + 2 && x.x1 > h.x1 - 3 && x.x2 < end + 3).sort((a, b) => a.y1 - b.y1)) { if (b.y1 - bottom > 3) break; body.push(b); bottom = Math.max(bottom, b.y2); }
    const colOf = (b) => cols.find((c) => (b.x1 + b.x2) / 2 > c.x1 && (b.x1 + b.x2) / 2 < c.x2);
    const lead = cols.find((c) => c.name === "Stance") ?? cols.find((c) => c.name === "Price");
    const anchors = body.filter((b) => colOf(b) === lead);
    const records = [...new Map(anchors.map((a) => [Math.round(a.y1), a])).values()].map((a) => {
      const y = (a.y1 + a.y2) / 2, v = {}, own = {};
      for (const c of cols) { const b = body.filter((x) => colOf(x) === c && x.y1 < y && x.y2 > y).sort((p, q) => q.items.length - p.items.length)[0]; if (b) { v[c.name] = text(b); own[c.name] = b; } }
      return { v, name: own.Name };
    });
    for (const r of records) r.pair = records.filter((k) => k.name === r.name).length > 1;
    const head = cols.flatMap((c) => c.items), above = linesOf(items.filter((i) => i.x > h.x1 - 8 && i.x < end && i.y < h.y1 && i.y > h.y1 - 40 && !head.includes(i))), title = above.at(-1);
    const after = [];
    for (const r of end - h.x1 < page.width * 0.55 ? linesOf(items.filter((i) => i.x > h.x1 - 8 && i.x < end + 8)) : rows) if (r.y > bottom && r.y < next) { if (H(r.items[0]) || r.y - (after.at(-1)?.y ?? bottom) > (after.length ? 13 : 22) || !after.length && !/^※/.test(r.text)) break; after.push(r); }
    const over = linesOf(items.filter((i) => H(i) && i.y < h.y1 && i.x < end && i.x + i.w > h.x1)).at(-1);
    return [{ title: title?.text ?? "", heading: over?.text ?? linesOf(items.filter((i) => H(i) && i.y < h.y1)).at(-1)?.text ?? "", tall, cols, x: h.x1, x2: end, y: h.y1, y2: bottom, records, foot: after.map((r) => r.text).join(" "), items: [...(title && title.text.length < 45 ? title.items : []), ...head, ...body.flatMap((b) => b.items), ...after.flatMap((r) => r.items)] }];
  });
}

/** Footnotes "※1: text ※2: text" as { 1: text, 2: text, "": text }. */
function footnotes(t) {
  const out = {};
  for (const m of clean(t).matchAll(/※\s*(\d*)\s*(?::|(?=Details))\s*([^※]+)/g)) out[m[1]] = m[2].trim();
  return out;
}
const USAGE = { "1H": "1H", "1H†": "1HB", "1H*": "1HT", "1HW": "1HN", "1H#": "1H#", "2H": "2H", "2H*": "2HT", "2H#": "2H#", "2Hs": "S2H", "2Hp": "P2H" };
const usageOf = (t) => { const k = clean(t).replace(/\s/g, "").replace(/ᵴ|ᶳ|ˢ/u, "s").replace(/ᵱ|ᵖ/u, "p"); return USAGE[k] ?? (/^2H/.test(k) ? "2H" : "1H"); };
const refsOf = (t, notes) => [...clean(t).matchAll(/※\s*(\d*)/g)].map((m) => notes[m[1]]).filter(Boolean);
const bare = (t) => clean(t).replace(/,?\s*※\s*\d*\s*,?/g, " ").replace(/\s+/g, " ").trim();
const dashed = (t) => (/^[-–]$/.test(clean(t)) ? "" : clean(t));
const rangeIn = (t) => clean(t).match(/\d+\s*\(\d+\s*m\)/)?.[0].replace(/\s+\(/, "(") ?? "";

function weaponRows(page, t, rank, cat) {
  const notes = footnotes(t.foot), out = [];
  for (const r of t.records) {
    const v = r.v;
    if (!v.Name || !v.Stance) continue;
    const name = bare(v.Name), table = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((d) => v[d]);
    const whole = table.every((x) => /^\d+$/.test(x ?? "")) ? table.map(Number) : null;
    const said = [...refsOf(v.Name, notes), ...(notes[""] ? [notes[""]] : [])];
    const range = rangeIn(v.Range ?? "") || said.map(rangeIn).find(Boolean) || "";
    const text = said.filter((s) => !/^Details p|range/i.test(s)).map((s) => (/[.!]$/.test(s) ? s : `${s}.`)).join(" ");
    const hold = (s) => (/ᵴ/u.test(s) ? "2H slash" : /ᵱ/u.test(s) ? "2H pierce" : /^1HR/.test(clean(s)) ? "1H riding" : clean(s).slice(0, 2)), same = t.records.some((k) => k !== r && k.name === r.name && hold(k.v.Stance ?? "") === hold(v.Stance));
    const grip = r.pair ? ` (${hold(v.Stance)}${same && v.Power ? `, Power ${v.Power}` : ""})` : "";
    const mag = Object.entries(v).find(([k]) => /Magazine/.test(k))?.[1];
    out.push({ kind: "weapon", name: name + grip, page: page.num, ...cat, usage: usageOf(v.Stance), rank, minStr: num(Object.entries(v).find(([k]) => /Min/.test(k))?.[1] ?? 0), accuracy: num(v.Accuracy ?? 0), damage: num(Object.entries(v).find(([k]) => /Add'l/.test(k))?.[1] ?? 0), power: whole ? num(v.Power) : null, powerTable: whole, crit: num(Object.entries(v).find(([k]) => /Crit/.test(k))?.[1] ?? 10) || 10, range, price: int(v.Price ?? 0), text: [text, mag ? `Max Magazine: ${mag}. The power comes from the magitech spell on the bullet.` : ""].filter(Boolean).join(" "), warnings: whole || mag ? [] : ["The Power Table of this weapon could not be read."] });
  }
  return out;
}

/**
 * Rows that go on at the top of the next column or page without their heading row: as many cells side by side as the table
 * before them has columns. They are read as rows of that table.
 */
function continued(page, items, found, last) {
  const near = (a, b) => Math.abs(a - b) < 2, boxes = cellsWith(page, items).filter((b) => b.y2 - b.y1 < 80);
  const taken = (b) => found.some((t) => b.x1 > t.x - 3 && b.x2 < t.x2 + 3 && b.y1 > t.y - 2 && b.y2 < t.y2 + 2), free = boxes.filter((b) => !taken(b)), out = [];
  const rows = [];
  for (const b of free.sort((p, q) => (near(p.y1, q.y1) ? p.x1 - q.x1 : p.y1 - q.y1))) { const r = rows.find((q) => near(q[0].y1, b.y1) && near(q[0].y2, b.y2) && b.x1 - q.at(-1).x2 > -1 && b.x1 - q.at(-1).x2 < 4); if (r) r.push(b); else rows.push([b]); }
  const blocks = [];
  for (const r of rows) { const k = blocks.find((q) => near(q.x, r[0].x1) && r[0].y1 - q.y2 < 3 && q.rows[0].length === r.length); if (k) { k.rows.push(r); k.y2 = r[0].y2; } else blocks.push({ x: r[0].x1, y: r[0].y1, y2: r[0].y2, rows: [r] }); }
  for (const k of blocks) {
    const before = [...found].filter((t) => t.x2 < k.x + 3).sort((a, b) => a.y2 - b.y2).at(-1) ?? last;
    if (!before || before.tall || before.cols.length !== k.rows[0].length || !k.rows[0].some((c) => c.items.length)) continue;
    if (linesOf(items.filter((i) => i.x > k.x - 6 && i.x < k.rows[0].at(-1).x2 && i.y < k.y && i.y > k.y - 14)).length) continue;
    out.push({ ...before, foot: "", y: k.y, y2: k.y2, x: k.x, x2: k.rows[0].at(-1).x2, records: k.rows.map((r) => ({ v: Object.fromEntries(before.cols.map((c, i) => [c.name, cellText(r[i])])), name: r[0] })), items: k.rows.flatMap((r) => r.flatMap((c) => c.items)) });
  }
  return out;
}

const PARTS = /^accessory:\s*(.+)$/i;
function equipment(page, items, H, used, state) {
  const out = [], found = tables(page, items, H), all = [...found, ...continued(page, items, found, state.table)];
  state.table = all.sort((a, b) => a.x - b.x || a.y - b.y).at(-1) ?? null;
  for (const t of all) {
    const m = clean(t.title).match(/^(SS|[SAB])\s*-\s*Rank (.+)$/i), what = clean(m?.[2] ?? t.title), rank = m?.[1].toUpperCase() ?? "B";
    const made = [];
    const part = clean(t.title).match(PARTS)?.[1] ?? clean(t.heading).match(PARTS)?.[1] ?? (/^accessory$/i.test(what) ? "Other" : undefined), mount = /^mount/i.test(what) ? what : /^mount/i.test(clean(t.heading)) ? clean(t.heading) : "", notes = footnotes(t.foot);
    const say = (v) => { const refs = refsOf(`${v.Name} ${v.Notes ?? ""}`, notes).filter((s) => !/^Details p/i.test(s)); return [bare(v.Notes ?? "").replace(/\s*\(Details p\. \d+\)\.?/i, "").replace(/\s*Details p\. \d+\.?/i, ""), ...refs].filter(Boolean).map((s) => (/[.!)]$/.test(s) ? s : `${s}.`)).join(" "); };
    if (t.tall && t.records.length && !("Price" in t.records[0].v) && /shield/i.test(t.heading + t.title)) made.push(...weaponRows(page, t, "A", { category: "", weaponType: "blow" }).map((w) => ({ ...w, name: `${w.name} (as a weapon)` })));
    else if (m && /armor|shield/i.test(what)) {
      for (const { v } of t.records) if (v.Name) made.push({ kind: "armor", name: bare(v.Name), page: page.num, category: /shield/i.test(what) ? "shield" : /non/i.test(what) ? "nonmetalarmor" : "metalarmor", rank, minStr: num(v["Min STR"] ?? 0), defense: num(v.Defense ?? 0), evasion: num(v.Evasion ?? 0), magicDefense: 0, price: int(v.Price ?? 0), text: say(v), warnings: [] });
    } else if (m) made.push(...weaponRows(page, t, rank, /wrestl/i.test(what) ? { category: "grapple", weaponType: "blow" } : weaponCategory(what)));
    else for (const { v } of t.records) {
      if (!v.Name || !v.Price) continue;
      const name = bare(v.Name), base = { name, page: page.num, price: int(v.Price), text: say(v), warnings: [] };
      if (/\+|–|-|per|or/.test(v.Price) && !/^[\d,]+$/.test(v.Price)) base.text = [base.text, `Price: ${v.Price}.`].filter(Boolean).join(" ");
      if (part) { made.push({ kind: "accessory", ...base, part }); continue; }
      const table = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((d) => v[d]), whole = t.tall && table.every((x) => /^\d+$/.test(x ?? "")) ? table.map(Number) : null;
      const itemType = /herb/i.test(t.title) ? "herb" : /potion/i.test(t.title + t.heading) ? "potion" : "";
      if (dashed(v.Stance)) base.text = [base.text, `Stance: ${dashed(v.Stance)}.`].filter(Boolean).join(" ");
      if (dashed(v.Weapon)) base.text = [base.text, `For: ${dashed(v.Weapon)}.`].filter(Boolean).join(" ");
      made.push({ kind: "gear", ...base, itemType, power: whole ? num(v.Power) : null, powerTable: whole, restores: whole ? (/\bMP\b/.test(base.text) ? "mp" : "hp") : "", useTime: itemType === "herb" ? "10 minutes" : itemType === "potion" ? "Major Action" : "", special: "", ...(itemType ? {} : { subfolder: [clean(t.title).length < 40 && !/[.]/.test(t.title) ? clean(t.title) : clean(t.heading)].map((x) => x.replace(/(?: Price)? List$/, "")) }) });
    }
    if (made.length) { out.push(...made); for (const i of t.items) used.add(i); }
  }
  return out;
}

const ACT = [[/^⏩\s*△|△/u, "prep"], [/^►/u, "main"], [/^🗨/u, "decla"], [/^⏩/u, "aux"], [/^[◯○]/u, "constant"]];
const MARK = /^(?:[►🗨⏩△◯○]\s*)+/u;
/** Unique skills in one or two columns: a marked line is a name, the lines below it are its text. */
function skillsOf(items, split, cells = []) {
  const out = [];
  let sect = "";
  const two = items.some((i) => Math.abs(i.x - split) < 4 && (MARK.test(i.t) || /^●/.test(i.t)));
  const cols = cells.length ? cells : two ? [items.filter((i) => i.x < split - 2), items.filter((i) => i.x >= split - 2)] : [items];
  for (const col of cols) {
    if (!col.length) continue;
    const m = Math.min(...col.map((i) => i.x));
    let title = false;
    for (const r of linesOf(col, 3)) {
      if (/^●/.test(r.text)) { sect = r.text.replace(/^●\s*/, ""); continue; }
      if (MARK.test(r.text)) { const kind = ACT.find(([re]) => re.test(r.text))?.[1] ?? "constant"; out.push({ name: r.text.replace(MARK, "").trim(), kind, sect, body: [] }); title = true; continue; }
      const a = out.at(-1);
      if (!a) { if (!/^none\.?$/i.test(r.text)) out.push({ name: r.text, kind: "constant", sect, body: [] }); continue; }
      if (title && r.x - m < 3 && /(?:Magic|Power|Level|,|\/|-)$/.test(a.name)) { a.name = joinLines([a.name, r.text]); continue; }
      title = false;
      if (!a.body.length || r.x - m > 3) a.body.push([r.text]); else a.body.at(-1).push(r.text);
    }
  }
  return out.map((a) => ({ name: a.name, kind: a.kind, text: [a.sect && !/^all sections?$/i.test(a.sect) ? `${a.sect} section only.` : "", ...a.body.map(joinLines)].filter(Boolean).join("\n") || a.name }));
}

function monsters(page, items, H, state, used) {
  const boxes = cellsWith(page, items), near = (a, b, d) => Math.abs(a - b) < d;
  const out = [], heads = linesOf(items.filter((i) => H(i) && i.s >= 11.4 && i.s < 13), 3).filter((l) => /^\d+ \S/.test(l.text) && l.items[0].x < page.width * 0.2);
  heads.forEach((l, n) => {
    const block = items.filter((i) => i.y > l.y + 6 && i.y < (heads[n + 1]?.y ?? Infinity) - 8 && !(H(i) && i.s > 13));
    const rows = linesOf(block, 3), warnings = [], foot = heads[n + 1]?.y ?? Infinity;
    const at = rows.findIndex((r) => /^Fight\. Style/.test(r.text));
    if (at < 0) return;
    const L = rows[at].x - 5;
    const label = "Intelligence|Perception|Disposition|Soulscars|Language|Habitat|Rep/Weak|Weak Point|Initiative|Movement Speed|Fortitude|Willpower";
    const f = {};
    const parts0 = joinLines(rows.slice(0, at).map((r) => r.text)).split(new RegExp(`(${label})\\s*:`));
    for (let k = 1; k < parts0.length; k += 2) f[parts0[k]] = clean(parts0[k + 1]);
    const cols = cellsOf({ items: rows[at].items }).map((c) => ({ x: (c.x + c.x2) / 2 }));
    const parts = [];
    let k = at + 1, main = "";
    for (; k < rows.length; k++) {
      const t = rows[k].text;
      if (/^Unique Skills/.test(t)) break;
      const mm = t.match(/Main Section:\s*(.+)$/);
      if (mm) { main = mm[1]; continue; }
      const m = t.match(/^(.*?)\s*(-?\d+\s*\(\d+\)|-)\s+(2d(?:\s*[+-]\s*\d+)?|-)\s+(-?\d+\s*\(\d+\)|-)\s+(\d+|-)\s+(\d+|-)\s+(\d+|-)$/);
      if (m) parts.push({ name: m[1], hit: modFixed(m[2]).mod, damage: int(m[3].replace(/^2d/, "").replace(/\s/g, "") || 0), damageText: m[3], dodge: modFixed(m[4]).mod, defense: int(m[5]), hp: int(m[6]), mp: int(m[7]) });
      else if (!/^Sections:/.test(t)) warnings.push(`This line of the attack table could not be read: ${t}`);
    }
    if (!parts.length) warnings.push("The attack table could not be read.");
    if (main && parts.length > 1) { const w = key(main).replace(/ only$/, ""), p = parts.findIndex((x) => key(x.name).includes(w)); if (p > 0) parts.unshift(...parts.splice(p, 1)); }
    const lootAt = rows.findIndex((r, j) => j > k && /^Loot$/.test(r.text));
    const ySkill = rows[k]?.y ?? rows[at].y, yLoot = rows[lootAt]?.y ?? Infinity;
    const bar = boxes.find((b) => near(b.y2, ySkill, 5) && /^Unique Skills$/.test(cellText(b)));
    const sides = bar ? boxes.filter((b) => b.items.length && b.y1 > bar.y2 - 2 && b.y2 < Math.min(yLoot, foot)).sort((a, b) => Math.abs(a.y1 - b.y1) > 3 ? a.y1 - b.y1 : a.x1 - b.x1).map((b) => b.items) : [];
    const abilities = skillsOf(block.filter((i) => i.y > ySkill + 3 && i.y < yLoot - 3), L + 150, sides);
    // loot: "2 - 7 | item | 8+ | item"; the description starts at the margin again
    const loot = [];
    let story = Infinity;
    const isDrop = (t) => /^(?:always|auto|\d{1,2}(?:[-–~]\d{1,2}|\+)?)$/i.test(t.replace(/\s/g, ""));
    const drops = boxes.find((b) => near(b.y2, yLoot, 5) && /^Loot$/.test(cellText(b)));
    if (drops) {
      const under = boxes.filter((b) => b.y1 > drops.y2 - 2 && b.y2 < foot).sort((a, b) => (Math.abs(a.y1 - b.y1) > 3 ? a.y1 - b.y1 : a.x1 - b.x1));
      let bottom = drops.y2;
      under.forEach((b, j) => { if (b.y1 - bottom > 3) return; bottom = Math.max(bottom, b.y2); const roll = cellText(b).replace(/\s/g, ""); if (isDrop(roll) && under[j + 1]) loot.push({ roll: /always|auto/i.test(roll) ? "Auto" : roll, text: cellText(under[j + 1]) }); });
      story = bottom + 2;
      loot.sort((x, y) => (x.roll === "Auto" ? -1 : parseInt(x.roll, 10)) - (y.roll === "Auto" ? -1 : parseInt(y.roll, 10)));
    } else if (lootAt >= 0) {
      const low = rows.slice(lootAt + 1);
      const isRoll = (t) => /^(?:always|auto|\d{1,2}(?:\s*[-–~]\s*\d{1,2}|\+)?|none)$/i.test(t);
      const st = low.find((r) => r.x < L + 14 && !isRoll(join(r.items.filter((i) => i.x < L + 30))) && !isRoll(join(r.items.filter((i) => i.x < L + 24))));
      story = st?.y ?? Infinity;
      const cells = low.filter((r) => r.y < story - 1).flatMap((r) => r.items);
      for (const [a, b, c] of [[L - 5, L + 31, L + 145], [L + 145, L + 178, L + 400]]) {
        const rolls = linesOf(cells.filter((i) => i.x >= a && i.x < b), 3), txt = linesOf(cells.filter((i) => i.x >= b && i.x < c), 3);
        const mine = rolls.map((r) => ({ y: r.y, roll: r.text.replace(/\s/g, ""), text: [] }));
        for (const r of txt) [...mine].sort((p, q) => Math.abs(p.y - r.y) - Math.abs(q.y - r.y))[0]?.text.push(r.text);
        loot.push(...mine.map((r) => ({ roll: /always|auto/i.test(r.roll) ? "Auto" : r.roll, text: joinLines(r.text) })));
      }
    }
    const lore = block.filter((i) => i.y >= story - 1), rw = (f["Rep/Weak"] ?? "").split("/");
    const name = l.text.replace(/^\d+\s*/, "");
    const familiar = /^familiar\b/i.test(name);
    out.push({
      kind: "monster", name, page: page.num, level: int(l.text), classType: familiar ? "MagicCreature" : monsterClass(state.monsters), intelligence: f.Intelligence ?? (familiar ? "None" : ""), perception: f.Perception ?? (familiar ? "Shared with its master" : ""), disposition: f.Disposition ?? (familiar ? "Follows orders" : ""),
      soulscars: int(f.Soulscars), language: f.Language ?? "", habitat: f.Habitat ?? "", obscurity: int(rw[0]), vulnerability: int(rw[1]), weakness: /^none$/i.test(f["Weak Point"] ?? "") ? "" : f["Weak Point"] ?? "", initiative: int(f.Initiative), move: f["Movement Speed"] ?? "",
      fortitude: modFixed(f.Fortitude ?? "0").mod, willpower: modFixed(f.Willpower ?? "0").mod, parts, abilities, loot: loot.filter((x) => x.text), extra: null, text: lore.length ? paras(lore, Math.min(...lore.map((i) => i.x))) : "", warnings,
    });
    for (const i of [...l.items, ...block]) used.add(i);
  });
  return out;
}

const PLURAL = { elves: "elf", dwarves: "dwarf", lykans: "lykant" };
/** An ancestry page: its abilities and starting languages. */
function race(page, items, H) {
  const rows = linesOf(items), at = rows.findIndex((r) => /^Racial Abilities$/.test(r.text)), lang = rows.findIndex((r) => /^Starting Languages:/.test(r.text));
  if (at < 0 || lang < 0) return [];
  const name = rows.find((r) => H(r.items[0]))?.text;
  if (!name) return [];
  const end = rows.findIndex((r) => new RegExp(`^${name} Background`).test(r.text));
  const m = Math.min(...rows.slice(lang, end > 0 ? end : undefined).map((r) => r.x)), out = [];
  for (const r of rows.slice(at + 1, end > 0 ? end : undefined)) {
    const h = r.text.match(/^\[(.+?)\]\s*:\s*(.*)$/);
    if (h) out.push({ name: h[1], body: [[h[2]]] });
    else if (out.length) { if (r.x - m > 4.5) out.at(-1).body.push([r.text]); else out.at(-1).body.at(-1).push(r.text); }
  }
  const base = { race: name, page: page.num, warnings: [] };
  const list = out.map((a) => ({ kind: "raceability", name: a.name, ...base, text: a.body.map(joinLines).join("\n") }));
  const say = joinLines(rows.slice(lang, at).map((r) => r.text)).match(/^Starting Languages:\s*\S+ can (.+?)\.\s*(?:Restricted|$)/)?.[1] ?? "";
  for (const part of say.split(/,? and can /)) {
    const p = part.match(/^((?:(?:speak|read|write)[, ]*(?:and )?)+)\s*(.+)$/);
    if (p) for (const n of p[2].split(/,| and /).map((x) => clean(x).replace(/^an? /, "").replace(/^Elvish$/, "Elven"))) if (n) list.push({ kind: "language", name: n, ...base, talk: /speak/.test(p[1]), read: /read/.test(p[1]), text: "" });
  }
  return list;
}

/** "Druid | Wizard-type Major Class" with its text in two columns, up to the next heading across the page. */
function classInColumns(page, items) {
  const parts = columns(page, items), re = /^(\p{Lu}\p{L}+)(?: Class)?\s+(Warrior|Wizard|Other)-type (Major|Minor) Class$/iu;
  const at = parts.findIndex((p) => linesOf(p).some((r) => re.test(r.text)));
  if (at < 0) return null;
  const rows = linesOf(parts[at]), k = rows.findIndex((r) => re.test(r.text)), m = rows[k].text.match(re), info = classInfo(m[1]);
  // the next heading across the page is a picture and leaves a gap in the text
  const end = rows.find((r, n) => n > k + 1 && r.y - rows[n - 1].y > 24)?.y - 14 || Infinity;
  const text = [parts[at].filter((i) => i.y > rows[k].y + 3), parts[at + 1] ?? []].map((p) => p.filter((i) => i.y < end)).filter((p) => p.length).map((p) => paras(p)).join("\n");
  return { kind: "class", name: info?.name ?? m[1], printed: m[1], expTable: /major/i.test(m[3]) ? "A" : "B", classType: info?.type ?? { warrior: "fighterskill", wizard: "magicuserskill" }[m[2].toLowerCase()] ?? "otherskill", page: page.num, body: [[text]], warnings: [] };
}

function classList(page, items) {
  const rows = linesOf(items), out = [], m = Math.min(...rows.map((r) => r.x));
  let cur = null, size = 0;
  for (const r of rows) {
    const h = r.text.match(/^(\p{Lu}\p{L}+)\s+(Major|Minor) Class$/u);
    if (h) { const info = classInfo(h[1]); cur = { kind: "class", name: info?.name ?? h[1], printed: h[1], expTable: h[2] === "Major" ? "A" : "B", classType: info?.type ?? "otherskill", page: page.num, body: [], warnings: [] }; out.push(cur); size = r.y; continue; }
    if (!cur || r.items[0].s > 10.6) { cur = null; continue; }
    if (!cur.body.length || r.x - m > 4.5) cur.body.push([r.text]); else cur.body.at(-1).push(r.text);
  }
  // text at the top of a page that belongs to the last class of the page before
  const lead = [];
  for (const r of rows) { if (r.items[0].s > 10.6 || r.x - m > 4.5) break; lead.push(r.text); }
  return { list: out, lead: joinLines(lead), size };
}

function skillChecks(page, items, H, state) {
  const out = [], rows = linesOf(items), m = Math.min(...rows.map((r) => r.x));
  let cur = null;
  rows.forEach((r, n) => {
    if (H(r.items[0])) { const g = r.text.match(/^(\p{L}+)-based Skill Checks$/u); if (g) state.group = g[1]; else if (/^Adventurer Checks$/.test(r.text)) state.group = "Adventurer"; cur = state.check = null; return; }
    const next = rows[n + 1]?.text ?? "";
    if (/^Standard Value:/.test(next)) { cur = state.check = { kind: "check", name: r.text.replace(/ Check$/, ""), page: page.num, group: state.group, classes: [], ability: "", note: "", rows: [] }; out.push(cur); return; }
    cur ??= n < 8 ? state.check : null;
    if (!cur) return;
    if (/^Modifiers when|^GM Guide/.test(r.text)) { cur = state.check = null; return; }
    if (/^(Standard Value|Time Required|Description):/.test(r.text) || !cur.rows.length || r.x - m > 4.5) cur.rows.push([r.text]); else cur.rows.at(-1).push(r.text);
  });
  return out;
}
function finishCheck(c) {
  const { rows, ...e } = c, all = rows.map(joinLines);
  const val = all.find((t) => /^Standard Value:/.test(t))?.replace(/^Standard Value:\s*/, "") ?? "", time = all.find((t) => /^Time Required:/.test(t))?.replace(/^Time Required:\s*/, "");
  const inner = val.match(/\((.+)\)/)?.[1] ?? val, who = inner.split("+")[0];
  e.ability = abilityOf(inner.split("+")[1] ?? "");
  e.classes = /Adventurer|Warrior-type|Wizard-type/i.test(who) ? [] : who.replace(/(?:Class )?Level.*$/i, "").split(/,|\bor\b/).map(clean).filter((x) => classInfo(x));
  if (/Warrior-type/i.test(who)) e.classes = ["Fighter", "Grappler", "Fencer", "Marksman"];
  if (/Wizard-type/i.test(who)) e.classes = ["Sorcerer", "Conjurer", "Priest", "Artificer"];
  e.text = [...all.filter((t) => !/^(Standard Value|Time Required):/.test(t)).map((t) => t.replace(/^Description:\s*/, "")), `Standard value: ${val}.`, time ? `Time required: ${time}.` : ""].filter(Boolean).join("\n");
  e.warnings = e.ability ? [] : ["The ability score was not found."];
  return e;
}

/** Dice tables: a "2d" column, then rows that start with a result such as "5", "2–4" or "3–6" (two dice read in turn). */
export function diceTables(page, items, H) {
  const rows = linesOf(items), out = [], boxes = cellsWith(page, items);
  const near = (a, b) => Math.abs(a - b) < 2, twoColumns = columns(page, items).length > 1;
  rows.forEach((r, n) => {
    const heads = cellsOf(r).map((c) => ({ x: c.x, x2: c.x2, t: join(c.items) }));
    if (!/^[12]d$/i.test(heads[0]?.t ?? "")) return;
    const starts = heads.filter((h) => /^[12]d$/i.test(h.t));
    starts.forEach((s, k) => {
      const beside = !twoColumns || starts.length > 1 ? [0, Infinity] : s.x > page.width * 0.5 ? [page.width * 0.5, Infinity] : [0, page.width * 0.5];
      const title = (rows[n - 1]?.items.some((i) => i.x < beside[0] || i.x > beside[1]) ? linesOf(items.filter((i) => i.x >= beside[0] && i.x <= beside[1] && i.y < r.y - 3)).at(-1)?.text : rows[n - 1]?.text) ?? "";
      const box = boxes.find((b) => b.items.some((i) => r.items.includes(i) && Math.abs(i.x - s.x) < 1));
      const cols = box ? boxes.filter((b) => near(b.y1, box.y1) && near(b.y2, box.y2) && b.x1 >= box.x1 && !(starts[k + 1] && b.x2 > starts[k + 1].x)).sort((a, b) => a.x1 - b.x1).filter((c, j, l) => l.slice(1, j + 1).every((q, m) => q.x1 - l[m].x2 < 24)) : [];
      if (cols.length > 1) {
        const results = [];
        let bottom = box.y2;
        for (const m of boxes.filter((b) => near(b.x1, box.x1) && b.y1 > box.y2 - 2).sort((a, b) => a.y1 - b.y1)) {
          const t = cellText(m).replace(/\s/g, "");
          if (m.y1 - bottom > 3 || !/^\d{1,2}(?:[–-]\d{1,2})?$/.test(t)) break;
          bottom = m.y2;
          const y = (m.y1 + m.y2) / 2, said = cols.slice(1).map((c) => ({ label: cellText(c), text: cellText(boxes.filter((b) => b.y1 < y && b.y2 > y && (b.x1 + b.x2) / 2 > c.x1 && (b.x1 + b.x2) / 2 < c.x2).sort((p, q) => q.items.length - p.items.length)[0]) })).filter((c) => c.text);
          results.push({ t, text: cols.length > 2 ? said.map((c) => (c.label ? `${c.label}: ${c.text}` : c.text)).join("; ") : said[0]?.text ?? "" });
        }
        if (results.length > 2) { out.push({ title, y: r.y, results }); return; }
      }
      const x1 = s.x - 14, x2 = starts[k + 1] ? starts[k + 1].x - 14 : Infinity;
      const labels = heads.filter((h) => h.x > s.x && h.x < x2);
      const wide = (labels[0]?.x ?? 0) - s.x2;
      const lines = [];
      for (const q of rows.slice(n + 1)) { if (H(q.items[0]) || /^[12]d$/i.test(q.items[0].t.trim())) break; const it = q.items.filter((i) => i.x >= x1 && i.x < x2); if (it.length) lines.push({ y: q.y, items: it }); if (lines.length > 1 && it.length && q.y - lines.at(-2).y > 22) { lines.pop(); break; } }
      const marks = [], text = [];
      for (const q of lines) {
        const c = q.items.filter((i) => (i.x + i.w / 2) < s.x2 + Math.max(12, Math.min(24, wide / 2)) && /^[\d\s–-]+$/.test(clean(i.t)));
        const t = clean(join(c)).replace(/\s/g, "");
        if (/^\d{1,2}(?:[–-]\d{1,2})?$/.test(t)) marks.push({ y: q.y, t }); 
        const rest = q.items.filter((i) => !c.includes(i));
        if (rest.length) text.push({ y: q.y, cells: cellsOf({ items: rest }).map((z) => join(z.items)) });
      }
      if (marks.length < 3) return;
      const res = marks.map((q) => ({ ...q, body: [] }));
      for (const q of text) { const best = [...res].sort((a, b) => Math.abs(a.y - q.y) - Math.abs(b.y - q.y))[0]; if (Math.abs(best.y - q.y) < 13) best.body.push(q.cells.join(labels.length > 1 ? "; " : " ")); }
      out.push({ title, y: r.y, results: res.map((q) => ({ t: q.t, text: joinLines(q.body) })) });
    });
  });
  // two halves of one table, or one table split over columns
  const joined = [];
  for (const t of out) { const p = joined.at(-1); if (p && p.title === t.title) p.results.push(...t.results); else joined.push(t); }
  return joined.map((t) => {
    const pairs = t.results.map((r) => r.t.split(/[–-]/).map(Number)), d66 = t.results.length === 36;
    if (d66) return { kind: "table", name: t.title, page: page.num, formula: "1d6 * 10 + 1d6", results: t.results.map((r, i) => ({ range: [pairs[i][0] * 10 + pairs[i][1], pairs[i][0] * 10 + pairs[i][1]], text: r.text })), text: "", warnings: [] };
    const rs = t.results.map((r, i) => ({ range: [pairs[i][0], pairs[i][1] ?? pairs[i][0]], text: r.text })).sort((a, b) => a.range[0] - b.range[0]);
    const whole = (a, b) => rs[0].range[0] === a && rs.at(-1).range[1] === b && rs.every((r, i) => !i || r.range[0] === rs[i - 1].range[1] + 1);
    const formula = whole(2, 12) ? "2d6" : whole(1, 6) ? "1d6" : "";
    return formula && rs.every((r) => r.text) && t.title && t.title.length < 70 ? { kind: "table", name: t.title, page: page.num, formula, results: rs, text: "", warnings: [] } : null;
  }).filter(Boolean);
}

/** Ready-made characters. The sheet pages are pictures, so their values come from rulebook-data.js. */
function samples(pages, H) {
  const out = [];
  for (const p of pages) {
    const it = contentOf(p);
    if (!it.length || it.length > 6 || !it.every(H)) continue;
    const s = SAMPLES[key(join(linesOf(it)[0].items))];
    const next = pages.find((q) => q.num === p.num + 1), rows = next ? linesOf(contentOf(next)) : [];
    if (!s || !/^Character Description/.test(rows[0]?.text ?? "")) continue;
    const { inventory = [], ...rest } = structuredClone(s);
    out.push({ kind: "character", page: p.num, ...rest, inventory: [{ name: "Adventurer Set", qty: 1 }, ...inventory.map((x) => (typeof x === "string" ? { name: x, qty: 1 } : x))], text: paras(rows.slice(1).filter((r) => r.y < next.height * 0.9).flatMap((r) => r.items)), learnsSpells: true, art: { page: p.num, portrait: true }, warnings: ["The character sheet is a picture in this book. The values come from the module's own transcription of it."] });
  }
  return out;
}

/** The entry kind an item box stands for when no equipment table lists the item. */
function fromBox(b, name, price) {
  const c = clean(b.category), rank = c.match(/\b(SS|[SAB])\b(?:\s*[-–].*)?$/)?.[1] ?? "B", base = { name, page: b.page, price: int(price), text: [`${b.summary}`.replace(/([^.!])$/, "$1."), b.text, /^[\d,]+$/.test(price) ? "" : `Price: ${price}.`].filter(Boolean).join("\n"), warnings: [] };
  if (/accessor/i.test(c)) return { kind: "accessory", ...base, part: c.replace(/^accessor(?:y|ies):?\s*/i, "") };
  return { kind: "gear", ...base, itemType: /^potion/i.test(c) ? "potion" : "", power: null, powerTable: null, restores: "", useTime: "", special: "", subfolder: [c.replace(/\s*(?:SS|[SAB])$/, "") || "Other"], rank: undefined };
}

/** Parse all pages. Returns { entries, used, heading } where `used` holds the text items that became entries. */
export function parseRulebook(printed) {
  const font = headingFont(printed), pages = withBookmarks(withoutRunningHeads(printed), font), H = (i) => fontFamily(i.f) === font;
  const out = [], used = new Set(), state = { school: "", god: "", monsters: "", group: "", check: null, table: null, pair: null }, info = new Map(), checks = [], boxes = [], notes = new Map();
  let lastClass = null;
  out.push(...bestiary(pages, H, used, MISPRINTS[pages.length]));
  for (const page of pages) {
    let items = contentOf(page).filter((i) => !used.has(i));
    if (!items.length) continue;
    try {
      const big = linesOf(items.filter((i) => H(i) && i.s >= 13), 3).map((l) => l.text);
      for (const t of big) {
        if (/magic(?: \w+)? data$|magitech data$/i.test(t) && schoolOf(t)) { state.school = schoolOf(t); state.god = ""; }
        if (/^summoning arts data$/i.test(t)) state.school = "daemon";
        if (/^fairies$/i.test(t)) state.school = "fairy";
        if (page.num > 1 && /^(Barbarous|Animals?|Plants?|Undead|Constructs?|Magitech|Mythical Beasts?|Daemons?|Humanoids?|Fair(?:y|ies))$/i.test(t)) state.monsters = t;
      }
      // spells in two columns are read cell by cell
      const costs = items.filter((i) => H(i) && i.t.trim() === "Cost" && i.s < 10.5), half = page.width / 2, twoColumns = costs.some((i) => i.x < half) || costs.length && items.some((i) => H(i) && /^Tar\b/.test(i.t.trim()) && i.x > half - 6);
      if (twoColumns) { out.push(...spellBoxes(page, items, H, state, used, spellLevel)); items = items.filter((i) => !used.has(i)); }
      else out.push(...spells(page, items, H, state, used));
      const charts = actionCharts(page, items, H, used);
      if (charts.length) { out.push(...charts); items = items.filter((i) => !used.has(i)); }
      out.push(...feats(page, items, H, used));
      details(page, items, H, used, info);
      const inBoxes = itemBoxes(page, items, H);
      for (const b of inBoxes) { boxes.push(b); for (const i of b.items) used.add(i); }
      out.push(...equipment(page, items, H, used, state));
      out.push(...monsters(page, items, H, state, used));
      const near = out.filter((e) => ["weapon", "armor"].includes(e.kind) && page.num - e.page < 2);
      if (near.length && !inBoxes.length) for (const [e, t] of captions(page, items, near, used)) notes.set(e, t);
      if (!inBoxes.length) out.push(...mounts(page, items, H, state, used));
      out.push(...pairTables(page, items, used, state));
      out.push(...race(page, items, H));
      // a class described over two columns, under "Druid ... Wizard-type Major Class"
      const wide = classInColumns(page, items);
      if (wide) out.push(wide);
      const cl = classList(page, items);
      if (lastClass && page.num === lastClass.page + 1 && cl.lead) lastClass.body.at(-1)?.push(cl.lead);
      lastClass = cl.list.at(-1) ?? null;
      out.push(...cl.list);
      checks.push(...skillChecks(page, items, H, state));
      out.push(...diceTables(page, items.filter((i) => !used.has(i)), H));
    } catch (err) { console.warn(`Sword World Importer | page ${page.num}`, err); }
  }
  for (const [e, t] of notes) e.text = [t, e.text].filter(Boolean).join("\n");
  for (const c of checks) { const e = finishCheck(c); if (e.ability) out.push(e); }
  for (const e of out) if (e.kind === "class") { e.text = e.body.map(joinLines).join("\n"); delete e.body; }
  // the detailed text of magic items belongs to the short rows of the equipment tables
  for (const e of out) if (["gear", "accessory", "weapon", "armor"].includes(e.kind)) {
    const d = info.get(key(e.name)) ?? info.get(key(e.name.replace(/\s*\([^)]*\)$/, "")));
    if (d) e.text = [e.text, d.text].filter(Boolean).join("\n");
  }
  const listed = new Map();
  for (const e of out) if (["gear", "accessory", "weapon", "armor"].includes(e.kind)) for (const k of [e.name, e.name.replace(/\s*\([^)]*\)$/, ""), ...e.name.split("/")]) { const n = key(k); if (!listed.has(n)) listed.set(n, []); listed.get(n).push(e); }
  for (const b of boxes) for (const { name, price } of b.names) {
    const mine = new Set([name, name.replace(/\s*\([^)]*\)$/, ""), ...name.split("/")].flatMap((n) => listed.get(key(n)) ?? []));
    if (!mine.size) { if (price || b.names.length === 1) out.push(fromBox(b, name, price)); continue; }
    for (const e of mine) if (!e.boxed) { e.text = [e.text, b.text].filter(Boolean).join("\n"); e.boxed = true; }
  }
  for (const e of out) delete e.boxed;
  for (const e of out) { const known = PICTURES[pages.length] ?? {}, p = known[key(e.name)] ?? known[key(e.name.replace(/\s*\(.*\)$/, ""))]; if (p && !e.art && pages[p[0] - 1]?.num === p[0] && ["weapon", "armor", "gear", "monster"].includes(e.kind)) e.art = { page: p[0], crop: p.slice(1, 5), ...(p[5] ? { paper: true } : {}) }; }
  for (const e of out) if (e.powerTable && ratingOf(e.powerTable) !== null && e.power === null) e.power = ratingOf(e.powerTable);
  out.push(...samples(pages, H));
  return { entries: out, used, isHeading: H, details: info, pages, boxes };
}
