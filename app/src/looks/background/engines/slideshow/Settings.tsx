import {
  Field,
  FieldLabel,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@fenix/ui';
import { useId } from 'react';
import { directionOf } from '../../../../platform/language/languages';
import { FolderPicker } from '../../../../platform/store/folderAreaPicker';
import type { BackgroundSettingsProps } from '../../backgroundEngine';
import { INTERVAL_IDS, isIntervalId, isOrderId, ORDER_IDS, SLIDESHOW_DEFAULTS, type SlideshowValue } from './slideshowValue';

/** The folder, how often the picture changes, the order, and the slow pan and zoom. */
export function SlideshowSettings({ value: saved, onChange, t, language }: BackgroundSettingsProps<SlideshowValue>) {
  const value = { ...SLIDESHOW_DEFAULTS, ...saved };
  const panId = useId();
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
      <Field>
        <FieldLabel>{t('order.label')}</FieldLabel>
        <ToggleGroup
          type="single"
          value={value.order}
          className="flex-wrap justify-start"
          aria-label={t('order.label')}
          onValueChange={(order) => {
            if (isOrderId(order)) onChange({ ...value, order });
          }}
        >
          {ORDER_IDS.map((id) => (
            <ToggleGroupItem key={id} value={id}>
              {t(`order.${id}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Field orientation="horizontal">
        <Switch id={panId} checked={value.pan} onCheckedChange={(pan: boolean) => onChange({ ...value, pan })} />
        <Label htmlFor={panId}>{t('pan.label')}</Label>
      </Field>
    </div>
  );
}
