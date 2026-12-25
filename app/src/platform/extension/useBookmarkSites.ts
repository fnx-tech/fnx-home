import { useEffect, useState } from 'react';
import { type Bookmark, type ExtensionBridge, extensionBridge } from './bridge';
import { type BookmarkStatus, readiness } from './readiness';
import { useReturnCount } from './useReturnCount';

export interface BookmarkSitesState {
  status: BookmarkStatus;
  bookmarks: Bookmark[];
  /** The folder's current name, once read. */
  folderTitle?: string;
  /** Opens the extension's "Allow bookmarks" window. */
  allow: () => void;
}

interface Read {
  folderId: string;
  status: BookmarkStatus;
  bookmarks: Bookmark[];
  folderTitle?: string;
}

/**
 * The bookmarks of one folder, read through the extension when the strip opens and again whenever the visitor comes back to
 * the page. Read only. With no `folderId` (a strip that takes its sites by hand) nothing is asked.
 */
export function useBookmarkSites(folderId: string | undefined, bridge: ExtensionBridge = extensionBridge): BookmarkSitesState {
  const [read, setRead] = useState<Read | undefined>();
  const returned = useReturnCount();

  // `returned` makes the list be read again after a return; a failed read keeps nothing from the one before
  // biome-ignore lint/correctness/useExhaustiveDependencies: `returned` is the trigger, not a value the effect reads
  useEffect(() => {
    if (folderId === undefined) return;
    let current = true;
    (async () => {
      const state = await readiness(bridge);
      if (state !== 'ready') {
        if (current) setRead({ folderId, status: state, bookmarks: [] });
        return;
      }
      const result = await bridge.list(folderId);
      if (!current) return;
      if (result.ok) setRead({ folderId, status: 'ready', bookmarks: result.data.bookmarks, folderTitle: result.data.folder.title });
      else
        setRead({
          folderId,
          status: result.reason === 'not-found' ? 'not-found' : result.reason === 'permission-needed' ? 'permission-needed' : 'failed',
          bookmarks: [],
        });
    })();
    return () => {
      current = false;
    };
  }, [folderId, bridge, returned]);

  const here = read && read.folderId === folderId ? read : undefined;
  return {
    status: here?.status ?? 'loading',
    bookmarks: here?.bookmarks ?? [],
    folderTitle: here?.folderTitle,
    allow: () => {
      void bridge.requestPermission();
    },
  };
}
