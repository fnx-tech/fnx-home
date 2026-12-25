// The extension's message handler (contracts/extension.md). A classic script: the manifest loads it before content.js, and the
// tests load it on its own. It touches neither the page nor the browser; content.js hands it both.
(() => {
  const PAGE_ORIGINS = ['https://fnx.tools'];
  const FOLDER_ID = /^[A-Za-z0-9_-]{1,64}$/;
  const TYPES = ['hello', 'bookmarks.status', 'bookmarks.request-permission', 'bookmarks.folders', 'bookmarks.list'];

  /**
   * Builds the handler. `ask(request)` talks to the background script and gives its answer data, or `{ error }`.
   * `reply(message, origin)` posts an answer to the page. `windowRef` is the page's window.
   */
  function createBridge({ windowRef, ask, reply, origins = PAGE_ORIGINS }) {
    return async function handle(event) {
      const data = event.data;
      // anything not from this page's own window, from another origin, or not shaped like a request is ignored without an answer
      if (event.source !== windowRef || !origins.includes(event.origin)) return;
      if (typeof data !== 'object' || data === null) return;
      if (data.source !== 'fnx-page' || data.version !== 1 || typeof data.id !== 'string' || data.id.length > 100) return;

      const base = { source: 'fnx-extension', version: 1, id: data.id, type: data.type };
      if (!TYPES.includes(data.type)) {
        reply({ ...base, ok: false, error: 'bad-request' }, event.origin);
        return;
      }
      if (data.type === 'bookmarks.list' && !(typeof data.folderId === 'string' && FOLDER_ID.test(data.folderId))) {
        reply({ ...base, ok: false, error: 'bad-request' }, event.origin);
        return;
      }
      let answer;
      try {
        answer = await ask(data.type === 'bookmarks.list' ? { type: data.type, folderId: data.folderId } : { type: data.type });
      } catch {
        answer = { error: 'failed' };
      }
      if (answer && typeof answer === 'object' && typeof answer.error === 'string') {
        reply({ ...base, ok: false, error: answer.error }, event.origin);
      } else {
        reply({ ...base, ok: true, ...(answer && typeof answer === 'object' ? answer : {}) }, event.origin);
      }
    };
  }

  globalThis.fnxBridge = { createBridge, PAGE_ORIGINS, FOLDER_ID };
})();
