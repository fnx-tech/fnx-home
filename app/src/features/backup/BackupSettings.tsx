import {
  Alert,
  AlertDescription,
  Button,
  Field,
  FileInput,
  formatFileSize,
  Label,
  Separator,
  Switch,
  Text,
  toast,
  useConfirmDialog,
} from '@fenix/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { discoverCards } from '../../platform/cards/discover';
import { serverAnswers } from '../../platform/server/config';
import { type AddedCard, addedCards, removedCards, withAddresses } from '../../platform/store/addedCards';
import { deviceStore } from '../../platform/store/appDeviceStore';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import {
  exportSnapshot,
  type ReadFailure,
  readSnapshot,
  restoreSnapshot,
  type SnapshotRememberedFolder,
  snapshotFileName,
} from '../../platform/store/snapshot';
import { galleryWords } from '../gallery/words';
import { CloudBackup } from './CloudBackup';
import { type BackupWordKey, backupWords } from './words';

export interface BackupSettingsProps {
  /** BCP-47 tag for the section's words and the Fenix parts' own words. */
  locale?: string;
  /** Defaults to the app's store. */
  store?: DeviceStore;
  /** Reloads the page after a restore, so every part reads what was put back. Defaults to the browser's reload. */
  reload?: () => void;
  /** Whether the Cloud backup part is drawn. Defaults to whether our server can answer; without one the file part stays alone. */
  showCloud?: boolean;
}

interface Preview {
  bytes: number;
  overLimit: boolean;
  remembered: SnapshotRememberedFolder[];
}

type Problem = ReadFailure | 'failed';

/** The most names of one kind the confirmation lists; the rest are counted. */
const LIST_LIMIT = 10;

/** Quiet time after the last change in the store before the file size is worked out again. */
const STORE_QUIET = 400;

/** How long a saved file's address stays valid after the click. */
const REVOKE_DELAY_MS = 60_000;

/** Saves the file the browser downloads: a link made in code and clicked once. */
function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers start the save after click() returns, so the address must outlive this tick.
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/**
 * The cards a restore adds, named before the visitor agrees. The names are the file's own, shown as plain text inside `bdi` so a
 * name cannot turn the line around. Cards carrying code from the file's maker come first, each on its own warning line.
 */
function AddedCards({
  cards,
  heading,
  w,
  g,
}: {
  cards: AddedCard[];
  /** The words above the plain names. */
  heading: string;
  w: ReturnType<typeof backupWords>;
  g: ReturnType<typeof galleryWords>;
}) {
  const withCode = cards.filter((card) => card.private);
  const plain = cards.filter((card) => !card.private);
  const more = (list: AddedCard[]) =>
    list.length > LIST_LIMIT && <Text tone="muted">{w('backup.confirm.cards.more', { count: String(list.length - LIST_LIMIT) })}</Text>;
  if (cards.length === 0) return null;
  return (
    <>
      {plain.length > 0 && <Text tone="muted">{heading}</Text>}
      {plain.slice(0, LIST_LIMIT).map((card) => (
        <Text key={card.id} weight="medium">
          <bdi>{card.name}</bdi>
        </Text>
      ))}
      {more(plain)}
      {withCode.length > 0 && (
        <Alert tone="warning">
          <AlertDescription className="flex flex-col gap-1">
            {withCode.slice(0, LIST_LIMIT).map((card) => (
              <div key={card.id} className="flex flex-col gap-0.5">
                <Text>
                  {`${w('backup.confirm.private')}: `}
                  <Text as="span" weight="medium">
                    <bdi>{card.name}</bdi>
                  </Text>
                </Text>
                {card.outside?.length === 0 && <Text size="sm">{g('store.contactsNone')}</Text>}
                {card.outside !== undefined && card.outside.length > 0 && (
                  <>
                    <Text size="sm">{g('store.contacts')}</Text>
                    {card.outside.map((address, index) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: a widget may declare one address twice, and the list never reorders
                      <Text key={`${address.address}|${index}`} size="sm">
                        <bdi dir="ltr">{address.address}</bdi>
                      </Text>
                    ))}
                  </>
                )}
              </div>
            ))}
            {more(withCode)}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}

/** The settings Sheet's backup section: save every setting to a file, and restore from one after a look at what will change. */
export function BackupSettings({
  locale,
  store,
  reload = () => window.location.reload(),
  showCloud = serverAnswers(),
}: BackupSettingsProps) {
  const w = backupWords(locale);
  const filesId = useId();
  const privateId = useId();
  const { dialog, confirm } = useConfirmDialog();
  const [includeFiles, setIncludeFiles] = useState(false);
  const [includePrivate, setIncludePrivate] = useState(false);
  const [preview, setPreview] = useState<Preview | undefined>();
  const [problem, setProblem] = useState<Problem | undefined>();
  const root = useRef<HTMLDivElement>(null);

  // The size the file would have, worked out again when a switch changes, the section comes into view or the store changes.
  useEffect(() => {
    const watched = store ?? deviceStore;
    let current = true;
    let latest = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stops: (() => void)[] = [];
    const read = () => {
      const mine = ++latest;
      exportSnapshot({ includeFiles, includePrivate }, { store }).then(
        (result) => {
          if (current && mine === latest)
            setPreview({ bytes: result.bytes, overLimit: result.overLimit, remembered: result.snapshot.rememberedFolders });
        },
        () => {
          if (current && mine === latest) setPreview(undefined);
        },
      );
    };
    // The keys are listed again after each change, so a key saved since is watched too. The quiet time keeps typing elsewhere to one read.
    const watch = () => {
      for (const stop of stops) stop();
      stops = watched.keys().map((key) => watched.subscribe(key, later));
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        read();
        watch();
      }, STORE_QUIET);
    };
    read();
    watch();
    const node = root.current;
    const watcher =
      node && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((seen) => {
            if (seen.some((one) => one.isIntersecting)) read();
          })
        : undefined;
    if (node) watcher?.observe(node);
    return () => {
      current = false;
      clearTimeout(timer);
      for (const stop of stops) stop();
      watcher?.disconnect();
    };
  }, [includeFiles, includePrivate, store]);

  async function save() {
    try {
      const { text } = await exportSnapshot({ includeFiles, includePrivate }, { store });
      download(text, snapshotFileName());
      toast(w('backup.exported'));
    } catch {
      toast(w('backup.export-failed'));
    }
  }

  /** Reads a settings file (from the device or a cloud copy), shows what would change, and restores after a yes. */
  async function restoreFrom(source: string | File) {
    setProblem(undefined);
    const read = await readSnapshot(source, { store });
    if (!read.ok) {
      setProblem(read.reason);
      return;
    }
    const language = locale?.startsWith('ar') ? 'ar' : 'en';
    const added = await withAddresses(addedCards(read.snapshot, discoverCards([language]), language, store ?? deviceStore), read.snapshot);
    const removed = removedCards(read.snapshot, discoverCards([language]), language, store ?? deviceStore).map((card) => ({
      ...card,
      private: false,
    }));
    const count = (change: string) => read.values.filter((item) => item.change === change).length;
    const confirmed = await confirm({
      title: w('backup.confirm.title'),
      type: 'warning',
      look: 'classic',
      locale,
      okText: w('backup.restore'),
      cancelText: w('backup.cancel'),
      body: (
        <div className="flex flex-col gap-2">
          <Text>{`${w('backup.confirm.added')}: ${count('added')}`}</Text>
          <Text>{`${w('backup.confirm.changed')}: ${count('changed')}`}</Text>
          <Text>{`${w('backup.confirm.same')}: ${count('same')}`}</Text>
          <AddedCards cards={added} heading={w('backup.confirm.cards')} w={w} g={galleryWords(language)} />
          <AddedCards cards={removed} heading={w('backup.confirm.removed')} w={w} g={galleryWords(language)} />
          {read.fileCount > 0 && <Text>{`${w('backup.confirm.files')}: ${read.fileCount}`}</Text>}
          {read.rememberedFolders.length > 0 && (
            <>
              <Text tone="muted">{w('backup.remembered')}</Text>
              {read.rememberedFolders.map((folder) => (
                <Text key={folder.id} weight="medium">
                  {folder.name}
                </Text>
              ))}
            </>
          )}
          <Text tone="muted">{w('backup.confirm.note')}</Text>
        </div>
      ),
    });
    if (!confirmed) return;
    try {
      await restoreSnapshot(read.snapshot, { store });
    } catch {
      setProblem('failed');
      return;
    }
    reload();
  }

  async function pick(files: File[]) {
    const file = files[0];
    if (file) await restoreFrom(file);
  }

  return (
    <div ref={root} className="flex flex-col gap-3">
      <Text tone="muted">{w('backup.intro')}</Text>
      <Field orientation="horizontal">
        <Switch id={filesId} checked={includeFiles} onCheckedChange={setIncludeFiles} />
        <Label htmlFor={filesId}>{w('backup.files')}</Label>
      </Field>
      <Field orientation="horizontal">
        <Switch id={privateId} checked={includePrivate} onCheckedChange={setIncludePrivate} />
        <Label htmlFor={privateId}>{w('backup.private')}</Label>
      </Field>
      {preview && (
        <>
          <Text tone="muted">
            {`${w('backup.size')}: `}
            <bdi className="tabular-nums">{formatFileSize(preview.bytes, locale)}</bdi>
          </Text>
          {preview.overLimit && (
            <Alert tone="warning">
              <AlertDescription>{w('backup.too-big')}</AlertDescription>
            </Alert>
          )}
          {preview.remembered.length > 0 && (
            <>
              <Text tone="muted">{w('backup.remembered')}</Text>
              {preview.remembered.map((folder) => (
                <Text key={folder.id} weight="medium">
                  {folder.name}
                </Text>
              ))}
            </>
          )}
        </>
      )}
      <Button variant="outline" className="self-start" onClick={save}>
        {w('backup.export')}
      </Button>
      <Text weight="medium">{w('backup.import')}</Text>
      <FileInput
        accept="application/json,.json"
        locale={locale}
        aria-label={w('backup.import')}
        clearAfterPick
        showNote={false}
        onFiles={pick}
      />
      {problem && (
        <Alert tone="error">
          <AlertDescription>{w(`backup.bad.${problem}` satisfies BackupWordKey)}</AlertDescription>
        </Alert>
      )}
      {showCloud && (
        <>
          <Separator />
          <CloudBackup
            locale={locale}
            store={store}
            includeFiles={includeFiles}
            includePrivate={includePrivate}
            onRestore={restoreFrom}
            onSave={download}
          />
        </>
      )}
      {dialog}
    </div>
  );
}
