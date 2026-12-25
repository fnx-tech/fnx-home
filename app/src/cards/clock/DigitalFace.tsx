import { Text } from '@fenix/ui';
import { DATE_CHAR, DATE_PAD, FACE_SIDE } from './shape';

/** The display font's digits are about 0.6 em of the 5xl size; the marker is set smaller beside them. */
const DIGIT = 30;
const MARKER_CHAR = 13;
/** The tile's corner, as a share of its side; the rectangle's backdrop uses the same. */
export const TILE_ROUND = 0.16;

export interface DigitalFaceProps {
  /** "14:05", or "2:05" in 12-hour time. */
  time: string;
  /** "PM" or "م" in 12-hour time, else ''. */
  marker: string;
  /** The short date line under the time (the square shape); '' leaves it out. */
  date: string;
  /** Arabic: the weekday on a line of its own above the date; '' or left out writes none. */
  weekday?: string;
  /** The visitor's face colour (see ClockOptions.faceColor); undefined keeps the face's own tile. */
  dial?: string;
  /** No tile of its own: the rectangle's backdrop is the tile (see ClockBackdrop). */
  bare?: boolean;
  /** True under a transparent surface: no tile; the text stays. */
  clear?: boolean;
}

/**
 * The digital face, laid out once in a square and scaled with the card by an SVG box (Fenix Text stops at 5xl), so a
 * 2x2 and a 6x6 look the same. The square widens only when a long time and its marker, or a long date, need it.
 */
export function DigitalFace({ time, marker, date, weekday = '', dial, bare = false, clear = false }: DigitalFaceProps) {
  const timeWidth = Math.max(5, time.length) * DIGIT + (marker ? marker.length * MARKER_CHAR + 12 : 0) + 16;
  const side = Math.max(FACE_SIDE, timeWidth, Math.max(date.length, weekday.length) * DATE_CHAR + DATE_PAD);
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: a frame for real text, which screen readers read as it is
    <svg
      viewBox={`0 0 ${side} ${side}`}
      className={`aspect-square h-full max-h-full max-w-full${bare || clear ? '' : ' drop-shadow-sm'}`}
      data-face="digital"
    >
      {/* Its own tile in the card colour with a fine edge; a picked colour (the visitor's own, B1 a2, FT-C7 b) replaces it. */}
      {!bare && !clear && (
        <rect
          x={1}
          y={1}
          width={side - 2}
          height={side - 2}
          rx={side * TILE_ROUND}
          strokeWidth={1}
          strokeOpacity={0.14}
          style={dial ? { fill: dial } : undefined}
          className="fill-cards-surface stroke-text"
          data-dial={dial ? 'colour' : 'own'}
        />
      )}
      <foreignObject x={0} y={0} width={side} height={side}>
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-center">
          <div className="flex items-baseline gap-1.5">
            <Text size="5xl" fluid={false} weight="bold" font="display" numeric className="whitespace-nowrap">
              {time}
            </Text>
            {marker && (
              <Text size="lg" weight="semibold" tone="muted">
                {marker}
              </Text>
            )}
          </div>
          {weekday && (
            <Text size="lg" tone="muted" weight="medium" className="whitespace-nowrap">
              {weekday}
            </Text>
          )}
          {date && (
            <Text size="lg" tone="muted" weight="medium" className="whitespace-nowrap">
              {date}
            </Text>
          )}
        </div>
      </foreignObject>
    </svg>
  );
}
