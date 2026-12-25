import { Badge, type BrowserType, Card, CardContent, Heading, Tabs, TabsContent, TabsList, TabsTrigger } from '@fenix/ui';
import { useState } from 'react';
import { useLanguage } from '../../platform/language/useLanguage';
import { titleWithSite } from '../../platform/pageHead/headText';
import { usePageHead } from '../../platform/pageHead/usePageHead';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { AddressField } from './AddressField';
import { BROWSER_NAME, GUIDE_BROWSERS, isGuideBrowser, REASONS, readVisitorBrowser } from './browsers';
import { HomeSteps } from './HomeSteps';
import { orderedBrowsers } from './orderedBrowsers';
import { ReasonList } from './ReasonList';
import { SkyPage } from './SkyPage';
import { pagesWords } from './words';

export interface MakeHomePageProps {
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  /** Defaults to the visitor's browser. */
  browser?: BrowserType;
}

/**
 * `/make-home`: the title, the reasons both pages share and the address to copy are written on the sky; the steps are a
 * card beside them (under them on a phone). The visitor's browser is the first tab; where it has no homepage setting
 * (a phone's Safari, Firefox or Edge) its tab holds the steps that add the page to the home screen.
 */
export function MakeHomePage({ store, browser }: MakeHomePageProps) {
  const { language } = useLanguage({ store });
  const t = pagesWords(language);
  usePageHead({ path: '/make-home', title: titleWithSite(t('pages.home.title'), t('pages.site.name')), description: t('pages.home.lead') });
  const visitor = readVisitorBrowser(browser);
  const yours = visitor.guide;
  const [shown, setShown] = useState(yours ?? 'chrome');
  return (
    <SkyPage
      t={t}
      store={store}
      title={t('pages.home.title')}
      lead={t('pages.home.lead')}
      onPlate={
        <div className="flex flex-col gap-7 pt-3">
          <ReasonList items={REASONS} t={t} large />
          <AddressField t={t} />
        </div>
      }
      aside={
        <Card>
          <CardContent className="gap-4">
            <Heading as="h2" size="group" badge={shown === yours ? <Badge tone="primary">{t('pages.browser.yours')}</Badge> : undefined}>
              {t('pages.home.steps', { browser: t(BROWSER_NAME[shown]) })}
            </Heading>
            <Tabs
              value={shown}
              onValueChange={(next) => {
                if (isGuideBrowser(next)) setShown(next);
              }}
              variant="pill"
              size="md"
              width="wide"
            >
              <TabsList aria-label={t('pages.browser.pick')}>
                {orderedBrowsers(GUIDE_BROWSERS, yours).map((one) => (
                  <TabsTrigger key={one} value={one}>
                    {t(BROWSER_NAME[one])}
                  </TabsTrigger>
                ))}
              </TabsList>
              {GUIDE_BROWSERS.map((one) => (
                <TabsContent key={one} value={one}>
                  <HomeSteps browser={one} t={t} homeScreen={one === yours ? visitor.homeScreen : null} />
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>
      }
    />
  );
}
