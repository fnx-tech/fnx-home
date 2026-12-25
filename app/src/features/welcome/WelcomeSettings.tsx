import { Button, Text } from '@fenix/ui';
import { RotateCcw } from 'lucide-react';
import type { Language } from '../../platform/language/languages';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useWelcomeDone } from './useWelcomeDone';
import { welcomeWords } from './words';

export interface WelcomeSettingsProps {
  language: Language;
  store?: DeviceStore;
  /** Called when the welcome is run again, so the page can close the settings sheet that covers it. */
  onRun?: () => void;
}

/** The settings section that runs the first-visit step again; the visitor's stars are kept. */
export function WelcomeSettings({ language, store, onRun }: WelcomeSettingsProps) {
  const { runAgain } = useWelcomeDone(store);
  const w = welcomeWords(language);
  return (
    <div className="flex flex-col items-start gap-2">
      <Text tone="muted">{w('welcome.settings.lead')}</Text>
      <Button
        variant="outline"
        icon={RotateCcw}
        onClick={() => {
          onRun?.();
          runAgain();
        }}
      >
        {w('welcome.settings.run')}
      </Button>
    </div>
  );
}
