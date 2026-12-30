/**
 * Turns entries into Foundry document data for the Sword World 2.5 system. Pure functions: the caller supplies icons,
 * extracted art and localised labels through `ctx`.
 */
import { ARTS, KINDS, RAW_KINDS, CLASS_TYPES, WEAPON_CATEGORIES, ARMOR_CATEGORIES, ITEM_TYPES, MONSTER_CLASSES, classInfo, partOf, schoolLabel, schoolOf } from "./kinds.js";
import { featFlags, raceFlags, spellChanges, durationRounds, weaknessChanges, critImmunity } from "./automation.js";
import { clean, esc, has, int, key, slug, toHtml } from "./util.js";

export const MODULE_ID = "swordworldimporter";

/** Identity of an entry inside its book: re-importing the same book updates the document with this key. */
export const entryKey = (e) => [e.kind, slug(e.name), e.kind === "raceability" || e.kind === "language" ? slug(e.race) : "", e.kind === "check" ? slug(e.group) : "", e.kind === "art" ? slug(e.artType) : "", e.variant ? slug(e.variant) : ""].filter(Boolean).join(":");

const sourceLine = (e, ctx) => (ctx.source || e.page ? `<p class="swi-source"><em>${esc([ctx.source, e.page ? `p. ${e.page}` : ""].filter(Boolean).join(", "))}</em></p>` : "");
/** The entry without reader-only fields, kept on the document so that the builder can open it again. */
export function plainEntry(e) {
  const { art, artKey, critCells, chapters, warnings, selected, fromList, raceAbilities, ...rest } = e;
  return rest;
}
const EDITABLE = new Set(["class", "weapon", "armor", "accessory", "gear", "spell", "feat", "raceability", "language", "check", "technique", "art", "monster", "npc", "table"]);
const flagsFor = (e, ctx, extra = {}) => ({ [MODULE_ID]: { key: entryKey(e), kind: e.kind, source: ctx.source ?? "", sourceId: ctx.sourceId ?? "", page: e.page ?? null, ...(ctx.byHand ? { byHand: true } : {}), ...(EDITABLE.has(e.kind) ? { entry: plainEntry(e) } : {}), ...extra } });
const iconOf = (e, ctx) => ctx.art?.(e) || ctx.icon?.(e) || "icons/svg/item-bag.svg";
const fact = (label, v) => (has(v) ? `<li><strong>${esc(label)}:</strong> ${esc(v)}</li>` : "");
const facts = (...rows) => { const h = rows.join(""); return h ? `<ul class="swi-facts">${h}</ul>` : ""; };
const powerHtml = (row) => (row ? `<table class="swi-power"><tbody><tr>${[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `<th>${n}</th>`).join("")}</tr><tr><td>X</td>${row.map((n) => `<td>${n}</td>`).join("")}</tr></tbody></table>` : "");

function item(e, ctx, type, system, { flags = {}, effects = [], html = null } = {}) {
  return { name: e.name, type, img: iconOf(e, ctx), system: { description: html ?? toHtml(e.text) + sourceLine(e, ctx), ...system }, effects, flags: { ...flagsFor(e, ctx, e.powerTable ? { powerRow: e.powerTable } : {}), ...flags } };
}
const powerFields = (e, { heal = "" } = {}) => ({
  usepower: has(e.power), power: has(e.power) ? Number(e.power) : null, cvalue: has(e.power) ? (heal ? 13 : e.crit || 10) : null,
  ...(heal ? { applypower: "on", pwpdbt: false, pwmdbt: false, pwcdbt: false, pwhrbt: heal === "hp", pwmrbt: heal === "mp" } : {}),
});

/** How a printed resistance is stored: which check is made, and what success does. */
const resistOf = (text) => {
  const r = key(text), result = /half|halve/.test(r) ? "halving" : /^neg|negate|cancel|neutral/.test(r) ? "none" : /shorten/.test(r) ? "shortening" : /vanish|disappear/.test(r) ? "disappear" : /optional|voluntary/.test(r) ? "any" : /inevitable|can ?not|can t|impossible/.test(r) ? "decide" : "";
  return { type: result && result !== "decide" ? "Mndres" : "", result };
};
/** "1(10m)/Shot" and "10 m" as the system writes them: "10 m/Shot". */
const reach = (range) => { const t = clean(range), m = t.match(/(\d+)\s*m\b/i)?.[1], form = t.split("/")[1]?.trim(); return m ? `${m} m/${form || "-"}` : t; };
const propOf = (text, map) => { const k = key(text); return map.find(([re]) => re.test(k))?.[1] ?? ""; };
const MIND = [[/psychic.*weak|weak.*psychic/, "mentalw"], [/psychic|mental/, "mental"], [/curse/, "curse"]];
/** What each class ability's own item type holds besides the fields they all share. */
const ART = {
  song: (e) => ({ type: "song", sing: e.singing ?? "", pet: e.pet ?? "", singpoint: int(e.flourish), upget: int(e.base?.up), downget: int(e.base?.down), charmget: int(e.base?.charm), upadd: int(e.extra?.up), downadd: int(e.extra?.down), charmadd: int(e.extra?.charm), ...cond(e), prop: propOf(e.attribute, MIND) }),
  finale: (e) => ({ type: "final", upcost: int(e.rhythmCost?.up), downcost: int(e.rhythmCost?.down), charmcost: int(e.rhythmCost?.charm), ...cond(e), prop: propOf(e.attribute, [[/fire.*wind|wind.*fire/, "fandw"], [/ice.*(?:lightning|thunder)|water.*lightning/, "iandt"], [/ice|water/, "ice"], [/wind/, "wind"], [/impact|bludgeon|shock/, "impact"], ...MIND]) }),
  stunt: (e) => ({ premise: e.needs ?? "", support: e.mounts ?? "", rtpart: e.part ?? "", basempcost: int(e.text.match(/(?:spends?|consumes?|costs?)[^.]{0,20}?(\d+) MP/i)?.[1]) }),
  evocation: (e) => ({ time: durationRounds(e.duration), target: e.target ?? "", rangeshape: reach(e.range), ...Object.fromEntries(["red", "green", "black", "white", "gold"].map((c) => [c, new RegExp(c, "i").test(e.cards ?? "") ? int(e.cards.match(new RegExp(`${c}\\D{0,3}(\\d)`, "i"))?.[1], 1) : 0])) }),
  aspect: (e) => { const cost = clean(e.cost), n = (cost.match(/\d+/g) ?? []).map(Number); return { type: propOf(`${cost} ${e.name}`, [[/heaven/, "ten"], [/earth/, "chi"], [/spirit|human/, "jin"]]), time: durationRounds(e.duration), mincost: n[0] ?? 0, maxcost: n.at(-1) ?? 0, prop: propOf(e.attribute, [[/lightning|thunder/, "thunder"], ...MIND]) }; },
  tactic: (e) => ({ type: /^maneuver/i.test(e.name) ? "camp" : "drum", cost: /^none$/i.test(e.cost) ? "0" : e.cost ?? "", line: propOf(e.line, [[/attack/, "attack"], [/evasion|dodge/, "dodge"], [/defen/, "deffence"], [/resist/, "resist"], [/inspir/, "inspire"]]), rank: e.rank ?? "", get: e.gain ?? "", premise: /^when/i.test(e.needs) ? "" : e.needs ?? "", cond: /^when/i.test(e.needs) ? e.needs : "" }),
  essence: (e) => { const n = (clean(e.cost).match(/\d+/g) ?? []).map(Number); return { basehpcost: n.length ? String(n[0]) : "", maxhpcost: n.length > 1 ? n.at(-1) : 0, premise: e.needs ?? "", target: e.target ?? "", rangeshape: reach(e.range), time: durationRounds(e.duration) }; },
  infusion: (e) => ({ type: e.race ? "race" : "common", race: e.race ?? "", premise: e.needs ?? "", itpart: e.part ?? "", humanoid: e.human ?? "" }),
};
const cond = (e) => { const n = (re) => int(clean(e.condition).match(re)?.[1]); return { upcond: n(/⮭\s*(\d+)/), downcond: n(/⮯\s*(\d+)/), charmcond: n(/[♡♥]\s*(\d+)/u) }; };
const notes = (o) => { const t = o && `${o.up ? `⮭${o.up}` : ""}${o.down ? `⮯${o.down}` : ""}${o.charm ? `♡${o.charm}` : ""}`; return t || ""; };

/** Whether a combat feat is declared when it is used, rather than always working. */
const isDeclared = (e, f = featFlags(e)) => f?.how === "declare" || (!!e.summary && has(e.applies) && !e.learned) || /\bmust be declared|\bmay declare\b/i.test(e.text);

const BUILD = {
  class: (e, ctx) => item(e, ctx, "skill", { skilllevel: e.level ?? 0, exptable: e.expTable, skilltype: e.classType, skillmod: 0, dedicated: false },
    { html: (e.printed && e.printed !== e.name ? `<p>Printed as <strong>${esc(e.printed)}</strong> in this book. The system calls this class ${esc(e.name)}.</p>` : "") + toHtml(e.text) + sourceLine(e, ctx) }),

  weapon: (e, ctx) => item(e, ctx, "weapon", {
    category: e.category, type: e.weaponType, usage: e.usage, rank: e.rank, reqstr: String(e.minStr ?? ""), hit: int(e.accuracy), dmod: int(e.damage), range: e.range ?? "",
    ...powerFields(e), applypower: "on", price: int(e.price), quantity: 1, equip: false, dedicated: false,
  }, { html: toHtml(e.text) + facts(fact("Range", e.range)) + powerHtml(e.powerTable) + sourceLine(e, ctx) }),

  armor: (e, ctx) => item(e, ctx, "armor", { category: e.category, rank: e.rank, reqstr: String(e.minStr ?? ""), pp: int(e.defense), dodge: int(e.evasion), mpp: int(e.magicDefense), price: int(e.price), quantity: 1, equip: false, dedicated: false }),
  accessory: (e, ctx) => item(e, ctx, "accessory", { accpart: e.part ? partOf(e.part) : "", deffect: "", price: int(e.price), quantity: 1, equip: false }),

  gear: (e, ctx) => item(e, ctx, "item", { type: e.itemType ?? "", price: int(e.price), quantity: e.qty ?? 1, ...(has(e.power) ? powerFields(e, { heal: e.restores || "hp" }) : {}) },
    { html: toHtml(e.text) + facts(fact("Time to use", e.useTime), fact("Special", e.special)) + powerHtml(e.powerTable) + sourceLine(e, ctx) }),

  spell: (e, ctx) => {
    const metres = clean(e.range).match(/\(\s*(\d+)\s*m\s*\)/i)?.[1] ?? clean(e.range).match(/(\d+)\s*m\b/i)?.[1];
    const form = /^(?:none|-)?$/i.test(clean(e.format)) ? "-" : clean(e.format).replace(/^specified point$/i, "Target");
    const rounds = durationRounds(e.duration);
    const time = /^\d+\s*rounds?$/i.test(clean(e.duration)) ? `${rounds * 10} seconds (${rounds} rd.)` : clean(e.duration) || "Instant";
    const changes = spellChanges(e);
    const len = durationRounds(e.duration) || durationRounds(e.text);
    const img = iconOf(e, ctx);
    const effects = changes.length ? [{ name: e.name, img, transfer: false, disabled: false, duration: len ? { value: len, units: "rounds" } : {}, system: { changes } }] : [];
    const html = toHtml(e.text) + facts(fact("Magic", schoolLabel(e.school)), fact("Cost", `MP ${e.mp}`), fact("Target", e.target), fact("Range", e.range), fact("Format", e.format), fact("Duration", e.duration), fact("Resistance", e.resistance), fact("Attribute", e.attribute)) + powerHtml(e.powerTable) + sourceLine(e, ctx);
    return item(e, ctx, "spell", {
      type: e.school, level: int(e.level, 1), basempcost: int(e.mp), target: clean(e.target), rangeshape: metres ? `${metres} m/${form}` : `${clean(e.range) || "Caster"}/${form}`, time, prop: "",
      resist: "", resistinfo: resistOf(e.resistance), main: !e.minor, aux: !!e.minor, prep: !!e.prep, constant: false, decla: false, overview: clean(e.text),
      ...(has(e.power) ? { usepower: true, power: Number(e.power), cvalue: e.heals ? 13 : e.crit || 10, applypower: "custom", pwpdbt: false, pwmdbt: !e.heals, pwcdbt: false, pwhrbt: !!e.heals, pwmrbt: false } : {}),
    }, { effects, html });
  },

  feat: (e, ctx) => {
    const f = featFlags(e);
    return item(e, ctx, "combatability", {
      type: isDeclared(e, f) ? "declaration" : "constant", condtype: e.learned ? "learn" : "", cond: e.prereq ?? "", use: e.use ?? "", app: e.applies ?? "", risk: e.risk ?? "",
      overview: clean(e.text), clickitem: f?.how === "always" || !f ? "description" : "all",
      ...(e.secret ? { secret: true, honercost: int(e.reputation), sectype: e.secretType ?? "", limcond: e.limit ?? "", scholl: e.school ?? "" } : {}),
    }, { flags: f ? { sw25: { feat: f } } : {}, html: (e.summary ? `<p><strong>${esc(e.summary)}</strong></p>` : "") + facts(fact("Prerequisites", e.prereq), fact("Use", e.use), fact("Applies to", e.applies), fact("Risk", e.risk), ...(e.secret ? [fact("Reputation", e.reputation), fact("Equipment", e.limit), fact("Kind of secret", e.secretType)] : [])) + toHtml(e.text) + sourceLine(e, ctx),
      // an unconditional bonus is an Active Effect, as in the system's own talent builder
      effects: f?.how === "always" && f.where === "any" && f.rules[0]?.s === "eva" ? [{ name: e.name, img: iconOf(e, ctx), transfer: true, disabled: false, system: { changes: [{ key: "system.attributes.efdodgemod", type: "add", value: String(f.rules[0].n), phase: "initial" }] } }] : [] });
  },

  raceability: (e, ctx) => {
    const f = raceFlags(e), flags = {}, effects = [];
    if (f) {
      flags.sw25 = { feat: f };
      if (f.limit === "day") flags.sw25.daily = { per: "day", limit: 1 };
      const map = { strmod: "system.abilities.str.efmodify", agimod: "system.abilities.agi.efmodify" };
      const changes = f.how === "toggle" ? f.rules.filter((r) => map[r.s]).map((r) => ({ key: map[r.s], type: "add", value: String(r.n), phase: "initial" })) : [];
      if (changes.length) effects.push({ name: e.name, img: iconOf(e, ctx), transfer: true, disabled: true, flags: { sw25: { featToggle: true } }, system: { changes } });
    }
    return item(e, ctx, "raceability", { clickitem: f && f.how !== "always" ? "all" : "description", overview: clean(e.text) }, { flags, effects });
  },
  language: (e, ctx) => item(e, ctx, "language", { conversation: !!e.talk, reading: !!e.read }),
  check: (e, ctx) => item(e, ctx, "check", { checkabi: e.ability, checkskill: e.classes?.length ? e.classes.map((c) => classInfo(c)?.name ?? c).join(" or ") : "adv", overview: clean(e.text) }, { html: toHtml(e.text) + (e.note ? `<p><em>${esc(e.note)}</em></p>` : "") + sourceLine(e, ctx) }),
  technique: (e, ctx) => item(e, ctx, "enhancearts", { level: int(e.level, 1), basempcost: int(e.mp), time: e.duration ?? "", overview: clean(e.text), main: false, aux: !e.prep, prep: !!e.prep, constant: false, decla: false }, { html: (e.summary ? `<p><strong>${esc(e.summary)}</strong></p>` : "") + toHtml(e.text) + facts(fact("Duration", e.duration)) + sourceLine(e, ctx) }),

  art: (e, ctx) => {
    const kind = ARTS[e.artType] ?? ARTS.song, any = e.minor || e.prep || e.major || e.declared;
    const html = (e.summary ? `<p><strong>${esc(e.summary)}</strong></p>` : "") + facts(fact("Class", `${kind.cls}, level ${int(e.level, 1)}`), fact("Ancestry", e.race), fact("Prerequisites", e.needs), fact("Cost", e.cost), fact("Material cards", e.cards), fact("Line", [e.line, e.rank].filter(Boolean).join(", ")), fact("Edge gained", e.gain), fact("Mounts", e.mounts), fact("Body part", e.part), fact("Usable in human form", e.human),
      fact("Singing", e.singing), fact("Pet", e.pet), fact("Rhythm needed", e.condition), fact("Base rhythm", notes(e.base)), fact("Flourish value", e.flourish || ""), fact("Extra rhythm", notes(e.extra)), fact("Target", e.target), fact("Range", e.range), fact("Duration", e.duration), fact("Resistance", e.resistance), fact("Attribute", e.attribute)) + toHtml(e.text) + powerHtml(e.powerTable) + sourceLine(e, ctx);
    return item(e, ctx, kind.type, {
      level: int(e.level, 1), overview: clean(e.summary || e.text), resistinfo: resistOf(e.resistance), main: !!e.major, aux: !!e.minor, prep: !!e.prep, decla: !!e.declared, constant: !any && !["song", "finale"].includes(e.artType),
      ...(has(e.power) ? { usepower: true, power: Number(e.power), cvalue: e.heals ? 13 : e.crit || 10, applypower: "custom", pwpdbt: false, pwmdbt: !e.heals, pwcdbt: false, pwhrbt: !!e.heals, pwmrbt: false } : {}), ...ART[e.artType]?.(e),
    }, { html });
  },

  monster: (e, ctx) => {
    const L = ctx.label ?? ((k, d) => d);
    const parts = e.parts?.length ? e.parts : [{ name: "", hit: 0, damage: 0, dodge: 0, defense: 0, hp: 1, mp: 0 }];
    const multi = parts.length > 1, core = parts[0], M = "monsterability";
    const lang = { res: L("SW25.Config.MonRes", "Resist"), wp: L("SW25.Config.MonWp", "Attack") };
    const items = [{ name: lang.res, type: M, img: ctx.icon?.({ kind: "resist" }), system: { description: "", usedice1: true, label1: L("SW25.Config.MonResVit", "Fortitude"), usefix1: true, applycheck1: "-", checkbasemod1: int(e.fortitude), usedice2: true, label2: L("SW25.Config.MonResMnd", "Willpower"), usefix2: true, applycheck2: "-", checkbasemod2: int(e.willpower) } }];
    parts.forEach((p, i) => items.push({
      name: multi || p.name ? `${lang.wp} (${p.name || i + 1})` : lang.wp, type: M, img: ctx.icon?.({ kind: "attack" }),
      system: { description: "", usedice1: true, label1: L("SW25.Config.MonHit", "Accuracy"), usefix1: true, applycheck1: "-", checkbasemod1: int(p.hit), usedice2: true, label2: L("SW25.Config.MonDmg", "Damage"), usefix2: false, applycheck2: "on", checkbasemod2: int(p.damage), usedice3: true, label3: L("SW25.Config.MonDge", "Evasion"), usefix3: true, applycheck3: "-", checkbasemod3: int(p.dodge) },
      flags: multi ? { sw25: { section: `s${i}` } } : {},
    }));
    for (const a of e.abilities ?? []) {
      const act = a.kind ?? (/major action/i.test(a.text) ? "main" : /minor action/i.test(a.text) ? "aux" : "constant");
      items.push({ name: a.name, type: M, img: ctx.icon?.({ kind: "trait" }), system: { description: toHtml(a.text), overview: a.text, remark: "", constant: act === "constant", main: act === "main", aux: act === "aux", prep: act === "prep", decla: act === "decla" } });
    }
    const loot = (e.loot ?? []).filter((l) => l.text).map((l) => {
      const m = clean(l.text).match(/^([\d,]+)\s*G\s*\((.+)\)$/i);
      return `${/auto|always/i.test(l.roll) ? "Always" : clean(l.roll).replace(/\s/g, "")}: ${m ? `${m[2]} (${m[1]}G)` : l.text}`;
    });
    const gm = [toHtml(e.text), e.extra ? `<h3>${esc(e.extra.title)}</h3>${toHtml(e.extra.text)}` : "", loot.length ? `<h3>Loot</h3><p>${loot.map(esc).join("<br>")}</p>` : "", sourceLine(e, ctx)].join("");
    const crit = critImmunity(e.abilities ?? []), weak = weaknessChanges(e.weakness);
    const img = ctx.art?.(e) || ctx.icon?.(e) || "icons/svg/mystery-man.svg";
    const sections = multi ? parts.map((p, i) => ({ id: `s${i}`, name: p.name || `Part ${i + 1}`, core: i === 0, hp: { value: int(p.hp), max: int(p.hp) }, mp: { value: int(p.mp), max: int(p.mp) }, hit: int(p.hit), dmg: `2d${int(p.damage) >= 0 ? "+" : ""}${int(p.damage)}`, dodge: int(p.dodge), pp: int(p.defense), down: false })) : null;
    return {
      name: e.name, type: "monster", img, prototypeToken: { texture: { src: img }, name: e.name },
      system: {
        classType: e.classType || "Other", monlevel: int(e.level, 1), intelligence: e.intelligence ?? "", perception: e.perception ?? "", reaction: e.disposition ?? "", impurity: int(e.soulscars), language: e.language ?? "", habitat: e.habitat ?? "",
        popularity: int(e.obscurity), weakpoint: int(e.vulnerability), weakness: e.weakness ?? "", preemptive: int(e.initiative), move: String(e.move ?? ""),
        hpbase: int(core.hp), mpbase: int(core.mp), ppbase: int(core.defense), mppbase: 0, hp: { value: int(core.hp), max: int(core.hp) }, mp: { value: int(core.mp), max: int(core.mp) },
        part: multi ? String(parts.length) : "", gminfo: gm, biography: toHtml(e.text), loot: loot.join("<br>"), usespell: false,
      },
      items, effects: weak.length ? [{ name: `Weakness: ${e.weakness}`, img: "icons/svg/downgrade.svg", disabled: true, transfer: false, system: { changes: weak } }] : [],
      flags: { ...flagsFor(e, ctx), ...(crit || sections ? { sw25: { ...(crit ? { critImmune: crit } : {}), ...(sections ? { sections, activeSection: "s0" } : {}) } } : {}) },
    };
  },

  character: (e, ctx) => {
    const all = ctx.entries ?? [];
    const by = (kind, name) => own(kind, name) ?? ctx.library?.get(`${kind}|${key(name)}`) ?? null;
    const own = (kind, name) => { const k = key(name); return all.find((x) => x.kind === kind && key(x.name) === k) ?? all.find((x) => x.kind === kind && k.startsWith(`${key(x.name)} `)); };
    const mine = (kind) => all.filter((x) => x.kind === kind && x.chapters?.includes(e.race));
    const items = [];
    const add = (x, patch = {}) => { if (!x) return; const d = buildEntry(x, ctx).data; delete d.flags[MODULE_ID].entry; Object.assign(d.system, patch); items.push(d); };
    for (const c of e.classes) { const info = classInfo(c.name); add({ ...(by("class", info?.name ?? c.name) ?? { kind: "class", name: info?.name ?? c.name, expTable: info?.exp ?? "B", classType: info?.type ?? "otherskill", text: "" }) }, { skilllevel: c.level }); }
    for (const x of all.filter((r) => r.kind === "raceability" && key(r.race) === key(e.race))) add(x);
    for (const l of e.languages) add({ kind: "language", name: l.name, race: e.race, talk: l.talk, read: l.read, text: "" });
    for (const x of mine("feat")) add(x);
    for (const x of mine("spell")) add(x);
    const has_ = (type, name) => items.some((i) => i.type === type && key(i.name) === key(name));
    for (const n of e.feats ?? []) {
      // "Weapon Proficiency A/Sword" is the printed "Weapon Proficiency A/**" with the choice filled in
      const x = by("feat", n) ?? all.find((o) => o.kind === "feat" && o.name.includes("**") && key(n).startsWith(key(o.name.split("**")[0])));
      if (x && !has_("combatability", n)) add({ ...x, name: n });
      else if (!x && e.printed) add({ kind: "feat", name: n, text: "", prereq: "", use: "", applies: "", risk: "", learned: false });
    }
    if (e.learnsSpells) for (const c of e.classes) {
      const school = schoolOf(classInfo(c.name)?.name ?? c.name);
      if (school) for (const x of all) if (x.kind === "spell" && x.school === school && x.level <= c.level && (!x.god || key(x.god) === key(e.god)) && !has_("spell", x.name)) add(x);
    }
    let shield = false, firstWeapon = "";
    for (const n of e.equipment) {
      const w = by("weapon", n), a = by("armor", n);
      if (w) {
        // two grips of one weapon are two cards: only the first is in hand
        const base = key(n).replace(/\b[12]h\b/g, "").trim();
        const dup = items.some((i) => i.type === "weapon" && key(i.name).replace(/\b[12]h\b/g, "").trim() === base);
        firstWeapon ||= w.name; add(w, { equip: !dup, quantity: 1 });
      } else if (!a && e.printed) add({ kind: "gear", name: n, itemType: "", price: 0, text: "" }, { quantity: 1 });   // the book that has this weapon was not imported yet
      else if (a) { if (a.category === "shield") { if (shield) continue; shield = true; } add(a, { equip: true, quantity: 1 }); }
    }
    for (const b of e.inventory) add({ ...(by("gear", b.name) ?? { kind: "gear", itemType: "", price: 0, text: b.text ?? "" }), name: b.name, qty: b.qty }, { quantity: b.qty });
    const names = e.classes.map((c) => ({ ...classInfo(c.name), level: c.level })).filter((c) => c.name);
    const pick = (t) => names.filter((c) => c.type === t).sort((a, b) => b.level - a.level)[0]?.name;
    const fighter = pick("fighterskill") ?? "", ranger = names.find((c) => c.name === "Ranger")?.name ?? "";
    const abilities = Object.fromEntries(Object.entries(e.abilities).map(([k, v]) => [k, { racevalue: 0, valuebase: int(v), valuegrowth: 0, valuemodify: 0 }]));
    const img = ctx.art?.(e) || ctx.icon?.(e) || "icons/svg/mystery-man.svg";
    const story = all.find((x) => x.kind === "journal" && key(x.pages?.[0]?.name) === key(e.race));
    return {
      name: e.name, type: "character", img, prototypeToken: { texture: { src: img }, name: e.name, actorLink: true, disposition: 1 },
      system: {
        race: e.race, biography: (story?.pages[0].html ?? toHtml(e.text)) + sourceLine(e, ctx), money: int(e.money), abilities, hp: { value: int(e.hp), max: int(e.hp) }, mp: { value: int(e.mp), max: int(e.mp) },
        attributes: { totalexp: 3000 }, attackskill: fighter || "-", dodgeskill: names.find((c) => /Fighter|Grappler|Fencer/.test(c.name))?.name ?? "-", hitweapon: firstWeapon || "-", herbskill: ranger, potionskill: ranger,
      },
      items, flags: flagsFor(e, ctx),
    };
  },

  npc: (e, ctx) => {
    const img = ctx.art?.(e) || ctx.icon?.(e) || "icons/svg/mystery-man.svg", hp = int(e.hp), mp = int(e.mp);
    const html = facts(fact("Known as", e.nick), fact("Role", e.job), fact("Ancestry", e.race), fact("Gender", e.gender), fact("Age", e.age), fact("Adventurer level", e.level || ""), fact("Classes", e.classes), fact("Languages", e.languages)) + toHtml(e.text) + (e.html ?? "") + sourceLine(e, ctx);
    return {
      name: e.name, type: "npc", img, prototypeToken: { texture: { src: img }, name: e.name, disposition: 0 },
      system: { race: e.race ?? "", biography: html, overview: [e.nick && `"${e.nick}"`, e.job].filter(Boolean).join(", "), attributes: { age: e.age ?? "", gender: e.gender ?? "", advlevel: { value: e.level ? String(e.level) : "" } }, hpbase: hp, mpbase: mp, hp: { value: hp, max: hp }, mp: { value: mp, max: mp } },
      flags: flagsFor(e, ctx),
    };
  },

  table: (e, ctx) => ({
    name: e.name, img: iconOf(e, ctx), description: toHtml(e.text) + sourceLine(e, ctx), formula: e.formula, replacement: true, displayRoll: true,
    results: e.results.map((r) => ({ type: "text", name: r.text.length > 90 ? "" : r.text, description: r.text.length > 90 ? toHtml(r.text) : "", range: r.range, weight: r.range[1] - r.range[0] + 1 })), flags: flagsFor(e, ctx),
  }),

  journal: (e, ctx) => ({
    name: e.name, flags: flagsFor(e, ctx),
    pages: e.pages.map((p, i) => {
      if (p.raw) { const { _id, _stats, ...page } = p.raw; return { ...page, sort: (i + 1) * 100000 }; }
      const src = p.image ? ctx.pageImage?.(p.image) : null;
      return src ? { name: p.name, type: "image", src, sort: (i + 1) * 100000, title: { show: false, level: 1 } }
        : { name: p.name, type: "text", sort: (i + 1) * 100000, title: { show: true, level: Math.min(3, p.level ?? 1) }, text: { format: 1, content: p.html?.replace(/<figure data-swi-pic="([\d:.,]+)"><\/figure>/g, (_, id) => { const pic = ctx.pageImage?.(id); return pic ? `<figure class="swi-pic"><img src="${esc(pic)}" alt=""></figure>` : ""; }) || (p.image ? `<p>This page is a full-page picture in the book (p. ${p.image}).</p>` : "") } };
    }),
  }),
};

/** Folder path inside the compendium of the entry's type: subtype first, then what divides the subtype. Foundry allows three levels there. */
export function folderOf(e) {
  const level = `Level ${int(e.level, 1)}`, rank = `Rank ${e.rank || "B"}`;
  switch (e.kind) {
    case "weapon": return [WEAPON_CATEGORIES[e.category] ?? "Shields as Weapons", rank];
    case "armor": return [ARMOR_CATEGORIES[e.category] ?? "Other", rank];
    case "accessory": return [/^foot$/i.test(e.part) ? "Feet" : e.part || "Other"];
    case "gear": return [ITEM_TYPES[e.itemType] ?? ITEM_TYPES[""]];
    case "spell": return e.school === "priest" ? [schoolLabel(e.school), e.god || "Basic", level] : [schoolLabel(e.school), level];
    case "art": { const l = `Level ${int(e.level, 1)}`; return e.artType === "song" ? ["Songs", l] : e.artType === "finale" ? ["Finales", l] : e.artType === "infusion" ? [e.race || "Common", l] : e.artType === "tactic" ? [/^maneuver/i.test(e.name) ? "Maneuvers" : "Stratagems", l] : [l]; }
    case "feat": return e.secret ? ["School Secrets", isDeclared(e) ? "Active" : "Passive"] : [e.learned ? "Automatic" : isDeclared(e) ? "Active" : "Passive"];
    case "raceability": case "language": return [e.race || "Other"];
    case "check": return [e.group ? `${e.group} Checks` : "Other Checks"];
    case "class": return [CLASS_TYPES[e.classType] ?? "Other Classes"];
    case "monster": return /^familiar\b/i.test(e.name) ? ["Familiars"] : e.mount ? ["Mounts", MONSTER_CLASSES[e.classType] ?? "Other", e.mount] : [MONSTER_CLASSES[e.classType] ?? "Other", level];
    case "character": return [e.race].filter(Boolean);
    case "npc": return e.fellow ? ["Fellows"] : [clean(String(e.race ?? "").replace(/\s*[([?].*$/, "")) || "Other"];
    case "table": return e.group ? [e.group] : [];
    default: return e.folder ?? [];
  }
}

/** Document data and destination for an entry: { pack, documentName, folder, data, key }. */
export function buildEntry(e, ctx = {}) {
  if (e.kind === "raw") {
    const data = structuredClone(e.data);
    for (const k of ["_id", "folder", "sort", "ownership", "_stats", "pack"]) delete data[k];
    data.name = e.name;
    data.flags = { ...(data.flags ?? {}), ...flagsFor({ ...e, kind: `raw-${data.type ?? e.documentName}` }, ctx) };
    const pack = e.documentName === "JournalEntry" ? "rules" : e.documentName === "RollTable" ? "tables" : RAW_KINDS[data.type] ?? "other";
    return { pack, documentName: e.documentName, folder: e.folder ?? (e.race ? [e.race] : []), data, key: data.flags[MODULE_ID].key };
  }
  const k = KINDS[e.kind], make = BUILD[e.kind];
  if (!k || !make) throw new Error(`Unknown entry kind: ${e.kind}`);
  const folder = [...(folderOf(e)), ...(e.subfolder ?? [])].filter(Boolean);
  return { pack: e.kind === "art" ? ARTS[e.artType]?.pack ?? "other" : k.pack, documentName: k.type, folder: folder.slice(0, 3), data: make(e, ctx), key: entryKey(e) };
}
