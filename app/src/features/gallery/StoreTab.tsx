import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  Empty,
  Field,
  formatTimeAgo,
  Label,
  Skeleton,
  Switch,
  Text,
  ToggleGroup,
  ToggleGroupItem,
  useConfirmDialog,
} from '@fenix/ui';
import { Check, Link2, Package, Plus, Trash2, Upload } from 'lucide-react';
import { useId, useState } from 'react';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import type { Language } from '../../platform/language/languages';
import type { KeepFailure } from '../../platform/widgets/fileKeeper';
import { type WidgetFilesWord, widgetFilesWords } from '../../platform/widgets/words';
import { AddFromFileDialog } from './AddFromFileDialog';
import { AddFromLinkDialog } from './AddFromLinkDialog';
import { deleteCopyAndFile } from './deleteAdded';
import { type AddedCopy, reportAddress, type StoreTile } from './storeTab';
import { type StoreTabDeps, useStoreTab } from './useStoreTab';
import { WidgetFacts } from './WidgetFacts';
import { type GalleryWord, galleryWords } from './words';

export interface StoreTabProps {
  settings: CardSettings;
  language: Language;
  /** The gallery's search box text, which filters this tab too. */
  query: string;
  onAdded?: (id: string) => void;
  /** What the tab reads and writes outside the page; the browser's own when left out. */
  deps?: StoreTabDeps;
}

type Words = (key: GalleryWord) => string;

/** Why a store widget was not kept, one line per reason. */
const KEEP_WORDS: Record<KeepFailure, WidgetFilesWord> = {
  offline: 'widgetFiles.offline',
  download: 'widgetFiles.download',
  blocked: 'widgetFiles.blocked',
  fingerprint: 'widgetFiles.fingerprint',
  storage: 'widgetFiles.storage',
};

const ALL = 'all';

interface TileCardProps {
  tile: StoreTile;
  language: Language;
  w: Words;
  added: boolean;
  busy: boolean;
  anyBusy: boolean;
  onAdd: (tile: StoreTile) => void;
}

function TileCard({ tile, language, w, added, busy, anyBusy, onAdd }: TileCardProps) {
  const beta = tile.tier === 'beta';
  return (
    <Card padding="none" data-testid={`store-tile-${tile.key}`} className="flex min-w-0 flex-col overflow-hidden">
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex min-w-0 items-center gap-2">
          <Package aria-hidden className="size-5 shrink-0" />
          <Text weight="semibold" className="truncate">
            {tile.name}
          </Text>
          <Badge size="sm" tone={beta ? 'warning' : 'neutral'}>
            {beta ? w('store.tier.beta') : w('store.tier.stable')}
          </Badge>
        </div>
        {beta && (
          <Text size="sm" tone="muted">
            {w('store.betaNotReviewed')}
          </Text>
        )}
        <WidgetFacts info={tile.entry} language={language} owner={tile.owner} w={w} />
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pb-4">
        {added ? (
          <Badge tone="success" size="sm">
            {w('store.added')}
          </Badge>
        ) : (
          <Button size="sm" icon={Plus} disabled={anyBusy} aria-label={`${w('gallery.add')} ${tile.name}`} onClick={() => onAdd(tile)}>
            {busy ? w('store.adding') : w('gallery.add')}
          </Button>
        )}
        <Button asChild variant="ghost" size="sm">
          <a href={reportAddress(tile.id, tile.entry.version)} target="_blank" rel="noopener noreferrer">
            {w('store.report')}
          </a>
        </Button>
      </div>
    </Card>
  );
}

interface YoursRowProps {
  copy: AddedCopy;
  w: Words;
  onAddBack: (id: string) => void;
  onDelete: (id: string) => void;
}

function YoursRow({ copy, w, onAddBack, onDelete }: YoursRowProps) {
  const { options } = copy;
  const withdrawn = options.withdrawn !== '';
  return (
    <Card padding="none" data-testid={`store-yours-${copy.id}`} className="flex min-w-0 flex-col gap-2 p-4">
      <div className="flex min-w-0 items-center gap-2">
        <Text weight="semibold" className="truncate">
          {copy.label}
        </Text>
        {options.from === 'store' ? (
          <Badge size="sm" tone={options.tier === 'beta' ? 'warning' : 'neutral'}>
            {options.tier === 'beta' ? w('store.tier.beta') : w('store.tier.stable')}
          </Badge>
        ) : (
          <Badge size="sm" tone="neutral">
            {w('store.private')}
          </Badge>
        )}
      </div>
      <Text size="sm" tone="muted">{`${w('store.version')} ${options.version}`}</Text>
      {withdrawn && (
        <Text size="sm" tone="muted">
          {`${w('store.withdrawn')}: ${options.withdrawn}`}
        </Text>
      )}
      <div className="flex items-center justify-between gap-2">
        {copy.onPage ? (
          <Badge tone="primary" size="sm" icon={Check}>
            {w('gallery.onPage')}
          </Badge>
        ) : (
          <Button
            size="sm"
            icon={Plus}
            disabled={withdrawn}
            aria-label={`${w('gallery.addBack')} ${copy.label}`}
            onClick={() => onAddBack(copy.id)}
          >
            {w('gallery.addBack')}
          </Button>
        )}
        <Button
          size="sm"
          shape="square"
          variant="ghost"
          icon={Trash2}
          tooltip={w('gallery.delete')}
          aria-label={`${w('gallery.delete')} ${copy.label}`}
          onClick={() => onDelete(copy.id)}
        />
      </div>
    </Card>
  );
}

/** The widget gallery's Store tab: the store's widgets, the visitor's own, and the two ways to add one from outside the store. */
export function StoreTab({ settings, language, query, onAdded, deps }: StoreTabProps) {
  const w = galleryWords(language);
  const view = useStoreTab({ settings, language, query, onAdded, deps });
  const { dialog, confirm } = useConfirmDialog();
  const betaId = useId();
  const [linkOpen, setLinkOpen] = useState(false);
  const [fileOpen, setFileOpen] = useState(false);
  const { list } = view;
  const filtered = query.trim() !== '' || view.collection !== '';

  const addBack = (id: string) => {
    settings.show(id);
    onAdded?.(id);
  };
  const remove = async (id: string) => {
    const sure = await confirm({
      title: w('store.deleteTitle'),
      body: w('store.deleteBody'),
      type: 'error',
      okText: w('gallery.deleteConfirm'),
      cancelText: w('gallery.cancel'),
    });
    if (sure) await deleteCopyAndFile(settings, id, deps?.keeper);
  };

  const listBody = () => {
    if (list.status === 'loading') {
      return (
        <div
          role="status"
          aria-busy="true"
          aria-label={w('store.loading')}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2].map((slot) => (
            <Skeleton key={slot} shape="block" className="h-48 w-full" />
          ))}
        </div>
      );
    }
    if (list.status === 'unavailable') {
      if (list.failure === 'network' && navigator.onLine) {
        return (
          <Empty kind="error" locale={language} title={w('store.unreachable')} message={w('store.unreachableHint')} onRetry={list.reload} />
        );
      }
      return list.failure === 'network' ? (
        <Empty kind="offline" locale={language} title={w('store.offlineFirst')} onRetry={list.reload} />
      ) : (
        <Empty kind="error" locale={language} title={w('store.failed')} message={w('store.failedHint')} onRetry={list.reload} />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        {list.stale && (
          <Alert tone="info">
            <AlertDescription>{`${w('store.stale')} ${formatTimeAgo(list.savedAt, language, new Date())}`}</AlertDescription>
          </Alert>
        )}
        {view.problem && (
          <Alert tone="error">
            <AlertDescription>{`${view.problem.name}: ${widgetFilesWords(language)(KEEP_WORDS[view.problem.reason])}`}</AlertDescription>
          </Alert>
        )}
        {view.tiles.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {view.tiles.map((tile) => (
              <TileCard
                key={tile.key}
                tile={tile}
                language={language}
                w={w}
                added={view.isAdded(tile)}
                busy={view.adding === tile.key}
                anyBusy={view.adding !== undefined}
                onAdd={(chosen) => void view.addFromStore(chosen)}
              />
            ))}
          </div>
        ) : filtered ? (
          <Empty kind="no-results" title={w('gallery.noResults')} />
        ) : (
          <Empty kind="no-data" title={w('store.empty')} message={w('store.emptyHint')} />
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6 p-4 text-text sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" icon={Link2} onClick={() => setLinkOpen(true)}>
            {w('store.addFromLink')}
          </Button>
          <Button variant="outline" size="sm" icon={Upload} onClick={() => setFileOpen(true)}>
            {w('store.addFromFile')}
          </Button>
        </div>
        <Field orientation="horizontal" className="w-auto">
          <Switch id={betaId} checked={view.beta} onCheckedChange={view.setBeta} />
          <Label htmlFor={betaId}>{w('store.betaSwitch')}</Label>
        </Field>
      </div>
      {view.collections.length > 0 && (
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-label={w('store.collection')}
          value={view.collection || ALL}
          onValueChange={(next: string) => next && view.setCollection(next === ALL ? '' : next)}
        >
          <ToggleGroupItem value={ALL}>{w('store.collectionAll')}</ToggleGroupItem>
          {view.collections.map((item) => (
            <ToggleGroupItem key={item.id} value={item.id}>
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      {listBody()}
      {view.yours.length > 0 && (
        <section aria-labelledby="store-yours" className="flex flex-col gap-3">
          <div className="flex items-baseline gap-2">
            <Text as="h3" id="store-yours" weight="semibold">
              {w('store.yours')}
            </Text>
            <Text size="sm" tone="muted">
              {w('store.yoursHint')}
            </Text>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {view.yours.map((copy) => (
              <YoursRow key={copy.id} copy={copy} w={w} onAddBack={addBack} onDelete={(id) => void remove(id)} />
            ))}
          </div>
        </section>
      )}
      <AddFromLinkDialog open={linkOpen} onOpenChange={setLinkOpen} language={language} onKept={view.addPrivate} deps={deps?.keeper} />
      <AddFromFileDialog open={fileOpen} onOpenChange={setFileOpen} language={language} onKept={view.addPrivate} deps={deps?.keeper} />
      {dialog}
    </div>
  );
}
