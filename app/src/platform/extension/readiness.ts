import type { ExtensionBridge } from './bridge';

/** Where a bookmark strip stands: waiting, ready, or the one reason it cannot show the folder. */
export type BookmarkStatus = 'loading' | 'ready' | 'no-extension' | 'permission-needed' | 'not-found' | 'failed';

/** Asks the extension whether it is there and may read bookmarks. */
export async function readiness(bridge: ExtensionBridge): Promise<'ready' | 'no-extension' | 'permission-needed' | 'failed'> {
  const hello = await bridge.hello();
  if (!hello.ok) return hello.reason === 'no-extension' ? 'no-extension' : 'failed';
  const permission = await bridge.permission();
  if (!permission.ok) return 'failed';
  return permission.data === 'granted' ? 'ready' : 'permission-needed';
}
