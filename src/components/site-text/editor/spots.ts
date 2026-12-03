import { isSiteTextKey, type SiteTextKey } from "@/lib/site-text/registry";

/**
 * DOM helpers for the in-place editor. A "spot" is the span a `<T>` renders.
 * The editor never wraps or re-renders spots: it finds them in the page by
 * attribute, so the public markup is the same with editing on or off.
 */

export const SPOT_SELECTOR = "[data-text-key]";
/** The editor's own bar and chips. Clicks inside it are never page clicks. */
export const CHROME_SELECTOR = "[data-st-edit-root]";
/** Links, buttons and menu items are for getting around (Tom 12-03). Words
 *  inside one are not editable in place: a click goes where it always goes,
 *  with edit mode carried along. No pencil, no outline, no text cursor. */
const NAV_SELECTOR = "a[href], button, [role='button']";
/** A click here opens or focuses something but leaves the page where it is.
 *  The words keep that click, and a pencil chip edits them. */
const HOST_SELECTOR = "summary, label";

export function spotAt(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element) || target.closest(CHROME_SELECTOR)) return null;
  const el = target.closest(SPOT_SELECTOR);
  return el instanceof HTMLElement ? el : null;
}

export function isNavSpot(spot: Element): boolean {
  return spot.closest(NAV_SELECTOR) !== null;
}

export function hostOf(spot: Element): Element | null {
  return spot.closest(HOST_SELECTOR);
}

export function keyOf(spot: HTMLElement): SiteTextKey | null {
  const key = spot.dataset.textKey;
  return isSiteTextKey(key) ? key : null;
}

/**
 * Really in front of the owner: on screen, with size, not faded out (a section
 * that has not slid in yet) and not covered. The cover test matters on a
 * phone, where the open menu sits over the page and a chip for words behind
 * it would float on top of the menu.
 */
export function isShowing(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  if (r.bottom < 0 || r.top > window.innerHeight) return false;
  if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
  // Probe the first line box: the union box of wrapped words can have a
  // centre that lies outside the words themselves.
  const line = el.getClientRects()[0] ?? r;
  const x = Math.min(Math.max(line.left + line.width / 2, 0), window.innerWidth - 1);
  const y = Math.min(Math.max(line.top + line.height / 2, 0), window.innerHeight - 1);
  const top = document.elementFromPoint(x, y);
  return !!top && (el.contains(top) || !!top.closest(CHROME_SELECTOR));
}

type CaretDocument = Document & {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

/** Put the typing caret where the owner clicked, or at the end of the words. */
export function placeCaret(el: HTMLElement, point?: { x: number; y: number }): void {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);

  if (point) {
    const doc = document as CaretDocument;
    const pos = doc.caretPositionFromPoint?.(point.x, point.y);
    const hit = pos
      ? { node: pos.offsetNode, offset: pos.offset }
      : (() => {
          const r = doc.caretRangeFromPoint?.(point.x, point.y);
          return r ? { node: r.startContainer, offset: r.startOffset } : null;
        })();
    if (hit && el.contains(hit.node)) {
      range.setStart(hit.node, hit.offset);
      range.collapse(true);
    }
  }
  selection.removeAllRanges();
  selection.addRange(range);
}
