// Masken-Prüfung: öffnet jede Maske des Predigers auf den Größen von iPhone und iPad und misst nach,
// ob etwas aus dem Bild ragt, verdeckt ist, schrumpft oder schief sitzt. Braucht `npm run build:test`
// vorher (dist-single/schreiber.html mit den Musterdaten).
//
//   npm run masken            prüft, Bilder nach masken/ (nicht im Repo)
//   npm run masken -- --kurz  fünf Größen (so prüft es auch GitHub vor dem Veröffentlichen)
//   npm run masken -- --bilder  dazu von jeder Maske ein Bild
//   npm run masken -- --nur=iphone-quer  nur eine Größe
//
// Was es prüft, ist aus Fehlern gelernt: das Notizblatt, das in seiner Spalte auf die Breite des
// Platzhalters schrumpfte; die Werkzeugleiste, die als schmaler Streifen mitten im Bild schwebte;
// die Predigt, die zwischen zwei Seitenspalten nur noch 300 px breit war.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'dist-single/schreiber.html'));
const out = path.join(root, 'masken');
mkdirSync(out, { recursive: true });
const kurz = process.argv.includes('--kurz');

const GERAETE = [
  ['iphone-se', 375, 667],
  ['iphone', 390, 844],
  ['iphone-quer', 844, 390],
  ['ipad-mini-hoch', 744, 1133],
  ['ipad-hoch', 820, 1180],
  ['ipad-quer-klein', 1000, 750],
  ['ipad-quer', 1080, 810],
  ['ipad-air-quer', 1180, 820],
  ['ipad-pro-quer', 1366, 1024],
  // with the keyboard open the window gets low (fourth number: the height of the device)
  ['ipad-tastatur', 1376, 449, 1032],
  ['ipad-klein-tastatur', 1080, 340, 810],
  ['ipad-hoch-tastatur', 820, 700, 1180],
].filter(([n]) => !process.argv.some((a) => a.startsWith('--nur=')) || process.argv.includes(`--nur=${n}`))
  .filter(([n]) => !kurz || ['iphone-se', 'iphone', 'ipad-hoch', 'ipad-quer-klein', 'ipad-air-quer', 'ipad-tastatur'].includes(n));

const btn = (name) => async (p) => p.getByRole('button', { name, exact: true }).first().click();
const tippen = async (p) => {
  await p.locator('.ed-body').click({ position: { x: 30, y: 10 } });
  await p.waitForTimeout(250);
};
// at the end of a long text, writing on: the line stays above the tools
const amEnde = async (p) => {
  await p.locator('.ed-body').click({ position: { x: 30, y: 10 } });
  await p.evaluate(() => {
    const b = document.querySelector('.ed-body');
    const r = document.createRange();
    r.selectNodeContents(b);
    r.collapse(false);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  });
  await p.keyboard.press('Enter');
  await p.keyboard.type('Noch ein Gedanke am Ende', { delay: 5 });
  await p.waitForTimeout(500);
};
const daneben = (label) => async (p) => {
  if (await p.locator('.sermon-notes').count()) return false; // breit: steht schon daneben
  await btn(label)(p);
};

/** Each mask, and what to do there before measuring (a sheet open, the editor in use). */
const MASKEN = [
  ['heute', '/'],
  ['dienste', '/dienste'],
  ['dienst-neu', '/dienste', btn('Dienst eintragen')],
  ['dienst', '/dienst/m-magnificat'],
  ['dienst-gehalten', '/dienst/m-advent1'],
  ['dienst-andacht', '/dienst/m-heiligabend'],
  ['dienst-menue', '/dienst/m-magnificat', btn('Mehr')],
  ['dienst-teilen', '/dienst/m-magnificat', btn('Teilen')],
  ['dienst-gehalten-eintragen', '/dienst/m-magnificat', async (p) => (await btn('Mehr')(p), await btn('Als gehalten eintragen')(p))],
  ['dienst-uebernehmen', '/dienst/m-heiligabend', async (p) => (await btn('Mehr')(p), await btn('Predigt von früher übernehmen')(p))],
  ['dienst-bearbeiten', '/dienst/m-magnificat', async (p) => (await btn('Mehr')(p), await btn('Bearbeiten')(p))],
  ['reihe', '/reihe/m-reihe-phil'],
  ['notizen', '/notizen/m-magnificat'],
  ['notizen-leer', '/notizen/m-advent1'],
  ['notizen-tippen', '/notizen/m-advent1', tippen],
  ['notizen-daneben', '/notizen/m-magnificat', daneben('Daneben')],
  ['notizen-gross', '/notizen/m-magnificat', async (p) => {
    if (!(await p.getByRole('button', { name: 'Schreibfeld vergrößern' }).count())) return false;
    await btn('Schreibfeld vergrößern')(p);
  }],
  ['predigt-gross', '/predigt/m-magnificat', async (p) => {
    if (!(await p.getByRole('button', { name: 'Schreibfeld vergrößern' }).count())) return false;
    await btn('Schreibfeld vergrößern')(p);
  }],
  ['notizen-stift', '/notizen/m-magnificat', btn('Handschrift')],
  ['notizbuch-stift', '/notizen/buch', btn('Handschrift')],
  ['notizbuch', '/notizen/buch'],
  ['notizbuch-am-ende', '/notizen/buch', amEnde],
  ['predigt-am-ende', '/predigt/m-magnificat', amEnde],
  ['schreiben-am-ende', '/schreiben?id=m-i1', amEnde],
  ['notizen-reihe', '/notizen/reihe/m-reihe-phil'],
  ['predigt', '/predigt/m-magnificat'],
  ['predigt-leer', '/predigt/m-phil4'],
  ['predigt-tippen', '/predigt/m-magnificat', tippen],
  ['predigt-textstil', '/predigt/m-magnificat', async (p) => (await tippen(p), await btn('Textstil')(p))],
  ['predigt-notizen', '/predigt/m-magnificat', daneben('Notizen')],
  ['vortrag', '/vortrag/m-magnificat'],
  ['vortrag-probe', '/vortrag/m-magnificat', async (p) => p.locator('.vt-go button').first().click()],
  ['vortrag-predigen', '/vortrag/m-magnificat', async (p) => p.locator('.vt-go button.primary').click()],
  ['kanzelblatt', '/kanzel/m-magnificat'],
  ['druck', '/druck/m-magnificat'],
  ['buch', '/buch/m-nachfolge'],
  ['erkenntnis', '/e/m-i1'],
  ['schreiben', '/schreiben?id=m-i1'],
  ['schreiben-tippen', '/schreiben?id=m-i1', tippen],
  ['buecher', '/buecher'],
  ['merkliste', '/merkliste'],
  ['erkenntnisse', '/erkenntnisse'],
  ['mehr', '/mehr'],
];

/** Runs in the page: what is wrong with the layout as it stands. */
function messen() {
  const W = innerWidth;
  const H = innerHeight;
  const fehler = [];
  const wo = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 3; e = e.parentElement) {
      const c = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
      parts.unshift(e.tagName.toLowerCase() + c);
    }
    const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    return parts.join(' > ') + (t ? ` „${t}“` : '');
  };
  const sichtbar = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // Inside a box that scrolls or clips on purpose (a scrolling row, a sheet)?
  const geklippt = (el) => {
    const r = el.getBoundingClientRect();
    for (let e = el.parentElement; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
        const q = e.getBoundingClientRect();
        if (r.left < q.left - 1 || r.right > q.right + 1) return true;
      }
    }
    return false;
  };

  // 1. Nothing scrolls sideways.
  const sw = document.scrollingElement.scrollWidth;
  if (sw > W + 1) fehler.push(`Seite ist ${sw - W} px breiter als der Bildschirm`);

  const alle = [...document.querySelectorAll('body *')].filter(sichtbar);

  // 2. Nothing you can tap or read sticks out of the screen.
  for (const el of alle) {
    if (!el.matches('button, a, input, textarea, select, [contenteditable], h1, h2, h3, p, li, label')) continue;
    const r = el.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && !geklippt(el)) fehler.push(`ragt seitlich aus dem Bild (${Math.round(r.left)}–${Math.round(r.right)}): ${wo(el)}`);
  }

  // 3. A child of a grid fills its column (auto margins or a fit width shrink it, as the
  //    notes sheet did).
  for (const g of alle) {
    const s = getComputedStyle(g);
    if (s.display !== 'grid' && s.display !== 'inline-grid') continue;
    // moving or scaled (a bar that slides in): the columns are not where the boxes are
    let bewegt = false;
    for (let e = g; e; e = e.parentElement) if (getComputedStyle(e).transform !== 'none') bewegt = true;
    if (bewegt) continue;
    const tracks = s.gridTemplateColumns.split(' ').map(parseFloat);
    if (tracks.length < 2 || tracks.some(isNaN)) continue;
    const gap = parseFloat(s.columnGap) || 0;
    const gr = g.getBoundingClientRect();
    const left = gr.left + parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth);
    const inner = gr.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
    const total = tracks.reduce((a, b) => a + b, 0) + gap * (tracks.length - 1);
    const jc = s.justifyContent;
    let x = left + (jc.includes('center') ? (inner - total) / 2 : jc.includes('end') ? inner - total : 0);
    const starts = tracks.map((t) => {
      const a = x;
      x += t + gap;
      return [a, a + t];
    });
    for (const c of g.children) {
      if (!sichtbar(c)) continue;
      const cs = getComputedStyle(c);
      if (cs.position === 'absolute' || cs.position === 'fixed') continue;
      if (!['auto', 'normal', 'stretch'].includes(cs.justifySelf)) continue;
      if (!['auto', 'normal', 'stretch'].includes(s.justifyItems.replace('legacy', '').trim() || 'normal')) continue;
      if (cs.maxWidth !== 'none' && parseFloat(cs.maxWidth) < 2000) {
        // a max width that bites is meant
        const cr0 = c.getBoundingClientRect();
        if (Math.abs(cr0.width - parseFloat(cs.maxWidth)) < 2) continue;
      }
      const cr = c.getBoundingClientRect();
      // the column it starts in: the one whose start is nearest
      let i = 0;
      starts.forEach(([a], k) => Math.abs(a - cr.left) < Math.abs(starts[i][0] - cr.left) && (i = k));
      if (Math.abs(starts[i][0] - cr.left) > starts[i][1] - starts[i][0]) continue;
      // the columns it spans
      let j = i;
      while (j + 1 < starts.length && cr.right > starts[j][1] + gap / 2 + 2) j++;
      const want = starts[j][1] - starts[i][0];
      if (cr.width < want - 4 && want > 120) fehler.push(`füllt seine Spalte nicht (${Math.round(cr.width)} von ${Math.round(want)} px): ${wo(c)}`);
    }
  }

  // 4. The tools: above the keyboard they span the screen; at the top (iPad) a pill in the middle, whole on the screen.
  for (const t of document.querySelectorAll('.ed-tools')) {
    if (!sichtbar(t)) continue;
    const r = t.getBoundingClientRect();
    if (t.classList.contains('oben')) {
      const bar = t.querySelector('.tbar').getBoundingClientRect();
      if (bar.left < 0 || bar.right > W) fehler.push(`Werkzeugleiste oben ragt über den Rand (${Math.round(bar.left)}–${Math.round(bar.right)} von ${W})`);
      else if (Math.abs(bar.left + bar.right - W) > 4) fehler.push(`Werkzeugleiste oben steht nicht in der Mitte (${Math.round(bar.left)}–${Math.round(bar.right)} von ${W})`);
      if (t.querySelector('.tbar').scrollWidth > bar.width + 1) fehler.push('Werkzeugleiste oben abgeschnitten');
    } else if (W >= 700 && (r.left > 1 || r.right < W - 1)) fehler.push(`Werkzeugleiste geht nicht über die ganze Breite (${Math.round(r.left)}–${Math.round(r.right)} von ${W})`);
  }

  // 4a. On the iPad the tools stand in the bar at the top, with the keyboard open too, and on one line with ✕ and ✓.
  if (W >= 700 && Math.min(screen.width, screen.height) >= 600) {
    if ([...document.querySelectorAll('.ed-tools:not(.oben)')].some(sichtbar)) fehler.push('Werkzeugleiste steht auf dem iPad über der Tastatur statt oben');
    const leiste = document.querySelector('.ed-tools.oben .tbar');
    const ok = document.querySelector('.ed-ok');
    if (leiste && ok) {
      const a = leiste.getBoundingClientRect();
      const b = ok.getBoundingClientRect();
      if (Math.abs(a.top + a.bottom - b.top - b.bottom) > 4) fehler.push('Werkzeugleiste steht nicht in der Kopfzeile');
      const l = document.querySelector('.ed-left').getBoundingClientRect();
      if (a.left < l.right || a.right > b.left) fehler.push('Werkzeugleiste stößt an die Symbole daneben');
    }
  }

  // 4b. A card covers the swipe actions behind it entirely.
  for (const k of document.querySelectorAll('.sw')) {
    const f = k.querySelector('.sw-front');
    if (!f || !sichtbar(k)) continue;
    const a = k.getBoundingClientRect();
    const b = f.getBoundingClientRect();
    if (a.width - b.width > 1.5 || a.height - b.height > 1.5) fehler.push(`Hinter der Karte schaut der Wischgrund hervor (${Math.round(b.width)}×${Math.round(b.height)} in ${Math.round(a.width)}×${Math.round(a.height)})`);
  }

  // 5. The page you write on has room.
  for (const b of document.querySelectorAll('.ed-body')) {
    if (!sichtbar(b)) continue;
    const w = b.getBoundingClientRect().width;
    const min = Math.min(420, W - 80);
    if (w < min) fehler.push(`Schreibfläche nur ${Math.round(w)} px breit (mindestens ${min})`);
  }

  // 5b. The line you write in is not under the tools or the bar at the top.
  const sel = getSelection();
  const ed = document.activeElement;
  if (sel && sel.rangeCount && ed && ed.isContentEditable && ed.contains(sel.focusNode)) {
    const rg = sel.getRangeAt(0).cloneRange();
    rg.collapse(false);
    let cr = rg.getClientRects()[0];
    if (!cr || !cr.height) cr = (sel.focusNode.nodeType === 1 ? sel.focusNode : sel.focusNode.parentElement).getBoundingClientRect();
    const tools = document.querySelector('.ed-tools:not(.oben)');
    const unten = tools ? tools.getBoundingClientRect().top : H;
    const oben = document.querySelector('.ed-top')?.getBoundingClientRect().bottom ?? 0;
    if (unten - oben < cr.height + 8) {
      // no room for a line at all: nothing to keep in view
    } else if (cr.bottom > unten + 1) fehler.push(`Schreibzeile unter der Werkzeugleiste (${Math.round(cr.bottom)} > ${Math.round(unten)})`);
    else if (cr.top < oben - 1) fehler.push(`Schreibzeile unter der Leiste oben (${Math.round(cr.top)} < ${Math.round(oben)})`);
  }

  // 5c. The panes beside the text stay under the bar at the top when the page is scrolled.
  const kopf = document.querySelector('.ed-top');
  const seiten = [...document.querySelectorAll('.sermon-notes, .sermon-outline')].filter(sichtbar);
  // (the style panel opened at the top lies over the page like a menu while it is open)
  if (kopf && seiten.length && !document.querySelector('.ed-tools.oben .panel')) {
    const y = scrollY;
    scrollTo(0, 800);
    const kb = kopf.getBoundingClientRect().bottom;
    for (const e of seiten) {
      const t = e.getBoundingClientRect().top;
      if (t < kb - 1) fehler.push(`Spalte rutscht unter die Leiste oben (${Math.round(t)} < ${Math.round(kb)}): ${wo(e)}`);
    }
    scrollTo(0, y);
  }

  // 5d. The solas close the page above the home bar, not on it.
  const solas = document.querySelector('.solas');
  if (solas && sichtbar(solas)) {
    const y = scrollY;
    scrollTo(0, document.scrollingElement.scrollHeight);
    const sb = solas.getBoundingClientRect().bottom;
    if (sb > H - 34) fehler.push(`Solas zu weit unten (${Math.round(H - sb)} px über dem Rand, mindestens 34)`);
    scrollTo(0, y);
  }

  // 6. What you tap is not covered by something that is not a bar or a sheet over it.
  for (const el of alle) {
    if (!el.matches('button, a[href], input, textarea, select')) continue;
    if (el.closest('[inert], [aria-hidden="true"]')) continue;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx < 0 || cx > W || cy < 0 || cy > H) continue;
    if (geklippt(el)) continue;
    const top = document.elementFromPoint(cx, cy);
    if (!top || el.contains(top) || top.contains(el) || top.closest('label')?.contains(el)) continue;
    // under a fixed or sticky bar, or under a sheet, a scrim: that is how it is meant
    let ueber = false;
    for (let e = top; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position;
      if (p === 'fixed' || p === 'sticky' || e.matches('dialog, [role=dialog], .sheet, .scrim, .backdrop')) {
        ueber = true;
        break;
      }
    }
    // and the covered thing is not itself in a sheet that should be on top
    if (!ueber) fehler.push(`verdeckt von ${wo(top)}: ${wo(el)}`);
  }

  // 7. Text that is cut off without „…“.
  for (const el of alle) {
    if (!el.matches('button, h1, h2, h3, p, span, label, a')) continue;
    const s = getComputedStyle(el);
    if (s.overflowX === 'visible' || s.textOverflow === 'ellipsis') continue;
    if (s.overflowX === 'auto' || s.overflowX === 'scroll') continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) fehler.push(`Text abgeschnitten (${el.scrollWidth} statt ${el.clientWidth} px): ${wo(el)}`);
  }

  return [...new Set(fehler)];
}

const server = createServer((_q, r) => {
  r.setHeader('content-type', 'text/html; charset=utf-8');
  r.end(html);
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const bericht = {};
let n = 0;
for (const [geraet, w, h, hoch] of GERAETE) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: hoch ?? h }, hasTouch: w < 1400, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  // the first load writes the sample data, the second shows it
  await p.goto(url);
  await p.waitForFunction(() => localStorage.getItem('hl:muster') !== null, null, { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(800);
  for (const [name, route, tun] of MASKEN) {
    // the keyboard is only open where you write
    if (hoch && !/tippen|am-ende|^erkenntnisse$/.test(name)) continue;
    errs.length = 0;
    await p.goto(url + '#' + route);
    // each mask from the same start: the field not made large
    await p.evaluate(() => ['hl:ed-gross', 'hl:notizen-hand'].forEach((k) => localStorage.removeItem(k)));
    await p.reload();
    await p.waitForLoadState('networkidle');
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    let liste = [];
    try {
      if (tun) {
        if ((await tun(p)) === false) continue; // this state does not exist on this screen
        await p.waitForTimeout(400);
      }
      liste = await p.evaluate(messen);
    } catch (e) {
      liste = [`ließ sich nicht öffnen: ${String(e.message).split('\n')[0]}`];
    }
    liste.push(...errs.map((e) => `Fehler im Programm: ${e}`));
    n++;
    if (liste.length) {
      bericht[`${geraet} · ${name}`] = liste;
      await p.screenshot({ path: path.join(out, `${geraet}--${name}.png`) });
    } else if (process.argv.includes('--bilder')) await p.screenshot({ path: path.join(out, `${geraet}--${name}.png`) });
  }
  await ctx.close();
}
await browser.close();
server.close();

writeFileSync(path.join(out, 'bericht.json'), JSON.stringify(bericht, null, 2));
const k = Object.keys(bericht);
console.log(`${n} Masken auf ${GERAETE.length} Größen geprüft, ${k.length} mit Befund.`);
for (const key of k) {
  console.log(`\n${key}`);
  for (const f of bericht[key]) console.log(`  – ${f}`);
}
process.exit(k.length ? 1 : 0);
