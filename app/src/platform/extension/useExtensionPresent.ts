import { useEffect, useState } from 'react';
import { type ExtensionBridge, extensionBridge } from './bridge';

/** Whether the extension is installed: undefined while the bridge is still asking (up to 1.5 seconds when it is not). */
export function useExtensionPresent(bridge: ExtensionBridge = extensionBridge): boolean | undefined {
  const [present, setPresent] = useState<boolean>();
  useEffect(() => {
    let live = true;
    void bridge.hello().then((answer) => {
      if (live) setPresent(answer.ok);
    });
    return () => {
      live = false;
    };
  }, [bridge]);
  return present;
}
