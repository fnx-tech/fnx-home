import { Button, LanguageSwitcher, Text, Toaster } from '@fenix/ui';
import { Settings } from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { PageBackground } from '../../looks/background/PageBackground';
import { useBrandOverrides } from '../../looks/brand';
import { ModeSettings } from '../../looks/mode/ModeSettings';
import { SURFACE_DEFAULT } from '../../platform/cards/entries';
import { LoadBoundary, lazyScreen } from '../../platform/cards/LoadBoundary';
import { OnBackdrop } from '../../platform/cards/useBackdrop';
import { isLanguage } from '../../platform/language/languages';
import { useLanguage } from '../../platform/language/useLanguage';
import { useLanguageOptions } from '../../platform/language/useLanguageOptions';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { UpdatePrompt } from '../../platform/updates/UpdatePrompt';
import { usage } from '../../platform/usage/usage';
import { AboutSettings } from '../about/AboutSettings';
import { aboutWords } from '../about/words';
import { COMPANY_URL, FooterStrip } from '../footer/FooterStrip';
import { UsageSettings } from '../privacy/UsageSettings';
import { privacyWords } from '../privacy/words';
import { type HomeOfferState, isOfferHidden, pausedState } from '../set-home/offerState';
import { EditPopover } from './EditPopover';
import { entryOf } from './entries';
import { InviteCard } from './InviteCard';
import { INVITE_KEY, INVITE_VERSION } from './inviteState';
import { ToolsSection } from './ToolsSection';
import { useColumn } from './useColumn';
import { Widget } from './Widget';

// Opens only on a click, so it loads on first use.
const SettingsSheet = lazyScreen(() => import('../settings/SettingsSheet').then((m) => m.SettingsSheet));

const HEADER_PLATE = 'flex items-center px-3 py-1';

interface VisitorPageProps {
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  /** The browser's preferred languages, for a first visit; tests pass them. */
  preferred?: readonly string[];
  /** Defaults to the clock; tests pass a time. */
  now?: number;
}

/**
 * The page a visitor sees who has neither the extension nor the homepage set: the home page's background, a top row of the
 * mark, clock and weather (their Default surface, at their home sizes) and the edit button, then the search, the
 * invitation, and every tool open on the page. Nothing on it can be moved, resized or removed.
 * The frame is the home page's: a screen-high column whose middle scrolls, the footer under it. The tools take the height
 * left, down to a floor, so the window decides how many rows show; below the floor the middle scrolls instead.
 */
export function VisitorPage({ store, preferred, now = Date.now() }: VisitorPageProps) {
  const { language, direction, setLanguage, t } = useLanguage({ store, preferred });
  useBrandOverrides({ store });
  const languageOptions = useLanguageOptions();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsUsed, setSettingsUsed] = useState(false);
  const column = useColumn();
  const invite = useStoredValue<HomeOfferState>(INVITE_KEY, { version: INVITE_VERSION, store });
  const inviteHidden = isOfferHidden(invite.value, now);

  useEffect(() => {
    usage.homeOpened('visitor');
  }, []);

  return (
    <div className="flex h-dvh flex-col text-text">
      <PageBackground store={store} />
      {/* From md up the clock and weather sit in the top row between the mark and the edit button, in a column of their own, so
          nothing can overlap; on a phone they take a row of their own under them. */}
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-3 md:grid md:grid-cols-[1fr_auto_1fr]">
        <OnBackdrop plate={`${HEADER_PLATE} justify-self-start`}>
          <Text as="h1" size="lg" weight="bold">
            {t('site.name')}
          </Text>
        </OnBackdrop>
        <div className="order-last flex w-full justify-center md:order-none md:w-auto" style={{ gap: column.gap }}>
          <Widget
            entry={entryOf('clock', language)}
            w={2}
            h={2}
            width={column.px(2)}
            height={column.px(2)}
            language={language}
            surface={SURFACE_DEFAULT}
          />
          <Widget
            entry={entryOf('weather', language)}
            w={4}
            h={2}
            width={column.px(4)}
            height={column.px(2)}
            language={language}
            surface={SURFACE_DEFAULT}
          />
        </div>
        <OnBackdrop plate={`${HEADER_PLATE} justify-self-end`}>
          <div className="flex items-center gap-1">
            <EditPopover language={language} />
            <Button
              variant="ghost"
              size="md"
              shape="square"
              icon={Settings}
              aria-label={t('settings.open')}
              tooltip={t('settings.open')}
              onClick={() => {
                setSettingsUsed(true);
                setSettingsOpen(true);
              }}
            />
          </div>
        </OnBackdrop>
      </header>
      <main className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-none">
        <div className="flex w-full flex-1 flex-col items-center px-4 pt-4 pb-6">
          {/* widths are capped by the page as well, so a screen width read late never pushes the page sideways */}
          <div className="flex w-full flex-col items-center" style={{ maxWidth: column.width }}>
            <Widget entry={entryOf('search', language)} w={column.cells} h={1} width="100%" height={column.px(1)} language={language} />
          </div>
          <div className="mt-6 flex w-full flex-col items-center gap-6 md:flex-auto" style={{ maxWidth: column.width }}>
            {!inviteHidden && (
              <InviteCard language={language} onClose={() => invite.setValue((current) => pausedState(current, Date.now()))} />
            )}
            <ToolsSection language={language} />
          </div>
        </div>
      </main>
      {settingsUsed && (
        <LoadBoundary language={language} open={settingsOpen} onClose={() => setSettingsOpen(false)}>
          <Suspense fallback={null}>
            <SettingsSheet
              open={settingsOpen}
              onOpenChange={setSettingsOpen}
              direction={direction}
              labels={{
                title: t('settings.title'),
                language: t('settings.language'),
                mode: t('settings.mode'),
                usage: privacyWords(language)('usage.heading'),
                about: aboutWords(language)('about.settings.heading'),
                close: t('settings.close'),
              }}
              language={
                <LanguageSwitcher
                  value={language}
                  onChange={(next) => {
                    if (isLanguage(next)) setLanguage(next);
                  }}
                  languages={languageOptions}
                  locale={language}
                />
              }
              mode={<ModeSettings t={t} locale={language} store={store} />}
              usage={<UsageSettings language={language} store={store} />}
              about={<AboutSettings language={language} />}
            />
            <Toaster locale={language} dir={direction} />
          </Suspense>
        </LoadBoundary>
      )}
      <UpdatePrompt language={language} appName={t('site.name')} />
      <FooterStrip t={t} language={language} companyUrl={COMPANY_URL} />
    </div>
  );
}
