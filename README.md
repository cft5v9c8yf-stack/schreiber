# Schreiber

Eine eigene App für Erkenntnisse aus Büchern, im Design von Henoch. Haushalter, Streiter, Schreiber: Eigenschaften eines Henochs (bis 16.12.2026 hieß die App „Baruch“, nach dem Schreiber Jeremias, Jer 36,4). Konzept: `docs/KONZEPT.md`, Entwürfe: `docs/entwurf/`.

Gleiche Technik wie Henoch: React 18, Vite, TypeScript, Dexie (IndexedDB), Vitest, vite-plugin-pwa. Farben, Leiste und
Umschalter kommen 1:1 aus Henoch (`src/styles/tokens.css` und `base.css` sind Kopien, die Leiste hat fünf Plätze, Heute in der Mitte).

```bash
npm install
npm test
npm run build        # die App in dist/: installierbar, läuft ohne Internet (Service Worker wie in Henoch)
npm run build:test   # eine Datei dist-single/schreiber.html mit Schriften, zum Testen als Claude-Artefakt
```

- Adresse: https://schreiber.henoch.app/ (GitHub Pages, gebaut von `main`, `.github/workflows/pages.yml`; bei IONOS CNAME `schreiber` → `cft5v9c8yf-stack.github.io`). Bis 19.12.2026 lag die App unter `cft5v9c8yf-stack.github.io/schreiber/`, bis 16.12.2026 unter `…/baruch/`. Die alte Adresse leitet weiter, aber die Einträge hängen an der Adresse: Sie ziehen nur über eine Sicherung mit.
- Vorschau wie in Henoch: der Zweig `vorschau` erscheint unter https://schreiber.henoch.app/vorschau/, mit eigenem Namen, eigener Datenbank und eigenen Einstellungen (`PREVIEW=1`).
- **iPhone und iPad** (seit 12.12.2026): `docs/geraete/index.html` ist ein Rahmen (iPhone SE, 17, Air, 17 Pro Max, dazu iPad mini, iPad und iPad Pro 13″) mit nachgebildeter Tastatur, hell oder dunkel; die App läuft darin als `app.html` und bekommt ihr Erscheinungsbild über `data-theme` am `<html>`. Andreas will beim Weiterarbeiten die App darin sehen. Darum nach jeder sichtbaren Änderung `npm run build:test` und den Rahmen neu veröffentlichen: Artefakt https://claude.ai/artifact/EbFZ5mdcEzgWqjZ2NWzY7w (Slug `6e0f0f38-4315-4b7e-91bf-0ad5d3ec2906`), mit `docs/geraete/index.html` als `index.html` und `dist-single/schreiber.html` als `app.html`. In einer neuen Sitzung vorher die Version mit `get_artifact` lesen.
- **Mit dem Stift schreiben** (seit 16.12.2026): Das Stift-Symbol oben rechts auf der Schreibseite öffnet ein eigenes Fenster über der ganzen Seite: oben Titel, „Fertig“ und die Werkzeuge, darunter das Blatt über den ganzen Bildschirm, von Rand zu Rand, ohne Tisch dahinter (A4-Blätter, Papier wählbar: Leer, Karo 5 mm, Großkaro 7 mm, Punkt, Linie, bis an den Rand). Stift (vier Farben, drei Stärken, druckempfindlich), Textmarker (liegt unter der Schrift), Radierer (ganze Striche), Rückgängig. Auf dem iPad schreibt nur der Apple Pencil, der Finger blättert; auf dem iPhone schreibt der Finger (umschaltbar mit der Hand). Nach „Fertig“ steht die Handschrift unter dem Text, nur so hoch wie beschrieben; der Pencil darauf öffnet das Fenster wieder. Gespeichert als Striche in Millimetern im Feld `ink` der Erkenntnis (`src/ink.ts`, Zeichnen in `src/ui/Ink.tsx`), also auch in der Sicherung.
- **Export wie in Henoch** (seit 16.12.2026, aus Henoch `src/domain/printDoc.ts`, `pdfRender.ts`, `entryExport.ts` übernommen): Das Export-Symbol einer Erkenntnis und eines Buches bietet „Als PDF sichern“ und „Als Text exportieren (Markdown)“, Mehr, Exportieren zusätzlich „Als PDF“ für alles. Das PDF entsteht auf dem Gerät (pdf-lib, erst beim Exportieren geladen): A4, Kopf mit Zeichen, „Schreiber“, „Erkenntnisse aus Büchern“ und rechts dem Buch, Titel, Autor und Tag, Bibelstellen in Gold, Zitat mit Seite, Textmarker, Handschrift im Kasten so hoch wie das Geschriebene, im Fuß Jeremia 36,4. Es geht ins Teilen-Menü, von dort in Notizen oder Dateien. Markdown mit Kopfblock (Titel, Datum, Buch, Autor, Seiten, Bibelstellen, Tags), Handschrift als Bild. Dateinamen `JJMMTT_Titel`. Code: `src/printDoc.ts`, `src/pdfRender.ts`, `src/exportDoc.ts`, `src/ui/usePdf.ts`.
- **Prediger** (seit 16.12.2026, unter Mehr einzuschalten): Dienste im Kalender, per Hand oder vom Papierplan; Predigtreihen; ein großes Notizblatt je Dienst; die Predigt im Editor mit den Bausteinen des Skills „Predigt drucken“, Passagen aus den Notizen hineinziehen; Kanzelblatt A5 und Druckfassung; Probe mit Uhr und Vortrag auf dem Tablet. Stand und Dateien: `docs/PREDIGER.md`.
- Die App wird aus dem Browser installiert (iPhone: Safari, Teilen, Zum Home-Bildschirm; Android: Chrome, App installieren). Die Anleitung steht in der App unter Mehr, App installieren.
- Eine neue Version wartet, bis man „Jetzt aktualisieren“ tippt, wie in Henoch.
- `BASE_PATH=/pfad/ npm run build` baut für einen Unterpfad. Ohne Angabe läuft die App an der Wurzel einer Adresse.
- Die Symbole in `public/icons/` entstehen aus `docs/entwurf/symbol.svg`: `node scripts/icons.cjs` (braucht Playwright mit Chromium).

Testfassung: https://claude.ai/artifact/XnXXHDdNE79gC87u5JSNB8 (dort sichert „Exportieren“ über Claude).
Die Datenbank heißt `henoch-lesen`, das Format der Sicherung `henoch-lesen` (aus dem Arbeitstitel): nie umbenennen, sonst gehen Einträge und Sicherungen verloren.
