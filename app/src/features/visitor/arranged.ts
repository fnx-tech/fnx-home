import { type AnchorLayout, readAnchorLayout } from '@fenix/ui/anchor-grid';
import { DEFAULT_LAYOUT } from '../home/defaultLayout';

/** JSON with every object's keys in order, so two layouts with the same content compare equal whatever order they were written in. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).toSorted(([a], [b]) => a.localeCompare(b)))
      : inner,
  );
}

/** True when the stored value is a readable layout that differs from the default one: the visitor moved or resized something. */
export function isArranged(stored: AnchorLayout | undefined): boolean {
  const layout = readAnchorLayout(stored);
  return layout !== undefined && canonical(layout) !== canonical(DEFAULT_LAYOUT);
}
