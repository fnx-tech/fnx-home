import { Button, Copyrights, Text } from '@fenix/ui';
import { videoCreditPage } from '../../looks/background/engines/video/motionbgs';
import { useBackground } from '../../looks/background/useBackground';
import { PLATE } from '../../platform/cards/useBackdrop';
import type { Language } from '../../platform/language/languages';
import { aboutWords } from '../about/words';

/** The words this strip needs from the app's words files. */
export type FooterKey = 'footer.tagline' | 'footer.videocredit';

/** The credited site's name: the host of its page, without "www.". */
function hostOf(page: string): string {
  return new URL(page).hostname.replace(/^www\./, '');
}

/** The Fenix Technology website (decided: https://fnx.codes). */
export const COMPANY_URL = 'https://fnx.codes';

type FooterStripProps = {
  t: (key: FooterKey) => string;
  language: Language;
  /** The Fenix Technology website; no link is drawn when it is missing. Fenix Copyrights opens it in a new tab with rel="noopener noreferrer". */
  companyUrl?: string;
};

/** The thin strip at the bottom of the page: the copyright with the link to the About page, and the line "We care, so you can create". */
export function FooterStrip({ t, language, companyUrl }: FooterStripProps) {
  const background = useBackground();
  const creditPage = videoCreditPage(background.engineId, background.settingsOf<{ current?: string }>(background.engineId));
  // general parts only (Copyrights, Text); AppShellFooter belongs to Fenix's app shell. The row wears the same plate as the header's, so its muted text stays readable over any background picture.
  return (
    <footer className={`${PLATE} flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2`}>
      <div className="flex flex-wrap items-center gap-x-4">
        <Copyrights year={2026} locale={language} companyUrl={companyUrl} />
        <Button asChild variant="link" size="xs">
          <a href="/about">{aboutWords(language)('about.open')}</a>
        </Button>
      </div>
      {creditPage && (
        <Text size="xs" tone="muted">
          {t('footer.videocredit')}{' '}
          <a href={creditPage} target="_blank" rel="noopener" className="underline">
            {hostOf(creditPage)}
          </a>
        </Text>
      )}
      <Text size="xs" tone="muted">
        {t('footer.tagline')}
      </Text>
    </footer>
  );
}
