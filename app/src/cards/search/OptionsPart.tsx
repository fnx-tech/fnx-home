import { Checkbox, Field, FieldContent, FieldDescription, FieldLegend, FieldSet, Label } from '@fenix/ui';
import type { CardOptionsPartProps } from '../../platform/cards/types';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { activeProvider, canUntick, readOptions, type SearchOptions, toggleShown } from './options';
import { PROVIDERS } from './providers';

const PROVIDER_KEY = 'card.search.provider';
const PROVIDER_VERSION = 1;

export type SearchOptionsPartProps = CardOptionsPartProps<SearchOptions>;

/**
 * The search card's section of the options sheet (Fenix parts only): the checklist of which engines the provider menu offers. The engine
 * in use and the last ticked one are disabled, so the picker is never empty.
 */
export function SearchOptionsPart({ value, onChange, t, locked }: SearchOptionsPartProps) {
  const options = readOptions(value);
  const { value: savedProvider } = useStoredValue<string>(PROVIDER_KEY, { version: PROVIDER_VERSION });
  const activeId = activeProvider(options, savedProvider).id;

  return (
    <FieldSet>
      <FieldLegend variant="label">{t('card.search.shown')}</FieldLegend>
      <FieldDescription>{t('card.search.shown.hint')}</FieldDescription>
      {PROVIDERS.map((p) => {
        const on = options.shown.includes(p.id);
        return (
          <Field key={p.id} orientation="horizontal">
            <Checkbox
              id={`search-shown-${p.id}`}
              checked={on}
              disabled={locked || (on && !canUntick(options, p.id, activeId))}
              onCheckedChange={(checked) => onChange(toggleShown(options, p.id, checked === true, activeId))}
            />
            <FieldContent>
              <Label htmlFor={`search-shown-${p.id}`}>{t(`card.search.provider.${p.id}`)}</Label>
            </FieldContent>
          </Field>
        );
      })}
    </FieldSet>
  );
}
