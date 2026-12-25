import { CalculationMethod, type CalculationParameters, Coordinates, Madhab, PrayerTimes } from 'adhan';
import { type MethodId, methodHasSchool, PRAYER_IDS, type PrayerId, type PrayerOptions } from './options';

export { PRAYER_IDS, type PrayerId };

/** Iraq, Shia Endowment: the Leva Institute (Qum) Jafari angles, Fajr 16, Isha 14, Maghrib at 4 below the horizon. */
function iraqShia(): CalculationParameters {
  const parameters = CalculationMethod.Other();
  parameters.fajrAngle = 16;
  parameters.ishaAngle = 14;
  parameters.maghribAngle = 4;
  return parameters;
}

/** Iraq, Sunni Endowment: fitted to the times the Endowment publishes for Baghdad (see README): Fajr 18, Isha 17, and its fixed minutes. */
function iraqSunni(): CalculationParameters {
  const parameters = CalculationMethod.Other();
  parameters.fajrAngle = 18;
  parameters.ishaAngle = 17;
  parameters.methodAdjustments = { fajr: 0, sunrise: -1, dhuhr: 5, asr: 3, maghrib: 3, isha: 0 };
  return parameters;
}

const METHODS = {
  'muslim-world-league': CalculationMethod.MuslimWorldLeague,
  egyptian: CalculationMethod.Egyptian,
  'umm-al-qura': CalculationMethod.UmmAlQura,
  karachi: CalculationMethod.Karachi,
  tehran: CalculationMethod.Tehran,
  'iraq-shia': iraqShia,
  'iraq-sunni': iraqSunni,
} as const satisfies Record<MethodId, () => CalculationParameters>;

function parametersOf(options: PrayerOptions): CalculationParameters {
  const parameters = METHODS[options.method]();
  // The Iraqi methods ignore the stored school: their Asr is the standard shadow.
  parameters.madhab = methodHasSchool(options.method) && options.school === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  return parameters;
}

export interface PrayerMoment {
  id: PrayerId;
  time: Date;
}

export interface PrayerDay {
  /** The six times of today, in order. */
  list: PrayerMoment[];
  /** The first one after `now`: today's, or tomorrow's Fajr once Isha has passed. */
  next: PrayerMoment;
}

/** adhan reads the year, month and day of the date it gets in the device's zone; give it the place's calendar day. */
function localDayOf(instant: Date, timeZone: string | undefined, plusDays: number): Date {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(instant);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(part('year'), part('month') - 1, part('day') + plusDays);
}

function timesOf(latitude: number, longitude: number, day: Date, options: PrayerOptions): PrayerMoment[] {
  const times = new PrayerTimes(new Coordinates(latitude, longitude), day, parametersOf(options));
  return PRAYER_IDS.map((id) => ({ id, time: times[id] }));
}

/** Today's six times at a position, and the next one after `now`. `timeZone` is the place's zone (the device's when undefined). */
export function prayerDay(
  place: { latitude: number; longitude: number },
  now: Date,
  options: PrayerOptions,
  timeZone: string | undefined,
): PrayerDay {
  const list = timesOf(place.latitude, place.longitude, localDayOf(now, timeZone, 0), options);
  const today = list.find((moment) => moment.time.getTime() > now.getTime());
  if (today) return { list, next: today };
  const tomorrowFajr = timesOf(place.latitude, place.longitude, localDayOf(now, timeZone, 1), options)[0] as PrayerMoment;
  return { list, next: tomorrowFajr };
}
