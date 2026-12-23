/** Small text helpers shared by the parsers. No Foundry globals in scripts/core, so everything here also runs in Node. */

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Normalise typographic quotes, dashes, odd spaces and soft hyphens. */
export const clean = (s) => String(s ?? "").normalize("NFKC")
  .replace(/[\u2018\u2019\u02bc\u00b4`]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/[\u2010\u2011\u2212]/g, "-").replace(/\u00ad/g, "")
  .replace(/[\u00a0\u2000-\u200b\u202f\u3000]/g, " ").replace(/[ \t]+/g, " ").trim();

/** Comparison key: lower case, letters and digits only. */
export const key = (s) => clean(s).toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const slug = (s) => key(s).replace(/\s+/g, "-");

const KEEP = /^(?:GM|PC|PCS|NPC|NPCS|HP|MP|XP|EXP|[12]H|[12]D|D6|D66|I{1,3}|IV|VI{0,3}|IX|X|S|SS|TTRPG|TTRPGS)$/;
const SMALL = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"]);

/** Turn an ALL CAPS heading into title case. Mixed-case text is left as it is. */
export function titleCase(s) {
  const t = clean(s);
  const letters = t.replace(/[^\p{L}]/gu, "");
  if (!letters || letters !== letters.toUpperCase()) return t;
  let first = true;
  return t.replace(/[\p{L}\p{N}']+/gu, (w, at) => {
    if (/^\d+$/.test(w)) return w;
    if (w.length === 1 && /[:-]/.test(t[at + 1] ?? "")) { first = false; return w; }
    if (KEEP.test(w)) { first = false; return w === "PCS" ? "PCs" : w === "NPCS" ? "NPCs" : w === "TTRPGS" ? "TTRPGs" : w; }
    const l = w.toLowerCase();
    const out = !first && SMALL.has(l) ? l : l.charAt(0).toUpperCase() + l.slice(1);
    first = false;
    return out;
  }).replace(/([/:(-]\s*)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
}

/** First signed integer of a string, or the fallback. "1,200 G" gives 1200. */
export function int(s, fallback = 0) {
  if (typeof s === "number") return Number.isFinite(s) ? Math.trunc(s) : fallback;
  const m = clean(s).replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/[–—]/g, "-").match(/[+-]?\d+/);
  return m ? parseInt(m[0], 10) : fallback;
}
export const has = (v) => v !== undefined && v !== null && v !== "";

/** Join wrapped lines into one string, closing up words hyphenated at a line end. */
export const joinLines = (lines) => lines.reduce((out, l) => {
  const t = clean(l);
  if (!t) return out;
  if (!out) return t;
  return /\p{L}-$/u.test(out) && /^\p{L}/u.test(t) ? out + t : `${out} ${t}`;
}, "");

export const paragraphs = (text) => String(text ?? "").split(/\n+/).map(clean).filter(Boolean);
export const toHtml = (text) => paragraphs(text).map((p) => `<p>${esc(p)}</p>`).join("");
export const stripHtml = (h) => String(h ?? "").replace(/<(?:br|\/p|\/li|\/h\d|\/tr|\/div)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
