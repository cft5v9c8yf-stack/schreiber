import { describe, expect, it } from 'vitest';
import {
  notizFacts,
  feast,
  insightPassages,
  moveInOrder,
  passages,
  passageUsed,
  sermonPlain,
  reihenfolge,
  monthGrid,
  outline,
  parsePlan,
  sanitizeSermon,
  sermonMarkdown,
  splitDienste,
  talkBlocks,
  type Dienst,
} from './prediger';

const now = new Date(2026, 11, 16, 9, 0);

function dienst(p: Partial<Dienst>): Dienst {
  return {
    id: Math.random().toString(36),
    art: 'predigt',
    date: '2026-12-20',
    time: '10:00',
    ort: '',
    text: '',
    titel: '',
    lieder: '',
    absprache: '',
    notizen: '',
    html: '',
    createdAt: '',
    updatedAt: '',
    ...p,
  };
}

describe('Kirchenjahr', () => {
  it('names the Sundays of Advent and the feasts', () => {
    expect(feast('2026-11-29')).toBe('1. Advent');
    expect(feast('2026-12-20')).toBe('4. Advent');
    expect(feast('2026-11-22')).toBe('Ewigkeitssonntag');
    expect(feast('2027-03-28')).toBe('Ostersonntag');
    expect(feast('2027-05-16')).toBe('Pfingstsonntag');
    expect(feast('2023-12-24')).toBe('Heiligabend');
    expect(feast('2023-12-17')).toBe('3. Advent');
    expect(feast('2026-12-16')).toBeNull();
  });

  it('lays out a month Monday first', () => {
    const g = monthGrid(2026, 11);
    expect(g[0][0]).toBe('2026-11-30');
    expect(g[g.length - 1][6]).toBe('2027-01-03');
  });
});

describe('Plan vom Papier', () => {
  const plan = `Predigtplan Januar – März 2027
03.01. 10:00 Bergen – Thomas
So, 10.01. 10.00 Uhr Hohenstein – Andreas
17.01.2027 10 Uhr Bergen Mt 5,1-12 – Andreas
Mi 17. Februar Bibelstunde Hohenstein – Andreas
24.01. 10:00 Hohenstein – Markus`;

  it('reads date, time, place, text and whose service it is', () => {
    const z = parsePlan(plan, 'Andreas', now);
    expect(z).toHaveLength(5);
    expect(z.filter((x) => x.mine)).toHaveLength(3);
    expect(z[1]).toMatchObject({ date: '2027-01-10', time: '10:00', ort: 'Hohenstein', mine: true, art: 'predigt' });
    expect(z[2]).toMatchObject({ date: '2027-01-17', time: '10:00', ort: 'Bergen', text: 'Mt 5,1–12' });
    expect(z[3]).toMatchObject({ date: '2027-02-17', time: '', art: 'bibelstunde', unsicher: 'Uhrzeit nicht erkannt' });
    expect(z[0].mine).toBe(false);
  });

  it('takes a day just past as this year, a day long past as next year', () => {
    expect(parsePlan('01.12. 10:00 X', '', now)[0].date).toBe('2026-12-01');
    expect(parsePlan('05.01. 10:00 X', '', now)[0].date).toBe('2027-01-05');
  });
});

describe('Manuskript', () => {
  const html =
    '<p>Es gibt Menschen, die gesehen werden.</p><h2>Gott sieht hinab</h2><p class="leit">Gott schaut dorthin, wo wir uns verstecken.</p>' +
    '<p>Er hat seine elende Magd angesehen <span class="bib">Lk 1,48</span>.</p><p class="kern">Gott füllt nur leere Hände.</p>' +
    '<h4>Anwendung</h4><ul><li>Wo bist du satt?</li></ul><h2>Schluss</h2><p>Amen.</p>';

  it('keeps the building blocks and nothing else', () => {
    expect(sanitizeSermon('<h2 style="x">A</h2><p class="kern" onclick="y">B</p><script>z</script><font>C</font>')).toBe(
      '<h2>A</h2><p class="kern">B</p><p>C</p>',
    );
  });

  it('outlines the parts with their words', () => {
    expect(outline(html).map((t) => t.titel)).toEqual(['Einstieg', 'Gott sieht hinab', 'Schluss']);
  });

  it('writes the markdown of „Predigt drucken“', () => {
    const md = sermonMarkdown(dienst({ html, text: 'Lukas 1,46–55', lieder: 'Tochter Zion' }));
    expect(md).toContain('[Überblick]\nPredigttext: Lukas 1,46–55\nGliederung: Gott sieht hinab<br>Schluss\nLied: Tochter Zion');
    expect(md).toContain('## Gott sieht hinab');
    expect(md).toContain('*Gott schaut dorthin, wo wir uns verstecken.*');
    expect(md).toContain('angesehen (Lk 1,48).');
    expect(md).toContain('> Gott füllt nur leere Hände.');
    expect(md).toContain('#### Anwendung\n\n- Wo bist du satt?');
  });

  it('splits the talk into blocks by part', () => {
    const t = talkBlocks(html);
    expect(t.teile).toEqual(['Einstieg', 'Gott sieht hinab', 'Schluss']);
    expect(t.blocks.find((b) => b.kind === 'kern')?.teil).toBe(1);
  });
});

describe('Dienste', () => {
  it('splits what is before you from what was held', () => {
    const a = dienst({ date: '2026-12-20' });
    const b = dienst({ date: '2026-12-16', time: '19:30' });
    const c = dienst({ date: '2026-12-13' });
    const { vor, gehalten } = splitDienste([a, b, c], now);
    expect(vor.map((d) => d.date)).toEqual(['2026-12-16', '2026-12-20']);
    expect(gehalten.map((d) => d.date)).toEqual(['2026-12-13']);
  });
});

describe('passages from books and the order of a series', () => {
  it('brings a quote from a book with its source, own words as they are', () => {
    const p = insightPassages('<blockquote data-page="34"><p>Billige Gnade</p></blockquote><p>Mein <b>Gedanke</b></p>', { title: 'Nachfolge', author: 'Bonhoeffer' });
    expect(p.map((x) => x.html)).toEqual(['<blockquote><p>Billige Gnade</p><p>— Bonhoeffer, Nachfolge, S. 34</p></blockquote>', '<p>Mein <b>Gedanke</b></p>']);
  });

  it('orders by hand first, then by day', () => {
    const a = dienst({ id: 'a', date: '2027-01-10' });
    const b = dienst({ id: 'b', date: '2027-01-24' });
    const c = dienst({ id: 'c', date: '' });
    expect(reihenfolge([c, b, a]).map((d) => d.id)).toEqual(['a', 'b', 'c']);
    expect(moveInOrder([a, b, c], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(reihenfolge([{ ...a, folge: 1 }, { ...b, folge: 0 }, c]).map((d) => d.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('passages of a list', () => {
  it('keep the points apart in the text and still see them in the sermon', () => {
    const [p] = passages('<ul><li>Freude trotz Fesseln</li><li>Kap. 2</li></ul>');
    expect(p.text).toBe('Freude trotz Fesseln Kap. 2');
    expect(passageUsed(p, sermonPlain('<p>Davor</p><ul><li>Freude trotz Fesseln</li><li>Kap. 2</li></ul>'))).toBe(true);
  });
});

describe('nextSunday', () => {
  it('is the coming Sunday, or today on a Sunday', async () => {
    const { nextSunday } = await import('./prediger');
    expect(nextSunday(new Date(2026, 11, 18))).toBe('2026-12-20'); // Friday
    expect(nextSunday(new Date(2026, 11, 20))).toBe('2026-12-20'); // Sunday
    expect(nextSunday(new Date(2026, 11, 27, 23, 30))).toBe('2026-12-27');
  });
});

describe('Notizen in Stichpunkten', () => {
  it('shows the headings, the Bible passages and how many quotes', () => {
    const f = notizFacts(
      '<p>Titel der Predigt: Endlich</p><h2>Endlich, weil sie uns erzieht</h2><ul><li>Erziehung, die das Schlechte ablegt<ul><li>die Gottlosigkeit</li></ul></li></ul><h2>Endlich, weil sie hoffen lässt</h2><p>Siehe <span class="bib">Jes 53,5</span> und <span class="bib">Jes 53,5</span>.</p><blockquote><p>Zitat</p></blockquote>',
    );
    expect(f.punkte).toEqual(['Endlich, weil sie uns erzieht', 'Endlich, weil sie hoffen lässt']);
    expect(f.stellen).toEqual(['Jes 53,5']);
    expect(f.zitate).toBe(1);
  });

  it('without headings: the first line of each paragraph and the list points without their sub-points', () => {
    const f = notizFacts('<p>Erster Satz. Zweiter Satz.</p><ul><li>Erziehung<ul><li>die Gottlosigkeit</li></ul></li><li>besonnen</li></ul>', 2);
    expect(f.punkte).toEqual(['Erster Satz.', 'Erziehung']);
    expect(f.mehr).toBe(1);
  });

  it('keeps lines inside a point apart', () => {
    const f = notizFacts('<ul><li>Erziehung, die das Schlechte ablegt<br>Erziehung, die das Gute hervorbringt</li><li><div>Hoffnung</div><div>auf Christus</div></li></ul>');
    expect(f.punkte).toEqual(['Erziehung, die das Schlechte ablegt Erziehung, die das Gute hervorbringt', 'Hoffnung auf Christus']);
  });
});
