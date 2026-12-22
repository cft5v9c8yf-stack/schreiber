import { describe, expect, it } from 'vitest';
import { addPoint, bounds, cleanInk, hits, inkIsEmpty, markerPath, newInk, paperPath, penPath, trimInk, type Stroke } from './ink';
import { isEmpty } from './model';

const stroke = (pts: number[], tool: Stroke['tool'] = 'pen'): Stroke => ({ tool, color: 'tinte', size: 0.6, pts });

describe('ink', () => {
  it('keeps points apart and rounded', () => {
    const pts: number[] = [];
    expect(addPoint(pts, 10.123, 20.456, 0.5555)).toBe(true);
    expect(addPoint(pts, 10.15, 20.5, 0.6)).toBe(false);
    expect(addPoint(pts, 11, 20.5, 1.4)).toBe(true);
    expect(pts).toEqual([10.12, 20.46, 0.56, 11, 20.5, 1]);
  });

  it('draws pen and marker strokes as paths', () => {
    const s = stroke([10, 10, 0.5, 20, 12, 0.6, 30, 15, 0.7]);
    expect(penPath(s)).toMatch(/^M10\.00 10\.00Q.*L30\.00 15\.00$/);
    expect(markerPath({ ...s, tool: 'marker', size: 5 })).toMatch(/^M10\.0 10\.0Q/);
  });

  it('finds the strokes the eraser touches', () => {
    const s = stroke([10, 10, 0.5, 50, 10, 0.5]);
    expect(hits(s, 30, 11, 2)).toBe(true);
    expect(hits(s, 30, 20, 2)).toBe(false);
    expect(hits(stroke([5, 5, 0.5]), 6, 6, 2)).toBe(true);
  });

  it('is empty without strokes, and saves without trailing empty sheets', () => {
    const ink = newInk('linie');
    expect(inkIsEmpty(ink)).toBe(true);
    expect(trimInk(ink)).toBeUndefined();
    ink.sheets = [{ strokes: [stroke([1, 1, 0.5])] }, { strokes: [] }, { strokes: [] }];
    expect(trimInk(ink)?.sheets).toHaveLength(1);
    expect(isEmpty('', '', ink)).toBe(false);
    expect(isEmpty('', '', newInk())).toBe(true);
  });

  it('knows where a sheet is written on', () => {
    expect(bounds({ strokes: [] })).toBeNull();
    expect(bounds({ strokes: [stroke([20, 30, 0.5, 60, 40, 0.5])] }, 5)).toEqual({ x: 15, y: 25, w: 50, h: 20 });
  });

  it('prints the papers', () => {
    expect(paperPath('leer')).toBe('');
    expect(paperPath('punkt')).toBe('');
    // To the border, without a margin: 297 / 8 → 37 lines; 210 / 5 → 41 inside, 297 / 5 → 59.
    expect(paperPath('linie').split('M').length - 1).toBe(37);
    expect(paperPath('karo').split('M').length - 1).toBe(41 + 59);
    expect(paperPath('karo').startsWith('M5 0v297')).toBe(true);
    // 7 mm: 210 / 7 → 29 inside, 297 / 7 → 42.
    expect(paperPath('grosskaro').split('M').length - 1).toBe(29 + 42);
  });

  it('leaves out what is odd in a backup', () => {
    expect(cleanInk(null)).toBeUndefined();
    const ink = cleanInk({ paper: 'gitter', sheets: [{ strokes: [stroke([1, 2, 0.5]), { tool: 'x' }, stroke([1, NaN, 1])] }] });
    expect(ink?.paper).toBe('leer');
    expect(cleanInk({ paper: 'raute', sheets: [{ strokes: [stroke([1, 2, 0.5])] }] })?.paper).toBe('grosskaro');
    expect(ink?.sheets[0].strokes).toHaveLength(1);
  });
});
