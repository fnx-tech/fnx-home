import { Button, Heading, Text } from '@fenix/ui';
import type { ReactNode } from 'react';
import { PageBackground } from '../../looks/background/PageBackground';
import { useBrandOverrides } from '../../looks/brand';
import { OnBackdrop } from '../../platform/cards/useBackdrop';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import type { PagesT } from './words';

interface SkyPageProps {
  t: PagesT;
  title: string;
  lead: string;
  /** More on the title's plate, under the lead. */
  onPlate?: ReactNode;
  /** A second pane: beside the title from `lg` up (each takes half, so the six browser tabs fit in one row), under it on smaller screens. */
  aside?: ReactNode;
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
}

/**
 * The page as the welcome draws it: the homepage's sky behind, the site's name at the top as the way home, the title
 * written on the sky on the plate the homepage writes its own title on, and the pane with the steps beside or under it.
 */
export function SkyPage({ t, title, lead, onPlate, aside, store }: SkyPageProps) {
  useBrandOverrides({ store });
  return (
    <div className="flex min-h-dvh flex-col text-text">
      <PageBackground store={store} />
      <header className="flex px-4 pt-3">
        <OnBackdrop plate="flex items-center p-1">
          <Button asChild variant="ghost">
            <a href="/">
              <Text as="span" size="lg" weight="bold">
                {t('pages.site.name')}
              </Text>
            </a>
          </Button>
        </OnBackdrop>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 pt-6 pb-10">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <OnBackdrop plate="flex shrink-0 flex-col gap-3 px-5 py-4">
            <Heading as="h1" size="section">
              {title}
            </Heading>
            <Text size="lg">{lead}</Text>
            {onPlate}
          </OnBackdrop>
          <div>{aside}</div>
        </div>
      </main>
    </div>
  );
}
