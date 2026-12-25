import { Text } from '@fenix/ui';
import { type InternetPartProps, InternetStatus, IpLine } from './InternetParts';

/** 3×2: the address and the country it is in. A short box drops the status line, then the label. */
export function InternetSmall(props: InternetPartProps) {
  const { view } = props;
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between">
      <Text size="xs" weight="medium" className="truncate [@container(max-height:4.5rem)]:hidden">
        {view.words.ip}
      </Text>
      <IpLine {...props} />
      <div className="flex min-w-0 flex-col">
        {view.country && (
          <Text size="xs" weight="semibold" className="truncate">
            {view.country}
          </Text>
        )}
        <InternetStatus view={view} className="[@container(max-height:5rem)]:hidden" />
      </div>
    </div>
  );
}
