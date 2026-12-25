import {
  Field,
  FieldDescription,
  FieldLabel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Text,
  ToggleGroup,
  ToggleGroupItem,
} from '@fenix/ui';
import { useState } from 'react';
import type { ExtensionBridge } from '../../platform/extension/bridge';
import { useBookmarkFolders } from '../../platform/extension/useBookmarkFolders';
import { BookmarkNotice } from './BookmarkNotice';
import type { BookmarkSource } from './options';

export interface SourcePickerProps {
  value: BookmarkSource | undefined;
  onChange: (source: BookmarkSource | undefined) => void;
  t: (key: string) => string;
  /** Defaults to the app's bridge; tests pass a fake. */
  bridge?: ExtensionBridge;
}

/**
 * Where an unlocked strip takes its sites from: by hand, or from a bookmark folder (read-only, through the extension). Picking
 * "A bookmark folder" changes nothing until a folder is picked; going back to "by hand" keeps the sites added by hand.
 */
export function SourcePicker({ value, onChange, t, bridge }: SourcePickerProps) {
  const [mode, setMode] = useState<'hand' | 'bookmarks'>(value ? 'bookmarks' : 'hand');
  const folders = useBookmarkFolders(mode === 'bookmarks', bridge);

  return (
    <>
      <Field>
        <FieldLabel>{t('card.favorites.options.source')}</FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          className="flex-wrap justify-start"
          value={mode}
          onValueChange={(next) => {
            if (next === 'hand') {
              setMode('hand');
              onChange(undefined);
            } else if (next === 'bookmarks') {
              setMode('bookmarks');
            }
          }}
          aria-label={t('card.favorites.options.source')}
        >
          <ToggleGroupItem value="hand">{t('card.favorites.options.source.hand')}</ToggleGroupItem>
          <ToggleGroupItem value="bookmarks">{t('card.favorites.options.source.bookmarks')}</ToggleGroupItem>
        </ToggleGroup>
      </Field>
      {mode === 'bookmarks' &&
        (folders.status === 'loading' ? (
          <Skeleton className="h-9 w-full" aria-label={t('card.favorites.options.bookmarks.loading')} />
        ) : folders.status === 'ready' ? (
          <Field>
            <FieldLabel>{t('card.favorites.options.bookmarks.folder')}</FieldLabel>
            <Select
              value={value?.folderId ?? ''}
              onValueChange={(folderId) => {
                const folder = folders.folders.find((candidate) => candidate.id === folderId);
                if (folder) onChange({ kind: 'bookmarks', folderId: folder.id, folderName: folder.title });
              }}
            >
              <SelectTrigger aria-label={t('card.favorites.options.bookmarks.folder')}>
                <SelectValue placeholder={t('card.favorites.options.bookmarks.pick')}>{value?.folderName || undefined}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {folders.folders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    <bdi>{folder.path.join(' / ')}</bdi>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>{t('card.favorites.options.bookmarks.readonly')}</FieldDescription>
          </Field>
        ) : (
          <BookmarkNotice state={folders.status} t={t} onAllow={folders.allow} />
        ))}
      {mode === 'bookmarks' && folders.status !== 'ready' && folders.status !== 'loading' && value && (
        <Text tone="muted" size="sm">
          {value.folderName}
        </Text>
      )}
    </>
  );
}
