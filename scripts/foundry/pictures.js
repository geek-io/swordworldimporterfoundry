/** Picture files: read for the cards, sheets and text on them, matched to imported entries by name, and stored. */
import { MODULE_ID, t } from "../constants.js";
import { formEntries, goodWords, linesHtml, pageFromLines } from "../core/ocr-entries.js";
import { parsePages } from "../core/parse-document.js";
import { nameIndex, namesOf, targetsOf } from "../core/pictures.js";
import { clean, key, slug } from "../core/util.js";
import { Ocr } from "./ocr.js";
import { bookPacks } from "./writer.js";
import { cutOut, squared, toBlob } from "./canvas.js";

export const IMAGE = /\.(?:png|jpe?g|webp|gif|bmp|avif)$/i;

const paint = (img, [x1, y1, x2, y2], max) => {
  const w = x2 - x1, h = y2 - y1, k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high"; g.drawImage(img, x1, y1, w, h, 0, 0, c.width, c.height);
  return c;
};
/** A name for the stored copy that stays the same for the same file and differs for another one of that name. */
function fileName(file) {
  let h = 0;
  for (const c of `${file.dir ?? ""}/${file.name}/${file.size}`) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `${slug(file.name.replace(/\.[a-z0-9]+$/i, "")).replace(/[^a-z0-9-]+/g, "").slice(0, 40) || "picture"}-${h.toString(36)}`;
}

/** A token has nothing in its corners. */
function isToken(img) {
  const c = paint(img, [0, 0, img.width, img.height], 64), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, at = (x, y) => d[(y * c.width + x) * 4 + 3] < 40, x = c.width - 1, y = c.height - 1;
  return [at(0, 0), at(x, 0), at(0, y), at(x, y)].filter(Boolean).length > 2;
}
/** Part of a card that shows the thing itself, as fractions of the card. */
const PART = { weapon: [0.42, 0.44, 0.92, 1], gear: [0.27, 0, 0.55, 0.92], armor: [0, 0.155, 1, 0.572] };

/** Picture files as one "book": entries read from cards and sheets, and one entry for every other picture. */
export async function readImages(files, name, { ocr = null, progress = () => {}, stop = () => false } = {}) {
  const art = new Map(), reads = [], pictures = [], scans = [], sorted = [...files].sort((a, b) => (a.dir ?? "").localeCompare(b.dir ?? "") || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const images = new Map();
  let next = 0, done = 0, unread = 0;
  await Promise.all(Array.from({ length: ocr?.size ?? 2 }, async () => {
    while (next < sorted.length) {
      const num = ++next, file = sorted[num - 1];
      try {
        const img = await createImageBitmap(file), base = clean(file.name.replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ")), token = isToken(img), whole = [0, 0, img.width, img.height];
        // a token has no print on it, and a frame would only be misread
        const wanted = ocr && !ocr.broken && !stop() && !(token && img.width / img.height > 0.6 && img.width / img.height < 1.6);
        const r = (wanted && await ocr.read(Ocr.source(img), { deep: true }).catch((err) => { unread++; console.warn(`Sword World Importer | no text read from ${file.name}`, err); })) || { lines: [], forms: [] };
        images.set(num, { base, dir: file.dir ?? "" });
        if (r.forms.length) {
          reads.push({ ...r, num, file: base, title: "" });
          for (const e of formEntries([{ ...r, num, file: base }])) {
            const part = e.art?.crop ?? PART[e.kind];
            if (!part || !e.art) continue;
            const [a, b, c, d] = part, cut = paint(img, [a * img.width, b * img.height, c * img.width, d * img.height], 1024), pic = e.kind === "character" ? cut : cutOut(cut), blob = pic ? await toBlob(squared(pic) ?? pic) : null;
            if (blob) art.set(`form:${num}`, { blob, name: fileName(file) });
          }
        } else {
          const text = goodWords(r.lines) >= 20;
          if (text) scans.push({ num, r });
          art.set(`page:${num}`, { blob: await toBlob(paint(img, whole, text || !token ? 2400 : 1024)), name: fileName(file) });
          pictures.push({ kind: "picture", name: base, num, token, group: (file.dir ?? "").split("/").pop(), html: text ? linesHtml(r.lines) : "", artKey: `page:${num}`, text: "", warnings: [] });
        }
        img.close();
      } catch (err) { console.warn(`Sword World Importer | ${file.name} is not a readable picture`, err); pictures.push({ failed: true, name: file.name }); }
      progress(++done, sorted.length);
    }
  }));
  const entries = formEntries(reads.sort((a, b) => a.num - b.num)).map((e) => { const o = { ...e, artKey: art.has(`form:${e.page}`) ? `form:${e.page}` : undefined, file: images.get(e.page)?.base }; delete o.page; delete o.art; return o; });
  // photographed or scanned pages of a book: whatever the parsers recognise on them
  for (const { num, r } of scans.sort((a, b) => a.num - b.num)) {
    try { entries.push(...parsePages([pageFromLines(num, r.width, r.height, r.lines, 842 / r.height)]).entries.filter((e) => !["journal", "language", "class"].includes(e.kind)).map((e) => ({ ...e, page: undefined, ocr: true, warnings: [...(e.warnings ?? []), "Read from a picture. Check it against the book."] }))); } catch (err) { console.warn(`Sword World Importer | ${images.get(num)?.base}`, err); }
  }
  // the front of a card is the picture of what its back describes
  for (const e of entries) if (!e.artKey) {
    const front = pictures.find((p) => !p.failed && (namesOf(p.name).includes(key(e.name)) || (e.file && namesOf(e.file).some((n) => key(p.name) === n))));
    if (front) { e.artKey = front.artKey; front.selected = false; front.used = e.name; }
  }
  const names = new Map();
  for (const p of pictures) names.set(key(p.name), (names.get(key(p.name)) ?? 0) + 1);
  for (const p of pictures) if (names.get(key(p.name)) > 1 && p.group) p.name = `${p.group}: ${p.name}`;
  return { name, pictures: true, entries: [...entries.map((e) => { delete e.file; return e; }), ...pictures.filter((p) => !p.failed).sort((a, b) => a.num - b.num)], art, notes: [...(pictures.some((p) => p.failed) ? ["badpicture"] : []), ...(ocr?.broken ? ["noocr"] : unread ? ["unread"] : [])] };
}

/** Say for every picture which entries it belongs to: those of the books read just now, and those in the compendiums. */
export async function matchPictures(books) {
  const list = books.flatMap((b) => b.entries.filter((e) => e.kind !== "picture").map((e) => ({ kind: e.kind, name: e.name, book: b.name })));
  for (const pack of bookPacks().filter((p) => ["Actor", "Item"].includes(p.documentName))) for (const i of await pack.getIndex({ fields: [`flags.${MODULE_ID}`] })) { const f = i.flags?.[MODULE_ID]; if (f?.kind) list.push({ kind: f.kind, name: i.name, book: f.source }); }
  const index = nameIndex(list);
  for (const b of books) for (const e of b.entries) if (e.kind === "picture") {
    const hits = targetsOf(e.name.includes(": ") ? e.name.split(": ").pop() : e.name, index);
    e.targets = [...new Set(hits.map((h) => `${h.name} (${h.book || t("Builder.OwnSource")})`))];
  }
}

/** The journals of a picture import with the pages that an earlier import put in them. */
export async function withEarlierPages(journals, source) {
  const pack = bookPacks(slug(source)).find((p) => p.documentName === "JournalEntry"), index = pack ? await pack.getIndex({ fields: [`flags.${MODULE_ID}`] }) : [];
  for (const j of journals) {
    const old = pack && [...index].find((i) => i.name === j.name && i.flags?.[MODULE_ID]), names = new Set(j.pages.map((p) => key(p.name)));
    if (old) for (const p of (await pack.getDocument(old._id))?.toObject().pages ?? []) if (!names.has(key(p.name))) j.pages.push({ name: p.name, raw: p });
    j.pages.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }
  return journals;
}

/**
 * Give pictures to the compendium entries they are named after. A token goes on the token, and on the sheet where that still
 * shows a default icon; any other picture goes on the sheet. Returns { used: Set of pictures, count, failed }.
 */
export async function attachPictures(list, paths) {
  const packs = bookPacks().filter((p) => ["Actor", "Item"].includes(p.documentName)), found = [], used = new Set(), failed = [];
  for (const pack of packs) for (const i of await pack.getIndex({ fields: [`flags.${MODULE_ID}`, "img"] })) { const f = i.flags?.[MODULE_ID]; if (f?.kind) found.push({ kind: f.kind, name: i.name, id: i._id, img: i.img, pack, old: f.pictures ?? {} }); }
  const index = nameIndex(found), todo = new Map();
  for (const e of list) {
    const src = paths.get(e.artKey);
    if (!src) continue;
    for (const h of targetsOf(e.name.includes(": ") ? e.name.split(": ").pop() : e.name, index)) {
      const now = todo.get(h) ?? { ...h.old }, plain = !h.img || h.img.startsWith(`modules/${MODULE_ID}/`) || h.img.startsWith("icons/");
      if (h.pack.documentName === "Actor" && e.token) now.token = src;
      if (!e.token) now.img = src; else if (plain && !now.img) now.img = src;
      todo.set(h, now); used.add(e);
    }
  }
  for (const pack of packs) {
    const updates = [...todo].filter(([h]) => h.pack === pack).map(([h, p]) => ({ _id: h.id, ...(p.img ? { img: p.img } : {}), ...(pack.documentName === "Actor" && (p.token || p.img) ? { "prototypeToken.texture.src": p.token ?? p.img } : {}), [`flags.${MODULE_ID}.pictures`]: p }));
    if (!updates.length) continue;
    const locked = pack.locked;
    if (locked) await pack.configure({ locked: false });
    try { await CONFIG[pack.documentName].documentClass.updateDocuments(updates, { pack: pack.collection }); }
    catch (err) { console.error("Sword World Importer", err); failed.push({ name: pack.title, reason: err.message }); }
    finally { if (locked) await pack.configure({ locked: true }); }
  }
  return { used, count: todo.size, failed };
}
