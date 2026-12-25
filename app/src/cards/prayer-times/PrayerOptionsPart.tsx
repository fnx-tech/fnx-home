import {
  Button,
  Checkbox,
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
  Slider,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@fenix/ui';
import { Bell, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { directionOf } from '../../platform/language/languages';
import { locationTimeZone } from '../../platform/places/location';
import { PlacePicker } from '../../platform/places/PlacePicker';
import { useLocation } from '../../platform/places/useLocation';
import { openMeteoClient } from '../../platform/weather/openMeteoClient';
import { AT_PRAYER_IDS, isAtPrayerId, isMuezzinId, MUEZZIN_IDS, preloadAthan, recordingOf, stopAthan } from './athan';
import { prayerDay } from './compute';
import {
  isMethodId,
  isSchoolId,
  METHOD_IDS,
  methodHasSchool,
  PRAYER_IDS,
  type PrayerId,
  type PrayerOptions,
  REMINDER_MINUTES,
  type ReminderOptions,
  readOptions,
  SCHOOL_IDS,
} from './options';
import { useAthanPlaying } from './useAthanPlaying';
import { announce, announceTest } from './usePrayerReminders';

export interface PrayerOptionsPartProps {
  value: unknown;
  onChange: (next: PrayerOptions) => void;
  t: (key: string) => string;
  language: string;
  /** True for a locked built-in copy: the values show but cannot change. */
  locked?: boolean;
}

/** The card's part of the options sheet: the place, the calculation method, the Asr school (for the general methods only) and the prayer reminders. */
export function PrayerOptionsPart({ value, onChange, t, language, locked = false }: PrayerOptionsPartProps) {
  const options = readOptions(value);
  const { location, setLocation } = useLocation();
  const prefix = 'card.prayer-times.';
  const [isDenied, setDenied] = useState(false);
  const { reminders } = options;
  const isPlaying = useAthanPlaying();
  const canTest = reminders.sound || reminders.notify || reminders.atPrayer === 'athan';
  const recording = recordingOf(reminders.muezzin);
  // The newest options this part has produced: the notification permission answer arrives after later edits.
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const setReminders = (change: Partial<ReminderOptions>) => {
    const next = { ...latest.current, reminders: { ...latest.current.reminders, ...change } };
    latest.current = next;
    onChange(next);
  };

  /** Turning notifications on asks the browser once; a refusal leaves the switch off and says why. */
  async function setNotify(on: boolean) {
    setDenied(false);
    if (!on) return setReminders({ notify: false });
    if (typeof Notification === 'undefined' || Notification.permission === 'denied') return setDenied(true);
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission === 'granted') setReminders({ notify: true });
    else setDenied(true);
  }

  /** Fires one reminder now with the current settings, for the next prayer (the athan when it is chosen for the prayer time). The click is the gesture that lets the sound play; the chime comes first so a permission question cannot delay it. */
  async function testReminder() {
    setDenied(false);
    const next = prayerDay(location, new Date(), options, locationTimeZone(location)).next.id;
    const input = { options, language, t };
    const withReminders = (change: Partial<ReminderOptions>) => ({
      ...input,
      options: { ...options, reminders: { ...reminders, ...change } },
    });
    if (reminders.notify && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      announce(next, withReminders({ notify: false }));
      if ((await Notification.requestPermission()) === 'granted') announce(next, withReminders({ sound: false }));
      else setDenied(true);
      return;
    }
    if (reminders.notify && (typeof Notification === 'undefined' || Notification.permission === 'denied')) setDenied(true);
    announceTest(next, input);
  }

  function setPrayer(id: PrayerId, checked: boolean) {
    setReminders({ prayers: PRAYER_IDS.filter((p) => (p === id ? checked : reminders.prayers.includes(p))) });
  }

  return (
    <div className="flex flex-col gap-3">
      <Field>
        <FieldLabel htmlFor="prayer-place">{t(`${prefix}options.place`)}</FieldLabel>
        <PlacePicker
          id="prayer-place"
          location={location}
          onChange={setLocation}
          locate={openMeteoClient.locate}
          language={language === 'ar' ? 'ar' : 'en'}
          disabled={locked}
          labels={{
            label: t(`${prefix}options.place`),
            device: t(`${prefix}place.device`),
            search: t(`${prefix}options.search`),
            noMatch: t(`${prefix}options.no-match`),
            denied: t(`${prefix}location-denied`),
          }}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="prayer-method">{t('card.prayer-times.options.method')}</FieldLabel>
        <Select
          value={options.method}
          disabled={locked}
          onValueChange={(method) => {
            if (isMethodId(method)) onChange({ ...options, method });
          }}
        >
          <SelectTrigger id="prayer-method" dir={directionOf(language)}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {METHOD_IDS.map((id) => (
              <SelectItem key={id} value={id}>
                {t(`card.prayer-times.method.${id}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {methodHasSchool(options.method) && (
        <Field>
          <FieldLabel>{t('card.prayer-times.options.school')}</FieldLabel>
          <ToggleGroup
            type="single"
            value={options.school}
            disabled={locked}
            aria-label={t('card.prayer-times.options.school')}
            onValueChange={(school) => {
              if (isSchoolId(school)) onChange({ ...options, school });
            }}
          >
            {SCHOOL_IDS.map((id) => (
              <ToggleGroupItem key={id} value={id}>
                {t(`card.prayer-times.school.${id}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>
      )}
      <Field orientation="horizontal">
        <Switch id="prayer-reminders-on" checked={reminders.on} disabled={locked} onCheckedChange={(on: boolean) => setReminders({ on })} />
        <FieldContent>
          <Label htmlFor="prayer-reminders-on">{t(`${prefix}options.reminders.on`)}</Label>
          <FieldDescription>{t(`${prefix}options.reminders.note`)}</FieldDescription>
        </FieldContent>
      </Field>
      {reminders.on && (
        <>
          <Field>
            <FieldLabel htmlFor="prayer-reminders-minutes">{t(`${prefix}options.reminders.minutes`)}</FieldLabel>
            <Select
              value={String(reminders.minutesBefore)}
              disabled={locked}
              onValueChange={(minutes) => {
                const found = REMINDER_MINUTES.find((m) => String(m) === minutes);
                if (found !== undefined) setReminders({ minutesBefore: found });
              }}
            >
              <SelectTrigger id="prayer-reminders-minutes" dir={directionOf(language)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REMINDER_MINUTES.map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {t(`${prefix}options.reminders.minutes-option.${m}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <FieldSet>
            <FieldLegend variant="label">{t(`${prefix}options.reminders.prayers`)}</FieldLegend>
            {PRAYER_IDS.map((id) => (
              <Field key={id} orientation="horizontal">
                <Checkbox
                  id={`prayer-reminders-${id}`}
                  checked={reminders.prayers.includes(id)}
                  disabled={locked}
                  onCheckedChange={(checked) => setPrayer(id, checked === true)}
                />
                <FieldContent>
                  <Label htmlFor={`prayer-reminders-${id}`}>{t(`${prefix}${id}`)}</Label>
                </FieldContent>
              </Field>
            ))}
          </FieldSet>
          <Field orientation="horizontal">
            <Switch
              id="prayer-reminders-sound"
              checked={reminders.sound}
              disabled={locked}
              onCheckedChange={(sound: boolean) => setReminders({ sound })}
            />
            <FieldContent>
              <Label htmlFor="prayer-reminders-sound">{t(`${prefix}options.reminders.sound`)}</Label>
            </FieldContent>
          </Field>
          <Field orientation="horizontal">
            <Switch
              id="prayer-reminders-notify"
              checked={reminders.notify}
              disabled={locked}
              onCheckedChange={(on: boolean) => void setNotify(on)}
            />
            <FieldContent>
              <Label htmlFor="prayer-reminders-notify">{t(`${prefix}options.reminders.notify`)}</Label>
              {isDenied && <FieldDescription role="alert">{t(`${prefix}options.reminders.notify-denied`)}</FieldDescription>}
            </FieldContent>
          </Field>
          <Field>
            <FieldLabel>{t(`${prefix}options.athan.at`)}</FieldLabel>
            <ToggleGroup
              type="single"
              value={reminders.atPrayer}
              disabled={locked}
              aria-label={t(`${prefix}options.athan.at`)}
              onValueChange={(atPrayer) => {
                if (!isAtPrayerId(atPrayer)) return;
                if (atPrayer === 'athan') preloadAthan(reminders.muezzin);
                setReminders({ atPrayer });
              }}
            >
              {AT_PRAYER_IDS.map((id) => (
                <ToggleGroupItem key={id} value={id}>
                  {t(`${prefix}options.athan.at-option.${id}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>
          {reminders.atPrayer === 'athan' && (
            <>
              <Field>
                <FieldLabel htmlFor="prayer-athan-muezzin">{t(`${prefix}options.athan.muezzin`)}</FieldLabel>
                <Select
                  value={reminders.muezzin}
                  disabled={locked}
                  onValueChange={(muezzin) => {
                    if (!isMuezzinId(muezzin)) return;
                    preloadAthan(muezzin);
                    setReminders({ muezzin });
                  }}
                >
                  <SelectTrigger id="prayer-athan-muezzin" dir={directionOf(language)}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MUEZZIN_IDS.map((id) => (
                      <SelectItem key={id} value={id} disabled={!recordingOf(id)}>
                        {t(`${prefix}options.athan.muezzin-option.${id}`)}
                        {!recordingOf(id) && ` (${t(`${prefix}options.athan.soon-short`)})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>{t(`${prefix}options.athan.soon`)}</FieldDescription>
              </Field>
              <Field>
                <FieldLabel>
                  {t(`${prefix}options.athan.volume`)} <bdi className="tabular-nums">{`${reminders.volume}%`}</bdi>
                </FieldLabel>
                <Slider
                  min={0}
                  max={100}
                  step={5}
                  value={[reminders.volume]}
                  disabled={locked}
                  onValueChange={([volume]) => volume !== undefined && setReminders({ volume })}
                  aria-label={t(`${prefix}options.athan.volume`)}
                  aria-valuetext={`${reminders.volume}%`}
                />
              </Field>
              {recording && (
                <FieldDescription>
                  {t(`${prefix}options.athan.credit`)
                    .split('{title}')
                    .flatMap((piece, index) => [
                      ...(index > 0
                        ? [
                            <a key="title" href={recording.page} target="_blank" rel="noreferrer" className="underline" dir="ltr">
                              {recording.title}
                            </a>,
                          ]
                        : []),
                      piece.replace('{author}', recording.author).replace('{license}', recording.license),
                    ])}
                </FieldDescription>
              )}
            </>
          )}
          <Field>
            <Button variant="outline" disabled={locked || !canTest} onClick={() => void testReminder()}>
              <Bell aria-hidden="true" />
              {t(`${prefix}options.reminders.test`)}
            </Button>
            {isPlaying && (
              <Button variant="outline" onClick={stopAthan}>
                <Square aria-hidden="true" />
                {t(`${prefix}options.athan.stop`)}
              </Button>
            )}
            {!canTest && <FieldDescription>{t(`${prefix}options.reminders.test-hint`)}</FieldDescription>}
          </Field>
        </>
      )}
    </div>
  );
}
