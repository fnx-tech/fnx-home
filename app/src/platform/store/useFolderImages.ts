import { useEffect, useState } from 'react';
import { type AccessResult, FOLDER_ACCESS_EVENT, FolderAccessError, listFolderImages, requestFolderAccess } from './folderArea';

export type FolderImagesState = 'none' | 'loading' | 'ready' | 'needs-permission' | 'missing' | 'failed';

export interface UseFolderImagesReturn {
  state: FolderImagesState;
  /** Object URLs of the pictures; revoked when the folder changes or the component unmounts. */
  urls: string[];
  /** Asks the browser for access again; call it from a click. Never rejects. The listing runs again by itself once access is granted. */
  allow: () => Promise<AccessResult>;
}

/** The pictures of a folder as object URLs, listed again on every mount so new pictures show up. */
export function useFolderImages(folderId: string | undefined): UseFolderImagesReturn {
  const [result, setResult] = useState<{ state: FolderImagesState; urls: string[] }>({ state: 'none', urls: [] });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` only re-runs the listing after the visitor allowed access.
  useEffect(() => {
    if (!folderId) {
      setResult({ state: 'none', urls: [] });
      return;
    }
    let cancelled = false;
    let made: string[] = [];
    setResult({ state: 'loading', urls: [] });
    listFolderImages(folderId).then(
      (urls) => {
        if (cancelled) {
          for (const url of urls) URL.revokeObjectURL(url);
          return;
        }
        made = urls;
        setResult({ state: 'ready', urls });
      },
      (error: unknown) => {
        if (cancelled) return;
        // Only a folder the browser says is gone is 'missing'; a database or read failure is 'failed'.
        const state = error instanceof FolderAccessError ? (error.reason === 'permission' ? 'needs-permission' : 'missing') : 'failed';
        setResult({ state, urls: [] });
      },
    );
    return () => {
      cancelled = true;
      for (const url of made) URL.revokeObjectURL(url);
    };
  }, [folderId, attempt]);

  useEffect(() => {
    const again = () => setAttempt((n) => n + 1);
    globalThis.addEventListener(FOLDER_ACCESS_EVENT, again);
    return () => globalThis.removeEventListener(FOLDER_ACCESS_EVENT, again);
  }, []);

  // `requestFolderAccess` fires FOLDER_ACCESS_EVENT when access is granted; the listener above lists again, once.
  const allow = async (): Promise<AccessResult> => (folderId ? requestFolderAccess(folderId) : 'failed');

  return { state: result.state, urls: result.urls, allow };
}
