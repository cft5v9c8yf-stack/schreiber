/** Small building blocks shared by the pages, in the manner of Henoch. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { coverColor, type Book } from '../model';
import { go } from '../router';
import { Icon } from './Icons';
import { useVisualViewport } from './viewport';

/** The head of every page: (back) title … actions, and one quiet line under it. */
export function Head({
  title,
  line,
  backTo,
  actions,
}: {
  title: string;
  line?: ReactNode;
  backTo?: () => void;
  actions?: ReactNode;
}) {
  return (
    <header className="top">
      <div className="top-row">
        {backTo && (
          <button type="button" className="ibtn top-back-btn" aria-label="Zurück" onClick={backTo}>
            <Icon name="back" size={26} />
          </button>
        )}
        <h1 className="top-title">{title}</h1>
        {actions && <span className="top-acts">{actions}</span>}
      </div>
      {line && <p className="top-line">{line}</p>}
    </header>
  );
}

export function SearchAction() {
  return (
    <button type="button" className="ibtn muted-i" aria-label="Suchen" onClick={() => go('/erkenntnisse?suche=1')}>
      <Icon name="search" size={26} />
    </button>
  );
}

export function WriteAction() {
  return (
    <button type="button" className="ibtn gold-i" aria-label="Erkenntnis aufschreiben" onClick={() => go('/schreiben?waehlen=1')}>
      <Icon name="compose" size={25} />
    </button>
  );
}

/** A plain cover in the colours of Henoch, with the title set in its type. */
export function Cover({ book, size = 's' }: { book: Pick<Book, 'title'>; size?: 's' | 'm' | 'l' }) {
  return (
    <span className={`cv ${size}`} style={{ ['--cv' as string]: coverColor(book.title) }} aria-hidden="true">
      {size !== 's' && <span className="cv-t">{book.title}</span>}
    </span>
  );
}

/** Segmented control for exclusive choices (never cleared), as in Henoch. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={`seg${className ? ` ${className}` : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A sheet from below over a dimmed page. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', key);
    document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', key);
      document.body.classList.remove('no-scroll');
    };
  }, [onClose]);
  // The sheet stands in the visible part of the screen, so the keyboard never covers it.
  const view = useVisualViewport();
  const sheet = useRef<HTMLDivElement>(null);
  const keyboard = !!view && view.inset > 0;
  useEffect(() => {
    // When the keyboard comes up, the field you type in stays in sight.
    const el = document.activeElement;
    if (keyboard && el instanceof HTMLElement && sheet.current?.contains(el)) el.scrollIntoView({ block: 'nearest' });
  }, [keyboard, view?.height]);
  return createPortal(
    <div
      className={`sheet-layer${keyboard ? ' with-keyboard' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={view ? { top: view.top, height: view.height, bottom: 'auto' } : undefined}
    >
      <div className="dim" onClick={onClose} />
      <div className="sheet" ref={sheet}>
        <div className="grab" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="ibtn round" aria-label="Schließen" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** A short menu of actions from below; a destructive one asks once more. */
export function ActionSheet({
  title,
  actions,
  onClose,
}: {
  title: string;
  actions: { label: string; icon: string; danger?: string; run: () => void }[];
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState<number | null>(null);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="acts-list">
        {actions.map((a, k) =>
          confirm === k ? (
            <div key={a.label} className="confirm">
              <p>{a.danger}</p>
              <div className="confirm-row">
                <button type="button" className="btn" onClick={() => setConfirm(null)}>
                  Abbrechen
                </button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    onClose();
                    a.run();
                  }}
                >
                  {a.label}
                </button>
              </div>
            </div>
          ) : (
            <button
              key={a.label}
              type="button"
              className="act-row"
              onClick={() => {
                if (a.danger) setConfirm(k);
                else {
                  onClose();
                  a.run();
                }
              }}
            >
              <Icon name={a.icon} size={22} />
              {a.label}
            </button>
          ),
        )}
      </div>
    </Sheet>
  );
}

let toastTimer = 0;
/** A quiet message at the bottom for two seconds. */
export function toast(text: string): void {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('show'), 2200);
}

/** Inside a frame (the test version as a Claude artifact) files cannot be saved or shared. */
const framed = (() => {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
})();

/**
 * Saves text as a file; where the system can share files (phone), offers that first.
 * In the test version inside a frame, where both are blocked, the text is copied instead.
 */
export async function saveFile(name: string, text: string, type = 'text/markdown'): Promise<void> {
  if (framed) {
    // In Claude the page offers the file through the platform; the viewer confirms.
    const downloads = await window.claude?.use('downloads').catch(() => null);
    if (downloads) {
      try {
        await downloads.save({ filename: name, data: text });
        return;
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'declined' || code === 'rate_limited') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Kopiert. Füge es in eine Notiz oder Mail ein.');
    } catch {
      toast('Speichern ging hier nicht.');
    }
    return;
  }
  const file = new File([text], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fileName(title: string, ext: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^\w]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `${base || 'schreiber'}.${ext}`;
}

/** A switch with a line of explanation under its label (role switch, as on iOS). */
export function Switch({ on, label, hint, onChange }: { on: boolean; label: string; hint?: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="schalter" onClick={() => onChange(!on)}>
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <span className="tg" aria-hidden="true" />
    </button>
  );
}

/**
 * Gives a calendar file to the calendar. On iPhone and iPad Safari shows the events of a
 * text/calendar file at once, with „Alle hinzufügen“; elsewhere the file is saved or shared.
 */
export async function openCalendar(name: string, ics: string): Promise<void> {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (framed || !ios) return saveFile(name, ics, 'text/calendar');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  // In a window of its own, so the app stays where it was; „Fertig“ leads back.
  if (!window.open(url, '_blank')) await saveFile(name, ics, 'text/calendar');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
