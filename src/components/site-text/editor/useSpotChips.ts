import { useEffect, useRef, useState } from "react";
import type { SiteTextKey } from "@/lib/site-text/registry";
import {
  CHROME_SELECTOR,
  SPOT_SELECTOR,
  hostOf,
  isNavSpot,
  isShowing,
  keyOf,
  spotAt,
} from "./spots";

export interface SpotChip {
  el: HTMLElement;
  key: SiteTextKey;
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Words inside a <summary> or <label>: they get a pencil, the click stays the host's. */
  inHost: boolean;
  changed: boolean;
  editing: boolean;
}

const sameChips = (a: SpotChip[], b: SpotChip[]) =>
  a.length === b.length &&
  a.every((x, i) => {
    const y = b[i];
    return (
      x.el === y.el &&
      x.top === y.top &&
      x.left === y.left &&
      x.right === y.right &&
      x.bottom === y.bottom &&
      x.changed === y.changed &&
      x.editing === y.editing
    );
  });

/**
 * Where the editor's chips go: one entry per spot that needs a control beside
 * it (a pencil for a question or a form label, "Put back the original" on a changed
 * spot, the Done/Cancel row on the spot being typed in).
 *
 * With `showAll` every such spot on screen gets its chip, which is what makes
 * the controls reachable on a phone. Without it only the spot under the
 * pointer does. The same pass stamps `data-st-changed` on changed spots for
 * the stylesheet.
 *
 * Measured on scroll and resize, plus a slow tick for everything else that
 * moves words (a section sliding in, an answer opening).
 */
export function useSpotChips({
  showAll,
  editingEl,
  isChanged,
}: {
  showAll: boolean;
  editingEl: HTMLElement | null;
  isChanged: (key: SiteTextKey) => boolean;
}): SpotChip[] {
  const [chips, setChips] = useState<SpotChip[]>([]);
  const hovered = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let frame = 0;

    const measure = () => {
      frame = 0;
      const next: SpotChip[] = [];
      document.querySelectorAll<HTMLElement>(SPOT_SELECTOR).forEach((el) => {
        if (el.closest(CHROME_SELECTOR)) return;
        const key = keyOf(el);
        if (!key) return;
        // Words in a link or button get no chip and no changed mark.
        if (isNavSpot(el)) return;
        const changed = isChanged(key);
        el.toggleAttribute("data-st-changed", changed);

        const editing = el === editingEl;
        const inHost = hostOf(el) !== null;
        if (!editing && !inHost && !changed) return;
        if (!editing && !showAll && el !== hovered.current) return;
        // The spot being typed in keeps its row even with every letter
        // deleted, when it has no width left to test.
        if (!editing && !isShowing(el)) return;
        const r = el.getBoundingClientRect();
        next.push({
          el,
          key,
          top: Math.round(r.top),
          bottom: Math.round(r.bottom),
          left: Math.round(r.left),
          right: Math.round(r.right),
          inHost,
          changed,
          editing,
        });
      });
      setChips((prev) => (sameChips(prev, next) ? prev : next));
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    const setHovered = (spot: HTMLElement | null) => {
      if (spot === hovered.current) return;
      hovered.current = spot;
      schedule();
    };
    const onPointerOver = (e: PointerEvent) => {
      // Moving from the words onto their own chip keeps the chip there.
      if (e.target instanceof Element && e.target.closest(CHROME_SELECTOR)) return;
      setHovered(spotAt(e.target));
    };
    // The pointer left the window: nothing is under it any more.
    const onPointerLeave = () => setHovered(null);

    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("pointerover", onPointerOver, true);
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    const tick = window.setInterval(schedule, 400);
    schedule();
    return () => {
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pointerover", onPointerOver, true);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.clearInterval(tick);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [showAll, editingEl, isChanged]);

  // Edit mode ending must not leave its marks on the public page.
  useEffect(
    () => () => {
      document
        .querySelectorAll("[data-st-changed]")
        .forEach((el) => el.removeAttribute("data-st-changed"));
    },
    [],
  );

  return chips;
}
