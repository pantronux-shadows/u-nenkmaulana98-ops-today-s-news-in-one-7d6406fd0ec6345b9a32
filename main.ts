import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const OUT_PATH = process.env.ENTRY_OUT || "/output/entry.png";

type RGB = readonly [number, number, number];

const PALETTE = {
  paper: [247, 243, 232] as RGB,
  paperAlt: [239, 233, 218] as RGB,
  ink: [20, 20, 19] as RGB,
  inkMuted: [72, 69, 63] as RGB,
  rule: [188, 179, 162] as RGB,
  ruleDark: [35, 34, 31] as RGB,
  crimson: [158, 27, 27] as RGB,
  crimsonLight: [224, 92, 78] as RGB,
  slate: [28, 76, 110] as RGB,
  slateLight: [88, 146, 184] as RGB,
  ochre: [176, 118, 34] as RGB,
  ochreLight: [232, 184, 92] as RGB,
  deepNight: [16, 26, 48] as RGB,
  sand: [219, 198, 158] as RGB,
  sea: [44, 102, 128] as RGB,
  white: [252, 250, 244] as RGB,
};

class Canvas {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      const o = i * 3;
      this.data[o] = bg[0];
      this.data[o + 1] = bg[1];
      this.data[o + 2] = bg[2];
    }
  }

  blend(x: number, y: number, c: RGB, a: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const o = (y * this.w + x) * 3;
    if (a >= 0.999) {
      this.data[o] = c[0];
      this.data[o + 1] = c[1];
      this.data[o + 2] = c[2];
      return;
    }
    const inv = 1 - a;
    this.data[o] = Math.round(this.data[o] * inv + c[0] * a);
    this.data[o + 1] = Math.round(this.data[o + 1] * inv + c[1] * a);
    this.data[o + 2] = Math.round(this.data[o + 2] * inv + c[2] * a);
  }

  rect(x: number, y: number, w: number, h: number, c: RGB, a = 1): void {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.blend(px, py, c, a);
      }
    }
  }

  strokeRect(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }

  circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
    const x0 = Math.max(0, Math.floor(cx - r - 1));
    const y0 = Math.max(0, Math.floor(cy - r - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + 1));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + 1));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - r;
        const cov = Math.max(0, Math.min(1, 0.5 - d));
        if (cov > 0) this.blend(px, py, c, cov * a);
      }
    }
  }

  ring(cx: number, cy: number, r: number, thick: number, c: RGB, a = 1): void {
    const half = thick * 0.5;
    const x0 = Math.max(0, Math.floor(cx - r - half - 2));
    const y0 = Math.max(0, Math.floor(cy - r - half - 2));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + half + 2));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + half + 2));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const d = Math.abs(Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - r) - half;
        const cov = Math.max(0, Math.min(1, 0.5 - d));
        if (cov > 0) this.blend(px, py, c, cov * a);
      }
    }
  }

  line(x1: number, y1: number, x2: number, y2: number, thick: number, c: RGB, a = 1): void {
    const half = thick * 0.5;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - half - 2));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(x1, x2) + half + 2));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - half - 2));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(y1, y2) + half + 2));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const ux = px + 0.5 - x1;
        const uy = py + 0.5 - y1;
        const t = len2 > 0 ? Math.max(0, Math.min(1, (ux * dx + uy * dy) / len2)) : 0;
        const d = Math.hypot(ux - t * dx, uy - t * dy) - half;
        const cov = Math.max(0, Math.min(1, 0.5 - d));
        if (cov > 0) this.blend(px, py, c, cov * a);
      }
    }
  }

  poly(pts: ReadonlyArray<readonly [number, number]>, c: RGB, a = 1): void {
    if (pts.length < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of pts) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.h - 1, Math.ceil(maxY));
    for (let py = y0; py <= y1; py++) {
      const sy = py + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [xA, yA] = pts[i];
        const [xB, yB] = pts[(i + 1) % pts.length];
        if ((yA <= sy && yB > sy) || (yB <= sy && yA > sy)) {
          xs.push(xA + ((sy - yA) * (xB - xA)) / (yB - yA));
        }
      }
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const sx0 = Math.max(0, Math.ceil(xs[k] - 0.5));
        const sx1 = Math.min(this.w - 1, Math.floor(xs[k + 1] - 0.5));
        for (let px = sx0; px <= sx1; px++) {
          this.blend(px, py, c, a);
        }
      }
    }
  }

  gradV(x: number, y: number, w: number, h: number, top: RGB, bot: RGB): void {
    const x0 = Math.max(0, Math.floor(x));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y0 = Math.max(0, Math.floor(y));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      const t = h > 1 ? (py - y) / (h - 1) : 0;
      const c: RGB = [
        Math.round(top[0] + (bot[0] - top[0]) * t),
        Math.round(top[1] + (bot[1] - top[1]) * t),
        Math.round(top[2] + (bot[2] - top[2]) * t),
      ];
      for (let px = x0; px < x1; px++) this.blend(px, py, c, 1);
    }
  }
}

// Vector font on a 0..100 vertical em-box (cap: 12..80, x-height: 36..80, descender: 96)
const GLYPHS: Record<string, readonly [number, string]> = {
  " ": [32, ""],
  A: [66, "M8 80 L33 12 L58 80 M17 57 L49 57"],
  B: [64, "M12 80 L12 12 L40 12 Q56 12 56 28 Q56 44 38 45 L12 45 M38 45 Q58 46 58 63 Q58 80 40 80 L12 80"],
  C: [64, "M56 24 Q48 12 34 12 Q12 12 12 46 Q12 80 34 80 Q48 80 56 68"],
  D: [66, "M12 80 L12 12 L34 12 Q58 12 58 46 Q58 80 34 80 L12 80"],
  E: [58, "M50 12 L12 12 L12 80 L50 80 M12 45 L44 45"],
  F: [56, "M48 12 L12 12 L12 80 M12 45 L42 45"],
  G: [68, "M56 23 Q48 12 34 12 Q12 12 12 46 Q12 80 35 80 Q56 80 58 58 L58 48 L38 48"],
  H: [66, "M12 12 L12 80 M54 12 L54 80 M12 45 L54 45"],
  I: [34, "M17 12 L17 80 M8 12 L26 12 M8 80 L26 80"],
  J: [50, "M40 12 L40 62 Q40 80 24 80 Q12 80 10 66"],
  K: [64, "M12 12 L12 80 M54 12 L14 48 M25 38 L56 80"],
  L: [54, "M12 12 L12 80 L48 80"],
  M: [78, "M12 80 L12 12 L39 58 L66 12 L66 80"],
  N: [68, "M12 80 L12 12 L56 80 L56 12"],
  O: [70, "M35 12 Q12 12 12 46 Q12 80 35 80 Q58 80 58 46 Q58 12 35 12"],
  P: [62, "M12 80 L12 12 L38 12 Q54 12 54 30 Q54 48 38 48 L12 48"],
  Q: [70, "M35 12 Q12 12 12 46 Q12 80 35 80 Q58 80 58 46 Q58 12 35 12 M42 64 L60 85"],
  R: [64, "M12 80 L12 12 L38 12 Q54 12 54 29 Q54 46 38 46 L12 46 M35 46 L56 80"],
  S: [60, "M52 22 Q46 12 31 12 Q14 12 14 28 Q14 42 32 45 Q52 48 52 64 Q52 80 31 80 Q15 80 10 68"],
  T: [60, "M6 12 L54 12 M30 12 L30 80"],
  U: [66, "M12 12 L12 58 Q12 80 33 80 Q54 80 54 58 L54 12"],
  V: [64, "M8 12 L32 80 L56 12"],
  W: [86, "M8 12 L24 80 L43 32 L62 80 L78 12"],
  X: [62, "M10 12 L52 80 M52 12 L10 80"],
  Y: [60, "M8 12 L30 48 L52 12 M30 48 L30 80"],
  Z: [60, "M10 12 L50 12 L10 80 L50 80"],
  a: [54, "M14 43 Q22 36 32 36 Q44 36 44 50 L44 80 M44 55 Q24 54 15 62 Q10 68 14 75 Q20 81 33 79 Q42 77 44 68"],
  b: [56, "M12 12 L12 80 M12 46 Q20 36 32 36 Q48 36 48 58 Q48 80 32 80 Q20 80 12 70"],
  c: [50, "M44 44 Q38 36 28 36 Q10 36 10 58 Q10 80 28 80 Q38 80 44 72"],
  d: [56, "M44 12 L44 80 M44 46 Q36 36 24 36 Q10 36 10 58 Q10 80 24 80 Q36 80 44 70"],
  e: [54, "M11 58 L46 58 Q46 36 28 36 Q10 36 10 58 Q10 80 29 80 Q40 80 45 72"],
  f: [38, "M34 15 Q28 11 22 13 Q17 15 17 26 L17 80 M8 38 L31 38"],
  g: [56, "M44 38 L44 78 Q44 96 26 96 Q15 96 12 89 M44 46 Q36 36 24 36 Q10 36 10 58 Q10 78 24 78 Q36 78 44 68"],
  h: [56, "M12 12 L12 80 M12 48 Q20 36 32 36 Q45 36 45 52 L45 80"],
  i: [26, "M13 38 L13 80 M13 18 L13 21"],
  j: [28, "M16 38 L16 80 Q16 96 6 95 M16 18 L16 21"],
  k: [52, "M12 12 L12 80 M43 38 L13 60 M23 53 L45 80"],
  l: [26, "M13 12 L13 80"],
  m: [80, "M11 38 L11 80 M11 48 Q18 36 28 36 Q40 36 40 50 L40 80 M40 48 Q47 36 57 36 Q69 36 69 50 L69 80"],
  n: [56, "M12 38 L12 80 M12 48 Q20 36 32 36 Q45 36 45 52 L45 80"],
  o: [56, "M28 36 Q10 36 10 58 Q10 80 28 80 Q46 80 46 58 Q46 36 28 36"],
  p: [56, "M12 38 L12 96 M12 46 Q20 36 32 36 Q48 36 48 58 Q48 80 32 80 Q20 80 12 70"],
  q: [56, "M44 38 L44 96 M44 46 Q36 36 24 36 Q10 36 10 58 Q10 80 24 80 Q36 80 44 70"],
  r: [38, "M12 38 L12 80 M12 50 Q19 36 33 38"],
  s: [48, "M41 44 Q35 36 24 36 Q12 36 12 46 Q12 55 26 57 Q42 59 42 69 Q42 80 25 80 Q14 80 10 72"],
  t: [36, "M16 18 L16 70 Q16 80 26 80 L31 80 M7 38 L29 38"],
  u: [56, "M12 38 L12 64 Q12 80 26 80 Q38 80 44 68 M44 38 L44 80"],
  v: [52, "M8 38 L26 80 L44 38"],
  w: [72, "M8 38 L21 80 L36 46 L51 80 L64 38"],
  x: [50, "M9 38 L41 80 M41 38 L9 80"],
  y: [52, "M9 38 L27 79 M44 38 L23 89 Q19 96 11 95"],
  z: [48, "M10 38 L40 38 L10 80 L40 80"],
  "0": [58, "M29 12 Q11 12 11 46 Q11 80 29 80 Q47 80 47 46 Q47 12 29 12 M18 64 L40 28"],
  "1": [46, "M13 24 L26 12 L26 80 M12 80 L40 80"],
  "2": [56, "M12 25 Q18 12 31 12 Q46 12 46 27 Q46 42 26 60 L11 80 L47 80"],
  "3": [56, "M12 21 Q20 12 31 12 Q45 12 45 27 Q45 43 27 44 L23 44 M27 44 Q47 45 47 63 Q47 80 30 80 Q17 80 11 70"],
  "4": [58, "M40 80 L40 12 L10 56 L50 56"],
  "5": [56, "M44 12 L14 12 L13 44 Q21 38 31 38 Q46 38 46 59 Q46 80 28 80 Q15 80 10 70"],
  "6": [58, "M43 19 Q36 12 27 12 Q11 12 11 48 Q11 80 29 80 Q47 80 47 60 Q47 42 29 42 Q14 42 11 54"],
  "7": [54, "M10 12 L46 12 L22 80"],
  "8": [58, "M29 44 Q14 42 14 28 Q14 12 29 12 Q44 12 44 28 Q44 42 29 44 Q11 47 11 63 Q11 80 29 80 Q47 80 47 63 Q47 47 29 44"],
  "9": [58, "M14 73 Q21 80 30 80 Q47 80 47 44 Q47 12 29 12 Q11 12 11 31 Q11 49 29 49 Q43 49 47 38"],
  ".": [26, "M13 77 L13 80"],
  ",": [28, "M14 76 L14 82 L10 89"],
  ":": [26, "M13 42 L13 45 M13 77 L13 80"],
  ";": [28, "M14 42 L14 45 M14 76 L14 82 L10 89"],
  "!": [26, "M13 12 L13 60 M13 77 L13 80"],
  "?": [52, "M12 24 Q16 12 28 12 Q42 12 42 26 Q42 38 26 46 L26 59 M26 77 L26 80"],
  "-": [38, "M10 53 L28 53"],
  "—": [76, "M8 53 L68 53"],
  "–": [52, "M10 53 L42 53"],
  "/": [44, "M36 10 L10 84"],
  "(": [34, "M24 10 Q10 46 24 86"],
  ")": [34, "M10 10 Q24 46 10 86"],
  "'": [22, "M11 12 L11 26"],
  '"': [36, "M11 12 L11 26 M25 12 L25 26"],
  "$": [58, "M29 6 L29 86 M45 24 Q39 15 29 15 Q14 15 14 29 Q14 42 29 45 Q46 48 46 62 Q46 77 29 77 Q16 77 11 67"],
  "%": [72, "M56 12 L16 80 M20 22 Q12 22 12 31 Q12 40 20 40 Q28 40 28 31 Q28 22 20 22 M52 54 Q44 54 44 63 Q44 72 52 72 Q60 72 60 63 Q60 54 52 54"],
  "&": [64, "M54 78 L22 40 Q14 30 16 21 Q19 12 29 12 Q39 12 41 21 Q42 31 24 43 Q10 52 11 65 Q12 80 28 80 Q44 80 54 62"],
  "·": [28, "M14 48 L14 51"],
  "+": [52, "M26 28 L26 68 M8 48 L44 48"],
  é: [54, "M11 58 L46 58 Q46 36 28 36 Q10 36 10 58 Q10 80 29 80 Q40 80 45 72 M22 24 L36 12"],
  ó: [56, "M28 36 Q10 36 10 58 Q10 80 28 80 Q46 80 46 58 Q46 36 28 36 M22 24 L36 12"],
  í: [26, "M13 38 L13 80 M10 24 L20 12"],
};

type Seg = readonly [number, number, number, number];
function parseSegments(path: string): Seg[] {
  const tokens = path.match(/[MLQZ]|-?\d+(?:\.\d+)?/g) ?? [];
  const segs: Seg[] = [];
  let i = 0;
  let cx = 0;
  let cy = 0;
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === "M") {
      cx = Number(tokens[i++]);
      cy = Number(tokens[i++]);
    } else if (cmd === "L") {
      const nx = Number(tokens[i++]);
      const ny = Number(tokens[i++]);
      segs.push([cx, cy, nx, ny]);
      cx = nx;
      cy = ny;
    } else if (cmd === "Q") {
      const qx = Number(tokens[i++]);
      const qy = Number(tokens[i++]);
      const nx = Number(tokens[i++]);
      const ny = Number(tokens[i++]);
      let px = cx;
      let py = cy;
      const steps = 8;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        const bx = mt * mt * cx + 2 * mt * t * qx + t * t * nx;
        const by = mt * mt * cy + 2 * mt * t * qy + t * t * ny;
        segs.push([px, py, bx, by]);
        px = bx;
        py = by;
      }
      cx = nx;
      cy = ny;
    }
  }
  return segs;
}

interface GlyphBmp {
  w: number;
  h: number;
  adv: number;
  alpha: Float32Array;
}

const glyphCache = new Map<string, GlyphBmp>();
const segCache = new Map<string, Seg[]>();

function getGlyph(ch: string, size: number, weight: number): GlyphBmp {
  const key = `${ch}|${size}|${weight.toFixed(2)}`;
  const cached = glyphCache.get(key);
  if (cached) return cached;

  const entry = GLYPHS[ch] ?? GLYPHS[" "];
  const [rawAdv, path] = entry;
  let segs = segCache.get(ch);
  if (!segs) {
    segs = parseSegments(path);
    segCache.set(ch, segs);
  }
  const scale = size / 100;
  const adv = rawAdv * scale;
  const pad = Math.ceil(weight * scale * 0.7 + 2);
  const w = Math.max(1, Math.ceil(adv) + pad * 2);
  const h = Math.ceil(size) + pad * 2;
  const alpha = new Float32Array(w * h);
  const halfR = (weight * scale) * 0.5;
  const ss = 3;
  const ssInv = 1 / (ss * ss);

  if (segs.length > 0) {
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        let sum = 0;
        for (let sy = 0; sy < ss; sy++) {
          for (let sx = 0; sx < ss; sx++) {
            const gx = px - pad + (sx + 0.5) / ss;
            const gy = py - pad + (sy + 0.5) / ss;
            const ux = gx / scale;
            const uy = gy / scale;
            let minD2 = 1e9;
            for (let k = 0; k < segs.length; k++) {
              const [x1, y1, x2, y2] = segs[k];
              const dx = x2 - x1;
              const dy = y2 - y1;
              const l2 = dx * dx + dy * dy;
              const t = l2 > 0 ? Math.max(0, Math.min(1, ((ux - x1) * dx + (uy - y1) * dy) / l2)) : 0;
              const ex = ux - (x1 + t * dx);
              const ey = uy - (y1 + t * dy);
              const d2 = ex * ex + ey * ey;
              if (d2 < minD2) minD2 = d2;
            }
            const dPx = Math.sqrt(minD2) * scale - halfR;
            sum += Math.max(0, Math.min(1, 0.5 - dPx));
          }
        }
        alpha[py * w + px] = sum * ssInv;
      }
    }
  }
  const bmp: GlyphBmp = { w, h, adv, alpha };
  glyphCache.set(key, bmp);
  return bmp;
}

function measureText(text: string, size: number, weight: number): number {
  let w = 0;
  for (const ch of text) {
    const entry = GLYPHS[ch] ?? GLYPHS[" "];
    w += (entry[0] * size) / 100;
  }
  return w + (weight * size) / 220;
}

function drawText(
  cv: Canvas,
  text: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  c: RGB,
  align: "left" | "center" | "right" = "left"
): void {
  const totalW = measureText(text, size, weight);
  let cursor = align === "center" ? x - totalW * 0.5 : align === "right" ? x - totalW : x;
  for (const ch of text) {
    const bmp = getGlyph(ch, size, weight);
    const pad = Math.ceil(weight * (size / 100) * 0.7 + 2);
    const ox = Math.round(cursor) - pad;
    const oy = Math.round(y) - pad;
    for (let py = 0; py < bmp.h; py++) {
      for (let px = 0; px < bmp.w; px++) {
        const a = bmp.alpha[py * bmp.w + px];
        if (a > 0.01) cv.blend(ox + px, oy + py, c, a);
      }
    }
    cursor += bmp.adv;
  }
}

function wrapText(text: string, maxW: number, size: number, weight: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const cand = cur ? `${cur} ${word}` : word;
    if (measureText(cand, size, weight) <= maxW || !cur) {
      cur = cand;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawParagraph(
  cv: Canvas,
  text: string,
  x: number,
  y: number,
  maxW: number,
  size: number,
  lineH: number,
  weight: number,
  c: RGB
): number {
  const lines = wrapText(text, maxW, size, weight);
  for (let i = 0; i < lines.length; i++) {
    drawText(cv, lines[i], x, y + i * lineH, size, weight, c, "left");
  }
  return lines.length;
}

// Editorial Illustrations
function drawDeadSeaSummitScene(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.gradV(x, y, w, h * 0.62, [234, 214, 178], [244, 232, 208]);
  cv.gradV(x, y + h * 0.62, w, h * 0.38, PALETTE.sea, [26, 68, 92]);
  // Warm sun glow near horizon
  cv.circle(x + w * 0.24, y + h * 0.34, 18, [252, 226, 168], 0.85);
  // Distant Moab hills
  cv.poly(
    [
      [x, y + h * 0.62],
      [x + w * 0.18, y + h * 0.42],
      [x + w * 0.42, y + h * 0.5],
      [x + w * 0.72, y + h * 0.38],
      [x + w, y + h * 0.53],
      [x + w, y + h * 0.62],
    ],
    [164, 134, 98]
  );
  // Crimson "Humanity's Red Line" across horizon
  cv.rect(x, y + h * 0.59, w, 5, PALETTE.crimson);
  cv.rect(x, y + h * 0.59 + 5, w, 3, PALETTE.crimsonLight, 0.55);
  // Convention pavilion + diplomatic flags
  const px = x + w * 0.14;
  const py = y + h * 0.44;
  const pw = w * 0.44;
  const ph = h * 0.16;
  cv.line(px - 18, py + ph, px - 18, py - 18, 2, PALETTE.ruleDark);
  cv.rect(px - 18, py - 18, 16, 10, PALETTE.slate);
  cv.line(px + pw + 18, py + ph, px + pw + 18, py - 18, 2, PALETTE.ruleDark);
  cv.rect(px + pw + 2, py - 18, 16, 10, PALETTE.ochre);
  cv.rect(px, py, pw, ph, PALETTE.white);
  cv.poly([[px - 8, py], [px + pw * 0.5, py - 24], [px + pw + 8, py]], PALETTE.slate);
  for (let i = 0; i < 6; i++) {
    cv.rect(px + 12 + i * (pw / 6), py + 4, 5, ph - 4, PALETTE.inkMuted);
  }
  // Red Cross humanitarian emblem badge on right
  const cx = x + w * 0.79;
  const cy = y + h * 0.32;
  cv.circle(cx, cy, 34, PALETTE.white);
  cv.ring(cx, cy, 34, 2.5, PALETTE.crimson);
  cv.rect(cx - 18, cy - 6, 36, 12, PALETTE.crimson);
  cv.rect(cx - 6, cy - 18, 12, 36, PALETTE.crimson);
  // Water reflections
  for (let r = 0; r < 5; r++) {
    const ry = y + h * 0.68 + r * 14;
    const rw = w * (0.62 - r * 0.08);
    cv.rect(x + w * 0.12 + r * 14, ry, rw, 2, [212, 226, 232], 0.5);
  }
  // Caption band
  cv.rect(x, y + h - 22, w, 22, [24, 30, 38], 0.85);
  drawText(cv, "DEAD SEA, JORDAN · HUMANITY'S RED LINE", x + w * 0.5, y + h - 18, 13.5, 7, PALETTE.white, "center");
  cv.strokeRect(x, y, w, h, 1.5, PALETTE.ruleDark);
}

function drawUkraineGridScene(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.gradV(x, y, w, h, [28, 44, 68], [58, 84, 114]);
  // Snow ground & skyline
  cv.rect(x, y + h * 0.76, w, h * 0.24, [214, 222, 232]);
  const blds = [
    [0.05, 0.42, 0.12],
    [0.19, 0.34, 0.14],
    [0.35, 0.48, 0.11],
    [0.74, 0.38, 0.15],
  ];
  for (const [bx, by, bw] of blds) {
    cv.rect(x + w * bx, y + h * by, w * bw, h * (0.76 - by), [20, 28, 42]);
  }
  // Darkened building windows + emergency lit windows
  for (let wy = 0; wy < 3; wy++) {
    cv.rect(x + w * 0.22, y + h * 0.41 + wy * 12, 6, 6, [34, 46, 66]);
    cv.rect(x + w * 0.28, y + h * 0.41 + wy * 12, 6, 6, [34, 46, 66]);
  }
  cv.rect(x + w * 0.22, y + h * 0.41 + 12, 6, 6, PALETTE.ochreLight);
  cv.rect(x + w * 0.8, y + h * 0.46, 6, 6, PALETTE.ochreLight);
  // High-voltage transmission tower + power lines
  const tx = x + w * 0.58;
  const ty0 = y + h * 0.16;
  const ty1 = y + h * 0.76;
  cv.line(tx - 16, ty1, tx - 3, ty0, 2.5, PALETTE.white);
  cv.line(tx + 16, ty1, tx + 3, ty0, 2.5, PALETTE.white);
  cv.line(tx - 24, ty0 + 18, tx + 24, ty0 + 18, 2.5, PALETTE.white);
  cv.line(tx - 18, ty0 + 36, tx + 18, ty0 + 36, 2, PALETTE.white);
  cv.line(x, ty0 + 26, tx - 24, ty0 + 18, 1.2, [180, 198, 218], 0.7);
  cv.line(tx + 24, ty0 + 18, x + w, ty0 + 26, 1.2, [180, 198, 218], 0.7);
  // Warning bolt
  cv.poly(
    [
      [x + w * 0.84, y + 12],
      [x + w * 0.75, y + 32],
      [x + w * 0.83, y + 32],
      [x + w * 0.77, y + 52],
      [x + w * 0.91, y + 27],
      [x + w * 0.83, y + 27],
    ],
    PALETTE.ochreLight
  );
  cv.strokeRect(x, y, w, h, 1.5, PALETTE.ruleDark);
}

function drawRomanSpaceScene(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.gradV(x, y, w, h, [10, 14, 34], [22, 34, 68]);
  // Stars & galaxies
  const stars = [
    [0.14, 0.2], [0.28, 0.62], [0.42, 0.18], [0.68, 0.25], [0.85, 0.18],
    [0.78, 0.68], [0.18, 0.82], [0.55, 0.78], [0.9, 0.48], [0.34, 0.38],
  ];
  for (const [sx, sy] of stars) {
    cv.circle(x + w * sx, y + h * sy, 1.8, PALETTE.white);
  }
  // Infrared spiral galaxy glow
  const gx = x + w * 0.73;
  const gy = y + h * 0.36;
  cv.circle(gx, gy, 24, [72, 46, 98], 0.55);
  cv.circle(gx, gy, 15, PALETTE.crimsonLight, 0.45);
  cv.circle(gx, gy, 8, PALETTE.ochreLight, 0.8);
  cv.circle(gx, gy, 3.5, PALETTE.white);
  cv.line(gx - 28, gy + 12, gx + 28, gy - 12, 2, PALETTE.ochreLight, 0.7);
  cv.line(gx - 18, gy + 18, gx + 18, gy - 18, 1.5, PALETTE.slateLight, 0.6);
  // Roman Space Telescope silhouette at L2
  const cx = x + w * 0.34;
  const cy = y + h * 0.54;
  cv.poly([[cx - 24, cy + 16], [cx + 22, cy - 18], [cx + 32, cy - 6], [cx - 14, cy + 28]], [185, 196, 214]);
  cv.circle(cx + 27, cy - 12, 6, PALETTE.slateLight);
  cv.poly([[cx - 32, cy - 14], [cx - 12, cy - 28], [cx + 8, cy - 4], [cx - 12, cy + 10]], PALETTE.ochreLight);
  cv.rect(cx - 28, cy + 20, 44, 6, PALETTE.slateLight);
  cv.strokeRect(x, y, w, h, 1.5, PALETTE.ruleDark);
}

function drawAbuDhabiFinanceScene(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.gradV(x, y, w, h, [224, 234, 242], [198, 216, 230]);
  cv.rect(x, y + h * 0.78, w, h * 0.22, PALETTE.slate);
  // Skyline towers
  const towers = [
    [0.08, 0.34, 0.11],
    [0.22, 0.2, 0.12],
    [0.37, 0.28, 0.11],
    [0.52, 0.16, 0.14],
    [0.69, 0.32, 0.11],
    [0.83, 0.4, 0.1],
  ];
  for (const [tx, ty, tw] of towers) {
    cv.rect(x + w * tx, y + h * ty, w * tw, h * (0.78 - ty), [34, 68, 96]);
    cv.rect(x + w * tx + 3, y + h * ty + 4, w * tw - 6, 3, PALETTE.ochreLight);
    for (let wy = ty + 0.12; wy < 0.72; wy += 0.1) {
      cv.rect(x + w * tx + 5, y + h * wy, w * tw - 10, 2, [144, 178, 206], 0.45);
    }
  }
  // Rising chart line with arrowhead
  const pts = [
    [0.06, 0.64], [0.26, 0.56], [0.46, 0.58], [0.68, 0.36], [0.91, 0.21],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    cv.line(
      x + w * pts[i][0], y + h * pts[i][1],
      x + w * pts[i + 1][0], y + h * pts[i + 1][1],
      3, PALETTE.crimson
    );
  }
  cv.poly(
    [
      [x + w * 0.94, y + h * 0.18],
      [x + w * 0.87, y + h * 0.17],
      [x + w * 0.91, y + h * 0.3],
    ],
    PALETTE.crimson
  );
  cv.strokeRect(x, y, w, h, 1.5, PALETTE.ruleDark);
}

function drawAsiaPacificScene(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.gradV(x, y, w, h, [212, 226, 236], [178, 204, 222]);
  cv.rect(x, y + h * 0.74, w, h * 0.26, PALETTE.sea);
  // ASEAN-UN summit hall silhouette left
  cv.circle(x + w * 0.26, y + h * 0.56, 20, PALETTE.slate);
  cv.rect(x + w * 0.11, y + h * 0.56, w * 0.3, h * 0.18, PALETTE.white);
  for (let i = 0; i < 4; i++) {
    cv.rect(x + w * 0.14 + i * 20, y + h * 0.59, 4, h * 0.15, [48, 72, 96]);
  }
  cv.line(x + w * 0.26, y + h * 0.12, x + w * 0.26, y + h * 0.36, 2, PALETTE.ruleDark);
  cv.rect(x + w * 0.26, y + h * 0.12, 18, 11, PALETTE.ochre);
  // Kyushu coast & heavy rainband right
  cv.poly([[x + w * 0.52, y + h * 0.74], [x + w * 0.68, y + h * 0.6], [x + w * 0.92, y + h * 0.66], [x + w, y + h * 0.74]], [72, 102, 86]);
  cv.circle(x + w * 0.66, y + h * 0.28, 15, [82, 96, 114]);
  cv.circle(x + w * 0.76, y + h * 0.24, 18, [70, 84, 102]);
  cv.circle(x + w * 0.85, y + h * 0.3, 13, [82, 96, 114]);
  for (let i = 0; i < 5; i++) {
    const rx = x + w * 0.6 + i * 16;
    cv.line(rx, y + h * 0.44, rx - 6, y + h * 0.64, 2, PALETTE.slate);
  }
  cv.strokeRect(x, y, w, h, 1.5, PALETTE.ruleDark);
}

function drawPearlHarborScene(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.gradV(x, y, w, h * 0.66, [232, 212, 182], [202, 178, 148]);
  cv.rect(x, y + h * 0.66, w, h * 0.34, [42, 86, 112]);
  // Memorial white bridge silhouette + water ripples
  cv.rect(x + w * 0.16, y + h * 0.54, w * 0.48, 12, PALETTE.white);
  cv.rect(x + w * 0.2, y + h * 0.66, 6, 8, PALETTE.white);
  cv.rect(x + w * 0.56, y + h * 0.66, 6, 8, PALETTE.white);
  cv.rect(x + w * 0.22, y + h * 0.8, w * 0.36, 2, [190, 214, 226], 0.6);
  // Flagpole at half-staff with striped flag
  const fx = x + w * 0.77;
  cv.line(fx, y + 8, fx, y + h * 0.72, 2.5, PALETTE.ruleDark);
  cv.rect(fx, y + h * 0.32, 34, 19, PALETTE.crimson);
  cv.rect(fx, y + h * 0.36, 34, 2.5, PALETTE.white);
  cv.rect(fx, y + h * 0.42, 34, 2.5, PALETTE.white);
  cv.rect(fx, y + h * 0.48, 34, 2.5, PALETTE.white);
  cv.rect(fx, y + h * 0.32, 14, 11, PALETTE.slate);
  // Remembrance wreath
  cv.ring(x + w * 0.4, y + h * 0.39, 11, 4, [52, 104, 64]);
  cv.circle(x + w * 0.4, y + h * 0.28, 3, PALETTE.crimson);
  cv.strokeRect(x, y, w, h, 1.5, PALETTE.ruleDark);
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePng(cv: Canvas): Buffer {
  const rowBytes = cv.w * 3;
  const raw = new Uint8Array((rowBytes + 1) * cv.h);
  const cand = new Uint8Array(rowBytes);
  for (let y = 0; y < cv.h; y++) {
    const rOff = y * (rowBytes + 1);
    const sOff = y * rowBytes;
    const pOff = (y - 1) * rowBytes;
    let bestType = 0;
    let bestScore = Infinity;
    for (let f = 0; f <= 2; f++) {
      let score = 0;
      for (let x = 0; x < rowBytes; x++) {
        const cur = cv.data[sOff + x];
        const left = x >= 3 ? cv.data[sOff + x - 3] : 0;
        const up = y > 0 ? cv.data[pOff + x] : 0;
        const val = (f === 0 ? cur : f === 1 ? cur - left : cur - up) & 0xff;
        cand[x] = val;
        score += val < 128 ? val : 256 - val;
      }
      if (score < bestScore) {
        bestScore = score;
        bestType = f;
        raw[rOff] = f;
        raw.set(cand, rOff + 1);
      }
    }
    void bestType;
  }
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, cv.w);
  iv.setUint32(4, cv.h);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = deflateSync(raw, { level: 9 });
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array(0))]);
}

function renderFrontPage(): Canvas {
  const cv = new Canvas(W, H, PALETTE.paper);

  // Outer editorial border
  cv.strokeRect(10, 10, W - 20, H - 20, 2, PALETTE.ruleDark);

  // Masthead
  drawText(cv, "THE WORLD DISPATCH", W * 0.5, 22, 44, 11, PALETTE.ink, "center");
  cv.rect(24, 72, W - 48, 2.5, PALETTE.ruleDark);
  cv.rect(24, 77, W - 48, 1, PALETTE.ruleDark);
  drawText(cv, "VOL. CXXVI · NO. 341", 26, 84, 13.5, 7, PALETTE.inkMuted, "left");
  drawText(cv, "MONDAY, 7 DECEMBER 2026 · UTC WORLD EDITION", W * 0.5, 84, 14, 8.5, PALETTE.crimson, "center");
  drawText(cv, "ONE-PAGE DIGEST", W - 26, 84, 13.5, 7, PALETTE.inkMuted, "right");
  cv.rect(24, 103, W - 48, 2, PALETTE.ruleDark);

  // LEAD STORY (y: 112..396)
  cv.rect(24, 112, W - 48, 282, PALETTE.paperAlt, 0.55);
  cv.rect(24, 112, 5, 282, PALETTE.crimson);
  const lx = 40;
  const lw = 532;
  drawText(cv, "MIDDLE EAST & GLOBAL DIPLOMACY · LEAD STORY", lx, 122, 13, 8.5, PALETTE.crimson, "left");
  drawText(cv, "133 NATIONS CONVENE AT DEAD SEA", lx, 144, 27, 10.5, PALETTE.ink, "left");
  drawText(cv, "TO DEFEND THE LAWS OF WAR", lx, 176, 27, 10.5, PALETTE.ink, "left");
  const leadBody =
    "King Abdullah II, UN chief António Guterres, and ICRC President Mirjana Spoljaric open the Humanity in War summit in Jordan on Monday, 7 Dec 2026, rallying 133 states—including co-founders Brazil, China, France, and South Africa—to protect civilians and hospitals. Background (6 Dec): Global 'Red Line' lights followed a Gaza strike killing Hamas military chief Nafez Sbeih.";
  drawParagraph(cv, leadBody, lx, 216, lw, 15.5, 22, 6.2, PALETTE.ink);
  cv.rect(lx, 360, lw, 1, PALETTE.rule);
  drawText(cv, "SOURCE: ICRC / JORDAN TIMES / PETRA · MON 7 DEC 2026", lx, 369, 13, 8, PALETTE.slate, "left");
  drawDeadSeaSummitScene(cv, 588, 124, 398, 258);

  cv.rect(24, 404, W - 48, 1.5, PALETTE.ruleDark);

  // MID ROW: 2 equal cards (y: 414..686)
  const midY = 414;
  const midH = 272;
  const midW = 480;
  const midCards = [
    {
      x: 24,
      kicker: "EUROPE · ENERGY & SECURITY",
      color: PALETTE.slate,
      head1: "UKRAINE ENTERS WINTER OUTAGES",
      head2: "AS ALLIES PRESS MOSCOW",
      body: "Ukrenergo enforces hourly rolling blackouts across Ukraine on Mon 7 Dec 2026 after sustained grid strikes, as EU, NATO, and E5 envoys press Moscow for concrete peace talks (background: 4–5 Dec talks).",
      source: "SOURCE: UKRENERGO / EU / REUTERS · MON 7 DEC 2026",
      draw: drawUkraineGridScene,
    },
    {
      x: 520,
      kicker: "SPACE & SCIENCE · AGU26",
      color: PALETTE.slate,
      head1: "NASA ROMAN TELESCOPE UNVEILS",
      head2: "FIRST DEEP-SPACE VIEWS",
      body: "NASA releases the Nancy Grace Roman Space Telescope's first 300-MP infrared panoramas at AGU26 in San Francisco on Mon 7 Dec 2026 (20:30 UTC) ahead of Jan 2027 science (background: Aug 2026 launch).",
      source: "SOURCE: NASA / AGU · MON 7 DEC 2026",
      draw: drawRomanSpaceScene,
    },
  ];

  cv.rect(512, midY, 1, midH, PALETTE.rule);
  for (const card of midCards) {
    drawText(cv, card.kicker, card.x, midY + 4, 12.5, 8, card.color, "left");
    drawText(cv, card.head1, card.x, midY + 24, 20, 9.5, PALETTE.ink, "left");
    drawText(cv, card.head2, card.x, midY + 48, 20, 9.5, PALETTE.ink, "left");
    drawParagraph(cv, card.body, card.x, midY + 80, 296, 15, 21, 6, PALETTE.ink);
    card.draw(cv, card.x + 308, midY + 80, 168, 146);
    cv.rect(card.x, midY + 240, midW - 4, 1, PALETTE.rule);
    drawText(cv, card.source, card.x, midY + 248, 12.5, 8, card.color, "left");
  }

  cv.rect(24, 694, W - 48, 1.5, PALETTE.ruleDark);

  // BOTTOM ROW: 3 equal cards (y: 704..986)
  const botY = 704;
  const botH = 282;
  const botW = 314;
  const botCards = [
    {
      x: 24,
      kicker: "GULF & GLOBAL MARKETS",
      color: PALETTE.ochre,
      head1: "ABU DHABI FINANCE WEEK",
      head2: "DRAWS $71T IN ASSETS",
      body: "ADGM opens Abu Dhabi Finance Week on Mon 7 Dec 2026, convening BlackRock, Citi, and sovereign wealth funds overseeing $71T on AI and energy capital.",
      source: "ADGM / ARABIAN BUS. · MON 7 DEC 2026",
      draw: drawAbuDhabiFinanceScene,
    },
    {
      x: 355,
      kicker: "ASIA-PACIFIC · REGIONAL",
      color: PALETTE.slate,
      head1: "ASEAN-UN TALKS OPEN;",
      head2: "STORMS HIT KYUSHU",
      body: "ASEAN and UN envoys open AURED VII in Jakarta on Mon 7 Dec 2026 on conflict prevention; JMA warns Kyushu of rain (background: 6 Dec Pakistan blast).",
      source: "UN / JMA · MON 7 DEC 2026",
      draw: drawAsiaPacificScene,
    },
    {
      x: 686,
      kicker: "AMERICAS · REMEMBRANCE",
      color: PALETTE.crimson,
      head1: "U.S. MARKS 85TH PEARL",
      head2: "HARBOR ANNIVERSARY",
      body: "U.S. flags fly at half-staff on Mon 7 Dec 2026 as ceremonies at Oahu's Pearl Harbor Memorial honor over 2,400 killed on 7 Dec 1941.",
      source: "WHITE HOUSE / AP · MON 7 DEC 2026",
      draw: drawPearlHarborScene,
    },
  ];

  cv.rect(346, botY, 1, botH, PALETTE.rule);
  cv.rect(677, botY, 1, botH, PALETTE.rule);
  for (const card of botCards) {
    drawText(cv, card.kicker, card.x, botY + 2, 12, 8, card.color, "left");
    card.draw(cv, card.x, botY + 20, botW, 74);
    drawText(cv, card.head1, card.x, botY + 104, 18, 9, PALETTE.ink, "left");
    drawText(cv, card.head2, card.x, botY + 126, 18, 9, PALETTE.ink, "left");
    drawParagraph(cv, card.body, card.x, botY + 154, botW, 14.5, 20, 6, PALETTE.ink);
    cv.rect(card.x, botY + 252, botW, 1, PALETTE.rule);
    drawText(cv, card.source, card.x, botY + 260, 12, 8, card.color, "left");
  }

  // Footer
  cv.rect(24, 992, W - 48, 1.5, PALETTE.ruleDark);
  drawText(
    cv,
    "ALL STORIES DATED MONDAY 7 DECEMBER 2026 (UTC) · BACKGROUND ITEMS LABELLED · DETERMINISTIC EDITION",
    W * 0.5,
    998,
    12,
    7,
    PALETTE.inkMuted,
    "center"
  );

  return cv;
}

const canvas = renderFrontPage();
const png = encodePng(canvas);
mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, png);
