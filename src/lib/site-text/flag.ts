/**
 * Browser storage keys for editing the public pages in place. Their own file
 * with no imports: the layout's gate and the lazy editor need the same strings.
 */

/** localStorage. "1" while the owner has page editing switched on. */
export const EDIT_PAGES_FLAG = 'stray-edit-pages';

/** localStorage. "0" when the owner turned the dashed outlines off. */
export const EDIT_PAGES_SPOTS = 'stray-edit-pages-spots';

/** sessionStorage. Unsaved wording, so a reload does not lose it. */
export const EDIT_PAGES_DRAFT = 'stray-edit-pages-draft';
