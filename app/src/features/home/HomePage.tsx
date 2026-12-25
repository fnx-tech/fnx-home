import { Button, LanguageSwitcher, Text, Toaster, toast, useDeviceCapabilities } from '@fenix/ui';
import {
  AnchorGrid,
  type AnchorH,
  type AnchorHome,
  type AnchorLayout,
  type AnchorV,
  layoutForWidth,
  readAnchorLayout,
} from '@fenix/ui/anchor-grid';
import { Pencil, Plus, Settings } from 'lucide-react';
import { Suspense, useEffect, useRef, useState } from 'react';
import { OPTIONS_VERSION } from '../../cards/store-widget/options';
import { PageBackground } from '../../looks/background/PageBackground';
import { useBrandOverrides } from '../../looks/brand';
import { useModeSettings } from '../../looks/mode/useModeSettings';
import { useStyleChoice } from '../../looks/style/useStyleChoice';
import { discoverCards } from '../../platform/cards/discover';
import { optionsKey } from '../../platform/cards/entries';
import { LoadBoundary, lazyScreen } from '../../platform/cards/LoadBoundary';
import { toGridCards } from '../../platform/cards/registry';
import type { CardFolder, CardOptionsBox } from '../../platform/cards/types';
import { OnBackdrop } from '../../platform/cards/useBackdrop';
import { type CardSettings, useCardSettings } from '../../platform/cards/useCardSettings';
import { useExtensionPresent } from '../../platform/extension/useExtensionPresent';
import { isLanguage } from '../../platform/language/languages';
import { useLanguage } from '../../platform/language/useLanguage';
import { useLanguageOptions } from '../../platform/language/useLanguageOptions';
import { deviceStore } from '../../platform/store/appDeviceStore';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { UpdatePrompt } from '../../platform/updates/UpdatePrompt';
import { usage, widgetName } from '../../platform/usage/usage';
import { useBetaChoice } from '../../platform/widgets/useBetaChoice';
import { AboutSettings } from '../about/AboutSettings';
import { aboutWords } from '../about/words';
import { backupWords } from '../backup/words';
import { PageContextMenu } from '../context-menu/PageContextMenu';
import { COMPANY_URL, FooterStrip } from '../footer/FooterStrip';
import { STORE_WIDGET_CARD } from '../gallery/storeTab';
import { privacyWords } from '../privacy/words';
import { HomeOffer } from '../set-home/HomeOffer';
import { isHomepageVisit } from '../set-home/offerState';
import { setHomeWords } from '../set-home/words';
import { gridSteps, PX_PER_STEP } from '../settings/gridDensity';
import { useGridDensity } from '../settings/useGridDensity';
import { useWelcomeDone } from '../welcome/useWelcomeDone';
import { WelcomeGate } from '../welcome/WelcomeGate';
import { welcomeWords } from '../welcome/words';
import { DEFAULT_LAYOUT, GRID_VERSION, LAYOUT_KEY } from './defaultLayout';
import { useWidgetUpdates } from './useWidgetUpdates';

// One "added" toast at a time: a new add reuses this id, so it replaces the last toast and its Undo.
const ADDED_TOAST = 'widget-added';
const HEADER_PLATE = 'flex items-center px-3 py-1';
// The layout toolbar and the grid-info line are drawn inside AnchorGrid; their data attributes are the only way in from the app; the info line is hidden.
const GRID_BAR_PLATE = [
  '[&_[data-anchor-grid-bar]]:w-fit [&_[data-anchor-grid-bar]]:self-center [&_[data-anchor-grid-bar]]:px-3 [&_[data-anchor-grid-bar]]:py-1 [&_[data-anchor-grid-bar]]:rounded-cards-lg [&_[data-anchor-grid-bar]]:bg-cards-surface [&_[data-anchor-grid-bar]]:backdrop-cards',
  '[&_[data-anchor-grid-info]]:hidden',
  // The card's edit tools sit inside the card and never wrap: the size text stays on one line, and a card narrower than 11rem shows the size as the button's accessible name only.
  '[&_.fenix-anchor-grid-item]:@container [&_[data-anchor-tool=size]]:whitespace-nowrap [&_[data-anchor-tool=size]_span]:whitespace-nowrap',
  '[&_[data-anchor-tool=size]_span]:[@container(max-width:11rem)]:sr-only [&_[data-anchor-tool=size]_svg]:[@container(max-width:9rem)]:hidden',
  '[&_.fenix-anchor-grid-tools]:max-w-[calc(100%-0.5rem)]',
].join(' ');

// each of these opens only on a click, so each loads on first use
const AddAgainDialog = lazyScreen(() => import('./AddAgainDialog').then((m) => m.AddAgainDialog));
const WidgetGallery = lazyScreen(() => import('../gallery/WidgetGallery').then((m) => m.WidgetGallery));
const BackupSettings = lazyScreen(() => import('../backup/BackupSettings').then((m) => m.BackupSettings));
const LayoutSettings = lazyScreen(() => import('../settings/LayoutSettings').then((m) => m.LayoutSettings));
const SetHomeSection = lazyScreen(() => import('../set-home/SetHomeSection').then((m) => m.SetHomeSection));
const UsageSettings = lazyScreen(() => import('../privacy/UsageSettings').then((m) => m.UsageSettings));
const WelcomeSettings = lazyScreen(() => import('../welcome/WelcomeSettings').then((m) => m.WelcomeSettings));
const SettingsSheet = lazyScreen(() => import('../settings/SettingsSheet').then((m) => m.SettingsSheet));
const CardOptionsSheet = lazyScreen(() => import('../../platform/cards/CardOptionsSheet').then((m) => m.CardOptionsSheet));
const BackgroundSection = lazyScreen(() => import('../../looks/background/BackgroundSection').then((m) => m.BackgroundSection));
const BrandSettings = lazyScreen(() => import('../../looks/brand/BrandSettings').then((m) => m.BrandSettings));
const ModeSettings = lazyScreen(() => import('../../looks/mode/ModeSettings').then((m) => m.ModeSettings));
const StyleSettings = lazyScreen(() => import('../../looks/style/StyleSettings').then((m) => m.StyleSettings));

interface HomePageProps {
  /** The card folders to show; the cards the card system finds when omitted. */
  folders?: readonly CardFolder[];
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  /** The browser's preferred languages, for a first visit; tests pass them. */
  preferred?: readonly string[];
}

export function HomePage({ folders, store, preferred }: HomePageProps) {
  const { language, direction, setLanguage, t } = useLanguage({ store, preferred });
  const languageOptions = useLanguageOptions();
  // the brand overrides apply page-wide; PageBackground sets dark and light (the visitor's choice, manual or the schedule)
  useBrandOverrides({ store });
  const { picked: style, setStyle } = useStyleChoice({ store });
  const [editing, setEditing] = useState(false);
  // While the welcome shows, the page behind it is inert (no Tab, hidden from screen readers) and its buttons and the right-click menu do nothing.
  // "Later" closes the welcome for this page view without marking it done.
  const { done: welcomeDone } = useWelcomeDone(store);
  const [welcomeShowing, setWelcomeShowing] = useState(!welcomeDone);
  const pageUsable = !welcomeShowing;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { screenWidth } = useDeviceCapabilities();
  // Square cells: their side and the space between them come from the visitor's density setting (settings, Layout). On a
  // narrow screen the squares shrink, still square, so a phone keeps 6 columns and clock and weather stay side by side.
  const { density } = useGridDensity(store);
  const { gap, cellSize } = gridSteps(density, screenWidth);
  const layout = useStoredValue<AnchorLayout>(LAYOUT_KEY, { version: GRID_VERSION, store });
  // a stored value that is not a layout (hand-edited, or from a broken write) falls back to the default
  const homes = readAnchorLayout(layout.value) ?? DEFAULT_LAYOUT;
  // cards and their copies, each with its own options and surface (the platform keeps them, the cards only read them)
  const cardFolders = folders ?? discoverCards([language]);
  const cardSettings = useCardSettings(cardFolders, store, language);
  const [betaOn] = useBetaChoice(store);
  useWidgetUpdates(cardSettings, { store, betaOn });
  // The home is shown only when this page is: one count per open, once the extension has answered (or not) and so the kind is known.
  const extension = useExtensionPresent();
  const homeCounted = useRef(false);
  useEffect(() => {
    if (extension === undefined) return;
    if (extension) usage.extensionInstalled();
    if (homeCounted.current) return;
    homeCounted.current = true;
    usage.homeOpened(extension ? 'extension' : isHomepageVisit(window.location.search) ? 'home' : 'normal');
  }, [extension]);
  const [optionsId, setOptionsId] = useState<string>();
  // The size the layout for this screen gives a card, in cells and in px (a cell is `cellSize` steps of PX_PER_STEP px).
  const boxOf = (id: string): CardOptionsBox | undefined => {
    const size = layoutForWidth(homes, screenWidth).homes.find((home) => home.id === id)?.size;
    if (!size) return undefined;
    const px = (cells: number) => (cells * cellSize + (cells - 1) * gap) * PX_PER_STEP;
    return { w: size.w, h: size.h, width: px(size.w), height: px(size.h) };
  };
  const [galleryOpen, setGalleryOpen] = useState(false);
  // set on the first open and never cleared, so a closing sheet keeps its exit animation
  const [galleryUsed, setGalleryUsed] = useState(false);
  const [settingsUsed, setSettingsUsed] = useState(false);
  const [optionsUsed, setOptionsUsed] = useState(false);
  const openOptions = (id: string) => {
    // The sheet is modal, so an Undo toast left under it would only cover its bottom.
    toast.dismiss();
    setOptionsUsed(true);
    setOptionsId(id);
  };
  const [again, setAgain] = useState<{ id: string; expectedId: string }>();
  const cards = toGridCards(cardFolders, language, cardSettings, openOptions, (id, expectedId) => setAgain({ id, expectedId }));
  // The name a widget is counted under. A copy made a moment ago is not in this render's entries and its options are not in this render's snapshot, so both are read as they are now.
  const countedName = (id: string): string => {
    const cardId = cardSettings.entries.find((entry) => entry.id === id)?.cardId ?? id.replace(/-\d+$/, '');
    const options =
      cardId === STORE_WIDGET_CARD ? (store ?? deviceStore).read<unknown>(optionsKey(id), { version: OPTIONS_VERSION }) : undefined;
    return widgetName(cardId, options, STORE_WIDGET_CARD);
  };
  // a widget taken off the page (nothing is deleted) or put on it, with Undo in Fenix's toast
  const removed = (id: string) => {
    usage.widgetRemoved(countedName(id));
    toast(t('widget.removed'), { action: { label: t('widget.undo'), onClick: () => cardSettings.show(id) }, duration: 6000 });
  };
  // A card with no saved home would open at its largest size, so a new widget or copy gets a home at its starting size (where an unhomed card goes anyway: top start).
  // A card put back after removal keeps the home it has.
  // `cardId` is the card the id belongs to: a new copy is not in this render's entries yet, but its card is.
  const giveHome = (id: string, cardId: string) => {
    const startSize = cardSettings.entries.find((entry) => entry.cardId === cardId)?.spec.startSize;
    if (!startSize) return;
    const withHome = (list: AnchorHome[]) =>
      list.some((home) => home.id === id)
        ? list
        : [...list, { id, anchor: ['top', 'start'] as [AnchorV, AnchorH], dx: 0, dy: 0, size: startSize }];
    // Reads the stored layout when it runs: two adds started before the page redrew must not each start from the same old layout.
    layout.setValue((current) => {
      const stored = readAnchorLayout(current) ?? DEFAULT_LAYOUT;
      const base = withHome(stored.base);
      const byWidth = Object.fromEntries(Object.entries(stored.byWidth).map(([width, list]) => [width, withHome(list)]));
      return { ...stored, base, byWidth };
    });
  };
  const gallerySettings: CardSettings = {
    ...cardSettings,
    show: (id) => {
      cardSettings.show(id);
      giveHome(id, cardSettings.entries.find((entry) => entry.id === id)?.cardId ?? id);
    },
    addCopy: (cardId, options) => {
      const id = cardSettings.addCopy(cardId, options);
      if (id) giveHome(id, cardId);
      return id;
    },
  };
  const added = (id: string) => {
    usage.widgetAdded(countedName(id));
    toast(t('widget.added'), {
      id: ADDED_TOAST,
      action: { label: t('widget.undo'), onClick: () => cardSettings.hide(id) },
      duration: 6000,
    });
  };

  const { settings: modeSettings, setSettings: setModeSettings } = useModeSettings({ store });
  // the one right-click menu over the page (features/context-menu); what each row does is decided here, where the state lives
  const menuActions = {
    t,
    language,
    setLanguage,
    editing,
    setEditing: (next: boolean) => {
      if (pageUsable) setEditing(next);
    },
    addWidget: () => {
      if (!pageUsable) return;
      setGalleryUsed(true);
      setGalleryOpen(true);
    },
    openSettings: () => {
      if (!pageUsable) return;
      setSettingsUsed(true);
      setSettingsOpen(true);
    },
    mode: modeSettings,
    setMode: setModeSettings,
    cardSettings,
    openOptions,
    removed,
    store: store ?? deviceStore,
    openInNewTab: (url: string) => window.open(url, '_blank', 'noopener,noreferrer'),
    copyLink: (url: string) => {
      const failed = () => toast.error(t('menu.link-copy-failed'));
      try {
        if (!navigator.clipboard) failed();
        else navigator.clipboard.writeText(url).then(() => toast(t('menu.link-copied'), { duration: 1500 }), failed);
      } catch {
        failed();
      }
    },
  };

  return (
    <PageContextMenu className="flex h-dvh flex-col text-text" actions={menuActions}>
      <PageBackground store={store} />
      {/* the title and buttons sit straight on the page background, so they follow its published tone (FT-C7 d) */}
      <header className="flex w-full items-center justify-between gap-4 px-4 py-3" inert={welcomeShowing}>
        <OnBackdrop plate={HEADER_PLATE}>
          <Text as="h1" size="lg" weight="bold">
            {t('site.name')}
          </Text>
        </OnBackdrop>
        <OnBackdrop plate={HEADER_PLATE}>
          <div className="flex items-center gap-1">
            {editing && (
              <Button
                variant="ghost"
                size="md"
                shape="square"
                icon={Plus}
                aria-label={t('widget.add')}
                tooltip={t('widget.add')}
                onClick={() => {
                  setGalleryUsed(true);
                  setGalleryOpen(true);
                }}
              />
            )}
            <Button
              variant={editing ? 'solid' : 'ghost'}
              tone={editing ? 'secondary' : undefined}
              size="md"
              shape="square"
              icon={Pencil}
              aria-pressed={editing}
              disabled={!pageUsable}
              aria-label={t('layout.edit')}
              tooltip={editing ? t('layout.done') : t('layout.edit')}
              onClick={() => setEditing(!editing)}
            />
            <Button
              variant="ghost"
              size="md"
              shape="square"
              icon={Settings}
              aria-label={t('settings.open')}
              disabled={!pageUsable}
              tooltip={t('settings.open')}
              onClick={() => {
                setSettingsUsed(true);
                setSettingsOpen(true);
              }}
            />
          </div>
        </OnBackdrop>
      </header>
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
                background: t('settings.background'),
                style: t('settings.style'),
                brand: t('settings.brand'),
                mode: t('settings.mode'),
                layout: t('settings.layout'),
                backup: backupWords(language)('backup.title'),
                setHome: setHomeWords(language)('sethome.section.heading'),
                welcome: welcomeWords(language)('welcome.settings.heading'),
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
              background={
                <LoadBoundary language={language}>
                  <BackgroundSection language={language} store={store} />
                </LoadBoundary>
              }
              style={
                <LoadBoundary language={language}>
                  <StyleSettings value={style} onChange={setStyle} t={t} />
                </LoadBoundary>
              }
              brand={
                <LoadBoundary language={language}>
                  <BrandSettings language={language} store={store} />
                </LoadBoundary>
              }
              mode={
                <LoadBoundary language={language}>
                  <ModeSettings t={t} locale={language} store={store} />
                </LoadBoundary>
              }
              layout={
                <LoadBoundary language={language}>
                  <LayoutSettings t={t} store={store} />
                </LoadBoundary>
              }
              backup={
                <LoadBoundary language={language}>
                  <BackupSettings locale={language} store={store} />
                </LoadBoundary>
              }
              setHome={
                <LoadBoundary language={language}>
                  <SetHomeSection language={language} />
                </LoadBoundary>
              }
              welcome={
                <LoadBoundary language={language}>
                  <WelcomeSettings language={language} store={store} onRun={() => setSettingsOpen(false)} />
                </LoadBoundary>
              }
              usage={
                <LoadBoundary language={language}>
                  <UsageSettings language={language} store={store} />
                </LoadBoundary>
              }
              about={<AboutSettings language={language} />}
            />
          </Suspense>
        </LoadBoundary>
      )}
      <main className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-none" inert={welcomeShowing}>
        <AnchorGrid
          className={`min-h-0 flex-1 ${GRID_BAR_PLATE}`}
          cards={cards}
          defaultLayout={DEFAULT_LAYOUT}
          layout={homes}
          onLayoutChange={(next) => layout.setValue(next)}
          editing={editing}
          cellSize={cellSize}
          gap={gap}
          onEditingChange={setEditing}
          onCardOptions={openOptions}
          showEditButton={false}
          language={language}
        />
      </main>
      {optionsUsed && (
        <LoadBoundary language={language} open={optionsId !== undefined} onClose={() => setOptionsId(undefined)}>
          <Suspense fallback={null}>
            <CardOptionsSheet
              id={optionsId}
              onClose={() => setOptionsId(undefined)}
              settings={cardSettings}
              language={language}
              t={t}
              onRemoved={removed}
              boxOf={boxOf}
            />
          </Suspense>
        </LoadBoundary>
      )}
      {again && (
        <LoadBoundary language={language} onClose={() => setAgain(undefined)}>
          <Suspense fallback={null}>
            <AddAgainDialog
              copyId={again.id}
              expectedId={again.expectedId}
              settings={cardSettings}
              language={language}
              onClose={() => setAgain(undefined)}
            />
          </Suspense>
        </LoadBoundary>
      )}
      {galleryUsed && (
        <LoadBoundary language={language} open={galleryOpen} onClose={() => setGalleryOpen(false)}>
          <Suspense fallback={null}>
            <WidgetGallery
              open={galleryOpen}
              onOpenChange={setGalleryOpen}
              settings={gallerySettings}
              language={language}
              t={t}
              onAdded={added}
              storeDeps={{ store }}
            />
          </Suspense>
        </LoadBoundary>
      )}
      <WelcomeGate language={language} setLanguage={setLanguage} store={store} onOpenChange={setWelcomeShowing} />
      <HomeOffer language={language} store={store} />
      <UpdatePrompt language={language} appName={t('site.name')} />
      <Toaster locale={language} dir={direction} />
      <div className="contents" inert={welcomeShowing}>
        <FooterStrip t={t} language={language} companyUrl={COMPANY_URL} />
      </div>
    </PageContextMenu>
  );
}
