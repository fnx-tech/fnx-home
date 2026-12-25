import type { Bookmark } from '../../platform/extension/bridge';
import type { FavoriteSite } from './options';
import { defaultIcon } from './siteInfo';

/** The strip's sites for the bookmarks of a folder: read-only, named by the bookmark's title, with each site's own /favicon.ico. */
export function sitesFromBookmarks(bookmarks: readonly Bookmark[]): FavoriteSite[] {
  return bookmarks.map((bookmark) => ({
    id: `bookmark-${bookmark.id}`,
    address: bookmark.url,
    name: bookmark.title,
    nameSet: true,
    icon: defaultIcon(bookmark.url),
  }));
}
