import { useEffect, useState } from 'react';
import { getFileBlob } from '../../platform/store/fileArea';
import { ensureKept, forgetFile, type KeeperDeps, readKeptFile } from '../../platform/widgets/fileKeeper';
import { matchesFingerprint } from '../../platform/widgets/fingerprint';
import { buildFrameDocument, makeNonce } from '../../platform/widgets/frameDocument';
import { readEmbeddedInfo } from '../../platform/widgets/privateWidget';
import rules from '../../platform/widgets/rules.json';
import type { StoreWidgetOptions, WidgetOrigin } from './options';

/**
 * Where the frame's page is: still being made, ready, missing from this device (a private widget whose file is gone),
 * needing a connection to be downloaded again, or failed (download, fingerprint, storage or an unreadable file).
 */
export type KeptCode =
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'offline' }
  | { state: 'failed' }
  | { state: 'ready'; page: string };

interface Source {
  from: WidgetOrigin;
  id: string;
  version: string;
  file: string;
  sha256: string;
  fileId: string;
}

/** The file's text when its bytes have the fingerprint, else undefined. */
async function verifiedText(blob: Blob, sha256: string): Promise<string | undefined> {
  const bytes = await blob.arrayBuffer();
  return (await matchesFingerprint(bytes, sha256)) ? new TextDecoder().decode(bytes) : undefined;
}

/** Where the shared React file is kept: a record no widget id can collide with, since a widget version always has three numbers. */
const SHARED_REACT = { id: 'shared-react', version: '19.3' };

/** The shared React file's text, kept like a widget file so it works offline; 'offline' and 'failed' as for a widget's own file. */
export async function readSharedReact(deps: KeeperDeps = {}): Promise<string | 'offline' | 'failed'> {
  const { sha256, name } = rules.sharedReact;
  const found = await readKeptFile(SHARED_REACT.id, SHARED_REACT.version, deps);
  if (found) {
    const text = await verifiedText(found, sha256);
    if (text !== undefined) return text;
    await forgetFile(SHARED_REACT.id, SHARED_REACT.version, deps);
  }
  const kept = await ensureKept({ ...SHARED_REACT, file: name, sha256 }, deps);
  if (!kept.ok) return kept.reason === 'offline' ? 'offline' : 'failed';
  const blob = await readKeptFile(SHARED_REACT.id, SHARED_REACT.version, deps);
  return blob ? ((await verifiedText(blob, sha256)) ?? 'failed') : 'failed';
}

async function readCode({ from, id, version, file, sha256, fileId }: Source): Promise<string | 'missing' | 'offline' | 'failed'> {
  if (from === 'store') {
    if (!file || !sha256) return 'missing';
    const found = await readKeptFile(id, version);
    if (found) {
      const text = await verifiedText(found, sha256);
      if (text !== undefined) return text;
      // a file that no longer matches its fingerprint is never run; it is dropped and downloaded again
      await forgetFile(id, version);
    }
    const kept = await ensureKept({ id, version, file, sha256 });
    if (!kept.ok) return kept.reason === 'offline' ? 'offline' : 'failed';
    const blob = await readKeptFile(id, version);
    return blob ? ((await verifiedText(blob, sha256)) ?? 'failed') : 'failed';
  }
  const blob = fileId ? await getFileBlob(fileId).catch(() => undefined) : undefined;
  return blob ? blob.text() : 'missing';
}

/**
 * The page for the widget's frame, built from the kept file; a store file is downloaded again, checked, when the device no longer
 * has it. `attempt` makes a new read. Only the fields that name the file count: a saved setting never rebuilds the page, which
 * would reload the frame.
 */
export function useKeptCode(options: StoreWidgetOptions, attempt: number): KeptCode {
  const { from, id, version, file, sha256, fileId } = options;
  const outside = JSON.stringify(options.info?.outside ?? []);
  const key = [from, id, version, file, sha256, fileId, outside, attempt].join('|');
  const [done, setDone] = useState<{ key: string; result: KeptCode } | undefined>(undefined);

  useEffect(() => {
    let current = true;
    readCode({ from, id, version, file, sha256, fileId })
      .then(async (found): Promise<KeptCode> => {
        if (found === 'missing' || found === 'offline' || found === 'failed') return { state: found };
        let react: string | undefined;
        if (readEmbeddedInfo(found)?.react === true) {
          const shared = await readSharedReact();
          if (shared === 'offline' || shared === 'failed') return { state: shared };
          react = shared;
        }
        return { state: 'ready', page: buildFrameDocument({ code: found, outside: JSON.parse(outside), nonce: makeNonce(), react }) };
      })
      .catch((): KeptCode => ({ state: 'failed' }))
      .then((result) => {
        if (current) setDone({ key, result });
      });
    return () => {
      current = false;
    };
  }, [key, from, id, version, file, sha256, fileId, outside]);

  return done?.key === key ? done.result : { state: 'loading' };
}
