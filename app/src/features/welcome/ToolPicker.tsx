import { Checkbox, Item, ItemContent, ItemDescription, ItemMedia, ItemTitle, Label, Text } from '@fenix/ui';
import { useId } from 'react';
import { toolIcon } from '../../cards/tools/icons';
import { inLanguage, type Language } from '../../platform/language/languages';
import type { Tool } from '../../platform/tools/tools';
import type { WelcomeT } from './words';

interface ToolPickerProps {
  /** The tools of the picked interests; every tool while none is picked. */
  offered: readonly Tool[];
  picked: readonly string[];
  noInterest: boolean;
  onTick: (id: string, on: boolean) => void;
  language: Language;
  t: WelcomeT;
}

/** The tools of the picked interests, as the Tools card's chooser draws them: the box, the tool's own icon, its name and two lines about it. Two columns from `md` up. */
export function ToolPicker({ offered, picked, noInterest, onTick, language, t }: ToolPickerProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <Text as="h2" size="xs" weight="semibold" tone="muted">
          {t('welcome.tools.list')}
        </Text>
        <Text size="xs" tone="muted" aria-live="polite">
          {t('welcome.tools.count', { count: String(picked.length) })}
        </Text>
      </div>
      {noInterest && (
        <Text size="xs" tone="muted" className="px-1">
          {t('welcome.tools.all')}
        </Text>
      )}
      <ul aria-label={t('welcome.tools.list')} className="grid gap-1 md:grid-cols-2">
        {offered.map((tool) => {
          const box = `${id}-${tool.id}`;
          const Icon = toolIcon(tool);
          return (
            <li key={tool.id}>
              <Item asChild size="sm">
                <Label htmlFor={box}>
                  <Checkbox id={box} checked={picked.includes(tool.id)} onCheckedChange={(on) => onTick(tool.id, on === true)} />
                  <ItemMedia variant="image">
                    <span className="flex size-full items-center justify-center bg-surface-inset">
                      {tool.icon ? <img src={tool.icon} alt="" /> : <Icon aria-hidden />}
                    </span>
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle>{inLanguage(tool.name, language)}</ItemTitle>
                    <ItemDescription>{inLanguage(tool.summary, language)}</ItemDescription>
                  </ItemContent>
                </Label>
              </Item>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
