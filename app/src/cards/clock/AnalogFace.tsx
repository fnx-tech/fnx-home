import { useState } from 'react';
import type { Face } from './options';

/** Whole seconds since the epoch; zones differ by whole minutes, so the second of the minute is the same in every zone. */
export const epochSeconds = (now: Date): number => Math.floor(now.getTime() / 1000);

/** The hand glides only into the next second; any other jump (a background tab returning) lands at once. */
export const secondHandTransition = (previous: number, seconds: number, sweep: boolean): string =>
  sweep && seconds - previous >= 0 && seconds - previous <= 1 ? 'transform 1s linear' : 'none';

const TICKS = Array.from({ length: 60 }, (_, i) => i);
const NUMBERS = Array.from({ length: 12 }, (_, i) => i + 1);
const at = (angle: number, radius: number): { x: number; y: number } => ({
  x: 50 + radius * Math.sin((angle * Math.PI) / 180),
  y: 50 - radius * Math.cos((angle * Math.PI) / 180),
});

export interface AnalogFaceProps {
  kind: Extract<Face, 'classic' | 'modern'>;
  /** The zone's hour (0-23) and minute. */
  hour: number;
  minute: number;
  /** Seconds since the epoch (see epochSeconds). */
  seconds: number;
  /** A sweeping second hand only when motion is allowed; otherwise it jumps each second. */
  sweep: boolean;
  label: string;
  /** The visitor's face colour (see ClockOptions.faceColor); undefined keeps the face's own dial. */
  dial?: string;
  /** True under a transparent surface: no disc, no bezel fill; hands, ticks and text stay. */
  clear?: boolean;
}

/**
 * The classic and modern analog faces: SVG drawn here because Fenix has no clock face (B1: colours only from brand roles).
 * Classic has the numbers 1-12 in Western digits; modern has none.
 */
export function AnalogFace({ kind, hour, minute, seconds, sweep, label, dial, clear = false }: AnalogFaceProps) {
  // The second hand keeps turning forward (never back at 59 to 0), so the sweep has no rewind.
  const secondAngle = seconds * 6;
  // The second last drawn, kept in state (not a ref read while drawing) so the transition knows how far the hand jumps.
  const [last, setLast] = useState({ seconds, transition: secondHandTransition(seconds, seconds, sweep) });
  if (last.seconds !== seconds) setLast({ seconds, transition: secondHandTransition(last.seconds, seconds, sweep) });
  const transition = sweep ? last.transition : 'none';
  const minuteAngle = (minute + (seconds % 60) / 60) * 6;
  const hourAngle = ((hour % 12) + minute / 60) * 30;
  // Classic: a light dial (the card colour) in a fine bezel. Modern: an inverted dial (the text colour) with hands in the
  // page colour, so it reads as a solid disc in light and dark. A picked colour replaces the dial; the ink is then the text colour.
  const inverted = kind === 'modern' && !dial && !clear;
  const ink = inverted ? 'stroke-background' : 'stroke-text';
  const inkFill = inverted ? 'fill-background' : 'fill-text';
  return (
    <svg
      viewBox="0 0 100 100"
      style={{ direction: 'ltr' }}
      role="img"
      aria-label={label}
      className={`aspect-square h-full max-h-full max-w-full${clear ? '' : ' drop-shadow-sm'}`}
      data-face={kind}
    >
      <title>{label}</title>
      {!clear && (
        <circle
          cx={50}
          cy={50}
          r={49}
          strokeOpacity={inverted ? 0 : 0.18}
          strokeWidth={1.2}
          // The picked colour is the visitor's own (B1 a2, FT-C7 b): a pale swatch that follows the theme, so the hands stay legible.
          style={dial ? { fill: dial } : undefined}
          className={`${inverted ? 'fill-text' : 'fill-cards-surface'} stroke-text`}
          data-dial={dial ? 'colour' : 'own'}
        />
      )}
      {kind === 'classic' && (
        <circle cx={50} cy={50} r={46.8} fill="none" strokeWidth={0.35} strokeOpacity={0.12} className="stroke-text" />
      )}
      {TICKS.map((i) => {
        const major = i % 5 === 0;
        const quarter = i % 15 === 0;
        const outer = at(i * 6, kind === 'modern' ? 44 : 45.5);
        const length = kind === 'modern' ? (quarter ? 7 : major ? 4 : 0.01) : major ? 5 : 2;
        const inner = at(i * 6, (kind === 'modern' ? 44 : 45.5) - length);
        return (
          <line
            key={i}
            x1={inner.x}
            y1={inner.y}
            x2={outer.x}
            y2={outer.y}
            strokeLinecap="round"
            strokeWidth={kind === 'modern' ? (major ? 1.8 : 0.9) : major ? 1.6 : 0.5}
            strokeOpacity={major ? 1 : 0.5}
            className={major || inverted ? ink : 'stroke-text-muted'}
          />
        );
      })}
      {kind === 'classic' &&
        NUMBERS.map((n) => {
          const p = at(n * 30, 33);
          return (
            <text
              key={n}
              x={p.x}
              y={p.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={9.5}
              fontWeight={500}
              className="fill-text"
            >
              {n}
            </text>
          );
        })}
      <line
        x1={50}
        y1={54}
        x2={50}
        y2={kind === 'modern' ? 25 : 27}
        strokeWidth={kind === 'modern' ? 4.2 : 3.6}
        strokeLinecap="round"
        transform={`rotate(${hourAngle} 50 50)`}
        className={ink}
        data-hand="hour"
      />
      <line
        x1={50}
        y1={55}
        x2={50}
        y2={kind === 'modern' ? 11 : 12}
        strokeWidth={kind === 'modern' ? 2.6 : 2.2}
        strokeLinecap="round"
        transform={`rotate(${minuteAngle} 50 50)`}
        className={ink}
        data-hand="minute"
      />
      <g data-hand="second" style={{ transform: `rotate(${secondAngle}deg)`, transformOrigin: '50px 50px', transition }}>
        <line x1={50} y1={61} x2={50} y2={kind === 'modern' ? 10 : 8} strokeWidth={0.7} strokeLinecap="round" className="stroke-primary" />
        {kind === 'classic' && <circle cx={50} cy={59} r={1.5} className="fill-primary" />}
      </g>
      <circle cx={50} cy={50} r={kind === 'modern' ? 2.8 : 3} className={inkFill} />
      <circle cx={50} cy={50} r={1.3} className="fill-primary" />
    </svg>
  );
}
