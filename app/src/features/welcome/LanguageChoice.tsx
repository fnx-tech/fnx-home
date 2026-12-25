import { ChoiceCards, Text } from '@fenix/ui';
import { directionOf, isLanguage, LANGUAGES, type Language } from '../../platform/language/languages';

/** A few letters of each language's own script, so a reader finds theirs before reading a word; a language not listed shows its code. */
const SAMPLE: Record<string, string> = { en: 'Aa', ar: 'أب' };

const nameIn = (code: Language, reader: Language) => new Intl.DisplayNames(reader, { type: 'language' }).of(code) ?? code;

interface LanguageChoiceProps {
  language: Language;
  setLanguage: (next: Language) => void;
  label: string;
}

/** The language picker: one card per language, its name in its own script, and in the page's language when that differs. */
export function LanguageChoice({ language, setLanguage, label }: LanguageChoiceProps) {
  return (
    <ChoiceCards
      aria-label={label}
      value={language}
      onValueChange={(next) => {
        if (isLanguage(next)) setLanguage(next);
      }}
      options={LANGUAGES.map((code) => {
        const own = nameIn(code, code);
        const here = nameIn(code, language);
        return {
          value: code,
          label: own,
          description: here === own ? null : here,
          icon: (
            <Text as="span" lang={code} dir={directionOf(code)} size="lg" weight="bold">
              {SAMPLE[code] ?? code}
            </Text>
          ),
        };
      })}
    />
  );
}
