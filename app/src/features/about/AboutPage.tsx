import { AboutDialog, Button, FenixLogo, Heading, Text, TOUCH_TARGET } from '@fenix/ui';
import { Info, X } from 'lucide-react';
import { useState } from 'react';
import { version as homeVersion } from '../../../package.json';
import { PageBackground } from '../../looks/background/PageBackground';
import { useBrandOverrides } from '../../looks/brand';
import { OnBackdrop } from '../../platform/cards/useBackdrop';
import { useLanguage } from '../../platform/language/useLanguage';
import { titleWithSite } from '../../platform/pageHead/headText';
import { usePageHead } from '../../platform/pageHead/usePageHead';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { CheckList } from './CheckList';
import { COMPANY, shortOf, TOOLS } from './links';
import { OpenSource } from './OpenSource';
import { type AboutT, type AboutWord, aboutWords } from './words';

const HOME_LINES: readonly AboutWord[] = ['about.home.start', 'about.home.widgets', 'about.home.device'];
const TOOLS_LINES: readonly AboutWord[] = ['about.tools.free', 'about.tools.browser', 'about.tools.card'];

interface ThingProps {
  title: string;
  address: string;
  /** Where the address leads; none when the reader is already there. */
  href?: string;
  lines: readonly AboutWord[];
  t: AboutT;
}

/** One of the two things: its name with its address beside it, then what it is for. */
function Thing({ title, address, href, lines, t }: ThingProps) {
  const shown = <bdi dir="ltr">{address}</bdi>;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Heading as="h2" size="subsection">
          {title}
        </Heading>
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className={TOUCH_TARGET}>
            <Text tone="primary-text" weight="semibold" underline>
              {shown}
            </Text>
            <span className="sr-only">{t('about.newTab')}</span>
          </a>
        ) : (
          <Text tone="muted" weight="semibold">
            {shown}
          </Text>
        )}
      </div>
      <CheckList items={lines} t={t} />
    </section>
  );
}

interface AboutPageProps {
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  /** The browser's preferred languages, for a first visit; tests pass them. */
  preferred?: readonly string[];
}

/**
 * `/about`: the page as the welcome draws it: the homepage's own sky behind, the site's name at the top, and Close, a link back home.
 * What the two things are is written on the sky; the way to build a widget (and the public code) is a
 * card beside it (under it on a phone). Versions opens Fenix's AboutDialog.
 */
export function AboutPage({ store, preferred }: AboutPageProps) {
  const { language, t: appT } = useLanguage({ store, preferred });
  useBrandOverrides({ store });
  const t = aboutWords(language);
  usePageHead({ path: '/about', title: titleWithSite(t('about.title'), appT('site.name')), description: t('about.lead') });
  const [versionsOpen, setVersionsOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col text-text">
      <PageBackground store={store} />
      <header className="flex items-start justify-between gap-4 px-4 pt-3">
        <OnBackdrop plate="flex items-center p-1">
          <Button asChild variant="ghost">
            <a href="/">
              <Text as="span" size="lg" weight="bold">
                {appT('site.name')}
              </Text>
            </a>
          </Button>
        </OnBackdrop>
        <OnBackdrop plate="flex items-center p-1">
          <Button asChild variant="ghost">
            <a href="/">
              <X aria-hidden />
              {t('about.close')}
            </a>
          </Button>
        </OnBackdrop>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pt-6 pb-10">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <OnBackdrop plate="flex flex-col gap-8 px-5 py-5">
            <div className="flex flex-col gap-3">
              <Heading as="h1" size="section">
                {t('about.title')}
              </Heading>
              <Text size="lg">{t('about.lead')}</Text>
            </div>
            <Thing title={t('about.home.title')} address="fnx.tools" lines={HOME_LINES} t={t} />
            <Thing title={t('about.tools.title')} address={shortOf(TOOLS)} href={TOOLS} lines={TOOLS_LINES} t={t} />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <a href={COMPANY} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4">
                <FenixLogo className="h-12 shrink-0" />
                <span className="flex flex-col">
                  <Text weight="semibold">{t('about.company')}</Text>
                  <Text tone="primary-text" underline>
                    <bdi dir="ltr">{shortOf(COMPANY)}</bdi>
                  </Text>
                </span>
                <span className="sr-only">{t('about.newTab')}</span>
              </a>
              <Button variant="ghost" size="sm" icon={Info} aria-haspopup="dialog" onClick={() => setVersionsOpen(true)}>
                {t('about.versions')}
              </Button>
            </div>
          </OnBackdrop>
          <OpenSource t={t} />
        </div>
      </main>
      <AboutDialog
        open={versionsOpen}
        onOpenChange={setVersionsOpen}
        productName="fnx.tools"
        versions={[{ label: t('about.home.title'), version: homeVersion }]}
        companyUrl={COMPANY}
        marketingUrl="https://fnx.tools"
        year={new Date().getFullYear()}
        locale={language}
        // The built-in trademark line names fnx.tools a registered trademark, which nothing on record says; left out.
        labels={{ title: t('about.title'), description: '', trademark: '' }}
      />
    </div>
  );
}
