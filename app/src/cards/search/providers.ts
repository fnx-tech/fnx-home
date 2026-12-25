import type { Language } from '../../platform/language/languages';

export interface SearchProvider {
  id: string;
  /** The provider's search address up to the query's value; the encoded words are appended. */
  address: string;
  /** Wikipedia only: the address used on the Arabic page (the other languages use `address`). */
  addressAr?: string;
  /** The shipped icon, saved under public/favicons/<domain>.<ext> (app/scripts/fetch-favicons.mjs, or curl for the later ones; see SOURCES.md there). */
  icon: string;
}

const FAVICONS = '/favicons/';
const icon = (file: string) => `${FAVICONS}${file}`;

const GOOGLE: SearchProvider = { id: 'google', address: 'https://www.google.com/search?q=', icon: icon('google.com.ico') };

export const PROVIDERS: readonly SearchProvider[] = [
  GOOGLE,
  { id: 'bing', address: 'https://www.bing.com/search?q=', icon: icon('bing.com.ico') },
  { id: 'duckduckgo', address: 'https://duckduckgo.com/?q=', icon: icon('duckduckgo.com.ico') },
  { id: 'brave', address: 'https://search.brave.com/search?q=', icon: icon('search.brave.com.png') },
  { id: 'yahoo', address: 'https://search.yahoo.com/search?p=', icon: icon('search.yahoo.com.ico') },
  { id: 'yandex', address: 'https://yandex.com/search/?text=', icon: icon('yandex.com.ico') },
  { id: 'ecosia', address: 'https://www.ecosia.org/search?q=', icon: icon('ecosia.org.ico') },
  { id: 'startpage', address: 'https://www.startpage.com/sp/search?query=', icon: icon('startpage.com.ico') },
  { id: 'qwant', address: 'https://www.qwant.com/?q=', icon: icon('qwant.com.ico') },
  { id: 'baidu', address: 'https://www.baidu.com/s?wd=', icon: icon('baidu.com.ico') },
  { id: 'perplexity', address: 'https://www.perplexity.ai/search?q=', icon: icon('www.perplexity.ai.ico') },
  { id: 'chatgpt', address: 'https://chatgpt.com/?q=', icon: icon('chatgpt.com.ico') },
  { id: 'youtube', address: 'https://www.youtube.com/results?search_query=', icon: icon('youtube.com.ico') },
  {
    id: 'wikipedia',
    address: 'https://en.wikipedia.org/w/index.php?search=',
    addressAr: 'https://ar.wikipedia.org/w/index.php?search=',
    icon: icon('wikipedia.org.ico'),
  },
  { id: 'scholar', address: 'https://scholar.google.com/scholar?q=', icon: icon('scholar.google.com.ico') },
];

/** An unknown or missing id falls back to Google. */
export function providerById(id: string | undefined): SearchProvider {
  return PROVIDERS.find((p) => p.id === id) ?? GOOGLE;
}

export function searchAddress(provider: SearchProvider, words: string, language: Language = 'en'): string {
  const base = language === 'ar' ? (provider.addressAr ?? provider.address) : provider.address;
  return base + encodeURIComponent(words);
}
