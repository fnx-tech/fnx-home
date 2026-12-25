import { type BrowserType, Button, Item, ItemActions, ItemContent, ItemGroup, ItemTitle, Text } from '@fenix/ui';
import type { Language } from '../../platform/language/languages';
import { readVisitorBrowser } from '../pages/browsers';
import { availableStoreLinks, STORE_LINKS, type StoreKind } from './storeLinks';
import { setHomeWords } from './words';

export interface SetHomeSectionProps {
  language: Language;
  /** Defaults to `STORE_LINKS`; tests pass links. */
  links?: Readonly<Partial<Record<StoreKind, string>>>;
  /** The visitor's browser kind; defaults to the one Fenix detects. Tests pass it. */
  browser?: BrowserType;
}

/** The settings section: links to the extension page and the homepage page, and the extension's store links, each shown only once set. */
export function SetHomeSection({ language, links = STORE_LINKS, browser }: SetHomeSectionProps) {
  const w = setHomeWords(language);
  const stores = availableStoreLinks(links);
  const mine = readVisitorBrowser(browser).extension;
  const extensionFirst = mine !== null && stores.some((store) => store.kind === mine);
  const extension = (
    <Button asChild variant="outline">
      <a href="/extension">{w('sethome.section.extension.page')}</a>
    </Button>
  );
  const home = (
    <Button asChild variant={extensionFirst ? 'outline' : 'solid'} tone={extensionFirst ? undefined : 'primary'}>
      <a href="/make-home">{w('sethome.section.home.page')}</a>
    </Button>
  );

  return (
    <div className="flex flex-col items-start gap-3">
      <Text tone="muted">{w('sethome.section.lead')}</Text>
      <div className="flex flex-wrap gap-2">
        {extensionFirst ? extension : home}
        {extensionFirst ? home : extension}
      </div>
      {stores.length > 0 && (
        <>
          <Text tone="muted">{w('sethome.section.extension')}</Text>
          <ItemGroup className="w-full">
            {stores.map(({ kind, href }) => (
              <Item key={kind} variant="outline">
                <ItemContent>
                  <ItemTitle>{w(`sethome.store.${kind}`)}</ItemTitle>
                </ItemContent>
                <ItemActions>
                  <Button asChild variant="outline">
                    <a href={href} target="_blank" rel="noreferrer">
                      {w('sethome.store.get')}
                    </a>
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </>
      )}
    </div>
  );
}
