import '@fenix/ui/look/brand-fenix';
import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { type ReactNode, Suspense, useState } from 'react';
import { StartPage } from '../features/visitor/StartPage';
import { useStyleChoice } from '../looks/style/useStyleChoice';
import { LoadBoundary, lazyScreen } from '../platform/cards/LoadBoundary';
import { useLanguage } from '../platform/language/useLanguage';

// The pages are opened by a plain link (a full page load), so a visitor of the homepage never downloads them.
const AboutPage = lazyScreen(() => import('../features/about/AboutPage').then((m) => m.AboutPage));
const ExtensionPage = lazyScreen(() => import('../features/pages/ExtensionPage').then((m) => m.ExtensionPage));
const MakeHomePage = lazyScreen(() => import('../features/pages/MakeHomePage').then((m) => m.MakeHomePage));

/** A lazy page whose file fails to load shows the message with Retry; the start page holds its own failures. */
function RetryPage({ children }: { children: ReactNode }) {
  const { language } = useLanguage();
  return (
    <LoadBoundary language={language}>
      <Suspense fallback={null}>{children}</Suspense>
    </LoadBoundary>
  );
}

/** Which page the address names; the app has no router, so every other path is the start page (the visitor page or the home). */
function pageOf(pathname: string): ReactNode {
  switch (pathname.replace(/\/$/, '')) {
    case '/extension':
      return (
        <RetryPage>
          <ExtensionPage />
        </RetryPage>
      );
    case '/make-home':
      return (
        <RetryPage>
          <MakeHomePage />
        </RetryPage>
      );
    case '/about':
      return (
        <RetryPage>
          <AboutPage />
        </RetryPage>
      );
    default:
      return <StartPage />;
  }
}

/** The providers around the one page; `children` replaces the page (tests), and `pathname` stands in for the address (tests). */
export function App({ children, pathname }: { children?: ReactNode; pathname?: string }) {
  // The picked style (soft by default); its CSS is loaded on demand, and the previous style stays until it is in.
  const { style } = useStyleChoice();
  const { language } = useLanguage();
  // The address is read once: every link between pages is a plain link that loads the page afresh.
  const [page] = useState(() => pageOf(pathname ?? window.location.pathname));
  return (
    <FenixAppProvider brand="fenix" style={style}>
      <DeviceCapabilitiesProvider>
        <TooltipProvider delayDuration={200}>
          <LoadBoundary language={language} reload>
            <Suspense fallback={null}>{children ?? page}</Suspense>
          </LoadBoundary>
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>
  );
}
