/** The one place the card formats numbers (UI-W2). Digits are Western in both languages (FT-W3). */

const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const TWO = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const PERCENT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero' });

/** A price in dinars, or a dollar price of 100 and over: 148,500. */
export function amount(value: number): string {
  return WHOLE.format(value);
}

/** A coin's price in dollars: whole from 100, up to two decimals below (0.52). */
export function coinPrice(usd: number): string {
  return usd >= 100 ? WHOLE.format(usd) : TWO.format(usd);
}

/** A change over 24 hours in percent: +0.3%, -0.4%, 0.0%. */
export function change(percent: number): string {
  return `${PERCENT.format(percent).replace('−', '-')}%`;
}

/** The tone of a change: green up, red down, neutral at zero. */
export function changeTone(percent: number): 'success' | 'error' | 'neutral' {
  const rounded = Math.round(percent * 10) / 10;
  return rounded > 0 ? 'success' : rounded < 0 ? 'error' : 'neutral';
}

const DAY_MS = 86_400_000;

/** The day and month a price was posted ("17 Dec"), or undefined when it is unknown, unreadable or under 24 hours old. */
export function postedDate(postedAt: string | undefined, now: number, language: string): string | undefined {
  if (postedAt === undefined) return undefined;
  const at = Date.parse(postedAt);
  if (Number.isNaN(at) || now - at <= DAY_MS) return undefined;
  return new Intl.DateTimeFormat(`${language}-u-nu-latn`, { day: 'numeric', month: 'short' }).format(at);
}
