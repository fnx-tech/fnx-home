import {
  ColorSwatchPicker,
  Combobox,
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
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
import type { CardOptionsBox } from '../../platform/cards/types';
import { directionOf } from '../../platform/language/languages';
import { listPlaceOptions } from '../../platform/places/places';
import { type ClockOptions, DEVICE_PLACE, FACES, type Face, isFaceColor, readOptions } from './options';
import { liveShowKeys, type ShowKey } from './shape';

const PREFIX = 'card.clock.';

export interface ClockOptionsPartProps {
  value: unknown;
  onChange: (next: ClockOptions) => void;
  t: (key: string) => string;
  language: string;
  locked?: boolean;
  /** The card's box on the page; the Show switches that cannot change its date are disabled. Undefined keeps them all on. */
  box?: CardOptionsBox;
}

const SHOWN: readonly ShowKey[] = ['showWeekday', 'showDay', 'showMonth', 'showYear'];
const SHOW_WORD: Record<ShowKey, string> = {
  showWeekday: 'show-weekday',
  showDay: 'show-day',
  showMonth: 'show-month',
  showYear: 'show-year',
};

const isFace = (value: string): value is Face => FACES.includes(value as Face);

/**
 * The clock's section of the card options sheet (Fenix parts only): the face, its colour, which date parts show,
 * 24-hour or AM/PM (FT-W3: digital and elegant faces only) and the place whose time it tells.
 */
export function ClockOptionsPart({ value, onChange, t, language, locked = false, box }: ClockOptionsPartProps) {
  const options = readOptions(value);
  const dir = directionOf(language);
  const places = listPlaceOptions(language, t(`${PREFIX}place.device`));
  // Cities are picked by their id, so cities sharing a zone stay distinct; the device entry stands for "follow the device".
  const placeChoices = places.map((p) => ({ value: p.isDevice ? DEVICE_PLACE : p.id, label: p.name }));
  const live = box ? liveShowKeys(options.face, box, language === 'ar' ? 'ar' : 'en') : SHOWN;
  const hasMarker = options.face === 'digital' || options.face === 'ring';

  return (
    <div className="flex flex-col gap-5">
      <Field>
        <FieldLabel htmlFor="clock-face">{t(`${PREFIX}face`)}</FieldLabel>
        <Select
          value={options.face}
          disabled={locked}
          onValueChange={(next) => {
            if (isFace(next)) onChange({ ...options, face: next });
          }}
        >
          <SelectTrigger id="clock-face" dir={dir}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FACES.map((face) => (
              <SelectItem key={face} value={face}>
                {t(`${PREFIX}face-${face}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel>{t(`${PREFIX}face-color`)}</FieldLabel>
        {/* Pale swatches only, no custom colour: they follow the theme, so the hands and digits keep their contrast. */}
        <ColorSwatchPicker
          format="css"
          mode="highlight"
          allowNone
          allowCustom={false}
          locale={language}
          dir={dir}
          labels={{ none: t(`${PREFIX}face-color.none`) }}
          aria-label={t(`${PREFIX}face-color`)}
          disabled={locked}
          value={options.faceColor}
          onValueChange={(next) => onChange({ ...options, faceColor: isFaceColor(next) ? next : '' })}
        />
      </Field>
      <FieldSet>
        <FieldLegend variant="label">{t(`${PREFIX}show`)}</FieldLegend>
        {SHOWN.map((key) => (
          <Field key={key} orientation="horizontal">
            <Switch
              id={`clock-${key}`}
              checked={options[key]}
              disabled={locked || !live.includes(key)}
              onCheckedChange={(on: boolean) => onChange({ ...options, [key]: on })}
            />
            <FieldContent>
              <Label htmlFor={`clock-${key}`}>{t(`${PREFIX}${SHOW_WORD[key]}`)}</Label>
            </FieldContent>
          </Field>
        ))}
        {live.length < SHOWN.length && <FieldDescription>{t(`${PREFIX}show.hint`)}</FieldDescription>}
      </FieldSet>
      {hasMarker && (
        <Field>
          <FieldLabel>{t(`${PREFIX}time-format`)}</FieldLabel>
          <ToggleGroup
            id="clock-hour12"
            type="single"
            variant="outline"
            className="flex-wrap justify-start"
            value={options.hour12 ? '12' : '24'}
            disabled={locked}
            aria-label={t(`${PREFIX}time-format`)}
            onValueChange={(next: string) => next && onChange({ ...options, hour12: next === '12' })}
          >
            <ToggleGroupItem value="24">{t(`${PREFIX}time-24`)}</ToggleGroupItem>
            <ToggleGroupItem value="12">{t(`${PREFIX}time-12`)}</ToggleGroupItem>
          </ToggleGroup>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor="clock-zone">{t(`${PREFIX}zone`)}</FieldLabel>
        <Combobox
          id="clock-zone"
          options={placeChoices}
          value={options.place}
          disabled={locked}
          locale={language}
          onValueChange={(next: string) => next && onChange({ ...options, place: next })}
        />
      </Field>
    </div>
  );
}
