import type { CardSettings } from '../../platform/cards/useCardSettings';
import { removeFile } from '../../platform/store/fileArea';
import { forgetFile, type KeeperDeps } from '../../platform/widgets/fileKeeper';
import { addedCopies } from './storeTab';

/**
 * Deletes a copy and then the file only it used: a store file when no other copy runs that widget version, a private file when no
 * other copy points at it (a duplicate shares its file id). A copy of any other card is deleted and nothing else.
 */
export async function deleteCopyAndFile(settings: CardSettings, id: string, keeper: KeeperDeps = {}): Promise<void> {
  const copies = addedCopies(settings);
  const gone = copies.find((copy) => copy.id === id)?.options;
  settings.deleteCopy(id);
  if (!gone) return;
  const others = copies.filter((copy) => copy.id !== id).map((copy) => copy.options);
  if (gone.from === 'store') {
    if (!others.some((other) => other.from === 'store' && other.id === gone.id && other.version === gone.version)) {
      await forgetFile(gone.id, gone.version, keeper);
    }
  } else if (gone.fileId && !others.some((other) => other.fileId === gone.fileId)) {
    // a file that could not be deleted is only unused space
    await (keeper.files?.remove ?? removeFile)(gone.fileId).catch(() => undefined);
  }
}
