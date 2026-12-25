import { type BrowserType, Button } from '@fenix/ui';
import { House, Puzzle } from 'lucide-react';
import type { Language } from '../../platform/language/languages';
import { readVisitorBrowser } from '../pages/browsers';
import { pagesWords } from '../pages/words';
import { availableStoreLinks, STORE_LINKS, type StoreKind } from '../set-home/storeLinks';

interface InviteButtonsProps {
  language: Language;
  /** Each button takes the whole width, one under the other; without it they do so only on a phone. */
  stacked?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /**
   * The row sits straight on the page background, centred: two small filled buttons side by side, wrapping only when the
   * screen is too narrow for both. Both stay outside OnBackdrop: a filled button is readable on any sky in either mode, which an outline button drawn in OnBackdrop's tokens was not.
   */
  onSky?: boolean;
  /** Defaults to `STORE_LINKS`; tests pass links. */
  links?: Readonly<Partial<Record<StoreKind, string>>>;
  /** The visitor's browser kind; defaults to the one Fenix detects. Tests pass it. */
  browser?: BrowserType;
}

/**
 * The two ways to a page of one's own, each leading to its approved page; their words are those pages' own. While no store
 * link exists for the visitor's browser the homepage comes first, in the main style; once one does, the extension is first.
 */
export function InviteButtons({ language, stacked = false, size = 'md', onSky = false, links = STORE_LINKS, browser }: InviteButtonsProps) {
  const t = pagesWords(language);
  const kind = readVisitorBrowser(browser).extension;
  const extensionFirst = kind !== null && availableStoreLinks(links).some((link) => link.kind === kind);
  const wide = stacked ? 'w-full' : 'max-sm:w-full';
  // A Button with asChild draws no `icon`, so the icon sits inside the link.
  const button = (href: string, Icon: typeof Puzzle, label: string, main: boolean) => {
    return (
      <Button
        asChild
        variant={main || onSky ? 'solid' : 'outline'}
        tone={main ? 'primary' : onSky ? 'secondary' : undefined}
        size={size}
        className={onSky ? '' : wide}
      >
        <a href={href}>
          <Icon aria-hidden />
          {label}
        </a>
      </Button>
    );
  };
  const extension = button('/extension', Puzzle, t('pages.ext.title'), extensionFirst);
  const home = button('/make-home', House, t('pages.ext.none.go'), !extensionFirst);
  const pair = extensionFirst ? (
    <>
      {extension}
      {home}
    </>
  ) : (
    <>
      {home}
      {extension}
    </>
  );
  if (onSky) return <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">{pair}</div>;
  return <div className={stacked ? 'flex flex-col gap-2' : 'flex flex-wrap gap-3 max-sm:w-full max-sm:flex-col'}>{pair}</div>;
}
