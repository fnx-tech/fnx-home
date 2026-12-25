import { Button, Field, FieldDescription, FieldLabel, Text, ToggleGroup, ToggleGroupItem } from '@fenix/ui';
import { SortableItem, SortableList } from '@fenix/ui/sortable';
import { ListChecks, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CardOptionsPartProps } from '../../platform/cards/types';
import { listTools } from '../../platform/tools/tools';
import { useToolFavorites } from '../../platform/tools/useToolFavorites';
import { ChooserDialog } from './ChooserDialog';
import { toolIcon } from './icons';
import { readOptions, reorderFavorites, SHOW_OPTIONS, startFromStars, type ToolsOptions, type ToolsShow, toggleFavorite } from './options';
import { IconTile } from './ToolButton';

/** The widget's section of the options sheet: what it shows and, for "My tools", the chosen tools and their order. */
export function OptionsPart({ value, onChange, t, language }: CardOptionsPartProps<ToolsOptions>) {
  const tools = listTools();
  const { favorites, chosen: starred } = useToolFavorites(undefined, tools);
  const options = startFromStars(readOptions(value), starred ? favorites : []);
  // the newest options this part has produced: several ticks in the open chooser land before the sheet re-renders
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const [choosing, setChoosing] = useState(false);
  const chosen = options.favorites.flatMap((id) => tools.find((tool) => tool.id === id) ?? []);

  function update(change: (current: ToolsOptions) => ToolsOptions) {
    const next = change(latest.current);
    latest.current = next;
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel>{t('card.tools.options.show')}</FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          className="flex-wrap justify-start"
          value={options.show}
          onValueChange={(next) => {
            if (SHOW_OPTIONS.includes(next as ToolsShow)) update((current) => ({ ...current, show: next as ToolsShow }));
          }}
          aria-label={t('card.tools.options.show')}
        >
          {SHOW_OPTIONS.map((show) => (
            <ToggleGroupItem key={show} value={show}>
              {t(`card.tools.options.show.${show}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      {options.show === 'favorites' && (
        <Field>
          <FieldLabel>{t('card.tools.options.favorites')}</FieldLabel>
          {chosen.length > 0 ? (
            <>
              <FieldDescription>{t('card.tools.options.order')}</FieldDescription>
              <SortableList
                items={chosen.map((tool) => tool.id)}
                onReorder={(ids) => update((current) => reorderFavorites(current, ids))}
                layout="column"
                language={language}
                className="gap-2"
              >
                {chosen.map((tool) => {
                  const name = tool.name[language] ?? tool.name.en;
                  return (
                    <SortableItem key={tool.id} id={tool.id} label={name}>
                      <div className="flex w-full items-center gap-3">
                        <IconTile icon={toolIcon(tool)} image={tool.icon} tone="soft" className="size-8" />
                        <Text size="sm" weight="medium" className="min-w-0 flex-1 truncate">
                          {name}
                        </Text>
                        <Button
                          variant="ghost"
                          size="sm"
                          shape="square"
                          icon={X}
                          aria-label={`${t('card.tools.remove')} ${name}`}
                          tooltip={t('card.tools.remove')}
                          onClick={() => update((current) => toggleFavorite(current, tool.id, false))}
                        />
                      </div>
                    </SortableItem>
                  );
                })}
              </SortableList>
            </>
          ) : (
            <FieldDescription>{t('card.tools.empty.description')}</FieldDescription>
          )}
          <div>
            <Button variant="outline" icon={ListChecks} onClick={() => setChoosing(true)}>
              {t('card.tools.choose')}
            </Button>
          </div>
        </Field>
      )}
      <ChooserDialog
        open={choosing}
        onOpenChange={setChoosing}
        tools={tools}
        chosen={options.favorites}
        onToggle={(id, on) => update((current) => toggleFavorite(current, id, on))}
        language={language}
        t={t}
      />
    </div>
  );
}
