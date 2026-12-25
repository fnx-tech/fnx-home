import { Button, Text } from '@fenix/ui';
import { Image } from 'lucide-react';
import { Suspense, useState } from 'react';
import type { Language } from '../../platform/language/languages';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useColourMode } from '../mode/useColourMode';
import { BackgroundDialog } from './BackgroundDialog';
import { engineWords, findEngine } from './backgroundEngines';
import { useBackground } from './useBackground';
import { backgroundWords } from './words';

export interface BackgroundSectionProps {
  language: Language;
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

/** The settings-sheet section for the background: the engine in use as a preview with its name, and the button that opens the dialog. */
export function BackgroundSection({ language, store }: BackgroundSectionProps) {
  const t = backgroundWords(language);
  const { engineId, settingsOf } = useBackground({ store });
  const { isDark } = useColourMode(store ? { store } : {});
  const [open, setOpen] = useState(false);
  const engine = findEngine(engineId);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <div className="relative h-14 w-24 overflow-hidden rounded-md">
          {engine && (
            <Suspense fallback={null}>
              <engine.Preview value={settingsOf(engineId)} isDark={isDark} />
            </Suspense>
          )}
        </div>
        <div className="flex flex-col gap-1">
          {engine && <Text size="sm">{engineWords(engine.id, language)(engine.nameKey)}</Text>}
          <Button variant="outline" icon={Image} onClick={() => setOpen(true)}>
            {t('background.change')}
          </Button>
        </div>
      </div>
      <BackgroundDialog open={open} onOpenChange={setOpen} language={language} store={store} />
    </section>
  );
}
