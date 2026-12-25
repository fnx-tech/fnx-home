/**
 * The page's side of the extension contract (`contracts/extension.md`): messages to the extension's content script over
 * `window.postMessage`, each answered by id. With no extension installed nobody answers, and every call ends as `no-extension`.
 */

export const REQUEST_SOURCE = 'fnx-page';
export const ANSWER_SOURCE = 'fnx-extension';

/** How long the first call waits for the extension to answer before it counts as not installed (contract). */
export const HELLO_TIMEOUT_MS = 1_500;
/** Whether the extension marked this page; its content script does so before the page's own scripts run (contract). */
export const isMarkedByExtension = () => document.documentElement.hasAttribute('data-fnx-extension');
/** Later calls wait longer: reading a big bookmark tree takes a moment. */
export const CALL_TIMEOUT_MS = 5_000;

export interface BookmarkFolder {
  id: string;
  title: string;
  /** The titles from the top, ending with this folder's own. */
  path: string[];
  /** The bookmarks directly in the folder. */
  count: number;
}

export interface Bookmark {
  id: string;
  title: string;
  url: string;
}

export type ExtensionFailure = 'no-extension' | 'permission-needed' | 'not-found' | 'bad-request' | 'failed';

export type ExtensionResult<T> = { ok: true; data: T } | { ok: false; reason: ExtensionFailure };

export interface ExtensionInfo {
  extensionVersion: string;
  browser: 'chrome' | 'firefox';
}

export interface ExtensionBridge {
  /** Is the extension there? Waits 1.5 seconds for an answer. */
  hello: () => Promise<ExtensionResult<ExtensionInfo>>;
  /** Is the bookmarks permission granted? */
  permission: () => Promise<ExtensionResult<'granted' | 'not-granted'>>;
  /** Opens the extension's small window with the "Allow bookmarks" button; ask `permission` again when the visitor comes back. */
  requestPermission: () => Promise<ExtensionResult<true>>;
  folders: () => Promise<ExtensionResult<BookmarkFolder[]>>;
  /** The bookmarks directly in a folder. */
  list: (folderId: string) => Promise<ExtensionResult<{ folder: { id: string; title: string }; bookmarks: Bookmark[] }>>;
}

export interface BridgeOptions {
  /** Defaults to the page's window; tests pass a fake. */
  target?: Window;
  helloTimeoutMs?: number;
  callTimeoutMs?: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';

const isFolder = (x: unknown): x is BookmarkFolder =>
  isRecord(x) && isText(x.id) && isText(x.title) && Array.isArray(x.path) && x.path.every(isText) && typeof x.count === 'number';
const isBookmark = (x: unknown): x is Bookmark => isRecord(x) && isText(x.id) && isText(x.title) && isText(x.url);

const FAILURES: readonly ExtensionFailure[] = ['permission-needed', 'not-found', 'bad-request', 'failed'];

export function createExtensionBridge({
  target = window,
  helloTimeoutMs = HELLO_TIMEOUT_MS,
  callTimeoutMs = CALL_TIMEOUT_MS,
}: BridgeOptions = {}): ExtensionBridge {
  let counter = 0;

  /** Sends one request and waits for the answer with its id. Only the page's own window and origin are heard. */
  function ask(type: string, data: Record<string, unknown>, timeoutMs: number): Promise<ExtensionResult<Record<string, unknown>>> {
    counter += 1;
    const id = `${Date.now().toString(36)}-${counter}`;
    return new Promise((resolve) => {
      const finish = (result: ExtensionResult<Record<string, unknown>>) => {
        clearTimeout(timer);
        target.removeEventListener('message', listen);
        resolve(result);
      };
      const listen = (event: MessageEvent) => {
        if (event.source !== target || event.origin !== target.location.origin) return;
        const answer: unknown = event.data;
        if (!isRecord(answer) || answer.source !== ANSWER_SOURCE || answer.version !== 1 || answer.id !== id) return;
        if (answer.ok === true) {
          finish({ ok: true, data: answer });
        } else {
          const reason = FAILURES.find((code) => code === answer.error);
          finish({ ok: false, reason: reason ?? 'failed' });
        }
      };
      const timer = setTimeout(() => finish({ ok: false, reason: 'no-extension' }), timeoutMs);
      target.addEventListener('message', listen);
      target.postMessage({ source: REQUEST_SOURCE, version: 1, id, type, ...data }, target.location.origin);
    });
  }

  /** An answer whose data is not the contract's shape is a failure, never data. */
  function read<T>(
    result: ExtensionResult<Record<string, unknown>>,
    pick: (answer: Record<string, unknown>) => T | undefined,
  ): ExtensionResult<T> {
    if (!result.ok) return result;
    const picked = pick(result.data);
    return picked === undefined ? { ok: false, reason: 'failed' } : { ok: true, data: picked };
  }

  return {
    hello: async () =>
      read(await ask('hello', {}, helloTimeoutMs), (a) =>
        isText(a.extensionVersion) && (a.browser === 'chrome' || a.browser === 'firefox')
          ? { extensionVersion: a.extensionVersion, browser: a.browser }
          : undefined,
      ),
    permission: async () =>
      read(await ask('bookmarks.status', {}, callTimeoutMs), (a) =>
        a.permission === 'granted' || a.permission === 'not-granted' ? a.permission : undefined,
      ),
    requestPermission: async () =>
      read(await ask('bookmarks.request-permission', {}, callTimeoutMs), (a) => (a.requested === true ? true : undefined)),
    folders: async () =>
      read(await ask('bookmarks.folders', {}, callTimeoutMs), (a) =>
        Array.isArray(a.folders) && a.folders.every(isFolder) ? a.folders : undefined,
      ),
    list: async (folderId) =>
      read(await ask('bookmarks.list', { folderId }, callTimeoutMs), (a) => {
        const folder = a.folder;
        if (!isRecord(folder) || !isText(folder.id) || !isText(folder.title)) return undefined;
        if (!Array.isArray(a.bookmarks) || !a.bookmarks.every(isBookmark)) return undefined;
        return { folder: { id: folder.id, title: folder.title }, bookmarks: a.bookmarks };
      }),
  };
}

/** The app's bridge, on the page's window. */
export const extensionBridge: ExtensionBridge = createExtensionBridge();
