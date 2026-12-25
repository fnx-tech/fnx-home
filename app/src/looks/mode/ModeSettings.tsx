import { Field, FieldLabel, ThemeSwitcher, ToggleGroup, ToggleGroupItem } from '@fenix/ui';
import { TimePicker } from '@fenix/ui/calendar';
import { attachWords } from '../../platform/language/wordSource';
import type { WordList } from '../../platform/language/words';
import { type UseModeSettingsOptions, useModeSettings } from './useModeSettings';
import en from './words/en.json';

const words = await attachWords(en, import.meta.glob<WordList>(['./words/*.json', '!./words/en.json'], { import: 'default' }));

export interface ModeSettingsProps extends UseModeSettingsOptions {
  /** Method syntax, so the app's narrower word-key `t` is accepted. */
  t(key: string): string;
  /** BCP-47 tag for the Fenix parts' own words. */
  locale?: string;
}

/** The settings Sheet's dark and light section: follow the computer, a manual switch, or two times to follow. */
export function ModeSettings({ t, locale, store }: ModeSettingsProps) {
  const { settings, setSettings } = useModeSettings({ store });
  // The app's words have no key for the third choice yet; the mode keeps it in its own words.
  const own = words.get(locale?.startsWith('ar') ? 'ar' : 'en');

  return (
    <div className="flex flex-col gap-3">
      <ToggleGroup
        type="single"
        value={settings.mode}
        onValueChange={(next) => {
          if (next === 'system' || next === 'manual' || next === 'schedule') setSettings({ mode: next });
        }}
        aria-label={t('mode.title')}
      >
        <ToggleGroupItem value="system">{own['mode.system'] ?? en['mode.system']}</ToggleGroupItem>
        <ToggleGroupItem value="manual">{t('mode.manual')}</ToggleGroupItem>
        <ToggleGroupItem value="schedule">{t('mode.schedule')}</ToggleGroupItem>
      </ToggleGroup>
      {settings.mode === 'system' ? null : settings.mode === 'manual' ? (
        <ThemeSwitcher
          value={settings.manual}
          onChange={(manual) => {
            if (manual !== 'system') setSettings({ manual });
          }}
          locale={locale}
        />
      ) : (
        <>
          <Field>
            <FieldLabel htmlFor="mode-dark-at">{t('mode.dark-at')}</FieldLabel>
            <TimePicker id="mode-dark-at" value={settings.darkAt} onChange={(darkAt) => setSettings({ darkAt })} locale={locale} />
          </Field>
          <Field>
            <FieldLabel htmlFor="mode-light-at">{t('mode.light-at')}</FieldLabel>
            <TimePicker id="mode-light-at" value={settings.lightAt} onChange={(lightAt) => setSettings({ lightAt })} locale={locale} />
          </Field>
        </>
      )}
    </div>
  );
}
