import { useEffect } from 'react';
import type { SkyId } from './skyIds';
import { skyStateAt } from './skyState';
import { deviceTimeZone } from './solar';
import { useSkyClock } from './useSkyClock';

export interface UseSkyThemeReturn {
  /** True while the sky is dark (dusk, night, dawn): the page uses Fenix's dark theme. */
  isDark: boolean;
}

/**
 * The automatic theme follows the sky (design, section 8): light by day, dark from dusk to dawn, so text stays readable
 * on the night sky. Fenix's dark theme is the `.dark` class on the root element.
 */
export function useSkyTheme(sky: SkyId, timeZone: string = deviceTimeZone()): UseSkyThemeReturn {
  const { now } = useSkyClock();
  const isDark = skyStateAt(now, timeZone, sky).phase !== 'day';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  return { isDark };
}
