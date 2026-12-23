/** File readers without dependencies: CSV and TSV, HTML, and the ZIP-based DOCX and XLSX formats. */
import { stripHtml } from "./util.js";

const dec = new TextDecoder();
const unxml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, "&");

/** Text of the named members of a ZIP archive. Refuses members that unpack to more than 64 MB. */
export async function unzip(buffer, want) {
  const b = new Uint8Array(buffer), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("This file is not a valid Office document.");
  const out = {};
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && v.getUint32(p, true) === 0x02014b50; n--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (!want(name)) continue;
    if (full > 64 * 1024 * 1024) throw new Error("This document is too large to read.");
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const data = b.subarray(start, start + size);
    if (method === 0) out[name] = dec.decode(data);
    else if (method === 8) out[name] = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    else throw new Error("This document uses an unsupported compression method.");
  }
  return out;
}

/** DOCX as Markdown-like text: headings become "#" lines, tables become "a | b" rows. */
export async function readDocx(buffer) {
  const xml = (await unzip(buffer, (n) => n === "word/document.xml"))["word/document.xml"];
  if (!xml) throw new Error("This file is not a Word document.");
  const run = (x) => unxml([...x.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(tab|br)\b[^>]*\/>/g)].map((m) => (m[2] ? (m[2] === "tab" ? "\t" : "\n") : m[1])).join(""));
  const para = (x) => {
    const h = x.match(/<w:pStyle w:val="(?:Heading|heading)\s?(\d)"/)?.[1] ?? (/<w:pStyle w:val="Title"/.test(x) ? "1" : null);
    const t = run(x);
    return h && t.trim() ? `\n${"#".repeat(Number(h))} ${t}` : t;
  };
  const body = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (t) => [...t.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map((r) => `<w:p><w:t>${[...r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => run(c[0]).replace(/&/g, "&amp;").replace(/</g, "&lt;")).join(" | ")}</w:t></w:p>`).join(""));
  return [...body.matchAll(/<w:p\b(?:[^>]*[^/])?>[\s\S]*?<\/w:p>/g)].map((m) => para(m[0])).join("\n");
}

/** XLSX as { sheetName: rows[][] }. */
export async function readXlsx(buffer) {
  const f = await unzip(buffer, (n) => /^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(n));
  if (!f["xl/workbook.xml"]) throw new Error("This file is not an Excel workbook.");
  const text = (x) => unxml([...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));
  const shared = [...(f["xl/sharedStrings.xml"] ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => text(m[1]));
  const rels = Object.fromEntries([...(f["xl/_rels/workbook.xml.rels"] ?? "").matchAll(/<Relationship\b[^>]*>/g)].map((m) => [m[0].match(/\bId="([^"]+)"/)?.[1], m[0].match(/\bTarget="([^"]+)"/)?.[1]]));
  const out = {};
  for (const m of f["xl/workbook.xml"].matchAll(/<sheet\b[^>]*>/g)) {
    const target = rels[m[0].match(/r:id="([^"]+)"/)?.[1]] ?? "";
    const xml = f[`xl/${target.replace(/^\/?(?:xl\/)?/, "")}`];
    if (!xml) continue;
    out[unxml(m[0].match(/\bname="([^"]*)"/)?.[1] ?? "Sheet")] = [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
      const row = [];
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const col = [...(c[1].match(/\br="([A-Z]+)/)?.[1] ?? "A")].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        row[col] = /t="s"/.test(c[1]) ? shared[Number(v)] ?? "" : /t="inlineStr"/.test(c[1]) ? text(c[2] ?? "") : unxml(v ?? "");
      }
      return Array.from(row, (x) => x ?? "");
    });
  }
  return out;
}

/** CSV or TSV rows. Handles quoted cells and line breaks inside quotes. */
export function readCsv(text) {
  const src = String(text).replace(/^\ufeff/, "");
  const first = src.slice(0, src.search(/\r?\n|$/));
  const sep = ["\t", ";", ","].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; continue; }
    if (c === '"' && cell === "") quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** Rows with a header line as objects. */
export function rowsToRecords(rows) {
  const at = rows.findIndex((r) => r.filter((c) => String(c).trim()).length >= 2);
  if (at < 0) return [];
  const head = rows[at].map((h) => String(h).trim());
  return rows.slice(at + 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""]).filter(([h]) => h))).filter((o) => Object.values(o).some((v) => String(v).trim()));
}

/** HTML as Markdown-like text. */
export const htmlToText = (html) => stripHtml(String(html).replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, "")
  .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${"#".repeat(Number(n))} ${stripHtml(t).replace(/\s+/g, " ").trim()}\n`)
  .replace(/<li\b[^>]*>/gi, "• ").replace(/<\/t[dh]>\s*(?=<t[dh]\b)/gi, " | ")).replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*\n+/g, "\n\n").trim();
