import { Card, Empty, EmptyDescription, EmptyHeader, EmptyTitle, Text } from '@fenix/ui';
import { useEffect, useState } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { useBoxSize } from '../../platform/cards/useBoxSize';
import { useBookmarkSites } from '../../platform/extension/useBookmarkSites';
import { AllDialog } from './AllDialog';
import { BookmarkNotice } from './BookmarkNotice';
import { sitesFromBookmarks } from './bookmarkSites';
import { tileGrid, visibleSites } from './capacity';
import { type FavoritesOptions, orderedSites, readOptions, stripTitle } from './options';
import { AllButton, SiteButton } from './SiteButton';
import { useStripFit } from './useStripFit';
import { useTilesFit } from './useTilesFit';

/** Where the sites sit on each line; start and end follow the page direction, so the "+N" button ends the last line. */
const JUSTIFY = { center: 'justify-center', start: 'justify-start', end: 'justify-end' } as const;
/** The stacked heading's place on its own line, following the same alignment as the sites. */
const TEXT = { center: 'text-center', start: 'text-start', end: 'text-end' } as const;

/**
 * The layouts a box too small for the full strip steps down through, each only when the measured one still does not fit:
 * 1 drops the name, 2 also narrows the side padding, 3 also shortens the "All n" button to its count.
 */
const LAST_LEVEL = 3;

/**
 * What sits under the buttons, by the visitor's surface. The buttons are the same on every one (`SiteButton.tsx`):
 * Default has the platform's backdrop plate under them (`CardFace`), Solid the platform's Fenix Card, Transparent nothing (the page), Colour a Fenix Card filled with
 * the picked colour. The card is paint around the flow `useStripFit` measures; the buttons are the measured items.
 */
const SURFACE = { default: 'buttons', solid: 'card', transparent: 'none', color: 'colour' } as const;

/** The counted phrase for `n` sites, in the plural form the language needs ("{n}" in the words is the number). */
function countPhrase(n: number, language: string, t: (key: string) => string): string {
  const form = `card.favorites.count.${new Intl.PluralRules(language).select(n)}`;
  const text = t(form);
  return (text === form ? t('card.favorites.count.other') : text).replace('{n}', String(n));
}

/** One favorites strip: its name, then its sites' favicons flowing in rows as far as the card's size allows. */
export function Strip({ box }: { box: CardBox<FavoritesOptions> }) {
  const [open, setOpen] = useState(false);
  const options = readOptions(box.options);
  const title = stripTitle(options, box.t);
  // a strip that takes its sites from a bookmark folder reads them through the extension (read-only); a still preview asks nothing
  const bookmarks = useBookmarkSites(options.source && !box.preview ? options.source.folderId : undefined);
  const sites = options.source ? sitesFromBookmarks(bookmarks.bookmarks) : orderedSites(options);
  // the box's real size (not its cell count) decides how far the strip steps down; the level is kept only for the size and content it was found for
  const { ref: frameRef, width: frameWidth, height: frameHeight } = useBoxSize();
  const [stepped, setStepped] = useState({ key: '', level: 0 });
  // the site names sit beside their icons when the strip's option is on; off, each name is its icon's tooltip
  const named = options.showSiteNames;
  const auto = options.iconSize === 'auto';
  const surface = box.surface ?? 'default';
  const part = SURFACE[surface];
  const stepKey = JSON.stringify([frameWidth, frameHeight, sites, named, options.iconSize, options.showName, title, box.language, box.h]);
  const level = stepped.key === stepKey ? stepped.level : 0;
  const titled = options.showName && level < 1;
  const inline = titled && box.h < 2;
  const stacked = titled && !inline;
  // the setting (never the size Auto settles on) is in the signature, so a settled choice does not start a new measure
  const signature = JSON.stringify([sites, named, options.iconSize, inline, stacked, level, title, box.language, options.align]);
  const {
    ref,
    shown: measured,
    measuring,
    size: autoSize,
    bare,
    broken,
  } = useStripFit({
    count: sites.length,
    skip: titled && sites.length > 0 ? 1 : 0,
    signature,
    auto,
    names: named,
    lead: stacked,
  });
  useEffect(() => {
    if (broken && level < LAST_LEVEL) setStepped({ key: stepKey, level: level + 1 });
  }, [broken, level, stepKey]);
  // Auto in a box that holds two rows of tiles for every site: a grid of tiles in place of the lines of buttons. While a
  // tile cuts its name the tiles step down: compact, then compact in one column fewer each time, then the buttons.
  const tileKey = JSON.stringify([frameWidth, frameHeight, sites, named, options.showName, title, box.language]);
  const { ref: tilesRef, level: tilesLevel } = useTilesFit(tileKey);
  const sized = auto ? tileGrid(frameWidth, frameHeight, options.showName, sites.length) : null;
  const tiles =
    sized && tilesLevel > 1 ? tileGrid(frameWidth, frameHeight, options.showName, sites.length, sized.columns - (tilesLevel - 1)) : sized;
  const tileScale = tilesLevel > 0 ? 'compact' : tiles?.scale;
  // Auto drops the names (icons only) when that shows more sites
  const labelled = named && !bare;
  // Auto draws large buttons or small ones, whichever the measuring settled on (large before it and where there is no layout)
  const iconSize = options.iconSize === 'auto' ? autoSize : options.iconSize;
  // the estimate holds until the strip is measured, and where there is no layout
  const shown = measured ?? visibleSites(sites.length, box.w, box.h, options.showName, labelled, iconSize);
  const all = (
    <AllButton
      key={`${iconSize}-${level >= LAST_LEVEL}`}
      label={box.t('card.favorites.all')}
      count={sites.length}
      size={iconSize}
      bare={level >= LAST_LEVEL}
      onClick={() => setOpen(true)}
    />
  );
  // the name is bold text on every surface, with no badge
  const heading = (
    <Text
      as={inline ? 'span' : 'p'}
      size="sm"
      weight="bold"
      className={`shrink-0 whitespace-nowrap ${inline ? '' : `w-full ${TEXT[options.align]}`}`}
    >
      {title}
    </Text>
  );

  const strip = (
    <nav
      ref={frameRef}
      aria-label={title || box.t('card.favorites.name')}
      className={`relative isolate flex size-full min-w-0 flex-col justify-center overflow-hidden ${tiles ? 'gap-2 px-4 py-3' : `gap-1 ${level >= 2 ? 'px-1' : 'px-4'}`}`}
      data-part="frame"
      data-surface={part}
      data-level={level}
    >
      {stacked && sites.length === 0 && heading}
      {tiles ? (
        <>
          {options.showName && heading}
          <div
            ref={tilesRef}
            className="grid min-h-0 flex-1 gap-2"
            style={{
              gridTemplateColumns: `repeat(${tiles.columns}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${tiles.rows}, minmax(0, 1fr))`,
            }}
            data-part="tiles"
            data-scale={tileScale}
          >
            {sites.map((site) => (
              <SiteButton key={site.id} site={site} t={box.t} labelled={named} tileScale={tileScale} preview={box.preview} />
            ))}
          </div>
        </>
      ) : sites.length === 0 && options.source ? (
        <BookmarkNotice state={box.preview ? 'loading' : bookmarks.status} t={box.t} onAllow={bookmarks.allow} />
      ) : sites.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{box.t('card.favorites.empty.title')}</EmptyTitle>
            <EmptyDescription>{box.t('card.favorites.empty.description')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          ref={ref}
          className={`flex min-h-0 min-w-0 flex-1 flex-wrap items-center gap-1 ${JUSTIFY[options.align]} ${measuring ? 'content-start' : 'content-center'}`}
        >
          {titled && heading}
          {/* while measuring every site and then the button are in the flow, so each real width can be read; afterwards only the fitting ones */}
          {sites.map(
            (site, index) =>
              (measuring || index < shown) && (
                <SiteButton
                  key={`${site.id}-${iconSize}`}
                  site={site}
                  t={box.t}
                  labelled={labelled}
                  size={iconSize}
                  preview={box.preview}
                />
              ),
          )}
          {(measuring || shown < sites.length) && all}
        </div>
      )}
      <AllDialog
        open={open}
        onOpenChange={setOpen}
        sites={sites}
        title={title || box.t('card.favorites.name')}
        count={countPhrase(sites.length, box.language, box.t)}
        language={box.language}
        t={box.t}
        preview={box.preview}
      />
    </nav>
  );
  // Colour: the strip on a Fenix Card that takes the picked colour as its fill (Solid's card is the platform's own)
  if (surface === 'color' && box.surfaceColor)
    return (
      <Card padding="none" surfaceColor={box.surfaceColor} className="size-full overflow-hidden" data-part="card">
        {strip}
      </Card>
    );
  return strip;
}
