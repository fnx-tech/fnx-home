import { UpdateAvailablePrompt } from '@fenix/ui';
import type { Language } from '../language/languages';
import { type UseUpdateCheckOptions, useUpdateCheck } from './useUpdateCheck';

export interface UpdatePromptProps extends UseUpdateCheckOptions {
  language: Language;
  /** The app's name, shown in the bar. */
  appName: string;
}

/** Registers the saved copy and shows Fenix's bar when a new version is waiting. Mount it once, anywhere in the page. */
export function UpdatePrompt({ language, appName, ...options }: UpdatePromptProps) {
  const { updateWaiting, reload } = useUpdateCheck(options);
  return <UpdateAvailablePrompt visible={updateWaiting} onReload={reload} appName={appName} locale={language} />;
}
