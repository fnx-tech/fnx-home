import { Alert, AlertDescription, AlertTitle, Text } from '@fenix/ui';
import { inLanguage, type Language } from '../../platform/language/languages';
import type { ReviewInfo } from './storeTab';
import { WidgetFacts } from './WidgetFacts';
import type { GalleryWord } from './words';

interface PrivateReviewProps {
  info: ReviewInfo;
  language: Language;
  w: (key: GalleryWord) => string;
}

/** What the visitor reads before a widget they gave is added: its name, who made it, the addresses it contacts, and the warning. */
export function PrivateReview({ info, language, w }: PrivateReviewProps) {
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="warning">
        <AlertTitle>{w('store.warn.title')}</AlertTitle>
        <AlertDescription>{w('store.warn.review')}</AlertDescription>
      </Alert>
      <Text weight="semibold">{inLanguage({ ...info.name }, language)}</Text>
      <WidgetFacts info={info} language={language} w={w} />
    </div>
  );
}
