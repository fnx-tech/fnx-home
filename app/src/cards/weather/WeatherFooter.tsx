import { Text } from '@fenix/ui';
import { WeatherLocateButton } from './WeatherLocateButton';
import { WeatherStatus } from './WeatherStatus';
import type { WeatherPartProps } from './weatherParts';

/**
 * The last line of the 4-wide sizes: the place, when it was updated, and "Use my location" at the end. The ghost button's
 * negative margin lines its icon up with the text edge and keeps the line one text line high.
 */
export function WeatherFooter(props: WeatherPartProps) {
  const { view, locate } = props;
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="flex min-w-0 items-baseline gap-2">
        <Text size="xs" weight="semibold" className="max-w-1/2 shrink-0 truncate">
          {view.placeName}
        </Text>
        <WeatherStatus status={view.status} note={locate.note} />
      </span>
      <span className="-m-2 shrink-0">
        <WeatherLocateButton {...props} />
      </span>
    </div>
  );
}
