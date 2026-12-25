import { useEffect, useState } from 'react';
import { languageCatalog } from './words';

/** What `LanguageSwitcher` takes for one language. */
export interface LanguageChoice {
  value: string;
  /** The language's own name from its file; left out for English and Arabic, which Fenix names itself, and until the file has loaded. */
  label?: string;
}

const BUILT_IN = ['en', 'ar'];

/**
 * The languages for the language switcher. English and Arabic carry no label, because Fenix names them. The words files of the others
 * are fetched only when this runs (the switcher is shown), never on opening, so their own names (`language.name`) can be shown.
 */
export function useLanguageOptions(): LanguageChoice[] {
  const [, setArrivals] = useState(0);
  useEffect(() => {
    for (const code of languageCatalog.codes) {
      if (BUILT_IN.includes(code) || languageCatalog.nameOf(code) !== undefined) continue;
      languageCatalog.loadName(code).then(
        () => setArrivals((count) => count + 1),
        () => undefined,
      );
    }
  }, []);
  return languageCatalog.codes.map((value) => {
    const label = BUILT_IN.includes(value) ? undefined : languageCatalog.nameOf(value);
    return label === undefined ? { value } : { value, label };
  });
}
