import { Text } from '@fenix/ui';
import { inLanguage, type Language } from '../../platform/language/languages';
import type { ReviewInfo } from './storeTab';
import type { GalleryWord } from './words';

interface WidgetFactsProps {
  info: ReviewInfo;
  language: Language;
  /** The GitHub account that owns a store widget's repository; absent for a widget the visitor gave as a link or a file. */
  owner?: string;
  w: (key: GalleryWord) => string;
}

/** A key for each address that stays unique when a widget declares the same address twice. */
function keyedOutside(outside: ReviewInfo['outside']) {
  const seen = new Map<string, number>();
  return outside.map((item) => {
    const count = seen.get(item.address) ?? 0;
    seen.set(item.address, count + 1);
    return { item, key: `${item.address}|${count}` };
  });
}

/** Who made a widget and which GitHub account owns it, its sizes and the addresses it contacts: what the visitor sees before adding it. */
export function WidgetFacts({ info, language, owner, w }: WidgetFactsProps) {
  const sizes = info.sizes.map((size) => `${size.w}×${size.h}`).join(', ');
  return (
    <div className="flex flex-col gap-1">
      <Text size="sm">{`${w('store.madeBy')} ${info.author}`}</Text>
      {owner && (
        <Text size="sm">
          <bdi>{w('store.owner')}</bdi>
          {': '}
          <bdi dir="ltr">{owner}</bdi>
        </Text>
      )}
      <Text size="sm" tone="muted">{`${w('store.version')} ${info.version}`}</Text>
      {sizes && (
        <Text size="sm" tone="muted">
          <bdi>{w('store.sizes')}</bdi>
          {': '}
          <bdi dir="ltr">{sizes}</bdi>
        </Text>
      )}
      {info.outside.length === 0 ? (
        <Text size="sm" tone="muted">
          {w('store.contactsNone')}
        </Text>
      ) : (
        <>
          <Text size="sm" weight="medium">
            {w('store.contacts')}
          </Text>
          <ul className="flex flex-col gap-0.5 ps-4">
            {keyedOutside(info.outside).map(({ item: outside, key }) => (
              <li key={key}>
                <div className="break-all">
                  <Text size="sm">
                    <bdi dir="ltr">{outside.address}</bdi>
                  </Text>
                </div>
                <div>
                  <Text size="sm" tone="muted">
                    <bdi dir="auto">{inLanguage({ ...outside.reason }, language)}</bdi>
                  </Text>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
