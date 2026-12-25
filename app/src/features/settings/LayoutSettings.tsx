import { Button, Field, FieldLabel, Slider } from '@fenix/ui';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { DEFAULT_DENSITY, GAP_RANGE, SIZE_RANGE } from './gridDensity';
import { useGridDensity } from './useGridDensity';

export interface LayoutSettingsProps {
  /** Method syntax, so the app's narrower word-key `t` is accepted. */
  t(key: string): string;
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

/** The settings Sheet's layout section: the space between squares and the size of a square. The page follows as the sliders move. */
export function LayoutSettings({ t, store }: LayoutSettingsProps) {
  const { density, setDensity, reset } = useGridDensity(store);
  const px = t('layout.px');
  const atDefault = density.gap === DEFAULT_DENSITY.gap && density.size === DEFAULT_DENSITY.size;

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <FieldLabel>
          {t('layout.gap')} <bdi className="tabular-nums">{`${density.gap} ${px}`}</bdi>
        </FieldLabel>
        <Slider
          {...GAP_RANGE}
          value={[density.gap]}
          onValueChange={([gap]) => gap !== undefined && setDensity({ gap })}
          aria-label={t('layout.gap')}
          aria-valuetext={`${density.gap} ${px}`}
        />
      </Field>
      <Field>
        <FieldLabel>
          {t('layout.size')} <bdi className="tabular-nums">{`${density.size} ${px}`}</bdi>
        </FieldLabel>
        <Slider
          {...SIZE_RANGE}
          value={[density.size]}
          onValueChange={([size]) => size !== undefined && setDensity({ size })}
          aria-label={t('layout.size')}
          aria-valuetext={`${density.size} ${px}`}
        />
      </Field>
      <Button variant="outline" className="self-start" disabled={atDefault} onClick={reset}>
        {t('layout.reset')}
      </Button>
    </div>
  );
}
