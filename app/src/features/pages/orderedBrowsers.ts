/** `list` with the visitor's browser moved to the front, so it is the first tab; the rest keep their order. */
export function orderedBrowsers<T extends string>(list: readonly T[], yours: string | null): T[] {
  const first = list.filter((one) => one === yours);
  return [...first, ...list.filter((one) => one !== yours)];
}
