"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EDIT_PAGES_DRAFT, EDIT_PAGES_FLAG, EDIT_PAGES_SPOTS } from "@/lib/site-text/flag";
import { SITE_TEXT_DEFAULTS, resolveSiteText, type SiteTextKey } from "@/lib/site-text/registry";
import { cleanSiteText, keepKnownSiteText } from "@/lib/site-text/rules";
import { useSiteTextEditing } from "../SiteTextProvider";
import { EditBar, type SaveStatus } from "./EditBar";
import { EDITOR_STYLE } from "./editor-style";
import { checkOwner, saveChanges } from "./save";
import { SpotChips } from "./SpotChips";
import { useSpotChips } from "./useSpotChips";
import { useSpotEditing } from "./useSpotEditing";

type Layer = Readonly<Record<string, string>>;
const without = (layer: Layer, key: string): Layer =>
  Object.fromEntries(Object.entries(layer).filter(([k]) => k !== key));

/**
 * In-place wording editor for the public pages. This whole file is a lazy
 * chunk: it loads only in a browser that carries the edit flag, and shows
 * nothing until the server confirms the owner's session.
 */
export default function SiteTextEditor() {
  const [owner, setOwner] = useState(false);

  useEffect(() => {
    let live = true;
    checkOwner().then((answer) => {
      if (!live) return;
      // A browser the server refuses drops the flag, so it stops asking on every page.
      if (answer === "refused") window.localStorage.removeItem(EDIT_PAGES_FLAG);
      setOwner(answer === "owner");
    });
    return () => {
      live = false;
    };
  }, []);

  return owner ? <EditSession /> : null;
}

function EditSession() {
  const { saved, committed, draft, setDraft, setCommitted, setEditing } = useSiteTextEditing();
  // This chunk never renders on the server, so storage is safe to read here.
  const [showSpots, setShowSpots] = useState(
    () => window.localStorage.getItem(EDIT_PAGES_SPOTS) !== "0",
  );
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const [barHeight, setBarHeight] = useState(120);
  const restored = useRef(false);
  const barRef = useRef<HTMLDivElement>(null);

  /* ── page-level marks: on while this component is mounted, gone after ── */
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-st-edit", "");
    setEditing(true);
    return () => {
      html.removeAttribute("data-st-edit");
      html.style.removeProperty("--st-edit-bar-h");
      setEditing(false);
    };
  }, [setEditing]);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-st-spots", showSpots);
    return () => document.documentElement.removeAttribute("data-st-spots");
  }, [showSpots]);

  /* ── unsaved words survive a reload of this tab ──
     The write effect sits ABOVE the restore on purpose: on the first pass it
     runs before anything has been restored and must not wipe the stored
     draft with an empty one. */
  useEffect(() => {
    if (restored.current) window.sessionStorage.setItem(EDIT_PAGES_DRAFT, JSON.stringify(draft));
  }, [draft]);
  useEffect(() => {
    const raw = window.sessionStorage.getItem(EDIT_PAGES_DRAFT);
    if (raw) {
      let stored: unknown = null;
      try {
        stored = JSON.parse(raw);
      } catch {
        // Not JSON, so not ours to restore. The next write replaces it.
        stored = null;
      }
      const known =
        stored && typeof stored === "object"
          ? Object.fromEntries(
              Object.entries(stored as Record<string, unknown>).filter(
                (e): e is [string, string] =>
                  Object.hasOwn(SITE_TEXT_DEFAULTS, e[0]) && typeof e[1] === "string",
              ),
            )
          : {};
      setDraft((prev) => ({ ...known, ...prev }));
    }
    restored.current = true;
  }, [setDraft]);

  /* ── the bar's height lifts the page and the floating buttons above it ── */
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const observer = new ResizeObserver(() => {
      const h = Math.ceil(bar.getBoundingClientRect().height);
      setBarHeight(h);
      document.documentElement.style.setProperty("--st-edit-bar-h", `${h}px`);
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  /* ── editing ── */
  const applyTyped = useCallback(
    (key: SiteTextKey, raw: string): string => {
      const original = SITE_TEXT_DEFAULTS[key];
      const live = resolveSiteText(key, committed, saved);
      const typed = cleanSiteText(raw);
      // "" in the draft means "save this spot back to the original".
      const entry =
        typed === "" || typed === original
          ? live === original
            ? null
            : ""
          : typed === live
            ? null
            : typed;
      setDraft((prev) => (entry === null ? without(prev, key) : { ...prev, [key]: entry }));
      setStatus({ kind: "idle" });
      return entry === null ? live : entry === "" ? original : entry;
    },
    [committed, saved, setDraft],
  );

  const { editingEl, start, finish } = useSpotEditing(applyTyped);

  const isChanged = useCallback(
    (key: SiteTextKey) => resolveSiteText(key, draft, committed, saved) !== SITE_TEXT_DEFAULTS[key],
    [draft, committed, saved],
  );
  const chips = useSpotChips({ showAll: showSpots, editingEl, isChanged });

  const putBack = useCallback(
    (key: SiteTextKey) => {
      if (editingEl) finish("cancel");
      applyTyped(key, "");
    },
    [applyTyped, editingEl, finish],
  );

  const save = useCallback(async () => {
    const sending = draft;
    if (Object.keys(sending).length === 0) return;
    setStatus({ kind: "saving" });
    const result = await saveChanges(sending);
    if (!result.ok) {
      setStatus({ kind: "error", message: result.message });
      return;
    }
    const stored = keepKnownSiteText(result.text, SITE_TEXT_DEFAULTS);
    setCommitted((prev) => ({
      ...prev,
      ...Object.fromEntries(Object.keys(sending).map((k) => [k, stored[k] ?? ""])),
    }));
    // Anything typed while the save was in flight stays as a draft.
    setDraft((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([k, v]) => sending[k] !== v)),
    );
    setStatus({ kind: "saved" });
  }, [draft, setCommitted, setDraft]);

  const undoAll = useCallback(() => {
    finish("cancel");
    setDraft(() => ({}));
    setStatus({ kind: "idle" });
  }, [finish, setDraft]);

  const doneEditing = useCallback(() => {
    finish("commit");
    // Unsaved words stay in this tab's storage and come back when editing is
    // switched on again. The reload shows the page as a visitor gets it.
    window.localStorage.removeItem(EDIT_PAGES_FLAG);
    window.location.reload();
  }, [finish]);

  const toggleSpots = useCallback(() => {
    window.localStorage.setItem(EDIT_PAGES_SPOTS, showSpots ? "0" : "1");
    setShowSpots(!showSpots);
  }, [showSpots]);

  return createPortal(
    <div
      data-st-edit-root
      data-clarity-mask="true"
      className="pointer-events-none fixed inset-0 z-[90]"
    >
      <style>{EDITOR_STYLE}</style>
      <SpotChips
        chips={chips}
        barHeight={barHeight}
        onEdit={start}
        onPutBack={putBack}
        onDone={() => finish("commit")}
        onCancel={() => finish("cancel")}
      />
      <EditBar
        barRef={barRef}
        count={Object.keys(draft).length}
        status={status}
        showSpots={showSpots}
        onToggleSpots={toggleSpots}
        onSave={save}
        onUndoAll={undoAll}
        onDone={doneEditing}
      />
    </div>,
    document.body,
  );
}
