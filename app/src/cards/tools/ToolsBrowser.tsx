import {
  Badge,
  DialogBody,
  DialogHeader,
  Empty,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
  ToggleGroup,
  ToggleGroupItem,
} from '@fenix/ui';
import { Search } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { Language } from '../../platform/language/languages';
import { matchTools, TOOL_CATEGORIES, type Tool, type ToolCategory, usedCategories } from '../../platform/tools/tools';
import { usage } from '../../platform/usage/usage';
import { countPhrase } from './count';
import { CATEGORY_ICONS, toolIcon } from './icons';
import { IconTile } from './ToolButton';

export const ALL = 'all';
export type Filter = ToolCategory | typeof ALL;

/**
 * The tools the browser lists: those matching the search (name matches first), else all of them in category order, the
 * visitor's starred tools first in each, then by name; then only the filtered category's.
 */
export function filterTools(
  tools: readonly Tool[],
  query: string,
  filter: Filter,
  language: Language,
  starred: readonly string[] = [],
): Tool[] {
  const found =
    query.trim() === ''
      ? tools.toSorted(
          (a, b) =>
            TOOL_CATEGORIES.indexOf(a.category) - TOOL_CATEGORIES.indexOf(b.category) ||
            Number(starred.includes(b.id)) - Number(starred.includes(a.id)) ||
            (a.name[language] ?? a.name.en).localeCompare(b.name[language] ?? b.name.en, language),
        )
      : matchTools(tools, query);
  return filter === ALL ? found : found.filter((tool) => tool.category === filter);
}

interface ToolsBrowserProps {
  /** The category it starts on. */
  start: Filter;
  /** Where the browser is drawn, for the count of opened tools. */
  from: 'tools-dialog' | 'visitor-page';
  tools: readonly Tool[];
  language: Language;
  t: (key: string) => string;
  /** The visitor's starred tools; they come first in their category. */
  starred?: readonly string[];
  /** Puts the cursor in the search when it appears. */
  focusSearch?: boolean;
  /** Drawn first in the header, above the search. */
  heading?: ReactNode;
  /** Classes of the outer box; the default fills its container, the list scrolling inside. */
  className?: string;
  /** Rows in one column, or two from the tablet width up; in two columns a row has no room for its category badge. */
  columns?: 1 | 2;
}

/** The search, the category filter and the tool rows, each row the tool's link. Sized by its container, not by a dialog. */
export function ToolsBrowser({
  start,
  from,
  tools,
  language,
  t,
  starred = [],
  focusSearch = false,
  heading,
  className = 'flex h-full min-h-0 flex-col',
  columns = 1,
}: ToolsBrowserProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>(start);
  const shown = filterTools(tools, query, filter, language, starred);
  const categories = usedCategories(tools);
  const categoryName = (c: ToolCategory) => t(`card.tools.category.${c}`);

  return (
    <div className={className}>
      <DialogHeader>
        {heading}
        <InputGroup className={heading ? 'mt-2' : undefined}>
          <InputGroupAddon align="inline-start">
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={countPhrase('card.tools.search.count', tools.length, language, t)}
            aria-label={t('card.tools.search')}
            autoFocus={focusSearch}
          />
        </InputGroup>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          className="flex-wrap justify-start"
          value={filter}
          onValueChange={(next) => {
            if (next === ALL || categories.includes(next as ToolCategory)) setFilter(next as Filter);
          }}
          aria-label={t('card.tools.filter')}
        >
          <ToggleGroupItem value={ALL}>{t('card.tools.filter.all')}</ToggleGroupItem>
          {categories.map((c) => {
            const Icon = CATEGORY_ICONS[c];
            return (
              <ToggleGroupItem key={c} value={c}>
                <Icon aria-hidden="true" />
                {categoryName(c)}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </DialogHeader>
      <DialogBody>
        {shown.length === 0 ? (
          <Empty kind="no-results" />
        ) : (
          <ul className={columns === 2 ? 'grid gap-1 md:grid-cols-2 md:gap-x-2' : 'flex flex-col gap-1'} aria-label={t('card.tools.label')}>
            {shown.map((tool) => {
              const icon = toolIcon(tool);
              return (
                <li key={tool.id}>
                  <Item asChild size="sm">
                    <a href={tool.path} onClick={() => usage.toolOpened(tool.id, from)}>
                      <ItemMedia>
                        <IconTile icon={icon} image={tool.icon} tone="soft" className="size-8" />
                      </ItemMedia>
                      <ItemContent className="min-w-0">
                        <ItemTitle>{tool.name[language] ?? tool.name.en}</ItemTitle>
                        <ItemDescription className="line-clamp-2">{tool.summary[language] ?? tool.summary.en}</ItemDescription>
                      </ItemContent>
                      {filter === ALL && (
                        <ItemActions className={columns === 2 ? 'max-sm:hidden md:hidden' : 'max-sm:hidden'}>
                          <Badge size="xs" shape="pill" tone="neutral">
                            {categoryName(tool.category)}
                          </Badge>
                        </ItemActions>
                      )}
                    </a>
                  </Item>
                </li>
              );
            })}
          </ul>
        )}
      </DialogBody>
    </div>
  );
}
