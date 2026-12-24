/**
 * Prediger: Dienste (Predigt, Andacht, Bibelstunde), ihr Notizblatt, das Manuskript, Predigtreihen.
 * Pure helpers only (no database). The manuscript is HTML with the building blocks of
 * the print layout of „Predigt drucken“: h2 Abschnitt, h3 Unterpunkt, h4 Anwendung,
 * p.leit Leitsatz, p.kern Kernsatz, blockquote Zitat, span.bib Bibelstelle.
 */
import type { Ink } from "./ink";
import { MONTHS } from "./model";

export type DienstArt = "predigt" | "andacht" | "bibelstunde";

export interface Gehalten {
  /** When the talk began (ISO). */
  at: string;
  /** How long it took, in seconds (0 when only marked as held). */
  sek?: number;
  /** Older entries: seconds per part. Kept, no longer shown. */
  teile?: { titel: string; sek: number }[];
}

/** The last rehearsal: when and how long, against the time the words take. */
export interface Probe {
  at: string;
  sek: number;
}

export interface Dienst {
  id: string;
  art: DienstArt;
  /** YYYY-MM-DD, or '' for a sermon of a series not yet given a day. */
  date: string;
  /** HH:MM or '' */
  time: string;
  /** Gemeinde or place. */
  ort: string;
  /** The Bible text, e.g. „Lukas 1,46–55“. */
  text: string;
  /** Title of the sermon. */
  titel: string;
  lieder: string;
  absprache: string;
  /** The notes sheet: everything that comes to mind about the text (sanitizeSermon). */
  notizen: string;
  /** Handwriting beside the notes (Apple Pencil). */
  notizenInk?: Ink;
  /** The manuscript (sanitizeSermon). */
  html: string;
  /** The series it belongs to. */
  reiheId?: string;
  /** Its place in the series, when set by hand (else by day). */
  folge?: number;
  /** The core of the sermon in one sentence. */
  kern?: string;
  /** The last rehearsal. */
  probe?: Probe;
  /** Every rehearsal saved, oldest first (at most 10); the last one is `probe`. */
  proben?: Probe[];
  gehalten?: Gehalten;
  createdAt: string;
  updatedAt: string;
}

/** A series of sermons: a book of the Bible, a theme; with notes of its own for all its parts. */
export interface Reihe {
  id: string;
  titel: string;
  /** What it goes through, e.g. „Philipperbrief“. */
  text: string;
  /** Notes for the whole series (sanitizeSermon). */
  notizen: string;
  /** Handwriting beside the notes (Apple Pencil). */
  notizenInk?: Ink;
  createdAt: string;
  updatedAt: string;
}

/** The free notebook: thoughts that belong to no service yet (one record, id 'frei'). */
export interface Notizbuch {
  id: "frei";
  notizen: string;
  /** Handwriting beside the notes (Apple Pencil). */
  ink?: Ink;
  updatedAt: string;
}

/** A note card of the first build (16.12.2026, never released): read once to move it into the notes sheet. */
export interface AlteNotiz {
  dienstId: string;
  art: string;
  text: string;
  createdAt: string;
}

/** Old note cards as blocks of the notes sheet: a quote as a quote, the rest as paragraphs. */
export function alteNotizenHtml(list: AlteNotiz[]): string {
  const esc = (t: string) =>
    t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return [...list]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((n) => {
      const lines = n.text
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (!lines.length) return "";
      const ps = lines.map((l) => `<p>${esc(l)}</p>`).join("");
      return n.art === "zitat" ? `<blockquote>${ps}</blockquote>` : ps;
    })
    .join("");
}

export const ART_LABEL: Record<DienstArt, string> = {
  predigt: "Predigt",
  andacht: "Andacht",
  bibelstunde: "Bibelstunde",
};

/* ------------------------------------------------------------------ Tage */

const WD_SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const WD_LONG = [
  "Sonntag",
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
];
const MON_SHORT = [
  "Jan.",
  "Feb.",
  "März",
  "Apr.",
  "Mai",
  "Juni",
  "Juli",
  "Aug.",
  "Sep.",
  "Okt.",
  "Nov.",
  "Dez.",
];

const pad = (n: number) => String(n).padStart(2, "0");

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The next Sunday (today, if it is one): where a new service usually falls. */
export function nextSunday(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return isoDay(d);
}

export function fromIso(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** „So 20. Dez.“ */
export function dayShort(day: string): string {
  if (!day) return "ohne Tag";
  const d = fromIso(day);
  return `${WD_SHORT[d.getDay()]} ${d.getDate()}. ${MON_SHORT[d.getMonth()]}`;
}

/** „Sonntag, 20. Dezember“ (with the year when it is not this year). */
export function dayLong(day: string, now = new Date()): string {
  if (!day) return "Noch ohne Tag";
  const d = fromIso(day);
  const y = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${WD_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}${y}`;
}

export function weekdayShort(day: string): string {
  return WD_SHORT[fromIso(day).getDay()];
}

/** Days from today to the day (0 today, 1 tomorrow, negative in the past). */
export function daysUntil(day: string, now = new Date()): number {
  const a = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  return Math.round((fromIso(day).getTime() - a) / 86400000);
}

/** „heute“, „morgen“, „in 4 Tagen“, else the short day. */
export function whenLabel(day: string, now = new Date()): string {
  if (!day) return "ohne Tag";
  const n = daysUntil(day, now);
  if (n === 0) return "heute";
  if (n === 1) return "morgen";
  if (n > 1 && n < 7) return `in ${n} Tagen`;
  return dayShort(day);
}

/** Upcoming first (soonest first), then past (newest first). */
export function splitDienste(
  list: Dienst[],
  now = new Date(),
): { vor: Dienst[]; gehalten: Dienst[] } {
  const today = isoDay(now);
  const key = (d: Dienst) => `${d.date} ${d.time || "99:99"}`;
  // A sermon of a series without a day yet stands only in its series.
  list = list.filter((d) => d.date);
  const vor = list
    .filter((d) => d.date >= today && !d.gehalten)
    .sort((a, b) => key(a).localeCompare(key(b)));
  const gehalten = list
    .filter((d) => d.date < today || d.gehalten)
    .sort((a, b) => key(b).localeCompare(key(a)));
  return { vor, gehalten };
}

/**
 * The sermons of a series in order: as set by hand (folge), the others after them by day,
 * those without a day last in the order entered.
 */
export function reihenfolge(list: Dienst[]): Dienst[] {
  const f = (d: Dienst) => d.folge ?? Number.MAX_SAFE_INTEGER;
  return [...list].sort(
    (a, b) =>
      f(a) - f(b) ||
      (a.date || "9999").localeCompare(b.date || "9999") ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

/** The order after moving the k-th one by step (−1 up, +1 down): the ids, to number them 0, 1, 2 … */
export function moveInOrder(list: Dienst[], k: number, step: number): string[] {
  const ids = reihenfolge(list).map((d) => d.id);
  const j = k + step;
  if (j < 0 || j >= ids.length) return ids;
  [ids[k], ids[j]] = [ids[j], ids[k]];
  return ids;
}

/** Groups by month in the order given: „Januar“, with the year when it is not this year. */
export function byMonth(
  list: Dienst[],
  now = new Date(),
): { key: string; label: string; items: Dienst[] }[] {
  const out: { key: string; label: string; items: Dienst[] }[] = [];
  for (const d of list) {
    const key = d.date.slice(0, 7);
    let g = out[out.length - 1];
    if (!g || g.key !== key) {
      const x = fromIso(d.date);
      const label =
        x.getFullYear() === now.getFullYear()
          ? MONTHS[x.getMonth()]
          : `${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
      out.push((g = { key, label, items: [] }));
    }
    g.items.push(d);
  }
  return out;
}

/** The weeks of a month for the calendar, Monday first: 5 or 6 rows of 7 days (ISO). */
export function monthGrid(year: number, month: number): string[][] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
  const weeks: string[][] = [];
  const d = new Date(start);
  do {
    const w: string[] = [];
    for (let i = 0; i < 7; i++) {
      w.push(isoDay(d));
      d.setDate(d.getDate() + 1);
    }
    weeks.push(w);
  } while (d.getMonth() === month);
  return weeks;
}

/* ------------------------------------------------------------------ Kirchenjahr */

function easter(y: number): Date {
  // Gauß / Meeus
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

const cache = new Map<number, Map<string, string>>();

function feasts(y: number): Map<string, string> {
  let m = cache.get(y);
  if (m) return m;
  m = new Map();
  const add = (d: Date, name: string) => m!.set(isoDay(d), name);
  const shift = (d: Date, n: number) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const e = easter(y);
  add(new Date(y, 0, 1), "Neujahr");
  add(new Date(y, 0, 6), "Epiphanias");
  add(shift(e, -7), "Palmsonntag");
  add(shift(e, -3), "Gründonnerstag");
  add(shift(e, -2), "Karfreitag");
  add(e, "Ostersonntag");
  add(shift(e, 1), "Ostermontag");
  add(shift(e, 39), "Himmelfahrt");
  add(shift(e, 49), "Pfingstsonntag");
  add(shift(e, 50), "Pfingstmontag");
  add(shift(e, 56), "Trinitatis");
  const oct1 = new Date(y, 9, 1);
  add(shift(oct1, (7 - oct1.getDay()) % 7), "Erntedank");
  add(new Date(y, 9, 31), "Reformationstag");
  // 4. Advent: the last Sunday before Christmas Day.
  const xmas = new Date(y, 11, 25);
  const a4 = shift(xmas, -(xmas.getDay() === 0 ? 7 : xmas.getDay()));
  add(shift(a4, -28), "Ewigkeitssonntag");
  for (let k = 0; k < 4; k++) add(shift(a4, -7 * (3 - k)), `${k + 1}. Advent`);
  add(new Date(y, 11, 24), "Heiligabend");
  add(xmas, "Christfest");
  add(new Date(y, 11, 26), "2. Christtag");
  add(new Date(y, 11, 31), "Altjahrsabend");
  cache.set(y, m);
  return m;
}

/** The name of the feast or Sunday of the church year on that day, if any. */
export function feast(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return feasts(Number(day.slice(0, 4))).get(day) ?? null;
}

/* ------------------------------------------------------------------ Plan vom Papier */

export interface PlanZeile {
  raw: string;
  date: string;
  time: string;
  ort: string;
  text: string;
  art: DienstArt;
  /** The line names the preacher (or no name was given). */
  mine: boolean;
  /** Something could not be read for sure (no time). */
  unsicher: string;
}

const MONTH_WORDS: Record<string, number> = {
  jan: 1,
  januar: 1,
  feb: 2,
  februar: 2,
  mär: 3,
  maer: 3,
  mar: 3,
  märz: 3,
  maerz: 3,
  apr: 4,
  april: 4,
  mai: 5,
  jun: 6,
  juni: 6,
  jul: 7,
  juli: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  nov: 11,
  november: 11,
  dez: 12,
  dezember: 12,
};

const BOOKS =
  "(?:[1-5]\\.?\\s?)?(?:Mo(?:se)?|Gen|Ex|Lev|Num|Dtn|Jos(?:ua)?|Ri(?:chter)?|Rut|Sam(?:uel)?|Kön(?:ige)?|Chr(?:onik)?|Esr(?:a)?|Neh(?:emia)?|Est(?:her)?|Hi(?:ob)?|Ps(?:alm)?|Spr(?:üche)?|Pred(?:iger)?|Koh|Hld|Jes(?:aja)?|Jer(?:emia)?|Klgl|Hes(?:ekiel)?|Ez|Dan(?:iel)?|Hos(?:ea)?|Joel|Am(?:os)?|Ob(?:adja)?|Jona|Mi(?:cha)?|Nah(?:um)?|Hab(?:akuk)?|Zef(?:anja)?|Hag(?:gai)?|Sach(?:arja)?|Mal(?:eachi)?|Mt|Matth(?:äus)?|Mk|Mark(?:us)?|Lk|Luk(?:as)?|Joh(?:annes)?|Apg|Röm(?:er)?|Kor(?:inther)?|Gal(?:ater)?|Eph(?:eser)?|Phil(?:ipper)?|Kol(?:osser)?|Thess(?:alonicher)?|Tim(?:otheus)?|Tit(?:us)?|Phlm|Philemon|Hebr?(?:äer)?|Jak(?:obus)?|Petr?(?:us)?|Jud(?:as)?|Offb|Offenbarung)";
const REF = new RegExp(
  `${BOOKS}\\.?\\s?\\d+(?:[,.:]\\s?\\d+(?:\\s?[-–]\\s?\\d+(?:[,.:]\\d+)?)?(?:\\s?f{1,2}\\.?)?)?`,
  "u",
);

function yearFor(m: number, d: number, now: Date): number {
  // Without a year: the next such day, unless it was only lately (a plan just begun).
  const y = now.getFullYear();
  const cand = new Date(y, m - 1, d);
  return (now.getTime() - cand.getTime()) / 86400000 > 60 ? y + 1 : y;
}

function findDate(
  line: string,
  now: Date,
): { date: string; rest: string } | null {
  // A year: four digits, or two right after the dot; never the hour of a time that follows.
  let m = line.match(
    /(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4})(?![\d:.])|(\d{2})(?![\d:.]|\s?Uhr))?/,
  );
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    let y = m[3] || m[4] ? Number(m[3] ?? m[4]) : yearFor(mo, d, now);
    if (y < 100) y += 2000;
    return { date: `${y}-${pad(mo)}-${pad(d)}`, rest: line.replace(m[0], " ") };
  }
  m = line.match(/(\d{1,2})\.\s?([A-Za-zÄÖÜäöü]{3,9})\.?(?:\s(\d{4}))?/);
  if (m) {
    const mo = MONTH_WORDS[m[2].toLowerCase()];
    if (!mo) return null;
    const d = Number(m[1]);
    const y = m[3] ? Number(m[3]) : yearFor(mo, d, now);
    return { date: `${y}-${pad(mo)}-${pad(d)}`, rest: line.replace(m[0], " ") };
  }
  return null;
}

/**
 * Reads a plan typed or copied from a photo (Live Text): one service per line, with a date
 * (12.01. · 12.01.2027 · 12. Januar), a time (10:00 · 10.00 Uhr · 10 Uhr), the place,
 * maybe a Bible text and the names. Lines without a date are left out.
 */
export function parsePlan(
  text: string,
  name: string,
  now = new Date(),
): PlanZeile[] {
  const who = name.trim().toLocaleLowerCase("de");
  const out: PlanZeile[] = [];
  for (const raw0 of text.split(/\r?\n/)) {
    const raw = raw0.replace(/\s+/g, " ").trim();
    if (!raw) continue;
    const dd = findDate(raw, now);
    if (!dd) continue;
    let rest = dd.rest;
    let time = "";
    const tm = rest.match(/(\d{1,2})[:.](\d{2})\s*(?:Uhr)?|(\d{1,2})\s*Uhr/);
    if (tm) {
      const h = Number(tm[1] ?? tm[3]);
      const mi = Number(tm[2] ?? 0);
      if (h < 24 && mi < 60) time = `${pad(h)}:${pad(mi)}`;
      rest = rest.replace(tm[0], " ");
    }
    let ref = "";
    const rm = rest.match(REF);
    if (rm) {
      ref = rm[0].replace(/\s?-\s?/g, "–").trim();
      rest = rest.replace(rm[0], " ");
    }
    const low = raw.toLocaleLowerCase("de");
    const art: DienstArt = /bibelstunde|bibelgespr|hauskreis/.test(low)
      ? "bibelstunde"
      : /andacht|vesper|gebetsstunde|jahresschluss/.test(low)
        ? "andacht"
        : "predigt";
    // The place: the words left over, without weekday, kind of service and the names after a dash.
    const parts = rest.split(/\s[–—-]\s|[|;/]|\t/).map((s) => s.trim());
    const ort = (parts[0] ?? "")
      .replace(
        /\b(Mo|Di|Mi|Do|Fr|Sa|So|Sonntag|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag)\b\.?,?/g,
        " ",
      )
      .replace(
        /\b(Predigt|Gottesdienst|Andacht|Bibelstunde|Christvesper|Gebetsstunde)\b:?/gi,
        " ",
      )
      .replace(/[,:().]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    out.push({
      raw,
      date: dd.date,
      time,
      ort,
      text: ref,
      art,
      mine: !who || low.includes(who),
      unsicher: time ? "" : "Uhrzeit nicht erkannt",
    });
  }
  return out;
}

/* ------------------------------------------------------------------ Manuskript */

const SERMON_TAGS = new Set([
  "P",
  "BR",
  "H2",
  "H3",
  "H4",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "MARK",
  "UL",
  "OL",
  "LI",
  "BLOCKQUOTE",
  "SPAN",
  "DIV",
]);
const SERMON_BLOCKS = new Set([
  "P",
  "H2",
  "H3",
  "H4",
  "UL",
  "OL",
  "BLOCKQUOTE",
]);
/** Never text of a sermon: dropped with all they hold. */
const SERMON_DROP = new Set([
  "SCRIPT",
  "STYLE",
  "TEMPLATE",
  "NOSCRIPT",
  "IFRAME",
  "OBJECT",
  "EMBED",
  "SVG",
  "MATH",
  "HEAD",
  "TITLE",
  "META",
  "LINK",
]);

/** Keeps only the building blocks of a sermon; everything else is unwrapped to its text. */
export function sanitizeSermon(html: string): string {
  const doc = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    "text/html",
  );
  const clean = (node: Node): Node[] => {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = (node.textContent ?? "").replace(/​/g, "");
      return t ? [doc.createTextNode(t)] : [];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];
    const el = node as Element;
    if (SERMON_DROP.has(el.tagName.toUpperCase())) return [];
    const kids = Array.from(el.childNodes).flatMap(clean);
    let tag = el.tagName;
    if (!SERMON_TAGS.has(tag)) return kids;
    if (tag === "SPAN" && !el.classList.contains("bib")) return kids;
    if (tag === "DIV") tag = "P";
    if (tag === "STRONG") tag = "B";
    if (tag === "EM") tag = "I";
    const out = doc.createElement(tag);
    if (tag === "SPAN") out.className = "bib";
    if (tag === "P") {
      if (el.classList.contains("leit")) out.className = "leit";
      else if (el.classList.contains("kern")) out.className = "kern";
    }
    if (
      ["P", "H2", "H3", "H4"].includes(tag) &&
      kids.some((k) => k instanceof Element && SERMON_BLOCKS.has(k.tagName))
    ) {
      const nodes: Node[] = [];
      let run: Element | null = null;
      for (const k of kids) {
        if (k instanceof Element && SERMON_BLOCKS.has(k.tagName)) {
          run = null;
          nodes.push(k);
        } else {
          if (!run) {
            run = doc.createElement(tag);
            if (out.className) run.className = out.className;
            nodes.push(run);
          }
          run.appendChild(k);
        }
      }
      return nodes.filter((n) => n.textContent?.trim());
    }
    kids.forEach((k) => out.appendChild(k));
    if (tag !== "BR" && !out.textContent?.trim() && !out.querySelector("br"))
      return [];
    return [out];
  };
  const wrap = doc.createElement("div");
  // Loose text at the top becomes a paragraph of its own.
  let loose: HTMLElement | null = null;
  for (const n of Array.from(doc.body.childNodes).flatMap(clean)) {
    if (n instanceof Element && SERMON_BLOCKS.has(n.tagName)) {
      loose = null;
      wrap.appendChild(n);
    } else if (
      n.textContent?.trim() ||
      (n instanceof Element && n.tagName === "BR" && loose)
    ) {
      if (!loose) wrap.appendChild((loose = doc.createElement("p")));
      loose.appendChild(n);
    }
  }
  return wrap.innerHTML;
}

function parse(html: string): HTMLElement {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div;
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Spoken German in a sermon: about 120 words a minute. */
export const WORDS_PER_MINUTE = 120;

export function minutesFor(words: number): number {
  return words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : 0;
}

export interface Teil {
  titel: string;
  words: number;
  /** The text before the first Abschnitt: it stays at the start. */
  lead?: true;
}

/** The parts of the sermon: what comes before the first Abschnitt („Einstieg“), then each h2. */
export function outline(html: string): Teil[] {
  const root = parse(html);
  const out: Teil[] = [];
  let cur: Teil | null = null;
  for (const el of Array.from(root.children)) {
    if (el.tagName === "H2") {
      cur = { titel: el.textContent?.trim() || "Abschnitt", words: 0 };
      out.push(cur);
      continue;
    }
    if (!cur) {
      cur = { titel: "Einstieg", words: 0, lead: true };
      out.push(cur);
    }
    cur.words += wordCount(el.textContent ?? "");
  }
  return out.filter((t) => t.titel !== "Einstieg" || t.words > 0);
}

export function sermonWords(html: string): number {
  return wordCount(parse(html).textContent ?? "");
}

/** A piece of the notes sheet, to be taken into the sermon whole. */
export interface Passage {
  /** The block as HTML (sanitized with the sheet). */
  html: string;
  /** Its text, for the card and to see whether it is in the sermon already. */
  text: string;
  /** A heading of the sheet: shown as a label, taken like any passage. */
  heading: boolean;
}

const flat = (t: string) => t.replace(/\s+/g, " ").trim();

/** A block's text; the points of a list kept apart by a space (textContent runs them together). */
function blockText(el: Element): string {
  if (el.tagName === "UL" || el.tagName === "OL")
    return flat(
      Array.from(el.children, (li) => li.textContent ?? "").join(" "),
    );
  return flat(el.textContent ?? "");
}

/** The notes sheet in pieces: every block at the top (paragraph, list, quote, heading) is a passage. */
export function passages(html: string): Passage[] {
  const out: Passage[] = [];
  for (const el of Array.from(parse(html).children)) {
    const text = blockText(el);
    if (!text) continue;
    out.push({
      html: el.outerHTML,
      text,
      heading: /^H[2-4]$/.test(el.tagName),
    });
  }
  return out;
}

const escHtml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * An insight from a book as passages for the notes: a quote from the book becomes a quote
 * with its source („— Bonhoeffer, Nachfolge, S. 34“), your own words stay as they are.
 */
export function insightPassages(
  html: string,
  book: { title: string; author: string } | undefined,
): Passage[] {
  const out: Passage[] = [];
  const src = [book?.author, book?.title].filter(Boolean).join(", ");
  for (const el of Array.from(parse(html).children)) {
    const text = blockText(el);
    if (!text) continue;
    if (el.tagName === "BLOCKQUOTE") {
      const page = el.getAttribute("data-page");
      const quelle = [src, page ? `S. ${page}` : ""].filter(Boolean).join(", ");
      out.push({
        html: `<blockquote><p>${escHtml(text)}</p>${quelle ? `<p>— ${escHtml(quelle)}</p>` : ""}</blockquote>`,
        text,
        heading: false,
      });
    } else
      out.push({
        html: el.outerHTML,
        text,
        heading: /^H[2-4]$/.test(el.tagName),
      });
  }
  return out;
}

/** Whether a passage stands in the sermon already (its text, spaces aside). */
export function passageUsed(p: Passage, sermonText: string): boolean {
  // Without any spaces: a list's points are apart in the passage, together in the sermon's text.
  const bare = (x: string) => x.replace(/\s+/g, "");
  const t = bare(p.text);
  return t.length > 0 && bare(sermonText).includes(t);
}

/** The plain text of a sermon, for passageUsed. */
export function sermonPlain(html: string): string {
  return flat(parse(html).textContent ?? "");
}

/** A block of the sermon as shown in the talk: one paragraph, heading or list each. */
export interface VBlock {
  kind: "h2" | "h3" | "h4" | "p" | "leit" | "kern" | "quote" | "list";
  html: string;
  teil: number;
}

export function talkBlocks(html: string): {
  blocks: VBlock[];
  teile: string[];
} {
  const root = parse(html);
  const blocks: VBlock[] = [];
  const teile: string[] = [];
  let teil = -1;
  for (const el of Array.from(root.children)) {
    if (!el.textContent?.trim()) continue;
    const tag = el.tagName;
    if (tag === "H2" || teil < 0) {
      teile.push(tag === "H2" ? el.textContent!.trim() : "Einstieg");
      teil++;
    }
    const kind: VBlock["kind"] =
      tag === "H2"
        ? "h2"
        : tag === "H3"
          ? "h3"
          : tag === "H4"
            ? "h4"
            : tag === "BLOCKQUOTE"
              ? "quote"
              : tag === "UL" || tag === "OL"
                ? "list"
                : el.classList.contains("leit")
                  ? "leit"
                  : el.classList.contains("kern")
                    ? "kern"
                    : "p";
    blocks.push({
      kind,
      html: kind === "list" ? el.outerHTML : el.innerHTML,
      teil,
    });
  }
  return { blocks, teile };
}

/* ------------------------------------------------------------------ Markdown für „Predigt drucken“ */

function inlineMd(el: Element, bibInParens = true): string {
  let s = "";
  el.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE)
      s += (n.textContent ?? "").replace(/​/g, "");
    else if (n.nodeType === Node.ELEMENT_NODE) {
      const e = n as Element;
      const inner = inlineMd(e, bibInParens);
      switch (e.tagName) {
        case "B":
          s += inner.trim() ? `**${inner}**` : inner;
          break;
        case "I":
          s += inner.trim() ? `*${inner}*` : inner;
          break;
        case "SPAN": {
          const ref = inner.trim();
          // The print layout finds Bible references in brackets: (Röm 3,28).
          const before = s.trimEnd().slice(-1);
          s +=
            bibInParens && before !== "(" && !/^\(.*\)$/.test(ref)
              ? `(${ref})`
              : ref;
          break;
        }
        case "BR":
          s += "<br>";
          break;
        default:
          s += inner;
      }
    }
  });
  return s;
}

/**
 * The sermon in the markdown conventions of the skill „Predigt drucken“:
 * [Überblick] with Predigttext, Gliederung, Lied · ## Abschnitt · ### Unterpunkt ·
 * #### Anwendung · a paragraph wholly in *italics* is a Leitsatz · > Kernsatz ·
 * Bibelstellen in brackets · „Amen.“ alone at the end.
 */
export function sermonMarkdown(
  d: Dienst,
  opts: { ueberblick?: boolean } = {},
): string {
  const root = parse(d.html);
  const lines: string[] = [];
  if (opts.ueberblick !== false) {
    const teile = outline(d.html).filter((t) => t.titel !== "Einstieg");
    const ov: string[] = [];
    if (d.text) ov.push(`Predigttext: ${d.text}`);
    if (d.kern?.trim()) ov.push(`Kernaussage: ${d.kern.trim()}`);
    if (teile.length)
      ov.push(`Gliederung: ${teile.map((t) => t.titel).join("<br>")}`);
    if (d.lieder.trim())
      ov.push(`Lied: ${d.lieder.trim().split(/\n+/).join("<br>")}`);
    if (ov.length) lines.push("[Überblick]", ...ov, "");
  }
  for (const el of Array.from(root.children)) {
    const t = inlineMd(el).trim();
    if (!t && el.tagName !== "UL" && el.tagName !== "OL") continue;
    switch (el.tagName) {
      case "H2":
        lines.push(`## ${t}`, "");
        break;
      case "H3":
        lines.push(`### ${t}`, "");
        break;
      case "H4":
        lines.push(`#### ${t}`, "");
        break;
      case "BLOCKQUOTE": {
        const q = Array.from(el.children).length
          ? Array.from(el.children)
              .map((c) => inlineMd(c).trim())
              .join(" ")
          : t;
        lines.push(`„${q.replace(/^[„"“]|[“"”]$/g, "")}“`, "");
        break;
      }
      case "UL":
      case "OL":
        Array.from(el.children).forEach((li, k) =>
          lines.push(
            `${el.tagName === "OL" ? `${k + 1}.` : "-"} ${inlineMd(li).trim()}`,
          ),
        );
        lines.push("");
        break;
      default:
        if (el.classList.contains("kern")) lines.push(`> ${t}`, "");
        else if (el.classList.contains("leit"))
          lines.push(`*${t.replace(/^\*|\*$/g, "")}*`, "");
        else lines.push(t, "");
    }
  }
  return `${lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}

/** The command line for the skill, with title, subtitle and footer as it expects them. */
export function skillCommand(d: Dienst, name: string): string {
  const titel = d.titel || d.text || "Predigt";
  const unter = [d.text ? `Predigt zu ${d.text}` : "Predigt", name.trim()]
    .filter(Boolean)
    .join(" · ");
  const fuss = [titel, d.text].filter(Boolean).join(" · ");
  const out = titel
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^\w]+/g, "_")
    .replace(/^_|_$/g, "");
  return `python3 predigt_drucken.py predigt.md --titel "${titel}" --untertitel "${unter}" --fuss "${fuss}" --out ${out || "Predigt"}.pdf`;
}

/** „4. Advent · Lukas 1,46–55“: what names a Dienst in one line. */
export function dienstName(d: Dienst): string {
  return (
    d.titel || d.text || `${ART_LABEL[d.art]}${d.ort ? ` · ${d.ort}` : ""}`
  );
}

export function fmtMinSec(sek: number): string {
  const m = Math.floor(sek / 60);
  return `${m}:${pad(Math.floor(sek % 60))}`;
}

/** The key facts of the notes sheet, for the card at the service: its points, Bible passages, quotes. */
export interface NotizFacts {
  /** The headings; without any, the first line of each paragraph or list point (without sub-points). */
  punkte: string[];
  /** How many points there are beyond those shown. */
  mehr: number;
  stellen: string[];
  zitate: number;
}

export function notizFacts(html: string, max = 5): NotizFacts {
  const root = parse(html);
  const own = (el: Element) => {
    const c = el.cloneNode(true) as Element;
    c.querySelectorAll("ul, ol").forEach((x) => x.remove());
    return flat(c.textContent ?? "");
  };
  const short = (t: string) =>
    t.length > 90 ? `${t.slice(0, 88).replace(/\s+\S*$/, "")} …` : t;
  const heads: string[] = [];
  const lines: string[] = [];
  let zitate = 0;
  for (const el of Array.from(root.children)) {
    if (/^H[2-4]$/.test(el.tagName)) {
      const t = flat(el.textContent ?? "");
      if (t) heads.push(t);
    } else if (el.tagName === "BLOCKQUOTE") zitate++;
    else if (el.tagName === "UL" || el.tagName === "OL") {
      for (const li of Array.from(el.children)) {
        const t = own(li);
        if (t) lines.push(t);
      }
    } else {
      const t = flat(el.textContent ?? "");
      if (t) lines.push(t.split(/(?<=[.!?])\s/)[0]);
    }
  }
  const all = (heads.length ? heads : lines).map(short);
  const stellen = Array.from(
    new Set(
      Array.from(root.querySelectorAll("span.bib"), (s) =>
        flat(s.textContent ?? "").replace(/^\(|\)$/g, ""),
      ).filter(Boolean),
    ),
  );
  return {
    punkte: all.slice(0, max),
    mehr: Math.max(0, all.length - max),
    stellen,
    zitate,
  };
}
