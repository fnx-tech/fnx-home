import { Button, Heading, ScrambleText, Text } from '@fenix/ui';
import { X } from 'lucide-react';
import { OnBackdrop } from '../../platform/cards/useBackdrop';
import type { Language } from '../../platform/language/languages';
import { InviteButtons } from './InviteButtons';
import { OUTLINE } from './outline';
import { visitorWords } from './words';

interface InviteCardProps {
  language: Language;
  /** Hides the invitation for 30 days. */
  onClose: () => void;
}

/**
 * The invitation is the page's one large thing, written straight on the sky under the search: the ask as a headline that
 * scrambles into place once, on load (still under reduced motion), one line of why, and under it the two doors kept small.
 * The words sit in `OnBackdrop` with no plate, as a Transparent card's do; the headline carries the outline, the small line the halo.
 * The close button is filled and outside `OnBackdrop`: a ghost button's muted tone is faint on the sky. It takes the neutral tone, so it does not compete with the two doors.
 */
export function InviteCard({ language, onClose }: InviteCardProps) {
  const t = visitorWords(language);
  return (
    <section aria-labelledby="visitor-invite" className="relative flex w-full flex-col items-center gap-4 text-center">
      <div className="absolute end-0 top-0">
        <Button
          variant="solid"
          tone="neutral"
          size="md"
          shape="square"
          icon={X}
          aria-label={t('invite.close')}
          tooltip={t('invite.close')}
          onClick={onClose}
        />
      </div>
      <OnBackdrop plate={false}>
        <div className="flex w-full flex-col items-center gap-2 px-8">
          <div className={OUTLINE}>
            <ScrambleText as="div" trigger="mount">
              <Heading as="h2" id="visitor-invite" size="headline" align="center" tone="default">
                {t('invite.title')}
              </Heading>
            </ScrambleText>
          </div>
          <Text size="lg">{t('invite.lead')}</Text>
        </div>
      </OnBackdrop>
      <InviteButtons language={language} size="md" onSky />
    </section>
  );
}
