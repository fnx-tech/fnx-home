import {
  Badge,
  Button,
  Card,
  CardContent,
  Heading,
  Item,
  ItemContent,
  ItemDescription,
  ItemEnd,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  Separator,
  Text,
} from '@fenix/ui';
import { BookOpen, FolderGit2 } from 'lucide-react';
import { githubOf, REPOS, STARTER_GUIDE } from './links';
import type { AboutT, AboutWord } from './words';

const WIDGET_STEPS: readonly AboutWord[] = ['about.widget.1', 'about.widget.2', 'about.widget.3'];

/** The card beside the sky's text: the public repos with their licences, and the three steps to a widget. */
export function OpenSource({ t }: { t: AboutT }) {
  return (
    <Card>
      <CardContent className="gap-6">
        <section className="flex flex-col gap-3">
          <Heading as="h2" size="subsection" subtitle={t('about.code.lead')}>
            {t('about.code.title')}
          </Heading>
          <ItemGroup as="ul">
            {REPOS.map((repo) => (
              <li key={repo.slug}>
                <Item asChild size="sm">
                  <a href={githubOf(repo.slug)} target="_blank" rel="noopener noreferrer">
                    <ItemMedia variant="icon">
                      <FolderGit2 aria-hidden />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{t(repo.name)}</ItemTitle>
                      <ItemDescription>
                        <bdi dir="ltr">{repo.slug}</bdi>
                      </ItemDescription>
                    </ItemContent>
                    <ItemEnd>
                      <Badge tone="neutral">
                        <bdi dir="ltr">{repo.licence}</bdi>
                      </Badge>
                    </ItemEnd>
                    <span className="sr-only">{t('about.newTab')}</span>
                  </a>
                </Item>
              </li>
            ))}
          </ItemGroup>
        </section>
        <Separator />
        <section className="flex flex-col gap-4">
          <Heading as="h2" size="subsection">
            {t('about.widget.title')}
          </Heading>
          <ol className="flex flex-col gap-3">
            {WIDGET_STEPS.map((key, index) => (
              <li key={key} className="flex items-start gap-3">
                <ItemMedia variant="icon" tone="primary">
                  <Text as="span" size="xs" weight="bold" dir="ltr">
                    {index + 1}
                  </Text>
                </ItemMedia>
                <Text className="pt-1">{t(key)}</Text>
              </li>
            ))}
          </ol>
          <div>
            <Button asChild variant="outline" icon={BookOpen}>
              <a href={STARTER_GUIDE}>{t('about.widget.guide')}</a>
            </Button>
          </div>
        </section>
      </CardContent>
    </Card>
  );
}
