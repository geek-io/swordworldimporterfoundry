/**
 * Printed forms that are pictures: the official character sheet, and the cards of the Starter Set.
 * A form is found on a page by the words printed on it, and its boxes are then read one at a time, which text recognition
 * does far better than a whole page of small numbers.
 *
 * Field: [x1, y1, x2, y2, mode] in the units of the form. Modes: n digits, s digits with signs, t one line, b lines, m a mark (circle or dash).
 */
import { key } from "./util.js";

const rows = (x1, x2, tops, mode) => tops.slice(0, -1).map((y, i) => [x1, y + 1, x2, tops[i + 1] - 1, mode]);
const steps = (from, step, n) => Array.from({ length: n + 1 }, (_, i) => Math.round((from + i * step) * 10) / 10);
const list = (name, boxes) => Object.fromEntries(boxes.map((b, i) => [`${name}.${i}`, b]));
const scores = (x1, x2, m1, m2, tops, a, b) => Object.fromEntries(["dex", "agi", "str", "vit", "int", "mnd"].flatMap((k, i) => [[`score.${k}`, [x1, tops[i] + a, x2, tops[i] + b, "s"]], [`mod.${k}`, [m1, tops[i] + a, m2, tops[i] + b, "n"]]]));

export const LAYOUTS = {
  /** Character sheet, version 3.0, left page. */
  front: {
    words: [["character", 513, 66], ["gender", 679, 115], ["racial", 504, 165], ["abilities", 544, 165], ["growth", 658, 227], ["dexterity", 747, 249], ["agility", 744, 301], ["strength", 746, 359], ["vitality", 746, 410], ["intelligence", 749, 462], ["reputation", 209, 383], ["history", 199, 476], ["profile", 239, 475], ["packages", 739, 583], ["movement", 826, 646], ["observation", 826, 697], ["soulscars", 415, 906], ["experience", 201, 908], ["combat", 526, 815], ["techniques", 712, 816], ["spellsongs", 767, 816], ["languages", 219, 963], ["celestial", 232, 1016], ["arcana", 185, 1034], ["automatically", 527, 1010], ["acquired", 591, 1010]],
    must: ["combat", "languages", "history", "reputation", "automatically", "celestial", "spellsongs"], frame: [160, 50, 866, 1080],
    fields: {
      level: [393, 412, 444, 446, "n"], name: [490, 75, 716, 106, "t"], race: [530, 124, 716, 153, "t"], racial: [490, 172, 717, 203, "b"], background: [240, 487, 466, 507, "t"],
      ...scores(709, 782, 815, 852, [249, 302, 356, 409, 463, 516], 7, 42), classes: [490, 598, 609, 790, "b"], levels: [614, 598, 654, 790, "n"],
      ...list("lang", rows(164, 267, steps(971, 17.7, 6), "t")), ...list("talk", rows(270, 290, steps(971, 17.7, 6), "m")), ...list("read", rows(292, 312, steps(971, 17.7, 6), "m")),
      ...list("lang2", rows(319, 424, steps(953.5, 17.7, 7), "t")), ...list("talk2", rows(427, 446, steps(953.5, 17.7, 7), "m")), ...list("read2", rows(449, 468, steps(953.5, 17.7, 7), "m")),
      ...list("feat", rows(500, 663, steps(824.5, 22.2, 8), "t")), auto: [489, 1018, 663, 1076, "b"], arts: [680, 826, 855, 1076, "b"],
    },
  },
  /** Character sheet, version 3.0, right page. */
  back: {
    words: [["monster", 1145, 52], ["initiative", 1361, 55], ["limited", 1478, 49], ["section", 980, 361], ["accessory", 1143, 362], ["grappler", 1398, 361], ["fortitude", 1619, 630], ["willpower", 1621, 684], ["money", 996, 749], ["deposit", 1043, 750], ["debt", 1088, 749], ["items", 1269, 749], ["possession", 1330, 749], ["consumables", 1487, 836], ["tables", 1010, 835], ["waterskin", 1528, 777], ["kadokawa", 1624, 1084], ["2022", 1530, 1084]],
    must: ["money", "possession", "section", "consumables", "fortitude"], frame: [955, 40, 1655, 1090],
    fields: {
      hp: [963, 640, 1034, 672, "n"], mp: [963, 693, 1034, 726, "n"], money: [962, 757, 1220, 786, "t"],
      ...list("weapon", rows(959, 1097, steps(181, 22.2, 5), "t")), ...list("stance", rows(1101, 1129, steps(181, 22.2, 5), "t")),
      armor: [1310, 418, 1497, 440, "t"], shield: [1310, 441, 1497, 461, "t"], other: [1310, 464, 1497, 504, "b"],
      ...list("worn", rows(995, 1266, steps(373, 24.35, 10), "t")), items: [1240, 761, 1449, 1073, "b"], ...list("use", rows(1462, 1567, steps(844, 15.6, 4), "t")),
    },
  },
  /** Character sheet of Tales of the Dragon's Remains Blade, left page. */
  frontTales: {
    words: [["character", 524, 106], ["racial", 512, 233], ["abilities", 567, 233], ["dexterity", 819, 341], ["agility", 822, 411], ["strength", 821, 481], ["vitality", 820, 549], ["intelligence", 821, 616], ["honor", 116, 549], ["history", 115, 634], ["profile", 171, 633], ["movement", 923, 851], ["observation", 925, 918], ["experience", 120, 987], ["soulscars", 401, 987], ["combat", 558, 1066], ["support", 100, 1225], ["duration", 383, 1242], ["details", 590, 1244], ["techniques", 773, 1244], ["spellsongs", 848, 1244]],
    must: ["support", "details", "honor", "duration"], frame: [65, 90, 975, 1410],
    fields: {
      level: [365, 557, 436, 592, "n"], name: [488, 116, 785, 180, "t"], race: [524, 198, 700, 220, "t"], racial: [488, 244, 785, 283, "b"], background: [72, 672, 462, 760, "b"],
      ...scores(772, 866, 904, 958, [341, 410, 479, 548, 616, 685], 10, 55), classes: [490, 791, 645, 1038, "b"], levels: [650, 791, 702, 1038, "n"],
      ...list("lang", rows(72, 204, steps(1069, 23, 6), "t")), ...list("talk", rows(208, 233, steps(1069, 23, 6), "m")), ...list("read", rows(237, 262, steps(1069, 23, 6), "m")),
      ...list("lang2", rows(272, 405, steps(1047, 22.8, 7), "t")), ...list("talk2", rows(409, 434, steps(1047, 22.8, 7), "m")), ...list("read2", rows(438, 463, steps(1047, 22.8, 7), "m")),
      ...list("feat", [...rows(502, 720, steps(1075, 28.6, 5), "t"), ...rows(752, 960, steps(1075, 28.6, 3), "t")]), auto: [728, 1182, 960, 1216, "b"], arts: [736, 1253, 960, 1404, "b"], support: [70, 1253, 720, 1405, "b"],
    },
  },
  /** Character sheet of Tales of the Dragon's Remains Blade, right page. */
  backTales: {
    words: [["emono", 190, 256], ["limited", 770, 87], ["spacing", 790, 242], ["section", 130, 593], ["accessory", 335, 592], ["fortitude", 956, 937], ["willpower", 954, 1007], ["items", 504, 1092], ["possession", 586, 1092], ["consumables", 784, 1203], ["table", 168, 1098], ["bubble", 475, 1418], ["remains", 658, 1418], ["supplement", 423, 1419], ["enhancements", 869, 165]],
    must: ["emono", "bubble", "remains", "supplement", "spacing"], frame: [95, 80, 1000, 1425],
    fields: {
      hp: [107, 948, 196, 992, "n"], mp: [107, 1018, 196, 1060, "n"], money: [745, 1334, 975, 1396, "t"],
      ...list("weapon", rows(103, 360, steps(285, 57.2, 4), "t")), ...list("stance", rows(366, 418, steps(285, 57.2, 4), "t")),
      armor: [560, 666, 797, 690, "t"], shield: [560, 694, 797, 719, "t"], other: [560, 722, 797, 775, "b"],
      ...list("worn", rows(149, 498, steps(606, 31.4, 10), "t")), items: [465, 1102, 733, 1402, "b"], ...list("use", rows(752, 884, steps(1213, 20, 4), "t")),
    },
  },
  /** Starter Set: back of a monster card. */
  monsterCard: {
    whole: [0.93, 1.07], need: [["unique", "disposition", "perception", "habitat", "soulscars"], ["accuracy", "evasion", "habitat", "initiative", "intelligence", "weakness", "skills", "fortitude"]], frame: [0, 0, 1000, 1000],
    fields: {
      obscurity: [45, 64, 112, 104, "n"], vulnerability: [126, 64, 196, 104, "n"], name: [235, 32, 820, 88, "t"], weakness: [250, 92, 770, 128, "t"], info: [55, 148, 702, 328, "b"],
      level: [722, 184, 818, 234, "n"], type: [838, 184, 944, 234, "t"], fortitude: [718, 276, 820, 326, "s"], willpower: [838, 276, 944, 326, "s"],
      ...list("style", [[46, 392, 168, 452, "b"]]), hit: [177, 392, 300, 428, "s"], damage: [308, 398, 431, 446, "s"], dodge: [440, 392, 562, 428, "s"], defense: [571, 398, 694, 446, "n"], hp: [703, 398, 826, 446, "n"], mp: [834, 398, 958, 446, "n"],
      skills: [46, 512, 958, 866, "b"], ...list("roll", [0, 1, 2, 3].map((i) => [82 + i * 221.5, 877, 282 + i * 221.5, 901, "t"])), ...list("loot", [0, 1, 2, 3].map((i) => [80 + i * 221.5, 904, 284 + i * 221.5, 953, "b"])),
    },
  },
  /** Starter Set: character card. The whole picture is the form. */
  pcCard: {
    whole: [0.93, 1.07], need: [["racial", "talk", "language"], ["combat", "feats", "read", "accuracy"], ["yrs", "strength", "accuracy", "willpower", "scores", "fighter"]], frame: [0, 0, 1000, 1000], portrait: [27, 27, 427, 427],
    fields: {
      name: [465, 42, 708, 112, "t"], level: [783, 84, 824, 136, "n"], race: [462, 137, 690, 172, "t"],
      ...list("class", [[462, 218, 603, 256, "t"], [650, 218, 787, 256, "t"], [462, 262, 603, 297, "t"], [650, 262, 787, 297, "t"]]), ...list("clslevel", [[609, 218, 641, 256, "n"], [793, 218, 827, 256, "n"], [609, 262, 641, 297, "n"], [793, 262, 827, 297, "n"]]),
      ...Object.fromEntries(["dex", "agi", "str", "vit", "int", "mnd"].flatMap((k, i) => [[`score.${k}`, [558, 349 + i * 34.6, 599, 382 + i * 34.6, "n"]], [`mod.${k}`, [606, 349 + i * 34.6, 644, 382 + i * 34.6, "n"]]])),
      hp: [90, 510, 152, 562, "n"], mp: [90, 675, 152, 727, "n"], racial: [462, 597, 634, 684, "b"], feats: [655, 595, 828, 684, "b"],
      ...list("lang", rows(462, 680, steps(732, 25.2, 4), "t")), ...list("talk", rows(692, 752, steps(732, 25.2, 4), "m")), ...list("read", rows(768, 828, steps(732, 25.2, 4), "m")),
    },
  },
  /** Starter Set: weapon and consumable cards. */
  itemCard: {
    whole: [3.6, 4.4], need: [["power", "price", "minimum", "strength", "critical", "consumable"]], frame: [0, 0, 1000, 250], art: true,
    fields: { name: [75, 36, 290, 124, "b"], note: [72, 176, 408, 234, "b"], power: [434, 103, 560, 132, "t"], price: [72, 190, 240, 236, "t"], accuracy: [335, 68, 418, 128, "s"], damage: [862, 68, 945, 128, "s"], crit: [438, 20, 462, 42, "n"], ...list("row", Array.from({ length: 10 }, (_, i) => [478 + i * 35.6, 77, 509 + i * 35.6, 102, "n"])) },
  },
  /** Starter Set: armor and shield cards. */
  armorCard: {
    whole: [0.23, 0.28], need: [["evasion", "defense", "armor", "minimum", "price"]], frame: [0, 0, 250, 1000], art: true,
    fields: { name: [18, 44, 236, 168, "b"], evasion: [80, 596, 192, 684, "s"], defense: [80, 742, 192, 828, "s"], note: [50, 846, 246, 924, "b"] },
  },
};

const twin = (a, b) => Math.abs(a.dx - b.dx) < 40 * a.kx && Math.abs(a.dy - b.dy) < 40 * a.ky;

const wordsOf = (lines) => lines.flatMap((l) => l.words).filter((w) => w.c > 45 && /[\p{L}\d]{3}/u.test(w.t)).map((w) => ({ k: key(w.t).replace(/ /g, ""), x: (w.b[0] + w.b[2]) / 2, y: (w.b[1] + w.b[3]) / 2, w }));

/** The forms on a picture: [{ id, kx, ky, dx, dy, score }], where a point of the form lies at x * kx + dx, y * ky + dy. */
export function findLayouts(lines, width, height) {
  const words = wordsOf(lines), out = [], seen = new Set(words.map((w) => w.k)), ratio = width / height;
  for (const [id, l] of Object.entries(LAYOUTS)) if (l.whole && ratio > l.whole[0] && ratio < l.whole[1] && l.need.every((g) => g.some((n) => seen.has(n)))) out.push({ id, kx: width / l.frame[2], ky: height / l.frame[3], dx: 0, dy: 0, score: 0 });
  if (out.length) return out.slice(0, 1);
  for (const [id, l] of Object.entries(LAYOUTS)) {
    if (!l.words) continue;
    const at = l.words.map(([k, x, y]) => ({ k, x, y, hits: words.filter((w) => w.k === k || (k.length > 6 && w.k.includes(k))) })), taken = new Set();
    for (;;) {
      let best = null;
      for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
        const a = at[i], b = at[j];
        if (Math.abs(a.x - b.x) < 90 || Math.abs(a.y - b.y) < 90) continue;
        for (const p of a.hits) for (const q of b.hits) {
          if (taken.has(p) || taken.has(q)) continue;
          const kx = (p.x - q.x) / (a.x - b.x), ky = (p.y - q.y) / (a.y - b.y);
          if (!(kx > 0.2 && ky > 0.2) || Math.abs(kx / ky - 1) > 0.09) continue;
          const dx = p.x - a.x * kx, dy = p.y - a.y * ky, used = [];
          for (const c of at) { const hit = c.hits.find((w) => !taken.has(w) && Math.abs(w.x - c.x * kx - dx) < 9 * kx && Math.abs(w.y - c.y * ky - dy) < 9 * ky); if (hit) used.push([c, hit]); }
          if (!best || used.length > best.used.length) best = { used };
        }
      }
      if (!best || best.used.length < 5 || !best.used.some(([c]) => l.must.includes(c.k))) break;
      for (const [, w] of best.used) taken.add(w);
      const fit = (axis) => {   // least squares over every word that was found
        const n = best.used.length, u = best.used.map(([c]) => c[axis]), v = best.used.map(([, w]) => w[axis]), mu = u.reduce((s, x) => s + x, 0) / n, mv = v.reduce((s, x) => s + x, 0) / n;
        const k = u.reduce((s, x, i) => s + (x - mu) * (v[i] - mv), 0) / u.reduce((s, x) => s + (x - mu) ** 2, 0);
        return [k, mv - mu * k];
      };
      const [kx, dx] = fit("x"), [ky, dy] = fit("y");
      out.push({ id, kx, ky, dx, dy, score: best.used.length });
    }
  }
  // on a double page both halves lie in one frame: a half that was found gives the place of the other
  if (out.some((f) => f.id === "front" && out.some((b) => b.id === "back" && twin(f, b)))) for (const f of [...out]) if (/^(?:front|back)$/.test(f.id) && !out.some((o) => o.id !== f.id && twin(f, o))) out.push({ ...f, id: f.id === "front" ? "back" : "front", score: 5 });
  // two editions of the sheet share many words: at one place the better fit counts
  const box = (f) => { const [x, y, x2, y2] = LAYOUTS[f.id].frame; return [x * f.kx + f.dx, y * f.ky + f.dy, x2 * f.kx + f.dx, y2 * f.ky + f.dy]; };
  const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) / ((a[2] - a[0]) * (a[3] - a[1]));
  return out.sort((a, b) => b.score - a.score).filter((f, i, all) => !all.slice(0, i).some((o) => over(box(f), box(o)) > 0.4)).sort((a, b) => box(a)[1] - box(b)[1] > 100 ? 1 : box(b)[1] - box(a)[1] > 100 ? -1 : box(a)[0] - box(b)[0]);
}

/** A field's box on the picture. */
export const boxOn = (f, [x1, y1, x2, y2]) => [x1 * f.kx + f.dx, y1 * f.ky + f.dy, x2 * f.kx + f.dx, y2 * f.ky + f.dy].map(Math.round);
