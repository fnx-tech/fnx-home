import { Button, ColorSwatchPicker, Label, Popover, PopoverContent, PopoverTrigger } from '@fenix/ui';
import { RotateCcw } from 'lucide-react';
import { directionOf, type Language } from '../../platform/language/languages';
import { attachWords } from '../../platform/language/wordSource';
import type { WordList } from '../../platform/language/words';
import { BRAND_ROLES } from './brandIds';
import { type UseBrandOverridesOptions, useBrandOverrides } from './useBrandOverrides';
import en from './words/en.json';

const words = await attachWords(en, import.meta.glob<WordList>(['./words/*.json', '!./words/en.json'], { import: 'default' }));
type BrandWord = keyof typeof en;

interface BrandSettingsProps extends UseBrandOverridesOptions {
  language: Language;
}

/** Each role's own token, so the swatch follows a picked colour and the Fenix brand alike. */
const SWATCH: Record<(typeof BRAND_ROLES)[number], string> = {
  primary: 'bg-primary',
  secondary: 'bg-secondary',
  accent: 'bg-accent',
};

/** The settings section for the brand colours: primary, secondary and accent, and the way back to Fenix. */
export function BrandSettings({ language, store }: BrandSettingsProps) {
  const { overrides, setColour, reset } = useBrandOverrides({ store });
  const t = (key: BrandWord) => words.get(language)[key] ?? en[key];
  const changed = BRAND_ROLES.some((role) => overrides[role] !== undefined);

  return (
    <section className="flex flex-col gap-3">
      {/* One compact row per role: its name, the colour as a swatch, and one button that opens the picker. */}
      {BRAND_ROLES.map((role) => (
        <div key={role} className="flex items-center justify-between gap-3">
          <Label>{t(`brand.${role}`)}</Label>
          <span data-brand-swatch={role} className={`ms-auto size-5 shrink-0 rounded-full border border-border ${SWATCH[role]}`} />
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" aria-label={t(`brand.${role}`)}>
                {t('brand.change')}
              </Button>
            </PopoverTrigger>
            <PopoverContent>
              <ColorSwatchPicker
                format="hex"
                allowCustom
                allowNone={false}
                value={overrides[role]}
                onValueChange={(hex) => setColour(role, hex)}
                aria-label={t(`brand.${role}`)}
                locale={language}
                dir={directionOf(language)}
              />
            </PopoverContent>
          </Popover>
        </div>
      ))}
      <Button variant="outline" icon={RotateCcw} onClick={reset} disabled={!changed}>
        {t('brand.reset')}
      </Button>
    </section>
  );
}
