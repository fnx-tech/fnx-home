import { RING_DATE_FONT, RING_SIDE } from './shape';

const RADIUS = 45;

export interface RingFaceProps {
  hour: string;
  minute: string;
  marker: string;
  /** The day number and the short weekday under the time; either may be left out by the options. */
  day: string;
  weekday: string;
  /** Seconds since the epoch (see epochSeconds); the arc fills with the seconds of the minute. */
  seconds: number;
  label: string;
  /** The visitor's face colour (see ClockOptions.faceColor); undefined keeps the face's own disc. */
  dial?: string;
  /** True under a transparent surface: no disc, no bezel fill; hands, ticks and text stay. */
  clear?: boolean;
}

/** The elegant ring: hours and minutes split by a thin line, the day and weekday under them, and a ring filling with the seconds. */
export function RingFace({ hour, minute, marker, day, weekday, seconds, label, dial, clear = false }: RingFaceProps) {
  const filled = seconds % 60 === 0 ? 60 : seconds % 60;
  const angle = (filled / 60) * 2 * Math.PI;
  const tip = { x: 50 + RADIUS * Math.sin(angle), y: 50 - RADIUS * Math.cos(angle) };
  return (
    <svg
      viewBox={`0 0 ${RING_SIDE} ${RING_SIDE}`}
      style={{ direction: 'ltr' }}
      role="img"
      aria-label={label}
      className={`aspect-square h-full max-h-full max-w-full${clear ? '' : ' drop-shadow-sm'}`}
      data-face="ring"
    >
      <title>{label}</title>
      {/* Its own disc in the card colour with a fine edge; a picked colour (the visitor's own, B1 a2, FT-C7 b) replaces it. */}
      {!clear && (
        <circle
          cx={50}
          cy={50}
          r={49}
          strokeWidth={0.6}
          strokeOpacity={0.14}
          style={dial ? { fill: dial } : undefined}
          className="fill-cards-surface stroke-text"
          data-dial={dial ? 'colour' : 'own'}
        />
      )}
      <circle cx={50} cy={50} r={RADIUS} fill="none" strokeWidth={0.6} strokeOpacity={0.2} className="stroke-text" />
      <circle
        cx={50}
        cy={50}
        r={RADIUS}
        fill="none"
        strokeWidth={1.6}
        strokeLinecap="round"
        pathLength={60}
        strokeDasharray={`${filled} 60`}
        transform="rotate(-90 50 50)"
        className="stroke-primary"
        data-arc={filled}
      />
      <circle cx={tip.x} cy={tip.y} r={1.6} className="fill-primary" />
      <text x={45.5} y={46} textAnchor="end" dominantBaseline="central" fontSize={27} fontWeight={300} className="fill-text">
        {hour}
      </text>
      <line x1={50} y1={31} x2={50} y2={73} strokeWidth={0.5} strokeLinecap="round" className="stroke-text-muted" />
      <text x={54.5} y={46} textAnchor="start" dominantBaseline="central" fontSize={27} fontWeight={300} className="fill-text">
        {minute}
      </text>
      {marker && (
        <text x={54.5} y={30.5} textAnchor="start" fontSize={5} fontWeight={500} className="fill-text-muted">
          {marker}
        </text>
      )}
      {(day || weekday) && (
        <text y={67.5} fontSize={RING_DATE_FONT} fontWeight={500} className="fill-text-muted">
          {day && (
            <tspan x={weekday ? 45.5 : 50} textAnchor={weekday ? 'end' : 'middle'}>
              {day}
            </tspan>
          )}
          {day && weekday && ' '}
          {weekday && (
            <tspan x={day ? 54.5 : 50} textAnchor={day ? 'start' : 'middle'}>
              {weekday}
            </tspan>
          )}
        </text>
      )}
    </svg>
  );
}
