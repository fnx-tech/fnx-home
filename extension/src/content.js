// Runs on https://fnx.tools/* only. Listens for the page's messages (contracts/extension.md) and passes them to the background
// script, which is the only part that can reach the bookmarks.
(() => {
  // The page reads this mark before it draws, so it knows at once that the extension is there (contracts/extension.md).
  document.documentElement.setAttribute('data-fnx-extension', '');
  const api = globalThis.browser ?? globalThis.chrome;
  const { createBridge } = globalThis.fnxBridge;
  const handle = createBridge({
    windowRef: window,
    ask: (request) => api.runtime.sendMessage({ fnx: 1, ...request }),
    reply: (message, origin) => window.postMessage(message, origin),
  });
  window.addEventListener('message', handle);
})();
