/** The one place the card formats numbers and times (UI-W2). Digits are Western in both languages (FT-W3). */

/** The unit of every temperature the card shows. */
export const DEGREES_UNIT = '°C';

/** A temperature in whole degrees Celsius: 31°C. */
export function degrees(value: number): string {
  return `${whole(value)}${DEGREES_UNIT}`;
}

/** A temperature in a list, where the unit is already known: 31°. */
export function shortDegrees(value: number): string {
  return `${Math.round(value)}°`;
}

/** A share in whole percent: 40%. */
export function percent(value: number): string {
  return `${Math.round(value)}%`;
}

/** A number rounded to a whole one, as text: the wind speed and the UV index. */
export function whole(value: number): string {
  return String(Math.round(value));
}

/** A distance in metres as kilometres: whole from 10 km, one decimal below ("2.5"). */
export function kilometres(metres: number): string {
  const km = metres / 1000;
  return km >= 10 ? String(Math.round(km)) : String(Math.round(km * 10) / 10);
}

/** One of the moon's eight named phases, 0 new to 7 waning crescent, for its age as a share of the month (0 to 1). */
export function moonPhaseNumber(phase: number): number {
  return Math.round(phase * 8) % 8;
}

/** The clock time of a local ISO time, 24-hour: "2026-10-22T15:00" gives "15:00". */
export function hourLabel(time: string): string {
  return time.slice(11, 16);
}

/** The weekday of a "YYYY-MM-DD" date, Sunday 0 to Saturday 6. */
export function weekdayNumber(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** One of eight compass points, 0 north to 7 north-west, for a direction in degrees. */
export function compassPoint(degreesFromNorth: number): number {
  return Math.round((((degreesFromNorth % 360) + 360) % 360) / 45) % 8;
}
