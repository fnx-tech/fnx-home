import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FieldLegend,
  FieldSet,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Text,
} from '@fenix/ui';
import { Search } from 'lucide-react';
import { useId, useState } from 'react';
import type { Language } from '../../platform/language/languages';
import { directionOf } from '../../platform/language/languages';
import { type Tool, usedCategories } from '../../platform/tools/tools';
import { countPhrase } from './count';
import { toolIcon } from './icons';
import { IconTile } from './ToolButton';
import { ALL, filterTools } from './ToolsBrowser';

interface ChooserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tools: readonly Tool[];
  /** The chosen ids, in order. */
  chosen: readonly string[];
  /** Ticks (`on`) or unticks one tool; the change is kept at once. */
  onToggle: (id: string, on: boolean) => void;
  language: Language;
  t: (key: string) => string;
}

/** Every tool with a checkbox, grouped by category, with a search; ticking keeps the change at once. */
export function ChooserDialog({ open, onOpenChange, tools, chosen, onToggle, language, t }: ChooserDialogProps) {
  const [query, setQuery] = useState('');
  const id = useId();
  const shown = filterTools(tools, query, ALL, language);
  const groups = usedCategories(shown).map((category) => ({ category, tools: shown.filter((tool) => tool.category === category) }));
  const count = chosen.filter((other) => tools.some((tool) => tool.id === other)).length;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery('');
        onOpenChange(next);
      }}
    >
      <DialogContent size="md" locale={language} dir={directionOf(language)} closeLabel={t('card.tools.close')}>
        <DialogHeader>
          <DialogTitle>{t('card.tools.chooser.title')}</DialogTitle>
          <DialogDescription>{t('card.tools.chooser.description')}</DialogDescription>
          <InputGroup className="mt-2">
            <InputGroupAddon align="inline-start">
              <Search aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('card.tools.search')}
              aria-label={t('card.tools.search')}
            />
          </InputGroup>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          {groups.length === 0 && <Empty kind="no-results" />}
          {groups.map((group) => (
            <FieldSet key={group.category} className="gap-1">
              <FieldLegend variant="label" className="mb-1">
                {t(`card.tools.category.${group.category}`)}
              </FieldLegend>
              {group.tools.map((tool) => {
                const box = `${id}-${tool.id}`;
                return (
                  <label
                    key={tool.id}
                    htmlFor={box}
                    className="flex cursor-pointer items-center gap-3 rounded-cards-md px-2 py-2 transition-colors hover:bg-surface-inset/60"
                  >
                    <Checkbox
                      id={box}
                      checked={chosen.includes(tool.id)}
                      onCheckedChange={(checked) => onToggle(tool.id, checked === true)}
                    />
                    <IconTile icon={toolIcon(tool)} image={tool.icon} tone="soft" className="size-8" />
                    <span className="flex min-w-0 flex-col">
                      <Text size="sm" weight="medium">
                        {tool.name[language] ?? tool.name.en}
                      </Text>
                      <Text size="xs" tone="muted" className="line-clamp-2">
                        {tool.summary[language] ?? tool.summary.en}
                      </Text>
                    </span>
                  </label>
                );
              })}
            </FieldSet>
          ))}
        </DialogBody>
        <DialogFooter className="items-center sm:justify-between">
          <Text size="sm" tone="muted" aria-live="polite">
            {countPhrase('card.tools.chosen', count, language, t)}
          </Text>
          <DialogClose asChild>
            <Button>{t('card.tools.chooser.done')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
