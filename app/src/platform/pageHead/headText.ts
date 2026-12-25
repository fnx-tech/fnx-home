/** The address the site answers at; a page's canonical and `og:url` are this plus its path. */
export const SITE_ADDRESS = 'https://fnx.tools';

export interface PageHead {
  /** The page's path: "/" or "/about". */
  path: string;
  title: string;
  description: string;
}

/** The page's full address; the start page has a trailing slash, the other pages none. */
export function addressOf(path: string): string {
  return path === '/' ? `${SITE_ADDRESS}/` : `${SITE_ADDRESS}${path}`;
}

/** A page's title: its own name, then the site's, unless the name already holds it. */
export function titleWithSite(title: string, site: string): string {
  return title.includes(site) ? title : `${title} | ${site}`;
}
