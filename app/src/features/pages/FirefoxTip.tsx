import { Alert, AlertDescription, Button, Text } from '@fenix/ui';
import { House, Lightbulb } from 'lucide-react';
import { HOME_ADDRESS } from './browsers';
import type { PagesT } from './words';

/**
 * Firefox takes a link dropped on its Home button as the new homepage; the link to drag is in the tip itself. The title
 * is a bold line, not `AlertTitle`, which is always an h5 and would skip heading levels. The text takes the default tone:
 * the description's own 75% ink falls under 4.5:1 on the light info tint.
 */
export function FirefoxTip({ t }: { t: PagesT }) {
  return (
    <Alert tone="info" icon={Lightbulb}>
      <AlertDescription className="flex flex-col items-start gap-3">
        <span>
          <Text as="span" weight="semibold" tone="default" className="block">
            {t('pages.home.firefox.tip')}
          </Text>
          <Text as="span" tone="default">
            {t('pages.home.firefox.tip.text')}
          </Text>
        </span>
        <Button asChild variant="outline" icon={House}>
          <a href={HOME_ADDRESS} dir="ltr">
            {t('pages.site.name')}
          </a>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
