import { formatTimeAgo } from '@fenix/ui';
import type { Language } from '../../platform/language/languages';
import type { Visitor } from '../../platform/server/types';
import type { BrowserFacts } from '../../platform/visitor/browserFacts';

const PREFIX = 'card.internet-view.';

export interface InternetView {
  /** The address, or undefined while there is no answer yet or none could be had. */
  ip: string | undefined;
  /** The country's name in the page's language, then the city. */
  country: string | undefined;
  city: string | undefined;
  provider: string | undefined;
  browser: string;
  system: string;
  screen: string;
  language: string;
  timeZone: string;
  headers: { name: string; value: string }[];
  credit: string | undefined;
  /** "Updated 5 minutes ago", or the failure; undefined before any answer. */
  status: { updated: string | undefined; failed: string | undefined };
  words: Record<
    | 'ip'
    | 'place'
    | 'country'
    | 'city'
    | 'provider'
    | 'browser'
    | 'system'
    | 'screen'
    | 'language'
    | 'timeZone'
    | 'headers'
    | 'note'
    | 'copy'
    | 'copied'
    | 'none'
    | 'headerName'
    | 'headerValue',
    string
  >;
}

interface InternetViewInput {
  visitor: Visitor | undefined;
  savedAt: number | undefined;
  facts: BrowserFacts;
  now: number;
  hasFailed: boolean;
  language: Language;
  t: (key: string) => string;
}

/** A name in the page's language from the browser's own tables (CLDR), or the code when it knows none. */
function nameOf(type: 'region' | 'language', code: string, language: Language): string {
  try {
    return new Intl.DisplayNames([language], { type }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The words and values every size of the card shows (UI-K3c); a size picks the parts it needs. */
export function internetView({ visitor, savedAt, facts, now, hasFailed, language, t }: InternetViewInput): InternetView {
  const word = (key: string) => t(`${PREFIX}${key}`);
  // The credit is for the country, city and provider data; an answer with none of them has nothing to credit.
  const knowsPlace = Boolean(visitor?.country || visitor?.city?.trim() || visitor?.provider?.trim());
  return {
    ip: visitor?.ip,
    country: visitor?.country ? nameOf('region', visitor.country, language) : undefined,
    city: visitor?.city?.trim() || undefined,
    provider: visitor?.provider?.trim() || undefined,
    browser: facts.browser || word('unknown'),
    system: facts.system || word('unknown'),
    screen: facts.screen,
    language: nameOf('language', facts.language, language),
    timeZone: facts.timeZone,
    headers: visitor?.headers ?? [],
    credit: knowsPlace ? visitor?.credit : undefined,
    status: {
      updated: savedAt === undefined ? undefined : word('updated').replace('{when}', formatTimeAgo(savedAt, language, new Date(now))),
      failed: hasFailed ? word('failed') : undefined,
    },
    words: {
      ip: word('ip'),
      place: word('place'),
      country: word('country'),
      city: word('city'),
      provider: word('provider'),
      browser: word('browser'),
      system: word('system'),
      screen: word('screen'),
      language: word('language'),
      timeZone: word('time-zone'),
      headers: word('headers'),
      note: word('note'),
      copy: word('copy'),
      copied: word('copied'),
      none: word('none'),
      headerName: word('header-name'),
      headerValue: word('header-value'),
    },
  };
}
