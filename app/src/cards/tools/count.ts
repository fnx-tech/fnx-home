/** The counted phrase for `n` under `key` ("{n}" in the words is the number), in the plural form the language needs. */
export function countPhrase(key: string, n: number, language: string, t: (key: string) => string): string {
  const form = `${key}.${new Intl.PluralRules(language).select(n)}`;
  const text = t(form);
  return (text === form ? t(`${key}.other`) : text).replace('{n}', String(n));
}
