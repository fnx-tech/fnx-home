import { Field, FieldLabel, formatTime, Slider, Text } from '@fenix/ui';
import { useState } from 'react';
import { SkyPreview } from '../../../sky/SkyPreview';
import { SKY_IDS } from '../../../sky/skyIds';
import type { BackgroundSettingsProps } from '../../backgroundEngine';
import { ChoiceTile } from '../../ChoiceTile';
import { type DayNightValue, sceneOf } from './dayNightValue';

const MINUTES_IN_DAY = 24 * 60;

/** The scenes, each drawn at the time on the time-of-day slider (today's date); a click picks it. */
export function DayNightSettings({ value, onChange, t, language }: BackgroundSettingsProps<DayNightValue>) {
  const [today] = useState(() => new Date());
  const [minutes, setMinutes] = useState([19 * 60 + 30]);
  const scene = sceneOf(value);
  const at = new Date(today);
  at.setHours(0, minutes[0] ?? 0, 0, 0);

  return (
    <div className="flex flex-col gap-4">
      <fieldset aria-label={t('scenes')} className="grid grid-cols-3 gap-2">
        {SKY_IDS.map((id) => (
          <ChoiceTile
            key={id}
            testId={`scene-${id}`}
            name={t(`scene.${id}`)}
            selected={id === scene}
            onSelect={() => onChange({ scene: id })}
          >
            <SkyPreview sky={id} date={at} />
          </ChoiceTile>
        ))}
      </fieldset>
      <Field>
        <FieldLabel>
          {t('timeline')} <bdi className="tabular-nums">{formatTime(at, undefined, { locale: language })}</bdi>
        </FieldLabel>
        <Slider min={0} max={MINUTES_IN_DAY - 1} step={15} value={minutes} onValueChange={setMinutes} aria-label={t('timeline')} />
      </Field>
      <Text size="xs" tone="muted">
        {t('sceneBy')} {t('sceneAuthor')}
      </Text>
    </div>
  );
}
