import { DEFAULT_OPTIONS, type StoreWidgetOptions } from '../../cards/store-widget/options';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import type { Language } from '../../platform/language/languages';
import { AddFromFileDialog } from '../gallery/AddFromFileDialog';

interface AddAgainDialogProps {
  /** The copy whose file is gone. */
  copyId: string;
  /** The widget the file must be of. */
  expectedId: string;
  settings: Pick<CardSettings, 'storedOptions' | 'setOptions'>;
  language: Language;
  onClose: () => void;
}

/** Add from file for one copy whose widget file is gone from the device: the kept file becomes the copy's own (`from` is `file`). */
export function AddAgainDialog({ copyId, expectedId, settings, language, onClose }: AddAgainDialogProps) {
  return (
    <AddFromFileDialog
      open
      onOpenChange={(open) => !open && onClose()}
      language={language}
      expectedId={expectedId}
      onKept={({ fileId, info }) => {
        const stored = settings.storedOptions(copyId);
        const current: StoreWidgetOptions = { ...DEFAULT_OPTIONS, ...(typeof stored === 'object' && stored !== null ? stored : {}) };
        settings.setOptions(copyId, {
          ...current,
          from: 'file',
          version: info.version,
          tier: 'stable',
          file: '',
          sha256: '',
          fileId,
          info: { name: info.name, author: info.author, sizes: info.sizes, outside: info.outside },
        });
      }}
    />
  );
}
