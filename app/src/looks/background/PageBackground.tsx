import { useStillMotion } from '@fenix/ui';
import { useEffect, useRef, useState } from 'react';
import { type BackdropTone, publishBackdrop, resetBackdrop } from '../../platform/cards/useBackdrop';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useColourMode } from '../mode/useColourMode';
import { DEFAULT_ENGINE, findEngine } from './backgroundEngines';
import { useBackground } from './useBackground';
import { DeclareToneContext, useSampledTone } from './useSampledTone';

interface PageBackgroundProps {
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

/**
 * The visitor's background behind the whole page: the engine in use draws its Render with its own settings, or the
 * day-night default when it has nothing to show. It publishes the background's tone with the colour mode
 * (`publishBackdrop`), so what sits straight on the background stays readable: the tone an engine declares (the scenes,
 * from the phase), else the tone measured from the pictures, videos and fills it draws.
 */
export function PageBackground({ store }: PageBackgroundProps) {
  const { engineId, settingsOf } = useBackground({ store });
  const { isDark } = useColourMode(store ? { store } : {});
  const reducedMotion = useStillMotion();
  const chosen = findEngine(engineId);
  const value = settingsOf(engineId);
  // An engine with nothing to show hands the page to the default engine's defaults.
  const fallback = chosen?.id !== DEFAULT_ENGINE && (chosen?.isEmpty?.(value) ?? false) ? findEngine(DEFAULT_ENGINE) : undefined;
  const engine = fallback ?? chosen;
  const shownValue = fallback ? fallback.defaults : value;
  const layer = useRef<HTMLDivElement>(null);
  const [declared, setDeclared] = useState<BackdropTone | undefined>(undefined);
  const sampled = useSampledTone(layer, `${engine?.id}:${JSON.stringify(shownValue)}:${isDark}`);
  const tone = declared ?? sampled;

  useEffect(() => {
    publishBackdrop({ tone, pageDark: isDark });
  }, [tone, isDark]);
  useEffect(() => resetBackdrop, []);

  if (!engine) return null;
  const { Render } = engine;
  return (
    <DeclareToneContext value={setDeclared}>
      <div ref={layer} className="contents">
        <Render value={shownValue} isDark={isDark} reducedMotion={reducedMotion} />
      </div>
    </DeclareToneContext>
  );
}
