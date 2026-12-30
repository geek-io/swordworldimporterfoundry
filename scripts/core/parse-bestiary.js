/**
 * Monster books of the rulebook family: two columns of stat blocks under an "F Style" table. A block may go on in the next
 * column or on the next page, so all columns are first joined into one long strip and the blocks are read from that.
 */
import { cellsWith, cellText, contentOf, linesOf, paras } from "./parse-rulebook.js";
import { MARKED, MARKS } from "./parse-supplement.js";
import { modFixed, monsterClass } from "./parse-sheets.js";
import { clean, int, joinLines, key } from "./util.js";

const near = (a, b, d = 2) => Math.abs(a - b) < d;
const STYLE = /^F(?:ight)?\.? Style\b/;
const LABELS = "Intelligence|Int|Perception|Perc|Disposition|Disp|Soulscars|Souls\\.?|Language|Lang|Habitat|Hab|Rep/Weak|Weak Point|W\\. ?P\\.|Initiative|Movement Speed|Fortitude|Willpower";
const LONG = { Int: "Intelligence", Perc: "Perception", Disp: "Disposition", "Souls.": "Soulscars", Souls: "Soulscars", Lang: "Language", Hab: "Habitat", "W.P.": "Weak Point", "W. P.": "Weak Point" };
const SHORT = { "Acc.": "Accuracy", "Dam.": "Damage" };
/** Chapters of a monster book. */
const CHAPTER = /^(?:Barbarous|Animals?|Plants?|Undead|Constructs?|Magitech|Mythical Beasts?|Daemons?|Humanoids?|Fair(?:y|ies))$/;
/** A picture's caption or its artist. */
const CAPTION = /^(?:Illustration by\b|\(see p\. ?\d+\)$)/;

/** "Label: value" pairs of the lines above the attack table. */
function fieldsOf(rows) {
  const out = {}, cut = joinLines(rows.map((r) => r.text)).split(new RegExp(`(?<![\\w.])(${LABELS})\\s*:`));
  for (let k = 1; k < cut.length; k += 2) out[LONG[cut[k]] ?? cut[k]] = clean(cut[k + 1]);
  return out;
}

/** Skills under their "◯Name" headings, with the section they belong to. */
export function skillsUnder(rows) {
  const out = [], left = Math.min(...rows.map((r) => r.x));
  let sect = "", open = false, wide = false;
  for (const r of rows) {
    const t = clean(r.text), indented = r.x - left > 2.5;
    if (/^●/.test(t)) { sect = t.replace(/^●\s*/, ""); open = false; continue; }
    if (MARKED.test(t)) { out.push({ title: t, sect, body: [] }); open = true; wide = r.x2 - left > 190; continue; }
    const a = out.at(-1);
    if (!a) { if (!/^none\.?$/i.test(t)) out.push({ title: t, sect, body: [] }); continue; }
    if (open && wide && !indented) { a.title = joinLines([a.title, t]); wide = r.x2 - left > 190; continue; }
    open = false;
    if (!a.body.length || indented) a.body.push([t]); else a.body.at(-1).push(t);
  }
  return out.flatMap((a) => {
    const text = [a.sect && !/^all sections?$/i.test(a.sect) ? `${a.sect} section only.` : "", ...a.body.map(joinLines)].filter(Boolean).join("\n");
    // "◯Poison Immunity, ◯Disease Immunity" are skills of their own that share one explanation
    return a.title.split(/,\s*(?=[►🗨⏩△◯○〇])/u).map((n) => { const name = n.replace(MARKED, "").trim() || a.title; return { name, kind: MARKS.find(([re]) => re.test(n))?.[1] ?? "constant", text: text || name }; });
  });
}

/** Lines as paragraphs that are set apart by a gap. */
const spaced = (rows) => { const out = []; rows.forEach((r, n) => { if (!n || r.y - rows[n - 1].y > 12 || /^[►🗨⏩△◯○〇└]/u.test(r.text)) out.push([r.text]); else out.at(-1).push(r.text); }); return out.map(joinLines).join("\n"); };

/** All columns of the pages from the first to the last attack table, one below the other. */
function strip(pages, H) {
  const has = pages.map((p) => contentOf(p).some((i) => STYLE.test(clean(i.t)))), from = has.indexOf(true), to = has.lastIndexOf(true);
  const items = [], cells = [];
  let top = 0;
  // text that stands in the right column is moved by the distance between the columns
  pages.slice(from, to + 2).forEach((p) => {
    const mid = p.width / 2, all = contentOf(p), caught = new Set();
    for (const r of linesOf(all.filter((i) => i.x < mid)).concat(linesOf(all.filter((i) => i.x >= mid)))) if (CAPTION.test(r.text)) {
      for (const i of r.items) caught.add(i);
      // the name above "(see p. 72)" belongs to the caption
      if (/^\(see/.test(r.text)) for (const i of all) if (H(i) && i.s < 13 && i.y < r.y && r.y - i.y < 26 && near(i.x, r.x, 60)) caught.add(i);
    }
    // a line that runs on over the gap between the columns belongs to the left one as a whole
    const whole = new Set();
    for (const r of linesOf(all)) if (r.items.some((i) => i.x < mid && i.x + i.w > mid + 2)) for (const i of r.items) whole.add(i);
    const lefts = (right) => { const n = new Map(); for (const i of all) if ((i.x >= mid) === right) { const x = Math.round(i.x); n.set(x, (n.get(x) ?? 0) + 1); } return [...n].filter(([, c]) => c >= 3).sort((a, b) => a[0] - b[0])[0]?.[0]; };
    const shift = mid - (p.width * 0.05), xs = [lefts(false), lefts(true)], dx = xs[0] && xs[1] && near(xs[1] - xs[0], shift, 14) ? xs[1] - xs[0] : shift;
    for (const i of all) if (!caught.has(i)) { const right = i.x >= mid && !whole.has(i); items.push({ ...i, x: right ? i.x - dx : i.x, y: i.y + top + (right ? p.height : 0), page: p.num, own: i }); }
    for (const c of p.cells ?? []) { const right = c[0] >= mid - 4, y = top + (right ? p.height : 0), x = right ? dx : 0; if (c[2] - c[0] < mid) cells.push([c[0] - x, c[1] + y, c[2] - x, c[3] + y]); }
    top += 2 * p.height;
  });
  return { items, cells };
}

/** The attack table: rows of cells under "F Style | Accuracy | Damage | Evasion | Def. | HP | MP". */
function attacks(boxes, y) {
  const text = new Map(boxes.map((b) => [b, clean(cellText(b))]));
  const head = boxes.filter((b) => b.items.length && near((b.y1 + b.y2) / 2, y - 2, 6) && /^(?:F(?:ight)?\.? Style.*|Acc(?:uracy|\.)|Dam(?:age|\.)|Evasion|Def\.?|HP|MP)$/.test(text.get(b)));
  const cols = head.sort((a, b) => a.x1 - b.x1), first = cols.find((c) => STYLE.test(text.get(c)));
  if (!first || cols.length < 7) return null;
  const under = (c, r) => boxes.filter((b) => near(b.x1, c.x1, 3) && near(b.x2, c.x2, 3) && (r.y1 + r.y2) / 2 > b.y1 && (r.y1 + r.y2) / 2 < b.y2)[0];
  const rows = [];
  let bottom = first.y2;
  for (const b of boxes.filter((b) => near(b.x1, first.x1, 3) && near(b.x2, first.x2, 3) && b.y1 > first.y1 + 3).sort((a, c) => a.y1 - c.y1)) { if (b.y1 - bottom > 4) break; bottom = b.y2; rows.push(b); }
  const parts = rows.map((r) => {
    const v = Object.fromEntries(cols.map((c) => [SHORT[text.get(c)] ?? text.get(c).replace(/\.$/, ""), clean(text.get(under(c, r)) ?? "").replace(/[–—]/g, "-")]));
    return { name: text.get(r), hit: modFixed(v.Accuracy).mod, damage: int(v.Damage.replace(/^2d/, "").replace(/\s/g, "") || 0), damageText: v.Damage, dodge: modFixed(v.Evasion).mod, defense: int(v.Def), hp: int(v.HP), mp: int(v.MP), odd: /※/.test(Object.values(v).join("")) };
  }).filter((p) => p.name);
  return { parts, bottom };
}

/** Read the stat blocks. `used` receives the text items that became part of one. */
export function bestiary(pages, isHeading, used, misprints = {}) {
  const count = pages.reduce((n, p) => n + (p.items.some((i) => /^F Style\b/.test(clean(i.t))) ? 1 : 0), 0);
  if (!count) return [];
  const H = isHeading, { items, cells } = strip(pages, H), out = [];
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = linesOf(items), at = (y) => { let a = 0, b = lines.length; while (a < b) { const m = (a + b) >> 1; if (lines[m].y < y) a = m + 1; else b = m; } return a; };
  // a block starts with the level in large figures and the name in the heading font
  const marks = [];
  lines.forEach((r, n) => {
    const name = r.items.filter((i) => H(i) && i.s >= 9), digits = r.items.filter((i) => !H(i) && i.s >= 15 && /^\d+\+?$/.test(i.t.trim()) && (!name.length || i.x < name[0].x));
    if (name.length && digits.length) {
      // golems have two numbers: the level needed to make them, then their own
      const nums = []; let end = -99;
      for (const i of digits) { if (i.x - end < 4 && nums.length) nums[nums.length - 1] += i.t.trim(); else nums.push(i.t.trim()); end = i.x + i.w; }
      marks.push({ n, y: r.y, level: nums.at(-1), name: misprints[linesOf(name)[0].text] ?? linesOf(name)[0].text, ref: clean(linesOf(r.items.filter((i) => !H(i) && !digits.includes(i) && i.x > name[0].x))[0]?.text ?? ""), items: r.items, page: r.items[0].page });
    } else if (name.length && (r.items.some((i) => H(i) && i.s >= 15) || CHAPTER.test(clean(linesOf(name)[0].text)))) marks.push({ n, y: r.y, section: clean(linesOf(name)[0].text) });
  });
  let group = "", common = { fields: {}, skills: [] };
  const lead = (from, to) => {   // what a chapter says about all of its creatures
    const rows = lines.slice(from, to), f = rows.findIndex((r) => /^Common Basic Data$/.test(r.text)), got = { fields: {}, skills: [] };
    if (f >= 0) { const end = rows.findIndex((r, k) => k > f && !new RegExp(`^(?:${LABELS})\\s*:`).test(r.text)); got.fields = fieldsOf(rows.slice(f + 1, end < 0 ? undefined : end)); }
    const start = rows.findIndex((r) => MARKED.test(clean(r.text)));
    if (start >= 0) {
      const stop = rows.findIndex((r, k) => k > start && (/^Common Abilities of/.test(r.text) || r.items.some((i) => H(i) && !MARKED.test(clean(r.text)))));
      got.skills = skillsUnder(rows.slice(start, stop < 0 ? undefined : stop));
    }
    return got;
  };
  marks.forEach((m, n) => {
    const next = marks[n + 1], stop = next ? next.n : lines.length;
    if (m.section) { group = m.section; common = lead(m.n + 1, stop); return; }
    const rows = lines.slice(m.n + 1, stop), style = rows.findIndex((r) => STYLE.test(r.text));
    if (style < 0) return;
    const find = (re, from = 0) => rows.findIndex((r, k) => k >= from && re.test(r.text)), warnings = [];
    const skill = find(/^Unique Skills/, style), loot = find(/^Loot$/, style), story = find(/^Description$/, style), extra = find(/^Maximum of Enhancing Items/, style);
    const after = (k) => [skill, extra, loot, story].filter((q) => q > k).sort((a, b) => a - b)[0] ?? rows.length;
    const y1 = m.y - 14, y2 = next ? next.y - 14 : Infinity;
    const boxes = cellsWith({ cells: cells.filter((c) => c[1] > y1 && c[3] < y2 + 4) }, rows.flatMap((r) => r.items));
    const f = { ...common.fields, ...fieldsOf(rows.slice(0, style)) }, made = clean(rows.slice(0, style).find((r) => /^Enchanted\b|\(\d[\d,]*\s*\/\s*\d[\d,]*\)$/.test(r.text) && !/:/.test(r.text))?.text ?? "");
    const table = attacks(boxes, rows[style].y), parts = table?.parts ?? [];
    if (!parts.length) warnings.push("The attack table could not be read.");
    if (parts.some((p) => p.odd)) warnings.push("Some values depend on another creature and are printed as ※. Fill them in for the creature you make.");
    for (const p of parts) delete p.odd;
    const main = joinLines(rows.slice(style, skill < 0 ? after(style) : skill).map((r) => r.text)).match(/Main Section:\s*(.+)$/)?.[1] ?? "";
    if (main && parts.length > 1) { const w = key(main).replace(/ only$/, ""), p = parts.findIndex((x) => key(x.name.match(/\(([^)]*)\)/)?.[1] ?? x.name).startsWith(w)); if (p > 0) parts.unshift(...parts.splice(p, 1)); }
    const abilities = skill < 0 ? [] : skillsUnder(rows.slice(skill + 1, after(skill)));
    for (const s of common.skills) if (!abilities.some((a) => key(a.name) === key(s.name))) abilities.push({ ...s });
    const drops = [];
    if (loot >= 0) {
      const a = rows[loot].y, b = story < 0 ? Infinity : rows[story].y, cell = boxes.filter((c) => c.y1 > a - 2 && c.y2 < b && c.items.length);
      for (const c of cell) { const roll = cellText(c).replace(/\s/g, "").replace(/[–~]/g, "-"); if (!/^(?:always|auto|\d{1,2}(?:-\d{1,2}|\+)?)$/i.test(roll)) continue; const t = cell.find((q) => near(q.y1, c.y1, 3) && q.x1 > c.x2 - 3); if (t) drops.push({ roll: /al|au/i.test(roll) ? "Auto" : roll, text: cellText(t) }); }
      drops.sort((x, y) => (x.roll === "Auto" ? -1 : parseInt(x.roll, 10)) - (y.roll === "Auto" ? -1 : parseInt(y.roll, 10)));
    }
    let end = rows.length;
    if (story >= 0) { end = rows.findIndex((r, k) => k > story && r.items.some((i) => H(i) || i.s > 9)); if (end < 0) end = rows.length; }
    const lore = story < 0 ? [] : rows.slice(story + 1, end).flatMap((r) => r.items);
    const upgrades = extra < 0 ? "" : `${clean(rows[extra].text)}:\n${spaced(rows.slice(extra + 1, after(extra)))}`;
    const rw = (f["Rep/Weak"] ?? "").split("/"), base = (v) => (/^[-–]?$/.test(clean(v ?? "")) ? 0 : modFixed(v).mod), familiar = /^familiar\b/i.test(m.name);
    out.push({
      kind: "monster", name: m.name, page: m.page, level: int(m.level), classType: familiar || /^golem/i.test(group) ? "MagicCreature" : monsterClass(group), intelligence: f.Intelligence ?? "", perception: f.Perception ?? "", disposition: f.Disposition ?? "",
      soulscars: int(f.Soulscars), language: f.Language ?? "", habitat: f.Habitat ?? "", obscurity: int(rw[0]), vulnerability: int(rw[1]), weakness: /^none$/i.test(f["Weak Point"] ?? "") ? "" : f["Weak Point"] ?? "", initiative: int(f.Initiative), move: f["Movement Speed"] ?? "",
      fortitude: base(f.Fortitude), willpower: base(f.Willpower), parts, abilities, loot: drops.filter((x) => x.text), extra: null,
      text: [lore.length ? paras(lore, Math.min(...lore.map((i) => i.x))) : "", made ? `Materials: ${made}.` : "", upgrades, m.ref && !/^new$/i.test(m.ref) ? `First appearance: ${m.ref}.` : ""].filter(Boolean).join("\n"), warnings,
    });
    for (const i of m.items) used.add(i.own);
    for (const r of rows.slice(0, end)) for (const i of r.items) used.add(i.own);
  });
  // the chapter on how to read the data repeats one creature as its example
  const last = new Map(out.map((e) => [`${key(e.name)}|${e.level}`, e]));
  return out.filter((e) => last.get(`${key(e.name)}|${e.level}`) === e);
}

/** "Daemon Action Charts": what a summoned creature does on a roll of 1d6. One roll table each. */
export function actionCharts(page, items, H, used) {
  const boxes = cellsWith(page, items), text = new Map(boxes.map((b) => [b, clean(cellText(b))])), out = [], mid = page.width / 2;
  for (const h of boxes.filter((b) => /^1d$/.test(text.get(b)))) {
    const right = h.x1 >= mid, mine = items.filter((i) => (i.x >= mid) === right), lines = linesOf(mine);
    const cols = boxes.filter((b) => near(b.y1, h.y1) && b.x1 >= h.x1 && (b.x1 >= mid) === right).sort((a, b) => a.x1 - b.x1);
    const title = [...lines].reverse().find((r) => r.y < h.y1 && h.y1 - r.y < 80 && r.items.some((i) => H(i) && i.s >= 9)), name = title && linesOf(title.items.filter((i) => H(i) && !/^\d+$/.test(i.t.trim())))[0]?.text;
    if (!name || !cols.some((c) => text.get(c) === "Target")) continue;
    const results = [];
    let bottom = h.y2;
    for (const b of boxes.filter((b) => near(b.x1, h.x1, 3) && near(b.x2, h.x2, 3) && b.y1 > h.y1 + 3).sort((a, c) => a.y1 - c.y1)) {
      const r = text.get(b).match(/^(\d)(?:\s*[-–]\s*(\d))?$/);
      if (!r || b.y1 - bottom > 4) break;
      bottom = b.y2;
      const cells = cols.slice(1).map((c) => [text.get(c), text.get(boxes.find((q) => near(q.x1, c.x1, 3) && near(q.x2, c.x2, 3) && (b.y1 + b.y2) / 2 > q.y1 && (b.y1 + b.y2) / 2 < q.y2)) ?? ""]);
      results.push({ range: [Number(r[1]), Number(r[2] ?? r[1])], text: cells.filter(([, v]) => v).map(([n, v]) => `${n}: ${v}`).join("; ") });
    }
    if (results[0]?.range[0] !== 1 || results.at(-1).range[1] !== 6) continue;
    const next = lines.find((r) => r.y > bottom + 4 && r.items.some((i) => H(i) && i.s >= 9)), upper = lines.filter((r) => r.y > title.y + 3 && r.y < h.y1), lower = lines.filter((r) => r.y > bottom + 1 && r.y < (next?.y ?? Infinity) - 14 && r.items[0].s < 9);
    out.push({ kind: "table", name: `${name}: Action Chart`, page: page.num, formula: "1d6", results, text: [...upper.map((r) => r.text), lower.length ? paras(lower.flatMap((r) => r.items)) : ""].filter(Boolean).join("\n"), warnings: [] });
    for (const i of [...title.items, ...upper.flatMap((r) => r.items), ...lower.flatMap((r) => r.items), ...mine.filter((i) => i.y > h.y1 && i.y < bottom + 1)]) used.add(i);
  }
  return out;
}
