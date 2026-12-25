// Answers the content script. The only part of the extension that reaches the bookmarks, and only after the visitor allowed them.
if (typeof importScripts === 'function') importScripts('bookmarks.js');

(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  // Not `typeof browser`: Chromium browsers define it too.
  const BROWSER = api.runtime.getURL('').startsWith('moz-extension://') ? 'firefox' : 'chrome';
  const { folderList, bookmarksOf } = globalThis.fnxBookmarks;

  const granted = async () => api.permissions.contains({ permissions: ['bookmarks'] });

  async function answer(request) {
    switch (request.type) {
      case 'hello':
        return { extensionVersion: api.runtime.getManifest().version, browser: BROWSER };
      case 'bookmarks.status':
        return { permission: (await granted()) ? 'granted' : 'not-granted' };
      case 'bookmarks.request-permission':
        await api.windows.create({ url: api.runtime.getURL('allow.html'), type: 'popup', width: 440, height: 300 });
        return { requested: true };
      case 'bookmarks.folders':
        if (!(await granted())) return { error: 'permission-needed' };
        return { folders: folderList(await api.bookmarks.getTree()) };
      case 'bookmarks.list': {
        if (!(await granted())) return { error: 'permission-needed' };
        const found = await api.bookmarks.get(request.folderId).catch(() => []);
        const folder = found[0];
        if (!folder || folder.url !== undefined) return { error: 'not-found' };
        const children = await api.bookmarks.getChildren(request.folderId);
        return { folder: { id: folder.id, title: folder.title }, bookmarks: bookmarksOf(children) };
      }
      default:
        return { error: 'bad-request' };
    }
  }

  // Returning true keeps the reply channel open for the promise below.
  api.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // only our own content script asks; nothing else is answered
    if (sender.id !== api.runtime.id || request?.fnx !== 1) return false;
    answer(request).then(sendResponse, () => sendResponse({ error: 'failed' }));
    return true;
  });
})();
