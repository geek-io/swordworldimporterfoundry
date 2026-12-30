/** The people of a book: portraits with a few lines about them, Fellows with their action chart, and adventurers printed with their values. */
import { cellsWith, cellText, linesOf } from "./parse-rulebook.js";
import { fontFamily } from "./layout.js";
import { ABILITIES, classInfo } from "./kinds.js";
import { clean, esc, int, joinLines, key } from "./util.js";

const GENDER = "Male|Female|Unknown|None|Genderless|Neutral|Man|Woman|Other|Neither|Both";
const WHO = new RegExp(`\\(\\s*([^()/]{2,48}?)\\s*/\\s*(${GENDER})\\s*/\\s*([^()]*?)\\s*(?:\\)|$)`, "i");
const raceOf = (t) => clean(t).replace(/^all are\s+/i, "").replace(/s$/, (m, at, all) => (/^kobolds|goblins/i.test(all) ? "" : m));

/** Paragraphs of a text that may run beside a portrait: only a step to the right opens a new one. */
function paragraphsOf(rows) {
  const out = [];
  let prev = null, opened = NaN, right = Math.max(...rows.map((r) => r.x2));
  for (const r of rows) {
    const step = prev ? r.x - prev.x : 9;
    if (!prev || step > 4.5 && step < 40 || Math.abs(step) < 3 && Math.abs(r.x - opened) < 1 && prev.x2 < right - 30 || r.y < prev.y - 40 && step > 4.5 && step < 40) { out.push([r.text]); opened = r.x; } else out.at(-1).push(r.text);
    prev = r;
  }
  return out.map(joinLines).join("\n");
}

/** Places without text that run down the page: they divide it into columns. */
function gutters(page, items) {
  const out = [];
  for (let x = page.width * 0.14; x < page.width * 0.86; x += 2) {
    const n = items.filter((i) => i.x < x && i.x + i.w > x).length;
    if (n > Math.max(1, items.length * 0.004)) continue;
    if (out.length && x - out.at(-1)[1] <= 2) out.at(-1)[1] = x; else out.push([x, x]);
  }
  return out.filter(([a, b]) => b - a >= 4).map(([a, b]) => (a + b) / 2);
}

/** "Name (Human/Male/17 years old)" and what is told about the person, by columns. */
export function profiles(page, items) {
  const top = Math.max(0, ...items.filter((i) => i.s > 15 && i.y < page.height * 0.25).map((i) => i.y + 30)), body = items.filter((i) => i.y > top && i.s < 16);
  if (!body.some((i) => /\//.test(i.t))) return [];
  const cuts = [0, ...gutters(page, body), page.width], cols = cuts.slice(1).map((x2, n) => ({ x: cuts[n], x2, rows: linesOf(body.filter((i) => i.x + i.w / 2 >= cuts[n] && i.x + i.w / 2 < x2), 2) })).filter((c) => c.rows.length);
  const heads = [], main = new Map();
  for (const i of body) main.set(fontFamily(i.f), (main.get(fontFamily(i.f)) ?? 0) + i.t.length);
  const text = [...main].sort((a, b) => b[1] - a[1])[0]?.[0], size = Math.max(...body.filter((i) => fontFamily(i.f) === text && i.t.length > 12).slice(0, 40).map((i) => i.s).sort((a, b) => a - b).slice(0, 20)), title = (r) => r.items.filter((i) => /\p{L}/u.test(i.t)).every((i) => fontFamily(i.f) !== text) && r.text.length < 60;
  cols.forEach((col, c) => col.rows.forEach((r, n) => {
    if (!r.text.includes("(")) return;
    // the line may be broken before the age
    const two = /\)/.test(r.text.slice(r.text.lastIndexOf("("))) ? r.text : joinLines([r.text, col.rows[n + 1]?.text ?? ""]), m = two.match(WHO);
    if (!m || two.length - (m.index + m[0].length) > 3) return;
    const before = clean(two.slice(0, m.index)), names = [];
    let from = n;
    if (before) { const lead = r.items.filter((i) => i.x < r.items.find((q) => q.t.includes("("))?.x && /\p{L}/u.test(i.t)); if (before.length > 60 || !lead.length || !lead.every((i) => fontFamily(i.f) !== text || i.s > size + 0.8)) return; names.push(before); }
    else {
      for (let k = n - 1; k >= 0 && names.length < 4 && col.rows[k + 1].y - col.rows[k].y < 25; k--) { if (!title(col.rows[k])) break; names.unshift(col.rows[k].text); from = k; }
      // a heading that is a picture is known from its bookmark
      const mark = names.length ? null : (page.marks ?? []).filter((q) => q.y < r.y && r.y - q.y < 46 && q.x >= col.x - 8 && q.x < col.x2 && q.level > 0).at(-1);
      if (mark) names.push(mark.text);
      if (!names.length) return;
    }
    heads.push({ c, n: from, end: n + (two === r.text ? 1 : 2), col, y: col.rows[from].y, names, race: raceOf(m[1]), gender: m[2], age: clean(m[3]), size: r.items[0].s });
  }));
  const out = [];
  // a person can take a strip of the page over all of its columns
  const strips = cols.length > 2 && heads.every((h) => h.c === 0);
  heads.forEach((h, k) => {
    const next = heads[k + 1], rows = strips ? cols.map((col, c) => (c ? col.rows.filter((r) => r.y >= h.y - 4 && r.y < (next?.y ?? Infinity) - 4) : col.rows.slice(h.end, next?.n))) : [];
    if (!strips) for (let c = h.c; c < cols.length && c <= h.c + 1; c++) {
      const from = c === h.c ? h.end : 0, stop = next?.c === c ? next.n : c > h.c && !next ? 0 : cols[c].rows.length;
      // text goes on in the next column only below a page-long one
      if (c > h.c && !(next && next.c === c && next.n > 0 && cols[h.c].rows.at(-1).y > page.height * 0.8)) break;
      let list = cols[c].rows.slice(from, stop);
      const head = list.findIndex((r, n) => (c > h.c || n > 1) && r.items.every((i) => i.s > 10.5 && fontFamily(i.f) !== text));
      if (head >= 0) list = list.slice(0, head);
      rows.push(list);
      if (head >= 0 || next?.c === c) break;
    }
    const lines = h.names.map((n) => clean(n.replace(/^\[\d+\]\s*/, "").replace(/^[▼■◆●◯]\s*/u, ""))).filter(Boolean), nick = lines.filter((l) => /^["“].*["”]$/.test(l)), rest = lines.filter((l) => !nick.includes(l));
    // "[3] Librarian" over ""Library Ghost" Ulfa" over the race
    const job = /^\[\d+\]/.test(h.names[0]) ? rest.shift() : "", full = clean(joinLines(rest) || nick.join(" ")), inline = full.match(/^(?:Daughter )?["“](.+?)["”]\s+(.+)$/), tail = full.match(/^(.+?),\s*"(.+?)"$/), name = inline?.[2] ?? tail?.[1] ?? full;
    if (tail) nick.push(tail[2]);
    if (inline) nick.push(inline[1]);
    const words = rows.map((l) => paragraphsOf(l.filter((r) => !/^Illustration by/i.test(r.text)))).join("\n").replace(/[▼■]\s*/gu, "");
    if (!name || name.length > 60 || words.length < 60 || /\d{2,}\/|^[^\p{L}"]|^(?:The|A|In|She|He|It) /u.test(name)) return;
    const box = [cols[h.c].x, h.y - 6, cols[h.c].x2, next?.c === h.c ? next.y - 8 : page.height * 0.96], whole = page.width * page.height;
    const pic = (page.pics ?? []).filter((b) => (b[0] + b[2]) / 2 > box[0] && (b[0] + b[2]) / 2 < box[2] && (b[1] + b[3]) / 2 > box[1] && (b[1] + b[3]) / 2 < box[3] && b[2] - b[0] > 40 && b[3] - b[1] > 40 && (b[2] - b[0]) * (b[3] - b[1]) < whole * 0.3).sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0];
    out.push({ kind: "npc", name, nick: clean(nick.join(" ").replace(/["“”]/g, "")), job, race: h.race, gender: h.gender, age: h.age, page: page.num, text: words, warnings: [], ...(pic ? { art: { page: page.num, crop: pic.slice(0, 4), face: true } } : {}) });
  });
  return out;
}

const FELLOW = /Race:\s*(.+?)\s*Gender:\s*(.+?)\s*Age:\s*(.+?)\s*Adventurer Level:\s*(\d+)(?:\s*MP:\s*(\d+))?/;
/** Fellows: a name over "Race: ... Adventurer Level: ...", with the action chart below. */
export function fellows(page, items) {
  const rows = linesOf(items), at = rows.map((r, n) => ({ n, m: joinLines([r.text, rows[n + 1]?.text ?? ""]).match(FELLOW), r })).filter((x) => x.m && /^Race:/.test(x.r.text) && x.n > 0);
  const cells = cellsWith(page, items);
  return at.map(({ n, m }, k) => {
    const printed = clean(rows[n - 1].text.replace(/^Name:\s*/i, "").replace(/\s*\(see p\..*$/i, "")), quoted = printed.match(/^"(.+?)"\s+(.+)$/), name = quoted?.[2] ?? printed, end = at[k + 1] ? rows[at[k + 1].n - 1].y - 2 : Infinity, mine = rows.slice(n + 1).filter((r) => r.y < end), grid = cells.filter((c) => c.y1 > rows[n].y && c.y2 < end && c.items.length), html = [], done = new Set();
    // rows of cells become tables, the rest stays text
    const lines = [];
    for (const c of grid.sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1)) { const l = lines.find((q) => Math.abs(q[0].y1 - c.y1) < 3); if (l) l.push(c); else lines.push([c]); }
    let table = [];
    const flush = () => { if (table.length) html.push({ y: table[0][0].y1, h: `<table><tbody>${table.map((l) => `<tr>${l.sort((a, b) => a.x1 - b.x1).map((c) => `<td>${esc(cellText(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>` }); table = []; };
    for (const l of lines) { if (l.length < 3) continue; if (table.length && l[0].y1 - table.at(-1)[0].y2 > 8) flush(); table.push(l); l.forEach((c) => c.items.forEach((i) => done.add(i))); }
    flush();
    for (const r of mine) { const left = r.items.filter((i) => !done.has(i)); if (left.length) html.push({ y: r.y, h: `<p>${esc(linesOf(left)[0].text)}</p>` }); }
    const words = mine.map((r) => r.text).join("\n");
    return { kind: "npc", name, nick: quoted?.[1] ?? "", race: clean(m[1]), gender: clean(m[2]), age: clean(m[3]), level: int(m[4]), mp: int(m[5]), classes: words.match(/Classes:\s*(.+?)\s*(?:Languages?:|\n)/)?.[1] ?? "", languages: words.match(/Languages?:\s*(.+)/)?.[1] ?? "", fellow: true, page: page.num, text: "", html: html.sort((a, b) => a.y - b.y).map((x) => x.h).join(""), warnings: [] };
  }).filter((e) => e.name && e.name.length < 60);
}

const ABILITY = Object.entries({ ...ABILITIES, mnd: "Sp[ir]?it?it|Spirit", str: "Stren(?:gth|ght)" });
const split = (t) => clean(t).split(/\s*,\s*/).map((w) => w.replace(/^\[|\]$/g, "").trim()).filter((w) => w && !/^(?:none|nothing|-)$/i.test(w));
/** Adventurers printed with their values: "Hugo (Human/Male/17 years old) Adventurer Level: 5" over scores, classes, feats and gear. */
export function adventurers(page, items) {
  const rows = linesOf(items), heads = rows.map((r, n) => ({ n, m: r.text.match(/^(.+?)\s*\(\s*((?:[^()/]|\([^()]*\))+)\/([^()/]+)\/([^()]+)\)\s*[◆●]?\s*Adventurer Level:\s*(\d+)(?:.*?Background:\s*(.+))?/u) })).filter((x) => x.m);
  return heads.map(({ n, m }, k) => {
    const lines = rows.slice(n + 1, heads[k + 1]?.n ?? rows.length), all = lines.map((r) => r.text).join("\n").replace(/[◆●]\s*/gu, "◆"), abilities = {}, warnings = [];
    for (const [id, l] of ABILITY) { const v = all.match(new RegExp(`(?:${l})\\s*:?\\s*(\\d+)\\s*(?:\\+(\\d+))?`, "i")); abilities[id] = v ? int(v[1]) + int(v[2]) : 0; }
    if (Object.values(abilities).filter(Boolean).length < 6) return null;
    // values stand after a label with a colon, or on the line below a label
    const under = (re) => { const i = lines.findIndex((r) => re.test(r.text)); return i < 0 ? "" : lines[i + 1]?.text ?? ""; };
    const after = (re, stop) => all.match(new RegExp(`◆(?:${re})\\s*:\\s*([\\s\\S]*?)(?=${stop}|◆|$)`, "i"))?.[1]?.replace(/\n/g, " ") ?? "";
    const classText = after("Classes", "$^") || under(/^Class/), feats = after("Combat Feats", "$^") || under(/^Combat Feats$/);
    const weapons = after("Weapon", "\\sAccuracy") || under(/^Weapons?$/);
    let armor = after("Armor", "\\sEvasion"), other = after("Notable Equipment", "$^");
    const both = lines.findIndex((r) => /^Armor\b.*Notable equipment/i.test(r.text));
    if (both >= 0 && lines[both + 1]) { const cut = lines[both].items.find((i) => /^Notable/i.test(i.t.trim()))?.x ?? page.width; const part = (f) => linesOf(lines[both + 1].items.filter(f))[0]?.text ?? ""; armor = part((i) => i.x < cut - 2); other = part((i) => i.x >= cut - 2); }
    const god = classText.match(/Priest\s*\d+\s*\((\p{L}+)\)|Priest\s*\((\p{L}+)\)/u), classes = [...classText.matchAll(/([\p{L} ]+?)\s*(?:\([^)]*\)\s*)?(\d+)/gu)].map((c) => ({ name: classInfo(c[1])?.name ?? clean(c[1]), level: Number(c[2]) }));
    if (!classes.length) return null;
    const printed = clean(m[1]), quoted = printed.match(/^"(.+?)"\s+(.+)$/);
    return {
      kind: "character", name: quoted?.[2] ?? printed, nick: quoted?.[1] ?? "", race: clean(m[2]), page: page.num, abilities, classes, languages: [], feats: split(feats), hp: int(all.match(/HP\s*(\d+)/)?.[1]), mp: int(all.match(/MP\s*(\d+)/)?.[1]), money: 0,
      equipment: [...split(weapons), ...split(armor.replace(/\+(?=\p{L})/gu, ", "))].map((w) => w.replace(/\s*[+＋]\d+\b/, "")), inventory: split(other).map((x) => { const q = x.match(/^(.*?)\s*x\s*(\d+)$/i); return { name: q?.[1] ?? x, qty: q ? Number(q[2]) : 1 }; }),
      text: [`${clean(m[2])}, ${clean(m[3])}, ${clean(m[4])}. Adventurer level ${m[5]}.${m[6] ? ` Background: ${clean(m[6])}.` : ""}`, weapons && `Weapons: ${clean(weapons)}.`, armor && `Armor: ${clean(armor)}.`].filter(Boolean).join("\n"), ...(god ? { god: god[1] ?? god[2] } : {}), learnsSpells: true, printed: true, warnings,
    };
  }).filter(Boolean);
}

/** Everyone on the pages. A person who is described twice is kept once, with the longer text. */
export function people(pages, contentOf) {
  const out = new Map();
  for (const page of pages) {
    const items = contentOf(page);
    let found = [];
    try { found = [...adventurers(page, items), ...fellows(page, items), ...profiles(page, items)]; } catch (err) { console.warn(`Sword World importer | people on page ${page.num}`, err); }
    for (const e of found) { const k = `${e.kind}|${key(e.name)}${e.fellow ? "|f" : ""}`, old = out.get(k); if (!old || (e.text ?? "").length > (old.text ?? "").length) out.set(k, { ...e, art: e.art ?? old?.art }); }
  }
  // a Fellow who also has a portrait is one person
  for (const e of [...out.values()]) if (e.kind === "character") { const p = out.get(`npc|${key(e.name)}`); if (p) { e.art ??= p.art; out.delete(`npc|${key(e.name)}`); } }
  for (const [k, e] of out) if (e.fellow) { const p = out.get(k.slice(0, -2)); if (p) { Object.assign(p, { ...e, text: p.text, art: p.art, nick: p.nick }); out.delete(k); } }
  return [...out.values()].map((e) => { if (!e.art) delete e.art; return e; });
}
