import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  SCREEN_SIZES,
  ScrollArea,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  useConfirmDialog,
  useDeviceCapabilities,
} from '@fenix/ui';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import { type ReactNode, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CardFace } from '../../platform/cards/CardFace';
import { asOptions, isOptions } from '../../platform/cards/entries';
import type { CardSpec } from '../../platform/cards/types';
import type { CardSettings, SettingsEntry } from '../../platform/cards/useCardSettings';
import { directionOf, type Language } from '../../platform/language/languages';
import { deleteCopyAndFile } from './deleteAdded';
import { StoreTab, type StoreTabProps } from './StoreTab';
import { STORE_WIDGET_CARD } from './storeTab';
import { type GalleryWord, galleryWords } from './words';

export interface WidgetGalleryProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: CardSettings;
  language: Language;
  /** The app's words; the gallery's own come from its words folder. */
  t(key: string): string;
  /** After a card or copy is put on the page, with its id (for the Undo toast). */
  onAdded?: (id: string) => void;
  /** What the Store tab reads and writes outside the page; the browser's own when left out. */
  storeDeps?: StoreTabProps['deps'];
}

type Words = (key: GalleryWord) => string;

/** The page grid's cell and gap (px), so a preview is the card at its real start size before it is scaled down. */
const CELL = 64;
const GAP = 16;
/** One height for every preview, so the names in a row of the grid line up whatever the card's shape. */
const PREVIEW_HEIGHT = 144;
/** A card at least this many cells wide gets a tile two columns wide, so its preview stays readable. */
const WIDE = 6;
/** How far outside the scroll area a tile counts as near view. */
const NEAR_VIEW = '200px';
const px = (cells: number) => cells * CELL + (cells - 1) * GAP;

/** One section of the gallery: a card type and its tiles (a single card, or every strip of a card that allows copies). */
interface Group {
  cardId: string;
  spec: CardSpec;
  name: string;
  description: string;
  words: SettingsEntry['words'];
  entries: SettingsEntry[];
}

function cardWord(entry: SettingsEntry, language: Language, key: string): string {
  // a key the language lacks shows in English, then as the key itself (UI-W3b)
  return entry.words[language]?.[key] ?? entry.words.en?.[key] ?? key;
}

function groupsOf(entries: readonly SettingsEntry[], language: Language): Group[] {
  const groups: Group[] = [];
  for (const entry of entries) {
    let group = groups.find((candidate) => candidate.cardId === entry.cardId);
    if (!group) {
      group = {
        cardId: entry.cardId,
        spec: entry.spec,
        words: entry.words,
        name: cardWord(entry, language, entry.spec.nameKey),
        description: cardWord(entry, language, `card.${entry.cardId}.description`),
        entries: [],
      };
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
}

/** The options a preview draws with: what is stored for it, else a built-in copy's own, else the card's defaults. */
function previewOptions(entry: SettingsEntry, settings: CardSettings): Record<string, unknown> {
  const stock = asOptions(entry.builtIn?.options ?? entry.spec.options?.defaults);
  const stored = settings.storedOptions(entry.id);
  return isOptions(stored) ? { ...stock, ...stored } : stock;
}

/** The card at its start size, drawn through the page's own face and scaled down to fit the tile. Not interactive. */
function Preview({
  spec,
  words,
  id,
  options,
  language,
}: {
  spec: CardSpec;
  words: SettingsEntry['words'];
  id: string;
  options: object;
  language: Language;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // The card mounts (and loads its code) only once its tile comes near the view; until then the box holds the same space.
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const element = box.current;
    if (near || !element) return;
    const observer = new IntersectionObserver(
      (seen) => {
        if (seen.some((one) => one.isIntersecting)) setNear(true);
      },
      { rootMargin: NEAR_VIEW },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { w, h } = spec.startSize;
  const natural = { width: px(w), height: px(h) };
  const scale = width ? Math.min(1, (width - 16) / natural.width, (PREVIEW_HEIGHT - 16) / natural.height) : 0;
  const list = words[language] ?? {};
  const t = (key: string) => list[key] ?? words.en?.[key] ?? key;
  return (
    <div
      ref={box}
      aria-hidden
      inert
      className="pointer-events-none relative flex w-full items-center justify-center overflow-hidden"
      style={{ height: PREVIEW_HEIGHT }}
    >
      {scale > 0 && near && (
        <div
          className="shrink-0"
          style={{
            ...natural,
            transform: `scale(${scale})`,
            margin: `${(-natural.height * (1 - scale)) / 2}px ${(-natural.width * (1 - scale)) / 2}px`,
          }}
        >
          <CardFace face={spec.face} padding={spec.facePadding}>
            <Suspense fallback={null}>{spec.render({ w, h, size: `${w}x${h}`, t, language, options, id, preview: true })}</Suspense>
          </CardFace>
        </div>
      )}
    </div>
  );
}

/** One tile: the preview, the name with its kind, the line, and the action at the foot. */
function Tile({
  testId,
  name,
  kind,
  line,
  badge,
  wide,
  preview,
  actions,
}: {
  testId: string;
  wide?: boolean;
  name: string;
  /** The card the tile is a strip of; left out where it is the tile's own name. */
  kind?: string;
  line: string;
  badge?: ReactNode;
  preview: ReactNode;
  actions: ReactNode;
}) {
  return (
    <Card padding="none" data-testid={testId} className={`flex min-w-0 flex-col overflow-hidden ${wide ? 'sm:col-span-2' : ''}`}>
      {preview}
      <div className="flex flex-1 flex-col gap-1 px-4 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <Text weight="semibold" className="truncate">
            {name}
          </Text>
          {badge}
          {kind && (
            <Text size="xs" tone="muted" className="ms-auto shrink-0">
              {kind}
            </Text>
          )}
        </div>
        <Text size="sm" tone="muted" className="line-clamp-2">
          {line}
        </Text>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-4">{actions}</div>
    </Card>
  );
}

function OnPage({ w }: { w: Words }) {
  return (
    <Badge tone="primary" size="sm" icon={Check}>
      {w('gallery.onPage')}
    </Badge>
  );
}

/**
 * The widget gallery: a dialog almost as large as the screen (the whole screen on a phone) with a tile for every card
 * and every strip, removed ones included, to put them on the page. It stays open, so several can be added in a row.
 */
export function WidgetGallery({ open, onOpenChange, settings, language, onAdded, storeDeps }: WidgetGalleryProps) {
  const w = galleryWords(language);
  const phone = useDeviceCapabilities().screenWidth < SCREEN_SIZES.compact;
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('widgets');
  const { dialog, confirm } = useConfirmDialog();

  const needle = query.trim().toLocaleLowerCase(language);
  const matches = (...texts: string[]) => !needle || texts.some((text) => text.toLocaleLowerCase(language).includes(needle));

  const add = (id: string) => {
    settings.show(id);
    onAdded?.(id);
  };
  const addCopy = (cardId: string) => {
    const id = settings.addCopy(cardId);
    if (id) onAdded?.(id);
  };
  const deleteCopy = async (id: string) => {
    const sure = await confirm({
      title: w('gallery.deleteTitle'),
      body: w('gallery.deleteBody'),
      type: 'error',
      okText: w('gallery.deleteConfirm'),
      cancelText: w('gallery.cancel'),
    });
    if (sure) await deleteCopyAndFile(settings, id, storeDeps?.keeper);
  };

  // the copies of the added-widget card are listed in the Store tab, with the empty card itself left out
  const groups = groupsOf(
    settings.entries.filter((entry) => entry.cardId !== STORE_WIDGET_CARD),
    language,
  );
  // one grid for every card and strip; a strip's tile names its card in small type instead of a heading per card
  const tiles = groups.flatMap((group) => {
    // "New strip" belongs to the cards that are strips: those with built-in copies.
    const hasStrips = (group.spec.copies?.builtIn?.length ?? 0) > 0;
    const own = group.entries
      .filter((entry) => matches(entry.label, group.name, group.description))
      .map((entry) => (
        <Tile
          wide={group.spec.startSize.w >= WIDE}
          key={entry.id}
          testId={`gallery-tile-${entry.id}`}
          name={entry.label}
          kind={entry.label === group.name ? undefined : group.name}
          line={group.description}
          badge={
            entry.isVisitorCopy ? (
              <Badge size="sm" tone="neutral">
                {w('gallery.yours')}
              </Badge>
            ) : undefined
          }
          preview={
            <Preview spec={group.spec} words={group.words} id={entry.id} options={previewOptions(entry, settings)} language={language} />
          }
          actions={
            <>
              {entry.onPage ? (
                <OnPage w={w} />
              ) : (
                <Button
                  size="sm"
                  icon={Plus}
                  aria-label={`${entry.isCopy ? w('gallery.addBack') : w('gallery.add')} ${entry.label}`}
                  onClick={() => add(entry.id)}
                >
                  {entry.isCopy ? w('gallery.addBack') : w('gallery.add')}
                </Button>
              )}
              {entry.isVisitorCopy && (
                <Button
                  size="sm"
                  shape="square"
                  variant="ghost"
                  icon={Trash2}
                  tooltip={w('gallery.delete')}
                  aria-label={`${w('gallery.delete')} ${entry.label}`}
                  onClick={() => void deleteCopy(entry.id)}
                />
              )}
            </>
          }
        />
      ));
    if (hasStrips && settings.canAdd(group.cardId) && matches(w('gallery.newStrip'), w('gallery.newStripDescription'), group.name)) {
      own.push(
        <Tile
          wide={group.spec.startSize.w >= WIDE}
          key={`new-${group.cardId}`}
          testId={`gallery-new-${group.cardId}`}
          name={w('gallery.newStrip')}
          kind={group.name}
          line={w('gallery.newStripDescription')}
          preview={
            <Preview
              spec={group.spec}
              words={group.words}
              id={`${group.cardId}-new`}
              options={asOptions(group.spec.options?.defaults)}
              language={language}
            />
          }
          actions={
            <Button size="sm" variant="outline" icon={Plus} onClick={() => addCopy(group.cardId)}>
              {w('gallery.newStrip')}
            </Button>
          }
        />,
      );
    }
    return own;
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setQuery('');
          setTab('widgets');
        }
        onOpenChange(next);
      }}
    >
      <DialogContent
        size={phone ? 'full' : 'viewer'}
        locale={language}
        dir={directionOf(language)}
        hideCloseButton={false}
        className="flex flex-col"
      >
        <DialogHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:pe-12">
          <div className="flex min-w-0 flex-col gap-0.5">
            <DialogTitle>{w('gallery.title')}</DialogTitle>
            <DialogDescription>{w('gallery.description')}</DialogDescription>
          </div>
          <InputGroup className="w-full sm:w-72">
            <InputGroupAddon align="inline-start">
              <Search aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={w('gallery.search')}
              aria-label={w('gallery.search')}
            />
          </InputGroup>
        </DialogHeader>
        <Tabs value={tab} onValueChange={setTab} variant="pill" className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col bg-surface-elevated">
            <TabsList aria-label={w('gallery.title')} className="mx-4 mt-3 self-start sm:mx-6">
              <TabsTrigger value="widgets">{w('gallery.tab.widgets')}</TabsTrigger>
              <TabsTrigger value="store">{w('gallery.tab.store')}</TabsTrigger>
            </TabsList>
            <DialogBody className="flex min-h-0 flex-1 flex-col p-0">
              <TabsContent value="widgets" className="min-h-0 flex-1">
                <ScrollArea dir={directionOf(language)} className="h-full">
                  <div className="p-4 text-text sm:p-6">
                    {tiles.length > 0 ? (
                      // dense, so a two-column tile after a one-column one leaves no hole in the row above
                      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{tiles}</div>
                    ) : (
                      <Empty kind="no-results" title={w('gallery.noResults')} />
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
              <TabsContent value="store" className="min-h-0 flex-1">
                <ScrollArea dir={directionOf(language)} className="h-full">
                  <StoreTab settings={settings} language={language} query={query} onAdded={onAdded} deps={storeDeps} />
                </ScrollArea>
              </TabsContent>
            </DialogBody>
          </div>
        </Tabs>
        {dialog}
      </DialogContent>
    </Dialog>
  );
}
