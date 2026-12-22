/**
 * Export of insights, as in Henoch (src/domain/entryExport.ts): as Markdown for a notes system,
 * with a front matter block and the handwriting as a picture, and as a designed page in a PDF
 * file for Notizen. Files are named by the day and the title: "261216_Billige Gnade".
 * Nothing leaves the device unless you share it.
 */
import { A4, bounds, dotPath, inkIsEmpty, markerPath, paperPath, penPath, penWidth, type Ink, type InkSheet } from './ink';
import { bibleRefs, formatLong, MONTHS, type Book, type Insight } from './model';
import { COMFORT, safeName, shortDate, type Block, type PrintDoc, type Run, type SvgPath } from './printDoc';

/** Paper is white: the light colours, always. */
const PEN: Record<string, string> = { tinte: '#1d2330', blau: '#234a8a', gold: '#8a6a00', gruen: '#3f6a1f' };
const MARK: Record<string, [string, number]> = { gelb: ['#ffd200', 0.42], himmel: ['#0bc8ff', 0.3], lind: ['#9acd32', 0.4] };
const RULE = '#b8c6d3';

const longDate = (iso: string) => `${formatLong(new Date(iso))} ${new Date(iso).getFullYear()}`;
const isoDay = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** The heading of an insight: its title, else the first line, else the day. */
export function exportTitle(i: Insight, book?: Book): string {
  if (i.title.trim()) return i.title.trim();
  const first = parse(i.html).textContent?.trim().split('\n')[0]?.slice(0, 60);
  return first || (book ? `${book.title}, ${formatLong(new Date(i.createdAt))}` : longDate(i.createdAt));
}

/** "261216_Billige Gnade" */
export const insightBasename = (i: Insight, book?: Book) => `${shortDate(i.createdAt)}_${safeName(exportTitle(i, book)) || 'Erkenntnis'}`;
/** "261216_Nachfolge": a book on the day it is exported. */
export const bookBasename = (b: Book, now = new Date()) => `${shortDate(now.toISOString())}_${safeName(b.title) || 'Buch'}`;

function parse(html: string): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

/* ------------------------------------------------------------------ Handschrift */

/** The strokes of a sheet as paths for the PDF: the markers first, under the ink. */
function sheetPaths(sheet: InkSheet): SvgPath[] {
  const marks = sheet.strokes
    .filter((s) => s.tool === 'marker')
    .map((s) => {
      const [c, o] = MARK[s.color] ?? MARK.gelb;
      return { d: markerPath(s), stroke: c, width: s.size, opacity: o };
    });
  const pens = sheet.strokes.filter((s) => s.tool === 'pen').map((s) => ({ d: penPath(s), stroke: PEN[s.color] ?? PEN.tinte, width: penWidth(s) }));
  return [...marks, ...pens].filter((p) => p.d);
}

/** Each written sheet as a drawing: the whole width, only as high as the writing. */
function inkBlocks(ink: Ink | undefined): Block[] {
  if (inkIsEmpty(ink)) return [];
  const out: Block[] = [{ kind: 'label', text: 'Handschrift' }];
  for (const sheet of ink!.sheets) {
    const b = bounds(sheet, 8);
    if (!b) continue;
    out.push({ kind: 'drawing', width: A4.w, top: b.y, height: Math.max(b.h, 30), paths: sheetPaths(sheet) });
  }
  return out;
}

/** One sheet as a standalone SVG with its paper (for Markdown), at its size in mm. */
export function sheetSvg(ink: Ink, k: number): string {
  const sh = ink.sheets[k];
  const lines = paperPath(ink.paper);
  const paths = sheetPaths(sh)
    .map((p) =>
      p.opacity === undefined
        ? `<path d="${p.d}" fill="none" stroke="${p.stroke}" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="${p.d}" fill="none" stroke="${p.stroke}" stroke-opacity="${p.opacity}" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${A4.w}mm" height="${A4.h}mm" viewBox="0 0 ${A4.w} ${A4.h}">` +
    `<rect width="${A4.w}" height="${A4.h}" fill="#ffffff"/>` +
    (ink.paper === 'punkt' ? `<path d="${dotPath()}" stroke="#9fb0c0" stroke-width="0.6" stroke-linecap="round"/>` : '') +
    (lines ? `<path d="${lines}" fill="none" stroke="${RULE}" stroke-width="0.2"/>` : '') +
    paths +
    `</svg>`
  );
}

const base64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

/* ------------------------------------------------------------------ Text */

/** Bold, italic and Textmarker of a paragraph as runs; a line break stays a line break. */
function runsOf(el: Element): Run[] {
  const out: Run[] = [];
  const walk = (n: Node, f: Omit<Run, 'text'>) => {
    if (n.nodeType === Node.TEXT_NODE) {
      if (n.textContent) out.push({ text: n.textContent, ...f });
      return;
    }
    const e = n as Element;
    if (e.tagName === 'BR') return void out.push({ text: '\n', ...f });
    const g = {
      ...f,
      ...(e.tagName === 'B' || e.classList?.contains('bib') ? { bold: true } : {}),
      ...(e.tagName === 'I' ? { italic: true } : {}),
      ...(e.tagName === 'MARK' ? { mark: true } : {}),
    };
    e.childNodes.forEach((c) => walk(c, g));
  };
  el.childNodes.forEach((c) => walk(c, {}));
  return out;
}

/** The body of an insight as blocks for the page. */
function bodyBlocks(html: string): Block[] {
  const out: Block[] = [];
  for (const c of Array.from(parse(html).children)) {
    if (!c.textContent?.trim()) continue;
    switch (c.tagName) {
      case 'H3':
        out.push({ kind: 'heading', level: 2, text: c.textContent.trim(), runs: runsOf(c).map((r) => ({ ...r, bold: true })) });
        break;
      case 'BLOCKQUOTE':
        out.push({ kind: 'quote', runs: runsOf(c), page: c.getAttribute('data-page') || undefined });
        break;
      case 'UL':
      case 'OL':
        out.push({ kind: 'list', numbered: c.tagName === 'OL', items: Array.from(c.children).map((li) => ({ runs: runsOf(li) })) });
        break;
      default:
        out.push({ kind: 'para', runs: runsOf(c) });
    }
  }
  return out;
}

const blocksOf = (i: Insight): Block[] => [...bodyBlocks(i.html), ...inkBlocks(i.ink)];

/* ------------------------------------------------------------------ PDF */

/** One insight on the page of the app: the book at the top right, author and day under the title. */
export function insightToPrintDoc(i: Insight, book?: Book): PrintDoc {
  return {
    place: book?.title ?? 'Erkenntnis',
    title: exportTitle(i, book),
    subtitle: [book?.author, longDate(i.createdAt)].filter(Boolean).join(' · '),
    verses: bibleRefs(i.html).join(' · ') || undefined,
    blocks: blocksOf(i),
    comfort: COMFORT,
  };
}

const oldestFirst = (list: Insight[]) => [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
const count = (n: number) => `${n} ${n === 1 ? 'Erkenntnis' : 'Erkenntnisse'}`;
const stand = (now: Date) => `Stand ${now.getDate()}. ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;

function entries(list: Insight[], book?: Book): Block[] {
  return oldestFirst(list).flatMap((i): Block[] => [
    { kind: 'entry', title: exportTitle(i, book), date: longDate(i.createdAt), verses: bibleRefs(i.html).join(' · ') || undefined },
    ...blocksOf(i),
  ]);
}

/** All insights of a book in one document, oldest first, each with its title and day. */
export function bookToPrintDoc(book: Book, insights: Insight[], now = new Date()): PrintDoc {
  return {
    place: 'Erkenntnisse',
    title: book.title,
    subtitle: [book.author, count(insights.length), stand(now)].filter(Boolean).join(' · '),
    blocks: entries(insights, book),
    comfort: COMFORT,
  };
}

/** Everything: each book as a part with a rule, its insights under it. */
export function allToPrintDoc(books: Book[], insights: Insight[], now = new Date()): PrintDoc {
  const withInsights = books
    .map((b) => ({ b, list: insights.filter((i) => i.bookId === b.id) }))
    .filter((x) => x.list.length)
    .sort((x, y) => x.b.title.localeCompare(y.b.title, 'de'));
  return {
    place: 'Erkenntnisse',
    title: 'Erkenntnisse aus Büchern',
    subtitle: `${withInsights.length === 1 ? '1 Buch' : `${withInsights.length} Bücher`} · ${count(insights.length)} · ${stand(now)}`,
    blocks: withInsights.flatMap(({ b, list }): Block[] => {
      const head = b.author ? `${b.title} · ${b.author}` : b.title;
      return [{ kind: 'heading', level: 1, text: head, runs: [{ text: head, bold: true }] }, ...entries(list, b)];
    }),
    comfort: COMFORT,
  };
}

/* ------------------------------------------------------------------ Markdown */

const yaml = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

function inline(el: Element): string {
  return Array.from(el.childNodes)
    .map((n) => {
      if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? '';
      const e = n as Element;
      const inner = inline(e);
      switch (e.tagName) {
        case 'B':
          return `**${inner}**`;
        case 'I':
          return `*${inner}*`;
        case 'MARK':
          return `==${inner}==`;
        case 'BR':
          return '\n';
        default:
          return inner;
      }
    })
    .join('');
}

/** The body in Markdown; `h` is the heading level of its sections. */
function bodyLines(i: Insight, h: string): string[] {
  const out: string[] = [];
  for (const c of Array.from(parse(i.html).children)) {
    if (c.tagName === 'H3') out.push(`${h} ${inline(c).trim()}`, '');
    else if (c.tagName === 'BLOCKQUOTE') {
      const p = c.getAttribute('data-page');
      out.push(`> ${inline(c).trim()}${p ? ` (S. ${p})` : ''}`, '');
    } else if (c.tagName === 'UL' || c.tagName === 'OL') {
      Array.from(c.children).forEach((li, k) => out.push(`${c.tagName === 'OL' ? `${k + 1}.` : '-'} ${inline(li).trim()}`));
      out.push('');
    } else if (c.textContent?.trim()) out.push(inline(c).trim(), '');
  }
  if (!inkIsEmpty(i.ink)) {
    out.push(`${h} Handschrift`, '');
    i.ink!.sheets.forEach((s, k) => {
      if (s.strokes.length) out.push(`![Handschrift ${k + 1}](data:image/svg+xml;base64,${base64(sheetSvg(i.ink!, k))})`, '');
    });
  }
  return out;
}

const tidy = (lines: string[]) => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';

/** One insight as Markdown, with a front matter block for a notes system (Obsidian and the like). */
export function insightMarkdown(i: Insight, book?: Book): string {
  const refs = bibleRefs(i.html);
  const pages = Array.from(parse(i.html).querySelectorAll('blockquote'))
    .map((q) => q.getAttribute('data-page') ?? '')
    .filter(Boolean);
  return tidy([
    '---',
    `title: ${yaml(exportTitle(i, book))}`,
    `date: ${isoDay(i.createdAt)}`,
    ...(book ? [`buch: ${yaml(book.title)}`] : []),
    ...(book?.author ? [`autor: ${yaml(book.author)}`] : []),
    ...(pages.length ? [`seiten: [${pages.map(yaml).join(', ')}]`] : []),
    ...(refs.length ? ['bibelstellen:', ...refs.map((r) => `  - ${yaml(r)}`)] : []),
    'tags: [schreiber, buch]',
    '---',
    '',
    `# ${exportTitle(i, book)}`,
    '',
    `*${[book ? `${book.title}${book.author ? `, ${book.author}` : ''}` : '', longDate(i.createdAt)].filter(Boolean).join(' · ')}*`,
    '',
    ...bodyLines(i, '##'),
  ]);
}

/** All insights of a book as one Markdown file; `front` leaves out the front matter (the whole export). */
export function bookMarkdown(book: Book, insights: Insight[], { front = true, now = new Date() } = {}): string {
  const list = oldestFirst(insights);
  const out = front
    ? ['---', `title: ${yaml(book.title)}`, `date: ${isoDay(now.toISOString())}`, ...(book.author ? [`autor: ${yaml(book.author)}`] : []), `erkenntnisse: ${list.length}`, 'tags: [schreiber, buch]', '---', '']
    : [];
  out.push(`# ${book.title}`, '', `*${[book.author, count(list.length)].filter(Boolean).join(' · ')}*`, '');
  for (const i of list) out.push(`## ${exportTitle(i, book)}`, '', `*${longDate(i.createdAt)}*`, '', ...bodyLines(i, '###'));
  return tidy(out);
}
