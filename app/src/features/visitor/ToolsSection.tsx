import { Card } from '@fenix/ui';
import { ALL, ToolsBrowser } from '../../cards/tools/ToolsBrowser';
import { wordOf } from '../../platform/cards/entries';
import type { Language } from '../../platform/language/languages';
import { listTools } from '../../platform/tools/tools';
import { entryOf } from './entries';

/**
 * Every tool, open on the page: the tools dialog's own browser (search, categories, rows) in a card with no heading, so its
 * height goes to the rows; the search field says what the card holds, and the card is named for screen readers.
 * From the md screen up the card takes the height the page leaves it, never under 20rem (below that the page scrolls), and the
 * browser fills it with only its list scrolling. Under md it takes its whole height, so the page scrolls once, not twice.
 */
export function ToolsSection({ language }: { language: Language }) {
  const tools = listTools();
  const t = wordOf(entryOf('tools', language), language);
  return (
    <Card role="region" aria-label={t('card.tools.label')} padding="none" className="flex w-full flex-col md:h-80 md:flex-auto">
      <ToolsBrowser
        start={ALL}
        from="visitor-page"
        tools={tools}
        language={language}
        t={t}
        columns={2}
        className="flex flex-col md:min-h-0 md:flex-1"
      />
    </Card>
  );
}
