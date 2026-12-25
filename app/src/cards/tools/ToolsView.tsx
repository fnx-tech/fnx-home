import { Badge, Button, Text } from '@fenix/ui';
import { ListChecks, type LucideIcon, Wrench } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { useBoxSize } from '../../platform/cards/useBoxSize';
import type { Language } from '../../platform/language/languages';
import { type Tool, type ToolCategory, usedCategories } from '../../platform/tools/tools';
import { usage } from '../../platform/usage/usage';
import { countPhrase } from './count';
import { gridFit, shelfLayout, type TileLayout, type TileScale, tileLayout, tileScale } from './fit';
import { CATEGORY_ICONS, toolIcon } from './icons';
import { DEFAULTS, shapeOf, type ToolsOptions, type ToolsShape } from './options';
import { AllButton, IconTile, ToolButton } from './ToolButton';
import { ALL, type Filter, ToolsDialog } from './ToolsDialog';
import { useGridFit, useStripFit } from './useStripFit';

/** The smallest grid tile (px); the grid shows as many columns and rows of it as the area holds. */
const TILE_WIDTH = 120;
const TILE_HEIGHT = 76;
/** The estimate used before the widget is measured and where there is no layout (jsdom): 64 px cells. */
const CELL = 64;

export interface ToolsViewProps {
  t: (key: string) => string;
  language: Language;
  /** The widget's size in cells: one row tall is the strip, two or more the grid. */
  w: number;
  h: number;
  tools: readonly Tool[];
  options?: ToolsOptions;
  /** The ids of the visitor's starred tools (`tools.favorites`); their categories come first. */
  favorites?: readonly string[];
  surface?: CardBox['surface'];
  surfaceColor?: string;
  /** Opens the options sheet, where the tools are chosen; unset where it cannot open (the gallery). */
  openOptions?: () => void;
}

/**
 * The widget's own design: a shelf wearing the Fenix card's look (its corner, fill, edge and shadow, as `Card` draws them
 * for the active style); a primary disc with a wrench marks it. Colour fills the same shelf with the picked colour
 * (B1 a2, FT-C7 b); Transparent keeps the corner with no fill, edge or shadow; Solid leaves the frame to the platform's Card.
 */
function shelfClass(shape: ToolsShape, surface: CardBox['surface'], surfaceColor: string | undefined, tight: boolean): string {
  if (surface === 'solid') return 'h-full';
  const padding = shape === 'strip' ? (tight ? 'px-2 py-0' : 'px-2 py-1') : tight ? 'p-1' : 'p-3';
  const form = `h-full rounded-tilt-cards-xl ${padding}`;
  if (surface === 'transparent') return form;
  const edge = 'border-cards border-cards-line shadow-surface backdrop-cards text-text';
  if (surface === 'color' && surfaceColor) return `${form} ${edge}`;
  return `${form} ${edge} bg-cards-surface [background-image:var(--cards-fill),var(--cards-finish)]`;
}

/** The items that pass `isFavorite` first; each group keeps its own order. */
function favoritesFirst<T>(items: readonly T[], isFavorite: (item: T) => boolean): T[] {
  return [...items.filter(isFavorite), ...items.filter((item) => !isFavorite(item))];
}

/** One button or tile: a category (opens the dialog on it) or a chosen tool (its link, counted when opened). */
interface Entry {
  key: string;
  icon: LucideIcon;
  /** The tool's own icon, when it has one. */
  image?: string;
  label: string;
  /** Under the label in a grid tile: the tool count, or the tool's category. */
  detail: string;
  href?: string;
  /** A category opens the dialog; a tool counts its opening on the link. */
  onOpen?: () => void;
}

/**
 * Layout for a grid tile's Button. It is a row on purpose: the style's own brackets are two more items of the button
 * (`::before` and `::after`), and in a column they would take a line each; the tile's content is one item, `TileBody`,
 * so they sit at its two ends. 6 px above and below, 24 px tile, 4 px, then the two text lines (20 + 16 px) make the
 * stacked tile's 76 px; `layout` says how it is drawn when the cell is shorter or taller.
 */
const TILE_BASE = 'w-full min-w-0 gap-1 overflow-hidden';
const TILE = `${TILE_BASE} px-2.5 py-1.5 justify-start text-start`;
/** A roomy tile keeps 16 px on each side and 12 px above and below its larger icon and name. */
const TILE_ROOMY = `${TILE_BASE} px-4 py-3 justify-start text-start`;
/** The tile too short for two lines and the count: the name alone, with 2 px above and below (`py-0.5`) so two 20 px lines fit inside a 3 px style edge. */
const TILE_DENSE = `${TILE_BASE} px-2.5 py-0.5 justify-start text-start`;
const ALL_TILE = `${TILE_BASE} px-2.5 py-1.5 justify-center text-center`;

/** The icon tile, its glyph (the Button's `iconSize`) and the name's text size of a stacked tile at each scale. */
const SCALE = {
  regular: { icon: 'size-6', glyph: 'sm', name: 'sm' },
  tall: { icon: 'size-8', glyph: 'md', name: 'sm' },
  roomy: { icon: 'size-10', glyph: 'xl', name: 'base' },
} as const;

function tileClass(layout: TileLayout, scale: TileScale): string {
  if (layout.dense) return TILE_DENSE;
  return layout.stacked && scale === 'roomy' ? TILE_ROOMY : TILE;
}

function TileBody({ entry, layout, scale }: { entry: Entry; layout: TileLayout; scale: TileScale }) {
  return (
    <span className={`flex min-w-0 flex-1 self-stretch flex-col items-start ${layout.stacked ? 'justify-between' : 'justify-center'}`}>
      {layout.stacked && <IconTile icon={entry.icon} image={entry.image} tone="solid" className={SCALE[scale].icon} />}
      <span className="flex w-full min-w-0 flex-col">
        <Text
          size={layout.stacked ? SCALE[scale].name : 'sm'}
          weight="semibold"
          className={layout.lines === 2 ? 'line-clamp-2 break-words' : 'truncate'}
        >
          {entry.label}
        </Text>
        {layout.detail && (
          <Text size="xs" tone="muted" className="truncate">
            {entry.detail}
          </Text>
        )}
      </span>
    </span>
  );
}

function Tile({ entry, layout, scale }: { entry: Entry; layout: TileLayout; scale: TileScale }) {
  const body = <TileBody entry={entry} layout={layout} scale={scale} />;
  if (entry.href)
    return (
      <Button
        asChild
        variant="outline"
        size="md"
        iconSize={layout.stacked ? SCALE[scale].glyph : 'sm'}
        stretch
        wrap
        className={tileClass(layout, scale)}
        data-part="tile-button"
        onClick={entry.onOpen}
      >
        <a href={entry.href}>{body}</a>
      </Button>
    );
  return (
    <Button
      variant="outline"
      size="md"
      iconSize={layout.stacked ? SCALE[scale].glyph : 'sm'}
      stretch
      wrap
      className={tileClass(layout, scale)}
      data-part="tile-button"
      onClick={entry.onOpen}
    >
      {body}
    </Button>
  );
}

function AllTile({ label, count, roomy = false, onClick }: { label: string; count: number; roomy?: boolean; onClick: () => void }) {
  return (
    <Button
      variant="edge"
      size="md"
      iconSize="sm"
      stretch
      wrap
      aria-label={`${label} ${count}`}
      className={ALL_TILE}
      data-part="tile-button"
      onClick={onClick}
    >
      <span className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1">
        <Text size={roomy ? 'base' : 'sm'} weight="semibold">
          {label}
        </Text>
        <Badge size="xs" shape="pill" tone="neutral">
          {count}
        </Badge>
      </span>
    </Button>
  );
}

export function ToolsView({
  t,
  language,
  w,
  h,
  tools,
  options = DEFAULTS,
  favorites = [],
  surface = 'default',
  surfaceColor,
  openOptions,
}: ToolsViewProps) {
  const [open, setOpen] = useState<Filter | null>(null);
  const shape = shapeOf(h);
  // the shelf's real size (not its cell count) decides what it draws so that nothing is cut
  const { ref: shelfRef, width: shelfWidth, height: shelfHeight } = useBoxSize();
  const layout = shelfLayout(shape, shelfHeight, surface !== 'solid');
  const categoryName = (c: ToolCategory) => t(`card.tools.category.${c}`);
  const name = (tool: Tool) => tool.name[language] ?? tool.name.en;

  const entries: Entry[] =
    options.show === 'favorites'
      ? options.favorites.flatMap((id) => {
          const tool = tools.find((candidate) => candidate.id === id);
          return tool
            ? [
                {
                  key: tool.id,
                  icon: toolIcon(tool),
                  image: tool.icon,
                  label: name(tool),
                  detail: categoryName(tool.category),
                  href: tool.path,
                  onOpen: () => usage.toolOpened(tool.id, 'tools-card'),
                },
              ]
            : [];
        })
      : favoritesFirst(usedCategories(tools), (c) => tools.some((x) => x.category === c && favorites.includes(x.id))).map((c) => ({
          key: c,
          icon: CATEGORY_ICONS[c],
          label: categoryName(c),
          detail: countPhrase('card.tools.count', tools.filter((x) => x.category === c).length, language, t),
          onOpen: () => setOpen(c),
        }));
  const empty = options.show === 'favorites' && entries.length === 0;

  const fill = surface === 'color' ? surfaceColor : undefined;
  const clear = surface === 'transparent';
  const label = t('card.tools.all');

  const mark = (named: boolean) => (
    <span className="flex shrink-0 items-center gap-2" data-part="heading">
      <span
        aria-hidden="true"
        className={`grid size-7 shrink-0 place-items-center rounded-pill ${clear ? 'text-text' : 'bg-primary text-primary-foreground'}`}
        data-part="mark"
      >
        <Wrench className="size-3.5" strokeWidth={2.25} />
      </span>
      <Text size="sm" weight="semibold" className={`whitespace-nowrap ${named ? '' : 'sr-only'}`}>
        {t('card.tools.label')}
      </Text>
    </span>
  );

  const choose = openOptions && (
    <Button size="sm" variant="outline" icon={ListChecks} onClick={openOptions}>
      {t('card.tools.choose')}
    </Button>
  );

  return (
    <div
      ref={shelfRef}
      className={`flex w-full min-w-0 overflow-hidden ${shape === 'strip' ? 'items-center' : 'flex-col gap-2'} ${shelfClass(shape, surface, surfaceColor, layout.tight)}`}
      style={fill ? { backgroundColor: fill } : undefined}
      data-part="shelf"
      data-shape={shape}
      data-tight={layout.tight || undefined}
      data-surface={surface === 'solid' ? 'card' : clear ? 'none' : fill ? 'colour' : 'own'}
    >
      {shape === 'strip' ? (
        empty ? (
          <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
            {mark(true)}
            <Text size="sm" tone="muted" className="truncate">
              {t('card.tools.empty.title')}
            </Text>
            {choose}
          </div>
        ) : (
          <Strip
            entries={entries}
            w={w}
            mark={mark}
            language={language}
            tight={layout.tight}
            boxKey={`${shelfWidth}x${shelfHeight}`}
            onAll={() => setOpen(ALL)}
            allLabel={label}
            allCount={tools.length}
          />
        )
      ) : (
        <>
          {layout.heading && mark(true)}
          {empty ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-center">
              <Text size="sm" weight="semibold">
                {t('card.tools.empty.title')}
              </Text>
              <Text size="xs" tone="muted">
                {t('card.tools.empty.description')}
              </Text>
              {choose}
            </div>
          ) : (
            <Grid entries={entries} w={w} h={h}>
              {(roomy) => <AllTile label={label} count={tools.length} roomy={roomy} onClick={() => setOpen(ALL)} />}
            </Grid>
          )}
        </>
      )}
      <ToolsDialog open={open} onClose={() => setOpen(null)} tools={tools} language={language} t={t} starred={favorites} />
    </div>
  );
}

/** The layouts a strip too narrow for its full line steps down through, each only while the measured line still does not fit: 1 keeps only the heading's mark, 2 drops the heading. */
const LAST_LEVEL = 2;

/** One line of buttons: the heading, as many as fit (measured), then "All tools". */
function Strip({
  entries,
  w,
  mark,
  language,
  tight,
  boxKey,
  allLabel,
  allCount,
  onAll,
}: {
  entries: readonly Entry[];
  w: number;
  mark: (named: boolean) => ReactNode;
  language: Language;
  tight: boolean;
  boxKey: string;
  allLabel: string;
  allCount: number;
  onAll: () => void;
}) {
  // the level is kept only for the box and labels it was found for: a resize or a change starts again from the full line
  const stepKey = JSON.stringify([boxKey, entries.map((entry) => entry.label), language]);
  const [stepped, setStepped] = useState({ key: '', level: 0 });
  const level = stepped.key === stepKey ? stepped.level : 0;
  // the labels and the language change the widths; a change measures again
  const signature = JSON.stringify([entries.map((entry) => entry.label), language, tight, level]);
  const { ref, shown: measured, measuring, broken } = useStripFit({ count: entries.length, skip: level >= 2 ? 0 : 1, signature });
  useEffect(() => {
    if (broken && level < LAST_LEVEL) setStepped({ key: stepKey, level: level + 1 });
  }, [broken, level, stepKey]);
  // before the first measure and where there is no layout: about 150 px a button after the heading and "All tools"
  const shown = measured ?? Math.min(entries.length, Math.max(1, Math.floor((w * CELL - 240) / 150)));
  return (
    <div
      ref={ref}
      className={`flex h-full min-h-0 min-w-0 flex-1 flex-wrap items-center gap-2 overflow-hidden ${measuring ? 'content-start' : 'content-center'}`}
      data-level={level}
    >
      {level < 2 && mark(level < 1)}
      {entries.map(
        (entry, index) =>
          (measuring || index < shown) && (
            <ToolButton
              key={entry.key}
              icon={entry.icon}
              image={entry.image}
              label={entry.label}
              href={entry.href}
              compact={tight}
              onClick={entry.onOpen}
            />
          ),
      )}
      <AllButton label={allLabel} count={allCount} compact={tight} onClick={onAll} />
    </div>
  );
}

/**
 * Tiles in as many columns and rows of the smallest tile as the area holds, the rows sharing out the whole height;
 * "All tools" (`children`, told whether the tiles are roomy) takes the last place.
 */
function Grid({ entries, w, h, children }: { entries: readonly Entry[]; w: number; h: number; children: (roomy: boolean) => ReactNode }) {
  const { ref, fit: measured, area } = useGridFit({ count: entries.length, tileWidth: TILE_WIDTH, tileHeight: TILE_HEIGHT });
  const fit =
    measured ??
    gridFit({ width: w * CELL - 24, height: h * CELL - 60, gap: 8, tileWidth: TILE_WIDTH, tileHeight: TILE_HEIGHT }, entries.length);
  // a tile's size is the area's share; unmeasured (0) draws the regular stacked tile
  const cellHeight = area && measured ? (area.height - area.gap * (fit.rows - 1)) / fit.rows : 0;
  const cellWidth = area && measured ? (area.width - area.gap * (fit.columns - 1)) / fit.columns : 0;
  const layout = tileLayout(cellHeight);
  const scale = layout.stacked ? tileScale(cellWidth, cellHeight) : 'regular';
  return (
    <div className="min-h-0 flex-1">
      <div
        ref={ref}
        className="grid h-full gap-2"
        style={{
          gridTemplateColumns: `repeat(${fit.columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${fit.rows}, minmax(0, 1fr))`,
        }}
        data-part="grid"
        data-scale={scale}
      >
        {entries.slice(0, fit.shown).map((entry) => (
          <Tile key={entry.key} entry={entry} layout={layout} scale={scale} />
        ))}
        {children(scale === 'roomy')}
      </div>
    </div>
  );
}
