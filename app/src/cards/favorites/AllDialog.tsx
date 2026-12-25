import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Empty,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  RowItem,
  TableCell,
  TableView,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@fenix/ui';
import { LayoutGrid, Search, Table as TableIcon } from 'lucide-react';
import { useState } from 'react';
import { directionOf } from '../../platform/language/languages';
import { deviceStore } from '../../platform/store/appDeviceStore';
import type { FavoriteSite } from './options';
import { SiteIcon } from './SiteLink';
import { domainOf, safeHref, siteName } from './siteInfo';

export type DialogView = 'cards' | 'table';
export const DIALOG_VIEW_KEY = 'card.favorites.dialog-view';
export const DIALOG_VIEW_VERSION = 1;

function readView(): DialogView {
  const stored = deviceStore.read<DialogView>(DIALOG_VIEW_KEY, { version: DIALOG_VIEW_VERSION });
  return stored === 'table' ? 'table' : 'cards';
}

/** The sites whose name or address contains what was typed (case-insensitive); everything when nothing is typed. */
export function filterSites(sites: readonly FavoriteSite[], query: string, t: (key: string) => string): FavoriteSite[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...sites];
  return sites.filter((site) => `${siteName(site, t)} ${site.address} ${domainOf(site.address)}`.toLowerCase().includes(needle));
}

interface AllDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sites: readonly FavoriteSite[];
  title: string;
  count: string;
  language: string;
  t: (key: string) => string;
  preview?: boolean;
}

/** Every site of a strip, searchable, as larger cards or as a table; the chosen view is kept on the device. */
export function AllDialog({ open, onOpenChange, sites, title, count, language, t, preview }: AllDialogProps) {
  const [view, setView] = useState<DialogView>(readView);
  const [query, setQuery] = useState('');
  const shown = filterSites(sites, query, t);

  function choose(next: string) {
    if (next !== 'cards' && next !== 'table') return;
    setView(next);
    deviceStore.write(DIALOG_VIEW_KEY, next, DIALOG_VIEW_VERSION);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent locale={language} dir={directionOf(language)}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{count}</DialogDescription>
          <div className="flex items-center gap-2">
            <InputGroup className="min-w-0 flex-1">
              <InputGroupAddon align="inline-start">
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('card.favorites.dialog.search')}
                aria-label={t('card.favorites.dialog.search')}
              />
            </InputGroup>
            <ToggleGroup type="single" variant="outline" value={view} onValueChange={choose} aria-label={t('card.favorites.dialog.view')}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <ToggleGroupItem value="cards" aria-label={t('card.favorites.dialog.view.cards')}>
                    <LayoutGrid aria-hidden />
                  </ToggleGroupItem>
                </TooltipTrigger>
                <TooltipContent>{t('card.favorites.dialog.view.cards')}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <ToggleGroupItem value="table" aria-label={t('card.favorites.dialog.view.table')}>
                    <TableIcon aria-hidden />
                  </ToggleGroupItem>
                </TooltipTrigger>
                <TooltipContent>{t('card.favorites.dialog.view.table')}</TooltipContent>
              </Tooltip>
            </ToggleGroup>
          </div>
        </DialogHeader>
        <DialogBody>
          {shown.length === 0 ? (
            <Empty kind="no-results" />
          ) : view === 'cards' ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(calc(var(--spacing)*28),1fr))] gap-2">
              {shown.map((site) => (
                <Button key={site.id} asChild variant="outline" wrap className="min-w-0 flex-col gap-2 px-2 py-4 text-center">
                  <a href={safeHref(site.address)}>
                    <SiteIcon site={site} size="lg" preview={preview} />
                    <span className="max-w-full break-words">{siteName(site, t)}</span>
                  </a>
                </Button>
              ))}
            </div>
          ) : (
            <TableView
              bare
              locale={language}
              headers={[
                { key: 'site', label: t('card.favorites.dialog.column.site'), sortable: false },
                { key: 'address', label: t('card.favorites.dialog.column.address'), sortable: false },
              ]}
              data={shown}
              RowComponent={({ data: site }) => (
                <RowItem locale={language} onTap={() => window.location.assign(safeHref(site.address))}>
                  <TableCell>
                    <a href={safeHref(site.address)} className="flex items-center gap-2">
                      <SiteIcon site={site} size="sm" preview={preview} />
                      {siteName(site, t)}
                    </a>
                  </TableCell>
                  <TableCell dir="ltr" className="text-start">
                    {domainOf(site.address)}
                  </TableCell>
                </RowItem>
              )}
            />
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
