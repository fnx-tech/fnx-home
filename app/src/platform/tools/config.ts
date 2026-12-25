/**
 * The address of the site the tools are served from; each tool opens at this address plus its own path.
 * `VITE_TOOLS_SITE` replaces it for one mode (`.env.development.local`, `.env.test`). Empty means the homepage's own site.
 */
export const TOOLS_SITE: string = import.meta.env.VITE_TOOLS_SITE ?? 'https://local.fnx.tools';
