import { Skeleton } from '@fenix/ui';
import { type ComponentType, lazy, type ReactNode, Suspense } from 'react';
import { missingFileUrl, reloadForMissingFile } from './reloadOnce';
import type { CardBox, CardOptionsPartProps, CardOptionsValue } from './types';

/** `load` is a dynamic import that gives back the component, for example `() => import('./ClockCard').then((m) => m.ClockCard)`. */
type Load<P extends object> = () => Promise<ComponentType<P>>;

/**
 * A `lazy` that has rejected stays rejected, so a failed load swaps in a fresh `lazy`: the next mount (a boundary's
 * Retry) calls `load` again. A failure also checks the file: when its address answers 404 or 410 (a release deleted it) the
 * page reloads, once per build, and Retry would ask for it for ever; any other failure only shows the card's error.
 */
function lazyComponent<P extends object>(load: Load<P>) {
  const make = (): ReturnType<typeof lazy<ComponentType<P>>> =>
    lazy(async () => {
      try {
        return { default: await load() };
      } catch (error) {
        Current = make();
        void reloadForMissingFile(missingFileUrl(error));
        throw error;
      }
    });
  let Current = make();
  return (props: P) => <Current {...(props as P & object)} />;
}

/**
 * A card's `render` whose component and libraries are fetched the first time the card is drawn (FT-N2), with a Fenix
 * Skeleton in its place while they load. A card that is not on the page is never fetched. The card's spec (id, sizes,
 * options defaults) stays in `card.tsx`, small and synchronous, so the contract check and the grid read it at once.
 */
export function lazyRender<O extends CardOptionsValue = object>(load: Load<{ box: CardBox<O> }>): (box: CardBox<O>) => ReactNode {
  const Face = lazyComponent(load);
  return (box) => (
    <Suspense fallback={<Skeleton shape="block" className="size-full" />}>
      <Face box={box} />
    </Suspense>
  );
}

/** Three option rows the height of a typical part (a label and a control each), so the sheet does not jump when the part arrives. */
function OptionsPlaceholder() {
  return (
    <div role="status" aria-busy="true" className="flex min-h-48 w-full flex-col gap-4">
      {[0, 1, 2].map((row) => (
        <Skeleton key={row} shape="block" className="h-14 w-full" />
      ))}
    </div>
  );
}

/** A card's options `Part`, fetched when the options sheet first draws it. */
export function lazyPart<O extends CardOptionsValue>(load: Load<CardOptionsPartProps<O>>): ComponentType<CardOptionsPartProps<O>> {
  const Part = lazyComponent(load);
  return (props) => (
    <Suspense fallback={<OptionsPlaceholder />}>
      <Part {...props} />
    </Suspense>
  );
}
