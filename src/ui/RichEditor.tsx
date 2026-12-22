/**
 * The big editor of the Prediger, for the notes sheet and for the sermon alike: a whole page,
 * the tools above the keyboard as on the writing page of Schreiber, with the building blocks of
 * the print layout. Beside it on the iPad (a sheet on the iPhone) can stand a pane, e.g. the
 * passages of the notes: dragged into the text, or put in with „Einfügen“ where the caret was.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { bodyIsEmpty, EMPTY_BODY, exec, formatsAt, leaveQuoteOnEnter, NO_FORMATS, normalizeBlocks, plainNewLine, toggleBible, toggleMark, toggleQuote, type Formats } from '../editor';
import { outline, sanitizeSermon, sermonWords, type Teil } from '../prediger';
import { insertBlocks, plainAfterBlock, sermonBlockAt, setSermonBlock, type SermonBlock } from '../sermonEditor';
import { Icon } from './Icons';
import { Segmented, Sheet, toast } from './parts';
import { moveAbschnitt, setZu, zuFlags } from '../teile';
import { useInkPad, type InkPadSource } from './InkPad';
import { useCaretInView, useKeyboardInset, useMedia, useTablet } from './viewport';

/** The type a passage carries while it is dragged (dataTransfer). */
export const PASSAGE_TYPE = 'application/x-schreiber-passage';

export interface EditorStats {
  words: number;
  teile: Teil[];
  /** For each part: whether it is folded in the editor (the Einstieg never is). */
  zu: boolean[];
  html: string;
}

export interface EditorApi {
  /** Puts blocks (HTML) into the text after the block where the caret was last. */
  insert: (html: string) => void;
  /** Scrolls to the n-th part (0: before the first Abschnitt, if there is text there). */
  scrollToTeil: (k: number) => void;
  /** Moves the n-th part with all its text one place up or down (not the Einstieg). */
  moveTeil: (k: number, step: -1 | 1) => void;
  /** Folds the n-th part to its heading, or opens it. */
  toggleTeil: (k: number) => void;
}

const WIDE = '(min-width: 1000px)';

export function useWide(): boolean {
  return useMedia(WIDE);
}


/* The field large: the panes beside it go (they open in a sheet, as on the iPhone). Kept for
   all editors, and shared, so the sermon knows where its outline is. */
const MODES = [
  { value: 'tasten', label: 'Tastatur' },
  { value: 'hand', label: 'Handschrift' },
] as const;

const GROSS = 'hl:ed-gross';
const grossListeners = new Set<(g: boolean) => void>();
function readGross(): boolean {
  try {
    return localStorage.getItem(GROSS) === '1';
  } catch {
    return false;
  }
}
export function useGross(): [boolean, (g: boolean) => void] {
  const [gross, setState] = useState(readGross);
  useEffect(() => {
    grossListeners.add(setState);
    return () => void grossListeners.delete(setState);
  }, []);
  const set = useCallback((g: boolean) => {
    try {
      localStorage.setItem(GROSS, g ? '1' : '0');
    } catch {
      // kept for this visit only
    }
    grossListeners.forEach((f) => f(g));
  }, []);
  return [gross, set];
}

/** Whether the panes stand beside the text: a wide screen, and the field not made large. */
export function useBeside(): boolean {
  const wide = useWide();
  const [gross] = useGross();
  return wide && !gross;
}

export function RichEditor({
  kind,
  html,
  save: store,
  onClose,
  top,
  head,
  placeholder,
  label,
  acts,
  side,
  sideLabel = 'Notizen',
  right,
  status,
  append,
  ink,
}: {
  kind: 'predigt' | 'notizen';
  /** The text to begin with. */
  html: string;
  save: (html: string) => Promise<void>;
  /** After saving, when the page is left. */
  onClose: () => void;
  /** The line in the bar at the top. */
  top: string;
  /** Above the text: date, title, Bible text. */
  head: ReactNode;
  placeholder: string;
  label: string;
  /** More buttons in the bar at the top. */
  acts?: (stats: EditorStats, save: () => Promise<void>) => ReactNode;
  /** The pane at the left on the iPad, in a sheet on the iPhone. */
  side?: (api: EditorApi, stats: EditorStats) => ReactNode;
  sideLabel?: string;
  /** The pane at the right on the iPad. */
  right?: (api: EditorApi, stats: EditorStats) => ReactNode;
  status: (stats: EditorStats) => ReactNode;
  /** A button above the text that adds a block at the end, e.g. a dated heading in the notebook. */
  append?: { label: string; html: () => string };
  /** Handwriting with the Apple Pencil beside the typed text (the notes). */
  ink?: InkPadSource;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const [panel, setPanel] = useState(false);
  const [fmt, setFmt] = useState<Formats>(NO_FORMATS);
  const [block, setBlock] = useState<SermonBlock>('p');
  const [empty, setEmpty] = useState(true);
  const [stats, setStats] = useState<EditorStats>({ words: 0, teile: [], zu: [], html: '' });
  const [sideOpen, setSideOpen] = useState(false);
  const [drop, setDrop] = useState<{ el: Element | null; before: boolean } | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const flash = useRef<number>();
  const wideScreen = useWide();
  const [gross, setGross] = useGross();
  // „wide“: the panes stand beside the text
  const wide = wideScreen && !gross;
  const oben = useTablet();
  const pad = useInkPad(ink);
  const last = useRef<Range | null>(null);
  const timer = useRef(0);
  const inset = useKeyboardInset();

  useLayoutEffect(() => {
    if (!body.current) return;
    body.current.innerHTML = html || EMPTY_BODY;
    setEmpty(bodyIsEmpty(body.current));
    const teile = outline(html);
    setStats({ words: sermonWords(html), teile, zu: teile.map(() => false), html });
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
    } catch {
      // ignore
    }
    // Loaded once: what is typed here is newer than what the database sends back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (!body.current) return;
    await store(body.current.innerHTML);
    setSavedAt(new Date());
  }, [store]);

  /** Saving by hand, any time: the button at the top, or ⌘S. */
  const saveNow = useCallback(async () => {
    try {
      await save();
      toast('Gesichert');
      // The button lights up a moment, as „Anheften“ does on an insight.
      setJustSaved(true);
      window.clearTimeout(flash.current);
      flash.current = window.setTimeout(() => setJustSaved(false), 1200);
    } catch {
      toast('Sichern ging nicht');
    }
  }, [save]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveNow();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [saveNow]);

  const later = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), 600);
  }, [save]);

  useEffect(() => {
    const flush = () => void save();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
      flush();
    };
  }, [save]);

  const refresh = useCallback(() => {
    const root = body.current;
    if (!root) return;
    const sel = window.getSelection();
    if (sel?.rangeCount && root.contains(sel.anchorNode)) last.current = sel.getRangeAt(0).cloneRange();
    setFmt(formatsAt(root));
    setBlock(sermonBlockAt(root));
    setEmpty(bodyIsEmpty(root));
    const h = root.innerHTML;
    const teile = outline(h);
    const flags = zuFlags(root);
    setStats({ words: sermonWords(h), teile, zu: teile.map((t, k) => !t.lead && !!flags[k - (teile[0]?.lead ? 1 : 0)]), html: h });
  }, []);

  useEffect(() => {
    const on = () => refresh();
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, [refresh]);

  function focusBody() {
    const root = body.current;
    if (!root) return;
    root.focus({ preventScroll: true });
    const sel = window.getSelection();
    if (sel && (!sel.rangeCount || !root.contains(sel.anchorNode))) {
      if (last.current && root.contains(last.current.startContainer)) {
        sel.removeAllRanges();
        sel.addRange(last.current);
      } else {
        const r = document.createRange();
        r.selectNodeContents(root.lastElementChild ?? root);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }
  }

  const run = (op: (root: HTMLDivElement) => void) => {
    const root = body.current;
    if (!root) return;
    if (document.activeElement !== root) focusBody();
    op(root);
    normalizeBlocks(root);
    if (!root.firstElementChild) root.innerHTML = EMPTY_BODY;
    refresh();
    later();
  };

  const put = (h: string, at: { range?: Range | null; block?: Element | null; before?: boolean }) => {
    const root = body.current;
    if (!root) return;
    insertBlocks(root, sanitizeSermon(h), at);
    normalizeBlocks(root);
    refresh();
    later();
  };

  const api: EditorApi = {
    insert: (h) => {
      put(h, { range: last.current });
      setSideOpen(false);
      toast('Eingefügt');
    },
    scrollToTeil: (k) => {
      const root = body.current;
      if (!root) return;
      const hs = root.querySelectorAll(':scope > h2');
      const lead = !!stats.teile[0]?.lead;
      const target = lead && k === 0 ? root.firstElementChild : hs[lead ? k - 1 : k];
      setSideOpen(false);
      target?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    },
    moveTeil: (k, step) => {
      const root = body.current;
      if (!root || stats.teile[k]?.lead) return;
      const i = k - (stats.teile[0]?.lead ? 1 : 0);
      if (!moveAbschnitt(root, i, step)) return;
      refresh();
      later();
      root.querySelectorAll(':scope > h2')[i + step]?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    },
    toggleTeil: (k) => {
      const root = body.current;
      if (!root || stats.teile[k]?.lead) return;
      setZu(root, k - (stats.teile[0]?.lead ? 1 : 0), !stats.zu[k]);
      refresh();
    },
  };

  /** The block under the finger or pointer while a passage is dragged: before or after it. */
  const dropAt = (x: number, y: number): { el: Element | null; before: boolean } => {
    const root = body.current!;
    let el = document.elementFromPoint(x, y);
    while (el && el.parentElement !== root) el = el.parentElement;
    if (!el || !root.contains(el)) {
      const first = root.firstElementChild;
      if (first && y < first.getBoundingClientRect().top) return { el: first, before: true };
      return { el: root.lastElementChild, before: false };
    }
    const r = el.getBoundingClientRect();
    return { el, before: y < r.top + r.height / 2 };
  };

  const openPanel = () => {
    const root = body.current;
    if (!root) return;
    const next = !panel;
    setPanel(next);
    root.inputMode = next ? 'none' : '';
    root.blur();
    focusBody();
  };

  const closeFully = () => {
    setPanel(false);
    if (body.current) body.current.inputMode = '';
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const leave = async () => {
    await Promise.all([save(), pad.flush()]);
    onClose();
  };

  const writing = (focused || panel) && !sideOpen && !pad.penMode;
  // While you write: on the iPad the tools take the place of the title in the bar at the top (no
  // further row, half the screen is keyboard); on the iPhone they stand above the keyboard.
  const tools = writing;
  useCaretInView(body, writing);
  const hasSide = !!side;
  const canGross = wideScreen && !!(side || right);
  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  const toolbar = tools ? toolbarEl() : null;
  const cls = ['wr', 'sermon-wr', kind === 'notizen' ? 'notes-wr' : '', wide && (side || right) ? 'wide' : '', wide && !side && !right ? 'roomy' : '', wide && side && !right ? 'no-right' : '', gross && canGross ? 'gross' : ''];

  return (
    <div className={cls.filter(Boolean).join(' ')}>
      <div className="ed-top">
        {/* Links: Schließen und die Symbole, wie in allen Apps; Mitte: der Dienst; rechts: Fertig. */}
        <span className="ed-left">
          <button type="button" className="ibtn ed-x" aria-label="Schließen" onClick={() => void leave()}>
            <Icon name="x" />
          </button>
          {hasSide && !wide && (
            <button type="button" className="ibtn gold-i" aria-label={sideLabel} onClick={() => setSideOpen(true)}>
              <Icon name="notes" />
            </button>
          )}
          {acts?.(stats, save)}
          <button type="button" className={`ibtn gold-i${justSaved ? ' on' : ''}`} aria-label="Zwischenspeichern" onClick={() => void saveNow()}>
            <Icon name="save" />
          </button>
        </span>
        {tools && oben ? (
          toolbar
        ) : (
          <button type="button" className="ed-book" onClick={() => void leave()}>
            <span className="ed-book-t">{top}</span>
          </button>
        )}
        <span className="ed-acts">
          <button type="button" className="ibtn ed-ok" aria-label="Fertig" onClick={() => void leave()}>
            <Icon name="check" size={32} />
          </button>
        </span>
      </div>

      <div className="sermon-grid">
        {wide && side && <aside className="sermon-notes">{side(api, stats)}</aside>}
        <div className="ed-page sermon-page" style={{ paddingBottom: writing ? `calc(55vh + ${panel ? 300 : 0}px)` : 120 }}>
          {/* As in Henoch: in the field, keyboard or handwriting; at its corner, the field large. */}
          {(pad.on || canGross) && (
            <div className="ed-modes">
              {pad.on && (
                <Segmented
                  label="Schreiben mit"
                  options={MODES}
                  value={pad.penMode ? 'hand' : 'tasten'}
                  onChange={(m) => {
                    if (m === 'hand') {
                      closeFully();
                      pad.start();
                    } else pad.stop();
                  }}
                  className="s2 ed-mode"
                />
              )}
              {canGross && (
                <button
                  type="button"
                  className={`ibtn round ed-gross${gross ? ' on' : ''}`}
                  aria-label={gross ? 'Spalten daneben zeigen' : 'Schreibfeld vergrößern'}
                  title={gross ? 'Spalten daneben zeigen' : 'Schreibfeld vergrößern'}
                  aria-pressed={gross}
                  onClick={() => setGross(!gross)}
                >
                  <Icon name={gross ? 'klein' : 'gross'} size={20} />
                </button>
              )}
            </div>
          )}
          {head}
          {append && !pad.penMode && (
            <div className="ghosts">
              <button
                type="button"
                className="ghost"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  const root = body.current;
                  if (!root) return;
                  if (bodyIsEmpty(root)) root.innerHTML = '';
                  put(append.html(), { block: root.lastElementChild, before: false });
                  focusBody();
                }}
              >
                <Icon name="plus" size={16} />
                {append.label}
              </button>
            </div>
          )}
          {empty && kind === 'predigt' && (
            <div className="ghosts">
              <button type="button" className="ghost" onPointerDown={(e) => e.preventDefault()} onClick={() => run((r) => setSermonBlock(r, 'h2'))}>
                <span className="gh-h2">1</span>Abschnitt
              </button>
              {hasSide && (
                <button type="button" className="ghost" onPointerDown={(e) => e.preventDefault()} onClick={() => (wide ? undefined : setSideOpen(true))}>
                  <Icon name="notes" size={18} />
                  {wide ? 'Aus den Notizen links herüberziehen' : 'Aus den Notizen'}
                </button>
              )}
            </div>
          )}
          <div
            ref={body}
            hidden={pad.penMode}
            className={`ed-body sermon${empty ? ' ph' : ''}${drop ? ' dropping' : ''}`}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={label}
            data-placeholder={placeholder}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(!!document.activeElement && (document.activeElement === body.current || !!document.activeElement.closest('.ed-tools'))), 0)}
            onInput={(e) => {
              const root = body.current;
              if (root) {
                if ((e.nativeEvent as InputEvent).inputType === 'insertParagraph') plainNewLine(root);
                normalizeBlocks(root);
              }
              refresh();
              later();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && body.current && (leaveQuoteOnEnter(body.current) || plainAfterBlock(body.current))) {
                e.preventDefault();
                refresh();
                later();
              }
            }}
            onPaste={(e) => {
              e.preventDefault();
              exec('insertText', e.clipboardData.getData('text/plain'));
            }}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(PASSAGE_TYPE)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              const at = dropAt(e.clientX, e.clientY);
              if (at.el !== drop?.el || at.before !== drop?.before) setDrop(at);
            }}
            onDragLeave={(e) => {
              if (!body.current?.contains(e.relatedTarget as Node)) setDrop(null);
            }}
            onDrop={(e) => {
              const h = e.dataTransfer.getData(PASSAGE_TYPE);
              if (!h) return;
              e.preventDefault();
              const at = dropAt(e.clientX, e.clientY);
              setDrop(null);
              put(h, { block: at.el, before: at.before });
            }}
          />
          {drop?.el && <DropLine el={drop.el} before={drop.before} />}
          {pad.view()}
          {pad.editor()}
        </div>
        {wide && right && <aside className="sermon-outline">{right(api, stats)}</aside>}
      </div>

      {!writing && !pad.penMode && (
        <div className="sermon-status">
          {status(stats)}
          {savedAt && <> · gesichert {savedAt.getHours()}:{String(savedAt.getMinutes()).padStart(2, '0')}</>}
        </div>
      )}

      {tools && !oben && toolbar}

      {sideOpen && side && !wide && (
        <Sheet title={sideLabel} onClose={() => setSideOpen(false)}>
          <div className="sheet-notes">{side(api, stats)}</div>
        </Sheet>
      )}
    </div>
  );

  function toolbarEl() {
    return (
        <div className={`ed-tools${oben ? ' oben' : ''}`} style={oben ? undefined : { bottom: panel ? 0 : inset }}>
          <div className="tbar" role="toolbar" aria-label="Werkzeuge" onPointerDown={(e) => e.preventDefault()}>
            <Tb label="Textstil" on={panel} onClick={openPanel}>
              <span className="aa">Aa</span>
            </Tb>
            <span className="sep" />
            <Tb label="Fett" on={fmt.bold} onClick={() => run(() => exec('bold'))}>
              <b className="gl">F</b>
            </Tb>
            <Tb label="Kursiv" on={fmt.italic} onClick={() => run(() => exec('italic'))}>
              <i className="gl">K</i>
            </Tb>
            <Tb label="Textmarker" on={fmt.mark} onClick={() => run(toggleMark)} gold>
              <Icon name="marker" size={22} />
            </Tb>
            <span className="sep" />
            <Tb label="Kernsatz" on={block === 'kern'} onClick={() => run((r) => setSermonBlock(r, 'kern'))} gold>
              <Icon name="kern" size={22} />
            </Tb>
            <Tb label="Bibelstelle" on={fmt.bib} onClick={() => run(toggleBible)}>
              <span className="cross">†</span>
            </Tb>
            {hasSide && !wide && !oben && (
              <Tb label={sideLabel} onClick={() => setSideOpen(true)}>
                <Icon name="notes" size={22} />
              </Tb>
            )}
            <Tb label="Tastatur ausblenden" end onClick={closeFully}>
              <Icon name="kbd" size={22} />
            </Tb>
          </div>
          {panel && (
            <div className="panel" onPointerDown={(e) => e.preventDefault()}>
              <div className="pn-head">
                <b>Textstil</b>
                <button type="button" className="ibtn round" aria-label="Textstil schließen" onClick={openPanel}>
                  <Icon name="x" size={18} />
                </button>
              </div>
              <div className="styles sermon-styles">
                <button type="button" className={`st s-h2${block === 'h2' ? ' on' : ''}`} onClick={() => run((r) => setSermonBlock(r, 'h2'))}>
                  {kind === 'notizen' ? 'Überschrift' : 'Abschnitt'}
                </button>
                <button type="button" className={`st s-h3${block === 'h3' ? ' on' : ''}`} onClick={() => run((r) => setSermonBlock(r, 'h3'))}>
                  Unterpunkt
                </button>
                <button type="button" className={`st${block === 'p' ? ' on' : ''}`} onClick={() => run((r) => setSermonBlock(r, 'p'))}>
                  Text
                </button>
                <button type="button" className={`st s-h4${block === 'h4' ? ' on' : ''}`} onClick={() => run((r) => setSermonBlock(r, 'h4'))}>
                  Anwendung
                </button>
                <button type="button" className={`st s-leit${block === 'leit' ? ' on' : ''}`} onClick={() => run((r) => setSermonBlock(r, 'leit'))}>
                  Leitsatz
                </button>
                <button type="button" className={`st s-kern${block === 'kern' ? ' on' : ''}`} onClick={() => run((r) => setSermonBlock(r, 'kern'))}>
                  Kernsatz
                </button>
                <button type="button" className={`st q${block === 'quote' ? ' on' : ''}`} onClick={() => run((r) => toggleQuote(r))}>
                  Zitat
                </button>
              </div>
              <div className="pn-row">
                <div className="grp4">
                  <Pb label="Fett" on={fmt.bold} onClick={() => run(() => exec('bold'))}>
                    <b className="gl">F</b>
                  </Pb>
                  <Pb label="Kursiv" on={fmt.italic} onClick={() => run(() => exec('italic'))}>
                    <i className="gl">K</i>
                  </Pb>
                  <Pb label="Unterstrichen" on={fmt.underline} onClick={() => run(() => exec('underline'))}>
                    <u className="gl">U</u>
                  </Pb>
                  <Pb label="Textmarker" on={fmt.mark} onClick={() => run(toggleMark)} gold>
                    <Icon name="marker" size={22} />
                  </Pb>
                </div>
              </div>
              <div className="pn-row">
                <div className="grp4">
                  <Pb label="Aufzählung" on={block === 'ul'} onClick={() => run(() => exec('insertUnorderedList'))}>
                    <Icon name="list" size={22} />
                  </Pb>
                  <Pb label="Nummern" on={block === 'ol'} onClick={() => run(() => exec('insertOrderedList'))}>
                    <Icon name="olist" size={22} />
                  </Pb>
                </div>
                <div className="grp4">
                  <Pb label="Einrücken" onClick={() => run(() => exec('indent'))}>
                    <Icon name="indent" size={22} />
                  </Pb>
                  <Pb label="Ausrücken" onClick={() => run(() => exec('outdent'))}>
                    <Icon name="outdent" size={22} />
                  </Pb>
                </div>
              </div>
              <div className="pn-row">
                <div className="grp4">
                  <Pb label="Bibelstelle" on={fmt.bib} onClick={() => run(toggleBible)} txt>
                    <span className="cross">†</span>Bibelstelle
                  </Pb>
                </div>
              </div>
            </div>
          )}
        </div>
    );
  }
}

/** A line where the dragged passage will go. */
function DropLine({ el, before }: { el: Element; before: boolean }) {
  const page = el.closest('.ed-page');
  if (!page) return null;
  const r = el.getBoundingClientRect();
  const p = page.getBoundingClientRect();
  const y = (before ? r.top : r.bottom) - p.top;
  return <i className="drop-line" style={{ top: y, left: r.left - p.left, width: r.width }} aria-hidden="true" />;
}

/** The title grows with its lines, from the first render on. */
export function fitTitle(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

function Tb({ label, on, gold, end, onClick, children }: { label: string; on?: boolean; gold?: boolean; end?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`tb${on ? ' on' : ''}${gold ? ' gold' : ''}${end ? ' end' : ''}`} aria-label={label} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

function Pb({ label, on, gold, txt, onClick, children }: { label: string; on?: boolean; gold?: boolean; txt?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`pb${on ? ' on' : ''}${gold ? ' mk' : ''}${txt ? ' txt' : ''}`} aria-label={txt ? undefined : label} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}
