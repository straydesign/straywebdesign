"use client";

import { useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { EDIT_PAGES_FLAG } from "@/lib/site-text/flag";

/*
 * Gate for editing the public pages in place. The gate is a few bytes in the
 * shared bundle, and the editor is a separate chunk that is only requested
 * when this browser carries the edit flag in localStorage. A visitor has no
 * flag, so there is no request, no markup and no outline. The flag alone turns nothing on: the editor chunk
 * asks the server who it is talking to before it shows anything.
 */
const SiteTextEditor = dynamic(() => import("./editor/SiteTextEditor"), { ssr: false });

function readFlag(): boolean {
  try {
    return window.localStorage.getItem(EDIT_PAGES_FLAG) === "1";
  } catch {
    // Storage blocked (private mode, strict settings): this browser cannot
    // carry the flag, so it is a visitor. Nothing to report.
    return false;
  }
}
/** The flag only changes by leaving the page, so there is nothing to listen to. */
const subscribe = () => () => {};

export function SiteTextEditorMount() {
  // Server and first client render say "no flag", so the HTML is the same
  // for everyone and the page stays static.
  const flagged = useSyncExternalStore(subscribe, readFlag, () => false);
  return flagged ? <SiteTextEditor /> : null;
}
