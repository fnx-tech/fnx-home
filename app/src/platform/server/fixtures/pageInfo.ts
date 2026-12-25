import type { PageInfo } from '../types';

/** The answer for any address asked about: a fixed title and icon on the same site. */
export function pageInfoFixture(url: string): PageInfo {
  return { version: 1, url, title: 'Example page', icon: new URL('/favicon.ico', url).href };
}
