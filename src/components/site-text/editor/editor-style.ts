/**
 * The marks edit mode draws on the public page, and the two status colours the
 * bar needs. Injected as a <style> by the lazy editor chunk and keyed off
 * attributes it sets on <html>, so none of this exists in a visitor's page or
 * stylesheet.
 *
 * Everything paints from the site's own tokens, which already follow the OS
 * light or dark setting. The three colours the palette has no token for are
 * declared here, once for each scheme.
 */
export const EDITOR_STYLE = `
:root { --st-changed: #b45309; --st-ok: #15803d; --st-warn: #b42318; }
@media (prefers-color-scheme: dark) {
  :root { --st-changed: #fcd34d; --st-ok: #86efac; --st-warn: #fda4af; }
}
html[data-st-edit] body { padding-bottom: var(--st-edit-bar-h, 120px); }
html[data-st-edit] [data-text-key] { border-radius: 3px; outline-offset: 3px; }
html[data-st-edit] [data-text-key]:not(:is(a[href], button, [role="button"], summary, label) [data-text-key]) { cursor: text; }
html[data-st-edit] [data-text-key]:hover,
html[data-st-spots] [data-text-key] { outline: 2px dashed var(--accent); }
/* A spot that differs from the original is marked in a second colour, but
   only where a plain spot would be marked too: with the switch off the page
   looks the way a visitor gets it. */
html[data-st-edit] [data-text-key][data-st-changed]:hover,
html[data-st-spots] [data-text-key][data-st-changed] { outline: 2px dashed var(--st-changed); }
/* Words in a link or button are not editable: no mark at all. Keep this
   after the two outline rules above; it wins on specificity and order. */
html[data-st-edit] :is(a[href], button, [role="button"]) [data-text-key] { outline: none; }
html[data-st-edit] [data-text-key][contenteditable] {
  outline: 2px solid var(--accent);
  background: var(--surface-card);
  cursor: text;
  -webkit-user-select: text;
  user-select: text;
}
html[data-st-edit] summary:has([contenteditable]) { -webkit-user-drag: none; }
html[data-st-edit] [data-text-key][contenteditable]:empty { display: inline-block; min-width: 0.6em; }
html[data-st-edit] [data-text-key][contenteditable]:empty::before { content: "\\200b"; }
`;
