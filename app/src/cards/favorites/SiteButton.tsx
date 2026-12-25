import { Button, Text, Tooltip, TooltipContent, TooltipTrigger } from '@fenix/ui';
import { type ReactNode, useState } from 'react';
import { Count } from '../tools/ToolButton';
import type { FavoriteSite, IconSize } from './options';
import { SiteIcon } from './SiteLink';
import { safeHref, siteName } from './siteInfo';

/**
 * The strip's button is a Fenix Button of the default variant on every surface (fill, edge, shadow and corners from the
 * style), with layout only set on it (UI-U2). Its height follows the icon size (the tile 20 / 24 / 32 px in a 28 / 36 / 44 px button), so the icon
 * always sits fully inside, centred; on a touch screen every size is 44 px tall (and a square one 44 px wide). The start padding equals the space above the tile, 8 px sit between the tile and
 * the name and 12 px after it; logical properties, so it mirrors in Arabic. Without a name it is a square around the tile (`shape="square"`: the style's brackets, which would sit loose beside an icon, are not drawn).
 */
const SHAPE = {
  sm: {
    button: 'xs',
    box: 'h-7 pointer-coarse:h-11',
    square: 'w-7 pointer-coarse:w-11',
    start: 'ps-1',
    end: 'pe-1',
    tile: 'size-5 rounded-cards-xs',
    favicon: 'size-3.5',
    text: 'xs',
  },
  md: {
    button: 'sm',
    box: 'h-9 pointer-coarse:h-11',
    square: 'w-9 pointer-coarse:w-11',
    start: 'ps-1.5',
    end: 'pe-1.5',
    tile: 'size-6 rounded-cards-xs',
    favicon: 'size-4.5',
    text: 'sm',
  },
  lg: {
    button: 'sm',
    box: 'h-11',
    square: 'w-11',
    start: 'ps-1.5',
    end: 'pe-1.5',
    tile: 'size-8 rounded-cards-sm',
    favicon: 'size-6',
    text: 'sm',
  },
} as const;

/**
 * Layout for the Button. `site`: the tile first (as much padding before it as above it), the name last (12 px after
 * it). `all`: the mirror of it for the "All n" button, the label first (12 px before it) and the count badge last.
 */
function classes(size: IconSize, named: boolean, order: 'site' | 'all' = 'site'): string {
  const shape = SHAPE[size];
  const base = `${shape.box} shrink-0 gap-2 py-0 [&_svg]:size-3.5`;
  if (!named) return `${base} ${shape.square} justify-center px-0`;
  return `${base} ${order === 'site' ? `${shape.start} pe-3` : `ps-3 ${shape.end}`}`;
}

/**
 * A site drawn as a tile of the strip's tile grid (`tileGrid`, capacity.ts): the same Button, stretched to its grid
 * cell, the icon over the name, centred. A row of one item, so the style's brackets sit at its two ends and take no
 * line. `regular` draws a 40 px icon tile and body text, `roomy` a 56 px one and larger text, `compact` the 40 px
 * one with small text and less padding, for a name that `regular` cuts (`useTilesFit`).
 */
const TILE_FORM = {
  compact: { button: 'w-full min-w-0 overflow-hidden px-1.5 py-1.5', tile: 'size-10 rounded-cards-md', favicon: 'size-7', text: 'xs' },
  regular: { button: 'w-full min-w-0 overflow-hidden px-2 py-2', tile: 'size-10 rounded-cards-md', favicon: 'size-7', text: 'sm' },
  roomy: { button: 'w-full min-w-0 overflow-hidden px-4 py-3', tile: 'size-14 rounded-cards-lg', favicon: 'size-9', text: 'lg' },
} as const;

export type TileScale = keyof typeof TILE_FORM;

/** The tile every favicon sits on: a light square with the style's corner at the Avatar step of its size (the primary's own foreground), so odd favicons look alike. */
function Tile({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      data-part="tile"
      className={`inline-flex shrink-0 items-center justify-center bg-primary-foreground ${className}`}
    >
      {children}
    </span>
  );
}

interface SiteButtonProps {
  site: FavoriteSite;
  t: (key: string) => string;
  /** The name shows beside the icon (under it in a tile); otherwise it is the tooltip and the button is square. */
  labelled: boolean;
  size?: IconSize;
  /** Drawn as a tile of the strip's tile grid, at this scale, instead of a button on a line. */
  tileScale?: TileScale;
  preview?: boolean;
}

/** One site as a Fenix button: the whole of it is the link. */
export function SiteButton({ site, t, labelled, size = 'sm', tileScale, preview }: SiteButtonProps) {
  const name = siteName(site, t);
  // The page's right-click menu opens over the link; its tooltip stays shut until the pointer leaves.
  const [tipOpen, setTipOpen] = useState(false);
  const [menuOpened, setMenuOpened] = useState(false);
  const form = tileScale && TILE_FORM[tileScale];
  const tile = (
    <Tile className={form ? form.tile : SHAPE[size].tile}>
      <SiteIcon site={site} size={form ? 'lg' : size} preview={preview} className={form ? form.favicon : SHAPE[size].favicon} />
    </Tile>
  );
  if (form) {
    const link = (
      <Button asChild size="md" stretch wrap className={form.button} data-part="site-tile">
        <a
          href={safeHref(site.address)}
          aria-label={labelled ? undefined : name}
          onContextMenu={() => {
            setMenuOpened(true);
            setTipOpen(false);
          }}
          onPointerLeave={() => setMenuOpened(false)}
        >
          <span className="flex min-w-0 flex-1 flex-col items-center justify-center gap-2 self-stretch text-center">
            {tile}
            {labelled && (
              <Text as="span" size={form.text} weight="medium" className="line-clamp-2 w-full break-normal" data-part="site-tile-name">
                {name}
              </Text>
            )}
          </span>
        </a>
      </Button>
    );
    if (labelled) return link;
    return (
      <Tooltip open={tipOpen} onOpenChange={(next) => setTipOpen(next && !menuOpened)}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent>{name}</TooltipContent>
      </Tooltip>
    );
  }
  if (labelled) {
    return (
      <Button asChild size={SHAPE[size].button} className={classes(size, true)}>
        <a href={safeHref(site.address)}>
          {tile}
          <Text size={SHAPE[size].text} weight="medium">
            {name}
          </Text>
        </a>
      </Button>
    );
  }
  return (
    <Tooltip open={tipOpen} onOpenChange={(next) => setTipOpen(next && !menuOpened)}>
      <TooltipTrigger asChild>
        <Button asChild size={SHAPE[size].button} shape="square" className={classes(size, false)}>
          <a
            href={safeHref(site.address)}
            aria-label={name}
            onContextMenu={() => {
              setMenuOpened(true);
              setTipOpen(false);
            }}
            onPointerLeave={() => setMenuOpened(false)}
          >
            {tile}
          </a>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The "All n" button beside the site buttons: the same height, fill and padding, the label and the count. `bare` is the
 * smallest form for a box with no room for the label: the count alone in a square button (`shape="square"` drops the
 * style's brackets too), the label kept as its name.
 */
export function AllButton({
  label,
  count,
  size = 'sm',
  bare = false,
  onClick,
}: {
  label: string;
  count: number;
  size?: IconSize;
  bare?: boolean;
  onClick: () => void;
}) {
  if (bare)
    return (
      <Button size="sm" shape="square" aria-label={`${label} ${count}`} className="shrink-0" onClick={onClick}>
        <Count>{count}</Count>
      </Button>
    );
  return (
    <Button size={SHAPE[size].button} className={classes(size, true, 'all')} onClick={onClick}>
      <Text size={SHAPE[size].text} weight="medium">
        {label}
      </Text>
      <Count>{count}</Count>
    </Button>
  );
}
