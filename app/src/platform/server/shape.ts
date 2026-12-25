// Small checks for the shape of a server answer. Each takes anything and says whether it is the shape; nothing throws.

export type Shape<T> = (raw: unknown) => raw is T;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
export const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isOptional = <T>(value: unknown, is: (x: unknown) => x is T): value is T | undefined => value === undefined || is(value);

export function isListOf(is: (x: unknown) => boolean): Shape<unknown[]> {
  return (raw): raw is unknown[] => Array.isArray(raw) && raw.every((item) => is(item));
}

/** "YYYY-MM-DD" that is a real day. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

export const isIsoTime = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));

/** An address the page may link to: http or https only. */
export function isWebAddress(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

export { isOptional };
