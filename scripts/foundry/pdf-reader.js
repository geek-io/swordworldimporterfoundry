/** Reads a PDF in the browser with the bundled PDF.js: positioned text for the parsers, and the book's own pictures. */
import { path } from "../constants.js";
import { entryKey } from "../core/build.js";
import { hideAdditions, moduleWorker } from "./background.js";
import { alphaBounds, cutOut, squared, toBlob } from "./canvas.js";
import { looksPrinted } from "./ocr.js";

let lib = null, background;
async function pdfjs() {
  if (!lib) {
    lib = await import(foundry.utils.getRoute(path("vendor/pdfjs/pdf.min.mjs")));
    lib.GlobalWorkerOptions.workerSrc = foundry.utils.getRoute(path("vendor/pdfjs/pdf.worker.min.mjs"));
  }
  return lib;
}

const fontName = (page, id) => { try { return page.commonObjs.get(id)?.name ?? ""; } catch { return ""; } };

async function open(file, options = {}) {
  hideAdditions();
  const js = await pdfjs(), base = foundry.utils.getRoute(path("vendor/pdfjs/"));
  // our own worker: PDF.js would read on the page itself, among the other modules, when one of those has loaded its own copy
  background ??= moduleWorker(new URL(js.GlobalWorkerOptions.workerSrc, location.href).href).then((port) => (port ? new js.PDFWorker({ port, verbosity: 0 }) : null));
  const worker = await background;
  return js.getDocument({ data: new Uint8Array(await file.arrayBuffer()), fontExtraProperties: true, verbosity: 0, wasmUrl: `${base}wasm/`, standardFontDataUrl: `${base}standard_fonts/`, ...(worker ? { worker } : {}), ...options }).promise;
}

/** Rectangles of table cells: word processors clip the text of every cell to its box. [[x1, y1, x2, y2]] */
export function cellBoxes({ OPS, Util }, ops, vp) {
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [], out = new Map();
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i];
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.restore) m = stack.pop() ?? m;
    else if (fn === OPS.transform) m = Util.transform(m, a);
    else if (fn === OPS.constructPath && a[0] === OPS.endPath && a[2]) {
      const t = Util.transform(vp.transform, m), b = a[2];
      const xs = [b[0], b[2]].flatMap((x) => [b[1], b[3]].map((y) => x * t[0] + y * t[2] + t[4])), ys = [b[0], b[2]].flatMap((x) => [b[1], b[3]].map((y) => x * t[1] + y * t[3] + t[5]));
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => Math.round(v * 10) / 10), w = box[2] - box[0], h = box[3] - box[1];
      if (w > 5 && h > 5 && w < vp.width * 0.95 && h < vp.height * 0.95) out.set(box.join(), box);
    }
  });
  return [...out.values()];
}

/** Where the pictures of a page stand: the reader leaves them out, so that a placement followed by nothing marks one. [[x1, y1, x2, y2]] */
export function pictureBoxes({ OPS, Util }, ops, vp) {
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [], out = [];
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i];
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.transform) m = Util.transform(m, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a[0]) m = Util.transform(m, a[0]); }
    else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) {
      if (ops.fnArray[i - 1] === OPS.transform || ops.fnArray[i - 1] === OPS.paintImageXObject) {
        const t = Util.transform(vp.transform, m), xs = [t[4], t[4] + t[0], t[4] + t[2], t[4] + t[0] + t[2]], ys = [t[5], t[5] + t[1], t[5] + t[3], t[5] + t[1] + t[3]];
        const box = [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys)), Math.min(vp.width, Math.max(...xs)), Math.min(vp.height, Math.max(...ys))].map((v) => Math.round(v));
        if ((box[2] - box[0]) * (box[3] - box[1]) > vp.width * vp.height * 0.03 && box[2] > box[0] && box[3] > box[1]) out.push(box);
      }
      m = stack.pop() ?? m;
    }
  });
  return out;
}

/** The bookmarks of a PDF with their place on the page: Map(page number -> [{ level, text, x, y }]). */
export async function bookmarks(pdf) {
  const out = new Map();
  const walk = async (list, level) => {
    for (const o of list ?? []) {
      try {
        const dest = typeof o.dest === "string" ? await pdf.getDestination(o.dest) : o.dest;
        if (dest?.[0] && o.title?.trim()) {
          const n = typeof dest[0] === "number" ? dest[0] : await pdf.getPageIndex(dest[0]), vp = (await pdf.getPage(n + 1)).getViewport({ scale: 1 });
          const [x, y] = vp.convertToViewportPoint(typeof dest[2] === "number" ? dest[2] : 0, typeof dest[3] === "number" ? dest[3] : vp.height);
          if (!out.has(n + 1)) out.set(n + 1, []);
          out.get(n + 1).push({ level, text: o.title.trim(), x, y });
        }
      } catch { /* a bookmark without a usable target is of no help here */ }
      await walk(o.items, level + 1);
    }
  };
  await walk(await pdf.getOutline(), 0);
  return out;
}

/** Text of a PDF file, as pages of { num, width, height, items, cells, pics, marks }. */
export async function readPdfText(file, progress = () => {}) {
  const pdf = await open(file, { maxImageSize: 1 });   // decoding pictures is by far the slowest part and is not needed here
  const js = await pdfjs(), pages = [], marks = await bookmarks(pdf);
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const ops = await page.getOperatorList();   // also loads the fonts, so that headings can be told from body text by font name
    const vp = page.getViewport({ scale: 1 });
    const text = await page.getTextContent();
    const items = text.items.filter((i) => i.str?.trim()).map((i) => {
      const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]);
      return { x, y, w: i.width, s: Math.hypot(i.transform[2], i.transform[3]), f: fontName(page, i.fontName), t: i.str };
    });
    pages.push({ num: n, width: vp.width, height: vp.height, items, cells: cellBoxes(js, ops, vp), pics: pictureBoxes(js, ops, vp), marks: marks.get(n) ?? [] });
    page.cleanup();
    progress(n, pdf.numPages);
  }
  await pdf.destroy();
  return pages;
}

/**
 * What text recognition finds on the pages of a PDF that hold a picture instead of text, such as character sheets, maps and
 * whole scans: [{ num, width, height, lines, forms, title }] in the units of the page. `stop()` ends the work early.
 */
export async function readPictures(file, pages, ocr, { progress = () => {}, stop = () => false } = {}) {
  const chars = (p) => p.items.reduce((n, i) => n + i.t.trim().length, 0), part = (p) => Math.max(0, ...p.pics.map(([x, y, x2, y2]) => (x2 - x) * (y2 - y))) / (p.width * p.height);
  const bare = (p) => chars(p) < 40 && !(p.num === 1 && pages.length > 4), todo = pages.filter((p) => bare(p) || (part(p) > 0.3 && chars(p) < 700)); // dense text over a big picture is a page background
  if (!todo.length) return [];
  const pdf = await open(file), out = [];
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: ocr.size }, async () => {
    while (next < todo.length && !stop() && !ocr.broken) {
      const p = todo[next++];
      try {
        const page = await pdf.getPage(p.num), source = { width: p.width, height: p.height, draw: (long) => renderPage(page, long / Math.max(p.width, p.height)) };
        // beside text only something printed is worth a look, such as a filled-in sheet, and not a painting
        if (bare(p) || looksPrinted(await source.draw(500))) {
          const r = await ocr.read(source, { deep: true });
          if (r.lines.length && (bare(p) || r.forms.length)) out.push({ ...r, num: p.num, bare: bare(p), title: [...p.items].filter((i) => /\p{L}{3}/u.test(i.t)).sort((a, b) => b.s - a.s)[0]?.t.trim() ?? "" });
        }
        page.cleanup();
      } catch (err) { console.warn(`Sword World Importer | page ${p.num} could not be read as a picture`, err); }
      progress(++done, todo.length);
    }
  }));
  await pdf.destroy();
  return out.sort((a, b) => a.num - b.num);
}

/** Pictures drawn on a page, with their place on the page: [{ id, x, y, x2, y2 }]. */
async function imagesOn(js, page) {
  const { OPS, Util } = js, ops = await page.getOperatorList(), vp = page.getViewport({ scale: 1 });
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [], out = [];
  ops.fnArray.forEach((fn, i) => {
    const a = ops.argsArray[i];
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.restore) m = stack.pop() ?? m;
    else if (fn === OPS.transform) m = Util.transform(m, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a[0]) m = Util.transform(m, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) m = stack.pop() ?? m;
    else if (fn === OPS.paintImageXObject && typeof a[0] === "string") {
      const t = Util.transform(vp.transform, m);
      const xs = [t[4], t[4] + t[0], t[4] + t[2], t[4] + t[0] + t[2]], ys = [t[5], t[5] + t[1], t[5] + t[3], t[5] + t[1] + t[3]];
      out.push({ id: a[0], x: Math.min(...xs), x2: Math.max(...xs), y: Math.min(...ys), y2: Math.max(...ys) });
    }
  });
  return out;
}

const objectOf = (page, id) => new Promise((resolve) => {
  const store = id.startsWith("g_") ? page.commonObjs : page.objs;
  const timer = setTimeout(() => resolve(null), 8000);
  try { store.get(id, (o) => { clearTimeout(timer); resolve(o); }); } catch { clearTimeout(timer); resolve(null); }
});

/** Paint a decoded PDF image on a canvas, no larger than `max` pixels. */
function toCanvas(js, img, max = 1024) {
  if (!img) return null;
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (img.bitmap) g.drawImage(img.bitmap, 0, 0);
  else if (img.data) {
    const n = img.width * img.height, rgba = new Uint8ClampedArray(n * 4), s = img.data, K = js.ImageKind;
    if (img.kind === K.RGBA_32BPP) rgba.set(s.subarray(0, n * 4));
    else if (img.kind === K.RGB_24BPP) for (let i = 0, j = 0; i < n; i++) { rgba[i * 4] = s[j++]; rgba[i * 4 + 1] = s[j++]; rgba[i * 4 + 2] = s[j++]; rgba[i * 4 + 3] = 255; }
    else return null;
    g.putImageData(new ImageData(rgba, img.width, img.height), 0, 0);
  } else return null;
  const k = Math.min(1, max / Math.max(c.width, c.height));
  if (k === 1) return c;
  const d = document.createElement("canvas");
  d.width = Math.max(1, Math.round(c.width * k)); d.height = Math.max(1, Math.round(c.height * k));
  const dg = d.getContext("2d", { willReadFrequently: true });
  dg.imageSmoothingQuality = "high"; dg.drawImage(c, 0, 0, d.width, d.height);
  return d;
}

async function renderPage(page, scale) {
  const vp = page.getViewport({ scale }), c = document.createElement("canvas");
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  await page.render({ canvas: c, canvasContext: c.getContext("2d", { willReadFrequently: true }), viewport: vp }).promise;
  return c;
}

/** Lowest result whose cell in the printed Power Table header is tinted red. Null when nothing is tinted. */
function criticalFrom(canvas, cells, scale) {
  const g = canvas.getContext("2d");
  const tint = (c) => {
    // sample beside and above the digit, where the cell colour shows
    const px = g.getImageData(Math.round((c.x - 2) * scale), Math.round((c.y - c.s * 0.75) * scale), 2, Math.max(2, Math.round(c.s * 0.6 * scale))).data;
    let r = 0, o = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; o += (px[i + 1] + px[i + 2]) / 2; }
    return (r - o) / (px.length / 4);
  };
  const red = cells.filter((c) => c.n > 2 && tint(c) > 60).map((c) => c.n);
  return red.length && red.length < 9 ? Math.min(...red) : null;
}

/**
 * Pictures for the entries of a document: Map(entry key -> { blob, name }), and "page:N" for full-page pictures.
 * Also reads printed critical values into weapon entries.
 */
export async function extractArt(file, entries, { art = true, progress = () => {} } = {}) {
  const out = new Map(), byPage = new Map();
  const want = (n, job) => { if (!byPage.has(n)) byPage.set(n, []); byPage.get(n).push(job); };
  for (const e of entries) {
    if (art && e.art?.page) want(e.art.page, { type: "art", e });
    if (e.critCells) want(e.page, { type: "crit", e });
    if (art && e.kind === "journal") for (const p of e.pages ?? []) {
      if (p.image) want(p.image, { type: "page", n: p.image });
      for (const [, n, box] of (p.html ?? "").matchAll(/data-swi-pic="(\d+):([\d,]+)"/g)) want(Number(n), { type: "part", id: `${n}:${box}`, box: box.split(",").map(Number) });
    }
  }
  if (!byPage.size) return out;
  const js = await pdfjs(), pdf = await open(file);
  let done = 0;
  for (const [n, jobs] of [...byPage].sort((a, b) => a[0] - b[0])) {
    try {
      const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 });
      if (jobs.some((j) => j.type === "crit")) {
        const c = await renderPage(page, 3);
        for (const j of jobs.filter((x) => x.type === "crit")) { const crit = criticalFrom(c, j.e.critCells, 3); if (crit) j.e.crit = crit; }
      }
      if (jobs.some((j) => j.type === "page")) { const b = await toBlob(await renderPage(page, 2.5)); if (b) out.set(`page:${n}`, { blob: b, name: `page-${n}` }); }
      const partsOf = jobs.filter((j) => j.type === "part");
      if (partsOf.length) {
        const c = await renderPage(page, 2.5);
        for (const { id, box } of partsOf) {
          const [x, y, x2, y2] = box.map((v) => Math.round(v * 2.5)), cut = document.createElement("canvas");
          cut.width = x2 - x; cut.height = y2 - y;
          cut.getContext("2d").drawImage(c, -x, -y);
          const b = await toBlob(cut);
          if (b) out.set(`page:${id}`, { blob: b, name: `page-${id.replace(/\D+/g, "-")}` });
        }
      }
      const arts = jobs.filter((j) => j.type === "art");
      if (arts.length) {
        const seen = new Map();
        const images = (await imagesOn(js, page)).map((i) => {
          const x = Math.max(0, i.x), y = Math.max(0, i.y), x2 = Math.min(vp.width, i.x2), y2 = Math.min(vp.height, i.y2);
          return { ...i, vis: Math.max(0, x2 - x) * Math.max(0, y2 - y), cx: (i.x + i.x2) / 2, cy: (i.y + i.y2) / 2 };
        }).filter((i) => i.vis > 900 && i.vis < vp.width * vp.height * 0.75);
        const whole = (await imagesOn(js, page)).filter((i) => (Math.min(vp.width, i.x2) - Math.max(0, i.x)) * (Math.min(vp.height, i.y2) - Math.max(0, i.y)) > vp.width * vp.height * 0.2);
        const drawn = arts.some(({ e }) => e.art.crop) ? await renderPage(page, 3) : null;
        const canvasOf = async (i) => { if (!seen.has(i.id)) seen.set(i.id, toCanvas(js, await objectOf(page, i.id))); return seen.get(i.id); };
        for (const { e } of arts) {
          const a = e.art;
          let pick = null;
          if (a.crop) {
            const [x, y, x2, low] = a.crop.map((v) => Math.round(v * 3)), y2 = a.face ? Math.min(low, y + x2 - x) : low, part = document.createElement("canvas");
            part.width = x2 - x; part.height = y2 - y;
            part.getContext("2d", { willReadFrequently: true }).drawImage(drawn, -x, -y);
            const cut = a.paper || a.face ? part : cutOut(part);   // thin line art would lose its white parts
            if (cut) pick = squared(cut);
          } else if (a.portrait) {
            // the page frame is drawn first, the character over it
            const last = whole.length > 1 ? await canvasOf(whole.at(-1)) : null;
            if (last) pick = squared(last);
          } else if (a.largest) {
            for (const i of [...images].sort((p, q) => q.vis - p.vis).slice(0, 4)) { const c = await canvasOf(i); if (c) { pick = c; break; } }
            if (pick) { const b = alphaBounds(pick); pick = b.clear > 0.02 ? squared(pick, b) : squared(pick); }
          } else {
            // item art is a cut-out: a picture with see-through parts, centred inside the card
            const mx = (a.x + a.x2) / 2, my = (a.y + a.y2) / 2;
            const near = images.filter((i) => i.cx >= a.x && i.cx <= a.x2 && i.cy >= a.y && i.cy <= a.y2).sort((p, q) => q.vis - p.vis);
            let best = null;
            for (const i of near) {
              const c = await canvasOf(i);
              if (!c) continue;
              const b = alphaBounds(c);
              if (b.clear < 0.03 || b.x2 < 0) continue;
              const score = i.vis - (Math.abs(i.cx - mx) + Math.abs(i.cy - my)) * 40;
              if (!best || score > best.score) best = { c, b, score };
            }
            if (best) pick = squared(best.c, best.b);
          }
          const blob = pick ? await toBlob(pick) : null;
          if (blob) { e.artKey = entryKey(e); out.set(e.artKey, { blob, name: e.artKey.replace(/[^a-z0-9-]+/g, "-") }); }
        }
      }
      page.cleanup();
    } catch (err) { console.warn(`Sword World Importer | pictures of page ${n} were skipped`, err); }
    progress(++done, byPage.size);
  }
  await pdf.destroy();
  return out;
}
