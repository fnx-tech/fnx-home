import type { AnchorFreeResize } from '@fenix/ui/anchor-grid';
import type { CardGridCells } from '@fenix/ui/card-grid';

/** Free-size bounds as Fenix AnchorGrid takes them: smallest and largest size, and optionally the allowed shapes (`ratios`). */
type CardFreeResize = AnchorFreeResize;

import type { ComponentType, ReactNode } from 'react';
import type { Language } from '../language/languages';
import type { DeviceStore, StoreUpgrade } from '../store/DeviceStore';

/** The words of one card in one language: key to text. */
export type CardWords = Readonly<Record<string, string>>;

/** An outside address a card contacts (FT-C5). */
export interface CardOutsideAddress {
  address: string;
  reason: string;
  /** For example "when the card opens, then every 30 minutes". */
  when: string;
}

/** What a card's options are: any object, so a plain interface fits. */
export type CardOptionsValue = object;

export interface CardBox<O extends CardOptionsValue = object> {
  w: number;
  h: number;
  /** The offered size as "WxH", for example "2x1". */
  size: string | undefined;
  /** The card's own word for `key` in the current language; a missing key shows as the key itself (UI-W3b). */
  t: (key: string) => string;
  /** The page's current language, for Fenix parts that take a `locale` and for number-aware wording. */
  language: Language;
  /** The options of this card or copy: what is stored, else the defaults (a built-in copy's own options). */
  options: O;
  /** The id of this card or copy, for a card that has to tell copies apart. */
  id: string;
  /** True when the card is drawn as a still picture (the widget gallery): no fetch, no timers, no outside icons. */
  preview?: boolean;
  /** The visitor's background choice for this card. A card that draws its own fill draws none under `transparent` and uses `surfaceColor` under `color`. Unset means `default`. */
  surface?: 'default' | 'solid' | 'transparent' | 'color';
  /** The picked colour (css form) when `surface` is `color`. */
  surfaceColor?: string;
  /** Opens this card's options sheet; undefined where the sheet can't open (the gallery's preview), so the card hides its button. */
  openOptions?: () => void;
  /** Asks the page to open Add from file for this copy's widget `expectedId`; the page stores the kept file in this copy's options. Undefined where the page cannot (the gallery's preview). */
  addFromFile?: (expectedId: string) => void;
  /** Stores new options for this card or copy, as the menu's `setOptions` does (a method, so every card's box stays assignable to the plain `CardBox`); undefined where nothing is stored (the gallery's preview). */
  setOptions?(next: O): void;
}

/** One row of a right-click menu. A card's `menu` returns these; the page draws them with Fenix's ContextMenu. */
export type CardMenuItem =
  | { type: 'item'; id: string; label: string; onSelect: () => void; disabled?: boolean }
  | { type: 'check'; id: string; label: string; checked: boolean; onSelect: (next: boolean) => void }
  /** A group of choices, one ticked; drawn in place, or inside a `sub`. */
  | {
      type: 'radio';
      id: string;
      label?: string;
      value: string;
      choices: readonly { value: string; label: string }[];
      onSelect: (value: string) => void;
    }
  | { type: 'sub'; id: string; label: string; items: readonly CardMenuItem[] }
  | { type: 'separator'; id: string };

/** What the page knew about the spot that was right-clicked, inside the card. */
export interface CardMenuTarget {
  /** The `href` of the link under the pointer, as written in the page; undefined when it was not on a link. */
  href?: string;
}

/** What a card's `menu` may do: change its options, open its options sheet, send its card a command, read the device store. */
export interface CardMenuTools<O extends CardOptionsValue = object> {
  /** Stores new options for this card or copy (a locked copy keeps only its open keys). */
  setOptions: (next: O) => void;
  openOptions?: () => void;
  /** True for a locked built-in copy: its sites and settings can't change. */
  locked: boolean;
  /** Tells the card on the page to do something it owns (see `useCardCommand`), for example `refresh`. */
  send: (command: string) => void;
  store: DeviceStore;
  target: CardMenuTarget;
}

/** The box as the menu sees it: the page builds the menu away from the card's grid cell, so there is no size. */
export type CardMenuBox<O extends CardOptionsValue = object> = Omit<CardBox<O>, 'w' | 'h' | 'size' | 'preview'>;

/** A card's box on the page: its size in grid cells and in px. */
export interface CardOptionsBox {
  w: number;
  h: number;
  width: number;
  height: number;
}

/** What the options sheet hands a card's own options part. */
export interface CardOptionsPartProps<O extends CardOptionsValue> {
  value: O;
  onChange: (next: O) => void;
  t: (key: string) => string;
  language: Language;
  /** True for a locked built-in copy: show the values, let nothing change except `openKeys`. */
  locked: boolean;
  /** The keys a locked copy still lets the visitor change (`copies.openKeys`); empty for a card or copy that is not locked. */
  openKeys: readonly string[];
  /** The box the card has on the page; undefined where the page does not know it (the options of a card taken off the page). */
  box?: CardOptionsBox;
}

/** What a card lets the visitor set. Kept by the platform at `card.<id>.options` under `version`. */
export interface CardOptionsSpec<O extends CardOptionsValue> {
  /** Raised when the shape of `defaults` changes. */
  version: number;
  /** Brings options saved under an older version up to `version`; without it they are dropped and `defaults` apply. */
  upgrade?: StoreUpgrade<O>;
  /** The value used when nothing is stored. */
  defaults: O;
  /** Drawn in the options sheet under the surface choice. */
  Part?: ComponentType<CardOptionsPartProps<O>>;
}

/** A copy of the card that ships with it. Its id is the card id, a dash and a name, for example `favorites-ai`. */
export interface CardBuiltInCopy<O extends CardOptionsValue> {
  id: string;
  options: O;
  locked: true;
  /** The copy's name in the card's words files; the card's own `nameKey` when left out. */
  nameKey?: string;
}

/** Present on a card that allows copies. */
export interface CardCopiesSpec<O extends CardOptionsValue> {
  /** When listed, the card itself is not shown: only these copies are, and Duplicate makes editable ones. */
  builtIn?: readonly CardBuiltInCopy<O>[];
  /** The option keys a locked copy still lets the visitor change, for example `showName`. */
  openKeys?: readonly string[];
}

/** The bounds of a free-size card, from its options (`freeResize` given as a function). */
export type CardFreeResizeOf<O extends CardOptionsValue> = (options: O) => CardFreeResize;

/** What a card folder's `card.tsx` exports as `card`. */
export interface CardSpec<O extends CardOptionsValue = object> {
  /** The folder name. */
  id: string;
  /** The key of the card's name in its own words files. */
  nameKey: string;
  /** A name taken from the options of a copy (the added widget's own name); undefined or empty falls back to `nameKey`. */
  nameOf?: (options: O, language: Language) => string | undefined;
  /** At most three, as Fenix CardGrid cell boxes. May be empty when `freeResize` is given. */
  sizes: readonly CardGridCells[];
  /** A larger limit on `sizes` than three; only Weather uses it (FT-C3 e). */
  maxSizes?: number;
  /** One of `sizes`; with no `sizes`, a size inside `freeResize`. */
  startSize: CardGridCells;
  /**
   * A free-size card: the visitor resizes it anywhere between these bounds (FT-C3 exception). Either the bounds, or a
   * function of the card's or copy's options when the bounds depend on them (the engine clamps the size into the new bounds).
   */
  freeResize?: CardFreeResize | CardFreeResizeOf<O>;
  options?: CardOptionsSpec<O>;
  copies?: CardCopiesSpec<O>;
  outside: readonly CardOutsideAddress[];
  /**
   * The card's own design, used while the visitor's surface is Default. `none` (the default): the card draws itself, with no frame.
   * `card`: the grid draws a Fenix Card around it. The visitor can still pick Solid, Transparent or a colour, which always draw a Card.
   */
  face?: 'card' | 'none';
  /**
   * True for a `face: 'none'` card whose Default design draws text straight on the page, with no fill under it (the
   * favorites strip's name). The platform then keeps that text readable on the background as it does under Transparent.
   */
  textOnPage?: boolean;
  /**
   * True for a card that is off the page until the visitor adds it from the widget gallery. It applies while nothing is
   * stored at `grid.hidden`; once the visitor hides or shows any card the stored list is the whole truth.
   */
  defaultHidden?: boolean;
  /** The face's padding: `sm` (the default) or `none` for a card whose content fills its face edge to edge. */
  facePadding?: 'sm' | 'none';
  /** Surface choices the options sheet leaves out for this card. A stored choice of one of them behaves as Default. */
  withoutSurfaces?: readonly ('transparent' | 'color')[];
  /** The card's own rows in its right-click menu, drawn between the page's rows (platform README, right-click menu). */
  menu?: (box: CardMenuBox<O>, tools: CardMenuTools<O>) => readonly CardMenuItem[];
  render: (box: CardBox<O>) => ReactNode;
}

/**
 * The one way to declare a card. `O` is read from `options.defaults`, so `box.options` and the options part are typed
 * for the card.
 */
export function defineCard<O extends CardOptionsValue = object>(spec: CardSpec<O>): CardSpec {
  // The platform handles every card's options as a plain object and never looks inside; the card's own types stop here.
  return spec as unknown as CardSpec;
}

/** One card folder as discovery sees it. A missing language is `undefined`. */
export interface CardFolder {
  folder: string;
  spec: CardSpec | undefined;
  /** Keyed by language code: English and Arabic are required (FT-W1), any other language is optional. */
  words: { en: CardWords | undefined; ar: CardWords | undefined } & Record<string, CardWords | undefined>;
}
