import { Button, Text } from '@fenix/ui';
import { Info } from 'lucide-react';
import type { Language } from '../../platform/language/languages';
import { aboutWords } from './words';

/** The About section of the settings sheet: what the page holds, and the link that opens it. */
export function AboutSettings({ language }: { language: Language }) {
  const t = aboutWords(language);
  return (
    <div className="flex flex-col items-start gap-2">
      <Text tone="muted">{t('about.settings.lead')}</Text>
      <Button asChild variant="outline">
        <a href="/about">
          <Info aria-hidden />
          {t('about.open')}
        </a>
      </Button>
    </div>
  );
}
