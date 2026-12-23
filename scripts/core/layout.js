/**
 * Page layout: turns positioned text items into rows in reading order.
 * A page is { num, width, height, items: [{ x, y, w, s, f, t }] } with y measured from the top.
 */
import { clean } from "./util.js";

const isBold = (f) => /bold|bd|semibold|smbd|black|heavy/i.test(f);
const isItalic = (f) => /ital|-it\b|oblique|bdit|medit/i.test(f);
export const fontFamily = (f) => String(f ?? "").replace(/^[A-Z]{6}\+/, "").split(/[-,]/)[0];

/** Remove page furniture: outer-margin tabs, page numbers and spaced-out running headers. */
export function contentItems(page) {
  const { width: W, height: H } = page;
  return page.items.filter((i) => {
    if (!clean(i.t)) return false;
    if (i.x < W * 0.065 && i.s <= 9) return false;
    if (i.x > W * 0.965) return false;
    if (i.y > H * 0.952) return false;
    if (i.y < H * 0.08 && /^(?:\S ){5,}/.test(i.t.trim())) return false;
    return true;
  });
}

/** Join neighbouring items on one baseline into text, adding spaces where there is a visible gap. */
function joinItems(items) {
  let t = "", prev = null;
  for (const i of items) {
    if (prev && i.x - (prev.x + prev.w) > i.s * 0.12 && !/\s$/.test(t) && !/^\s/.test(i.t)) t += " ";
    t += i.t;
    prev = i;
  }
  return clean(t);
}

const seg = (items) => {
  const last = items.at(-1);
  const size = Math.max(...items.map((i) => i.s));
  return { x: items[0].x, x2: last.x + last.w, y: items[0].y, size, items, text: joinItems(items) };
};

/** Group items into baseline rows and split each row where there is a column-sized gap. */
export function segments(items) {
  const rows = [];
  for (const i of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const r = rows.at(-1);
    if (r && Math.abs(i.y - r.y) <= 2.6) r.items.push(i);
    else rows.push({ y: i.y, items: [i] });
  }
  const out = [];
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
    let cur = [];
    for (const i of r.items) {
      const p = cur.at(-1);
      if (p && i.x - (p.x + p.w) > Math.max(7.5, 0.8 * Math.min(i.s, p.s))) { out.push(seg(cur)); cur = []; }
      cur.push(i);
    }
    if (cur.length) out.push(seg(cur));
  }
  return out;
}

function gutterOf(segs, W) {
  let best = W / 2, score = Infinity;
  for (let x = W * 0.44; x <= W * 0.56; x += W / 200) {
    const n = segs.filter((s) => s.x < x - 1 && s.x2 > x + 1).length + Math.abs(x - W / 2) / W;
    if (n < score) { score = n; best = x; }
  }
  return best;
}

/** Rows of a page in reading order: full-width rows split the page into bands, each read left column first. */
export function pageRows(page) {
  const segs = segments(contentItems(page));
  const g = gutterOf(segs, page.width);
  const out = [];
  let left = [], right = [];
  const flushCol = (col, name) => {
    const rows = [];
    for (const s of col) {
      const r = rows.at(-1);
      if (r && Math.abs(r.y - s.y) <= 2.6) r.cells.push(s);
      else rows.push({ page: page.num, col: name, y: s.y, cells: [s] });
    }
    const margin = Math.min(...col.map((s) => s.x));
    for (const r of rows) { r.cells.sort((a, b) => a.x - b.x); out.push(finish(r, margin)); }
  };
  const flush = () => { if (left.length) flushCol(left, "L"); if (right.length) flushCol(right, "R"); left = []; right = []; };
  for (const s of segs) {
    if (s.x < g - 1 && s.x2 > g + 1) { flush(); flushCol([s], "F"); }
    else (s.x2 <= g + 1 ? left : right).push(s);
  }
  flush();
  return out;
}

function finish(r, margin) {
  const items = r.cells.flatMap((c) => c.items);
  const first = items[0];
  return {
    ...r, margin, x: r.cells[0].x, x2: r.cells.at(-1).x2,
    size: Math.max(...items.map((i) => i.s)), font: fontFamily(first.f),
    bold: isBold(first.f), italic: items.every((i) => isItalic(i.f)),
    mono: new Set(items.map((i) => `${fontFamily(i.f)}${Math.round(i.s)}`)).size === 1,
    text: r.cells.map((c) => c.text).join(" "),
  };
}

/** The font and size most of the document is set in. */
export function bodyStyle(pages) {
  const count = new Map();
  for (const p of pages) for (const i of p.items) {
    const k = `${fontFamily(i.f)}|${Math.round(i.s * 2) / 2}`;
    count.set(k, (count.get(k) ?? 0) + i.t.length);
  }
  const [k] = [...count].sort((a, b) => b[1] - a[1])[0] ?? ["|10"];
  const [font, size] = k.split("|");
  return { font, size: Number(size) };
}
