/**
 * Das Kanzelblatt: die Predigt auf A5-Seiten für das Ringbuch.
 * Hier die Regeln, ohne Browser prüfbar: welche Blöcke es gibt, wo eine Seite enden darf,
 * was unten als Kustos steht, wo die Zeitmarken stehen, wie zwei A5 auf ein A4 kommen.
 * Gemessen wird im Browser (measure.ts); paginate bekommt Messung und Teilung hereingereicht.
 */
import { WORDS_PER_MINUTE, wordCount } from '../prediger';

export type KKind = 'title' | 'h2' | 'h3' | 'h4' | 'p' | 'quote' | 'fn' | 'kern' | 'amen' | 'list';

export interface KBlock {
  kind: KKind;
  html: string;
  /** Index of the part (Einstieg, then each Abschnitt) the block belongs to. */
  teil: number;
  /** Minutes from the start, on an Abschnitt: the time mark in the margin. */
  min?: number;
}

export interface KTeil {
  titel: string;
  /** "2 · Er hat Großes getan"; the Einstieg has no number. */
  label: string;
  min: number;
}

export interface KPage {
  blocks: KBlock[];
  /** The part this page is in (the part of its first block). */
  teil: number;
  /** The first words of the next page, at the foot. */
  kustos: string;
}

/** A heading is never alone at the foot of a page. */
export const keepWithNext = (k: KKind) => k === 'title' || k === 'h2' || k === 'h3' || k === 'h4';
/** Plain text and lists may be split between two pages; a Kernsatz, Leitsatz or heading not. */
export const splittable = (k: KKind) => k === 'p' || k === 'quote' || k === 'list';

/**
 * The sermon's HTML (as saved, see sanitizeSermon) as blocks for the pulpit sheet,
 * in the conventions of the print: Bibelstellen in brackets, Leitsatz, Kernsatz, a quotation
 * in quotation marks and marked by a line at the left (also a paragraph that is all in „…“), „Amen.“ at the end bold.
 */
export function kanzelBlocks(html: string): { blocks: KBlock[]; teile: KTeil[]; minutes: number } {
  const root = document.createElement('div');
  root.innerHTML = html;
  root.querySelectorAll('span.bib').forEach((s) => {
    const ref = document.createElement('span');
    ref.className = 'ref';
    ref.textContent = `(${(s.textContent ?? '').trim().replace(/^\(|\)$/g, '')})`;
    s.replaceWith(ref);
  });
  const blocks: KBlock[] = [];
  const teile: KTeil[] = [];
  let words = 0;
  let nr = 0;
  const minute = () => Math.round(words / WORDS_PER_MINUTE);
  for (const el of Array.from(root.children)) {
    const text = el.textContent?.trim() ?? '';
    if (!text) continue;
    const tag = el.tagName;
    if (tag === 'H2' || !teile.length) {
      if (tag === 'H2') {
        nr++;
        teile.push({ titel: text, label: `${nr} · ${text}`, min: minute() });
      } else teile.push({ titel: 'Einstieg', label: 'Einstieg', min: 0 });
    }
    const teil = teile.length - 1;
    let kind: KKind = 'p';
    let inner = el.innerHTML;
    if (tag === 'H2') {
      kind = 'h2';
      inner = teile[teil].label;
    } else if (tag === 'H3') kind = 'h3';
    else if (tag === 'H4') kind = 'h4';
    else if (tag === 'UL' || tag === 'OL') kind = 'list';
    else if (tag === 'BLOCKQUOTE') {
      kind = 'quote';
      const parts = Array.from(el.children).length ? Array.from(el.children).map((c) => c.innerHTML.trim()) : [inner.trim()];
      // A source line at the end („— Bonhoeffer, Nachfolge, S. 34“) stands after the quote marks.
      const quelle = parts.length > 1 && /^[—–-]\s/.test(parts[parts.length - 1]) ? parts.pop()! : '';
      inner = parts.join(' ');
      if (!/^[„"“»]/.test(text)) inner = `„${inner}“`;
      if (quelle) inner += ` ${quelle}`;
    } else if (el.classList.contains('leit')) kind = 'fn';
    else if (el.classList.contains('kern')) kind = 'kern';
    else if (tag === 'P' && /^[„»"]/.test(text) && /[“«"](\s*[—–-]\s.*)?$/.test(text)) kind = 'quote';
    const b: KBlock = { kind, html: kind === 'list' ? el.outerHTML : inner, teil };
    if (kind === 'h2') b.min = minute();
    blocks.push(b);
    words += wordCount(text);
  }
  const last = blocks[blocks.length - 1];
  if (last?.kind === 'p' && /^\s*Amen\.?\s*$/i.test(plain(last.html))) last.kind = 'amen';
  return { blocks, teile, minutes: minute() };
}

export interface PaginateOptions {
  /** Height of the text area of a page. */
  height: number;
  /** Height of one line of text: a split needs at least two lines on either page. */
  line: number;
  measure: (b: KBlock) => number;
  /** The largest first part of b that fits into the height, and the rest; null if none fits. */
  split: (b: KBlock, height: number) => [KBlock, KBlock] | null;
}

/**
 * Puts the blocks onto pages: a page ends only between blocks; text that does not fit is split
 * between sentences; a heading goes with what follows it; a Kernsatz or Leitsatz is never split.
 */
export function paginate(input: KBlock[], o: PaginateOptions): KBlock[][] {
  const queue = input.slice();
  const pages: KBlock[][] = [[]];
  let used = 0;
  const newPage = () => {
    pages.push([]);
    used = 0;
  };
  let guard = 0;
  while (queue.length && guard++ < 10000) {
    const b = queue[0];
    const page = pages[pages.length - 1];
    const h = o.measure(b);
    let need = h;
    // A heading needs the start of what follows on the same page: two lines, or all of it.
    for (let k = 1, prev = b; keepWithNext(prev.kind) && k < queue.length; k++) {
      const nx = queue[k];
      const nh = o.measure(nx);
      need += splittable(nx.kind) ? Math.min(nh, 2 * o.line) : nh;
      prev = nx;
    }
    if (used + need <= o.height) {
      page.push(queue.shift()!);
      used += h;
      continue;
    }
    const room = o.height - used;
    if (splittable(b.kind) && room >= 2 * o.line && used + h > o.height) {
      const parts = o.split(b, room);
      if (parts) {
        page.push(parts[0]);
        queue[0] = parts[1];
        newPage();
        continue;
      }
    }
    if (!page.length) {
      // Taller than a page on its own: split where it fits, else let it run over.
      const parts = h > o.height ? o.split(b, o.height) : null;
      if (parts) {
        page.push(parts[0]);
        queue[0] = parts[1];
      } else page.push(queue.shift()!);
      newPage();
      continue;
    }
    newPage();
  }
  if (!pages[pages.length - 1].length && pages.length > 1) pages.pop();
  return pages;
}

export function plain(html: string): string {
  const d = document.createElement('div');
  d.innerHTML = html;
  return (d.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The first words of a page, for the foot of the page before: a heading whole, text in four words. */
export function kustos(b: KBlock | undefined): string {
  if (!b) return '';
  const t = plain(b.html);
  if (b.kind === 'h2' || b.kind === 'h3' || b.kind === 'h4') return t.length > 34 ? `${t.slice(0, 32).trim()} …` : t;
  const w = t.split(' ');
  return w.length <= 4 ? t : `${w.slice(0, 4).join(' ')} …`;
}

export function toPages(pages: KBlock[][]): KPage[] {
  return pages.map((blocks, i) => ({
    blocks,
    teil: blocks[0]?.teil ?? 0,
    kustos: kustos(pages[i + 1]?.[0]),
  }));
}

/** Two A5 on A4 across, as they are read: sheet k carries the pages 2k + 1 and 2k + 2 side by side. */
export function twoUp(n: number): [number, number | null][] {
  return Array.from({ length: Math.ceil(n / 2) }, (_, k) => [2 * k, 2 * k + 1 < n ? 2 * k + 1 : null]);
}

/** Splits HTML text at a position given as a character offset into its text; keeps the markup whole on both sides. */
export function cutAt(el: Element, node: Node, offset: number): [string, string] {
  const r1 = document.createRange();
  r1.setStart(el, 0);
  r1.setEnd(node, offset);
  const a = el.cloneNode(false) as Element;
  a.appendChild(r1.cloneContents());
  const r2 = document.createRange();
  r2.setStart(node, offset);
  r2.setEnd(el, el.childNodes.length);
  const b = el.cloneNode(false) as Element;
  b.appendChild(r2.cloneContents());
  // The second part starts without the space.
  const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const v = t.textContent ?? '';
    t.textContent = v.replace(/^\s+/, '');
    if (t.textContent) break;
  }
  return [a.innerHTML.trim(), b.innerHTML.trim()];
}

/** Where a paragraph may be split: after the end of a sentence; if `words`, after any word. */
export function cutPoints(el: Element, words = false): { node: Node; offset: number }[] {
  const out: { node: Node; offset: number }[] = [];
  const re = words ? /\s+/g : /[.!?;:…»“"]\s+/g;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const v = t.textContent ?? '';
    re.lastIndex = 0;
    for (let m = re.exec(v); m; m = re.exec(v)) {
      const at = m.index + (words ? 0 : 1);
      if (at > 0 && at < v.length) out.push({ node: t, offset: at });
    }
  }
  return out;
}

/** The two parts of a block, split at a cut point; a list is split between its items. */
export function splitBlock(b: KBlock, at: number, words = false): [KBlock, KBlock] | null {
  const host = document.createElement('div');
  host.innerHTML = b.kind === 'list' ? b.html : `<p>${b.html}</p>`;
  const el = host.firstElementChild!;
  if (b.kind === 'list') {
    // Cut k: after the item k + 1.
    const items = Array.from(el.children);
    const n = at + 1;
    if (n < 1 || n >= items.length) return null;
    const a = el.cloneNode(false) as Element;
    const c = el.cloneNode(false) as Element;
    items.forEach((li, k) => (k < n ? a : c).appendChild(li.cloneNode(true)));
    if (el.tagName === 'OL') c.setAttribute('start', String(Number(el.getAttribute('start') ?? 1) + n));
    return [
      { ...b, html: a.outerHTML, min: b.min },
      { kind: b.kind, html: c.outerHTML, teil: b.teil },
    ];
  }
  const pts = cutPoints(el, words);
  const p = pts[at];
  if (!p) return null;
  const [x, y] = cutAt(el, p.node, p.offset);
  if (!x || !y) return null;
  return [
    { ...b, html: x },
    { kind: b.kind, html: y, teil: b.teil },
  ];
}

/** How many ways a block can be split (sentences, or words, or list items). */
export function cutCount(b: KBlock, words = false): number {
  const host = document.createElement('div');
  host.innerHTML = b.kind === 'list' ? b.html : `<p>${b.html}</p>`;
  const el = host.firstElementChild!;
  return b.kind === 'list' ? Math.max(0, el.children.length - 1) : cutPoints(el, words).length;
}
