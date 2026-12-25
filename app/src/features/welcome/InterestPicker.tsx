import { ToggleGroup, ToggleGroupItem } from '@fenix/ui';
import { CATEGORY_ICONS } from '../../cards/tools/icons';
import { type Tool, type ToolCategory, usedCategories } from '../../platform/tools/tools';
import type { WelcomeT } from './words';

interface InterestPickerProps {
  tools: readonly Tool[];
  categories: readonly ToolCategory[];
  onChange: (next: string[]) => void;
  t: WelcomeT;
}

/** The interests: one toggle per kind of tool, with the Tools card's own icon for it. */
export function InterestPicker({ tools, categories, onChange, t }: InterestPickerProps) {
  return (
    <ToggleGroup
      type="multiple"
      variant="outline"
      shape="pill"
      className="flex-wrap justify-start"
      aria-label={t('welcome.tools.interests')}
      value={[...categories]}
      onValueChange={onChange}
    >
      {usedCategories(tools).map((category) => {
        const Icon = CATEGORY_ICONS[category];
        return (
          <ToggleGroupItem key={category} value={category}>
            <Icon aria-hidden />
            {t(`welcome.category.${category}`)}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
