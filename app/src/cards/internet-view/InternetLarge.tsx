import { ScrollArea, TableCell, TableRow, TableView, Text, TruncatedText } from '@fenix/ui';
import { useBoxSize } from '../../platform/cards/useBoxSize';
import { FactRow, type InternetPartProps, InternetStatus, IpLine, placeOf } from './InternetParts';

/** The most request headers the large size lists; the server sends a short fixed list. */
const MAX_HEADERS = 6;

/** The room the headers table needs under the facts, in px: its heading and two rows. Under it the table would show as a cut slice, so it is left out. */
const TABLE_MIN = 100;

/**
 * 4×6: everything the card knows. The address, the place and provider the server saw, the facts worked out on this device
 * (browser, system, screen, language, time zone), the note that the address is only shown back, the headers the server
 * received, and the data credit the place data requires. A short box drops the note first, and the table when less than
 * its heading and two rows would show under the facts.
 */
export function InternetLarge(props: InternetPartProps) {
  const { view } = props;
  const area = useBoxSize();
  const facts = useBoxSize();
  const roomForTable = area.height === 0 || area.height - facts.height >= TABLE_MIN;
  return (
    <div className="flex h-full [container-type:size] flex-col gap-2 overflow-hidden">
      <IpLine {...props} />
      <Text size="xs" weight="normal" className="[@container(max-height:16rem)]:hidden">
        {view.words.note}
      </Text>
      {/* The facts and headers scroll (Fenix ScrollArea) when they outgrow the tile, so the credit and status line always show. */}
      <ScrollArea ref={area.ref} dir={props.direction} className="min-h-0 flex-1">
        <div
          ref={facts.ref}
          className={
            view.headers.length > 0
              ? 'flex flex-col pb-2 [@container(max-height:16rem)]:pe-3'
              : 'flex flex-col [@container(max-height:16rem)]:pe-3'
          }
        >
          <FactRow label={view.words.place} value={placeOf(view)} />
          <FactRow label={view.words.provider} value={view.provider} />
          <FactRow label={view.words.browser} value={view.browser} />
          <FactRow label={view.words.system} value={view.system} />
          <FactRow label={view.words.screen} value={view.screen} />
          <FactRow label={view.words.language} value={view.language} />
          <FactRow label={view.words.timeZone} value={view.timeZone} />
        </div>
        {view.headers.length > 0 && roomForTable && (
          <section aria-label={view.words.headers}>
            <TableView
              bare
              height="rows"
              headers={[
                { key: 'name', label: view.words.headerName, sortable: false },
                { key: 'value', label: view.words.headerValue, sortable: false },
              ]}
              data={view.headers.slice(0, MAX_HEADERS)}
              RowComponent={({ data: header }) => (
                <TableRow>
                  <TableCell className="whitespace-nowrap">{header.name}</TableCell>
                  <TableCell className="max-w-0" dir="ltr">
                    <TruncatedText size="sm">{header.value}</TruncatedText>
                  </TableCell>
                </TableRow>
              )}
            />
          </section>
        )}
      </ScrollArea>
      <div className="flex min-w-0 shrink-0 flex-col">
        {view.credit && (
          <Text size="xs" weight="normal" dir="ltr" className="text-start">
            {view.credit}
          </Text>
        )}
        <InternetStatus view={view} />
      </div>
    </div>
  );
}
