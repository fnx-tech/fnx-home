import {
  Button,
  COLOR_SWATCH_NAMES,
  ColorSwatchPicker,
  colorSwatchValue,
  Field,
  FieldDescription,
  Heading,
  SCREEN_SIZES,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  ToggleGroup,
  ToggleGroupItem,
  toast,
  useDeviceCapabilities,
} from '@fenix/ui';
import { Copy, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { directionOf, type Language } from '../language/languages';
import {
  asOptions,
  type CardEntry,
  effectiveOptions,
  entryLabel,
  SURFACE_DEFAULT,
  SURFACE_SOLID,
  SURFACE_TRANSPARENT,
  wordOf,
} from './entries';
import { LoadBoundary } from './LoadBoundary';
import type { CardOptionsBox } from './types';
import type { CardSettings } from './useCardSettings';

/** The app-wide words the sheet uses; the app's words files hold them (English and Arabic). */
export type CardOptionsWordKey =
  | 'card-options.title'
  | 'card-options.close'
  | 'card-options.surface'
  | 'card-options.surface.default'
  | 'card-options.surface.solid'
  | 'card-options.surface.transparent'
  | 'card-options.surface.colour'
  | 'card-options.colour'
  | 'card-options.card'
  | 'card-options.locked'
  | 'card-options.duplicate'
  | 'card-options.remove'
  | 'card-options.saved';

interface CardOptionsSheetProps {
  /** The id of the card or copy whose options are open; undefined keeps the sheet closed. */
  id: string | undefined;
  onClose: () => void;
  settings: CardSettings;
  language: Language;
  t: (key: CardOptionsWordKey) => string;
  /** Called after "Remove" took the card or copy off the page, so the page can offer Undo. */
  onRemoved?: (id: string) => void;
  /** The box the card or copy `id` has on the page, handed to its options part. */
  boxOf?: (id: string) => CardOptionsBox | undefined;
}

/** The surface a visitor gets the moment they choose "Colour" with none stored: the first swatch of the picker. */
const FIRST_SWATCH = colorSwatchValue(COLOR_SWATCH_NAMES[0], 'highlight');
/** Quiet time after the last change before "Saved" shows, so dragging or typing gives one toast. */
const SAVED_DELAY = 600;

type SurfaceMode = 'default' | 'solid' | 'transparent' | 'colour';

const modeOf = (surface: string): SurfaceMode =>
  surface === SURFACE_DEFAULT || surface === SURFACE_SOLID || surface === SURFACE_TRANSPARENT ? surface : 'colour';

/** The options of one card or copy: its name, its surface, the card's own options, and Duplicate and Remove. */
export function CardOptionsSheet({ id, onClose, settings, language, t, onRemoved, boxOf }: CardOptionsSheetProps) {
  const entry = settings.entries.find((candidate) => candidate.id === id);
  const phone = useDeviceCapabilities().screenWidth < SCREEN_SIZES.compact;
  return (
    <Sheet
      open={entry !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent side={phone ? 'bottom' : 'right'} dir={directionOf(language)} closeLabel={t('card-options.close')}>
        {entry && (
          <SheetBody
            key={entry.id}
            entry={entry}
            onClose={onClose}
            settings={settings}
            language={language}
            t={t}
            onRemoved={onRemoved}
            boxOf={boxOf}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

interface SheetBodyProps extends Omit<CardOptionsSheetProps, 'id'> {
  entry: CardEntry;
}

function SheetBody({ entry, onClose, settings, language, t, onRemoved, boxOf }: SheetBodyProps) {
  const { spec } = entry;
  const storedSurface = settings.surfaceOf(entry.id);
  const without = spec.withoutSurfaces ?? [];
  const storedMode = modeOf(storedSurface);
  const hidden =
    (storedMode === 'transparent' && without.includes('transparent')) || (storedMode === 'colour' && without.includes('color'));
  const surface = hidden ? SURFACE_DEFAULT : storedSurface;
  const [choosingColour, setChoosingColour] = useState(false);
  const mode = choosingColour ? 'colour' : modeOf(surface);
  const Part = spec.options?.Part;
  const savedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(savedTimer.current), []);
  // every option change is kept as it is made; this only tells the visitor, once the changes pause
  function saved() {
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => toast(t('card-options.saved'), { id: 'card-options-saved', duration: 1500 }), SAVED_DELAY);
  }
  const options = effectiveOptions(entry, settings.storedOptions(entry.id));
  return (
    <>
      <SheetHeader>
        <SheetTitle>{entryLabel(entry, language, options)}</SheetTitle>
        <SheetDescription>{t('card-options.title')}</SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-6">
        {
          <section className="flex flex-col gap-3">
            <Heading as="h3" size="group">
              {t('card-options.surface')}
            </Heading>
            <ToggleGroup
              type="single"
              variant="outline"
              className="flex-wrap justify-start"
              value={mode}
              onValueChange={(next) => {
                if (next === 'colour') {
                  setChoosingColour(true);
                  // with no colour stored the first swatch applies at once, so the choice shows on the card
                  if (modeOf(surface) !== 'colour') {
                    settings.setSurface(entry.id, FIRST_SWATCH);
                    saved();
                  }
                } else if (next === SURFACE_DEFAULT || next === SURFACE_SOLID || next === SURFACE_TRANSPARENT) {
                  setChoosingColour(false);
                  settings.setSurface(entry.id, next);
                  saved();
                }
              }}
              aria-label={t('card-options.surface')}
            >
              <ToggleGroupItem value="default">{t('card-options.surface.default')}</ToggleGroupItem>
              <ToggleGroupItem value="solid">{t('card-options.surface.solid')}</ToggleGroupItem>
              {!without.includes('transparent') && (
                <ToggleGroupItem value="transparent">{t('card-options.surface.transparent')}</ToggleGroupItem>
              )}
              {!without.includes('color') && <ToggleGroupItem value="colour">{t('card-options.surface.colour')}</ToggleGroupItem>}
            </ToggleGroup>
            {mode === 'colour' && (
              <ColorSwatchPicker
                format="css"
                mode="highlight"
                allowNone={false}
                locale={language}
                aria-label={t('card-options.colour')}
                value={modeOf(surface) === 'colour' ? surface : undefined}
                onValueChange={(next) => {
                  settings.setSurface(entry.id, next);
                  saved();
                }}
              />
            )}
          </section>
        }
        {Part && (
          <>
            <Separator />
            <section className="flex flex-col gap-3">
              <Heading as="h3" size="group">
                {t('card-options.card')}
              </Heading>
              {entry.locked && (
                <Field>
                  <FieldDescription>{t('card-options.locked')}</FieldDescription>
                </Field>
              )}
              <LoadBoundary language={language}>
                <Part
                  value={options}
                  onChange={(next) => {
                    settings.setOptions(entry.id, asOptions(next));
                    saved();
                  }}
                  t={wordOf(entry, language)}
                  language={language}
                  locked={entry.locked}
                  box={boxOf?.(entry.id)}
                  openKeys={entry.locked ? (spec.copies?.openKeys ?? []) : []}
                />
              </LoadBoundary>
            </section>
          </>
        )}
        <Separator />
        <div className="flex flex-wrap gap-2">
          {entry.canDuplicate && (
            <Button
              variant="outline"
              icon={Copy}
              onClick={() => {
                settings.duplicate(entry.id);
                onClose();
              }}
            >
              {t('card-options.duplicate')}
            </Button>
          )}
          <Button
            variant="outline"
            tone="error"
            icon={Trash2}
            onClick={() => {
              settings.hide(entry.id);
              onClose();
              onRemoved?.(entry.id);
            }}
          >
            {t('card-options.remove')}
          </Button>
        </div>
      </div>
    </>
  );
}
