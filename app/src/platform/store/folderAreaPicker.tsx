import { Button, FileInput, Text } from '@fenix/ui';
import { FolderOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  canRememberFolder,
  type FolderInfo,
  hasFolderAccess,
  type PickResult,
  pickFolder,
  removeFolder,
  requestFolderAccess,
} from './folderArea';

export interface FolderPickerLabels {
  /** The button that picks a folder when none is chosen, and the label of the file input. */
  choose: string;
  /** The button that picks another folder. */
  change: string;
  /** The button that asks the browser for the folder again. */
  allow: string;
  /** The line under the picker: the folder's name and picture count. */
  summary: (name: string, count: number) => string;
  /** The line shown while pictures are being copied. */
  busy: string;
  /** The line shown when the folder held no pictures. */
  empty: string;
  /** The line shown when the visitor closed the picker without choosing. */
  cancelled: string;
  /** The line shown when the browser did not allow access to the folder. */
  denied: string;
  /** The line shown when the folder could not be stored. The earlier folder is unchanged. */
  failed: string;
}

/** What the last try came to, when it did not end in a new folder. */
type Outcome = 'cancelled' | 'denied' | 'empty' | 'failed';

export interface FolderPickerProps {
  /** The folder in use, as the engine keeps it in its settings. */
  folder: Pick<FolderInfo, 'id' | 'name' | 'count'> | undefined;
  /** Called with the new folder; the old one is forgotten after this returns. */
  onChange: (folder: FolderInfo) => void;
  labels: FolderPickerLabels;
  language: string;
}

// `webkitdirectory` is not in React's input typings, but the Fenix FileInput passes unknown props to its input.
const DIRECTORY_PROPS = { webkitdirectory: '' } as Record<string, string>;

/** Picks or changes the folder: a button where the browser can remember a folder, otherwise a folder file input that copies the pictures. */
export function FolderPicker({ folder, onChange, labels, language }: FolderPickerProps) {
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | undefined>(undefined);
  const [needsAccess, setNeedsAccess] = useState(false);
  const folderId = folder?.id;

  useEffect(() => {
    let cancelled = false;
    setNeedsAccess(false);
    if (folderId) {
      hasFolderAccess(folderId).then(
        (granted) => !cancelled && setNeedsAccess(!granted),
        () => undefined,
      );
    }
    return () => {
      cancelled = true;
    };
  }, [folderId]);

  // The new folder is handed over first and the old one removed after, so a failure in between never leaves the visitor with no folder.
  const finish = (result: PickResult) => {
    setBusy(false);
    if (result.status !== 'picked') {
      setOutcome(result.status);
      return;
    }
    try {
      onChange(result.folder);
    } catch {
      removeFolder(result.folder.id).catch(() => undefined);
      setOutcome('failed');
      return;
    }
    setOutcome(undefined);
    if (folderId) removeFolder(folderId).catch(() => undefined);
  };

  const start = (files?: File[]) => {
    setBusy(true);
    setOutcome(undefined);
    pickFolder(files ? { files } : {}).then(finish, () => finish({ status: 'failed' }));
  };

  return (
    <div className="flex flex-col gap-2">
      {canRememberFolder() ? (
        <Button variant="outline" icon={FolderOpen} disabled={busy} onClick={() => start()}>
          {folder ? labels.change : labels.choose}
        </Button>
      ) : (
        <FileInput
          {...DIRECTORY_PROPS}
          multiple
          showNote={false}
          clearAfterPick
          locale={language}
          disabled={busy}
          aria-label={folder ? labels.change : labels.choose}
          onFiles={(files) => {
            // A folder with nothing in it hands over no files at all.
            if (files.length === 0) setOutcome('empty');
            else start(files);
          }}
        />
      )}
      {busy && <Text size="xs">{labels.busy}</Text>}
      {outcome && !busy && <Text size="xs">{labels[outcome]}</Text>}
      {folder && !busy && (
        <Text size="xs" tone="muted">
          {labels.summary(folder.name, folder.count)}
        </Text>
      )}
      {folder && needsAccess && (
        <Button
          variant="outline"
          onClick={() => {
            setOutcome(undefined);
            requestFolderAccess(folder.id).then(
              (access) => {
                setNeedsAccess(access !== 'granted');
                if (access !== 'granted') setOutcome(access);
              },
              () => setOutcome('failed'),
            );
          }}
        >
          {labels.allow}
        </Button>
      )}
    </div>
  );
}
