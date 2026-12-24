# Prediger – Konzept

Stand: 16. Dezember 2026, Entwurf 2. Zusatzmodul in **Schreiber** (entschieden). Bilder: `entwurf/prediger/p1…p9.png`, erzeugt aus `entwurf/prediger.html` mit `node scripts/prediger-bilder.cjs`.

## Was Andreas will

1. **Vollständiger Texteditor** für die Predigt.
2. **Notizen zu einer Predigt** anlegen und **aus den Notizen heraus** die Predigt schreiben.
3. **Predigtkalender**, in dem die Dienste stehen.
4. **Vortragsmodus**, aus der Predigt heraus gestartet.
5. **Export im eigenen Design**: dasselbe Layout wie der Skill „Predigt drucken“.

## Die Bildschirme

| Bild | Was |
|---|---|
| p1 Kalender (iPad) | Monat mit Diensten: Predigt (gold), Andacht (himmelblau), Bibelstunde (grün); Sonn- und Festtage in Gold; gehaltene blass. Rechts der gewählte Dienst: Gemeinde, Zeit, Dauer, Text, Lieder, Absprachen, Stand (Notizen, Gliederung, Predigt, Probe), „Dieser Text früher“. Knöpfe Notizen, Predigt öffnen, Vortrag, Exportieren. |
| p2 Notizen (iPhone) | Je Predigt: Notizen 7 · Predigt · Ablauf. Notizen getippt, gesprochen oder mit dem Stift; Art: Erlebt, Gedanke, Exegese, Aus deinen Büchern, Handschrift. Erst „noch nicht eingeordnet“, dann je Gliederungspunkt. Übernommene werden blass mit Haken. |
| p3 Schreiben (iPad) | Links die Notizen (dazu Text und Bücher), in der Mitte der Editor mit voller Leiste, rechts Gliederung mit Minuten, Dauer gegen geplant, Ablauf des Gottesdienstes. Eine Notiz hineinziehen oder antippen; „als Kernsatz einfügen“. |
| p4 Textstil (iPhone) | Die Leiste und „Aa“ aus Schreiber, erweitert um die Bausteine der Predigt: Titel, Abschnitt, Unterpunkt, Text, Leitsatz, Kernsatz, Anwendung, Zitat; F K U, Textmarker; Listen, Einrücken; Bibelstelle; Notiz. |
| p5 Gesetz und Evangelium | Rand je Absatz, Verlauf, Prüffragen (Walther). Bleibt Werkzeug, nie im Druck. |
| p6 Vortrag | Dunkel, aktueller Absatz hell, Kernsätze gold, Stiftnotizen sichtbar, Uhr und Zeitleiste, Teile mit Minuten, „als Nächstes“. Tippen, Wischen, Pedal. |
| p7 Exportieren | Druckfassung (PDF) genau nach „Predigt drucken“, Kanzelblatt A5, Markdown in den Konventionen des Skills. Überblick oben an/aus, Notizen und Prüfungen bleiben draußen. |
| p8 Heute | „Deine nächsten Dienste“ mit Stand, „Zuletzt notiert“. In der Leiste wird ein Platz zu **Dienste** (Kalender). |
| p9 Gehalten | Nach dem Gottesdienst: tatsächliche Dauer je Teil gegen die Probe, „Was ist angekommen?“, Rückmeldungen, „Als Idee für später“. |

## Schnittmengen mit Schreiber (übernehmen, nicht neu bauen)

- **Editor** (`src/editor.ts`, `pages/Schreiben.tsx`): F/K/U, Textmarker, Listen, Einrücken, Zitat, Bibelstelle (†, gold), Leiste über der Tastatur, „Aa“-Feld. Neu nur die Bausteine Abschnitt, Unterpunkt, Leitsatz, Kernsatz, Anwendung.
- **Stift** (`src/ink.ts`, `ui/Ink.tsx`): Handschrift-Notizen und Notizen im Vortrag.
- **Export** (`printDoc.ts`, `pdfRender.ts`, `exportDoc.ts`): PDF auf dem Gerät mit pdf-lib, Markdown mit Kopfblock, Teilen-Menü, Dateinamen `JJMMTT_Titel`. Neu: das Layout von „Predigt drucken“ (A4 quer, zwei Spalten, EB Garamond, Merriweather, Montserrat, Lutherrosen-Farben).
- **Erkenntnisse**: „Aus deinen Büchern“ in den Notizen.
- **Daten**: Dexie, nur auf dem Gerät, in der Sicherung.

## Aus Sicht eines Predigers

- Die Zeit ist das Wichtigste auf der Kanzel: Dauer schätzen, Probe stoppen, im Vortrag sehen, nachher vergleichen.
- Nichts darf auf der Kanzel stören: offline, Bildschirm bleibt an, Mitteilungen stumm, große Schrift.
- Ein Ausdruck als Rückfall, falls der Akku leer ist: Kanzelblatt A5.
- Nicht zweimal denselben Text in derselben Gemeinde: „Dieser Text früher“.
- Absprachen gehören zum Dienst (Lieder, Lesung, Kinder), nicht in den Kopf.
- Ideen kommen unterwegs: Notiz in zwei Tippern oder gesprochen, auch ohne Dienst („Gesammelt für später“).
- Nach dem Gottesdienst festhalten, was angekommen ist; daraus werden Bibelstunden und spätere Predigten.

## Entschieden am 16. Dezember 2026

1. **Leiste:** Bücher · Erkenntnisse · [ Heute ] · **Dienste** · Mehr. Die Merkliste wandert unter *Bücher*; der Umschalter dort heißt dann *Ich lese gerade · Merkliste · Gelesen*.
2. **Gesprochene Notizen** bleiben als Aufnahme und stehen zugleich als Text da. Der Text ist durchsuchbar, lässt sich bearbeiten und wie jede Notiz in die Predigt ziehen. Technisch: Erkennung im Browser (Web Speech API), sonst die Diktierfunktion der Tastatur; die Aufnahme bleibt auf dem Gerät.

## Vorschlag: Predigtplan vom Papier (p10)

Der Plan kommt auf Papier. Darum: **Plan fotografieren, Text erkennen, eigene Dienste übernehmen.**

- Weg 1 (sofort, ohne Zusatz): Die Texterkennung des iPhones (Live Text) kopiert den Text vom Foto; in Schreiber „Plan einfügen“. Schreiber liest daraus Datum, Uhrzeit, Ort und Bibelstelle.
- Nur Zeilen mit dem eigenen Namen sind vorausgewählt; Termine, die schon im Kalender stehen, nicht. Unsichere Zeilen („Uhrzeit unleserlich“) zum Antippen und Korrigieren.
- Danach auf Wunsch als .ics in den Kalender des iPhones (ein Weg, kein Abgleich).

## Gebaut (16. Dezember 2026, nach Andreas' Durchgang)

Der Weg: **Dienst eintragen → Notizblatt → Predigt schreiben (Passagen herüberziehen) → drucken oder vortragen, vorher proben.** Keine geplante Dauer mehr, nirgends: Wörter und die geschätzte Zeit (120 Wörter je Minute), dazu die geprobte Zeit.

- **Prediger ist eine Option** (`src/predigerFlag.ts`, Schalter unter Mehr → Prediger, `hl:prediger`, aus ab Werk). Aus: Schreiber wie vorher, die Leiste Bücher · Erkenntnisse · Heute · Merkliste · Mehr, keine Dienste auf Heute, die Seiten des Predigers führen zu Heute. An: Dienste statt Merkliste in der Leiste, die Merkliste unter Bücher (Ich lese gerade · Merkliste · Gelesen). Die Dienste bleiben gesichert, auch wenn der Prediger aus ist.
- **Dienste** (`src/pages/Dienste.tsx`): Vor mir · Monat · Reihen · Gehalten. Eintragen per Hand (+) ist der Weg; „Plan vom Papier“ (Live Text, `PlanSheet`, `parsePlan`) bleibt daneben. Monat mit Festen des Kirchenjahrs; ein Tipp auf den Tag trägt dort einen Dienst ein.
- **Ein Dienst** (`src/pages/Dienst.tsx`): wann, wo, Text, Stand (Notizen · Predigt · Geprobt · Gehalten); die Karte „Notizen“ mit den ersten Zeilen des Blatts; „Predigt schreiben/öffnen“; Wörter, geschätzt, geprobt; Drucken · Vortragen · Teilen; Lieder, Absprachen; „Dieser Text früher“.
- **Notizblatt** (`src/pages/Notizblatt.tsx`, `#/notizen/:id`): ein großes Blatt je Dienst statt kleiner Notizkarten, im selben Editor wie die Predigt (`src/ui/RichEditor.tsx`): Überschrift, Unterpunkt, Listen, Zitat, Bibelstelle, Textmarker. Auf dem iPad breit und mit größerer Schrift. Oben „Zur Predigt“.
- **Predigt schreiben** (`src/pages/Predigt.tsx`): der Editor mit den Bausteinen des Skills. Links (iPad) das Notizblatt in **Passagen** (`src/ui/passagen.tsx`): jede Überschrift, jeder Absatz, jede Liste, jedes Zitat ist eine Passage. Halten und in die Predigt ziehen (eine blaue Linie zeigt, wohin), oder „Einfügen“ an der Stelle, wo zuletzt geschrieben wurde. Was schon in der Predigt steht, ist mit „schon drin“ markiert. Gehört der Dienst zu einer Reihe, sind auch die Notizen der Reihe da. Auf dem iPhone die Passagen in einem Blatt, mit „Einfügen“. Rechts die Gliederung zum Springen, der Umfang, die Lieder; unten „N Wörter · geschätzt X Min. · geprobt m:ss“.
- **Vortragen** (`src/pages/Vortrag.tsx`): Startbild mit Wörtern, geschätzter und zuletzt geprobter Zeit, dann **Probe** oder **Predigen**. Oben läuft eine Uhr mit, daneben „geschätzt X Min.“, sonst nichts zum Einhalten. Bei der Probe hält ein Tipp auf die Uhr sie an. Am Ende „0:00 geprobt · geschätzt X Min.“: Probe sichern (`Dienst.probe`) oder verwerfen; nach dem Predigen „als gehalten sichern“ mit der Dauer (`Dienst.gehalten.sek`).
- **Predigtreihen** (`src/pages/Reihe.tsx`, `#/reihe/:id`): Titel und Buch oder Thema, ein Notizblatt für die ganze Reihe, die Predigten in Folge („Teil 1, 2, 3“). Eine Predigt der Reihe darf noch ohne Tag sein: dann steht sie nur in der Reihe, nicht im Kalender. Am Dienst wählt man die Reihe im Formular.
- **Drucken**: Kanzelblatt A5 (`src/pages/Kanzel.tsx`, `src/kanzel/`) ohne Zeitmarken; Seitenwechsel nur zwischen Absätzen oder Sätzen, Überschrift nie allein unten; Kopf mit Teil und „3 / 14“, Fuß mit den ersten Worten der nächsten Seite; 13 (Standard), 15 oder 17 pt; 2 auf A4 quer (Standard, Seite 1 und 2 nebeneinander, schmalerer Rand) oder A5 einzeln; Zitate kursiv mit blauer Linie links (auch ein Absatz ganz in „…“); Lochrand; Ablaufseite (Lieder, Absprachen, Gliederung). Daneben die Druckfassung A4 quer nach „Predigt drucken“, Markdown und Text kopieren.
- **Daten** (Datenbank Version 4, seit dem zweiten Durchgang 5): `dienste` mit `notizen` (HTML des Blatts), `reiheId`, `probe`; neu `reihen`; die Notizkarten der ersten Fassung sind beim Öffnen in das Blatt ihres Dienstes gewandert (Zitate als Zitat), die Tabelle `notizen` ist weg. Ältere Sicherungen mit Notizkarten werden beim Einspielen ebenso umgesetzt. Die geplante Dauer (`minuten`) ist entfernt.

### Zweiter Durchgang (16. Dezember 2026)

- **Bücher neben dem Blatt** (`src/ui/passagen.tsx`, `insightPassages`): im Notizblatt und beim Schreiben neben „Dienst · Reihe · Notizbuch“ die Quelle „Bücher“. Ohne Suche die zuletzt festgehaltenen Erkenntnisse, mit Suche nach Wort, Buch oder Autor; passt nur ein Wort im Text, stehen nur die passenden Absätze da. Ein Zitat kommt mit seiner Herkunft hinüber („— Bonhoeffer, Nachfolge, S. 34“), auf dem Kanzelblatt hinter dem Zitat.
- **Überblick am Dienst** (`Ueberblick` in `pages/Dienst.tsx`): ein Kasten mit Text, Datum, Ort, Länge und Inhalt (Abschnitte der Predigt mit Minute); auf dem iPad quer rechts daneben, sonst unter den Knöpfen. Der Kasten „Notizen“ zeigt Stichpunkte statt Fließtext (`notizFacts`): die Überschriften (ohne: erste Zeilen, Listenpunkte ohne Unterpunkte), die Bibelstellen, die Zahl der Zitate.
- **Kernaussage** (`Dienst.kern`, `KernFeld`): ein Satz über Notizblatt und Predigt; erscheint am Dienst, beim Vortragen, auf der Ablaufseite des Kanzelblatts und in der Druckfassung.
- **Kein Wortlaut des Predigttexts** auf dem Blatt: die Bibel liegt auf der Kanzel.
- **Reihenfolge der Reihe** (`Dienst.folge`, `setReihenfolge`): „Reihenfolge ändern“ mit Pfeilen hoch und runter; sonst gilt das Datum. Jede Predigt der Reihe bearbeitet man an ihrem Dienst (⋯ → Bearbeiten).
- **Zwischenspeichern**: zusätzlich zum Sichern von selbst ein Knopf oben (Diskette) und ⌘S; „Gesichert“ und unten „gesichert 21:40“.
- **Teile verschieben und einklappen** (`src/teile.ts`): in der Gliederung rechts (iPad; auf dem iPhone im Notizen-Blatt unter „Gliederung“) je Abschnitt ein Pfeil zum Einklappen bis auf die Überschrift und zwei Pfeile, um den Teil mit allem Text hoch oder runter zu schieben; der Einstieg bleibt vorn. Eingeklappt ist nur im Editor, gesichert wird immer der ganze Text. Wer unter einer eingeklappten Überschrift schreibt, öffnet den Teil.
- **Predigt von früher übernehmen** (Dienst ⋯, `predigtUebernehmen`): eine frühere Predigt als Anfang, dieselbe Bibelstelle zuerst; Titel, Kernaussage und Notizen nur, wo hier noch nichts steht; vor dem Ersetzen einer Predigt fragt die App.
- **Alle Proben** (`Dienst.proben`, die letzten zehn): am Dienst „Proben: 2:44 Di 15. Dez. · 3:32 So 13. Dez.“.
- **Vom Papier gepredigt** (Dienst ⋯ › Als gehalten eintragen): Tag und, wenn bekannt, die Dauer in Minuten.
- **In den Kalender** (`src/ics.ts`, `openCalendar`): unter Dienste › Vor mir „In den Kalender“ für alle kommenden Dienste, am Dienst unter Teilen für einen. Eine .ics-Datei mit festen Kennungen; Zeiten ohne Zeitzone, ein Gottesdienst steht 90 Minuten, eine Andacht 45; in der Notiz Text, Titel, Fest, Kernaussage, Lieder, Absprachen. Ein Weg hinaus, kein Abgleich. Auf iPhone und iPad öffnet Safari die Datei mit „Alle hinzufügen“ (auf dem Gerät ungeprüft).
- **Notizbuch** (`#/notizen/buch`, Tabelle `notizbuch`, Datenbank Version 5): ein freies Blatt für Gedanken ohne Dienst. „Neuer Gedanke“ setzt das Datum als Überschrift. Auf Dienste oben als Karte und im Kopf; beim Schreiben jeder Predigt als Quelle daneben, zum Herüberziehen. In der Sicherung enthalten.

Gestrichen am 16.12.2026: Plan per Foto in der App erkennen (Weg 2), Aufnahme gesprochener Notizen, Notizkarten mit Art, „Gesammelt für später“, Zeitmarken und Dauer gegen Plan.

Nicht geprüft auf dem Gerät: Ziehen der Passagen mit dem Finger auf dem iPad (Safari kann es seit iPadOS 15; im Browser hier geprüft), Wake Lock, `window.print` in der Home-Bildschirm-App, AirPrint auf A5.

## Offen

- Gerätekalender: gebaut (siehe oben); ob iOS die Datei aus der App auf dem Home-Bildschirm sofort dem Kalender gibt, ist auf dem Gerät zu prüfen.
