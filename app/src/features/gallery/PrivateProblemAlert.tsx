import { Alert, AlertDescription } from '@fenix/ui';
import type { Language } from '../../platform/language/languages';
import { type WidgetFilesWord, widgetFilesWords } from '../../platform/widgets/words';
import type { PrivateProblem } from './usePrivateAdd';
import type { GalleryWord } from './words';

/** Why a file or link was not read, one line per reason. */
const PRIVATE_WORDS: Record<Exclude<PrivateProblem, 'differentWidget'>, WidgetFilesWord> = {
  offline: 'widgetFiles.offline',
  download: 'widgetFiles.download',
  blocked: 'widgetFiles.private.blocked',
  fingerprint: 'widgetFiles.fingerprint',
  storage: 'widgetFiles.storage',
  tooLarge: 'widgetFiles.private.tooLarge',
  noInfo: 'widgetFiles.private.noInfo',
  notHttps: 'widgetFiles.private.notHttps',
};

interface PrivateProblemAlertProps {
  problem: PrivateProblem;
  language: Language;
  w: (key: GalleryWord) => string;
}

export function PrivateProblemAlert({ problem, language, w }: PrivateProblemAlertProps) {
  const text = problem === 'differentWidget' ? w('store.differentWidget') : widgetFilesWords(language)(PRIVATE_WORDS[problem]);
  return (
    <Alert tone="error">
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  );
}
