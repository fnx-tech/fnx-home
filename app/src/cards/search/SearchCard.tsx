import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Command,
  CommandItem,
  CommandList,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Popover,
  PopoverAnchor,
  PopoverContent,
  SearchBar,
  Text,
} from '@fenix/ui';
import { ChevronDown, Globe, SlidersHorizontal } from 'lucide-react';
import { type KeyboardEvent, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { optionsKey } from '../../platform/cards/entries';
import type { CardBox } from '../../platform/cards/types';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { listTools, matchTools, type Tool } from '../../platform/tools/tools';
import { usage } from '../../platform/usage/usage';
import { activeProvider, OPTIONS_VERSION, readOptions, type SearchOptions, shownProviders, upgradeOptions } from './options';
import { type SearchProvider, searchAddress } from './providers';

const PROVIDER_KEY = 'card.search.provider';
const PROVIDER_VERSION = 1;
const MAX_MATCHES = 4;
/** The Command's value while no row is highlighted; an empty value would make it highlight the first row. */
const NO_ROW = '(none highlighted)';
const MAX_MENU_ROWS = 10.5;
/** The height (px) of the bar around the 36 px (`md`) field. */
const FIELD_MD_BAR = 46;

/** The bar's drawn width (px) below which the full placeholder no longer fits beside the engine picker. */
const FULL_PLACEHOLDER_WIDTH = 340;

export interface SearchCardProps {
  box: CardBox;
  /** Opens an address in the same tab; tests replace it. */
  navigate?: (address: string) => void;
  store?: DeviceStore;
  tools?: readonly Tool[];
}

function openHere(address: string) {
  window.location.assign(address);
}

// The engine's shipped favicon, contained in a fixed 14 px square on a 20 px light tile (as the favorites strip does)
// so every engine reads the same size; if it fails to load, a neutral globe, never a letter mark.
function EngineIcon({ provider }: { provider: SearchProvider }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-5 shrink-0 items-center justify-center rounded-cards-xs bg-primary-foreground ring-1 ring-border"
    >
      <Avatar shape="rounded" size="xs" className="size-3.5">
        <AvatarImage src={provider.icon} alt="" className="object-contain" />
        <AvatarFallback>
          <Globe aria-hidden="true" className="size-3.5" />
        </AvatarFallback>
      </Avatar>
    </span>
  );
}

/** True when the node is laid out and narrower than `width` px; false while unknown. */
function useNarrowerThan(node: RefObject<HTMLElement | null>, width: number): boolean {
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const element = node.current;
    if (!element) return;
    const measure = () => {
      const drawn = element.getBoundingClientRect().width;
      setNarrow(drawn > 0 && drawn < width);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [node, width]);
  return narrow;
}

/** The drawn height (px) of the node, 0 while unknown and where there is no layout. */
function useDrawnHeight(node: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const element = node.current;
    if (!element) return;
    const measure = () => setHeight(element.getBoundingClientRect().height);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [node]);
  return height;
}

/** How many px the field lacks to show `text` whole as its placeholder; 0 where it fits or nothing can be measured. */
function placeholderLack(bar: HTMLElement, text: string): number {
  const input = bar.querySelector('input');
  const pen = input ? document.createElement('canvas').getContext('2d') : null;
  if (!input || !pen || input.offsetWidth === 0) return 0;
  const style = getComputedStyle(input);
  pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  // The text's own room: the padding holds the search icon and the clear button.
  const edges = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'] as const;
  const room = edges.reduce((left, edge) => left - (Number.parseFloat(style[edge]) || 0), input.offsetWidth);
  return Math.max(0, Math.ceil(pen.measureText(text).width - room));
}

/**
 * Whether the engine picker steps aside so the field shows its placeholder whole (a style's bracketed picker is wider than
 * another's, so this is measured, not set by squares). Once aside, it returns only when the bar has grown by what the
 * placeholder lacked, so it never flickers in and out.
 */
function usePickerAside(bar: RefObject<HTMLElement | null>, placeholder: string): boolean {
  const [returnAt, setReturnAt] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const measure = () => {
      const width = element.getBoundingClientRect().width;
      if (width === 0) return;
      setReturnAt((now) => {
        if (now !== null) return width >= now ? null : now;
        const lack = placeholderLack(element, placeholder);
        return lack > 0 ? width + lack : null;
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    // The field widens and narrows as the picker leaves and returns, while the bar keeps its width.
    const input = element.querySelector('input');
    if (input) observer.observe(input);
    return () => observer.disconnect();
  }, [bar, placeholder]);
  return returnAt !== null;
}

export function SearchCard({ box, navigate = openHere, store, tools = listTools() }: SearchCardProps) {
  const { language } = box;
  const { value: savedProvider, setValue: saveProvider } = useStoredValue<string>(PROVIDER_KEY, {
    version: PROVIDER_VERSION,
    store,
  });
  // The picker's engines live in the card's own options (the options sheet writes the same entry).
  const { value: savedOptions } = useStoredValue<SearchOptions>(optionsKey(box.id), {
    version: OPTIONS_VERSION,
    upgrade: upgradeOptions,
    store,
  });
  const options = readOptions(savedOptions ?? box.options);
  const provider = activeProvider(options, savedProvider);
  const engines = shownProviders(options);
  // Every engine and "Choose providers…" fit without scrolling (the separator is about a quarter row); past ten
  // rows the list scrolls with half a row showing.
  const menuRows = Math.min(engines.length + (box.openOptions ? 1.25 : 0), MAX_MENU_ROWS);
  const bar = useRef<HTMLElement>(null);
  const narrowBar = useNarrowerThan(bar, FULL_PLACEHOLDER_WIDTH);
  const barHeight = useDrawnHeight(bar);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);

  const words = query.trim();
  const matches = matchTools(tools, query).slice(0, MAX_MATCHES);
  const listOpen = words !== '' && dismissedFor !== query;
  // from 8 squares the engine's name shows beside its icon; narrower, the icon alone (the name stays for screen readers)
  const wide = box.w >= 8;
  // The 36 px field with its padding is 46 px tall: in a shorter box (a 40 px cell) the 32 px field is the nearest to fitting.
  const field = wide && (barHeight === 0 || barHeight >= FIELD_MD_BAR) ? 'md' : 'sm';
  const placeholder = box.t(box.w < 6 || narrowBar ? 'card.search.placeholder-short' : 'card.search.placeholder');
  const pickerAside = usePickerAside(bar, placeholder);

  const engineName = (p: SearchProvider) => box.t(`card.search.provider.${p.id}`);

  function change(next: string) {
    setQuery(next);
    setActive(-1);
    setDismissedFor(null);
  }

  /** Opens one of our tools from the results and counts it. */
  function openTool(tool: Tool) {
    usage.toolOpened(tool.id, 'search');
    navigate(tool.path);
  }

  // The bar calls this with "" after Escape clears it: that is a cancel, never a search of the old words.
  function search(value: string) {
    if (value.trim() === '') return;
    const chosen = listOpen ? matches[active] : undefined;
    if (chosen) openTool(chosen);
    else navigate(searchAddress(provider, value.trim(), language));
  }

  // Only keys typed in the search field; the provider Combobox keeps its own arrows and Escape.
  function onKeyDown(e: KeyboardEvent) {
    if (!(e.target instanceof HTMLInputElement)) return;
    if (e.key === 'Escape') {
      setDismissedFor(query);
      setActive(-1);
    } else if (listOpen && matches.length > 0 && e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % matches.length);
    } else if (listOpen && matches.length > 0 && e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? matches.length - 1 : i - 1));
    }
  }

  return (
    <Popover
      open={listOpen}
      onOpenChange={(next) => {
        if (!next) setDismissedFor(query);
      }}
    >
      <PopoverAnchor asChild>
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: the handler ignores every key that does not come from the search field inside. */}
        <search ref={bar} className="flex h-full w-full [container-type:inline-size] items-center" onKeyDown={onKeyDown}>
          <SearchBar
            size={field}
            className="w-full"
            value={query}
            onChange={change}
            onSearch={search}
            placeholder={placeholder}
            searchLabel={box.t('card.search.label')}
            clearLabel={box.t('card.search.clear')}
            locale={language}
          >
            {/* Aside, the picker is not drawn at all, so the bar draws no rule before it either. */}
            {!pickerAside && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    tone="neutral"
                    className={cn(
                      wide ? 'w-40 [@container(max-width:28rem)]:w-auto' : undefined,
                      '[@container(max-width:12rem)]:px-1.5 [@container(max-width:10rem)]:hidden',
                    )}
                    aria-label={`${engineName(provider)}, ${box.t('card.search.provider')}`}
                  >
                    <EngineIcon provider={provider} />
                    {/* narrow (a phone): the engine's icon alone, its name kept for screen readers; in a box of 10rem or less the picker steps aside so the field keeps its room */}
                    <span className={wide ? 'flex-1 truncate text-start [@container(max-width:28rem)]:sr-only' : 'sr-only'}>
                      {engineName(provider)}
                    </span>
                    <ChevronDown aria-hidden="true" className="text-text-muted [@container(max-width:12rem)]:hidden" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-48" visibleItems={menuRows}>
                  <DropdownMenuRadioGroup value={provider.id} onValueChange={(next) => saveProvider(next)}>
                    {/* Fenix's own slots: the dot in the indicator box at the start, then the icon tile and the name. */}
                    {engines.map((p) => (
                      <DropdownMenuRadioItem key={p.id} value={p.id} className="gap-2.5">
                        <EngineIcon provider={p} />
                        <span className="truncate">{engineName(p)}</span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  {box.openOptions && (
                    <>
                      <DropdownMenuSeparator />
                      {/* inset lines its icon up with the engines' tiles */}
                      <DropdownMenuItem inset className="gap-2.5" onSelect={() => box.openOptions?.()}>
                        <span aria-hidden="true" className="inline-flex size-5 shrink-0 items-center justify-center">
                          <SlidersHorizontal className="size-4 text-text-muted" />
                        </span>
                        {box.t('card.search.choose')}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </SearchBar>
        </search>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (e.target instanceof Element && e.target.closest('search, [role="menu"]')) e.preventDefault();
        }}
      >
        {matches.length > 0 && (
          <Command
            shouldFilter={false}
            value={matches[active]?.id ?? NO_ROW}
            onValueChange={(next) => {
              const row = matches.findIndex((tool) => tool.id.toLowerCase() === next.toLowerCase());
              if (row >= 0) setActive(row);
            }}
            label={box.t('card.search.matches')}
          >
            <CommandList label={box.t('card.search.matches')}>
              {matches.map((tool) => (
                <CommandItem key={tool.id} value={tool.id} onSelect={() => openTool(tool)}>
                  <Avatar shape="rounded" size="xs" className="size-5">
                    <AvatarImage src={tool.icon} alt="" className="object-contain" />
                    <AvatarFallback>
                      <Globe aria-hidden="true" className="size-4" />
                    </AvatarFallback>
                  </Avatar>
                  {tool.name[language]}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        )}
        <Text size="xs" tone="muted">
          {/* Touch (no mouse) has no Enter key to press: the CSS pointer query picks the line. */}
          <span className="pointer-coarse:hidden" data-hint="keyboard">
            {box.t('card.search.enter')} · {engineName(provider)}
          </span>
          <span className="hidden pointer-coarse:inline" data-hint="touch">
            {box.t('card.search.touch')} {engineName(provider)}
          </span>
        </Text>
      </PopoverContent>
    </Popover>
  );
}
