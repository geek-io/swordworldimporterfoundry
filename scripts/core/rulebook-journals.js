/** The running text of a rulebook as journals: one per part of the book, one page per heading. Text that became an entry is left out. */
import { cellsWith, cellText, contentOf, linesOf, paras } from "./parse-rulebook.js";
import { columns } from "./parse-supplement.js";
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
