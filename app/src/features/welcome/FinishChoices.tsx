import { Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, Text } from '@fenix/ui';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BrowserFacts } from './browserFacts';
import type { WelcomeT, WelcomeWord } from './words';

/** What only the extension gives, the same words as the extension's page. */
const EXTRAS: WelcomeWord[] = ['welcome.finish.extension.tabs', 'welcome.finish.extension.bookmarks', 'welcome.finish.extension.install'];

/** The pages each choice links to; they are not part of the welcome. */
const LINKS = { extension: '/extension', home: '/make-home' } as const;

export type FinishChoice = keyof typeof LINKS;

export interface FinishChoicesProps {
  browser: BrowserFacts;
  t: WelcomeT;
  /** `row` sets the two choices side by side, in equal columns, from `md` up; `stack` keeps one column. */
  layout?: 'stack' | 'row';
  /** The choice listed first. In `row` it is also the main one: its button is filled, the other's outlined. */
  first?: FinishChoice;
}

/**
 * The last page's two choices, each a link to its own page. The extension is offered only where one is published for the
 * visitor's browser; elsewhere the homepage is the one choice. Each card's link sits at its foot, so in a row both links line up.
 */
export function FinishChoices({ browser, t, layout = 'stack', first = 'extension' }: FinishChoicesProps) {
  const both = browser.hasExtension;
  const row = layout === 'row' && both;
  const variantOf = (choice: FinishChoice) => (layout === 'row' && choice === first ? 'default' : 'outline');
  const cards: Record<FinishChoice, ReactNode> = {
    extension: (
      <Card key="extension" className="flex flex-col">
        <CardHeader>
          <CardTitle>{t('welcome.finish.extension.title')}</CardTitle>
          <CardDescription>{t('welcome.finish.extension.for', { browser: browser.name })}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2">
            {EXTRAS.map((key) => (
              <li key={key} className="flex items-start gap-2">
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-status-success" />
                <Text>{t(key)}</Text>
              </li>
            ))}
          </ul>
        </CardContent>
        <CardFooter className="mt-auto">
          <Button asChild variant={variantOf('extension')}>
            <a href={LINKS.extension}>{t('welcome.finish.extension.go')}</a>
          </Button>
        </CardFooter>
      </Card>
    ),
    home: (
      <Card key="home" className="flex flex-col">
        <CardHeader>
          <CardTitle>{t('welcome.finish.home.title')}</CardTitle>
          <CardDescription>{t('welcome.finish.home.lead')}</CardDescription>
        </CardHeader>
        <CardFooter className="mt-auto">
          <Button asChild variant={variantOf('home')}>
            <a href={LINKS.home}>{t('welcome.finish.home.go')}</a>
          </Button>
        </CardFooter>
      </Card>
    ),
  };
  const order: FinishChoice[] = !both ? ['home'] : first === 'home' ? ['home', 'extension'] : ['extension', 'home'];
  return (
    <div className="flex flex-col gap-3">
      <div className={row ? 'grid grid-cols-1 gap-3 md:grid-cols-2' : 'flex flex-col gap-3'}>{order.map((choice) => cards[choice])}</div>
      <Text size="xs" tone="muted">
        {t('welcome.finish.later')}
      </Text>
    </div>
  );
}
