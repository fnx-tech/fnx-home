import { Heading } from '@fenix/ui';
import { EXTENSION_EXTRAS, REASONS } from './browsers';
import { ReasonList } from './ReasonList';
import type { PagesT } from './words';

/** The reasons both pages share, then what only the extension adds, under their own heading. */
export function Advantages({ t }: { t: PagesT }) {
  return (
    <div className="flex flex-col gap-7">
      <ReasonList items={REASONS} t={t} large />
      <section className="flex flex-col gap-3">
        <Heading as="h2" size="group">
          {t('pages.ext.extras')}
        </Heading>
        <ReasonList items={EXTENSION_EXTRAS} t={t} large />
      </section>
    </div>
  );
}
