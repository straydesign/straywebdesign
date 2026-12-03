import type { MouseEvent as ReactMouseEvent } from "react";
import { Pencil, Undo2 } from "lucide-react";
import type { SiteTextKey } from "@/lib/site-text/registry";
import type { SpotChip } from "./useSpotChips";

const PILL =
  "pointer-events-auto inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border-strong bg-surface-card px-3 text-[13px] font-semibold text-text-primary shadow-[0_2px_10px_rgba(0,0,0,0.35)] hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const CORNER =
  "pointer-events-auto absolute inline-flex items-center justify-center rounded-full border border-border-strong bg-surface-card text-text-primary shadow-[0_2px_10px_rgba(0,0,0,0.35)] hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** A press on a chip must not blur the words being typed: blur commits them,
 *  and Cancel would then have nothing to cancel. */
const keepFocus = (e: ReactMouseEvent) => e.preventDefault();

const ROW_H = 40;
const EDGE = 8;

/**
 * The small controls that float beside spots. Positioned in viewport pixels
 * inside the editor's fixed layer, never inserted into the page's own markup:
 * a button cannot live inside the <summary> or <label> whose words it edits.
 */
export function SpotChips({
  chips,
  barHeight,
  onEdit,
  onPutBack,
  onDone,
  onCancel,
}: {
  chips: SpotChip[];
  barHeight: number;
  onEdit: (el: HTMLElement) => void;
  onPutBack: (key: SiteTextKey) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const vw = window.innerWidth;
  const floor = window.innerHeight - barHeight;
  // Corner buttons sit just outside the words so they never cover a letter.
  // Finger-sized on a touch screen, smaller under a mouse.
  const corner = window.matchMedia("(pointer: coarse)").matches ? 32 : 26;
  const cornerTop = (chip: SpotChip) => Math.max(EDGE / 2, chip.top - corner + 5);

  return (
    <>
      {chips.map((chip, i) => {
        const rowWidth = chip.changed ? 340 : 160;
        // Above the words when there is room: headings have air over them,
        // and a row underneath covers the next line of the same heading.
        const above = chip.top - ROW_H - 6 >= EDGE;
        const fitsBelow = chip.bottom + 6 + ROW_H <= floor;
        const rowTop = above || !fitsBelow ? Math.max(EDGE, chip.top - ROW_H - 6) : chip.bottom + 6;
        const rowLeft = Math.max(EDGE, Math.min(chip.left, vw - rowWidth - EDGE));

        return (
          <div key={`${chip.key}-${i}`}>
            {chip.inHost && !chip.editing && (
              <button
                type="button"
                aria-label="Change these words"
                data-st-pencil={chip.key}
                onClick={() => onEdit(chip.el)}
                style={{
                  top: cornerTop(chip),
                  left: Math.max(EDGE / 2, Math.min(chip.right - 5, vw - corner - EDGE / 2)),
                  width: corner,
                  height: corner,
                }}
                className={CORNER}
              >
                <Pencil aria-hidden="true" className="size-3.5" />
              </button>
            )}
            {/* A changed spot at rest gets a corner button, not the worded
                pill: the pill is wide enough to cover the next line of the
                page. The words are on its label, its tooltip, and on the pill
                in the row that opens when the spot is being typed in. */}
            {chip.changed && !chip.editing && (
              <button
                type="button"
                aria-label="Put back the original"
                title="Put back the original"
                data-st-putback={chip.key}
                onClick={() => onPutBack(chip.key)}
                style={{
                  top: cornerTop(chip),
                  left: Math.max(EDGE / 2, chip.left - corner + 5),
                  width: corner,
                  height: corner,
                }}
                className={CORNER}
              >
                <Undo2 aria-hidden="true" className="size-3.5" />
              </button>
            )}
            {chip.editing && (
              <div
                style={{ top: rowTop, left: rowLeft }}
                className="absolute flex max-w-[calc(100vw-16px)] flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={onDone}
                  className={`${PILL} border-accent bg-accent text-accent-ink hover:bg-accent`}
                >
                  Done
                </button>
                <button type="button" onMouseDown={keepFocus} onClick={onCancel} className={PILL}>
                  Cancel
                </button>
                {chip.changed && (
                  <button
                    type="button"
                    data-st-putback={chip.key}
                    onMouseDown={keepFocus}
                    onClick={() => onPutBack(chip.key)}
                    className={PILL}
                  >
                    <Undo2 aria-hidden="true" className="size-3.5" />
                    Put back the original
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
