import { Badge, type BrowserType, Card, CardContent, Heading, Tabs, TabsContent, TabsList, TabsTrigger } from '@fenix/ui';
import { useState } from 'react';
import { useLanguage } from '../../platform/language/useLanguage';
import { titleWithSite } from '../../platform/pageHead/headText';
import { usePageHead } from '../../platform/pageHead/usePageHead';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import type { StoreKind } from '../set-home/storeLinks';
import { Advantages } from './Advantages';
import { BROWSER_NAME, EXTENSION_BROWSERS, isExtensionBrowser, readVisitorBrowser } from './browsers';
import { ExtensionInstall } from './ExtensionInstall';
import { NoExtension } from './NoExtension';
import { orderedBrowsers } from './orderedBrowsers';
import { SkyPage } from './SkyPage';
import { pagesWords } from './words';

export interface ExtensionPageProps {
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  /** Defaults to the visitor's browser. */
  browser?: BrowserType;
  /** Defaults to `STORE_LINKS`; tests pass links. */
  links?: Readonly<Partial<Record<StoreKind, string>>>;
}

/**
 * `/extension`: the reasons both pages share, then what only the extension adds, written on the sky; installing is a
 * card beside them (under them on a phone). A visitor whose browser has no extension is told so, with the way to the homepage page.
 */
export function ExtensionPage({ store, browser, links }: ExtensionPageProps) {
  const { language } = useLanguage({ store });
  const t = pagesWords(language);
  usePageHead({ path: '/extension', title: titleWithSite(t('pages.ext.title'), t('pages.site.name')), description: t('pages.ext.lead') });
  const visitor = readVisitorBrowser(browser);
  const yours = visitor.extension;
  const [shown, setShown] = useState(yours ?? 'chrome');
  return (
    <SkyPage
      t={t}
      store={store}
      title={t('pages.ext.title')}
      lead={t('pages.ext.lead')}
      onPlate={
        <div className="pt-3">
          <Advantages t={t} />
        </div>
      }
      aside={
        <Card>
          <CardContent className="gap-4">
            {visitor.guide && !yours ? <NoExtension browser={visitor.guide} phone={visitor.phone} t={t} /> : null}
            <Heading as="h2" size="group" badge={shown === yours ? <Badge tone="primary">{t('pages.browser.yours')}</Badge> : undefined}>
              {t('pages.ext.install', { browser: t(BROWSER_NAME[shown]) })}
            </Heading>
            <Tabs
              value={shown}
              onValueChange={(next) => {
                if (isExtensionBrowser(next)) setShown(next);
              }}
              variant="pill"
              size="md"
            >
              <TabsList aria-label={t('pages.browser.pick')}>
                {orderedBrowsers(EXTENSION_BROWSERS, yours).map((one) => (
                  <TabsTrigger key={one} value={one}>
                    {t(BROWSER_NAME[one])}
                  </TabsTrigger>
                ))}
              </TabsList>
              {EXTENSION_BROWSERS.map((one) => (
                <TabsContent key={one} value={one}>
                  <ExtensionInstall browser={one} t={t} links={links} />
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>
      }
    />
  );
}
