import { type ServerClient, serverClient } from '../../platform/server/client';
import { SERVER_BASE } from '../../platform/server/config';
import { ENDPOINTS } from '../../platform/server/endpoints';
import type { FavoriteSite } from './options';

/** What a site's page says about itself, from our page-info endpoint (FT-C5 a). */
export interface PageInfo {
  name?: string;
  icon?: string;
}

export interface PageInfoDeps {
  client?: ServerClient;
  /** False while our server's address is unset: the fixture's made-up title must not become a site's name. */
  configured?: boolean;
}

/**
 * The page's real title and icon link, or null when there is no server or the call fails (the name then stays the domain
 * and the icon the site's /favicon.ico). Sends only the address the visitor typed.
 */
export async function fetchPageInfo(
  address: string,
  { client = serverClient, configured = SERVER_BASE !== '' }: PageInfoDeps = {},
): Promise<PageInfo | null> {
  if (!configured) return null;
  const result = await client.call(ENDPOINTS.pageInfo, { query: { url: address } });
  if (!result.ok) return null;
  const { title, icon } = result.data;
  return { ...(title ? { name: title } : {}), ...(icon ? { icon } : {}) };
}

function parse(address: string): URL | null {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

/** The address as the visitor typed it, made into a full web address; null when it is not one. */
export function normalizeAddress(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const url = parse(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  // an address with a name and password in it is not one a visitor means to save
  if (!url?.hostname.includes('.') || url.username || url.password) return null;
  return url.href;
}

/** True when two addresses name the same page: scheme, a leading "www.", the host's letter case and a trailing slash are ignored. */
export function sameAddress(a: string, b: string): boolean {
  const key = (address: string) => {
    const url = parse(address);
    if (!url) return address.trim().toLowerCase();
    return `${url.hostname.replace(/^www\./, '')}${url.port}${url.pathname.replace(/\/+$/, '')}${url.search}${url.hash}`;
  };
  return key(a) === key(b);
}

/** The host without a leading "www.": a site's name until its page says better. */
export function domainOf(address: string): string {
  const host = parse(address)?.hostname ?? address;
  return host.replace(/^www\./, '');
}

/** A link target that is safe to put in `href`: web addresses only. */
export function safeHref(address: string): string {
  return parse(address)?.href ?? '#';
}

export function siteName(site: FavoriteSite, t: (key: string) => string): string {
  if (site.nameKey) return t(site.nameKey);
  return (site.name ?? '').trim() || domainOf(site.address);
}

/** The site's own /favicon.ico (FT-C5 a, FT-N1 a). */
export function defaultIcon(address: string): string | undefined {
  const url = parse(address);
  return url ? `${url.origin}/favicon.ico` : undefined;
}

/** An icon address the page may use: a full web address, or one file under /favicons/ (a single leading slash, never "//host"). */
export function isIconAddress(value: string): boolean {
  const text = value.trim();
  if (/^\/favicons\/[^/\\?#]+$/.test(text) && text !== '/favicons/..') return true;
  return parse(text) !== null;
}

/** The icon to draw: the visitor's address, else the one found, else the site's /favicon.ico. */
export function iconSrc(site: FavoriteSite): string | undefined {
  const custom = site.customIcon?.trim();
  const chosen = custom && isIconAddress(custom) ? custom : (site.icon ?? defaultIcon(site.address));
  if (!chosen) return undefined;
  return site.refreshed && parse(chosen) ? `${chosen}${chosen.includes('?') ? '&' : '?'}r=${site.refreshed}` : chosen;
}
