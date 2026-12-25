import { addressOf, type PageHead } from './headText';

function setMeta(selector: string, attribute: string, value: string) {
  document.head.querySelector(selector)?.setAttribute(attribute, value);
}

/** Writes the page's own title, description, canonical and `og:*` into the document head; a tag the page does not have is left out. */
export function applyPageHead({ path, title, description }: PageHead): void {
  document.title = title;
  setMeta('meta[name="description"]', 'content', description);
  setMeta('meta[property="og:title"]', 'content', title);
  setMeta('meta[property="og:description"]', 'content', description);
  setMeta('meta[property="og:url"]', 'content', addressOf(path));
  setMeta('link[rel="canonical"]', 'href', addressOf(path));
}
