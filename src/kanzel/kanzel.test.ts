import { describe, expect, it } from 'vitest';
import { cutCount, kanzelBlocks, kustos, paginate, plain, splitBlock, toPages, twoUp, type KBlock } from './kanzel';

const words = (n: number, w = 'Wort') => Array.from({ length: n }, (_, i) => `${w}${i}${i % 5 === 4 ? '.' : ''}`).join(' ');

/** A page of 10 lines, a line of 5 words; headings one line. */
const fake = {
  height: 100,
  line: 10,
  measure: (b: KBlock) => (b.kind.startsWith('h') ? 10 : Math.ceil(plain(b.html).split(' ').length / 5) * 10),
  split(b: KBlock, room: number): [KBlock, KBlock] | null {
    let best: [KBlock, KBlock] | null = null;
    for (let i = 0; i < cutCount(b); i++) {
      const parts = splitBlock(b, i);
      if (parts && this.measure(parts[0]) <= room) best = parts;
    }
    return best;
  },
};

describe('Kanzelblatt', () => {
  it('reads the sermon in the conventions of the print', () => {
    const { blocks, teile, minutes } = kanzelBlocks(
      `<p>Anfang <span class="bib">Lk 1,48</span>.</p><p class="leit">Leit</p><h2>Er hat angesehen</h2><p class="kern">Kern</p><blockquote><p>Glaube ist Zuversicht.</p></blockquote><h2>Er hat gedacht</h2><p>${words(240)}</p><p>Amen.</p>`,
    );
    expect(blocks.map((b) => b.kind)).toEqual(['p', 'fn', 'h2', 'kern', 'quote', 'h2', 'p', 'amen']);
    expect(blocks[0].html).toContain('<span class="ref">(Lk 1,48)</span>');
    expect(blocks[4].html).toBe('„Glaube ist Zuversicht.“');
    expect(teile.map((t) => t.label)).toEqual(['Einstieg', '1 · Er hat angesehen', '2 · Er hat gedacht']);
    expect(blocks[2].html).toBe('1 · Er hat angesehen');
    expect(blocks[5].min).toBe(0);
    expect(minutes).toBe(2);
  });

  it('splits text between sentences and keeps the markup on both sides', () => {
    const b: KBlock = { kind: 'p', html: '<b>Eins. Zwei</b> drei. Vier.', teil: 0 };
    expect(cutCount(b)).toBe(2);
    const [a, c] = splitBlock(b, 0)!;
    expect(a.html).toBe('<b>Eins.</b>');
    expect(c.html).toBe('<b>Zwei</b> drei. Vier.');
    const list: KBlock = { kind: 'list', html: '<ol><li>a</li><li>b</li><li>c</li></ol>', teil: 0 };
    const [l1, l2] = splitBlock(list, 1)!;
    expect(l1.html).toBe('<ol><li>a</li><li>b</li></ol>');
    expect(l2.html).toBe('<ol start="3"><li>c</li></ol>');
  });

  it('breaks pages only where it may: a heading never alone at the foot, a Kernsatz whole', () => {
    const b = (kind: KBlock['kind'], n: number): KBlock => ({ kind, html: kind.startsWith('h') ? 'Teil' : words(n), teil: 0 });
    // 8 lines of text, then a heading: it does not fit with two lines after it, so it goes over.
    let pages = paginate([b('p', 40), b('h2', 0), b('p', 20)], fake);
    expect(pages.map((p) => p.map((x) => x.kind))).toEqual([['p'], ['h2', 'p']]);
    // 7 lines, then a Kernsatz of 4 lines: whole on the next page.
    pages = paginate([b('p', 35), b('kern', 20)], fake);
    expect(pages.map((p) => p.length)).toEqual([1, 1]);
    // 6 lines, then 10 lines of text: 4 lines fill the page, 6 go on.
    pages = paginate([b('p', 30), b('p', 50)], fake);
    expect(pages.map((p) => p.map((x) => fake.measure(x)))).toEqual([[60, 40], [60]]);
  });

  it('puts the first words of the next page at the foot', () => {
    const pages = toPages([
      [{ kind: 'p', html: 'a', teil: 0 }],
      [{ kind: 'p', html: 'Luther hat das so gesagt', teil: 1 }],
      [{ kind: 'h2', html: '2 · Er hat gedacht', teil: 2 }],
    ]);
    expect(pages.map((p) => p.kustos)).toEqual(['Luther hat das so …', '2 · Er hat gedacht', '']);
    expect(kustos({ kind: 'p', html: 'Kurz und gut', teil: 0 })).toBe('Kurz und gut');
  });

  it('lays two A5 on A4 side by side in reading order', () => {
    expect(twoUp(15)[0]).toEqual([0, 1]);
    expect(twoUp(15)[7]).toEqual([14, null]);
    expect(twoUp(4)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
});

describe('a quote from a book on the pulpit sheet', () => {
  it('sets the source after the quote marks', () => {
    const { blocks } = kanzelBlocks('<blockquote><p>Billige Gnade</p><p>— Bonhoeffer, Nachfolge, S. 34</p></blockquote>');
    expect(blocks[0].html).toBe('„Billige Gnade“ — Bonhoeffer, Nachfolge, S. 34');
    expect(blocks[0].kind).toBe('quote');
  });

  it('marks a paragraph that is all in quotation marks as a quote, not one that only begins so', () => {
    const { blocks } = kanzelBlocks('<p>„Darum will ich ihn züchtigen und loslassen.“</p><p>„Gnade“ heißt hier: geschenkt.</p>');
    expect(blocks.map((b) => b.kind)).toEqual(['quote', 'p']);
  });
});
