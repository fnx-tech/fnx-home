/** The stores the extension is published on. Kept here, with the extension's page side, so the set-homepage section and the bookmark strip read the same links. */
export type StoreKind = 'chrome' | 'edge' | 'firefox';

/**
 * The extension's store pages. **Unset for now**: the extension is not published, so every link is hidden. Set a link here
 * once its page exists and the section shows it; nothing else changes.
 */
export const STORE_LINKS: Readonly<Partial<Record<StoreKind, string>>> = {};

const KINDS: readonly StoreKind[] = ['chrome', 'edge', 'firefox'];

/** The links that are set, in a fixed order; an empty or missing one is left out. */
export function availableStoreLinks(links: Readonly<Partial<Record<StoreKind, string>>>): { kind: StoreKind; href: string }[] {
  return KINDS.flatMap((kind) => {
    const href = links[kind];
    return href ? [{ kind, href }] : [];
  });
}
