import { useFitCount } from '../../platform/cards/useFitCount';
import { FactRow, type InternetPartProps, IpLine, placeOf } from './InternetParts';

/** 4×2: the address, then the place, the provider and the browser as rows; the rows that do not fit whole in the box are dropped from the last. */
export function InternetMiddle(props: InternetPartProps) {
  const { view } = props;
  const rows = [
    { label: view.words.place, value: placeOf(view) },
    { label: view.words.provider, value: view.provider },
    { label: view.words.browser, value: view.browser },
  ].filter((row) => row.value !== undefined && row.value !== '');
  const fit = useFitCount(rows.length);
  return (
    <div className="flex h-full flex-col">
      <IpLine {...props} />
      <div ref={fit.ref} className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
        {rows.map((row, index) => (
          <FactRow key={row.label} label={row.label} value={row.value} hidden={index >= fit.count} />
        ))}
      </div>
    </div>
  );
}
