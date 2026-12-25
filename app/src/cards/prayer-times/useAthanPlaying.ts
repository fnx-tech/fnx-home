import { useSyncExternalStore } from 'react';
import { isAthanPlaying, subscribeAthan } from './athan';

/** True while the athan plays. */
export function useAthanPlaying(): boolean {
  return useSyncExternalStore(subscribeAthan, isAthanPlaying, () => false);
}
