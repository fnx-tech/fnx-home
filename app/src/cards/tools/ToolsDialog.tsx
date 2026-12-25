import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@fenix/ui';
import { directionOf, type Language } from '../../platform/language/languages';
import type { Tool } from '../../platform/tools/tools';
import { countPhrase } from './count';
import { type Filter, ToolsBrowser } from './ToolsBrowser';

export { ALL, type Filter, filterTools } from './ToolsBrowser';

interface ToolsDialogProps {
  /** The category it opens on; null keeps it closed. */
  open: Filter | null;
  onClose: () => void;
  tools: readonly Tool[];
  language: Language;
  t: (key: string) => string;
  /** The visitor's starred tools; they come first in their category. */
  starred?: readonly string[];
}

/** Every tool, searchable and filtered by category; each row is the tool's link. The browser is keyed by `open`, so each opening starts clean. */
export function ToolsDialog({ open, onClose, tools, language, t, starred = [] }: ToolsDialogProps) {
  return (
    <Dialog open={open !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="lg" locale={language} dir={directionOf(language)} closeLabel={t('card.tools.close')}>
        {open !== null && (
          <ToolsBrowser
            key={open}
            start={open}
            from="tools-dialog"
            tools={tools}
            language={language}
            t={t}
            starred={starred}
            className="contents"
            heading={
              <>
                <DialogTitle>{t('card.tools.label')}</DialogTitle>
                <DialogDescription>{countPhrase('card.tools.count', tools.length, language, t)}</DialogDescription>
              </>
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
