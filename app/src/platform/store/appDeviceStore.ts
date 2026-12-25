import { createBrowserBackend } from './createBrowserBackend';
import { createDeviceStore } from './createDeviceStore';

/** The app's store, on the browser's storage. Tests pass their own store built on `createMemoryBackend`. */
export const deviceStore = createDeviceStore(createBrowserBackend());
