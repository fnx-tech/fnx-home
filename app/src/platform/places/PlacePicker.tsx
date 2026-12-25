import { Combobox, Text } from '@fenix/ui';
import { useState } from 'react';
import type { Language } from '../language/languages';
import type { Place } from '../weather/types';
import type { Location } from './location';
import { DEVICE_OPTION_ID, findCity, listPlaceOptions } from './places';

export interface PlacePickerLabels {
  /** The name of the control, for screen readers. */
  label: string;
  /** The first entry: "My location". */
  device: string;
  search: string;
  noMatch: string;
  /** Said when the device would not give its location; the current place stays. */
  denied: string;
}

export interface PlacePickerProps {
  location: Location;
  onChange: (next: Location) => void;
  /** Asks the device for its position (the weather client's `locate`); the picker never reaches the network itself. */
  locate: () => Promise<Place>;
  language: Language;
  labels: PlacePickerLabels;
  disabled?: boolean;
  id?: string;
}

/** The one place choice: "My location" (asks the device) or one of our cities, in the page language. */
export function PlacePicker({ location, onChange, locate, language, labels, disabled = false, id }: PlacePickerProps) {
  const [isDenied, setIsDenied] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const options = listPlaceOptions(language, labels.device).map((o) => ({ value: o.id, label: o.name }));
  const current = location.kind === 'device' ? DEVICE_OPTION_ID : location.cityId;

  function choose(next: string) {
    if (!next) return;
    setIsDenied(false);
    if (next === DEVICE_OPTION_ID) {
      setIsLocating(true);
      locate()
        .then((found) => onChange({ kind: 'device', latitude: found.latitude, longitude: found.longitude }))
        .catch(() => setIsDenied(true))
        .finally(() => setIsLocating(false));
      return;
    }
    const city = findCity(next);
    if (city) onChange({ kind: 'city', cityId: city.id, latitude: city.latitude, longitude: city.longitude });
  }

  return (
    <div className="flex flex-col gap-2">
      <Combobox
        id={id}
        options={options}
        value={current}
        onValueChange={choose}
        disabled={disabled || isLocating}
        placeholder={labels.label}
        searchPlaceholder={labels.search}
        emptyText={labels.noMatch}
        aria-label={labels.label}
        locale={language}
      />
      {isDenied && (
        <Text size="sm" role="status">
          {labels.denied}
        </Text>
      )}
    </div>
  );
}
