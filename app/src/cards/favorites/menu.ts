import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';
import { type FavoritesOptions, readOptions } from './options';
import { safeHref } from './siteInfo';

/**
 * The strip's rows when the right click was on a site: Edit site… (the options sheet lists every site) and Remove from strip.
 * Open in new tab and Copy link are the page's link rows. A locked built-in strip and a bookmark-folder strip can't change here, so they add nothing.
 */
export function favoritesMenu(box: CardMenuBox<FavoritesOptions>, tools: CardMenuTools<FavoritesOptions>): CardMenuItem[] {
  const { href } = tools.target;
  const options = readOptions(box.options);
  // a strip that shows a bookmark folder is read-only: its sites are edited in the browser
  const site =
    href === undefined || tools.locked || options.source
      ? undefined
      : options.sites.find((candidate) => safeHref(candidate.address) === href);
  if (!site) return [];
  const { openOptions } = tools;
  return [
    ...(openOptions
      ? [{ type: 'item' as const, id: 'edit-site', label: box.t('card.favorites.menu.edit-site'), onSelect: openOptions }]
      : []),
    {
      type: 'item',
      id: 'remove-site',
      label: box.t('card.favorites.menu.remove-site'),
      onSelect: () =>
        tools.setOptions({
          ...options,
          sites: options.sites.filter((candidate) => candidate.id !== site.id),
          order: options.order.filter((id) => id !== site.id),
        }),
    },
  ];
}
