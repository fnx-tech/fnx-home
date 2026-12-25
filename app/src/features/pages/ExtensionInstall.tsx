import type { StoreKind } from '../set-home/storeLinks';
import { EXTENSION_GUIDE, type ExtensionBrowser } from './browsers';
import { StepList } from './StepList';
import { StoreButton } from './StoreButton';
import type { PagesT } from './words';

interface ExtensionInstallProps {
  browser: ExtensionBrowser;
  t: PagesT;
  links?: Readonly<Partial<Record<StoreKind, string>>>;
}

/** How to install the extension in one browser: the store button, then the steps that follow it. */
export function ExtensionInstall({ browser, t, links }: ExtensionInstallProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <StoreButton browser={browser} t={t} links={links} />
      <StepList steps={EXTENSION_GUIDE[browser].steps} t={t} />
    </div>
  );
}
