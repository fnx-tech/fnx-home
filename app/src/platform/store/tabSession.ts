/** The browser's per-tab storage: it survives a reload of the tab and is gone when the tab closes. Throws when storage is blocked. */
export const tabSession = (): Pick<Storage, 'getItem' | 'setItem'> => window.sessionStorage;
