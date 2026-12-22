/**
 * Handwriting: A4 sheets written on with the Apple Pencil (or a finger), as strokes in
 * millimetres. Pure helpers only: the drawing itself is in ui/Ink.tsx.
 */

/** A4 in millimetres. */
export const A4 = { w: 210, h: 297 } as const;

export type Paper = 'leer' | 'linie' | 'karo' | 'grosskaro' | 'punkt';
export type Tool = 'pen' | 'marker';

export const PAPERS: { value: Paper; label: string }[] = [
  { value: 'karo', label: 'Karo' },
  { value: 'grosskaro', label: 'Großkaro' },
  { value: 'punkt', label: 'Punkt' },
  { value: 'linie', label: 'Linie' },
  { value: 'leer', label: 'Leer' },
];

/**
 * Colours by name, not by value: they follow the light and the dark design (app.css, .k-…).
 * The colours of Henoch: ink, blue, gold, green. Never red.
 */
export const PEN_COLORS = ['tinte', 'blau', 'gold', 'gruen'] as const;
export const MARKER_COLORS = ['gelb', 'himmel', 'lind'] as const;
export const COLOR_LABEL: Record<string, string> = {
  tinte: 'Tinte',
  blau: 'Blau',
  gold: 'Gold',
  gruen: 'Grün',
  gelb: 'Gelb',
  himmel: 'Himmelblau',
  lind: 'Lindgrün',
};

/** Widths in millimetres. */
export const PEN_SIZES = [0.35, 0.6, 1] as const;
export const MARKER_SIZES = [3.5, 5, 7] as const;

export interface Stroke {
  tool: Tool;
  color: string;
  /** Width in mm. */
  size: number;
  /** x, y (mm, one decimal) and pressure (0–1, two decimals), one after the other. */
  pts: number[];
  /** Pressure was measured (Apple Pencil); otherwise it is simulated from the speed. */
  pen?: boolean;
}

export interface InkSheet {
  strokes: Stroke[];
}

export interface Ink {
  paper: Paper;
  sheets: InkSheet[];
}

export function newInk(paper: Paper = 'karo'): Ink {
  return { paper, sheets: [{ strokes: [] }] };
}

export function inkIsEmpty(ink: Ink | undefined | null): boolean {
  return !ink || ink.sheets.every((s) => !s.strokes.length);
}

export function strokeCount(ink: Ink | undefined | null): number {
  return ink ? ink.sheets.reduce((n, s) => n + s.strokes.length, 0) : 0;
}

/** For saving: without trailing empty sheets; nothing when nothing is written. */
export function trimInk(ink: Ink | undefined | null): Ink | undefined {
  if (inkIsEmpty(ink)) return undefined;
  const sheets = [...ink!.sheets];
  while (sheets.length > 1 && !sheets[sheets.length - 1].strokes.length) sheets.pop();
  return { paper: ink!.paper, sheets };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Adds a point unless it is closer than 0.1 mm to the last one. Kept to 0.01 mm: with small
 * handwriting a coarser grid makes slow strokes tremble.
 */
export function addPoint(pts: number[], x: number, y: number, p: number): boolean {
  const n = pts.length;
  if (n >= 3) {
    const dx = x - pts[n - 3];
    const dy = y - pts[n - 2];
    if (dx * dx + dy * dy < 0.01) return false;
  }
  pts.push(r2(x), r2(y), r2(Math.min(1, Math.max(0, p))));
  return true;
}

/**
 * The middle line of a stroke, cleaned of the pencil's tremble. The points come irregularly (dense
 * when slow, sparse when fast), so they are first laid out evenly every 0.2 mm, then each is
 * drawn a little toward its neighbours within about a millimetre (a bell-shaped weight). The
 * ends stay where they were set down and lifted. Corners of the letters round off only slightly.
 */
export function centerLine(pts: number[]): number[][] {
  const raw: number[][] = [];
  for (let i = 0; i + 2 < pts.length; i += 3) raw.push([pts[i], pts[i + 1]]);
  if (raw.length < 2) return raw;
  const STEP = 0.2;
  const even: number[][] = [raw[0]];
  let carry = 0;
  for (let i = 1; i < raw.length; i++) {
    const [ax, ay] = raw[i - 1];
    const [bx, by] = raw[i];
    const len = Math.hypot(bx - ax, by - ay);
    let t = STEP - carry;
    while (t <= len) {
      even.push([ax + ((bx - ax) * t) / len, ay + ((by - ay) * t) / len]);
      t += STEP;
    }
    carry = len - (t - STEP);
  }
  const z = raw[raw.length - 1];
  const tail = even[even.length - 1];
  if (Math.hypot(z[0] - tail[0], z[1] - tail[1]) > 0.02) even.push(z);
  const R = 4; // ± 0.8 mm
  const out: number[][] = [];
  for (let i = 0; i < even.length; i++) {
    // Toward the ends the window shrinks, so the line still begins and ends where the pen did.
    const r = Math.min(R, i, even.length - 1 - i);
    let sx = 0;
    let sy = 0;
    let sw = 0;
    for (let k = -r; k <= r; k++) {
      const w = Math.exp(-(k * k) / (2 * (R / 2) ** 2));
      sx += even[i + k][0] * w;
      sy += even[i + k][1] * w;
      sw += w;
    }
    out.push([sx / sw, sy / sw]);
  }
  // Fewer points for the path: one every 0.4 mm is smooth enough when drawn as curves.
  const thin: number[][] = [out[0]];
  for (let i = 1; i < out.length - 1; i++) {
    const q = thin[thin.length - 1];
    if (Math.hypot(out[i][0] - q[0], out[i][1] - q[1]) >= 0.4) thin.push(out[i]);
  }
  thin.push(out[out.length - 1]);
  return thin;
}

/** A smooth path through the points, curving through the midpoints between them. */
function curvePath(p: number[][]): string {
  const f = (n: number) => n.toFixed(2);
  if (!p.length) return '';
  if (p.length === 1) return `M${f(p[0][0])} ${f(p[0][1])}h0.01`;
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) {
    d += `Q${f(p[i][0])} ${f(p[i][1])} ${f((p[i][0] + p[i + 1][0]) / 2)} ${f((p[i][1] + p[i + 1][1]) / 2)}`;
  }
  const z = p[p.length - 1];
  return `${d}L${f(z[0])} ${f(z[1])}`;
}

/** The width a pen stroke is drawn with, in mm: even, as a fineliner writes. */
export const penWidth = (s: Stroke) => s.size * 1.1;

/**
 * A pen stroke as an SVG path to be drawn as a line (stroke, round ends) of penWidth. An even
 * line, as from a fineliner: a width that follows the pencil's pressure looked restless in small
 * handwriting. The line is the same while writing and after.
 */
export function penPath(s: Stroke): string {
  return curvePath(centerLine(s.pts));
}

/** A marker stroke is drawn as a wide line (stroke, not fill), straight-edged like a felt tip. */
export function markerPath(s: Stroke): string {
  const p: number[][] = [];
  for (let i = 0; i + 2 < s.pts.length; i += 3) p.push([s.pts[i], s.pts[i + 1]]);
  if (!p.length) return '';
  const f = (n: number) => n.toFixed(1);
  if (p.length === 1) return `M${f(p[0][0])} ${f(p[0][1])}h0.1`;
  // Smoothed through the midpoints.
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const mx = (p[i][0] + p[i + 1][0]) / 2;
    const my = (p[i][1] + p[i + 1][1]) / 2;
    d += `Q${f(p[i][0])} ${f(p[i][1])} ${f(mx)} ${f(my)}`;
  }
  const z = p[p.length - 1];
  return `${d}L${f(z[0])} ${f(z[1])}`;
}

function segDist2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx - px;
  const y = ay + t * dy - py;
  return x * x + y * y;
}

/** Whether the eraser at (x, y) with radius r (mm) touches the stroke. */
export function hits(s: Stroke, x: number, y: number, r: number): boolean {
  const reach = r + s.size / 2;
  const reach2 = reach * reach;
  const p = s.pts;
  if (p.length === 3) return (p[0] - x) ** 2 + (p[1] - y) ** 2 <= reach2;
  for (let i = 0; i + 5 < p.length; i += 3) {
    if (segDist2(x, y, p[i], p[i + 1], p[i + 3], p[i + 4]) <= reach2) return true;
  }
  return false;
}

/** The part of a sheet that is written on, with a margin (for the small picture on a card). */
export function bounds(sheet: InkSheet, margin = 6): { x: number; y: number; w: number; h: number } | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of sheet.strokes) {
    for (let i = 0; i + 2 < s.pts.length; i += 3) {
      x0 = Math.min(x0, s.pts[i]);
      y0 = Math.min(y0, s.pts[i + 1]);
      x1 = Math.max(x1, s.pts[i]);
      y1 = Math.max(y1, s.pts[i + 1]);
    }
  }
  if (x0 === Infinity) return null;
  x0 = Math.max(0, x0 - margin);
  y0 = Math.max(0, y0 - margin);
  x1 = Math.min(A4.w, x1 + margin);
  y1 = Math.min(A4.h, y1 + margin);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/* ------------------------------------------------------------------ Papier */

/** Squares and dots every 5 mm, the large squares of the first school years 7 mm (Lineatur 7), lines every 8 mm. */
export const GRID = { karo: 5, grosskaro: 7, punkt: 5, linie: 8 } as const;

/** Every step from the edge onward, not on the edge itself: the paper is printed to its border, without a margin. */
function steps(g: number, len: number): number[] {
  const out: number[] = [];
  for (let k = 1; k * g < len - 0.01; k++) out.push(r1(k * g));
  return out;
}

/** The lines of the paper as one SVG path (for Linie, Karo, Großkaro); dots are separate. */
export function paperPath(paper: Paper): string {
  const { w, h } = A4;
  const parts: string[] = [];
  if (paper === 'linie') {
    for (const y of steps(GRID.linie, h)) parts.push(`M0 ${y}h${w}`);
  } else if (paper === 'karo' || paper === 'grosskaro') {
    const g = GRID[paper];
    for (const x of steps(g, w)) parts.push(`M${x} 0v${h}`);
    for (const y of steps(g, h)) parts.push(`M0 ${y}h${w}`);
  }
  return parts.join('');
}

/** The dots of Punkt, as one path of tiny round-capped lines. */
export function dotPath(): string {
  const g = GRID.punkt;
  const parts: string[] = [];
  for (const y of steps(g, A4.h)) for (const x of steps(g, A4.w)) parts.push(`M${x} ${y}h0`);
  return parts.join('');
}

/** Checks an ink read from a backup: anything odd is left out rather than drawn wrongly. */
export function cleanInk(x: unknown): Ink | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const o = x as Partial<Ink>;
  // „Raute“ was there for a day; it became Großkaro.
  const raw = (o.paper as string) === 'raute' ? 'grosskaro' : o.paper;
  const paper = PAPERS.some((p) => p.value === raw) ? (raw as Paper) : 'leer';
  if (!Array.isArray(o.sheets)) return undefined;
  const sheets = o.sheets.map((sh) => ({
    strokes: (Array.isArray(sh?.strokes) ? sh.strokes : []).filter(
      (s: Stroke) =>
        s &&
        (s.tool === 'pen' || s.tool === 'marker') &&
        typeof s.color === 'string' &&
        typeof s.size === 'number' &&
        Array.isArray(s.pts) &&
        s.pts.every((n) => typeof n === 'number' && Number.isFinite(n)),
    ),
  }));
  return trimInk({ paper, sheets });
}
