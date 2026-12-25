import { Field, FieldLabel } from '@fenix/ui';
import type { CardOptionsPartProps } from '../../platform/cards/types';
import { PlacePicker } from '../../platform/places/PlacePicker';
import { useLocation } from '../../platform/places/useLocation';
import { openMeteoClient } from '../../platform/weather/openMeteoClient';
import { PLACE_KEY } from './stored';

const PREFIX = 'card.weather.';

/** The card's part of the options sheet: where the weather is for, the visitor's location or one of our cities. */
export function WeatherOptionsPart({ t, language, locked }: CardOptionsPartProps<Record<string, never>>) {
  const { location, setLocation } = useLocation({ legacyKey: PLACE_KEY });
  return (
    <Field>
      <FieldLabel htmlFor="weather-place">{t(`${PREFIX}options.place`)}</FieldLabel>
      <PlacePicker
        id="weather-place"
        location={location}
        onChange={setLocation}
        locate={openMeteoClient.locate}
        language={language}
        disabled={locked}
        labels={{
          label: t(`${PREFIX}options.place`),
          device: t(`${PREFIX}place.device`),
          search: t(`${PREFIX}options.search`),
          noMatch: t(`${PREFIX}options.no-match`),
          denied: t(`${PREFIX}location-denied`),
        }}
      />
    </Field>
  );
}
