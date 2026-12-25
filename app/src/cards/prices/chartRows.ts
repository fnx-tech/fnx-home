import type { Prices } from '../../platform/server/types';

export type ChartKind = 'dollar' | 'coins';

/** The server keeps one point per 3 hours; two coins' points of one slot can be seconds apart. */
const SLOT_MS = 3 * 3_600_000;

type Row = { t: number } & Record<string, number>;

/** The dollar as it is; the coins as the change in percent since the first day, since their prices differ by orders of magnitude. */
export function rowsOf(kind: ChartKind, history: Prices['history'], coins: readonly { id: string }[]): Row[] {
  if (kind === 'dollar') return history.dollar.map((point) => ({ t: point.t, dollar: point.v }));
  const rows = new Map<number, Row>();
  for (const { id } of coins) {
    const points = history.coins[id] ?? [];
    const first = points[0]?.v;
    if (!first) continue;
    for (const { t, v } of points) {
      const slot = Math.round(t / SLOT_MS) * SLOT_MS;
      const row: Row = rows.get(slot) ?? { t: slot };
      row[id] = Math.round(((v - first) / first) * 1000) / 10;
      rows.set(slot, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.t - b.t);
}
