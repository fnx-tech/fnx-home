import { FENIX_STYLE_IDS, type FenixStyleId } from '@fenix/ui';

export type StyleId = FenixStyleId;

/** The owner's pick: the style the page is built in. */
export const DEFAULT_STYLE: StyleId = 'soft';

/** Where the choice is kept in the device store, and the version of its shape (a plain style id). */
export const STYLE_STORE_KEY = 'look.style';
export const STYLE_STORE_VERSION = 1;

export function isStyleId(value: unknown): value is StyleId {
  return FENIX_STYLE_IDS.some((id) => id === value);
}
