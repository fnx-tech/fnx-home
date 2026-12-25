import { COLOR_SWATCH_NAMES, colorSwatchValue } from '@fenix/ui';
import type { ModeSettings } from '../../looks/mode/modePreferences';
import {
  type CardEntry,
  effectiveOptions,
  SURFACE_DEFAULT,
  SURFACE_SOLID,
  SURFACE_TRANSPARENT,
  wordOf,
} from '../../platform/cards/entries';
import type { CardMenuItem, CardMenuTarget } from '../../platform/cards/types';
import { sendCardCommand } from '../../platform/cards/useCardCommand';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import { isLanguage, LANGUAGES, type Language } from '../../platform/language/languages';
import { languageCatalog, type WordKey } from '../../platform/language/words';
import type { DeviceStore } from '../../platform/store/DeviceStore';

/** What was under the pointer: the card (by its grid id) and the link, if any. */
export interface MenuTarget {
  cardId?: string;
  /** The `href` as written in the page, and the full address it points to. */
  href?: string;
  url?: string;
}

export const NO_TARGET: MenuTarget = {};

/** What the menu may do; HomePage hands these over once. */
export interface PageActions {
  t: (key: WordKey) => string;
  language: Language;
  setLanguage: (language: Language) => void;
  editing: boolean;
  setEditing: (next: boolean) => void;
  addWidget: () => void;
  openSettings: () => void;
  mode: ModeSettings;
  setMode: (patch: Partial<ModeSettings>) => void;
  cardSettings: CardSettings;
  openOptions: (id: string) => void;
  /** Called after Remove took a widget off the page, so the page can offer Undo. */
  removed: (id: string) => void;
  store: DeviceStore;
  openInNewTab: (url: string) => void;
  copyLink: (url: string) => void;
}

const separator = (id: string): CardMenuItem => ({ type: 'separator', id });

/** The first swatch, which applies at once when a visitor picks Colour with none stored (as the options sheet does). */
const FIRST_SWATCH = colorSwatchValue(COLOR_SWATCH_NAMES[0], 'highlight');

/** English and Arabic are always known; another language's own name comes from its words file once it has loaded. */
const LANGUAGE_NAMES: Readonly<Record<string, string>> = { en: 'English', ar: 'العربية' };

const surfaceChoice = (surface: string): string =>
  surface === SURFACE_DEFAULT || surface === SURFACE_SOLID || surface === SURFACE_TRANSPARENT ? surface : 'colour';

/** Open in new tab and Copy link, first in the menu of anything that is a link. */
function linkItems(target: MenuTarget, a: PageActions): CardMenuItem[] {
  const { url } = target;
  if (!url) return [];
  return [
    { type: 'item', id: 'link-open', label: a.t('menu.open-new-tab'), onSelect: () => a.openInNewTab(url) },
    { type: 'item', id: 'link-copy', label: a.t('menu.copy-link'), onSelect: () => a.copyLink(url) },
  ];
}

/** The menu of empty page space (and of the header and footer). */
function pageItems(a: PageActions): CardMenuItem[] {
  const modeChoice = a.mode.mode === 'system' ? 'system' : a.mode.mode === 'manual' ? a.mode.manual : '';
  return [
    { type: 'item', id: 'add-widget', label: a.t('widget.add'), onSelect: a.addWidget },
    { type: 'item', id: 'edit-layout', label: a.t(a.editing ? 'layout.done' : 'layout.edit'), onSelect: () => a.setEditing(!a.editing) },
    separator('page-1'),
    // the settings sheet has no section to jump to, so Background… and Settings… open the same sheet
    { type: 'item', id: 'background', label: a.t('menu.background'), onSelect: a.openSettings },
    { type: 'item', id: 'settings', label: a.t('menu.settings'), onSelect: a.openSettings },
    separator('page-2'),
    {
      type: 'sub',
      id: 'mode',
      label: a.t('settings.mode'),
      items: [
        {
          type: 'radio',
          id: 'mode-choice',
          value: modeChoice,
          choices: [
            { value: 'light', label: a.t('menu.mode.light') },
            { value: 'dark', label: a.t('menu.mode.dark') },
            { value: 'system', label: a.t('menu.mode.system') },
          ],
          onSelect: (value) => {
            if (value === 'system') a.setMode({ mode: 'system' });
            else if (value === 'light' || value === 'dark') a.setMode({ mode: 'manual', manual: value });
          },
        },
      ],
    },
    {
      type: 'sub',
      id: 'language',
      label: a.t('settings.language'),
      items: [
        {
          type: 'radio',
          id: 'language-choice',
          value: a.language,
          choices: LANGUAGES.map((code) => ({ value: code, label: LANGUAGE_NAMES[code] ?? languageCatalog.nameOf(code) ?? code })),
          onSelect: (value) => {
            if (isLanguage(value)) a.setLanguage(value);
          },
        },
      ],
    },
  ];
}

/** The common rows of a widget: Options…, Background style, Duplicate where copies are allowed, Remove. */
function widgetItems(entry: CardEntry, a: PageActions): CardMenuItem[] {
  const { cardSettings } = a;
  const surface = cardSettings.surfaceOf(entry.id);
  const without = entry.spec.withoutSurfaces ?? [];
  return [
    { type: 'item', id: 'options', label: a.t('menu.options'), onSelect: () => a.openOptions(entry.id) },
    {
      type: 'sub',
      id: 'surface',
      label: a.t('menu.surface'),
      items: [
        {
          type: 'radio',
          id: 'surface-choice',
          value: surfaceChoice(surface),
          choices: [
            { value: SURFACE_DEFAULT, label: a.t('card-options.surface.default') },
            { value: SURFACE_SOLID, label: a.t('card-options.surface.solid') },
            ...(without.includes('transparent') ? [] : [{ value: SURFACE_TRANSPARENT, label: a.t('card-options.surface.transparent') }]),
            ...(without.includes('color') ? [] : [{ value: 'colour', label: a.t('card-options.surface.colour') }]),
          ],
          onSelect: (value) => {
            if (value === SURFACE_DEFAULT || value === SURFACE_SOLID || value === SURFACE_TRANSPARENT)
              cardSettings.setSurface(entry.id, value);
            else if (surfaceChoice(surface) !== 'colour') cardSettings.setSurface(entry.id, FIRST_SWATCH);
          },
        },
      ],
    },
    ...(entry.canDuplicate
      ? [{ type: 'item' as const, id: 'duplicate', label: a.t('card-options.duplicate'), onSelect: () => cardSettings.duplicate(entry.id) }]
      : []),
    {
      type: 'item',
      id: 'remove',
      label: a.t('card-options.remove'),
      onSelect: () => {
        cardSettings.hide(entry.id);
        a.removed(entry.id);
      },
    },
  ];
}

/** The card's own rows; a card whose menu throws (odd stored options) gives none, so the common rows and the page's menu still open. */
function ownItems(entry: CardEntry, a: PageActions, cardTarget: CardMenuTarget): readonly CardMenuItem[] {
  const { menu } = entry.spec;
  if (!menu) return [];
  try {
    return menu(
      {
        t: wordOf(entry, a.language),
        language: a.language,
        options: effectiveOptions(entry, a.cardSettings.storedOptions(entry.id)),
        id: entry.id,
        openOptions: () => a.openOptions(entry.id),
      },
      {
        setOptions: (next) => a.cardSettings.setOptions(entry.id, next as Record<string, unknown>),
        openOptions: () => a.openOptions(entry.id),
        locked: entry.locked,
        send: (command) => sendCardCommand(entry.id, command),
        store: a.store,
        target: cardTarget,
      },
    );
  } catch {
    return [];
  }
}

/** Everything the menu shows for what was right-clicked: link rows, then the widget (its own rows between the common ones) or the page. */
export function menuItems(target: MenuTarget, a: PageActions): CardMenuItem[] {
  const links = linkItems(target, a);
  const lead = links.length > 0 ? [...links, separator('links')] : [];
  const entry = target.cardId ? a.cardSettings.entries.find((candidate) => candidate.id === target.cardId && candidate.onPage) : undefined;
  if (!entry) return [...lead, ...pageItems(a)];
  const cardTarget: CardMenuTarget = target.href === undefined ? {} : { href: target.href };
  const own = ownItems(entry, a, cardTarget);
  // Options… first, then the card's own rows, then the rest of the common rows
  const common = widgetItems(entry, a);
  return [...lead, ...common.slice(0, 1), separator('own-1'), ...own, ...(own.length > 0 ? [separator('own-2')] : []), ...common.slice(1)];
}
