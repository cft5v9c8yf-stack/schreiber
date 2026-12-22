/**
 * Writing by hand on A4 sheets. The Apple Pencil writes; a finger scrolls (unless „Finger“ is
 * on, for an iPhone without a pencil). The hand resting on the glass does nothing.
 */
import { memo, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  A4,
  addPoint,
  bounds,
  COLOR_LABEL,
  dotPath,
  hits,
  MARKER_COLORS,
  MARKER_SIZES,
  markerPath,
  PAPERS,
  paperPath,
  PEN_COLORS,
  PEN_SIZES,
  penPath,
  penWidth,
  type Ink,
  type InkSheet,
  type Paper,
  type Stroke,
} from '../ink';
import { Icon } from './Icons';

/* ------------------------------------------------------------------ Einstellungen */

export type InkTool = 'pen' | 'marker' | 'eraser';

export interface InkPrefs {
  tool: InkTool;
  penColor: string;
  penSize: number;
  markerColor: string;
  markerSize: number;
  /** A finger writes too (iPhone); otherwise only the pencil. */
  finger: boolean;
  /** The paper for a new page. */
  paper: Paper;
}

const PREFS = 'hl:ink';

export function loadPrefs(): InkPrefs {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 700;
  const base: InkPrefs = {
    tool: 'pen',
    penColor: 'tinte',
    penSize: PEN_SIZES[1],
    markerColor: 'gelb',
    markerSize: MARKER_SIZES[1],
    finger: narrow,
    paper: 'karo',
  };
  try {
    return { ...base, ...(JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<InkPrefs>) };
  } catch {
    return base;
  }
}

export function savePrefs(p: InkPrefs): void {
  try {
    localStorage.setItem(PREFS, JSON.stringify(p));
  } catch {
    // ignore
  }
}

/* ------------------------------------------------------------------ Zeichnen */

const pathCache = new WeakMap<Stroke, string>();
function pathOf(s: Stroke): string {
  let d = pathCache.get(s);
  if (d === undefined) {
    d = s.tool === 'marker' ? markerPath(s) : penPath(s);
    pathCache.set(s, d);
  }
  return d;
}

const StrokeEl = memo(function StrokeEl({ s }: { s: Stroke }) {
  return s.tool === 'marker' ? (
    <path className={`mk-${s.color}`} d={pathOf(s)} strokeWidth={s.size} />
  ) : (
    <path className={`pn-${s.color}`} d={pathOf(s)} strokeWidth={penWidth(s)} />
  );
});

/** Markers lie under the ink, as a real highlighter does not cover the letters. */
function Strokes({ strokes }: { strokes: Stroke[] }) {
  return (
    <>
      <g className="ink-mk">{strokes.map((s, i) => (s.tool === 'marker' ? <StrokeEl key={i} s={s} /> : null))}</g>
      <g className="ink-pn">{strokes.map((s, i) => (s.tool === 'pen' ? <StrokeEl key={i} s={s} /> : null))}</g>
    </>
  );
}

const DOTS = dotPath();

/** The printed paper: Karo, Großkaro, Punkt, Linie or nothing, with a margin as on a pad. */
export const PaperBg = memo(function PaperBg({ paper }: { paper: Paper }) {
  const d = useMemo(() => paperPath(paper), [paper]);
  return (
    <g className="ink-paper" aria-hidden="true">
      <rect className="ink-sheet" width={A4.w} height={A4.h} />
      {paper === 'punkt' && <path className="ink-dots" d={DOTS} />}
      {d && <path className="ink-rule" d={d} />}
    </g>
  );
});

/**
 * A sheet to look at: only the handwriting, on the page itself, without the squares or lines of
 * the paper (they are there to write on, not to read). As wide as the page, so the writing keeps
 * its size and its place from the left; only the written part in height.
 */
export function SheetView({ sheet, label }: { sheet: InkSheet; label: string }) {
  const b = bounds(sheet, 3);
  const y = b ? b.y : 0;
  const h = b ? b.h : 20;
  return (
    <svg className="ink-svg ink-read" viewBox={`0 ${y} ${A4.w} ${h}`} style={{ aspectRatio: `${A4.w} / ${h}` }} role="img" aria-label={label}>
      <Strokes strokes={sheet.strokes} />
    </svg>
  );
}

/**
 * All written sheets of an insight, to read. onPen: on the writing page, the pencil set on the
 * handwriting opens the window to write in (a finger scrolls, a tap with it opens nothing).
 */
export function InkView({ ink, onPen }: { ink: Ink; onPen?: () => void }) {
  const sheets = ink.sheets.filter((s) => s.strokes.length);
  return (
    <div
      className="ink-sheets"
      onPointerDown={(e) => {
        if (onPen && e.pointerType !== 'touch') {
          e.preventDefault();
          onPen();
        }
      }}
    >
      {sheets.map((s, i) => (
        <div key={i} className="ink-page">
          <SheetView sheet={s} label={`Handschrift, Blatt ${i + 1} von ${sheets.length}`} />
        </div>
      ))}
    </div>
  );
}

/** The written part of the first sheet, small, for a card. */
export function InkThumb({ ink }: { ink: Ink }) {
  const sheet = ink.sheets.find((s) => s.strokes.length);
  const b = sheet && bounds(sheet);
  if (!sheet || !b) return null;
  // Not taller than wide: a long page shows its beginning.
  const h = Math.min(b.h, Math.max(b.w * 0.55, 40));
  return (
    <svg
      className="ink-thumb"
      viewBox={`${b.x} ${b.y} ${b.w} ${h}`}
      // As large as on the sheet: a short note stays small, as written.
      style={{ width: `${Math.max(35, (b.w / A4.w) * 100)}%` }}
      role="img"
      aria-label="Handschrift"
      preserveAspectRatio="xMinYMin meet"
    >
      <Strokes strokes={sheet.strokes} />
    </svg>
  );
}

/* ------------------------------------------------------------------ Schreiben */

interface Live {
  /** The eraser's last place, to rub out along the way between two events. */
  last?: { x: number; y: number };
  sheet: number;
  stroke: Stroke | null;
  erased: boolean;
  rect: DOMRect;
  pointer: number;
}

/**
 * The sheets to write on. Every finished stroke (or rubbing out) goes to onChange as a new
 * Ink, so it can be undone. onPen: the pencil touched a sheet (the page switches to the pencil).
 */
export function InkEditor({
  ink,
  prefs,
  active,
  onChange,
  onPen,
  onAddSheet,
  onDeleteSheet,
}: {
  ink: Ink;
  prefs: InkPrefs;
  active: boolean;
  onChange: (ink: Ink, commit: boolean) => void;
  onPen: () => void;
  onAddSheet: () => void;
  onDeleteSheet: (i: number) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const liveEl = useRef<SVGPathElement[]>([]);
  const live = useRef<Live | null>(null);
  const inkRef = useRef(ink);
  const frame = useRef(0);
  inkRef.current = ink;

  // The pencil must not scroll the page or select text; fingers still scroll. Safari only knows
  // which touch is the pencil from the touch events (touchType "stylus").
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const stop = (e: TouchEvent) => {
      if (!(e.target as Element | null)?.closest?.('.ink-svg')) return;
      const stylus = Array.from(e.changedTouches).some((t) => (t as Touch & { touchType?: string }).touchType === 'stylus');
      if (stylus || live.current) e.preventDefault();
    };
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
    return () => {
      el.removeEventListener('touchstart', stop);
      el.removeEventListener('touchmove', stop);
    };
  }, []);

  const writes = (e: RPointerEvent) => e.pointerType === 'pen' || e.pointerType === 'mouse' || (e.pointerType === 'touch' && prefs.finger && active);

  const toMm = (l: Live, e: { clientX: number; clientY: number }) => ({
    x: ((e.clientX - l.rect.left) / l.rect.width) * A4.w,
    y: ((e.clientY - l.rect.top) / l.rect.height) * A4.h,
  });

  const erase = (l: Live, x: number, y: number) => {
    const cur = inkRef.current;
    const sh = cur.sheets[l.sheet];
    const from = l.last ?? { x, y };
    l.last = { x, y };
    const steps = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y)));
    const at: { x: number; y: number }[] = [];
    for (let k = 1; k <= steps; k++) at.push({ x: from.x + ((x - from.x) * k) / steps, y: from.y + ((y - from.y) * k) / steps });
    const keep = sh.strokes.filter((s) => !at.some((q) => hits(s, q.x, q.y, 2.5)));
    if (keep.length === sh.strokes.length) return;
    l.erased = true;
    const sheets = cur.sheets.map((s, i) => (i === l.sheet ? { strokes: keep } : s));
    // Kept here too: the next event may come before the page is drawn anew.
    inkRef.current = { ...cur, sheets };
    onChange(inkRef.current, false);
  };

  const down = (i: number) => (e: RPointerEvent<SVGSVGElement>) => {
    if (live.current || !e.isPrimary || !writes(e)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!active) {
      // On the page a finger only scrolls; the pencil opens the window to write in.
      if (e.pointerType !== 'touch') {
        e.preventDefault();
        onPen();
      }
      return;
    }
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const l: Live = { sheet: i, stroke: null, erased: false, rect: e.currentTarget.getBoundingClientRect(), pointer: e.pointerId };
    live.current = l;
    const { x, y } = toMm(l, e);
    if (prefs.tool === 'eraser') {
      erase(l, x, y);
    } else {
      const marker = prefs.tool === 'marker';
      l.stroke = {
        tool: marker ? 'marker' : 'pen',
        color: marker ? prefs.markerColor : prefs.penColor,
        size: marker ? prefs.markerSize : prefs.penSize,
        pts: [],
        ...(e.pointerType === 'pen' ? { pen: true } : {}),
      };
      addPoint(l.stroke.pts, x, y, e.pointerType === 'pen' ? e.pressure : 0.5);
      paint();
    }
  };

  const paint = () => {
    const l = live.current;
    const path = l && liveEl.current[l.sheet];
    if (!l?.stroke || !path) return;
    const s = l.stroke;
    path.setAttribute('class', s.tool === 'marker' ? `mk-${s.color}` : `pn-${s.color}`);
    path.setAttribute('d', s.tool === 'marker' ? markerPath(s) : penPath(s));
    path.setAttribute('stroke-width', String(s.tool === 'marker' ? s.size : penWidth(s)));
  };

  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const l = live.current;
    if (!l || e.pointerId !== l.pointer) return;
    e.preventDefault();
    // The pencil reports up to 240 points a second; the browser bundles them per frame.
    const events = typeof e.nativeEvent.getCoalescedEvents === 'function' ? e.nativeEvent.getCoalescedEvents() : [];
    const list = events.length ? events : [e.nativeEvent];
    let added = false;
    for (const ev of list) {
      const { x, y } = toMm(l, ev);
      if (l.stroke) added = addPoint(l.stroke.pts, x, y, ev.pointerType === 'pen' ? ev.pressure : 0.5) || added;
      else erase(l, x, y);
    }
    // Drawn once per frame of the screen, however many points came: the line keeps up with the pencil.
    if (added && !frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        paint();
      });
    }
  };

  const up = (e: RPointerEvent<SVGSVGElement>) => {
    const l = live.current;
    if (!l || e.pointerId !== l.pointer) return;
    live.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    const path = liveEl.current[l.sheet];
    if (l.stroke) {
      const cur = inkRef.current;
      const s = l.stroke;
      const sheets = cur.sheets.map((sh, i) => (i === l.sheet ? { strokes: [...sh.strokes, s] } : sh));
      inkRef.current = { ...cur, sheets };
      onChange(inkRef.current, true);
    } else if (l.erased) {
      onChange(inkRef.current, true);
    }
    // The finished stroke is now drawn with the others.
    requestAnimationFrame(() => path?.setAttribute('d', ''));
  };

  const n = ink.sheets.length;
  return (
    <div ref={wrap} className={`ink-sheets ed${active ? ' on' : ''}${active && prefs.finger ? ' finger' : ''}`}>
      {ink.sheets.map((sheet, i) => (
        <div key={i} className="ink-page">
          {n > 1 && active && (
            <div className="ink-pghead">
              <span>
                Blatt {i + 1} von {n}
              </span>
              <button type="button" className="ibtn" aria-label={`Blatt ${i + 1} entfernen`} onClick={() => onDeleteSheet(i)}>
                <Icon name="del" size={20} />
              </button>
            </div>
          )}
          <svg
            className={`ink-svg${prefs.tool === 'eraser' && active ? ' erasing' : ''}`}
            viewBox={`0 0 ${A4.w} ${A4.h}`}
            role="img"
            aria-label={`Blatt ${i + 1} von ${n} zum Schreiben mit dem Stift`}
            onPointerDown={down(i)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onContextMenu={(e) => e.preventDefault()}
          >
            <PaperBg paper={ink.paper} />
            <Strokes strokes={sheet.strokes} />
            <path
              ref={(el) => {
                if (el) liveEl.current[i] = el;
              }}
              d=""
            />
          </svg>
        </div>
      ))}
      {active && (
        <button type="button" className="ink-add" onClick={onAddSheet}>
          <Icon name="plus" size={20} />
          Neues Blatt
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Werkzeuge */

/**
 * The tools of the pencil, floating at the foot of the page: pen, highlighter, eraser; colour and
 * width of the chosen one; undo; the paper; whether a finger writes; back to typing.
 */
export function InkTools({
  prefs,
  paper,
  canUndo,
  canRedo,
  onPrefs,
  onPaper,
  onUndo,
  onRedo,
  onText,
}: {
  prefs: InkPrefs;
  paper: Paper;
  canUndo: boolean;
  canRedo: boolean;
  onPrefs: (p: InkPrefs) => void;
  onPaper: (p: Paper) => void;
  onUndo: () => void;
  onRedo: () => void;
  onText: () => void;
}) {
  const [open, setOpen] = useState<null | 'opts' | 'paper'>(null);
  const set = (patch: Partial<InkPrefs>) => onPrefs({ ...prefs, ...patch });
  const pick = (tool: InkTool) => {
    if (prefs.tool === tool && tool !== 'eraser') setOpen(open === 'opts' ? null : 'opts');
    else {
      set({ tool });
      setOpen(null);
    }
  };
  const marker = prefs.tool === 'marker';
  const colors = marker ? MARKER_COLORS : PEN_COLORS;
  const sizes = marker ? MARKER_SIZES : PEN_SIZES;
  const color = marker ? prefs.markerColor : prefs.penColor;
  const size = marker ? prefs.markerSize : prefs.penSize;

  return (
    <div className="ink-tools" onPointerDown={(e) => e.preventDefault()}>
      {open === 'opts' && prefs.tool !== 'eraser' && (
        <div className="ink-pop" role="group" aria-label={marker ? 'Textmarker' : 'Stift'}>
          <div className="ink-row">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                className={`ink-color c-${c}${c === color ? ' on' : ''}`}
                aria-label={COLOR_LABEL[c]}
                aria-pressed={c === color}
                onClick={() => set(marker ? { markerColor: c } : { penColor: c })}
              />
            ))}
          </div>
          <div className="ink-row">
            {sizes.map((s, k) => (
              <button
                key={s}
                type="button"
                className={`ink-size${s === size ? ' on' : ''}`}
                aria-label={['Fein', 'Mittel', 'Breit'][k]}
                aria-pressed={s === size}
                onClick={() => set(marker ? { markerSize: s } : { penSize: s })}
              >
                <span className={`c-${color}`} style={{ height: marker ? 4 + k * 3 : 2 + k * 2 }} />
              </button>
            ))}
          </div>
        </div>
      )}
      {open === 'paper' && (
        <div className="ink-pop" role="group" aria-label="Papier">
          <div className="ink-papers">
            {PAPERS.map((p) => (
              <button
                key={p.value}
                type="button"
                className={`ink-pp${p.value === paper ? ' on' : ''}`}
                aria-pressed={p.value === paper}
                onClick={() => {
                  onPaper(p.value);
                  setOpen(null);
                }}
              >
                <svg viewBox="0 0 40 48" aria-hidden="true">
                  <PaperBg paper={p.value} />
                </svg>
                {p.label}
              </button>
            ))}
          </div>
          <p className="ink-note">A4 · gilt für alle Blätter dieser Erkenntnis</p>
        </div>
      )}
      <div className="ink-bar" role="toolbar" aria-label="Stift">
        <button type="button" className={`tb${prefs.tool === 'pen' ? ' on' : ''}`} aria-label="Stift" aria-pressed={prefs.tool === 'pen'} onClick={() => pick('pen')}>
          <Icon name="pen" size={22} />
          <i className={`ink-dot c-${prefs.penColor}`} />
        </button>
        <button
          type="button"
          className={`tb gold${prefs.tool === 'marker' ? ' on' : ''}`}
          aria-label="Textmarker"
          aria-pressed={prefs.tool === 'marker'}
          onClick={() => pick('marker')}
        >
          <Icon name="marker" size={22} />
          <i className={`ink-dot c-${prefs.markerColor}`} />
        </button>
        <button
          type="button"
          className={`tb${prefs.tool === 'eraser' ? ' on' : ''}`}
          aria-label="Radierer"
          aria-pressed={prefs.tool === 'eraser'}
          onClick={() => pick('eraser')}
        >
          <Icon name="eraser" size={22} />
        </button>
        <span className="sep" />
        <button type="button" className="tb" aria-label="Rückgängig" disabled={!canUndo} onClick={onUndo}>
          <Icon name="undo" size={22} />
        </button>
        <button type="button" className="tb" aria-label="Wiederholen" disabled={!canRedo} onClick={onRedo}>
          <Icon name="redo" size={22} />
        </button>
        <span className="sep" />
        <button type="button" className={`tb${open === 'paper' ? ' on' : ''}`} aria-label="Papier" onClick={() => setOpen(open === 'paper' ? null : 'paper')}>
          <Icon name="grid" size={22} />
        </button>
        <button
          type="button"
          className={`tb${prefs.finger ? ' on' : ''}`}
          aria-label="Mit dem Finger schreiben"
          aria-pressed={prefs.finger}
          title={prefs.finger ? 'Der Finger schreibt' : 'Nur der Stift schreibt, der Finger blättert'}
          onClick={() => set({ finger: !prefs.finger })}
        >
          <Icon name="hand" size={22} />
        </button>
        <span className="sep" />
        <button type="button" className="tb" aria-label="Tippen" onClick={onText}>
          <span className="aa">Aa</span>
        </button>
      </div>
    </div>
  );
}
