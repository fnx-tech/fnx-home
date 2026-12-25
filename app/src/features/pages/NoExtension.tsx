import { Alert, AlertDescription, Button, Text } from '@fenix/ui';
import { BROWSER_NAME, type GuideBrowser } from './browsers';
import type { PagesT } from './words';

/** Said to a visitor whose browser has no extension (on a phone, the title names the phone, not the browser); the homepage page is the way that works for them. The title is a bold line because `AlertTitle` is always an h5 and would skip heading levels. */
export function NoExtension({ browser, phone, t }: { browser: GuideBrowser; phone: boolean; t: PagesT }) {
  return (
    <Alert tone="info">
      <AlertDescription className="flex flex-col items-start gap-3">
        <span>
          <Text as="span" weight="semibold" tone="default" className="block">
            {phone ? t('pages.ext.none.phone.title') : t('pages.ext.none.title', { browser: t(BROWSER_NAME[browser]) })}
          </Text>
          <Text as="span" tone="default">
            {t('pages.ext.none.text')}
          </Text>
        </span>
        <Button asChild variant="outline">
          <a href="/make-home">{t('pages.ext.none.go')}</a>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
