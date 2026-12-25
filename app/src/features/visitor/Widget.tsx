import { CardBoundary } from '../../platform/cards/CardBoundary';
import { CardFace } from '../../platform/cards/CardFace';
import {
  asOptions,
  type CardEntry,
  effectiveOptions,
  SURFACE_DEFAULT,
  type SURFACE_TRANSPARENT,
  wordOf,
} from '../../platform/cards/entries';
import type { Language } from '../../platform/language/languages';
import { wordFor } from '../../platform/language/words';

interface WidgetProps {
  entry: CardEntry;
  /** Its box in grid squares. */
  w: number;
  h: number;
  /** Its box in px: the squares and the gaps between them, as the home grid draws it. */
  width: number | string;
  height: number;
  language: Language;
  /** A still picture (the gallery's preview data): no fetch, no timer, no options button. */
  preview?: boolean;
  /** The surface the visitor would pick in the card's options; drawn by the platform's own face, as on the home page. */
  surface?: typeof SURFACE_DEFAULT | typeof SURFACE_TRANSPARENT;
}

/**
 * One real card at one box, drawn as the home page draws it (face, boundary, `spec.render`) with its defaults. The visitor
 * page is not editable, so no card gets an options button (`openOptions` is left out).
 */
export function Widget({ entry, w, h, width, height, language, preview = false, surface = SURFACE_DEFAULT }: WidgetProps) {
  const { spec } = entry;
  const size = `${w}x${h}`;
  return (
    <div data-card={entry.id} data-size={size} className="shrink-0" style={{ width, height }}>
      <CardFace face={spec.face} padding={spec.facePadding} surface={surface} textOnPage={spec.textOnPage}>
        <CardBoundary
          message={wordFor(language, 'widget.error')}
          retryLabel={wordFor(language, 'widget.retry')}
          resetKey={JSON.stringify([size, language, surface])}
        >
          {spec.render({
            w,
            h,
            size,
            t: wordOf(entry, language),
            language,
            options: asOptions(effectiveOptions(entry, undefined)),
            id: entry.id,
            preview,
            surface,
          })}
        </CardBoundary>
      </CardFace>
    </div>
  );
}
