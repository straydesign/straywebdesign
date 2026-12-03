import type { Ref } from "react";

export type SaveStatus =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; message: string };

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-[9px] px-3.5 text-[14px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const QUIET = `${BUTTON} border border-border-strong bg-surface-card text-text-primary hover:bg-surface-sunken`;

function statusLine(count: number, status: SaveStatus): { text: string; tone: string } {
  if (status.kind === "error") return { text: status.message, tone: "text-[var(--st-warn)]" };
  if (status.kind === "saving") return { text: "Saving…", tone: "text-text-secondary" };
  if (count > 0) {
    return {
      text: `${count} ${count === 1 ? "change" : "changes"} not saved`,
      tone: "text-text-primary",
    };
  }
  if (status.kind === "saved") {
    return { text: "Saved. On the website within a minute.", tone: "text-[var(--st-ok)]" };
  }
  return { text: "Click any words to change them.", tone: "text-text-secondary" };
}

/**
 * The bar pinned to the bottom of the public page while the owner edits.
 * Painted from the site's own tokens, so it is light or dark with the OS like
 * the page under it. One row on a desktop, with the status line right beside
 * Save, the button it reports on. Save comes first; the two quieter buttons
 * sit a little apart from it. Between 640 and 1024 the status
 * line takes a row of its own under the controls, so it is never squeezed
 * into a narrow column. Three rows on a phone. Every control is at least
 * 44px tall.
 */
export function EditBar({
  barRef,
  count,
  status,
  showSpots,
  onToggleSpots,
  onSave,
  onUndoAll,
  onDone,
}: {
  barRef: Ref<HTMLDivElement>;
  count: number;
  status: SaveStatus;
  showSpots: boolean;
  onToggleSpots: () => void;
  onSave: () => void;
  onUndoAll: () => void;
  onDone: () => void;
}) {
  const line = statusLine(count, status);
  const busy = status.kind === "saving";

  return (
    <div
      ref={barRef}
      role="region"
      aria-label="Page editing"
      className="pointer-events-auto fixed inset-x-0 bottom-0 border-t border-border-strong bg-surface-card pb-[env(safe-area-inset-bottom)] font-body text-text-primary shadow-[0_-8px_24px_rgba(0,0,0,0.16)]"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2 sm:px-5">
        <button
          type="button"
          role="switch"
          aria-checked={showSpots}
          onClick={onToggleSpots}
          className="inline-flex min-h-11 items-center gap-2.5 rounded-[9px] text-[14px] font-medium text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span
            aria-hidden="true"
            className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
              showSpots ? "bg-accent" : "bg-border-strong"
            }`}
          >
            <span
              className={`absolute top-0.5 size-5 rounded-full bg-surface-card shadow transition-[left] ${
                showSpots ? "left-[18px]" : "left-0.5"
              }`}
            />
          </span>
          Show what I can change
        </button>

        <p
          role="status"
          data-st-status={status.kind}
          className={`min-w-0 basis-full text-[14px] font-medium leading-snug sm:order-last lg:order-none lg:flex-1 lg:basis-0 lg:text-right ${line.tone}`}
        >
          {line.text}
        </p>

        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <button
            type="button"
            onClick={onSave}
            disabled={count === 0 || busy}
            className={`${BUTTON} bg-accent px-5 text-accent-ink hover:bg-accent/90`}
          >
            Save
          </button>
          <button type="button" onClick={onUndoAll} disabled={count === 0 || busy} className={`${QUIET} sm:ml-4`}>
            Undo all
          </button>
          <button type="button" onClick={onDone} className={`${QUIET} ml-auto sm:ml-0`}>
            Done editing
          </button>
        </div>
      </div>
    </div>
  );
}
