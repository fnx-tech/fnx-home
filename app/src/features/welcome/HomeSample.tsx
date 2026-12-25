import { DialogHero, useIsPhone } from '@fenix/ui';
import { type ReactNode, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { DEFAULT_SKY, SkyPreview } from '../../looks/sky';
import { CardFace } from '../../platform/cards/CardFace';
import { discoverCards } from '../../platform/cards/discover';
import { asOptions } from '../../platform/cards/entries';
import type { CardFolder } from '../../platform/cards/types';
import type { Language } from '../../platform/language/languages';

/** The page grid's cell and gap (px), as the widget gallery draws a card at its real size before scaling it. */
const CELL = 64;
const GAP = 16;
const px = (cells: number) => cells * CELL + (cells - 1) * GAP;

interface Placed {
  /** The card folder, and for a card that ships copies the copy drawn (the AI favorites strip). */
  card: string;
  copy?: string;
  w: number;
  h: number;
  /** Options laid over the card's own, as a visitor's choice would be. */
  options?: object;
}

function findFolder(folders: readonly CardFolder[], id: string) {
  return folders.find((folder) => folder.folder === id);
}

/** One card drawn as the widget gallery draws it: the page's own face, the card's still picture, no fetch and no timers. */
function CardPicture({ folder, placed, language }: { folder: CardFolder; placed: Placed; language: Language }) {
  const spec = folder.spec;
  if (!spec) return null;
  const copy = placed.copy ? spec.copies?.builtIn?.find((one) => one.id === placed.copy) : undefined;
  const options = { ...asOptions(copy?.options ?? spec.options?.defaults), ...placed.options };
  const words = folder.words[language] ?? folder.words.en ?? {};
  const t = (key: string) => words[key] ?? folder.words.en?.[key] ?? key;
  return (
    <CardFace face={spec.face} padding={spec.facePadding} textOnPage={spec.textOnPage}>
      <Suspense fallback={null}>
        {spec.render({
          w: placed.w,
          h: placed.h,
          size: `${placed.w}x${placed.h}`,
          t,
          language,
          options,
          id: copy?.id ?? spec.id,
          preview: true,
        })}
      </Suspense>
    </CardFace>
  );
}

/** Scales `children`, drawn at `width` by `height`, down to the width it is given; never up. */
function Fit({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setRoom(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const scale = room ? Math.min(1, room / width) : 0;
  return (
    <div ref={box} className="flex w-full justify-center" style={{ height: height * scale }}>
      {scale > 0 && (
        <div
          className="shrink-0 origin-top"
          style={{ width, height, transform: `scale(${scale})`, marginInline: (-width * (1 - scale)) / 2 }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Cards laid on the page grid, row by row; each row is centred as the homepage centres its column. */
function Rows({ rows, columns, language }: { rows: readonly (readonly Placed[])[]; columns: number; language: Language }) {
  const folders = discoverCards([language]);
  const width = px(columns);
  const height = rows.reduce((sum, row) => sum + px(Math.max(...row.map((one) => one.h))), 0) + GAP * (rows.length - 1);
  return (
    <Fit width={width} height={height}>
      <div className="flex flex-col" style={{ gap: GAP }}>
        {rows.map((row) => (
          <div key={row.map((one) => one.copy ?? one.card).join()} className="flex justify-center" style={{ gap: GAP }}>
            {row.map((placed) => {
              const folder = findFolder(folders, placed.card);
              return folder ? (
                <div key={placed.copy ?? placed.card} style={{ width: px(placed.w), height: px(placed.h) }}>
                  <CardPicture folder={folder} placed={placed} language={language} />
                </div>
              ) : null;
            })}
          </div>
        ))}
      </div>
    </Fit>
  );
}

/**
 * Page 1's picture: the homepage as it opens, in a window onto its own default sky at this hour, drawn from its own cards: the clock and the weather, the search bar, a favorites strip and
 * the Tools strip. A picture, not the page: nothing in it reacts, and a screen reader skips it (the heading says it).
 */
export function HomeSample({ language }: { language: Language }) {
  const isPhone = useIsPhone();
  const columns = isPhone ? 5 : 12;
  const rows: Placed[][] = [
    [
      { card: 'clock', w: 2, h: 2 },
      { card: 'weather', w: 3, h: 2 },
    ],
    [{ card: 'search', w: columns, h: 1 }],
    [{ card: 'favorites', copy: 'favorites-ai', w: columns, h: 1 }],
    [{ card: 'tools', w: columns, h: 1 }],
  ];
  return (
    <DialogHero layout="free" backdrop="none" aria-hidden inert className="pointer-events-none shrink-0 select-none p-4 sm:p-6">
      <SkyPreview sky={DEFAULT_SKY} date={new Date()} className="absolute inset-0 size-full" />
      <div className="relative">
        <Rows rows={rows} columns={columns} language={language} />
      </div>
    </DialogHero>
  );
}
