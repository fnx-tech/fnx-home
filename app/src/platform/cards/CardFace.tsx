import { Card } from '@fenix/ui';
import type { ReactNode } from 'react';
import { SURFACE_DEFAULT, SURFACE_SOLID, SURFACE_TRANSPARENT } from './entries';
import { OnBackdrop } from './useBackdrop';

interface CardFaceProps {
  /** The card's own design, used while the surface is `default`: `none` (the default) draws no frame. */
  face?: 'card' | 'none';
  /** The face's padding: `sm` (the default) or `none` for a card that fills its face edge to edge (a favorites strip). */
  padding?: 'sm' | 'none';
  /** The visitor's surface for this card: `default` (the card's own face), `solid`, `transparent`, or a colour from ColorSwatchPicker (css form). */
  surface?: string;
  /** True when the card's Default design draws text straight on the page (the spec's `textOnPage`). */
  textOnPage?: boolean;
  children: ReactNode;
}

/**
 * The face of a grid card. With the Default surface a card draws itself (or a Card, when its spec says `face: 'card'`);
 * Solid always draws a Card. For a `face: 'none'` card, Transparent and a colour draw no Card either: the card paints the fill itself,
 * so its size and edges match Default. For a `face: 'card'` card, Transparent and a colour draw a Card with that surface. `relative` lets a card place a background layer (Weather's small sky) behind its content.
 * The surface goes through Fenix Card's own `surface` / `surfaceColor` (FT-C7 a); the picked colour is the visitor's
 * own pick, the one B1 a2 exemption FT-C7 b) records.
 * What sits straight on the page background (Transparent, and Default for a `textOnPage` card) goes through `OnBackdrop`,
 * so its text suits the background's tone (FT-C7 d); only Default draws the plate under it, Transparent draws none.
 */
export function CardFace({ face = 'none', padding = 'sm', surface = SURFACE_DEFAULT, textOnPage = false, children }: CardFaceProps) {
  const transparent = surface === SURFACE_TRANSPARENT;
  const onPage = transparent || (face === 'none' && textOnPage && surface === SURFACE_DEFAULT);
  const content = onPage ? <OnBackdrop plate={transparent ? false : undefined}>{children}</OnBackdrop> : children;
  // A card whose design is not a card keeps its own edges under every surface but Solid; it draws its own fill (or none).
  if (face === 'none' && surface !== SURFACE_SOLID) return <div className="flex h-full items-center">{content}</div>;
  const colour = !transparent && surface !== SURFACE_DEFAULT && surface !== SURFACE_SOLID ? surface : undefined;
  return (
    <Card
      padding={padding}
      surface={transparent ? 'transparent' : 'default'}
      surfaceColor={colour}
      className="relative h-full overflow-hidden"
    >
      {content}
    </Card>
  );
}
