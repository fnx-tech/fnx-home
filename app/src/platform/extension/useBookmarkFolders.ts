import { useEffect, useState } from 'react';
import { type BookmarkFolder, type ExtensionBridge, extensionBridge } from './bridge';
import { readiness } from './readiness';
import { useReturnCount } from './useReturnCount';

export interface BookmarkFoldersState {
  status: 'loading' | 'ready' | 'no-extension' | 'permission-needed' | 'failed';
  folders: BookmarkFolder[];
  allow: () => void;
}

/** The folders the visitor can pick from, read when `enabled` and again whenever they come back to the page. */
export function useBookmarkFolders(enabled: boolean, bridge: ExtensionBridge = extensionBridge): BookmarkFoldersState {
  const [read, setRead] = useState<Pick<BookmarkFoldersState, 'status' | 'folders'>>({ status: 'loading', folders: [] });
  const returned = useReturnCount();

  // biome-ignore lint/correctness/useExhaustiveDependencies: `returned` is the trigger, not a value the effect reads
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    (async () => {
      const state = await readiness(bridge);
      if (state !== 'ready') {
        if (current) setRead({ status: state, folders: [] });
        return;
      }
      const result = await bridge.folders();
      if (!current) return;
      if (result.ok) setRead({ status: 'ready', folders: result.data });
      else setRead({ status: result.reason === 'permission-needed' ? 'permission-needed' : 'failed', folders: [] });
    })();
    return () => {
      current = false;
    };
  }, [enabled, bridge, returned]);

  return {
    ...read,
    allow: () => {
      void bridge.requestPermission();
    },
  };
}
