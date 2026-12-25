// Reads the browser's bookmark tree into the shapes of contracts/extension.md. Pure: background.js gives it the tree.
(() => {
  const MAX_BOOKMARKS = 200;
  const isWebAddress = (url) => typeof url === 'string' && /^https?:\/\//i.test(url);

  /** Every folder of the tree (the invisible root excluded) as `{ id, title, path, count }`. */
  function folderList(roots) {
    const folders = [];
    const walk = (node, path) => {
      if (node.url !== undefined || !Array.isArray(node.children)) return;
      const here = node.title ? [...path, node.title] : path;
      if (node.title) {
        folders.push({
          id: node.id,
          title: node.title,
          path: here,
          count: node.children.filter((child) => isWebAddress(child.url)).length,
        });
      }
      for (const child of node.children) walk(child, here);
    };
    for (const root of roots) walk(root, []);
    return folders;
  }

  /** The web bookmarks directly in a folder's children, in their order, at most 200. */
  function bookmarksOf(children) {
    return children
      .filter((child) => isWebAddress(child.url))
      .slice(0, MAX_BOOKMARKS)
      .map((child) => ({ id: child.id, title: child.title || child.url, url: child.url }));
  }

  globalThis.fnxBookmarks = { folderList, bookmarksOf, MAX_BOOKMARKS };
})();
