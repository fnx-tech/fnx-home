import { useReducedMotion } from '@fenix/ui';
import type { ComponentType } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { useCardCommand } from '../../platform/cards/useCardCommand';
import { locationTimeZone } from '../../platform/places/location';
import { findCity } from '../../platform/places/places';
import { useLocation } from '../../platform/places/useLocation';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useNow } from '../../platform/time/useNow';
import { prayerDay } from './compute';
import { readOptions } from './options';
import { PrayerFace } from './PrayerFace';
import { PrayerDetailed, PrayerNext, type PrayerPartProps, PrayerRow } from './PrayerParts';
import { prayerView } from './prayerView';
import { announceTest, usePrayerReminders } from './usePrayerReminders';

/** Each offered size and the part that draws it (FT-C3, UI-K2). */
const PARTS: Record<string, ComponentType<PrayerPartProps>> = {
  '2x1': PrayerNext,
  '6x1': PrayerRow,
  '6x2': PrayerDetailed,
};

/** The offered size a box is drawn as: the grid may hand the card a box it does not offer, and that box must still be filled. */
function drawnSize(box: CardBox): string {
  if (box.size && box.size in PARTS) return box.size;
  if (box.h >= 2) return '6x2';
  return box.w <= 3 ? '2x1' : '6x1';
}

interface PrayerTimesCardProps {
  box: CardBox & { options?: unknown };
  /** Defaults to the app's store; tests pass one built on the memory backend. */
  store?: DeviceStore;
}

/** The container: reads the shared location and the options, ticks each minute, hands one view to the size's part on the card's own face. */
export function PrayerTimesCard({ box, store }: PrayerTimesCardProps) {
  const { location } = useLocation({ store });
  const now = useNow(false, box.preview);
  const isReducedMotion = useReducedMotion();
  const timeZone = locationTimeZone(location);
  const options = readOptions(box.options);
  usePrayerReminders({ place: location, options, timeZone, preview: box.preview, t: box.t, language: box.language });
  const day = prayerDay(location, now, options, timeZone);
  // the right-click menu's Test reminder: one reminder for the next prayer now, as the options' test button does
  useCardCommand(box.id, 'test-reminder', () => announceTest(day.next.id, { options, language: box.language, t: box.t }));
  const view = prayerView({
    day,
    now,
    timeZone,
    placeName:
      location.kind === 'city' ? (findCity(location.cityId)?.name[box.language ?? 'en'] ?? '') : box.t('card.prayer-times.place.device'),
    t: box.t,
    language: box.language,
  });
  const size = drawnSize(box);
  const Part = PARTS[size] ?? PrayerRow;
  // The 6x2 scenes hold still in a preview and under reduced motion, and draw no sky under Transparent and Colour.
  return (
    <PrayerFace box={box} size={size} next={view.next.id}>
      <Part
        view={view}
        t={box.t}
        isAnimated={!box.preview && !isReducedMotion}
        isFilled={box.surface !== 'transparent' && box.surface !== 'color'}
      />
    </PrayerFace>
  );
}
