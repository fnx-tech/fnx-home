import { Button, Card, Heading, Text } from '@fenix/ui';
import { Wizard, type WizardStep } from '@fenix/ui/wizard';
import { type ReactNode, useId, useRef, useState } from 'react';
import { PageBackground } from '../../looks/background/PageBackground';
import { OnBackdrop } from '../../platform/cards/useBackdrop';
import type { StoreKind } from '../../platform/extension/storeLinks';
import { isLanguage, type Language } from '../../platform/language/languages';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { listTools, TOOL_CATEGORIES, type Tool, type ToolCategory } from '../../platform/tools/tools';
import { useToolFavorites } from '../../platform/tools/useToolFavorites';
import { usePauseOffer } from '../set-home/usePauseOffer';
import { type BrowserFacts, extensionInStore, readBrowserFacts } from './browserFacts';
import { categoriesOfTools, tickedOnOffer, toolsOfCategories } from './choices';
import { FinishChoices } from './FinishChoices';
import { HomeSample } from './HomeSample';
import { InterestPicker } from './InterestPicker';
import { LanguageChoice } from './LanguageChoice';
import { ToolPicker } from './ToolPicker';
import { useModalFocus } from './useModalFocus';
import { useWelcomeDone } from './useWelcomeDone';
import { WhereToChange } from './WhereToChange';
import { type WelcomeWord, welcomeWords } from './words';

export interface WelcomeFlowProps {
  language: Language;
  setLanguage: (next: Language) => void;
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  /** Defaults to the tools list. */
  tools?: readonly Tool[];
  /** Defaults to the visitor's browser; tests pass one. */
  browser?: BrowserFacts;
  /** Defaults to `STORE_LINKS`; tests pass links. */
  storeLinks?: Readonly<Partial<Record<StoreKind, string>>>;
  /** Closes the welcome for this page view only; nothing is saved. */
  onLater?: () => void;
}

const PAGES = ['intro', 'language', 'tools', 'custom', 'finish'] as const;
type PageId = (typeof PAGES)[number];

const TEXTS: Record<PageId, { title: WelcomeWord; lead: WelcomeWord; step: WelcomeWord }> = {
  intro: { title: 'welcome.intro.title', lead: 'welcome.intro.lead', step: 'welcome.step.intro' },
  language: { title: 'welcome.language.title', lead: 'welcome.language.lead', step: 'welcome.step.language' },
  tools: { title: 'welcome.tools.title', lead: 'welcome.tools.lead', step: 'welcome.step.tools' },
  custom: { title: 'welcome.custom.title', lead: 'welcome.custom.lead', step: 'welcome.step.custom' },
  finish: { title: 'welcome.finish.title', lead: 'welcome.finish.lead', step: 'welcome.step.finish' },
};

const isCategory = (value: string): value is ToolCategory => TOOL_CATEGORIES.some((category) => category === value);

/**
 * The first-visit welcome: five pages (what fnx.tools is, language, interests and tools, where to customise, and the two ways to open it every time) in one card
 * on the homepage's own sky; the question is written on the sky, and the title and card are a modal dialog named by the title. The overlay covers the page, so the header's buttons cannot be reached while it is open.
 * "Later" and "Don't show again" are on every page but the last. "Later" only closes it for this page view, and so does Escape; "Don't show again" gives the recommended set (a visitor who already has starred tools keeps them) and marks the welcome done. Finishing or "Don't show again" also counts as "Not now" for the homepage offer, so it does not open right after.
 * `WelcomeGate` mounts it fresh each time it runs, so a second run starts from the visitor's current stars.
 */
export function WelcomeFlow({
  language,
  setLanguage,
  store,
  tools = listTools(),
  browser = readBrowserFacts(),
  storeLinks,
  onLater,
}: WelcomeFlowProps) {
  const { markDone } = useWelcomeDone(store);
  const pauseOffer = usePauseOffer(store);
  const { favorites, chosen, setFavorites } = useToolFavorites(store, tools);
  const t = welcomeWords(language);
  const titleId = useId();
  const windowRef = useRef<HTMLDivElement>(null);
  useModalFocus(windowRef, () => onLater?.());
  const [page, setPage] = useState(0);
  // the starting choices are what the visitor has starred, or the recommended set on a first visit
  const [categories, setCategories] = useState<ToolCategory[]>(() => categoriesOfTools(favorites, tools));
  const [ticked, setTicked] = useState<string[]>(favorites);

  const offered = toolsOfCategories(categories, tools);
  const picked = tickedOnOffer(ticked, offered);

  const never = () => {
    // an empty list keeps the recommended set; a visitor with stars of their own keeps those
    if (!chosen) setFavorites([]);
    pauseOffer();
    markDone();
  };
  const finish = () => {
    setFavorites(picked);
    pauseOffer();
    markDone();
  };
  const tick = (id: string, on: boolean) => setTicked((current) => (on ? [...new Set([...current, id])] : current.filter((x) => x !== id)));

  const id = PAGES[page] ?? 'intro';
  const texts = TEXTS[id];
  const lead: WelcomeWord = id === 'finish' && !browser.hasExtension ? 'welcome.finish.lead.one' : texts.lead;
  const content: Record<PageId, ReactNode> = {
    intro: <HomeSample language={language} />,
    language: (
      <LanguageChoice
        language={language}
        label={t('welcome.language.label')}
        setLanguage={(next) => {
          if (isLanguage(next)) setLanguage(next);
        }}
      />
    ),
    tools: (
      <div className="flex flex-col gap-5">
        <InterestPicker
          tools={tools}
          categories={categories}
          onChange={(next) => setCategories(TOOL_CATEGORIES.filter((category) => next.filter(isCategory).includes(category)))}
          t={t}
        />
        <ToolPicker offered={offered} picked={picked} noInterest={categories.length === 0} onTick={tick} language={language} t={t} />
      </div>
    ),
    custom: <WhereToChange t={t} />,
    finish: <FinishChoices browser={browser} t={t} layout="row" first={extensionInStore(browser, storeLinks) ? 'extension' : 'home'} />,
  };
  const steps: WizardStep[] = PAGES.map((key) => ({ key, title: t(TEXTS[key].step), content: content[key] }));

  return (
    <div className="fixed inset-0 z-20 flex flex-col overflow-y-auto overscroll-none">
      <PageBackground store={store} />
      <header className="flex px-4 pt-3">
        <OnBackdrop plate="flex items-center px-3 py-1">
          <Text as="p" size="lg" weight="bold">
            {t('welcome.site')}
          </Text>
        </OnBackdrop>
      </header>
      {/* The window keeps one height on every page, so its top edge and its buttons stay put and only the page inside scrolls; on a screen too short for it the layer scrolls. */}
      <div className="mx-auto flex min-h-132 w-full max-w-3xl flex-1 flex-col justify-center px-4 py-6">
        <div
          ref={windowRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="flex min-h-0 flex-1 flex-col gap-4 outline-none md:max-h-160"
        >
          <OnBackdrop plate="flex shrink-0 flex-col gap-3 px-5 py-4">
            <Heading as="h1" id={titleId} size={id === 'intro' ? 'headline' : 'subsection'}>
              {t(texts.title)}
            </Heading>
            <Text>{t(lead)}</Text>
          </OnBackdrop>
          <Card padding="none" aria-label={t('welcome.title')} role="region" className="flex min-h-0 flex-1 flex-col">
            <Wizard
              steps={steps}
              step={page}
              onStepChange={setPage}
              locale={language}
              actions={
                page === PAGES.length - 1 ? null : (
                  <>
                    <Button variant="ghost" onClick={onLater}>
                      {t('welcome.later')}
                    </Button>
                    <Button variant="ghost" onClick={never}>
                      {t('welcome.never')}
                    </Button>
                  </>
                )
              }
              finish={<Button onClick={finish}>{t('welcome.start')}</Button>}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
