/**
 * Measuring for the pulpit sheet: an invisible A5 page with the same styles as the printed one.
 * Gives paginate() the height of the text area, of one line, of each block, and the split
 * that fits a given height (between sentences, failing that between words).
 */
import { cutCount, splitBlock, type KBlock, type PaginateOptions } from './kanzel';

export function blockHtml(b: KBlock): string {
  switch (b.kind) {
    case 'h2':
      return `<h2>${b.html}</h2>`;
    case 'h3':
      return `<h3>${b.html}</h3>`;
    case 'h4':
      return `<h4>${b.html}</h4>`;
    case 'list':
      return b.html;
    case 'title':
      return b.html;
    default:
      return `<p class="${b.kind}">${b.html}</p>`;
  }
}

/**
 * Builds the measuring page inside `host` (which carries the classes for size and margin),
 * and returns what paginate needs. `first` is the head of the first page, for its height.
 */
export function measurer(host: HTMLElement): PaginateOptions & { done: () => void } {
  const page = document.createElement('div');
  page.className = 'kz-page';
  page.setAttribute('aria-hidden', 'true');
  page.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;';
  page.innerHTML =
    '<div class="kz-head"><span>Teil</span><b>1<small> / 1</small></b></div><div class="kz-body"></div><div class="kz-foot"><span>Fuß</span><i>weiter</i></div>';
  host.appendChild(page);
  const body = page.querySelector('.kz-body') as HTMLElement;
  const height = body.getBoundingClientRect().height;

  const cache = new Map<string, number>();
  const measureHtml = (html: string) => {
    const hit = cache.get(html);
    if (hit !== undefined) return hit;
    const w = document.createElement('div');
    // flow-root: the margins of the block count into its height.
    w.style.display = 'flow-root';
    w.innerHTML = html;
    body.appendChild(w);
    const h = w.getBoundingClientRect().height;
    w.remove();
    cache.set(html, h);
    return h;
  };
  const measure = (b: KBlock) => measureHtml(blockHtml(b));
  const line = measureHtml('<p class="p">Wort</p>');
  // Two lines of a paragraph: `line` carries the paragraph's margin, 2 × line would ask for more.
  const twoLines = measureHtml('<p class="p">Wort<br>Wort</p>');

  const split = (b: KBlock, room: number): [KBlock, KBlock] | null => {
    for (const words of [false, true]) {
      if (words && b.kind === 'list') break;
      const n = cutCount(b, words);
      // The largest first part that fits: the parts grow with the cut, so search by halves.
      let lo = 0;
      let hi = n - 1;
      let best: [KBlock, KBlock] | null = null;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const parts = splitBlock(b, mid, words);
        if (parts && measure(parts[0]) <= room) {
          best = parts;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      // At least two lines on either side, else it is no help to split.
      if (best && measure(best[0]) >= twoLines - 1 && measure(best[1]) >= line - 1) return best;
    }
    return null;
  };
  return { height, line, measure, split, done: () => page.remove() };
}
