/** The running text of a rulebook as journals: one per part of the book, one page per heading. Text that became an entry is left out. */
import { cellsWith, cellText, contentOf, linesOf, paras } from "./parse-rulebook.js";
import { columns } from "./parse-supplement.js";
import { bodyStyle } from "./layout.js";
import { clean, esc, joinLines, key } from "./util.js";

const PART = 22, PAGE = 13;   // heading sizes in points; smaller headings stay inside their page
const SKIP = /^(?:contents|table of contents|indexes)$/;

const html = (items) => {
  const out = [];
  let list = [];
  const flush = () => { if (list.length) out.push(`<ul>${list.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`); list = []; };
  for (const p of paras(items).split("\n").filter(Boolean)) { const m = p.match(/^[•▪●]\s*(.+)$/); if (m) list.push(m[1]); else { flush(); out.push(`<p>${esc(p)}</p>`); } }
  flush();
  return out.join("");
};

/** Tables on a page: cells that share a top edge form a row, rows that touch form a table. [{ y, html, items }] */
function tablesOn(page, items) {
  const cells = cellsWith(page, items).filter((c) => c.items.length || c.y2 - c.y1 < 60).sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1), rows = [];
  for (const c of cells) {
    const r = rows.find((q) => Math.abs(q.y1 - c.y1) < 2 && Math.abs(q.y2 - c.y2) < 2 && c.x1 - q.x2 < 24);
    if (r) { r.cells.push(c); r.x2 = Math.max(r.x2, c.x2); } else rows.push({ y1: c.y1, y2: c.y2, x1: c.x1, x2: c.x2, cells: [c] });
  }
  const real = rows.filter((r) => r.cells.length > 1 && r.cells.some((c) => c.items.length)), out = [];
  for (const r of real) { const t = [...out].reverse().find((q) => q.x1 < r.x2 && q.x2 > r.x1); if (t && r.y1 - t.y2 < 3) { t.rows.push(r); t.y2 = Math.max(t.y2, r.y2); t.x1 = Math.min(t.x1, r.x1); t.x2 = Math.max(t.x2, r.x2); } else out.push({ y: r.y1, y2: r.y2, x1: r.x1, x2: r.x2, rows: [r] }); }
  return out.filter((t) => t.rows.length > 1).map((t) => ({
    y: t.y, x1: t.x1, x2: t.x2, items: t.rows.flatMap((r) => r.cells.flatMap((c) => c.items)),
    html: `<table><tbody>${t.rows.map((r, n) => `<tr>${r.cells.sort((a, b) => a.x1 - b.x1).map((c) => (n ? `<td>${esc(cellText(c))}</td>` : `<th>${esc(cellText(c))}</th>`)).join("")}</tr>`).join("")}</tbody></table>`,
  }));
}

const letters = (page) => page.items.reduce((n, i) => n + i.t.trim().length, 0);
const areaOf = (b) => (b[2] - b[0]) * (b[3] - b[1]);
/** Whether a page is a picture with next to no text. */
export const isPicturePage = (page) => letters(page) < 40 && (page.pics ?? []).some((b) => areaOf(b) > page.width * page.height * 0.4);

/** Pictures that stand in the running text: not a background, not an ornament that comes back on other pages. Map(page number -> [box]) */
function inlinePictures(pages) {
  const seen = new Map(), out = new Map(), id = (b) => b.map((v) => Math.round(v / 6)).join();
  for (const p of pages) for (const k of new Set((p.pics ?? []).map(id))) seen.set(k, (seen.get(k) ?? 0) + 1);
  for (const p of pages) {
    if (isPicturePage(p)) continue;
    const whole = p.width * p.height, list = [];
    for (const b of p.pics ?? []) {
      if (areaOf(b) > whole * 0.8 || areaOf(b) < whole * 0.045 || Math.min(b[2] - b[0], b[3] - b[1]) < 60 || seen.get(id(b)) > 3) continue;
      const inside = p.items.filter((i) => i.x + i.w / 2 > b[0] && i.x + i.w / 2 < b[2] && i.y > b[1] && i.y - i.s / 2 < b[3]).reduce((n, i) => n + i.t.length, 0);
      if (inside > 200) continue;
      // a frame and what it holds are one picture
      const same = list.find((o) => Math.min(o[2], b[2]) - Math.max(o[0], b[0]) > (b[2] - b[0]) * 0.5 && Math.min(o[3], b[3]) - Math.max(o[1], b[1]) > (b[3] - b[1]) * 0.5);
      if (same) { same[0] = Math.min(same[0], b[0]); same[1] = Math.min(same[1], b[1]); same[2] = Math.max(same[2], b[2]); same[3] = Math.max(same[3], b[3]); } else list.push([...b]);
    }
    if (list.length && list.length < 9) out.set(p.num, list);
  }
  return out;
}
/** The place a picture takes in the text; build.js puts the picture there, or nothing when it was not read. */
const figure = (num, b) => `<figure data-swi-pic="${num}:${b.join(",")}"></figure>`;

/** Names that speak in a replay: they open many lines, followed by a colon or a gap. */
function speakersIn(pages) {
  const n = new Map();
  for (const p of pages) for (const r of linesOf(p.items)) {
    const a = r.items[0], m = r.text.match(/^(\p{Lu}[\p{L}.'’-]*(?: [\p{Lu}\d][\p{L}.'’-]*)?):\s/u)?.[1] ?? (r.items[1] && r.items[1].x - a.x - a.w > 4 && /^\p{Lu}[\p{L}.'’-]*(?: [\p{Lu}\d][\p{L}]*)?$/u.test(a.t.trim()) && a.t.trim().length < 18 ? a.t.trim() : /^(GM|Player [A-Z])\b/.exec(r.text)?.[1]);
    if (m) n.set(m, (n.get(m) ?? 0) + 1);
  }
  return new Set([...n].filter(([, c]) => c >= 8).map(([k]) => k));
}

/** Running text as HTML. A paragraph ends at an indent, a gap, a short last line, or where someone else speaks. */
function prose(items, body, speakers) {
  const rows = linesOf(items), out = [], left = Math.min(...rows.map((r) => r.x)), right = Math.max(...rows.map((r) => r.x2)), gaps = rows.slice(1).map((r, n) => r.y - rows[n].y).sort((a, b) => a - b), step = gaps[Math.floor(gaps.length / 3)] ?? 12;
  const says = (r) => [...speakers].find((n) => r.text.startsWith(n) && /^(?::|\s)/.test(r.text.slice(n.length) || " "));
  const head = (r) => r.text.length < 70 && r.items.every((i) => i.s > body.size * 1.15) && /\p{L}{2}/u.test(r.text);
  let last = null;
  for (const r of rows) {
    const name = says(r), indent = r.x - left, prev = out.at(-1);
    if (head(r)) { if (prev?.tag === "h3" && r.y - last.y < step * 2) prev.lines.push(r.text); else out.push({ tag: "h3", lines: [r.text] }); last = r; continue; }
    const fresh = !prev || prev.tag === "h3" || name || indent > 4.5 && indent < 40 && !(last.x - left > 4.5 && Math.abs(last.x - r.x) < 3) || r.y - last.y > step * 1.5 || /^(?:[•▪●※◆■▼►] ?\S|- \S|\d+[.)] )/u.test(r.text) || last.x2 < right - (right - left) * 0.14 && /[.!?:”"’')\]…*]$/.test(last.text);
    if (fresh) out.push({ tag: /^[•▪●]/.test(r.text) ? "li" : "p", name, lines: [r.text] }); else prev.lines.push(r.text);
    last = r;
  }
  return out.map((p) => {
    const t = joinLines(p.lines), body_ = p.name ? `<strong>${esc(p.name)}</strong>${esc(t.slice(p.name.length))}` : esc(p.tag === "li" ? t.replace(/^[•▪●]\s*/, "") : t);
    return `<${p.tag}>${body_}</${p.tag}>`;
  }).join("").replace(/(?:<li>.*?<\/li>)+/g, "<ul>$&</ul>");
}

/** Journals that follow the bookmarks of a PDF: a part of the book is a journal, what stands below it are its pages. */
export function markedJournals(pages, used = new Set()) {
  const marks = pages.flatMap((p) => p.marks ?? []);
  if (marks.length < 3) return [];
  const count = (l) => marks.filter((m) => m.level === l).length, levels = [...new Set(marks.map((m) => m.level))].sort(), top = levels.find((l) => count(l) > 1) ?? levels[0];
  const body = bodyStyle(pages), speakers = speakersIn(pages), pics = inlinePictures(pages), titles = new Set(marks.map((m) => key(m.text))), out = [], names = new Map(), waiting = [];
  let journal = null, sheet = null;
  const part = (name, page) => {
    const n = (names.get(key(name)) ?? 0) + 1;
    names.set(key(name), n);
    journal = { kind: "journal", name: n > 1 ? `${name} (${n})` : name, page, pages: [], text: "", warnings: [] };
    sheet = { name, level: 1, page, html: "" };
    out.push(journal); journal.pages.push(...waiting.splice(0), sheet);
  };
  for (const page of pages) {
    if (isPicturePage(page)) {
      const p = { name: page.num === 1 ? "Cover" : `Picture, p. ${page.num}`, level: 2, image: page.num, page: page.num, html: "" };
      const m = page.marks?.[0];
      if (m && m.level <= top) part(clean(m.text), page.num);
      else if (m && journal) { p.name = clean(m.text); p.level = Math.min(3, m.level - top); }
      if (journal) { journal.pages.push(p); if (sheet) { sheet = { ...sheet, html: "", page: page.num, more: true }; journal.pages.push(sheet); } } else waiting.push(p);
      continue;
    }
    const here = contentOf(page).filter((i) => !used.has(i) && !(i.y < page.height * 0.065 && i.s < body.size * 1.25 && (titles.has(key(i.t)) || titles.has(key(i.t).replace(/^\d+ | \d+$/g, "")) || /^\d+$/.test(i.t.trim()))));
    if (linesOf(here).filter((r) => /\.{6}/.test(r.text)).length > 3) continue;   // a table of contents says nothing here
    const mid = page.width / 2, broad = new Set(tablesOn(page, here).filter((t) => t.x1 < mid - 20 && t.x2 > mid + 20).flatMap((t) => t.items));
    const groups = (here.length ? columns(page, here, broad) : [[]]).map((items) => {
      const tables = tablesOn(page, items), inTable = new Set(tables.flatMap((t) => t.items));
      return { items, blocks: [...tables.map((t) => ({ y: t.y, html: t.html })), ...linesOf(items.filter((i) => !inTable.has(i)), 4).map((r) => ({ y: r.y, x: r.x, row: r }))].sort((a, b) => a.y - b.y) };
    });
    const nearest = (x, y) => { let best = groups[0], d = Infinity; for (const g of groups) for (const i of g.items) { const e = Math.abs(i.y - y) + (x < mid - 10 !== i.x < mid - 10 ? 400 : 0); if (e < d) { d = e; best = g; } } return best; };
    for (const m of [...(page.marks ?? [])].sort((a, b) => a.y - b.y || a.level - b.level)) {
      // the printed heading, which may run over several lines, gives way to the bookmark
      const k = key(m.text);
      let g = null, at = -1;
      for (const o of groups) { const n = o.blocks.findIndex((b) => b.row && Math.abs(b.y - m.y - 12) < 46 && (b.x < mid - 10) === (m.x < mid - 10) && key(b.row.text) && (k.startsWith(key(b.row.text)) || key(b.row.text).startsWith(k) && k.length > 3 && b.row.text.length < m.text.length + 8)); if (n >= 0) { g = o; at = n; break; } }
      const head = { mark: m };
      if (g) {
        head.y = g.blocks[at].y;
        let rest = k;
        while (g.blocks[at]?.row && rest) { const t = key(g.blocks[at].row.text); if (!t || !(rest.startsWith(t) || t.startsWith(rest))) break; rest = rest.slice(t.length).trim(); g.blocks.splice(at, 1); }
        g.blocks.splice(at, 0, head);
      } else { g = nearest(m.x, m.y); head.y = m.y; const n = g.blocks.findIndex((b) => b.y > m.y + 2); g.blocks.splice(n < 0 ? g.blocks.length : n, 0, head); }
    }
    for (const b of pics.get(page.num) ?? []) { const wide = b[0] < mid - 30 && b[2] > mid + 30, g = nearest(wide ? 0 : (b[0] + b[2]) / 2, b[1]), n = g.blocks.findIndex((o) => o.y > b[1] + 4); g.blocks.splice(n < 0 ? g.blocks.length : n, 0, { y: b[1], html: figure(page.num, b) }); }
    let run = [];
    const flush = () => { if (run.length) sheet.html += prose(run, body, speakers); run = []; };
    for (const b of groups.flatMap((g) => [...g.blocks, { end: true }])) {
      if (!journal && !b.end && !(b.mark && b.mark.level <= top)) part("Front Matter", page.num);
      if (b.row) { run.push(...b.row.items); continue; }
      flush();
      if (b.html) sheet.html += b.html;
      else if (b.mark) {
        const depth = b.mark.level - top, name = clean(b.mark.text.replace(/^[▼▶►■◆●]\s*/u, ""));
        if (depth <= 0) part(name, page.num);
        else if (depth <= 2) { sheet = { name, level: depth, page: page.num, html: "" }; journal.pages.push(sheet); }
        else sheet.html += `<h3>${esc(name)}</h3>`;
      }
    }
  }
  for (const j of out) {
    j.pages = j.pages.filter((p) => p.image || p.html.replace(/<h3>.*?<\/h3>/g, "").length > 20 && !/^(?:staff list|translation team|index)$/i.test(p.name));
    for (const p of j.pages) { if (p.more) p.name = `${p.name} (continued)`; delete p.more; }
  }
  return out.filter((j) => j.pages.length && !SKIP.test(key(j.name)));
}

/** Journals for the pages of a rulebook. `used` holds the items that already belong to an entry. */
export function rulebookJournals(pages, used, isHeading) {
  const out = [];
  let journal = null, sheet = null;
  const part = (name, page) => { journal = { kind: "journal", name, page, pages: [], text: "", warnings: [] }; out.push(journal); sheet = { name, level: 1, page, html: "" }; journal.pages.push(sheet); };
  for (const page of pages) {
    const here = contentOf(page).filter((i) => !used.has(i));
    if (!here.length || linesOf(here).filter((r) => /\.{6}/.test(r.text)).length > 3) continue;   // a table of contents says nothing here
    const mid = page.width / 2, broad = new Set(tablesOn(page, here.filter((i) => !(isHeading(i) && i.s >= PAGE))).filter((t) => t.x1 < mid - 20 && t.x2 > mid + 20).flatMap((t) => t.items));
    for (const items of columns(page, here, broad)) {
    const tables = tablesOn(page, items.filter((i) => !(isHeading(i) && i.s >= PAGE))), inTable = new Set(tables.flatMap((t) => t.items));
    const blocks = [...tables.map((t) => ({ y: t.y, html: t.html }))];
    for (const r of linesOf(items.filter((i) => !inTable.has(i)), 4)) {
      const h = r.items.every(isHeading), last = blocks.at(-1), size = Math.max(...r.items.map((i) => i.s));
      if (h && last?.head && Math.abs(last.size - size) < 1 && r.y - last.y < size * 1.7) { last.text = joinLines([last.text, r.text]); last.y2 = r.y; continue; }
      blocks.push(h ? { y: r.y, head: true, size, text: r.text } : { y: r.y, items: r.items });
    }
    blocks.sort((a, b) => a.y - b.y);
    let run = [];
    const flush = () => { if (run.length) sheet.html += html(run); run = []; };
    if (!journal) part(clean(blocks.find((b) => b.head)?.text ?? "Introduction"), page.num);
    for (const b of blocks) {
      if (b.items) { run.push(...b.items); continue; }
      flush();
      if (b.html) sheet.html += b.html;
      else if (b.size >= PART) part(b.text, page.num);
      else if (b.size >= PAGE) { sheet = { name: b.text, level: 2, page: page.num, html: "" }; journal.pages.push(sheet); }
      else sheet.html += `<h3>${esc(b.text)}</h3>`;
    }
    flush();
    }
  }
  for (const j of out) j.pages = j.pages.filter((p) => !/\bindex$|^(?:staff list|translation team|designer's notebook)$/i.test(p.name) && p.html.replace(/<h3>.*?<\/h3>/g, "").length > 20);
  return out.filter((j) => j.pages.length && !SKIP.test(key(j.name)));
}
