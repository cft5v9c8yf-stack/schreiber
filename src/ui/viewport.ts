import { useEffect, useState } from 'react';

/**
 * The part of the screen that is really visible. On the iPhone and the iPad the keyboard
 * covers the page without making it smaller (the layout viewport stays); only the visual
 * viewport shrinks, and may be scrolled by offsetTop.
 */
function read() {
  const vv = window.visualViewport;
  if (!vv) return null;
  return { top: Math.round(vv.offsetTop), height: Math.round(vv.height), inset: Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) };
}

export function useVisualViewport() {
  const [view, setView] = useState(read);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setView(read());
    on();
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    return () => {
      vv.removeEventListener('resize', on);
      vv.removeEventListener('scroll', on);
    };
  }, []);
  return view;
}

/** How far the keyboard covers the page from below. */
export function useKeyboardInset(): number {
  return useVisualViewport()?.inset ?? 0;
}

/**
 * Keeps the line you write in above the tools. iOS scrolls the caret just above the keyboard,
 * which is under the tools; here it goes up by what they cover, once, without animation. The
 * same when the caret would be under the bar at the top.
 */
export function useCaretInView(root: { current: HTMLElement | null }, on: boolean) {
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let quiet = 0;
    const check = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const sel = document.getSelection();
        const r = root.current;
        if (!sel || !sel.rangeCount || !r || !sel.focusNode || !r.contains(sel.focusNode)) return;
        const range = sel.getRangeAt(0).cloneRange();
        range.collapse(false);
        let rect: DOMRect | null = range.getClientRects()[0] ?? null;
        if (!rect || !rect.height) {
          const n = sel.focusNode;
          const el = n.nodeType === 1 ? (n as Element) : n.parentElement;
          rect = el?.getBoundingClientRect() ?? null;
        }
        if (!rect) return;
        const vv = window.visualViewport;
        const top = (vv?.offsetTop ?? 0) + (document.querySelector('.ed-top')?.getBoundingClientRect().height ?? 60) + 8;
        // the tools above the keyboard; at the top (iPad) they belong to the bar there
        const tools = document.querySelector('.ed-tools:not(.oben)')?.getBoundingClientRect().top;
        const bottom = Math.min(tools ?? Infinity, vv ? vv.offsetTop + vv.height : window.innerHeight) - 16;
        if (bottom - top < rect.height + 8) return; // no room for a line (style panel on a phone held sideways)
        if (rect.bottom > bottom) window.scrollBy(0, rect.bottom - bottom);
        else if (rect.top < top) window.scrollBy(0, rect.top - top);
      });
    };
    // while the keyboard moves, wait until it stands
    const settled = () => {
      window.clearTimeout(quiet);
      quiet = window.setTimeout(check, 150);
    };
    const el = root.current;
    document.addEventListener('selectionchange', check);
    el?.addEventListener('input', check);
    window.visualViewport?.addEventListener('resize', settled);
    const first = window.setTimeout(check, 350);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(quiet);
      window.clearTimeout(first);
      document.removeEventListener('selectionchange', check);
      el?.removeEventListener('input', check);
      window.visualViewport?.removeEventListener('resize', settled);
    };
  }, [root, on]);
}

export function useMedia(q: string): boolean {
  const [hit, setHit] = useState(() => window.matchMedia?.(q).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(q);
    if (!mq) return;
    const on = () => setHit(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [q]);
  return hit;
}

/**
 * From the iPad on (not a phone held sideways): the tools of an editor stand in the bar at the top,
 * not above the keyboard. Measured by the device, not by the window: when the keyboard opens the
 * window of the iPad gets lower than a phone, and the tools would jump down to the keyboard.
 */
export function useTablet(): boolean {
  return useMedia('(min-width: 700px) and (min-device-width: 600px) and (min-device-height: 600px)');
}
