import { toast } from '@fenix/ui';
import { useEffect, useRef, useState } from 'react';
import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import { type UseStoredValueOptions, useStoredValue } from '../store/useStoredValue';
import { type Direction, directionOf, isLanguage, type Language, pickLanguage } from './languages';
import { languageCatalog, type WordKey, wordFor } from './words';

const LANGUAGE_KEY = 'language';
const LANGUAGE_VERSION = 1;

export interface UseLanguageOptions {
  /** Defaults to the app's store; tests pass one built on the memory backend. */
  store?: UseStoredValueOptions<Language>['store'];
  /** The browser's preferred languages, used when nothing is saved. Defaults to `navigator.languages`. */
  preferred?: readonly string[];
}

export interface UseLanguageReturn {
  language: Language;
  direction: Direction;
  /** Saves the choice on the device; the page follows at once, or when the language's words have loaded. When they cannot load, a toast says so and the page stays as it is. */
  setLanguage: (next: Language) => void;
  /** The app's own word for `key` in the current language; a key the language lacks shows in English. */
  t: (key: WordKey) => string;
}

function browserLanguages(): readonly string[] {
  return typeof navigator === 'undefined' ? [] : navigator.languages;
}

/** The saved choice, else the browser's, else English. */
export function currentLanguage(store: DeviceStore = deviceStore, preferred: readonly string[] = browserLanguages()): Language {
  const saved = store.read<Language>(LANGUAGE_KEY, { version: LANGUAGE_VERSION });
  return isLanguage(saved) ? saved : pickLanguage(preferred);
}

/** Loads the words of the language the page opens in; call it before the first render so the page never opens in the wrong language. */
export function loadCurrentLanguage(store?: DeviceStore, preferred?: readonly string[]): Promise<void> {
  return languageCatalog.load(currentLanguage(store, preferred));
}

/** The current language: the saved choice, else the browser's, else English. Keeps `lang` and `dir` on the document in step. */
export function useLanguage({ store, preferred }: UseLanguageOptions = {}): UseLanguageReturn {
  const { value, setValue } = useStoredValue<Language>(LANGUAGE_KEY, { version: LANGUAGE_VERSION, store });
  const [, setArrivals] = useState(0);
  const lastPick = useRef(0);
  const language = isLanguage(value) ? value : pickLanguage(preferred ?? browserLanguages());
  const direction = directionOf(language);

  // A language whose words have not arrived (a choice saved in another tab) shows in English until they do.
  useEffect(() => {
    if (languageCatalog.isLoaded(language)) return;
    languageCatalog.load(language).then(
      () => setArrivals((count) => count + 1),
      () => undefined,
    );
  }, [language]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
  }, [language, direction]);

  return {
    language,
    direction,
    setLanguage: (next) => {
      // Only the last pick counts: a slower load of an earlier pick changes nothing when it ends.
      const pick = ++lastPick.current;
      const isLast = () => pick === lastPick.current;
      const loading = languageCatalog.load(next);
      if (languageCatalog.isLoaded(next)) {
        loading.catch(() => undefined);
        setValue(next);
        return;
      }
      // The page changes language only once its words are there, so it never flashes the wrong direction.
      loading.then(
        () => {
          if (isLast()) setValue(next);
        },
        () => {
          if (isLast()) toast.error(wordFor(language, 'language.load-failed'));
        },
      );
    },
    t: (key) => wordFor(language, key),
  };
}
