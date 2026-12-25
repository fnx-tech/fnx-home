import { Field, FieldDescription, FieldError, FieldLabel, Input, ToggleGroup, ToggleGroupItem } from '@fenix/ui';
import type { CardOptionsPartProps } from '../../platform/cards/types';
import { type EmbedOptions, embedAddress, PRESETS, type Preset, readOptions } from './options';

export function EmbedOptionsPart({ value: saved, onChange, t, locked }: CardOptionsPartProps<EmbedOptions>) {
  const value = readOptions(saved);
  const invalid = value.address.trim() !== '' && !embedAddress(value);
  const set = (patch: Partial<EmbedOptions>) => onChange({ ...value, ...patch });

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <FieldLabel>{t('card.embed.options.preset')}</FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          value={value.preset}
          disabled={locked}
          onValueChange={(next: string) => next && set({ preset: next as Preset })}
        >
          {PRESETS.map((preset) => (
            <ToggleGroupItem key={preset} value={preset}>
              {t(`card.embed.preset.${preset}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <FieldDescription>{t(`card.embed.where.${value.preset}`)}</FieldDescription>
      </Field>
      <Field data-invalid={invalid || undefined}>
        <FieldLabel htmlFor="embed-address">{t('card.embed.options.address')}</FieldLabel>
        <Input
          id="embed-address"
          inputMode="url"
          placeholder={t('card.embed.options.address-hint')}
          value={value.address}
          disabled={locked}
          aria-invalid={invalid || undefined}
          onChange={(event) => set({ address: event.target.value })}
        />
        {invalid && <FieldError>{t('card.embed.invalid-address')}</FieldError>}
        <FieldDescription>{t('card.embed.options.blocked-hint')}</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="embed-name">{t('card.embed.options.name')}</FieldLabel>
        <Input id="embed-name" value={value.name} disabled={locked} onChange={(event) => set({ name: event.target.value })} />
      </Field>
    </div>
  );
}
