import type { CardDefinition } from '@fenix/ui/anchor-grid';
import type { Language } from '../language/languages';
import { wordFor } from '../language/words';
import { CardBoundary } from './CardBoundary';
import { CardFace } from './CardFace';
import { cardEntries, effectiveOptions, entryLabel, SURFACE_DEFAULT, SURFACE_SOLID, SURFACE_TRANSPARENT, wordOf } from './entries';
import type { CardFolder } from './types';
import type { CardData } from './useCardSettings';

const NO_DATA: CardData = { copies: [], hidden: [], storedOptions: () => undefined, surfaceOf: () => SURFACE_DEFAULT };

/**
 * Turns card folders and the copies the visitor made into what Fenix AnchorGrid takes, with names and words in `language`.
 * A card that declares built-in copies appears only as those copies. Ids in `data.hidden` are left out. A folder without a definition is left out; the
 * contract check reports it. `data` is what `useCardSettings` returns; left out, every card has its defaults.
 */
export function toGridCards(
  folders: readonly CardFolder[],
  language: Language,
  data: CardData = NO_DATA,
  openOptions?: (id: string) => void,
  addFromFile?: (id: string, expectedId: string) => void,
): CardDefinition[] {
  return cardEntries(folders, data.copies)
    .filter((entry) => !data.hidden?.includes(entry.id))
    .map((entry) => {
      const { spec } = entry;
      const t = wordOf(entry, language);
      const options = effectiveOptions(entry, data.storedOptions(entry.id));
      const freeResize = typeof spec.freeResize === 'function' ? spec.freeResize(options) : spec.freeResize;
      const stored = data.surfaceOf(entry.id);
      const storedKind = stored === SURFACE_DEFAULT || stored === SURFACE_SOLID || stored === SURFACE_TRANSPARENT ? stored : 'color';
      const surface =
        storedKind !== SURFACE_DEFAULT && storedKind !== SURFACE_SOLID && spec.withoutSurfaces?.includes(storedKind)
          ? SURFACE_DEFAULT
          : stored;
      const surfaceKind = surface === SURFACE_DEFAULT || surface === SURFACE_SOLID || surface === SURFACE_TRANSPARENT ? surface : 'color';
      return {
        id: entry.id,
        label: entryLabel(entry, language, options),
        sizes: spec.sizes,
        ...(freeResize ? { freeResize } : {}),
        render: ({ w, h, size }) => (
          <CardFace face={spec.face} padding={spec.facePadding} surface={surface} textOnPage={spec.textOnPage}>
            <CardBoundary
              message={wordFor(language, 'widget.error')}
              retryLabel={wordFor(language, 'widget.retry')}
              resetKey={JSON.stringify([options, language, surface])}
            >
              {spec.render({
                w,
                h,
                size,
                t,
                language,
                options,
                id: entry.id,
                surface: surfaceKind,
                ...(surfaceKind === 'color' ? { surfaceColor: surface } : {}),
                openOptions: openOptions && (() => openOptions(entry.id)),
                addFromFile: addFromFile && ((expectedId: string) => addFromFile(entry.id, expectedId)),
                ...(data.setOptions ? { setOptions: (next: object) => data.setOptions?.(entry.id, next as Record<string, unknown>) } : {}),
              })}
            </CardBoundary>
          </CardFace>
        ),
      };
    });
}
