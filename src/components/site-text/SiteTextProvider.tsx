"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { resolveSiteText, type SiteTextKey } from "@/lib/site-text/registry";

/**
 * Holds the public pages' wording for every `<T>` under the root layout.
 *
 * Three layers, read newest first:
 *   draft      what the owner has typed and not saved ("" = back to default)
 *   committed  what this browser saved since the page loaded
 *   saved      what the server rendered with (from the store)
 *
 * For a visitor only `saved` is ever filled: the other two stay empty objects
 * and nothing here runs after the first render. The editing tools live in a
 * separate lazy chunk and reach this state through `useSiteTextEditing`.
 */

type Layer = Readonly<Record<string, string>>;
type LayerUpdate = (prev: Layer) => Layer;

export interface SiteTextEditing {
  saved: Layer;
  committed: Layer;
  draft: Layer;
  /** True once the owner check has passed and the editor is on the page. */
  editing: boolean;
  setDraft: (update: LayerUpdate) => void;
  setCommitted: (update: LayerUpdate) => void;
  setEditing: (on: boolean) => void;
}

const EMPTY: Layer = Object.freeze({});
const noop = () => {};

const SiteTextContext = createContext<SiteTextEditing>({
  saved: EMPTY,
  committed: EMPTY,
  draft: EMPTY,
  editing: false,
  setDraft: noop,
  setCommitted: noop,
  setEditing: noop,
});

export function SiteTextProvider({ saved, children }: { saved: Layer; children: ReactNode }) {
  const [committed, setCommitted] = useState<Layer>(EMPTY);
  const [draft, setDraft] = useState<Layer>(EMPTY);
  const [editing, setEditing] = useState(false);

  const value = useMemo<SiteTextEditing>(
    () => ({ saved, committed, draft, editing, setDraft, setCommitted, setEditing }),
    [saved, committed, draft, editing],
  );
  return <SiteTextContext.Provider value={value}>{children}</SiteTextContext.Provider>;
}

/** Everything the editor needs. Components that only show words use `useSiteText`. */
export function useSiteTextEditing(): SiteTextEditing {
  return useContext(SiteTextContext);
}

/** `t("home.hero.h1.1")` → the wording to show right now. For alt text, sorting
 *  and anything else that needs the string instead of an element. */
export function useSiteText(): (key: SiteTextKey) => string {
  const { draft, committed, saved } = useContext(SiteTextContext);
  return useCallback(
    (key: SiteTextKey) => resolveSiteText(key, draft, committed, saved),
    [draft, committed, saved],
  );
}

/**
 * One editable piece of wording: `<T k="home.hero.h1.1" />`.
 *
 * Renders the owner's saved words, or the default from the registry, inside a
 * bare span. The span carries `data-text-key` and nothing else: no class, no
 * style, so a visitor's page looks and measures the same as plain text. Works
 * from server and client components alike.
 */
export function T({ k }: { k: SiteTextKey }) {
  const t = useSiteText();
  return <span data-text-key={k}>{t(k)}</span>;
}
