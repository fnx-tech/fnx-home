import { useEffect, useState } from 'react';
import { getFileUrl } from '../../platform/store/fileArea';
import type { PictureSource } from './backgroundChoice';

/**
 * What a page can put in `src`: the web address itself, or an object URL for a stored file (revoked when no longer needed).
 * Undefined while loading, or when the file is gone.
 */
export function useSourceUrl(source: PictureSource | undefined): string | undefined {
  const file = source && 'file' in source ? source.file : undefined;
  const [loaded, setLoaded] = useState<{ file: string; url: string }>();

  useEffect(() => {
    if (file === undefined) return;
    let cancelled = false;
    let created: string | undefined;
    getFileUrl(file)
      .then((url) => {
        if (url === undefined) return;
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        created = url;
        setLoaded({ file, url });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [file]);

  if (source && 'url' in source) return source.url;
  return loaded && loaded.file === file ? loaded.url : undefined;
}
