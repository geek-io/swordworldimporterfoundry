/**
 * Reads game effects out of the printed wording ("deals 4 more damage", "-2 penalty to [Evasion]") and expresses them
 * in the system's own talent flags and Active Effect keys. Nothing is keyed to a talent's name, so homebrew and later
 * books are treated the same way. Wording that is not understood is left as text.
 */
import { clean } from "./util.js";

const rule = (s, n) => ({ s, n, sc: "num" });
const num = (m) => (m ? Number(m[1]) : null);
const ABIL = { dexterity: "dex", agility: "agi", strength: "str", vitality: "vit", intelligence: "int", spirit: "mnd" };

/** Talent flags from a rulebook's one-line summary: "Accuracy check -2, damage +2" with its own risk line. */
function summaryFlags({ summary, applies, risk, use, learned }) {
  const s = clean(summary), find = (re, t = s) => num(clean(t).match(re));
  const eva = find(/evasion check ([+-]\d+)/i);
  if (learned) return null;
  if (!clean(applies)) return /^evasion check [+-]\d+$/i.test(s) ? { kind: "feat", how: "always", dur: "action", form: "none", where: "any", rules: [rule("eva", eva)], risk: [] } : null;
  const hit = find(/(?:^|[,.] )accuracy check ([+-]\d+)/i), dmg = find(/(?:^|[,.] |attack )damage ([+-]\d+)/i), targets = find(/up to (\d+) targets/i), cost = find(/evasion check ([+-]\d+)/i, risk);
  const rules = [...(hit ? [rule("hit", hit)] : []), ...(dmg ? [rule("dmg", dmg)] : [])];
  if (!rules.length && !targets) return null;
  const where = /\b2H melee/i.test(use) ? "grip2" : /melee/i.test(applies) ? "melee" : "any";
  return { kind: "feat", how: "declare", dur: cost || /round/i.test(applies) ? "round" : "action", form: targets ? "multi" : "none", ...(targets ? { formN: targets } : {}), where, rules, risk: cost ? [rule("eva", cost)] : [] };
}

/** Talent flags for a combat feat, or null. */
export function featFlags(entry) {
  const t = clean([entry.text, entry.risk].filter(Boolean).join(" "));
  if (entry.summary) return summaryFlags(entry);
  const declared = /\bdeclar(?:e|ed|es|ing)\b/i.test(t);
  const rules = [], risk = [];
  const more = num(t.match(/\b(?:deals?|adds?|does|inflicts?)\s+(?:an? (?:extra|additional) )?\+?(\d+)\s+(?:more |extra |additional )?damage/i));
  const less = num(t.match(/\b(\d+)\s+less damage/i));
  if (more && !(less === more)) rules.push(rule("dmg", more));
  if (less) rules.push(rule("dmg", -less));
  const eva = num(t.match(/-(\d+)\s+(?:penalty\s+)?(?:to|on)\s+(?:their\s+|the\s+)?\[?evasion/i));
  const always = num(t.match(/\badds?\s+\+?(\d+)\s+to\s+(?:their\s+)?\[?evasion/i));
  const acc = num(t.match(/\+(\d+)\s+(?:bonus\s+)?to\s+(?:their\s+)?\[?accuracy/i));
  if (acc) rules.push(rule("hit", acc));
  const targets = num(t.match(/up to (\d+) (?:different )?(?:enemies|targets|characters)/i));
  if (declared) {
    if (eva) risk.push(rule("eva", -eva));
    if (!rules.length && !targets) return null;
    const where = /\b2h\b|two[- ]hand/i.test(t) ? "grip2" : /melee/i.test(t) ? "melee" : "any";
    return { kind: "feat", how: "declare", dur: eva ? "round" : "action", form: targets ? "multi" : "none", ...(targets ? { formN: targets } : {}), where, rules, risk };
  }
  if (entry.learned) return null;
  if (always) return { kind: "feat", how: "always", dur: "action", form: "none", where: "any", rules: [rule("eva", always)], risk: [] };
  const art = /martial arts attacks/i.test(t) ? "grapple" : t.match(/\b(sword|axe|spear|mace|staff|flail|warhammer|bow|crossbow|gun)s? attacks/i)?.[1]?.toLowerCase();
  if (rules.length && art) return { kind: "feat", how: "always", dur: "action", form: "none", where: "wcat", wArg: art, rules, risk: [] };
  return null;
}

/** Talent flags for an ancestry ability, or null. */
export function raceFlags(entry) {
  const t = clean(entry.text);
  const daily = /once (?:per|a) day/i.test(t);
  if (/flip\b.*\bdice|switch the face on the rolled/i.test(t)) return { kind: "race", how: "after", after: "flip", limit: daily ? "day" : "none", where: "all", rules: [] };
  const res = num(t.match(/\+(\d+)\s+to\s+(?:their\s+)?\[?(?:resistance checks?|fortitude and willpower)\]?\s+against\s+poison/i));
  if (res) return { kind: "race", how: "always", limit: "none", where: "vs_eff", rules: [rule("fort", res), rule("will", res)] };
  // "when in beast form, the Strength modifier is increased by +2"
  const grown = /\bform\b/i.test(t) ? t.match(/\b(strength|agility) modifier is increased by \+(\d+)/i) : null;
  if (grown) return { kind: "race", how: "toggle", on: "major", off: "major", mpc: 0, limit: daily ? "day" : "none", forbid: [], where: "self_form", rules: [rule(grown[1].toLowerCase() === "strength" ? "strmod" : "agimod", Number(grown[2]))] };
  const ab = t.match(/\+(\d+)\s+to\s+(?:their\s+)?\[?(strength|agility)\]?\s+bonus/i);
  if (ab && /\b(?:form|transform)/i.test(t)) return { kind: "race", how: "toggle", on: "major", off: "major", mpc: 0, limit: daily ? "day" : "none", forbid: [], where: "self_form", rules: [rule(ab[2].toLowerCase() === "strength" ? "strmod" : "agimod", Number(ab[1]))] };
  return null;
}

/** Active Effect changes granted to the target of a spell. */
export function spellChanges(entry) {
  // a bonus that only counts against some enemies cannot be switched on for every roll
  const t = clean(entry.text).split(/(?<=[.!?])\s+/).filter((s) => !/\bwhen attacking\b/i.test(s)).join(" "), out = [];
  const add = (key, value) => out.push({ key, type: "add", value: String(value), phase: "initial" });
  const cut = num(t.match(/take(?:s)? (\d+) less points? of (?:physical|magical)/i)) ?? num(t.match(/damage (?:taken|received) is reduced by (\d+)/i));
  if (cut) add("system.attributes.efdreduce", cut);
  const weak = num(t.match(/damage from the target's[^.]*?reduced by (\d+)/i));
  if (weak) add("system.attributes.efdmod", -weak);
  for (const [w, k] of [["fortitude", "system.effect.vitres"], ["willpower", "system.effect.mndres"], ["evasion", "system.attributes.efdodgemod"], ["accuracy", "system.attributes.efhitmod"], ["defense", "system.attributes.efppmod"], ["initiative", "system.effect.init"]]) {
    const m = t.match(new RegExp(`([+-])(\\d+)\\s+(?:bonus\\s+|penalty\\s+)?(?:to|on)\\s+(?:their\\s+|the target's\\s+)?\\[?${w}`, "i")) ?? t.match(new RegExp(`adds?\\s+([+]?)(\\d+)\\s+to\\s+(?:their\\s+)?\\[?${w}`, "i"));
    if (m) add(k, m[1] === "-" ? -Number(m[2]) : Number(m[2]));
  }
  for (const [w, k] of Object.entries(ABIL)) {
    const m = t.match(new RegExp(`\\+(\\d+)\\s+to\\s+(?:their\\s+)?\\[?${w}\\]?\\s+bonus`, "i"));
    if (m) add(`system.abilities.${k}.efmodify`, Number(m[1]));
  }
  return out;
}

/** Length of an effect in rounds of ten seconds, from "18 rounds", "3 minutes" or "1 hour". */
export function durationRounds(...texts) {
  for (const t of texts.map(clean)) {
    let m = t.match(/(\d+)\s*(?:rounds?|rd)/i); if (m) return Number(m[1]);
    m = t.match(/(\d+)\s*seconds?/i); if (m) return Math.max(1, Math.round(Number(m[1]) / 10));
    m = t.match(/(\d+)\s*minutes?/i); if (m) return Number(m[1]) * 6;
    m = t.match(/(\d+)\s*hours?/i); if (m) return Number(m[1]) * 360;
  }
  return 0;
}

const ELEMENTS = [["thunder", /lightning|thunder|electric/i], ["fire", /fire|flame/i], ["ice", /ice|water|cold/i], ["wind", /wind/i], ["earth", /earth/i], ["energy", /energy/i]];
/** Changes that make a printed weakness count. Keys follow the system's damage calculation. */
export function weaknessChanges(text) {
  const t = clean(text), n = num(t.match(/\+\s*(\d+)/));
  if (!n || /accuracy|hit/i.test(t)) return [];
  const D = "system.attributes.decay";
  const el = ELEMENTS.find(([, re]) => re.test(t))?.[0];
  let keys = [];
  if (el) keys = [`${D}.magic.element.magic.${el}`, `${D}.physical.element.magic.${el}`];
  else if (/silver/i.test(t)) keys = [];
  else if (/bludgeon|blow|blunt/i.test(t)) keys = [`${D}.physical.element.physical.blow`];
  else if (/blade|slash|edged/i.test(t)) keys = [`${D}.physical.element.physical.blade`];
  else if (/magic/i.test(t)) keys = [`${D}.magic.flat`];
  else if (/physical/i.test(t)) keys = [`${D}.physical.flat`];
  return keys.map((key) => ({ key, type: "add", value: String(-n), phase: "initial" }));
}

/** Which weapons cannot score a critical hit on this monster. */
export function critImmunity(abilities) {
  const t = abilities.map((a) => `${a.name}. ${a.text}`).join(" ");
  if (!/(?:cannot|can't|does not|never)[^.]*critical hit|immune to critical/i.test(t)) return "";
  return /critical hits?\s+from\s+(?:bladed|edged)/i.test(t) ? "edged" : "all";
}
