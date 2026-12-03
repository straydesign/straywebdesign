import { useCallback, useEffect, useRef, useState } from "react";
import type { SiteTextKey } from "@/lib/site-text/registry";
import { CHROME_SELECTOR, hostOf, isNavSpot, keyOf, placeCaret, spotAt } from "./spots";

/**
 * Click-to-edit for every spot on the page, by event delegation.
 *
 * Listeners sit on `window` in the capture phase so they run before the page's
 * own handlers: Escape must put the words back, not close the mobile menu, and
 * a click inside a question being edited must not open or close its answer.
 *
 * Words inside a link or button are left alone: the click is the page's.
 *
 * `onCommit` gets the key and the raw typed text, and answers with the words
 * the spot should now show. React re-renders the spot from state as well, but
 * the DOM is written here too: when the result equals what React last
 * rendered, React has nothing to patch and the typed text would stay.
 */
export function useSpotEditing(onCommit: (key: SiteTextKey, raw: string) => string) {
  const active = useRef<{ el: HTMLElement; original: string } | null>(null);
  const [editingEl, setEditingEl] = useState<HTMLElement | null>(null);
  // Read through a ref so `finish` keeps one identity: the listeners below are
  // attached once, and a save landing mid-edit does not close the open spot.
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  }, [onCommit]);

  const finish = useCallback(
    (mode: "commit" | "cancel") => {
      const cur = active.current;
      if (!cur) return;
      active.current = null;
      const key = keyOf(cur.el);
      const typed = cur.el.textContent ?? "";
      cur.el.removeAttribute("contenteditable");
      cur.el.textContent = mode === "commit" && key ? commit.current(key, typed) : cur.original;
      cur.el.blur();
      setEditingEl(null);
    },
    [],
  );

  const start = useCallback(
    (el: HTMLElement, point?: { x: number; y: number }) => {
      if (active.current?.el === el || isNavSpot(el)) return;
      finish("commit");
      active.current = { el, original: el.textContent ?? "" };
      el.setAttribute("contenteditable", "plaintext-only");
      // Browsers without plaintext-only report "inherit" here. Plain `true`
      // is safe: the paste handler below only ever inserts text.
      if (el.contentEditable !== "plaintext-only") el.setAttribute("contenteditable", "true");
      el.focus();
      placeCaret(el, point);
      setEditingEl(el);
    },
    [finish],
  );

  useEffect(() => {
    const inActive = (target: EventTarget | null) =>
      !!active.current && target instanceof Node && active.current.el.contains(target);

    const onClick = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Element) || target.closest(CHROME_SELECTOR)) return;
      const cur = active.current;
      if (cur) {
        // Typing a space inside a <summary> fires a click on it.
        const host = hostOf(cur.el);
        if (cur.el.contains(target) || host?.contains(target)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
      const spot = spotAt(target);
      if (!spot || !keyOf(spot) || isNavSpot(spot) || hostOf(spot)) return;
      e.preventDefault();
      e.stopPropagation();
      start(spot, { x: e.clientX, y: e.clientY });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!inActive(e.target)) return;
      // The page has its own shortcuts (section keys, the menu's Escape).
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        finish("commit");
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish("cancel");
      }
    };

    const stopKey = (e: KeyboardEvent) => {
      if (inActive(e.target)) e.stopPropagation();
    };

    const onPaste = (e: ClipboardEvent) => {
      if (!inActive(e.target)) return;
      e.preventDefault();
      const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\s+/g, " ");
      document.execCommand("insertText", false, text);
    };

    const onFocusOut = (e: FocusEvent) => {
      if (active.current && e.target === active.current.el) finish("commit");
    };

    window.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", stopKey, true);
    window.addEventListener("keypress", stopKey, true);
    window.addEventListener("paste", onPaste, true);
    window.addEventListener("focusout", onFocusOut, true);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", stopKey, true);
      window.removeEventListener("keypress", stopKey, true);
      window.removeEventListener("paste", onPaste, true);
      window.removeEventListener("focusout", onFocusOut, true);
    };
  }, [start, finish]);

  // Leaving the page (or edit mode) with a spot open keeps what was typed.
  useEffect(() => () => finish("commit"), [finish]);

  return { editingEl, start, finish };
}
