import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Field,
  FieldLabel,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Slider,
  Switch,
  Text,
  ToggleGroup,
  ToggleGroupItem,
  useDeviceCapabilities,
} from '@fenix/ui';
import { useId } from 'react';
import { directionOf } from '../../../../platform/language/languages';
import { FolderPicker } from '../../../../platform/store/folderAreaPicker';
import type { BackgroundSettingsProps } from '../../backgroundEngine';
import {
  INTERVAL_IDS,
  isIntervalId,
  isRatioId,
  MOSAIC_DEFAULTS,
  type MosaicValue,
  RATIO_IDS,
  ratioParts,
  SIZE_MAX,
  SIZE_MIN,
  SIZE_STEP,
} from './mosaicValue';
import { SAMPLE_CREDITS } from './samples';

/** The folder (with the sample photos' note and credits until one is chosen), the tile shape and size, how often a tile changes, and black and white. */
export function MosaicSettings({ value: saved, onChange, t, language }: BackgroundSettingsProps<MosaicValue>) {
  const value = { ...MOSAIC_DEFAULTS, ...saved };
  const grayscaleId = useId();
  const { screenWidth } = useDeviceCapabilities();
  const { w, h } = ratioParts(value.ratio);
  const across = Math.max(1, Math.round(screenWidth / ((value.size * w) / h)));
  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel>{t('folder.label')}</FieldLabel>
        <FolderPicker
          folder={value.folder}
          language={language}
          onChange={(folder) => onChange({ ...value, folder: { id: folder.id, name: folder.name, count: folder.count } })}
          labels={{
            choose: t('folder.choose'),
            change: t('folder.change'),
            allow: t('folder.allow'),
            summary: (name, count) => t('folder.summary', { name, count: String(count) }),
            busy: t('folder.busy'),
            empty: t('folder.empty'),
            cancelled: t('folder.cancelled'),
            denied: t('folder.denied'),
            failed: t('folder.failed'),
          }}
        />
        {value.folder?.id === undefined && (
          <>
            <Text tone="muted" data-testid="samples-note">
              {t('samples.note')}
            </Text>
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button variant="link" className="self-start">
                  {t('samples.credits')}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="flex flex-col gap-1" data-testid="samples-credits">
                  {SAMPLE_CREDITS.map((credit) => (
                    <li key={credit.file}>
                      <Button asChild variant="link" size="xs">
                        <a href={credit.page} target="_blank" rel="noreferrer noopener">
                          {credit.photographer}
                        </a>
                      </Button>
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          </>
        )}
      </Field>
      <Field>
        <FieldLabel>{t('ratio.label')}</FieldLabel>
        <ToggleGroup
          type="single"
          value={value.ratio}
          aria-label={t('ratio.label')}
          className="flex-wrap justify-start"
          onValueChange={(ratio) => {
            if (isRatioId(ratio)) onChange({ ...value, ratio });
          }}
        >
          {RATIO_IDS.map((id) => (
            <ToggleGroupItem key={id} value={id}>
              <bdi>{id}</bdi>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Field>
        <FieldLabel>
          {t('size.label')} <bdi className="tabular-nums">{t('size.value', { count: String(across) })}</bdi>
        </FieldLabel>
        <Slider
          min={SIZE_MIN}
          max={SIZE_MAX}
          step={SIZE_STEP}
          value={[value.size]}
          onValueChange={([size]) => size !== undefined && onChange({ ...value, size })}
          aria-label={t('size.label')}
        />
      </Field>
      <Field>
        <FieldLabel>{t('interval.label')}</FieldLabel>
        <Select
          value={value.interval}
          onValueChange={(interval) => {
            if (isIntervalId(interval)) onChange({ ...value, interval });
          }}
        >
          <SelectTrigger dir={directionOf(language)} aria-label={t('interval.label')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {INTERVAL_IDS.map((id) => (
              <SelectItem key={id} value={id}>
                {t(`interval.${id}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field orientation="horizontal">
        <Switch id={grayscaleId} checked={value.grayscale} onCheckedChange={(grayscale: boolean) => onChange({ ...value, grayscale })} />
        <Label htmlFor={grayscaleId}>{t('grayscale.label')}</Label>
      </Field>
    </div>
  );
}
