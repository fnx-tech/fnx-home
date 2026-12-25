import {
  Alert,
  AlertDescription,
  FENIX_STYLE_IDS,
  type FenixStyleFamily,
  listFenixLooks,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@fenix/ui';
import { useEffect, useState } from 'react';
import { isStyleId, type StyleId } from './styleIds';
import { registerAllStyleLooks, useStyleFailed } from './useStyleChoice';

/** The families in the order Fenix's own playground lists them. */
const FAMILIES: readonly FenixStyleFamily[] = ['Classic', 'Calm', 'Glass', 'Depth', 'Bold'];

/** Fenix's own order, so the list reads the same on every load whatever order the styles finished loading in. */
function orderOf(id: string): number {
  return (FENIX_STYLE_IDS as readonly string[]).indexOf(id);
}

export interface StyleSettingsProps {
  value: StyleId;
  onChange: (style: StyleId) => void;
  /** The app's words: `settings.style`, `style.<id>` for each of Fenix's styles, `style.family.<family>` (lowercase). */
  t(key: string): string;
}

/** The style picker: Fenix's styles in a Select, grouped by family. Picking one only stores it; the page loads its CSS. */
export function StyleSettings({ value, onChange, t }: StyleSettingsProps) {
  // Every style's name and family are registered when the picker opens, not when the page does; the list is state
  // because the registry is not React's, so only a new value tells the page to draw again.
  const [styles, setStyles] = useState(() => listFenixLooks('style'));
  useEffect(() => {
    let current = true;
    registerAllStyleLooks().then(
      () => {
        if (current) setStyles(listFenixLooks('style'));
      },
      // Offline: the list stays as it is, and a pick that cannot load shows its own notice below.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, []);

  const groups = FAMILIES.map((family) => ({
    family,
    styles: styles.filter((style) => style.family === family).sort((a, b) => orderOf(a.id) - orderOf(b.id)),
  })).filter((group) => group.styles.length > 0);

  const failed = useStyleFailed();

  return (
    <div className="flex flex-col gap-2">
      <Select
        value={value}
        onValueChange={(next) => {
          if (isStyleId(next)) onChange(next);
        }}
      >
        <SelectTrigger aria-label={t('settings.style')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {groups.map((group) => (
            <SelectGroup key={group.family}>
              <SelectLabel>{t(`style.family.${group.family.toLowerCase()}`)}</SelectLabel>
              {group.styles.map((style) => (
                <SelectItem key={style.id} value={style.id}>
                  {t(`style.${style.id}`)}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {failed && (
        <Alert tone="error">
          <AlertDescription>{t('settings.style-failed')}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
