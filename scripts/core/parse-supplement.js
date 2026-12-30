/**
 * What the supplements of the rulebook family add to the Core Rulebook layout: headings that are drawn as pictures (their
 * wording comes from the PDF's bookmarks), "Popularity / Summary / Effect" item boxes read cell by cell, mounts with one row
 * of values per level, dice tables with two dice, and short descriptions printed under the equipment tables.
 */
import { cellsWith, cellText, linesOf, paras, reputationIn, schoolByName, skillsOf } from "./parse-rulebook.js";
import { fontFamily } from "./layout.js";
import { monsterClass } from "./parse-sheets.js";
import { clean, int, joinLines, key } from "./util.js";

const near = (a, b, d = 2) => Math.abs(a - b) < d;
const midX = (b) => (b.x1 + b.x2) / 2, midY = (b) => (b.y1 + b.y2) / 2;
const readingOrder = (a, b) => (near(a.y1, b.y1) ? a.x1 - b.x1 : a.y1 - b.y1);

/**
 * Pages with the bookmarks added as headings, when most of them are not printed as text. Level 0 and 1 open a journal, level 2
 * a page of it, deeper ones a heading inside a page.
 */
export function withBookmarks(pages, font) {
  const said = (p) => key(linesOf(p.items).map((l) => l.text).join(" ")).replace(/ /g, "");
  let all = 0, missing = 0;
  const lost = new Map();
  for (const p of pages) if (p.marks?.length) {
    const t = said(p), list = p.marks.filter((m) => !t.includes(key(m.text).replace(/ /g, "")));
    all += p.marks.length; missing += list.length; lost.set(p, list);
  }
  if (!font || missing < 10 || missing < all / 2) return pages;
  return pages.map((p) => {
    // a word on a picture may also occur in the text of the page, so a bookmark is only left out when its heading is printed near it
    const said = linesOf(p.items.filter((i) => fontFamily(i.f) === font || i.s >= 13), 3);
    const heads = (p.marks ?? []).filter((m) => !said.some((l) => Math.abs(l.y - m.y) < 45 && key(m.text).startsWith(key(l.text).split(" ").slice(0, 4).join(" "))));
    return heads.length ? { ...p, items: [...heads.map((m) => { const s = [24, 24, 16][m.level] ?? 11; return { x: m.x + 4, y: m.y + s, w: Math.min(m.text.length * s * 0.5, m.x > p.width * 0.4 ? p.width * 0.4 : m.level > 2 ? p.width * 0.4 : p.width * 0.8), s, f: font, t: m.text, mark: true }; }), ...p.items] } : p;
  });
}

/** Text of a cell that may hold a smaller table: paragraphs of the wide columns, then the small table row by row. */
function richText(boxes) {
  const big = Math.max(...boxes.map((b) => (b.x2 - b.x1) * (b.y2 - b.y1)));
  const out = [], grid = [];
  for (const b of [...boxes].sort((a, c) => a.x1 - c.x1 || a.y1 - c.y1)) if (b.items.length) (b.y2 - b.y1 < 26 && (b.x2 - b.x1) * (b.y2 - b.y1) < big / 2 ? grid : out).push(b);
  const rows = [];
  for (const b of grid.sort(readingOrder)) { const r = rows.at(-1); if (r && near(r[0].y1, b.y1, 4)) r.push(b); else rows.push([b]); }
  // a column that starts at the margin goes on with the paragraph of the column before it
  const said = out.reduce((t, b) => { const rows = linesOf(b.items), p = paras(b.items), on = t && rows[0].x - Math.min(...rows.map((r) => r.x)) < 4.5 && /[^.!?:")]$/.test(t); return !t ? p : on ? joinLines([t, p.split("\n")[0]]) + p.slice(p.split("\n")[0].length) : `${t}\n${p}`; }, "");
  return { text: said, rows: rows.map((r) => r.map(cellText)) };
}

/** Item boxes: [{ names, price, category, page, text, items }]. */
export function itemBoxes(page, items, H) {
  // the icon of magic items has a small box of its own in front of the name
  const boxes = cellsWith({ cells: (page.cells ?? []).filter((c) => c[2] - c[0] > 10 || c[3] - c[1] > 10) }, items), out = [], text = new Map(boxes.map((b) => [b, clean(cellText(b))]));
  const labels = boxes.filter((b) => /^Popularity$/.test(text.get(b))).sort((a, b) => a.y1 - b.y1);
  labels.forEach((l, n) => {
    const end = labels[n + 1]?.y1 ?? Infinity, right = (b) => boxes.filter((c) => c.x1 > b.x2 - 2 && midY(c) > b.y1 && midY(c) < b.y2).sort((a, c) => a.x1 - c.x1);
    const under = (re) => boxes.find((b) => near(b.x1, l.x1, 4) && b.y1 > l.y1 && b.y1 < end && re.test(text.get(b)));
    const sum = under(/^Summary$/), eff = under(/^Effect$/);
    if (!eff) return;
    const top = labels[n - 1] ? boxes.filter((b) => b.y2 < l.y1 && b.y1 >= labels[n - 1].y1).reduce((m, b) => Math.max(m, b.y2), 0) : 0;
    const heads = linesOf(items.filter((i) => i.y < l.y1 + 1 && i.y > Math.max(top - 1, l.y1 - 60) && i.s >= 8.5), 3), names = [];
    for (const r of heads.reverse()) {
      const p = r.items.find((i) => /^Base Price:?/.test(i.t)), own = r.items.filter((i) => H(i) && !i.mark && (!p || i.x < p.x - 2));
      if (!p && !own.length) break;
      if (!own.length || (!p && !names.length && r.y < l.y1 - 14)) { if (p) names.unshift({ price: clean(r.text).replace(/^.*?Base Price:\s*/, ""), name: "", items: r.items }); continue; }
      names.unshift({ name: clean(joinLines(linesOf(own).map((q) => q.text))), price: p ? clean(r.text).split(/Base Price:\s*/)[1] ?? "" : "", items: r.items });
      if (!p && l.y1 - r.y > 60) break;
    }
    // a name on a line of its own continues the one above it
    const list = [];
    for (const q of names) { const p = list.at(-1); if (p && !q.price) { p.name = joinLines([p.name, q.name]); p.items.push(...q.items); } else if (q.name) list.push({ ...q, items: [...q.items] }); }
    if (!list.length) return;
    const of = (row, re) => { const r = row ? right(row) : [], at = r.findIndex((b) => re.test(text.get(b))); return at < 0 ? "" : text.get(r[at + 1]) ?? ""; };
    const body = richText(right(eff).concat(boxes.filter((b) => b.x1 > eff.x2 - 2 && b.y1 > eff.y1 - 2 && b.y2 < eff.y2 + 2 && !right(eff).includes(b)))), first = sum ? text.get(right(sum)[0]) : "";
    const look = of(l, /^App\b/), era = of(sum, /^Era$/), rows = body.rows.map((r) => r.filter(Boolean).join(" | ")).filter(Boolean);
    const inner = boxes.filter((b) => b.y1 > l.y1 - 2 && b.y2 < eff.y2 + 2);
    out.push({
      names: list.map(({ name, price }) => ({ name, price })), category: of(l, /^(?:Category|Item Class)/), page: page.num, summary: first ?? "",
      text: [body.text, rows.join("\n"), [look ? `Appearance: ${look.replace(/\.$/, "")}.` : "", era ? `Era: ${era}.` : ""].filter(Boolean).join(" ")].filter(Boolean).join("\n"),
      items: [...list.flatMap((q) => q.items), ...inner.flatMap((b) => b.items)],
    });
  });
  return out;
}

export const MARKS = [[/^⏩\s*△|△/u, "prep"], [/^►/u, "main"], [/^🗨/u, "decla"], [/^⏩/u, "aux"], [/^[◯○〇]/u, "constant"]];
export const MARKED = /^(?:[►🗨⏩△◯○〇]\s*)+/u;
const signed = (t) => int(clean(t).replace(/^2d/, "").replace(/\s/g, "") || 0);

/** "Flight / Prerequisite: [Unique Skill Release]" as its name and what it needs. */
function splitName(t) {
  const cut = t.match(/^(.*?)\s*(\/\s*(?:Rider (?:Level|Class)|Prerequisite).*|\[(?:Prerequisite|Enhance:).*)$/i), name = cut?.[1].replace(/\s*\/$/, "").trim();
  return cut && [name || t, clean(cut[2].replace(/^\//, ""))];
}

/** Mounts: a value table with "Level" and "Appropriate Level" lines. One entry for every level that is printed. */
export function mounts(page, items, H, state, used) {
  // the right column goes on where the left one ends, so both are read as one long column
  const single = page.width < 500, mid = single ? Infinity : page.width / 2 - 6, out = [], xs = (right) => items.filter((i) => (i.x >= mid) === right && !i.mark).map((i) => i.x);
  if (!xs(false).length) return out;
  const shift = xs(true).length ? Math.min(...xs(true)) - Math.min(...xs(false)) : 0, moved = (x) => x >= mid;
  const flow = items.map((i) => (moved(i.x) ? { ...i, x: i.x - shift, y: i.y + page.height, own: i } : { ...i, own: i }));
  const boxes = cellsWith({ cells: (page.cells ?? []).filter((c) => c[0] >= mid || c[2] <= mid + 16).map((c) => (moved(c[0]) ? [c[0] - shift, c[1] + page.height, c[2] - shift, c[3] + page.height] : c)) }, flow);
  const heads = boxes.filter((b) => /^Level$/.test(clean(cellText(b))) && boxes.some((c) => near(c.y1, b.y1) && /^Accuracy$/.test(clean(cellText(c)))));
  {
    const tables = heads.sort((a, b) => a.y1 - b.y1), lines = linesOf(flow.filter((i) => !i.mark), 3);
    const names = tables.map((t) => [...lines].reverse().find((r) => r.y < t.y1 && r.y > t.y1 - 90 && r.items.some((i) => H(i) && i.s > (single ? 10.8 : 12.5) && (!single || /Price:/.test(r.text)))));
    tables.forEach((t, n) => {
      const title = names[n];
      if (!title) return;
      const name = clean(linesOf(title.items.filter(H)).map((r) => r.text).join(" ")).replace(/\s*(?:\(see [^)]*\))?\s*Price:.*$/, ""), ref = clean(title.text).match(/\((see [^)]+)\)/)?.[1] ?? "", end = (names[n + 1]?.y ?? Infinity) - 14;
      const f = {}, label = "Price|Appropriate Level|Intelligence|Perception|Language|Weak Point|Movement Speed";
      const said = joinLines(lines.filter((r) => r.y > title.y - (single ? 1 : -4) && r.y < t.y1).map((r) => r.text)).split(new RegExp(`(${label})\\s*:`));
      for (let k = 1; k < said.length; k += 2) f[said[k]] = clean(said[k + 1]);
      const cols = boxes.filter((b) => near(b.y1, t.y1) && near(b.y2, t.y2)).sort((a, b) => a.x1 - b.x1).map((b) => ({ ...b, name: clean(cellText(b)) }));
      const body = [], stop = boxes.filter((b) => b.y1 > t.y2 && /^Unique Skills$/.test(cellText(b))).map((b) => b.y1).sort((a, b) => a - b)[0] ?? Infinity;
      let bottom = t.y2;
      for (const b of boxes.filter((b) => b.y1 > t.y2 - 2 && b.y1 < stop - 1 && b.x1 > cols[0].x1 - 3 && b.x2 < cols.at(-1).x2 + 3).sort((a, b) => a.y1 - b.y1)) { if (b.y1 - bottom > 3) break; body.push(b); bottom = Math.max(bottom, b.y2); }
      const colOf = (b) => cols.find((c) => midX(b) > c.x1 && midX(b) < c.x2)?.name, levels = body.filter((b) => colOf(b) === "Level" && b.items.length);
      const rest = lines.filter((r) => r.y > bottom && r.y < end), main = clean(rest.map((r) => r.text).join(" ")).match(/Main Section:\s*([^:]+?)(?=\s+Unique Skills|$)/)?.[1] ?? "";
      const skillAt = rest.findIndex((r) => /^Unique Skills/.test(r.text)), storyAt = rest.findIndex((r) => /^Description/.test(r.text));
      const abilities = [], bar = single && skillAt >= 0 ? boxes.find((b) => near(b.y2, rest[skillAt].y, 5) && /^Unique Skills$/.test(cellText(b))) : null;
      const sides = bar ? boxes.filter((b) => b.items.length && b.y1 > bar.y2 - 2 && b.y2 < end + 14).sort((a, b) => (Math.abs(a.y1 - b.y1) > 3 ? a.y1 - b.y1 : a.x1 - b.x1)).filter((b, k) => !k || b.x2 - b.x1 < page.width * 0.6 || MARKED.test(cellText(b)) || /^●/.test(cellText(b))).map((b) => b.items) : [];
      let sect = "", open = false;
      const left = Math.min(...rest.map((r) => r.x));
      for (const r of skillAt < 0 || single ? [] : rest.slice(skillAt + 1, storyAt < 0 ? undefined : storyAt)) {
        const tx = clean(r.text);
        if (/^●/.test(tx)) { sect = tx.replace(/^●\s*/, ""); open = false; continue; }
        if (MARKED.test(tx)) { abilities.push({ name: tx.replace(MARKED, "").trim(), kind: MARKS.find(([re]) => re.test(tx))?.[1] ?? "constant", sect, body: [] }); open = true; continue; }
        const a = abilities.at(-1);
        if (!a) { if (!/^none\.?$/i.test(tx)) abilities.push({ name: tx, kind: "constant", sect, body: [] }); continue; }
        if (open && r.x - left < 6) { a.name = joinLines([a.name, tx]); continue; }
        open = false;
        if (!a.body.length || r.x - left > 6) a.body.push([tx]); else a.body.at(-1).push(tx);
      }
      const skills = single ? (skillAt < 0 ? [] : skillsOf(rest.slice(skillAt + 1).flatMap((r) => r.items), page.width / 2, sides)).map((a) => { const cut = splitName(a.name); return cut ? { ...a, name: cut[0], text: [cut[1], a.text === a.name ? "" : a.text].filter(Boolean).join("\n") } : a; }) : abilities.map((a) => { const cut = splitName(a.name); return { name: cut?.[0] ?? a.name.replace(/\s*\/$/, "").trim(), kind: a.kind, text: [a.sect && !/^all sections?$/i.test(a.sect) ? `${a.sect} section only.` : "", cut?.[1] ?? "", ...a.body.map(joinLines)].filter(Boolean).join("\n") || a.name }; });
      const story = sides.length ? paras(rest.slice(skillAt + 1).flatMap((r) => r.items).filter((i) => !sides.some((b) => b.includes(i)) && !H(i))) : storyAt < 0 ? "" : paras(rest.slice(storyAt + 1).filter((r) => !/^Illustration/.test(r.text)).flatMap((r) => r.items));
      for (const lv of levels) {
        const inRow = body.filter((b) => midY(b) > lv.y1 && midY(b) < lv.y2), ys = inRow.filter((b) => /Style/.test(colOf(b))).sort((a, b) => a.y1 - b.y1);
        const get = (y, re) => clean(cellText(body.find((b) => re.test(colOf(b) ?? "") && b.y1 < y && b.y2 > y)));
        const parts = ys.map((b) => { const y = midY(b); return { name: clean(cellText(b)), hit: int(get(y, /^Acc/)), damage: signed(get(y, /^Dam/)), damageText: get(y, /^Dam/), dodge: int(get(y, /^Eva/)), defense: int(get(y, /^Def/)), hp: int(get(y, /^HP/)), mp: int(get(y, /^MP/)) }; });
        if (!parts.length) continue;
        const w = key(main).split(" ")[0], p = w ? parts.findIndex((x) => key(x.name).includes(w)) : 0;
        const y0 = midY(ys[0]);
        if (p > 0) parts.unshift(...parts.splice(p, 1));
        if (single) state.monsters = [...lines].reverse().find((r) => r.y < title.y && r.items.every(H) && monsterClass(r.text) !== "Other")?.text ?? state.monsters;
        out.push({
          kind: "monster", mount: name, name: levels.length > 1 ? `${name} (Level ${int(cellText(lv))})` : name, page: page.num, level: int(cellText(lv)), classType: monsterClass(state.monsters), intelligence: f.Intelligence ?? "", perception: f.Perception ?? "", disposition: "", soulscars: 0, language: f.Language ?? "", habitat: "",
          obscurity: 0, vulnerability: 0, weakness: /^none$/i.test(f["Weak Point"] ?? "") ? "" : f["Weak Point"] ?? "", initiative: 0, move: f["Movement Speed"] ?? "", fortitude: int(get(y0, /^Fort/)), willpower: int(get(y0, /^Will/)), parts, abilities: structuredClone(skills), loot: [], extra: null,
          text: [story, f.Price ? `Price (purchase/rental): ${f.Price}.` : "", f["Appropriate Level"] ? `Appropriate level: ${f["Appropriate Level"]}.` : "", ref ? `${ref[0].toUpperCase()}${ref.slice(1)}.` : ""].filter(Boolean).join("\n"), warnings: [],
        });
      }
      for (const i of [...lines.filter((r) => r.y >= title.y - 1 && r.y < end).flatMap((r) => r.items)]) used.add(i.own);
    });
  }
  return out;
}

const table = (name, page, formula, results) => ({ kind: "table", name, page, formula, results, text: "", warnings: [] });
const pair = (a, b, text) => ({ range: [a * 10 + b, a * 10 + b], text });
/** Dice tables read with two dice: lettered blocks of six rows, a grid of six by six, or two columns of dice. */
export function pairTables(page, items, used, state) {
  const boxes = cellsWith(page, items), text = new Map(boxes.map((b) => [b, clean(cellText(b))])), out = [], lines = (x1, x2) => linesOf(items.filter((i) => i.x >= x1 - 6 && i.x <= x2 + 6 && !i.mark));
  const rowOf = (b) => boxes.filter((c) => near(c.y1, b.y1) && near(c.y2, b.y2) && c.x1 >= b.x1 - 1).sort((a, c) => a.x1 - c.x1);
  const touching = (b) => { const r = [b]; for (const c of rowOf(b).slice(1)) { if (c.x1 - r.at(-1).x2 > 4) break; r.push(c); } return r; };
  const titleOver = (b, x2) => lines(b.x1, x2).filter((r) => r.y < b.y1 + 1 && r.y > b.y1 - 16).at(-1);
  // "1d | 2 | Category"
  for (const b of boxes.filter((c) => text.get(c) === "1d").sort((a, c) => (near(a.x1, c.x1, 60) ? a.y1 - c.y1 : a.x1 - c.x1))) {
    const h = touching(b), span = (text.get(h[1]) ?? "").match(/^([1-6])(?: ?[–-] ?([1-6]))?$/), n = !span ? 0 : span[2] ? Math.ceil(Number(span[1]) / (Number(span[2]) - Number(span[1]) + 1)) : Number(span[1]);
    if (h.length < 3 || !n || !/category/i.test(text.get(h[2]))) continue;
    const t = titleOver(b, h.at(-1).x2);
    if (n === 1 && t && !/^\d/.test(t.text)) { state.pair = table(clean(t.text), page.num, span[2] ? `ceil(1d6 / ${Number(span[2]) - Number(span[1]) + 1}) * 10 + 1d6` : "1d6 * 10 + 1d6", []); out.push(state.pair); t.items.forEach((i) => used.add(i)); }
    if (!state.pair) continue;
    h.forEach((c) => c.items.forEach((i) => used.add(i)));
    let y = b.y2;
    for (let d = 1; d <= 6; d++) {
      const m = boxes.find((c) => near(c.x1, b.x1, 3) && near(c.y1, y, 3) && text.get(c) === String(d));
      if (!m) break;
      const r = touching(m);
      state.pair.results.push(pair(n, d, `${text.get(r[1])} (${text.get(r[2])})`));
      r.forEach((c) => c.items.forEach((i) => used.add(i)));
      y = m.y2;
    }
  }
  // a grid with 1 to 6 over the columns and down the side
  for (const b of boxes.filter((c) => text.get(c) === "1")) {
    const h = touching(b), over = linesOf(items).filter((r) => r.y < b.y1 && /\w Table$/.test(clean(r.text))).at(-1);
    if (h.length !== 6 || h.some((c, i) => text.get(c) !== String(i + 1))) continue;
    const side = boxes.filter((c) => c.x2 < b.x1 + 3 && c.x2 > b.x1 - 6 && c.y1 > b.y2 - 3 && /^[1-6]$/.test(text.get(c))).sort((a, c) => a.y1 - c.y1).slice(0, 6), t = titleOver({ ...b, x1: b.x1 - 40 }, h[5].x2);
    if (side.length !== 6 || !t) continue;
    out.push(table(/^Table [A-Z]$/.test(clean(t.text)) && over ? `${clean(over.text).replace(/ Table$/, "")}: ${clean(t.text)}` : clean(t.text), page.num, "1d6 * 10 + 1d6", side.flatMap((s, i) => h.map((c, k) => pair(i + 1, k + 1, text.get(boxes.find((q) => midX(c) > q.x1 && midX(c) < q.x2 && midY(s) > q.y1 && midY(s) < q.y2 && q.items.length)) ?? "")))));
  }
  // first roll and second roll in columns of their own
  for (const b of boxes.filter((c) => /^1st Roll$/i.test(text.get(c)))) {
    const h = touching(b), t = titleOver(b, h.at(-1).x2), rs = [];
    if (h.length < 3) continue;
    for (const f of boxes.filter((c) => near(c.x1, b.x1, 3) && c.y1 > b.y2 - 3 && /^[1-6]$/.test(text.get(c))).sort((a, c) => a.y1 - c.y1))
      for (const s of boxes.filter((c) => near(c.x1, h[1].x1, 3) && midY(c) > f.y1 && midY(c) < f.y2 && /^[1-6]$/.test(text.get(c))).sort((a, c) => a.y1 - c.y1)) rs.push(pair(Number(text.get(f)), Number(text.get(s)), text.get(touching(s)[1]) ?? ""));
    if (rs.length === 36) out.push(table(clean(t?.text ?? "Table"), page.num, "1d6 * 10 + 1d6", rs));
  }
  return out;
}

/** Short descriptions under the equipment tables: "Name: text" in narrow columns. Returns Map(entry -> text). */
export function captions(page, items, entries, used) {
  const low = items.filter((i) => !used.has(i) && !i.mark && !/^Illustration/.test(i.t)), cols = [], out = new Map();
  for (const l of linesOf(low)) {
    const parts = [];
    for (const i of l.items) { const p = parts.at(-1); if (p && i.x - p.x2 < 20) { p.items.push(i); p.x2 = i.x + i.w; } else parts.push({ x: i.x, x2: i.x + i.w, items: [i] }); }
    for (const p of parts) { const c = cols.find((k) => Math.abs(k.x - p.x) < 22); if (c) c.rows.push(p); else cols.push({ x: p.x, rows: [p] }); }
  }
  for (const c of cols) {
    const all = joinLines(c.rows.map((r) => linesOf(r.items).map((q) => q.text).join(" "))).replace(/[’]/g, "'");
    const at = [];
    for (const e of entries) { const n = e.name.replace(/[’]/g, "'").replace(/ \((?:1H|2H|as a weapon)[^)]*\)$/, ""), k = all.indexOf(`${n}:`); if (k >= 0 && (k === 0 || /[\s.!?]/.test(all[k - 1]))) at.push({ e, k, end: k + n.length + 1 }); }
    if (!at.length) continue;
    const stops = [...new Set([...at.map((a) => a.k), ...[...all.matchAll(/\b(?:SS|[SAB])-Rank [A-Z]/g)].map((m) => m.index), all.length])].sort((a, b) => a - b);
    for (const a of at) out.set(a.e, clean(all.slice(a.end, stops.find((s) => s > a.k))));
    // the text above the first description belongs to the page
    let n = 0;
    const first = Math.min(...at.map((a) => a.k)), lens = c.rows.map((r) => (n += linesOf(r.items).map((q) => q.text).join(" ").length + 1));
    c.rows.forEach((r, k) => { if (lens[k] > first || /^(?:SS|[SAB])-Rank /.test(linesOf(r.items)[0].text)) r.items.forEach((i) => used.add(i)); });
  }
  return out;
}

/** The parts of a page in reading order (items in `broad` belong to something that goes over both columns): full-width bands, and the left and right column between them. [[item]] */
export function columns(page, items, broad = new Set()) {
  const mid = page.width / 2, rows = linesOf(items, 2.6), bands = [];
  let left = 0, right = 0;
  const cut = rows.map((r) => {
    const segs = [];
    for (const i of r.items) { const p = segs.at(-1); if (p && i.x - p.x2 < 8) { p.items.push(i); p.x2 = Math.max(p.x2, i.x + i.w); } else segs.push({ x: i.x, x2: i.x + i.w, items: [i] }); }
    const wide = segs.some((s) => s.x < mid - 8 && s.x2 > mid + 8) || r.items.some((i) => broad.has(i));
    if (!wide) { if (segs.some((s) => s.x2 <= mid + 8 && s.x2 > mid * 0.75)) left++; if (segs.some((s) => s.x >= mid - 8 && s.x < mid * 1.2)) right++; }
    return { items: r.items, segs, wide };
  });
  if (left < 5 || right < 5) return [items];
  for (const r of cut) {
    if (r.wide) { if (bands.at(-1)?.full) bands.at(-1).full.push(...r.items); else bands.push({ full: [...r.items] }); continue; }
    if (!bands.length || bands.at(-1).full) bands.push({ l: [], r: [] });
    for (const s of r.segs) bands.at(-1)[s.x < mid - 8 ? "l" : "r"].push(...s.items);
  }
  return bands.flatMap((b) => (b.full ? [b.full] : [b.l, b.r])).filter((l) => l.length);
}

/** Spells in boxes, two columns to a page: "name | Cost | MP" over "Tar. | Range/Area | Duration | Res.", "Sum. | Type" and "Eff.". */
export function spellBoxes(page, items, H, state, used, levelOf) {
  const boxes = cellsWith(page, items).filter((b) => b.x2 - b.x1 < page.width * 0.6), text = new Map(boxes.map((b) => [b, clean(cellText(b))])), out = [];
  const right = (b) => boxes.filter((c) => c.x1 > b.x2 - 3 && c.x1 < b.x1 + page.width * 0.48 && midY(c) > b.y1 && midY(c) < b.y2 && (c.x1 < page.width / 2) === (b.x1 < page.width / 2)).sort((a, c) => a.x1 - c.x1);
  const labels = boxes.filter((b) => /^Tar\.?$/.test(text.get(b))).sort((a, b) => a.x1 - b.x1 || a.y1 - b.y1);
  for (const l of labels) {
    const costs = boxes.filter((b) => text.get(b) === "Cost" && near(b.y2, l.y1, 5) && b.x1 > l.x1 && b.x1 < l.x1 + page.width * 0.48)[0];
    if (!costs) continue;
    const below = (re, from) => boxes.filter((b) => near(b.x1, l.x1, 5) && b.y1 > from.y1 && re.test(text.get(b))).sort((a, b) => a.y1 - b.y1)[0];
    const sum = below(/^Sum\b/, l), eff = below(/^Eff\b/, sum ?? l);
    if (!eff || eff.y1 - l.y1 > 140) continue;
    const head = items.filter((i) => i.x > l.x1 && i.x < costs.x1 && i.y > costs.y1 - 1 && i.y < costs.y2 + 2), nameItems = head.filter((i) => H(i) && i.s >= 9);
    if (!nameItems.length) continue;
    const { name, needs } = reputationIn(clean(joinLines(linesOf(nameItems).map((r) => r.text))).replace(/[⏩△]\s*/gu, "")), marks = head.map((i) => i.t).join("");
    const mp = text.get(right(costs)[0]) ?? "", row = right(l), next = (r, re) => { const k = r.findIndex((b) => re.test(text.get(b))); return k < 0 ? "" : text.get(r[k + 1]) ?? ""; };
    const area = next(row, /^Range/), cut = area.lastIndexOf("/"), sums = sum ? right(sum) : [];
    const inEff = boxes.filter((b) => b.items.length && b !== eff && b.x1 > eff.x2 - 3 && b.x1 < l.x1 + page.width * 0.48 && b.y1 > eff.y1 - 2 && b.y2 < eff.y2 + 2 && (b.x1 < page.width / 2) === (l.x1 < page.width / 2));
    // a Power Table: a row that starts with "Power", and the values under it
    const p = inEff.find((b) => text.get(b) === "Power"), headRow = p ? inEff.filter((b) => near(b.y1, p.y1) && b.x1 >= p.x1).sort((a, b) => a.x1 - b.x1) : [], valueRow = p ? inEff.filter((b) => near(b.y1, p.y2, 3) && b.x1 >= p.x1 - 2).sort((a, b) => a.x1 - b.x1) : [];
    const nums = valueRow.map((b) => text.get(b)), power = nums.length >= 11 && nums.slice(0, 11).every((n) => /^\d+$/.test(n)) ? nums.map(Number) : null, critText = power ? nums[11] ?? "" : "";
    const inTable = new Set(power ? [...headRow, ...valueRow] : []), rest = inEff.filter((b) => !inTable.has(b)), body = rest.length ? richText(rest) : { text: "", rows: [] };
    const effect = [body.text, ...body.rows.map((r) => r.filter(Boolean).join(" | "))].filter(Boolean).join("\n");
    const crit = "③④⑤⑥⑦⑧⑨⑩⑪⑫".indexOf(critText) + 3 || 0, said = state.said(page, nameItems[0]), school = said.school || state.school || schoolByName(name), level = said.level || levelOf(school, name), heals = !!power && /\b(?:heals?|restores?|recovers?)\b/i.test(effect) && !/\bdamage\b/i.test(effect), minor = /⏩/u.test(marks), prep = /△/u.test(marks);
    out.push({
      kind: "spell", name, page: page.num, school, level: level || 1, mp: int(mp.replace(/^MP/i, "")), target: text.get(row[0]) ?? "", range: cut > 0 ? area.slice(0, cut).trim() : area, format: cut > 0 ? area.slice(cut + 1).replace(/^-$/, "").trim() : "",
      duration: next(row, /^Duration/), resistance: next(row, /^Res/).replace(/\/ /, "/").replace(/^Neg$/i, "Negates").replace(/^Can't$/i, "Cannot be resisted"), attribute: next(sums, /^Type/), power: power?.[0] ?? null, powerTable: power?.slice(1, 11) ?? null, crit: crit >= 3 && critText ? crit : 10, heals, god: school === "priest" ? said.god ?? "" : "", minor, prep,
      text: [[minor ? "It can be cast with a Minor Action." : "", prep ? "It can be used during Combat Preparation." : "", /&/.test(mp) ? `Cost: ${mp}.` : "", needs].filter(Boolean).join(" "), effect].filter(Boolean).join("\n"), warnings: level ? [] : ["The spell level is printed as a picture and is not known for this spell. Set it before importing."],
    });
    for (const i of [...head, ...boxes.filter((b) => b.x1 > l.x1 - 6 && b.x1 < l.x1 + page.width * 0.48 && (b.x1 < page.width / 2) === (l.x1 < page.width / 2) && b.y1 > costs.y1 - 3 && b.y2 < eff.y2 + 3).flatMap((b) => b.items)]) used.add(i);
  }
  return out;
}
