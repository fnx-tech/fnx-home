export const DEFAULT_WIDGETS_BASE = 'https://fnx.tools/widgets/';

/** The store address a build uses. `VITE_WIDGETS_BASE` replaces the default; a non-https address needs `VITE_WIDGETS_PREVIEW=1`, and without it the build refuses it. */
export function resolveWidgetsBase(env: Record<string, unknown>): string {
  const set = typeof env.VITE_WIDGETS_BASE === 'string' ? env.VITE_WIDGETS_BASE.trim() : '';
  if (!set) return DEFAULT_WIDGETS_BASE;
  let url: URL;
  try {
    url = new URL(set);
  } catch {
    throw new Error(`VITE_WIDGETS_BASE is not an address: ${set}`);
  }
  const preview = env.VITE_WIDGETS_PREVIEW === '1';
  if (url.protocol !== 'https:' && !(preview && url.protocol === 'http:')) {
    throw new Error('VITE_WIDGETS_BASE must be an https address unless VITE_WIDGETS_PREVIEW=1 is set.');
  }
  return url.href.endsWith('/') ? url.href : `${url.href}/`;
}

export const WIDGETS_BASE = resolveWidgetsBase(import.meta.env);
