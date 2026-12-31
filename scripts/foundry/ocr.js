/** Text recognition for pictures and for PDF pages that are pictures, with the bundled Tesseract. Nothing leaves the browser. */
import { path } from "../constants.js";
import { within, wrapped } from "./background.js";
import { LAYOUTS, boxOn, findLayouts } from "../core/ocr-layouts.js";

const DIGITS = { n: true, s: true };
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const draw = (c) => c.getContext("2d", { willReadFrequently: true });

/** Grey copy on white. Green shows red and brown print, which these books are fond of, as dark. */
function grey(source, scale = 1) {
  const c = canvasOf(source.width * scale, source.height * scale), g = draw(c);
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high"; g.drawImage(source, 0, 0, c.width, c.height);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 2] = d[i + 1];
  g.putImageData(img, 0, 0);
  return c;
}

/** The print inside a box, dark on white and without the lines of the box: { canvas, box: [x1, y1, x2, y2] } or null when the box is empty. */
function inkOf(page, [x1, y1, x2, y2], all = false) {
  const w = x2 - x1, h = y2 - y1;
  if (w < 4 || h < 4) return null;
  const g = draw(page), img = g.getImageData(x1, y1, w, h), d = img.data, v = new Uint8Array(w * h);
  const hist = new Uint32Array(256);
  for (let i = 0; i < v.length; i++) hist[v[i] = d[i * 4]]++;
  const quant = (q) => { let n = 0; for (let i = 0; i < 256; i++) { n += hist[i]; if (n >= v.length * q) return i; } return 255; };
  let paper = quant(0.5), few = Math.min(0.01, 40 / v.length), low = quant(few), high = quant(1 - few);
  if (high - paper > Math.max(45, paper - low)) { for (let i = 0; i < v.length; i++) v[i] = 255 - v[i]; [low, paper, high] = [255 - high, 255 - paper, 255 - low]; }   // light print on a dark ground
  if (paper - low < 45) return null;
  const cut = low + (paper - low) * (all ? 0.78 : 0.55), seen = new Uint8Array(v.length);
  let bx1 = w, by1 = h, bx2 = -1, by2 = -1;
  const parts = [];
  for (let s = 0; s < v.length; s++) {
    if (seen[s] || v[s] > cut) continue;
    const part = [s]; seen[s] = 1;
    let ax1 = w, ay1 = h, ax2 = 0, ay2 = 0;
    for (let k = 0; k < part.length; k++) {
      const n = part[k], x = n % w, y = (n - x) / w;
      if (x < ax1) ax1 = x; if (x > ax2) ax2 = x; if (y < ay1) ay1 = y; if (y > ay2) ay2 = y;
      for (const m of [x ? n - 1 : -1, x < w - 1 ? n + 1 : -1, n - w, n + w]) if (m >= 0 && m < v.length && !seen[m] && v[m] <= cut) { seen[m] = 1; part.push(m); }
    }
    const edge = ax1 === 0 || ay1 === 0 || ax2 === w - 1 || ay2 === h - 1, long = ax2 - ax1 > w * 0.6 || ay2 - ay1 > h * 0.8, thin = Math.min(ax2 - ax1, ay2 - ay1) < Math.min(w, h) * 0.16;
    if (part.length < (all ? 2 : 4) || (!all && edge && (long || thin))) { for (const n of part) v[n] = paper; continue; }
    parts.push([ax1, ay1, ax2 + 1, ay2 + 1]);
    if (ax1 < bx1) bx1 = ax1; if (ax2 > bx2) bx2 = ax2; if (ay1 < by1) by1 = ay1; if (ay2 > by2) by2 = ay2;
  }
  if (bx2 < 0) return null;
  for (let i = 0; i < v.length; i++) { const t = Math.max(0, Math.min(255, Math.round((v[i] - low) / (paper - low) * 255))); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = t > 215 ? 255 : t; d[i * 4 + 3] = 255; }
  const c = canvasOf(w, h);
  draw(c).putImageData(img, 0, 0);
  return { canvas: c, box: [bx1, by1, bx2 + 1, by2 + 1], parts };
}

/** The strokes of a number from left to right: "1" for a plain upright bar, "" for any other shape. */
function strokes({ parts, box }) {
  const h = box[3] - box[1], out = [];
  for (const [x1, y1, x2, y2] of parts.filter((p) => p[3] - p[1] > h * 0.38).sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && x1 < last.x2 - 1) { last.x2 = Math.max(last.x2, x2); last.bar = false; } else out.push({ x2, bar: x2 - x1 < (y2 - y1) * 0.27 });
  }
  return out.map((o) => (o.bar ? "1" : ""));
}
const LOOKS = { "|": "1", l: "1", I: "1", i: "1", "!": "1", "]": "1", "[": "1", O: "0", o: "0", Q: "0", D: "0", q: "9", g: "9", S: "5", s: "5", Z: "2", z: "2", B: "8", G: "6", b: "6", A: "4", H: "4", y: "4", T: "7", "—": "-", "–": "-", "±": "+", d: "d" };
/** A number as it was read, set right by its strokes: an upright bar is often passed over. */
function numberOf(text, ink) {
  let t = [...text.replace(/\s+/g, "")].map((c) => LOOKS[c] ?? c).join("").replace(/[^\d+\-()d]/g, "");
  if (/^[\d+]*$/.test(t)) { const s = strokes(ink), rest = [...t]; if (s.length !== t.length && s.length < 5) { const other = rest.filter((c) => c !== "1"); if (other.length === s.filter((c) => !c).length) t = s.map((c) => c || other.shift()).join(""); } }
  return t;
}

/** Whether most of a picture is bare paper, as on a printed page and unlike a painting. */
function isPrint(c) {
  const d = draw(c).getImageData(0, 0, c.width, c.height).data;
  let light = 0, n = 0;
  for (let i = 0; i < d.length; i += 28) { n++; if (d[i] > 232) light++; }
  return light > n * 0.6 && light < n * 0.985;
}

/** A page with print on it, even where a first look finds no words. */
export const looksPrinted = isPrint;

/** Longest wait in milliseconds for the first start, with its 7 MB to load, and for one picture. */
const START = 90000, JOB = 90000;

export class Ocr {
  #lib; #count; #workers = new Set(); #starting = 0; #free = []; #waiting = [];
  /** Why text recognition does not work in this browser, once that is known. */
  broken = null;
  constructor(lib, count) { this.#lib = lib; this.#count = count; }

  get size() { return this.#count; }

  static async open(count = Math.max(1, Math.min(4, (navigator.hardwareConcurrency ?? 4) - 1))) {
    const lib = (await import(foundry.utils.getRoute(path("vendor/tesseract/tesseract.esm.min.js")))).default;
    return new Ocr(lib, count);
  }
  /** Start the recognition. Where the browser does not take the worker from its own address, it goes through one of this page. */
  async #start() {
    const base = new URL(foundry.utils.getRoute(path("vendor/tesseract/")), location.href).href;
    let last;
    for (const direct of [true, false]) {
      const workerPath = direct ? `${base}worker.min.js` : wrapped(`${base}worker.min.js`);
      let made;
      try {
        return await within(new Promise((ok, no) => {   // a missing part is only told to the error handler
          made = this.#lib.createWorker("eng", 1, { workerPath, corePath: `${base}tesseract-core-simd-lstm.wasm.js`, langPath: base.replace(/\/$/, ""), workerBlobURL: false, cacheMethod: "none", errorHandler: (e) => no(e instanceof Error ? e : new Error(String(e))) });
          made.then(ok, no);
        }), START, "Starting text recognition");
      } catch (err) { last = err instanceof Error ? err : new Error(String(err ?? "worker did not start")); made?.then((w) => w.terminate(), () => {}); }
      finally { if (!direct) URL.revokeObjectURL(workerPath); }
    }
    throw last;
  }
  async #worker() {
    if (this.broken) throw this.broken;
    if (this.#free.length) return this.#free.pop();
    if (this.#workers.size + this.#starting >= this.#count) return new Promise((ok, no) => this.#waiting.push({ ok, no }));
    this.#starting++;
    try {
      const w = { api: await this.#start(), mode: "" };
      this.#workers.add(w);
      return w;
    } catch (err) {
      if (this.#workers.size || this.#starting > 1) return new Promise((ok, no) => this.#waiting.push({ ok, no }));   // another one may do
      this.broken = err;
      console.error("Sword World Importer | text recognition does not start", err);
      for (const w of this.#waiting.splice(0)) w.no(err);
      throw err;
    } finally { this.#starting--; }
  }
  /** Run a job with a worker of its own. More jobs than workers wait in line. */
  async #with(mode, job) {
    const w = await this.#worker();
    let lost = false;
    try {
      return await within((async () => {
        if (w.mode !== mode) { await w.api.setParameters({ tessedit_pageseg_mode: mode === "page" ? "3" : mode === "b" ? "6" : mode === "one" ? "10" : "7", tessedit_char_whitelist: mode in DIGITS ? "0123456789+-()d|" : "" }); w.mode = mode; }
        return await job(w.api);
      })().catch((err) => { throw err instanceof Error ? err : new Error(String(err)); }), JOB, "Reading a picture");
    } catch (err) { lost = true; throw err; }
    finally {
      if (!lost) { const next = this.#waiting.shift(); if (next) next.ok(w); else this.#free.push(w); }
      else {   // a worker that failed or hangs is not used again: the next in line gets a new one
        this.#workers.delete(w);
        Promise.resolve(w.api.terminate()).catch(() => {});
        const next = this.#waiting.shift();
        if (next) this.#worker().then(next.ok, next.no);
      }
    }
  }
  async close() { await Promise.all([...this.#workers].map((w) => w.api.terminate())); this.#workers.clear(); this.#free = []; }

  /** Lines of a picture: [{ b: [x1, y1, x2, y2], size, words: [{ t, c, b }] }] in the units of the picture. */
  async lines(canvas, scale = 1) {
    const r = await this.#with("page", (w) => w.recognize(canvas, {}, { blocks: true, text: false }));
    const box = (b) => [b.x0, b.y0, b.x1, b.y1].map((v) => v / scale);
    return (r.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ b: box(l.bbox), size: (l.rowAttributes?.rowHeight ?? l.bbox.y1 - l.bbox.y0) / scale, words: l.words.map((w) => ({ t: w.text, c: w.confidence, b: box(w.bbox) })) }));
  }

  /** One box of a form. Text comes back as a string, lines as [{ t, y }], a mark as true, false or null for an empty box. */
  async field(page, box, mode) {
    if (mode === "m") {   // a circle fills the middle of its cell from top to bottom, a dash does not
      const [x1, y1, x2, y2] = box, dx = Math.round((x2 - x1) * 0.15), dy = Math.round((y2 - y1) * 0.18), inner = inkOf(page, [x1 + dx, y1 + dy, x2 - dx, y2 - dy], true);
      return inner && (inner.box[3] - inner.box[1] > (y2 - y1) * 0.3 ? inner.box[2] - inner.box[0] > (x2 - x1) * 0.2 : false);
    }
    const ink = inkOf(page, box);
    if (!ink) return mode === "b" ? [] : "";
    const [x1, y1, x2, y2] = ink.box, w = x2 - x1, h = y2 - y1;
    const zoom = mode === "b" ? Math.max(1, Math.min(4, 1400 / (box[2] - box[0]))) : Math.max(0.5, Math.min(6, (mode === "t" ? 46 : 60) / h)), pad = 24;
    const c = canvasOf(w * zoom + pad * 2, h * zoom + pad * 2), g = draw(c);
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = "high"; g.drawImage(ink.canvas, x1, y1, w, h, pad, pad, w * zoom, h * zoom);
    const r = await this.#with(mode, (k) => k.recognize(c, {}, { text: true, blocks: mode === "b" }));
    if (mode in DIGITS) {
      let t = numberOf(r.data.text ?? "", ink);
      if (!/\d/.test(t)) t = numberOf((await this.#with("one", (k) => k.recognize(c, {}, { text: true }))).data.text ?? "", ink) || t;   // a lone digit without a list of what to expect
      return t;
    }
    if (mode !== "b") return (r.data.text ?? "").trim();
    const found = (r.data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ t: l.words.map((k) => k.text).join(" ").trim(), y: box[1] + y1 + ((l.bbox.y0 + l.bbox.y1) / 2 - pad) / zoom, h: (l.bbox.y1 - l.bbox.y0) / zoom })).filter((l) => /[\p{L}\d]/u.test(l.t));
    if (!found.length) { const t = ((await this.#with("t", (k) => k.recognize(c, {}, { text: true }))).data.text ?? "").trim(); return t ? [{ t, y: box[1] + (y1 + y2) / 2, h }] : []; }
    return found;
  }

  /**
   * A picture as text: { width, height, lines, forms: [{ id, values, box }] }, in the units given by width and height.
   * `draw(long)` paints it with its longer side that many pixels long. A quick look at a small copy tells pictures without
   * print from pages worth reading in full.
   */
  async read({ width, height, draw: paint }, { deep = false } = {}) {
    const small = grey(await paint(1200)), k1 = small.width / width, words = (ls) => ls.flatMap((l) => l.words).filter((w) => w.c > 75 && /\p{L}{3}/u.test(w.t)).length;
    let lines = await this.lines(small, k1);
    const nothing = { width, height, lines: [], forms: [] };
    if (words(lines) < 4 && !(deep && isPrint(small))) return nothing;
    const page = grey(await paint(2600)), k = page.width / width;
    if (k > k1 * 1.15) { const again = await this.lines(page, k); if (words(again) > words(lines) * 0.8) lines = again; }
    if (words(lines) < 4) return nothing;
    const forms = [];
    for (const f of findLayouts(lines, width, height)) {
      const at = { ...f, kx: f.kx * k, ky: f.ky * k, dx: f.dx * k, dy: f.dy * k }, l = LAYOUTS[f.id], values = {};
      await Promise.all(Object.entries(l.fields).filter(([n]) => n !== "levels").map(async ([n, b]) => { values[n] = await this.field(page, boxOn(at, b), b[4]); }));
      if (l.fields.levels) {   // a level stands beside each class
        const [x1, , x2] = boxOn(at, l.fields.levels);
        values.levels = await Promise.all(values.classes.map((c) => this.field(page, [x1, Math.round(c.y - Math.max(c.h, 14 * at.ky) * 0.75), x2, Math.round(c.y + Math.max(c.h, 14 * at.ky) * 0.75)], "n")));
      }
      forms.push({ ...f, values, box: boxOn(f, l.frame).map((v) => Math.max(0, v)) });
    }
    return { width, height, lines, forms };
  }

  /** An image file or bitmap as something to read. */
  static source(image) {
    const { width, height } = image, long = Math.max(width, height);
    return { width, height, draw: (want) => { const k = Math.min(3, want / long), c = canvasOf(width * k, height * k), g = draw(c); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(image, 0, 0, c.width, c.height); return c; } };
  }
}
