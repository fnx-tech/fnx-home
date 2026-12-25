import { Badge, Button, Text } from '@fenix/ui';
import { Puzzle } from 'lucide-react';
import { availableStoreLinks, STORE_LINKS, type StoreKind } from '../set-home/storeLinks';
import { EXTENSION_GUIDE, type ExtensionBrowser } from './browsers';
import type { PagesT } from './words';

interface StoreButtonProps {
  browser: ExtensionBrowser;
  t: PagesT;
  /** Defaults to `STORE_LINKS`; tests pass links. */
  links?: Readonly<Partial<Record<StoreKind, string>>>;
}

/** The button to the browser's store page; where no link is published it is disabled, with a "Coming soon" badge and a line saying why. */
export function StoreButton({ browser, t, links = STORE_LINKS }: StoreButtonProps) {
  const href = availableStoreLinks(links).find((link) => link.kind === browser)?.href;
  const label = t(EXTENSION_GUIDE[browser].store);
  if (href) {
    return (
      <Button asChild icon={Puzzle}>
        <a href={href} target="_blank" rel="noreferrer">
          {label}
        </a>
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button icon={Puzzle} disabled>
          {label}
        </Button>
        <Badge tone="orange">{t('pages.ext.soon')}</Badge>
      </div>
      <Text size="xs" tone="muted">
        {t('pages.ext.soon.note')}
      </Text>
    </div>
  );
}
