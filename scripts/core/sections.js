/** Splits rows into titled sections, following headings across columns and pages, and reads labelled fields. */
import { bodyStyle, pageRows } from "./layout.js";
import { clean, joinLines, titleCase } from "./util.js";

function headingLevel(row, body) {
  if (row.cells.length > 1 || !row.mono || row.italic) return 0;
  const t = row.text;
  if (!/\p{L}{2}/u.test(t) || t.length > 90) return 0;
  const ratio = row.size / body.size;
  const display = row.font !== body.font;
  if (ratio >= 2.8) return 1;
  if (ratio >= 2) return 2;
  if (ratio >= 1.6) return 3;
  if (display && ratio >= 1.15 && (t === t.toUpperCase() || ratio >= 1.4)) return 4;
  if (row.bold && t === t.toUpperCase() && display && ratio >= 1.1) return 4;
  if (row.bold && ratio >= 1.3 && t.length < 60 && !/[:.,;!?]$/.test(t)) return 4;
  return 0;
}

const newSection = (title, level, row, parent) => ({ title: titleCase(title), raw: title, level, page: row?.page ?? 1, col: row?.col, y: row?.y ?? 0, x: row?.x ?? 0, rows: [], parent, sidebar: false });

/** Sections of a paginated document. Pages in `skip` (sheets handled by another parser) are left out. */
export function sectionsFromPages(pages, skip = new Set()) {
  const body = bodyStyle(pages);
  const out = [];
  const stack = [];
  let cur = null, back = null, prev = null, eyebrow = "", fresh = false;
  for (const page of pages) {
    if (skip.has(page.num)) continue;
    for (const row of pageRows(page)) {
      let lvl = headingLevel(row, body);
      if (lvl === 4 && row.y < page.height * 0.1 && /^appendix\b/i.test(row.text)) { fresh = eyebrow.split(":")[0] !== titleCase(row.text).split(":")[0]; eyebrow = titleCase(row.text); continue; }
      if (lvl && fresh) { lvl = 1; fresh = false; }
      if (lvl) {
        // a heading that wraps onto a second line
        if (cur && prev === "h" && cur.level === lvl && cur.page === row.page && cur.col === row.col && row.y - cur.lastY < row.size * 1.6) {
          cur.raw += ` ${row.text}`; cur.title = titleCase(cur.raw); cur.lastY = row.y; continue;
        }
        const offset = row.col !== "F" && row.x - row.margin > 14;
        if (cur && !cur.sidebar) back = cur;
        while (stack.length && stack.at(-1).level >= lvl) stack.pop();
        cur = newSection(row.text, lvl, row, stack.at(-1) ?? null);
        cur.lastY = row.y; cur.size = row.size; cur.centred = lvl === 4 && offset; cur.eyebrow = eyebrow;
        if (!cur.centred) stack.push(cur);
        out.push(cur); prev = "h";
        continue;
      }
      if (!cur) { cur = newSection("Introduction", 1, row, null); stack.push(cur); out.push(cur); }
      if (cur.centred) {
        // boxed tips have a centred title and an indented body; text back at the margin belongs to the section before
        if (!cur.rows.length && row.x - row.margin > 5) cur.sidebar = true;
        if (cur.sidebar && back && (row.x - row.margin <= 3 || row.page !== cur.page || row.col !== cur.col)) cur = back;
      }
      cur.rows.push(row); prev = "t";
    }
  }
  return out;
}

/** Sections of plain text, Markdown or HTML-turned-text: "# Heading", ALL CAPS lines or a line followed by a label. */
export function sectionsFromText(text) {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out = [], stack = [];
  let cur = null, y = 0;
  const open = (title, level) => {
    while (stack.length && stack.at(-1).level >= level) stack.pop();
    cur = newSection(title, level, null, stack.at(-1) ?? null);
    stack.push(cur); out.push(cur);
  };
  lines.forEach((l, n) => {
    const t = l.trim();
    y += t ? 12 : 8;
    if (!t) return;
    const md = t.match(/^(#{1,6})\s+(.*)$/);
    const bold = t.match(/^\*\*([^*:]{2,70})\*\*$/);
    const next = lines.slice(n + 1).find((x) => x.trim())?.trim() ?? "";
    if (md) return open(clean(md[2]), Math.min(4, md[1].length));
    if (bold) return open(clean(bold[1]), 4);
    const caps = /\p{Lu}{3}/u.test(t) && t === t.toUpperCase() && t.length < 70 && !/^\W*\d+(?:[\s|]+[\dX]+)+$/.test(t) && !/:\s*\S/.test(t);
    const named = t.length < 60 && !/[.:;,|\t]$/.test(t) && !/[:|\t]/.test(t) && (labelAt(next)?.key === "mp" || /^(?:lv|level|cost|price|type|consumption|prerequisites?)\b\s*[:.]?/i.test(next)) && !lines[n - 1]?.trim();
    if (caps || named) return open(clean(t), 4);
    if (!cur) open("Notes", 1);
    const cells = t.split(/\t|\s*\|\s*/).filter((c) => c !== "").map((c) => ({ x: 0, x2: 0, y, size: 10, items: [], text: clean(c.replace(/\*\*/g, "")) }));
    if (!cells.length || /^[\s|:-]+$/.test(t)) return;
    cur.rows.push({ page: 1, col: "F", y, margin: 0, x: /^\s/.test(l) ? 9 : 0, cells, size: 10, bold: /^\*\*/.test(t), text: cells.map((c) => c.text).join(" ") });
  });
  return out;
}

/** Labels used by the Primer and by the common fan translations, mapped to one field name. */
const LABELS = {
  mp: ["consumption", "mp cost", "mp consumption", "cost mp", "mp"],
  target: ["target", "targets"], range: ["range", "range/shape", "range/area"], format: ["format", "shape", "form"],
  duration: ["duration"], resistance: ["resistance", "resist", "save"], effect: ["effect", "effects", "summary", "description", "overview"],
  attribute: ["attribute", "element", "property"],
  cost: ["cost", "price", "base price"], time: ["time to use", "use time", "usage time", "time"], special: ["special", "note", "notes", "remarks"],
  prereq: ["prerequisites", "prerequisite", "requirement", "requirements", "premise", "conditions"], use: ["use", "usage", "hands", "how to use"], applies: ["application", "applies to"], risk: ["risk", "drawback", "penalty"],
  school: ["school", "magic", "spell list", "class"], level: ["level", "lv", "lvl"], category: ["category", "type"], rank: ["rank"],
  minStr: ["min strength", "minimum strength", "required strength", "req str", "min str"], accuracy: ["accuracy", "hit", "acc"], damage: ["damage", "additional damage", "extra damage"],
  power: ["power", "power rating"], crit: ["critical", "crit", "critical value", "c value"], evasion: ["evasion", "dodge"], defense: ["defense", "defence"],
};
const BY_LABEL = new Map(Object.entries(LABELS).flatMap(([k, v]) => v.map((l) => [l, k])));

/** A known "Label: value" at the start of a line. */
export function labelAt(text, bold = false) {
  const m = clean(text).replace(/\*\*/g, "").match(/^([A-Za-z][A-Za-z /.]{0,26}?)\s*:\s*(.*)$/);
  if (!m) return null;
  const k = BY_LABEL.get(m[1].toLowerCase().replace(/\.$/, ""));
  if (k === "cost" && /^mp\s*\d|^\d+\s*mp\b/i.test(m[2])) return { key: "mp", value: m[2] };
  if (k) return { key: k, value: m[2] };
  return bold ? { key: `x:${m[1]}`, value: m[2] } : null;
}

const NUM = /^(?:\d{1,2}|X|x|-|\*)$/;
const rowTokens = (r) => r.cells.flatMap((c) => c.text.split(/\s+/)).filter(Boolean);

/** Power Table printed as a 2..12 header row followed by the results. Returns { values, used }. */
export function powerTable(rows) {
  for (let i = 0; i < rows.length - 1; i++) {
    const h = rowTokens(rows[i]), v = rowTokens(rows[i + 1]);
    const at = h.indexOf("2");
    if (at < 0 || h.slice(at).join() !== "2,3,4,5,6,7,8,9,10,11,12") continue;
    if (v.length < 10 || !v.slice(-11).every((t) => NUM.test(t))) continue;
    return { values: v.slice(-10).map((n) => Number(n) || 0), used: new Set([rows[i], rows[i + 1]]) };
  }
  return null;
}

/** Paragraph text of rows; an indented first line or a clear gap starts a new paragraph. */
export function rowsText(rows) {
  const paras = [];
  let prev = null;
  for (const r of rows) {
    const bullet = /^(?:[•▪●]|\d+\.\s|[a-z]\.\s)/.test(r.text) || !!labelAt(r.text);
    const same = prev && prev.page === r.page && prev.col === r.col;
    const gap = same ? r.y - prev.y : 0;
    const indent = r.x - r.margin > 6 && prev && prev.x - prev.margin <= 6;
    const flowed = prev && !same && !/[.!?:)"']$/.test(prev.text);
    if (!prev || bullet || (!flowed && (gap > (r.size || 10) * 1.35 || indent || !same))) paras.push([r.text]);
    else paras.at(-1).push(r.text);
    prev = r;
  }
  return paras.map(joinLines).filter(Boolean).join("\n");
}

/** Reads a section into { fields, intro, power, text }. */
export function readFields(section) {
  const table = powerTable(section.rows);
  const rows = table ? section.rows.filter((r) => !table.used.has(r)) : section.rows;
  const groups = [{ key: "", rows: [] }];
  for (const r of rows) {
    const l = labelAt(r.text, r.bold);
    if (l) groups.push({ key: l.key, rows: [{ ...r, text: l.value }] });
    else groups.at(-1).rows.push(r);
  }
  const fields = {};
  for (const g of groups.slice(1)) {
    const t = rowsText(g.rows);
    fields[g.key] = fields[g.key] ? `${fields[g.key]}\n${t}` : t;
  }
  return { fields, intro: rowsText(groups[0].rows), power: table?.values ?? null, text: rowsText(rows) };
}
