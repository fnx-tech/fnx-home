import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@fenix/ui';
import type { Language } from '../../platform/language/languages';
import type { BrowserFacts } from '../welcome/browserFacts';
import { FinishChoices } from '../welcome/FinishChoices';
import { welcomeWords } from '../welcome/words';
import { setHomeWords } from './words';

export interface HomeOfferDialogProps {
  language: Language;
  browser: BrowserFacts;
  answers: { done: () => void; notNow: () => void };
}

/** The offer: the two ways to open fnx.tools every time, each a link to its page. Closing it any other way than "Done" is "Not now". */
export function HomeOfferDialog({ language, browser, answers }: HomeOfferDialogProps) {
  const w = setHomeWords(language);
  const t = welcomeWords(language);
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) answers.notNow();
      }}
    >
      <DialogContent size="md" locale={language} closeLabel={w('sethome.close')}>
        <DialogHeader>
          <DialogTitle>{t('welcome.finish.title')}</DialogTitle>
          <DialogDescription>{t(browser.hasExtension ? 'welcome.finish.lead' : 'welcome.finish.lead.one')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FinishChoices browser={browser} t={t} />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => answers.notNow()}>
            {w('sethome.later')}
          </Button>
          <Button onClick={() => answers.done()}>{w('sethome.done')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
