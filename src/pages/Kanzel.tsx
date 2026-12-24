import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import '../kanzel/kanzel.css';
import { db, useLive } from '../db';
import { usePageRule } from '../druck/page';
import { kanzelBlocks, paginate, toPages, twoUp, type KBlock, type KPage, type KTeil } from '../kanzel/kanzel';
import { blockHtml, measurer } from '../kanzel/measure';
import { dayShort, feast, minutesFor, sermonWords, type Dienst } from '../prediger';
import { back } from '../router';
import { Icon } from '../ui/Icons';
import { Segmented, Switch } from '../ui/parts';
import { predigerName } from '../ui/prediger';
import { druckKopf } from './Druck';

const PREFS = 'hl:kanzel';
type Size = '13' | '15' | '17';
interface Prefs {
  size: Size;
  papier: 'a5' | 'a4';
  loch: boolean;
  ablauf: boolean;
  /** 2 since 13 pt and A4 across became the default: older choices are set to it once. */
  v?: number;
}
const DEFAULT: Prefs = { size: '13', papier: 'a4', loch: false, ablauf: false, v: 2 };
function loadPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<Prefs>;
    if (saved.v !== 2) return { ...DEFAULT, loch: saved.loch ?? DEFAULT.loch, ablauf: saved.ablauf ?? DEFAULT.ablauf };
    return { ...DEFAULT, ...saved };
  } catch {
    return DEFAULT;
  }
}

const FACES = ['400 15pt "EB Garamond"', 'italic 400 15pt "EB Garamond"', '700 15pt "EB Garamond"', '700 15pt Merriweather', '400 8pt Montserrat', '500 8pt Montserrat'];

/** Waits until the fonts of the sheet are there: measuring with a fallback font would break the pages wrongly. */
async function fontsReady(): Promise<void> {
  const f = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!f) return;
  try {
    await Promise.all(FACES.map((x) => f.load(x)));
    await f.ready;
  } catch {
    // measure with what is there
  }
}

interface Laid {
  pages: KPage[];
  /** The page before the sermon with songs, arrangements and outline, if chosen. */
  ablauf: boolean;
}

/**
 * Das Kanzelblatt: the sermon on A5 for the ring binder. The app breaks the pages itself
 * (only between paragraphs, a heading never alone at the foot), numbers them „3 / 14“,
 * puts the first words of the next page at the foot and the time marks in the margin.
 */
export function Kanzel({ id }: { id: string }) {
  const d = useLive(() => db.dienste.get(id), [id]);
  const [prefs, setPrefsState] = useState(loadPrefs);
  const setPrefs = (p: Prefs) => {
    setPrefsState(p);
    try {
      localStorage.setItem(PREFS, JSON.stringify(p));
    } catch {
      // ignore
    }
  };
  const [laid, setLaid] = useState<Laid | null>(null);
  const [zoom, setZoom] = useState(0.6);
  const host = useRef<HTMLDivElement>(null);
  usePageRule(prefs.papier === 'a5' ? 'size: A5 portrait; margin: 0;' : 'size: A4 landscape; margin: 0;');

  const name = predigerName();
  const k = d ? druckKopf(d, name) : null;
  const src = useMemo(() => (d ? kanzelBlocks(d.html) : null), [d]);

  // Break the pages: after the fonts are loaded, again on every change of text or settings.
  useLayoutEffect(() => {
    if (!d || !src || !host.current || !k) return;
    let gone = false;
    void fontsReady().then(() => {
      if (gone || !host.current) return;
      const m = measurer(host.current);
      const title: KBlock = {
        kind: 'title',
        teil: 0,
        html: `<div class="kz-title"><h1>${esc(k.titel)}</h1><p>${esc(k.unter)}</p></div>`,
      };
      const flow = prefs.ablauf ? src.blocks : [title, ...src.blocks];
      const pages = toPages(paginate(flow, m));
      m.done();
      setLaid({ pages, ablauf: prefs.ablauf });
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.html, d?.titel, d?.text, src, prefs.size, prefs.papier, prefs.loch, prefs.ablauf, name]);

  useEffect(() => {
    const fit = () => {
      const w = Math.min(window.innerWidth, 1240) - 28;
      const pagePx = 559; // 148 mm
      if (prefs.papier === 'a4') setZoom(Math.min(1, w / 1123));
      else setZoom(Math.min(1, w >= 2 * pagePx * 0.8 + 24 ? (w - 24) / (2 * pagePx) : w / pagePx));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [prefs.papier]);

  if (!d || !src || !k) return <div className="kz-screen" />;

  const total = (laid?.pages.length ?? 0) + (laid?.ablauf ? 1 : 0);
  const pageEls: JSX.Element[] = [];
  if (laid) {
    if (laid.ablauf) pageEls.push(<AblaufPage key="ab" d={d} k={k} teile={src.teile} total={total} next={laid.pages[0]?.blocks[0]} />);
    laid.pages.forEach((p, i) =>
      pageEls.push(
        <SheetPage key={i} d={d} page={p} nr={i + 1 + (laid.ablauf ? 1 : 0)} total={total} first={i === 0 && !laid.ablauf} teile={src.teile} fuss={k.fuss} />,
      ),
    );
  }
  const out =
    prefs.papier === 'a5'
      ? pageEls
      : twoUp(pageEls.length).map(([a, b], s) => (
          <div className="kz-sheet" key={`s${s}`}>
            {pageEls[a]}
            {b !== null ? pageEls[b] : <div className="kz-page" />}
          </div>
        ));

  return (
    <div className={`kz kz-screen${prefs.papier === 'a4' ? ' a4' : ''}${prefs.loch ? ' hole' : ''}`} style={{ ['--kz-size' as string]: `${prefs.size}pt` }} ref={host}>
      <div className="kz-bar">
        <button type="button" className="btn quiet" onClick={() => back(`/dienst/${id}`)}>
          <Icon name="back" /> Zurück
        </button>
        <h1>Kanzelblatt</h1>
        <button type="button" className="btn primary" disabled={!laid} onClick={() => window.print()}>
          <Icon name="print" /> Drucken
        </button>
      </div>
      <div className="kz-opts">
        <div className="kz-opts-in">
          <p className="lbl">Schrift</p>
          <Segmented
            label="Schriftgröße"
            options={[
              { value: '13', label: '13 pt' },
              { value: '15', label: '15 pt' },
              { value: '17', label: '17 pt' },
            ]}
            value={prefs.size}
            onChange={(size) => setPrefs({ ...prefs, size })}
          />
          <p className="lbl">Papier</p>
          <Segmented
            label="Papier"
            options={[
              { value: 'a5', label: 'A5 einzeln' },
              { value: 'a4', label: '2 auf A4 quer' },
            ]}
            value={prefs.papier}
            onChange={(papier) => setPrefs({ ...prefs, papier })}
          />
          <Switch on={prefs.loch} label="Lochrand fürs Ringbuch" hint="links 6 mm mehr Rand" onChange={(loch) => setPrefs({ ...prefs, loch })} />
          <Switch on={prefs.ablauf} label="Erste Seite mit Ablauf" hint="Kernaussage, Lieder, Absprachen, Gliederung" onChange={(ablauf) => setPrefs({ ...prefs, ablauf })} />
        </div>
      </div>
      <p className="kz-sum">
        {laid ? (
          <>
            <b>{total === 1 ? '1 Seite' : `${total} Seiten`} A5</b> · geschätzt {minutesFor(sermonWords(d.html))} Min.
            {prefs.papier === 'a4' && ` · ${Math.ceil(total / 2) === 1 ? '1 Blatt' : `${Math.ceil(total / 2)} Blätter`} A4 quer, je zwei Seiten nebeneinander: 1 und 2, 3 und 4 …`}
            {prefs.papier === 'a5' && ' · einseitig drucken, Druckfenster auf A5 und 100 % stellen.'}
          </>
        ) : (
          'Seiten werden gesetzt …'
        )}
      </p>
      <div className="kz-out" style={{ ['--kz-zoom' as string]: String(zoom) }}>
        {out}
      </div>
    </div>
  );
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function Holes() {
  return (
    <>
      <span className="kz-hole" style={{ top: '40mm' }} />
      <span className="kz-hole" style={{ top: '160mm' }} />
    </>
  );
}

function SheetPage({
  d,
  page,
  nr,
  total,
  first,
  teile,
  fuss,
}: {
  d: Dienst;
  page: KPage;
  nr: number;
  total: number;
  first: boolean;
  teile: KTeil[];
  fuss: string;
}) {
  const head = first ? [feast(d.date), d.date ? dayShort(d.date) : '', d.ort].filter(Boolean).join(' · ') : (teile[page.teil]?.label ?? '');
  const html = page.blocks.map(blockHtml).join('');
  return (
    <section className="kz-page" aria-label={`Seite ${nr} von ${total}`}>
      <Holes />
      <div className="kz-head">
        <span>{head}</span>
        <b>
          {nr}
          <small> / {total}</small>
        </b>
      </div>
      <div className="kz-body" dangerouslySetInnerHTML={{ __html: html }} />
      <div className="kz-foot">
        <span>{fuss}</span>
        <i>{page.kustos ? `→ ${page.kustos}` : ''}</i>
      </div>
    </section>
  );
}

function AblaufPage({
  d,
  k,
  teile,
  total,
  next,
}: {
  d: Dienst;
  k: { titel: string; unter: string; fuss: string };
  teile: KTeil[];
  total: number;
  next?: KBlock;
}) {
  const when = [feast(d.date), d.date ? dayShort(d.date) : '', d.time ? `${d.time} Uhr` : '', d.ort].filter(Boolean).join(' · ');
  return (
    <section className="kz-page" aria-label={`Seite 1 von ${total}: Ablauf`}>
      <Holes />
      <div className="kz-head">
        <span>Ablauf · {when}</span>
        <b>
          1<small> / {total}</small>
        </b>
      </div>
      <div className="kz-body">
        <div className="kz-title">
          <h1>{k.titel}</h1>
          <p>{k.unter}</p>
        </div>
        {d.kern?.trim() && (
          <div className="kz-ov">
            <div className="r">
              <span className="l">Kernaussage</span>
              <span className="v kz-kern">{d.kern.trim()}</span>
            </div>
          </div>
        )}
        {(d.lieder.trim() || d.absprache.trim()) && (
          <div className="kz-ov">
            {d.lieder.trim() && (
              <div className="r">
                <span className="l">Lieder</span>
                <span className="v">{d.lieder.trim()}</span>
              </div>
            )}
            {d.absprache.trim() && (
              <div className="r">
                <span className="l">Absprachen</span>
                <span className="v">{d.absprache.trim()}</span>
              </div>
            )}
          </div>
        )}
        {teile.length > 0 && (
          <div className="kz-ov">
            {teile.map((t, i) => (
              <div className="r" key={i}>
                <span className="l">{i === 0 ? 'Gliederung' : ''}</span>
                <span className="v">{t.label}</span>
              </div>
            ))}
            <div className="r">
              <span className="l" />
              <span className="v">Amen</span>
            </div>
          </div>
        )}
      </div>
      <div className="kz-foot">
        <span>{k.fuss}</span>
        <i>{next ? `→ ${kustosOf(next)}` : ''}</i>
      </div>
    </section>
  );
}

function kustosOf(b: KBlock): string {
  return toPages([[], [b]])[0].kustos;
}
