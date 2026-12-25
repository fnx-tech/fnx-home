import type { ReactNode } from 'react';

interface OwnFrameProps {
  /** The visitor's surface for the card (`box.surface`); unset means Default. */
  surface: 'default' | 'solid' | 'transparent' | 'color' | undefined;
  /** The picked colour (`box.surfaceColor`), used under `color`. */
  color: string | undefined;
  children: ReactNode;
}

/**
 * The frame of a card whose own design is a plain tile (`face: 'none'`), shaped as the weather card's window: the style's own
 * corner, `p-3`, a soft shadow and a fine edge. Default fills it with the card colour, a picked colour (the visitor's own,
 * B1 a2, FT-C7 b) fills it with that, Transparent keeps only the content in the same place, and Solid steps aside for the
 * platform's Card. `data-surface` says which, for tests.
 */
export function OwnFrame({ surface = 'default', color, children }: OwnFrameProps) {
  if (surface === 'solid') return <div className="size-full">{children}</div>;
  const clear = surface === 'transparent';
  const fill = surface === 'color' ? color : undefined;
  return (
    <div
      className={`relative isolate size-full overflow-hidden rounded-cards-3xl p-3${clear ? '' : ' shadow-surface'}${surface === 'default' ? ' bg-cards-surface' : ''}`}
      style={fill ? { backgroundColor: fill } : undefined}
      data-part="frame"
      data-surface={clear ? 'none' : fill ? 'colour' : 'own'}
    >
      {children}
      {!clear && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] border border-cards-line"
          data-part="edge"
        />
      )}
    </div>
  );
}
