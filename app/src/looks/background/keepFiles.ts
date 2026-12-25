import { putFile, removeFile } from '../../platform/store/fileArea';

/** Keeps the files in the file area, then `save`s with their ids. When that fails the files just kept are deleted again, so none is left behind. */
export async function keepFiles(files: Blob[], save: (ids: string[]) => boolean): Promise<boolean> {
  const ids: string[] = [];
  try {
    for (const file of files) ids.push(await putFile(file));
    if (save([...ids])) return true;
  } catch {
    // Falls through to the clean-up below.
  }
  for (const id of ids) void removeFile(id).catch(() => {});
  return false;
}

/** Deletes files from the file area, ignoring any already gone. */
export function deleteFiles(ids: string[]): void {
  for (const id of ids) void removeFile(id).catch(() => {});
}
