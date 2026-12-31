/** Reads any supported file or pasted text into a "book": { name, entries, pdf, art, notes }. */
import { parsePages, parseText, mergeEntries } from "../core/parse-document.js";
import { parseJson, entryFromRecord, kindOf } from "../core/parse-data.js";
import { htmlToText, readCsv, readDocx, readXlsx, rowsToRecords } from "../core/readers.js";
import { formEntries, goodWords, nameSheets, pageFromLines } from "../core/ocr-entries.js";
import { addPictureText } from "../core/pictures.js";
import { clean, key } from "../core/util.js";
import { extractArt, readPdfText, readPictures } from "./pdf-reader.js";
import { fromSystemMonster } from "./system-api.js";

export const ACCEPT = ".pdf,.json,.csv,.tsv,.xlsx,.docx,.html,.htm,.md,.txt,.png,.jpg,.jpeg,.webp,.gif,.bmp";
export const baseName = (n) => clean(String(n).replace(/\.[a-z0-9]+$/i, "").replace(/[_]+/g, " ").replace(/\b(sharable|shareable|final|copy|\(\d+\))/gi, "")) || "Imported";

const fromRows = (rows, hint) => rowsToRecords(rows).map((r) => entryFromRecord(r, hint)).filter(Boolean);

/** JSON from text that may hold one value or one value per line. */
function looseJson(text) {
  try { return JSON.parse(text); } catch (err) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1) { try { return lines.map((l) => JSON.parse(l)); } catch { /* report the first error */ } }
    throw err;
  }
}
async function fromJson(text, name, hint) {
  const { entries, other, source } = parseJson(looseJson(text), hint);
  const notes = [];
  for (const o of other) { const e = await fromSystemMonster(o); if (e) entries.push(e); else notes.push("ytsheet"); }
  return { name: source || name, entries, notes };
}

export async function readFile(file, { hint = "", art = true, ocr = null, stop = () => false, progress = () => {} } = {}) {
  const ext = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "", name = baseName(file.name), guess = hint || kindOf(name);
  let book;
  if (ext === "pdf") {
    const pages = await readPdfText(file, (n, all) => progress("read", n, all));
    const reader = ocr && pages.some((p) => p.pics.length) ? await ocr() : null;
    const reads = reader ? await readPictures(file, pages, reader, { stop, progress: (n, all) => progress("ocr", n, all) }) : [];
    const scan = pages.filter((p) => p.items.length > 8).length < pages.length * 0.3;
    if (scan) for (const r of reads) if (r.bare && !r.forms.length && goodWords(r.lines) > 5) pages[r.num - 1] = { ...pages[r.num - 1], items: pageFromLines(r.num, r.width, r.height, r.lines).items };
    const { entries: read, textPages } = parsePages(pages), sheets = formEntries(nameSheets(reads, pages)), known = new Set(sheets.map((e) => `${e.kind}|${key(e.name)}`));
    const entries = [...addPictureText(read, scan ? [] : reads).filter((e) => !known.has(`${e.kind}|${key(e.name)}`)), ...sheets];
    book = { name, whole: true, entries, notes: [...(textPages === 0 && !entries.length ? ["scan"] : textPages < pages.length * 0.5 && !ocr ? ["partscan"] : []), ...(reader?.broken ? ["noocr"] : []), ...(stop() ? ["stopped"] : [])], art: new Map() };
    book.art = await extractArt(file, entries, { art, progress: (n, all) => progress("art", n, all) });
  } else if (ext === "json") book = await fromJson(await file.text(), name, guess);
  else if (ext === "csv" || ext === "tsv") book = { name, entries: fromRows(readCsv(await file.text()), guess), notes: [] };
  else if (ext === "xlsx") book = { name, entries: Object.entries(await readXlsx(await file.arrayBuffer())).flatMap(([sheet, rows]) => fromRows(rows, hint || kindOf(sheet) || guess)), notes: [] };
  else if (ext === "docx") book = { name, entries: parseText(await readDocx(await file.arrayBuffer()), name).entries, notes: [] };
  else if (ext === "html" || ext === "htm") book = { name, entries: parseText(htmlToText(await file.text()), name).entries, notes: [] };
  else if (ext === "md" || ext === "txt") book = await readPasted(await file.text(), { hint, name });
  else throw new Error("unsupported");
  book.entries = mergeEntries(book.entries);
  if (!book.entries.length && !book.notes.length) book.notes.push("empty");
  return book;
}

/** Pasted text: JSON, a table copied from a spreadsheet, HTML, or plain rules text. */
export async function readPasted(text, { hint = "", name = "Pasted text" } = {}) {
  const t = text.trim();
  if (/^[[{]/.test(t)) { try { return await fromJson(t, name, hint); } catch { /* not JSON after all */ } }
  const first = t.split("\n")[0];
  if (first.split("\t").length > 2 || (hint && /[,;]/.test(first))) {
    const entries = fromRows(readCsv(t), hint);
    if (entries.length) return { name, entries, notes: [] };
  }
  const body = /<(p|h\d|div|table|body)\b/i.test(t) ? htmlToText(t) : t;
  const { entries } = parseText(body, name);
  return { name, entries, notes: entries.length ? [] : ["empty"] };
}

