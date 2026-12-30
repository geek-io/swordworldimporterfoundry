/** Work on canvases shared by the PDF reader and the picture importer. */

/** Bounds of the visible pixels, and whether any pixel is see-through. */
export function alphaBounds(c) {
  const { width: w, height: h } = c, d = c.getContext("2d").getImageData(0, 0, w, h).data;
  let x1 = w, y1 = h, x2 = -1, y2 = -1, clear = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = d[(y * w + x) * 4 + 3];
    if (a < 24) clear++; else { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
  }
  return { x1, y1, x2, y2, clear: clear / (w * h) };
}

/** The largest figure on a white page, cut out: white that reaches the edge becomes see-through, and so does everything else that is not joined to the figure. */
export function cutOut(c) {
  const { width: w, height: h } = c, g = c.getContext("2d", { willReadFrequently: true }), img = g.getImageData(0, 0, w, h), d = img.data, group = new Int32Array(w * h), paper = (n) => Math.min(d[n * 4], d[n * 4 + 1], d[n * 4 + 2]) > 238;
  const fill = (start, id, test) => {
    const todo = [start];
    let size = 0;
    group[start] = id;
    while (todo.length) {
      const n = todo.pop(), x = n % w;
      size++;
      for (const m of [x ? n - 1 : -1, x < w - 1 ? n + 1 : -1, n - w, n + w]) if (m >= 0 && m < w * h && !group[m] && test(m)) { group[m] = id; todo.push(m); }
    }
    return size;
  };
  for (let n = 0; n < w * h; n++) { const x = n % w; if ((x === 0 || x === w - 1 || n < w || n >= w * (h - 1)) && !group[n] && paper(n)) fill(n, 1, paper); }
  let best = 0, most = 0;
  for (let n = 0, id = 2; n < w * h; n++) if (!group[n]) { const size = fill(n, id, () => true); if (size > most) { most = size; best = id; } id++; }
  if (!best) return null;
  for (let n = 0; n < w * h; n++) if (group[n] !== best) d[n * 4 + 3] = 0;
  g.putImageData(img, 0, 0);
  return c;
}

/** Trim to the visible part and centre it on a transparent square, so sheets and token frames do not distort it. */
export function squared(c, b = alphaBounds(c)) {
  if (b.x2 < 0) return null;
  const w = b.x2 - b.x1 + 1, h = b.y2 - b.y1 + 1, side = Math.min(512, Math.max(w, h)), k = side / Math.max(w, h);
  const s = document.createElement("canvas");
  s.width = s.height = side;
  const g = s.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(c, b.x1, b.y1, w, h, (side - w * k) / 2, (side - h * k) / 2, w * k, h * k);
  return s;
}

export const toBlob = (c) => new Promise((r) => c.toBlob(r, "image/webp", 0.9));
