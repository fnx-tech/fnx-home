import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Text,
} from '@fenix/ui';
import { Ban, FileX, Info, TriangleAlert, WifiOff } from 'lucide-react';
import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { CardBox } from '../../platform/cards/types';

/** The card states that draw their own screen, each with its icon on a card too small for the full text. */
export type NoticeKind = 'info' | 'offline' | 'failed' | 'missing' | 'withdrawn' | 'navigated';

const ICON = { info: Info, offline: WifiOff, failed: TriangleAlert, missing: FileX, withdrawn: Ban, navigated: TriangleAlert } as const;

export interface NoticeProps {
  box: CardBox;
  kind?: NoticeKind;
  title: string;
  /** The title on a 2x2 card or smaller; the title itself when unset. */
  shortTitle?: string;
  hint?: ReactNode;
  /** The button under the message: its label and what it does. */
  action?: { label: string; run: () => void };
}

/** The smallest box, in pixels, that holds the full message: title, explanation and button. A smaller one draws the compact face. */
const FULL_WIDTH = 200;
const FULL_HEIGHT = 150;
/** Below this width or height the icon and a few words no longer fit whole, so the face is the icon alone. */
const WORDS_SIZE = 80;

type Face = 'full' | 'compact' | 'icon';

/** A card of 2x2 cells or smaller has room for an icon, a few words and a button only; the gallery's preview tile shows the full text unless its drawn box is too small (`useTooSmall`). */
export function isCompact(box: CardBox): boolean {
  return !box.preview && box.w <= 2 && box.h <= 2;
}

/** The face the node's drawn size allows; 'full' while unknown (before the first measure, or where nothing is laid out). */
function useFaceFor(node: RefObject<HTMLElement | null>): Face {
  const [face, setFace] = useState<Face>('full');
  useLayoutEffect(() => {
    const element = node.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      if (!(width > 0 && height > 0)) return setFace('full');
      if (width < WORDS_SIZE || height < WORDS_SIZE) return setFace('icon');
      setFace(width < FULL_WIDTH || height < FULL_HEIGHT ? 'compact' : 'full');
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [node]);
  return face;
}

/** One message in the card's own space. On a small card the explanation moves into a popover opened by the icon and title. */
export function Notice({ box, kind = 'info', title, shortTitle, hint, action }: NoticeProps) {
  const frame = useRef<HTMLDivElement>(null);
  const measured = useFaceFor(frame);
  const face = measured === 'full' && isCompact(box) ? 'compact' : measured;
  return (
    <div ref={frame} className="size-full">
      <NoticeBody box={box} kind={kind} title={title} shortTitle={shortTitle} hint={hint} action={action} face={face} />
    </div>
  );
}

function NoticeBody({ box, kind = 'info', title, shortTitle, hint, action, face }: NoticeProps & { face: Face }) {
  if (face === 'full') {
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyTitle>{title}</EmptyTitle>
          {hint && <EmptyDescription>{hint}</EmptyDescription>}
        </EmptyHeader>
        {action && (
          <EmptyContent>
            <Button variant="outline" onClick={action.run}>
              {action.label}
            </Button>
          </EmptyContent>
        )}
      </Empty>
    );
  }
  const Icon = ICON[kind];
  const iconOnly = face === 'icon';
  // The icon is a square button: no style's brackets or padding beside it, so it fits a 40 px square. Where the icon stands
  // alone, its tooltip carries the words.
  const icon =
    hint && !box.preview ? (
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" shape="square" size="sm" iconSize="md" aria-label={title} tooltip={iconOnly ? title : undefined}>
            <Icon aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent size="sm">
          <div className="flex flex-col gap-1">
            <Text size="sm" weight="medium">
              {title}
            </Text>
            <Text size="sm" tone="muted">
              {hint}
            </Text>
          </div>
        </PopoverContent>
      </Popover>
    ) : (
      <span className="inline-flex" {...(iconOnly ? { role: 'img', 'aria-label': title, title } : {})}>
        <Icon aria-hidden="true" className="size-5 shrink-0" />
      </span>
    );
  // The words sit under the icon across the card's whole width, wrapping between words only.
  return (
    <div className="flex size-full min-w-0 flex-col items-center justify-center gap-1 overflow-hidden p-1 text-center">
      {icon}
      {!iconOnly && (
        <Text size="xs" className="max-w-full break-normal">
          {shortTitle ?? title}
        </Text>
      )}
      {action && (
        <Button size="sm" variant="outline" wrap onClick={action.run}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
