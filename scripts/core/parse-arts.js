/**
 * Class abilities printed as boxes with labelled cells: techniques, spellsongs, finales, stunts, evocations, aspects,
 * stratagems, essence weavings, infusions, and the secrets that fighting schools teach.
 */
import { cellsWith, cellText, linesOf, paras } from "./parse-rulebook.js";
import { clean, int, joinLines, key } from "./util.js";

const near = (a, b, d = 2) => Math.abs(a - b) < d;
const LABELS = {
  cost: /^cost$/, needs: /^(?:prer|prerequisites?|premise)$/, target: /^(?:tar|target)$/, range: /^range ?area$/, duration: /^(?:dur|duration)$/, resistance: /^(?:res|resistance)$/, attribute: /^type$/, summary: /^(?:sum|summary)$/, text: /^(?:eff|effect)$/,
  cards: /^cards?$/, mounts: /^compatible$/, part: /^(?:area|appl section)$/, human: /^human form$/, singing: /^singing$/, pet: /^pet$/, condition: /^(?:effect|eff) (?:condition|con)$/, base: /^base rhythm$/, flourish: /^flourish value$/, extra: /^extra rhythm$/, rhythm: /^(?:rhythm|rh) cost$/,
  rank: /^rank$/, edge: /^edge cost$/, gain: /^edge accumulation$/, use: /^use$/, applies: /^appl(?:ies)?$/, risk: /^risk$/, limit: /^equip limit$/, reputation: /^required reputation$/,
};
const labelOf = (t) => { const k = key(t); return k.length > 20 ? "" : Object.keys(LABELS).find((n) => LABELS[n].test(k)) ?? ""; };
const KIND = { Enhancer: "technique", Bard: "song", Rider: "stunt", Alchemist: "evocation", Geomancer: "aspect", Tactician: "tactic", "Dark Hunter": "essence", Heritor: "infusion" };

/** The class ability a heading announces: "5th Level Bard Required", "Drake Exclusive Infusions Gained From 1st Level". */
export function artHeading(text) {
  const need = text.match(/^(\d+)(?:st|nd|rd|th) Level (.+?) Required$/i);
  if (need) { const cls = Object.keys(KIND).find((k) => key(need[2]).startsWith(key(k))); return cls ? { type: KIND[cls], cls, level: Number(need[1]) } : null; }
  const inf = text.match(/^(.+?)(?: Exclusive)? Infusions Gained From (\d+)/i);
  return inf ? { type: "infusion", cls: "Heritor", level: Number(inf[2]), race: /^common$/i.test(inf[1]) ? "" : inf[1] } : null;
}

const MARKS = /^[►🗨⏩△◯○〇\s]+/u;
const rhythm = (t) => ({ up: int(t.match(/⮭\s*(\d+)/)?.[1]), down: int(t.match(/⮯\s*(\d+)/)?.[1]), charm: int(t.match(/[♡♥]\s*(\d+)/u)?.[1]) });

/** Read the boxes of a page. `said(page, item)` tells what the headings above a place announce. */
export function arts(page, items, H, said, used) {
  const boxes = cellsWith(page, items).filter((b) => b.items.length), text = new Map(boxes.map((b) => [b, clean(cellText(b))])), label = new Map(boxes.map((b) => [b, labelOf(text.get(b))])), out = [];
  const half = (b) => (page.width > 500 && b.x1 >= page.width / 2 - 14 ? 1 : 0);
  for (const eff of boxes.filter((b) => label.get(b) === "text")) {
    // the rows above, as long as they touch and begin at the same margin
    const col = boxes.filter((b) => near(b.x1, eff.x1, 7) && b.y1 < eff.y1 - 1).sort((a, b) => b.y1 - a.y1), rows = [eff];
    for (const b of col) { if (b.y1 >= rows.at(-1).y1 - 1) continue; if (rows.at(-1).y1 - b.y2 > 5 || !label.get(b)) break; rows.push(b); }
    const top = rows.at(-1);
    if (rows.length < 2) continue;
    const right = Math.max(...boxes.filter((b) => b.y1 >= top.y1 - 2 && b.y2 <= eff.y2 + 2 && half(b) === half(eff)).map((b) => b.x2));
    // the name stands over the first row, with a value or two at its right
    const names = [], plain = Math.min(...eff.items.map((i) => i.s), ...boxes.filter((b) => b.x1 > eff.x2 - 3 && b.y1 > eff.y1 - 2 && b.y2 < eff.y2 + 2).flatMap((b) => b.items.map((i) => i.s))), title = (i) => i.s > plain + 0.8 && i.s < 13;
    const over = items.filter((i) => i.y < top.y1 + 2 && i.y > top.y1 - 46 && i.x > eff.x1 - 6 && i.x < right + 4), own = boxes.filter((b) => !label.get(b) && near(b.y2, top.y1, 5) && b.x1 < eff.x2 + 12 && half(b) === half(eff) && b.items.some((i) => title(i) && /\p{L}/u.test(i.t))).sort((p, q) => p.x1 - q.x1)[0];
    let edge = top.y1 + 3;
    if (own) names.push(...linesOf(over.filter((i) => i.y > own.y1 && i.y < own.y2 + 2)));
    else for (const r of linesOf(over).reverse()) { if (!r.items.some((i) => title(i) && /\p{L}/u.test(i.t)) || edge - r.y > 24 || r.items.some((i) => i.s >= 13) || / Required$/.test(r.text)) break; names.unshift(r); edge = r.y; }
    if (!names.length) continue;
    // variants of a secret share one box: their names stand in rows of their own above it
    const variants = linesOf(names.flatMap((r) => r.items)).filter((r) => /Required Reputation/.test(r.text));
    if (variants.length) for (const r of linesOf(over).filter((r) => r.y < variants[0].y - 4 && /Required Reputation/.test(r.text)).reverse()) { if (variants[0].y - r.y > 20) break; variants.unshift(r); }
    const headRow = names.flatMap((r) => r.items), headBoxes = boxes.filter((b) => b.items.some((i) => headRow.includes(i)) && b.y1 < top.y1 - 1), inner = headBoxes.filter((b) => label.get(b)).sort((a, b) => a.x1 - b.x1);
    const nameX = inner[0]?.x1 ?? Infinity, values = new Set(headBoxes.filter((b) => b.x1 >= nameX - 1).flatMap((b) => b.items));
    const nameItems = (own ? own.items : headRow).filter((i) => i.x < nameX - 1 && !values.has(i) && !boxes.some((b) => label.get(b) && b.items.includes(i)));
    const lines = linesOf(nameItems).filter((r) => r.items.some(title));
    if (!lines.length) continue;
    const f = {};
    const take = (list) => list.forEach((b, n) => { const l = label.get(b); if (!l) return; const v = []; for (const c of list.slice(n + 1)) { if (label.get(c)) break; v.push(c); } f[l] ??= clean(v.map((c) => text.get(c)).join(" ")); });
    take([...headBoxes].filter((b) => b.x1 >= nameX - 1).sort((a, b) => a.x1 - b.x1));
    for (const r of rows.slice(1)) take(boxes.filter((b) => b.x1 >= r.x1 - 1 && b.x1 < right && half(b) === half(eff) && (b.y1 + b.y2) / 2 > r.y1 - 1 && (b.y1 + b.y2) / 2 < r.y2 + 1).sort((a, b) => a.x1 - b.x1));
    const inside = boxes.filter((b) => b.x1 > eff.x2 - 3 && b.x2 <= right + 3 && b.y1 > eff.y1 - 2 && b.y2 < eff.y2 + 2);
    // a Power Table in the text: "Power 3 4 ... 12" over its values
    const grid = [];
    for (const b of inside.filter((b) => b.y2 - b.y1 < 26 && b.x2 - b.x1 < (right - eff.x2) * 0.5).sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1)) { const r = grid.at(-1); if (r && near(r[0].y1, b.y1, 3)) r.push(b); else grid.push([b]); }
    const small = new Set(grid.flat()), body = inside.filter((b) => !small.has(b)).sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);
    const words = grid.map((r) => r.map((b) => text.get(b))), at = words.findIndex((r) => r.includes("3") || r.includes("③")), v = at >= 0 ? words[at + 1] ?? [] : [], from = at >= 0 ? words[at].findIndex((w) => /^power$/i.test(w)) : -1;
    const one = at >= 0 && words.length - at === 2 && v.slice(from, from + 11).every((n) => /^\d+$/.test(n)) && v.length >= 11, critText = one ? v[from + 11] ?? "" : "", ring = "③④⑤⑥⑦⑧⑨⑩⑪⑫".indexOf(critText || "?"), crit = ring >= 0 ? ring + 3 : int(critText) || 10;
    const said_ = said(page, lines[0].items[0]), marks = headRow.map((i) => i.t).join("");
    const effect = [body.map((b) => paras(b.items)).join("\n"), one ? "" : words.map((r) => r.join(" | ")).join("\n")].filter(Boolean).join("\n");
    const act = { minor: /⏩/u.test(marks), prep: /△/u.test(marks), major: /►/u.test(marks), declared: /🗨/u.test(marks) }, base = { page: page.num, warnings: [], text: effect };
    const list = said_.art && !f.reputation ? [{ name: joinLines(lines.map((r) => r.text)), info: said_.art }] : f.reputation !== undefined ? variants.map((r) => ({ name: r.text, needs: int(r.text.match(/Required Reputation\s*(\d+)/)?.[1] ?? f.reputation) })) : [];
    if (!list.length || !effect) continue;
    for (const { name, info, needs } of list) {
      const n = clean(name.replace(MARKS, "").replace(/\s*Required Reputation.*$/i, "").replace(/[⏩△►]/gu, ""));
      if (!n) continue;
      if (!info) { out.push({ kind: "feat", name: n, ...base, prereq: /^none$|^-$/i.test(f.needs ?? "") ? "" : f.needs ?? "", use: f.use === "-" ? "" : f.use ?? "", applies: f.applies === "-" ? "" : f.applies ?? "", risk: /^none$|^-$/i.test(f.risk ?? "") ? "" : f.risk ?? "", learned: false, summary: f.summary ?? "", secret: true, reputation: needs, limit: /^none$|^-$/i.test(f.limit ?? "") ? "" : f.limit ?? "", secretType: f.attribute ?? "" }); continue; }
      const type = info.type === "song" && /^finale\b/i.test(n) ? "finale" : info.type;
      if (type === "technique") { out.push({ kind: "technique", name: n, ...base, level: info.level, mp: 3, duration: f.duration ?? "", summary: f.summary ?? "", prep: act.prep }); continue; }
      const e = { kind: "art", artType: type, name: n, ...base, level: info.level, needs: /^none$|^-$/i.test(f.needs ?? "") ? "" : f.needs ?? "", cost: f.cost ?? f.edge ?? f.rhythm ?? "", target: f.target ?? "", range: f.range ?? "", duration: f.duration ?? "", resistance: f.resistance ?? "", attribute: f.attribute === "-" ? "" : f.attribute ?? "", summary: f.summary ?? "", ...act,
        ...(one ? { power: int(v[from]), powerTable: v.slice(from + 1, from + 11).map(Number), crit, heals: /none|n\/a/i.test(critText) } : {}) };
      if (type === "song" || type === "finale") Object.assign(e, { singing: f.singing ?? "", pet: f.pet ?? "", condition: /^none$/i.test(f.condition ?? "") ? "" : f.condition ?? "", flourish: int(f.flourish), base: rhythm(f.base ?? ""), extra: rhythm(f.extra ?? ""), rhythmCost: rhythm(f.rhythm ?? "") });
      if (type === "stunt") Object.assign(e, { mounts: f.mounts ?? "", part: f.part ?? "" });
      if (type === "infusion") Object.assign(e, { race: info.race ?? "", part: f.part ?? "", human: f.human ?? "" });
      if (type === "evocation") e.cards = f.cards ?? "";
      if (type === "tactic") Object.assign(e, { line: f.attribute ?? "", rank: f.rank ?? "", gain: f.gain ?? "", attribute: "" });
      out.push(e);
    }
    for (const i of [...headRow, ...variants.flatMap((r) => r.items), ...boxes.filter((b) => b.x1 >= eff.x1 - 3 && b.x2 <= right + 3 && b.y1 >= top.y1 - 2 && b.y2 <= eff.y2 + 2).flatMap((b) => b.items)]) used.add(i);
  }
  return out;
}
