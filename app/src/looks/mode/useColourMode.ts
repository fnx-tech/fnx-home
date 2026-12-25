import { useEffect, useState } from 'react';
import { isDarkAt } from './modePreferences';
import { type UseModeSettingsOptions, useModeSettings } from './useModeSettings';
import { useSystemDark } from './useSystemDark';

/** The current time, renewed on every whole minute (aligned to the clock, not to when the page opened). */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          setNow(new Date());
          schedule();
        },
        60_000 - (Date.now() % 60_000),
      );
    };
    setNow(new Date());
    schedule();
    return () => clearTimeout(timer);
  }, []);
  return now;
}

export interface UseColourModeReturn {
  /** True while the page is dark: it uses Fenix's dark theme. */
  isDark: boolean;
}

/** Sets the `.dark` class on the root element from the computer's choice, the visitor's manual choice or schedule, and says whether it is dark now. */
export function useColourMode(options: UseModeSettingsOptions = {}): UseColourModeReturn {
  const { settings } = useModeSettings(options);
  const now = useMinute();
  const systemDark = useSystemDark();
  const isDark = isDarkAt(settings, now, systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  return { isDark };
}
