/**
 * Fixed-layout sheets: pregenerated character sheets with their equipment cards, and monster data pages.
 * Values are found by their position next to a printed label, not by fixed coordinates.
 */
import { segments, contentItems, fontFamily } from "./layout.js";
import { clean, int, key, titleCase, joinLines } from "./util.js";

const mid = (i) => i.x + i.w / 2;
const isInt = (t) => /^[+-]?\d{1,3}$/.test(clean(t));

/** Nearest item that passes `ok`, inside a window around the label. dy > 0 looks below. */
function near(items, label, ok, { dx = 24, up = 0, down = 30 } = {}) {
  let best = null, score = Infinity;
  for (const i of items) {
    if (i === label || !ok(i)) continue;
    const ddx = Math.abs(mid(i) - mid(label)), dy = i.y - label.y;
    if (ddx > dx || dy < -up || dy > down) continue;
    const s = ddx + Math.abs(dy) * 0.6;
    if (s < score) { score = s; best = i; }
  }
  return best;
}

export const isCharacterSheet = (page) => {
  const t = new Set(page.items.map((i) => key(i.t)));
  return ["max hp", "dexterity", "agility", "vitality", "inventory"].every((k) => t.has(k)) && page.items.some((i) => /^\/.+\/$/.test(clean(i.t)));
};
export const isMonsterSheet = (page) => {
  const t = new Set(page.items.map((i) => key(i.t)));
  return t.has("attack method") && t.has("level") && t.has("hp") && [...t].some((k) => k.startsWith("obscurity"));
};

const CATEGORY = [
  [/martial|boots|grapple|knuckle/, "grapple", "blow"], [/throw/, "throw", "blade"], [/crossbow/, "crossbow", "blade"], [/bow/, "bow", "blade"], [/gun/, "gun", "blow"],
  [/warhammer|hammer/, "warhammer", "blow"], [/sword|blade/, "sword", "blade"], [/axe/, "axe", "blade"], [/spear|lance/, "spear", "blade"], [/mace/, "mace", "blow"], [/staff|stave|staves|rod/, "staff", "blow"], [/flail/, "flail", "blow"],
];
/** System weapon category and damage type for a printed category word. */
export function weaponCategory(text) {
  const k = key(text);
  const hit = CATEGORY.find(([re]) => re.test(k));
  return hit ? { category: hit[1], weaponType: hit[2] } : { category: "sword", weaponType: "blade" };
}

/** Power Table inside a card: 2..12 header items and the ten or eleven results below them. */
function cardTable(items) {
  for (const two of items.filter((i) => clean(i.t) === "2")) {
    const head = items.filter((i) => Math.abs(i.y - two.y) < 2 && i.x >= two.x && isInt(i.t)).sort((a, b) => a.x - b.x);
    if (head.map((i) => clean(i.t)).join() !== "2,3,4,5,6,7,8,9,10,11,12") continue;
    const values = head.slice(1).map((h) => near(items, h, (i) => isInt(i.t) && i.y > h.y + 4, { dx: 7, down: 16 }));
    if (values.every(Boolean)) return { values: values.map((v) => int(v.t)), cells: head.map((h) => ({ n: int(h.t), x: h.x, y: h.y, w: h.w, s: h.s })) };
  }
  return null;
}

/** One pregenerated character page: the character plus the equipment printed on the cards. */
export function parseCharacterSheet(page) {
  const items = contentItems(page).map((i) => ({ ...i, t: clean(i.t) }));
  const find = (k) => items.find((i) => key(i.t) === k);
  const big = (min) => (i) => i.s >= min && isInt(i.t);
  const at = (label, opt, min = 12) => { const l = find(label); const v = l && near(items, l, big(min), opt); return v ? int(v.t) : null; };
  const warnings = [], gear = [];
  const race = titleCase(items.find((i) => /^\/.+\/$/.test(i.t)).t.replace(/\//g, ""));

  const abilities = {};
  for (const [k, label] of Object.entries({ dex: "dexterity", agi: "agility", str: "strength", vit: "vitality", int: "intelligence", mnd: "spirit" })) {
    abilities[k] = at(label, { dx: 20, up: 15, down: 2 }, 17);
    if (abilities[k] === null) { abilities[k] = 0; warnings.push(`Ability score "${label}" was not found.`); }
  }

  // two short lists on the left: classes with a level, languages with talk / read marks
  const listUnder = (head, endY) => {
    const h = items.find((i) => key(i.t) === head && fontFamily(i.f) !== "GaramondPremrPro") ?? find(head);
    if (!h) return [];
    return items.filter((i) => Math.abs(i.x - h.x) < 12 && i.y > h.y + 4 && i.y < endY && i.s >= 8 && /\p{L}/u.test(i.t)).sort((a, b) => a.y - b.y);
  };
  const lang = items.find((i) => /^languages$/i.test(i.t));
  const mpLabel = find("mp");
  const classes = listUnder("classes", lang?.y ?? Infinity).map((c) => ({
    name: titleCase(c.t.replace(/\b\p{Ll}/gu, (x) => x.toUpperCase())),
    level: int(items.find((i) => Math.abs(i.y - c.y) < 3 && i.x > c.x + 20 && i.x < c.x + 90 && isInt(i.t))?.t, 1),
  }));
  const marks = items.filter((i) => /^talk\s*read$/i.test(i.t))[0];
  const languages = listUnder("languages", mpLabel?.y ? mpLabel.y - 5 : Infinity).map((l) => {
    const xs = items.filter((i) => /^x$/i.test(i.t) && Math.abs(i.y - l.y) < 3).map(mid);
    const split = marks ? marks.x + marks.w * 0.52 : 170;
    return { name: l.t.replace(/\s*–\s*/, " - "), talk: xs.some((x) => x < split), read: xs.some((x) => x >= split) };
  });

  // ability and feat boxes
  const box = (label) => {
    const l = find(label);
    if (!l) return [];
    const list = items.filter((i) => i.y > l.y + 4 && i.y < l.y + 32 && i.x > l.x - 12 && i.x < l.x + 66 && i.s < 7).sort((a, b) => a.y - b.y || a.x - b.x);
    const text = clean(list.filter((i) => !/hirakaku/i.test(i.f)).map((i) => i.t).join(" "));
    return /\[/.test(text) ? [...text.matchAll(/\[([^\]]+)\]|([A-Z][^[\]]+)/g)].map((m) => clean(m[1] ?? m[2])) : text ? [text] : [];
  };

  // weapon and consumable cards under the sheet: one block per large title
  const titles = items.filter((i) => i.s > 13 && i.s < 15 && /\p{L}{3}/u.test(i.t) && i.x > page.width * 0.28 && i.x < page.width * 0.4 && i.y > page.height * 0.5).sort((a, b) => a.y - b.y);
  titles.forEach((t, n) => {
    const y2 = Math.min(titles[n + 1]?.y ?? Infinity, t.y + 86) - 4;
    const block = items.filter((i) => i.y >= t.y - 4 && i.y < y2 && i.x < page.width * 0.66);
    const kind = clean(block.filter((i) => i.x < page.width * 0.16 && i.s > 11 && /\p{L}/u.test(i.t)).map((i) => i.t).join(" "));
    const acc = block.find((i) => key(i.t) === "accuracy" && i.x < t.x), dmg = block.find((i) => key(i.t) === "damage" && i.x > t.x);
    const pow = block.find((i) => key(i.t) === "power" && i.x > t.x - 6);
    const notes = block.filter((i) => i.x > t.x - 4 && i.s > 7 && i.s < 9.5 && !isInt(i.t) && i.y > t.y + 6).sort((a, b) => a.y - b.y || a.x - b.x);
    const price = block.filter((i) => isInt(i.t) || /^\d{1,3}(,\d{3})+$/.test(i.t)).filter((i) => i.s > 7 && i.s < 9 && i.x < t.x + 40 && i.y > t.y + 34 && /med|regular/i.test(i.f)).sort((a, b) => b.y - a.y)[0];
    const table = cardTable(block);
    const power = pow ? near(block, pow, big(14), { dx: 14, down: 20 }) : null;
    const lines = notes.map((i) => i.t);
    const minStr = int(lines.find((l) => /min strength/i.test(l)), 0);
    const range = lines.find((l) => /^range/i.test(l))?.replace(/^range:\s*/i, "") ?? "";
    const text = joinLines(lines.filter((l) => !/min strength|^range:/i.test(l)));
    const name = titleCase(t.t);
    const base = { name, page: page.num, price: price ? int(price.t) : 0, power: power ? int(power.t) : null, powerTable: table?.values ?? null, text, art: { page: page.num, x: 0, x2: t.x + 6, y: t.y - 14, y2: y2 + 4 }, warnings: [] };
    if (acc) {
      const accV = near(block, acc, big(12), { dx: 26, down: 26 }), dmgV = dmg && near(block, dmg, big(12), { dx: 26, down: 26 });
      const hands = /2h/i.test(name) || /two[- ]handed/i.test(text) ? "2H" : "1H";
      const cat = weaponCategory(`${kind} ${name === "Throw" ? "" : name}`);
      if (/martial|boots/i.test(kind)) Object.assign(cat, { category: "grapple", weaponType: "blow" });
      if (/throw/i.test(name) && /martial/i.test(kind)) cat.innate = true;
      gear.push({ kind: "weapon", ...base, ...cat, usage: cat.innate ? "2H" : hands, rank: "B", minStr, range, accuracy: int(accV?.t), damage: 0, crit: 10, critCells: table?.cells ?? null });
    } else {
      const herb = /herb|grass/i.test(`${kind} ${name}`), potion = /potion/i.test(`${kind} ${name}`);
      gear.push({ kind: "gear", ...base, itemType: herb ? "herb" : potion ? "potion" : "", restores: "" });
    }
  });

  // armour columns to the right of the sheet
  for (const ev of items.filter((i) => key(i.t) === "evasion" && i.x > page.width * 0.64)) {
    const cx = mid(ev), col = items.filter((i) => Math.abs(mid(i) - cx) < 42 && i.y < page.height * 0.51);
    const head = col.filter((i) => i.s > 11 && /\p{L}/u.test(i.t) && i.y < ev.y).sort((a, b) => a.y - b.y);
    const names = head.filter((i) => i.y > ev.y - 38), type = head.filter((i) => i.y <= ev.y - 38).map((i) => i.t).join(" ");
    if (!names.length) continue;
    const def = col.find((i) => key(i.t) === "defense");
    const evV = near(col, ev, big(12), { dx: 26, down: 30 }), defV = def && near(col, def, big(12), { dx: 26, down: 30 });
    const notes = col.filter((i) => i.s > 7 && i.s < 9 && i.y > (def?.y ?? ev.y) + 60).sort((a, b) => a.y - b.y);
    const shield = /shield/i.test(type), price = notes.filter((i) => isInt(i.t)).at(-1);
    const limit = notes.map((i) => i.t).find((l) => /only/i.test(l)) ?? "";
    gear.push({
      kind: "armor", name: titleCase(names.map((i) => i.t).join(" ")), page: page.num, category: shield ? "shield" : /non/i.test(type) ? "nonmetalarmor" : "metalarmor",
      minStr: int(notes.find((i) => /min strength/i.test(i.t))?.t), defense: int(defV?.t), evasion: int(evV?.t), magicDefense: 0, rank: "B",
      price: price ? int(price.t) : 0, text: limit, art: { page: page.num, x: cx - 50, x2: cx + 50, y: (def?.y ?? ev.y) + 24, y2: notes[0]?.y ?? page.height / 2 }, warnings: [],
    });
  }

  // inventory list
  const inv = find("items");
  const bag = [];
  if (inv) for (const i of items.filter((x) => x.x >= inv.x - 3 && x.y > inv.y + 3 && x.y < inv.y + 90)) {
    for (const m of i.t.matchAll(/<([^>]+)>/g)) {
      const q = m[1].match(/^(.*?)\s*x(\d+)$/i);
      bag.push({ name: clean(q ? q[1] : m[1]), qty: q ? Number(q[2]) : 1 });
    }
  }
  const setAt = items.find((i) => /adventurer set/i.test(i.t));
  if (setAt) bag.unshift({ name: "Adventurer Set", qty: 1, text: joinLines(items.filter((i) => i.y > setAt.y + 2 && i.y < setAt.y + 20 && i.x >= setAt.x - 3).sort((a, b) => a.y - b.y).map((i) => i.t)) });
  const money = items.map((i) => i.t.match(/^([\d,]+) Gumells?$/i)).find(Boolean);
  const mp = mpLabel ? near(items, mpLabel, big(18), { dx: 26, down: 30 }) : null;

  const character = {
    kind: "character", name: `${race} ${classes[0]?.name ?? "Adventurer"}`, page: page.num, race, abilities, classes, languages,
    raceAbilities: box("ancestry abilities"), feats: box("combat feats").map((f) => f.replace(/\b1$/, "I")),
    hp: at("max hp", { down: 28 }, 18), mp: int(mp?.t, 0), money: money ? int(money[1]) : 0, inventory: bag, equipment: gear.filter((g) => g.kind !== "gear").map((g) => g.name),
    art: { page: page.num, x: 0, x2: page.width * 0.36, y: 0, y2: page.height * 0.28, portrait: true }, warnings,
  };
  return { character, gear };
}

const MON_TYPES = [
  [/mythic|phantasm|eidolon/, "Eidolon"], [/barbar/, "Barbarous"], [/undead/, "Undead"], [/animal|beast/, "Animal"], [/plant/, "Plant"], [/construct|magic(?:al)? creature/, "MagicCreature"], [/magitech|machine/, "Machine"],
  [/fairy|fairies/, "Fairie"], [/daemon|demon/, "Daemon"], [/human/, "Human"],
];
export const monsterClass = (t) => MON_TYPES.find(([re]) => re.test(key(t)))?.[1] ?? "Other";

/** "3 (10)" gives { mod: 3, fixed: 10 }. */
export function modFixed(t) {
  const m = clean(t).replace(/[–—]/g, "-").match(/^([+-]?\d+)?\s*(?:\(\s*(\d+)\s*\))?/);
  const mod = m?.[1] !== undefined ? Number(m[1]) : m?.[2] ? Number(m[2]) - 7 : 0;
  return { mod, fixed: m?.[2] ? Number(m[2]) : mod + 7 };
}

/** Split "[Name]. text" skill lines into abilities. */
export function monsterSkills(blocks) {
  return blocks.map((b) => {
    const t = clean(b);
    if (!t || /^\[?none\]?\.?$/i.test(t)) return null;
    const m = t.match(/^\[([^\]]+)\][.:;]?\s*(.*)$/s) ?? t.match(/^([^.:]{2,50})[.:]\s+(.*)$/s);
    const [name, text] = m ? [m[1], m[2]] : [t.slice(0, 50), t];
    return { name: clean(name), text: clean(text) };
  }).filter(Boolean);
}

export function parseMonsterSheet(page) {
  const items = contentItems(page);
  const segs = segments(items).map((s) => ({ ...s, w: s.x2 - s.x, t: s.text, s: s.size }));
  const warnings = [];
  const seg = (re) => segs.find((s) => re.test(s.t));
  const title = [...segs].filter((s) => s.y < page.height * 0.2 && /\p{L}{3}/u.test(s.t)).sort((a, b) => b.s - a.s)[0];
  const lvLabel = seg(/^level$/i);
  const level = lvLabel ? near(items, lvLabel, (i) => isInt(i.t), { dx: 16, down: 30 }) : null;

  // info lines between the title and the knowledge box: "Label: value | Label: value"
  const know = seg(/^monster knowledge$/i);
  const info = {};
  const head = joinLines(segs.filter((s) => s.y > title.y + 6 && s.y < (know?.y ?? title.y + 50) - 4).sort((a, b) => a.y - b.y || a.x - b.x).map((s) => s.t))
    .replace(/\bI ntellect/, "Intellect").replace(/\s*\|?\s*\b(Intellect|Intelligence|Languages?|Disposition|Perception|Habitat)\s*:/g, " | $1:");
  for (const part of head.split("|")) { const m = part.match(/^\s*([A-Za-z]+)\s*:\s*(.*)$/s); if (m) info[key(m[1]).replace(/s$/, "")] = clean(m[2]); }

  const after = (re) => {
    const s = segs.find((x) => re.test(x.t));
    if (!s) return "";
    const own = clean(s.t.replace(re, "").replace(/^[:\s]+/, ""));
    if (own) return own;
    const n = segs.filter((x) => x !== s && Math.abs(x.y - s.y) < 4 && x.x >= s.x2 - 2).sort((a, b) => a.x - b.x)[0];
    return n?.t ?? "";
  };
  const init = seg(/^initiative$/i);
  const initV = init ? near(items, init, (i) => isInt(i.t), { dx: 14, up: 14, down: 10 }) : null;

  // the attack table: one or more rows (body parts) under the header
  const hd = seg(/^attack method$/i);
  const cols = segs.filter((s) => Math.abs(s.y - hd.y) < 3).sort((a, b) => a.x - b.x);
  const heads = segs.filter((s) => /^unique skills?$|^loot$/i.test(s.t)).sort((a, b) => a.y - b.y);
  const rowSegs = segs.filter((s) => s.y > hd.y + 5 && s.y < (heads[0]?.y ?? hd.y + 60) - 6 && s.y < hd.y + 160);
  const byRow = [];
  for (const s of rowSegs) { const r = byRow.find((x) => Math.abs(x.y - s.y) < 4); r ? r.cells.push(s) : byRow.push({ y: s.y, cells: [s] }); }
  const parts = byRow.filter((r) => r.cells.length >= 4).map((r) => {
    const v = {};
    for (const c of r.cells) { const h = [...cols].sort((a, b) => Math.abs(mid(a) - mid(c)) - Math.abs(mid(b) - mid(c)))[0]; v[key(h.t)] = c.t; }
    return { name: v["attack method"] ?? "", hit: modFixed(v.accuracy).mod, damage: int(v.damage?.replace(/^\s*2d(?:6)?/i, "") || 0), damageText: v.damage ?? "", dodge: modFixed(v.evasion).mod, defense: int(v.defense), hp: int(v.hp), mp: int(v.mp) };
  });
  if (!parts.length) warnings.push("The attack table could not be read.");

  // unique skills: left column, a new entry where the line gap opens up
  const skillHead = seg(/^unique skills?$/i), lootHead = seg(/^loot$/i);
  const half = page.width / 2 + 3;
  const box = segs.filter((s) => s.x < half && s.y > (skillHead?.y ?? 0) + 6 && s.y < (lootHead?.y ?? page.height) - 6).sort((a, b) => a.y - b.y);
  const boxHead = box.find((s) => s.s > 12.5 && s.t === s.t.toUpperCase() && /\p{L}{4}/u.test(s.t));
  const blocks = [];
  let prev = null;
  for (const s of box.filter((b) => !boxHead || b.y < boxHead.y)) {
    if (!prev || (/^\[/.test(s.t) && s.y - prev.y > prev.s * 1.27)) blocks.push([s.t]); else blocks.at(-1).push(s.t);
    prev = s;
  }
  const extra = boxHead ? { title: titleCase(boxHead.t), text: joinLines(box.filter((b) => b.y > boxHead.y).map((b) => b.t)) } : null;

  // loot tokens: 2d range above, reward and item name below
  const loot = [];
  if (lootHead) {
    const low = segs.filter((s) => s.y > lootHead.y + 6 && s.x < page.width * 0.62);
    const keys = low.filter((s) => /^(?:auto|\d{1,2}(?:\s*[-–]\s*\d{1,2}|\+)?)$/i.test(s.t) && s.y < lootHead.y + 40).sort((a, b) => a.x - b.x);
    for (const k of keys) {
      const own = low.filter((s) => s !== k && s.y > k.y + 5 && [...keys].sort((a, b) => Math.abs(mid(a) - mid(s)) - Math.abs(mid(b) - mid(s)))[0] === k).sort((a, b) => a.y - b.y);
      loot.push({ roll: /auto/i.test(k.t) ? "Auto" : k.t, text: joinLines(own.map((s) => s.t)).replace(/\s+\)/g, ")") });
    }
  }

  const lore = segs.filter((s) => s.x >= half && s.y > (skillHead?.y ?? hd.y + 30) - 3 && s.x2 <= page.width).sort((a, b) => a.y - b.y);
  const paras = [];
  prev = null;
  for (const s of lore) { if (!prev || s.y - prev.y > 13.6) paras.push([s.t]); else paras.at(-1).push(s.t); prev = s; }
  const type = after(/^type:/i);
  const raw = joinLines(title.items.filter((i) => i.s >= title.s - 1 && !isInt(i.t)).map((i) => i.t));
  return {
    kind: "monster", name: titleCase(raw), page: page.num, level: int(level?.t, 1), classType: monsterClass(type), typeText: titleCase(type),
    intelligence: info.intellect ?? info.intelligence ?? "", perception: info.perception ?? "", disposition: info.disposition ?? "", soulscars: int(info.soulscar), language: info.language ?? "", habitat: info.habitat ?? "",
    obscurity: int(after(/^obscurity:?/i)), vulnerability: int(after(/^vulnerability:?/i)), weakness: after(/^weakness:/i), initiative: int(initV?.t), move: after(/^movement speed:/i).replace(/[–—]/g, "-"),
    fortitude: modFixed(after(/^fortitude:/i)).mod, willpower: modFixed(after(/^willpower:/i)).mod,
    parts, abilities: monsterSkills(blocks.map(joinLines)), loot, extra, text: paras.map(joinLines).join("\n"),
    art: { page: page.num, largest: true }, warnings,
  };
}
