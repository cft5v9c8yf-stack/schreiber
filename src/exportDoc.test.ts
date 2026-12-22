import { describe, expect, it } from 'vitest';
import { allToPrintDoc, bookBasename, bookMarkdown, bookToPrintDoc, insightBasename, insightMarkdown, insightToPrintDoc } from './exportDoc';
import type { Ink } from './ink';
import type { Book, Insight } from './model';
import { renderPdf } from './pdfRender';
import { shortDate } from './printDoc';

const book: Book = { id: 'b', title: 'Nachfolge', author: 'Dietrich Bonhoeffer', status: 'reading', note: '', createdAt: '', updatedAt: '' };
const ink: Ink = {
  paper: 'karo',
  sheets: [
    {
      strokes: [
        { tool: 'marker', color: 'gelb', size: 5, pts: [20, 40, 0.5, 80, 41, 0.5] },
        { tool: 'pen', color: 'tinte', size: 0.6, pts: [20, 40, 0.5, 40, 45, 0.6, 60, 40, 0.7], pen: true },
      ],
    },
  ],
};
const insight = (p: Partial<Insight> = {}): Insight => ({
  id: '1',
  bookId: 'b',
  title: 'Billige Gnade',
  pinned: false,
  createdAt: '2026-12-16T10:00:00',
  updatedAt: '2026-12-16T10:00:00',
  html:
    '<blockquote data-page="29">Billige Gnade ist der <b>Todfeind</b>.</blockquote><h3>Was ich mitnehme</h3>' +
    '<p>Gnade <mark>kostet</mark>, <span class="bib">Röm 3,24</span>.</p><ol><li>eins</li><li>zwei</li></ol>',
  ...p,
});

describe('Export wie in Henoch', () => {
  it('names the files by day and title', () => {
    expect(shortDate('2026-12-16T10:00:00')).toBe('261216');
    expect(insightBasename(insight())).toBe('261216_Billige Gnade');
    expect(insightBasename(insight({ title: 'a/b: c?' }))).toBe('261216_a b c');
    expect(bookBasename(book, new Date('2026-12-20T10:00:00'))).toBe('261220_Nachfolge');
  });

  it('writes Markdown with a front matter block, the quote with its page and the handwriting as a picture', () => {
    const md = insightMarkdown(insight({ ink }), book);
    expect(md.startsWith('---\ntitle: "Billige Gnade"\ndate: 2026-12-16\nbuch: "Nachfolge"\nautor: "Dietrich Bonhoeffer"\nseiten: ["29"]\nbibelstellen:\n  - "Röm 3,24"\ntags: [schreiber, buch]\n---\n\n# Billige Gnade\n\n*Nachfolge, Dietrich Bonhoeffer · Mittwoch, 16. Dezember 2026*')).toBe(true);
    expect(md).toContain('> Billige Gnade ist der **Todfeind**. (S. 29)');
    expect(md).toContain('## Was ich mitnehme');
    expect(md).toContain('Gnade ==kostet==, Röm 3,24.');
    expect(md).toContain('1. eins\n2. zwei');
    expect(md).toMatch(/## Handschrift\n\n!\[Handschrift 1\]\(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+\)/);
  });

  it('writes a book oldest first', () => {
    const md = bookMarkdown(book, [insight({ id: '2', title: 'Zweite', createdAt: '2026-12-17T10:00:00' }), insight({ title: 'Erste' })]);
    expect(md.indexOf('## Erste')).toBeLessThan(md.indexOf('## Zweite'));
    expect(md).toContain('# Nachfolge\n\n*Dietrich Bonhoeffer · 2 Erkenntnisse*');
    expect(bookMarkdown(book, [insight()], { front: false }).startsWith('# Nachfolge')).toBe(true);
  });

  it('sets the page as in Henoch: book at the top, author and day, verses, quote with page, handwriting', () => {
    const doc = insightToPrintDoc(insight({ ink }), book);
    expect(doc.place).toBe('Nachfolge');
    expect(doc.subtitle).toBe('Dietrich Bonhoeffer · Mittwoch, 16. Dezember 2026');
    expect(doc.verses).toBe('Röm 3,24');
    expect(doc.comfort?.[0].ref).toBe('Jeremia\u00a036,4');
    expect(doc.blocks.map((b) => b.kind)).toEqual(['quote', 'heading', 'para', 'list', 'label', 'drawing']);
    expect(doc.blocks[0]).toMatchObject({ kind: 'quote', page: '29' });
    expect(doc.blocks[2]).toMatchObject({ runs: [{ text: 'Gnade ' }, { text: 'kostet', mark: true }, { text: ', ' }, { text: 'Röm 3,24', bold: true }, { text: '.' }] });
    const d = doc.blocks[5];
    expect(d.kind === 'drawing' && d.top).toBe(32);
    expect(d.kind === 'drawing' && d.paths.map((p) => (p.opacity === undefined ? 'pen' : 'marker'))).toEqual(['marker', 'pen']);
  });

  it('draws the PDF: one insight, a book, everything', async () => {
    for (const doc of [
      insightToPrintDoc(insight({ ink }), book),
      bookToPrintDoc(book, [insight(), insight({ id: '2', ink })]),
      allToPrintDoc([book, { ...book, id: 'x', title: 'Ohne' }], [insight({ ink })]),
    ]) {
      const bytes = await renderPdf(doc);
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    }
    expect(allToPrintDoc([book, { ...book, id: 'x', title: 'Ohne' }], [insight()]).subtitle?.startsWith('1 Buch · 1 Erkenntnis')).toBe(true);
  });
});
