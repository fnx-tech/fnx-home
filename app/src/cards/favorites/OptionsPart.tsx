import {
  Button,
  Field,
  FieldError,
  FieldLabel,
  Input,
  Label,
  Separator,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@fenix/ui';
import { SortableItem, SortableList } from '@fenix/ui/sortable';
import { AlignCenter, AlignLeft, AlignRight, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { CardOptionsPartProps } from '../../platform/cards/types';
import { directionOf } from '../../platform/language/languages';
import {
  ALIGNS,
  type Align,
  type FavoriteSite,
  type FavoritesOptions,
  ICON_SIZE_OPTIONS,
  type IconSizeOption,
  orderedSites,
  readOptions,
  stripTitle,
} from './options';
import { SiteIcon } from './SiteLink';
import { SourcePicker } from './SourcePicker';
import { defaultIcon, domainOf, fetchPageInfo, isIconAddress, normalizeAddress, type PageInfo, sameAddress, siteName } from './siteInfo';

/** The page's info, or null when the lookup fails: a failure never stops a site from being added or refreshed. */
async function safePageInfo(address: string): Promise<PageInfo | null> {
  try {
    return await fetchPageInfo(address);
  } catch {
    return null;
  }
}

type SitePatch = Partial<FavoriteSite> | ((current: FavoriteSite) => Partial<FavoriteSite>);

/** The icon for each side of the line, drawn for left-to-right; Arabic swaps start and end so each icon points the way the line starts. */
const ALIGN_ICONS = { start: AlignLeft, center: AlignCenter, end: AlignRight } as const;

const MIRROR = { start: 'end', center: 'center', end: 'start' } as const;

let counter = 0;
function newId(): string {
  counter += 1;
  return `site-${Date.now().toString(36)}-${counter}`;
}

function SiteRow({
  site,
  t,
  onPatch,
  onRemove,
}: {
  site: FavoriteSite;
  t: (key: string) => string;
  /** A function patch is worked out against the site as it is when it lands, not as it was when it was asked for. */
  onPatch: (patch: SitePatch) => void;
  onRemove: () => void;
}) {
  // Null while the field is not being edited: it shows the stored name, or the domain when there is none.
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [iconDraft, setIconDraft] = useState(site.customIcon ?? '');
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);

  async function refresh() {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    const info = await safePageInfo(site.address);
    onPatch((current) => ({
      refreshed: Date.now(),
      ...(info?.name && !current.nameSet ? { name: info.name } : {}),
      ...(info?.icon && !current.customIcon ? { icon: info.icon } : {}),
    }));
    refreshingRef.current = false;
    setRefreshing(false);
  }

  function commitIcon() {
    const text = iconDraft.trim();
    if (text === '') {
      setIconDraft('');
      onPatch({ customIcon: undefined });
    } else if (isIconAddress(text)) {
      setIconDraft(text);
      onPatch({ customIcon: text });
    } else {
      setIconDraft(site.customIcon ?? '');
    }
  }
  return (
    <div className="flex w-full items-center gap-2">
      <SiteIcon site={site} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Input
          aria-label={t('card.favorites.options.siteName')}
          placeholder={domainOf(site.address)}
          value={nameDraft ?? siteName(site, t)}
          onChange={(event) => {
            const name = event.target.value;
            setNameDraft(name);
            onPatch({ name, nameSet: name.trim() !== '', nameKey: undefined });
          }}
          onBlur={() => setNameDraft(null)}
        />
        <Input
          aria-label={t('card.favorites.options.siteIcon')}
          placeholder={defaultIcon(site.address)}
          value={iconDraft}
          onChange={(event) => setIconDraft(event.target.value)}
          onBlur={commitIcon}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitIcon();
          }}
        />
      </div>
      <Button
        variant="ghost"
        size="sm"
        shape="square"
        icon={RefreshCw}
        aria-label={`${t('card.favorites.options.refresh')} ${siteName(site, t)}`}
        tooltip={t('card.favorites.options.refresh')}
        disabled={refreshing}
        onClick={refresh}
      />
      <Button
        variant="ghost"
        size="sm"
        shape="square"
        icon={Trash2}
        aria-label={`${t('card.favorites.options.remove')} ${siteName(site, t)}`}
        tooltip={t('card.favorites.options.remove')}
        onClick={onRemove}
      />
    </div>
  );
}

/**
 * The strip's section of the options sheet. Every strip gets "show name"; a locked strip shows nothing else
 * (the platform keeps its other values from changing). An unlocked strip also gets its name, adding a site and
 * each site's name, icon, refresh, remove and order.
 */
export function OptionsPart({ value, onChange, t, language, locked, openKeys }: CardOptionsPartProps<FavoritesOptions>) {
  const options = readOptions(value);
  const sites = orderedSites(options);
  // Reordering is closed only where the platform keeps `order` from changing.
  const orderLocked = locked && !openKeys.includes('order');
  // The newest options this part has produced. An await inside `add` or a refresh would otherwise write from the
  // options of the render that started it, and drop anything changed meanwhile.
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const addingRef = useRef(false);
  const [adding, setAdding] = useState(false);
  const showNameId = useId();
  const showSiteNamesId = useId();
  const nameId = useId();
  const addressId = useId();
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<'invalid' | 'exists' | null>(null);
  const invalid = problem !== null;

  function update(change: (current: FavoritesOptions) => FavoritesOptions) {
    const next = change(latest.current);
    latest.current = next;
    onChange(next);
  }

  async function add() {
    if (addingRef.current) return;
    const typed = draft;
    const address = normalizeAddress(typed);
    if (!address) {
      setProblem('invalid');
      return;
    }
    if (latest.current.sites.some((site) => sameAddress(site.address, address))) {
      setProblem('exists');
      return;
    }
    addingRef.current = true;
    setAdding(true);
    const info = await safePageInfo(address);
    const site: FavoriteSite = {
      id: newId(),
      address,
      name: info?.name ?? '',
      nameSet: false,
      icon: info?.icon ?? defaultIcon(address),
    };
    update((current) => ({ ...current, sites: [...current.sites, site] }));
    setDraft((now) => (now === typed ? '' : now));
    setProblem(null);
    addingRef.current = false;
    setAdding(false);
  }

  function patchSite(siteId: string, patch: SitePatch) {
    update((current) => ({
      ...current,
      sites: current.sites.map((site) => (site.id === siteId ? { ...site, ...(typeof patch === 'function' ? patch(site) : patch) } : site)),
    }));
  }

  function reorder(ids: string[]) {
    update((current) => ({ ...current, order: ids }));
  }

  return (
    <div className="flex flex-col gap-4">
      <Field orientation="horizontal">
        <Switch
          id={showNameId}
          checked={options.showName}
          onCheckedChange={(showName) => update((current) => ({ ...current, showName }))}
        />
        <Label htmlFor={showNameId}>{t('card.favorites.options.showName')}</Label>
      </Field>
      <Field orientation="horizontal">
        <Switch
          id={showSiteNamesId}
          checked={options.showSiteNames}
          onCheckedChange={(showSiteNames) => update((current) => ({ ...current, showSiteNames }))}
        />
        <Label htmlFor={showSiteNamesId}>{t('card.favorites.options.showSiteNames')}</Label>
      </Field>
      <Field>
        <FieldLabel>{t('card.favorites.options.iconSize')}</FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          className="flex-wrap justify-start"
          value={options.iconSize}
          onValueChange={(next) => {
            if (ICON_SIZE_OPTIONS.includes(next as IconSizeOption)) update((current) => ({ ...current, iconSize: next as IconSizeOption }));
          }}
          aria-label={t('card.favorites.options.iconSize')}
        >
          {ICON_SIZE_OPTIONS.map((size) => (
            <ToggleGroupItem key={size} value={size}>
              {t(`card.favorites.options.iconSize.${size}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Field>
        <FieldLabel>{t('card.favorites.options.align')}</FieldLabel>
        <ToggleGroup
          type="single"
          variant="outline"
          className="flex-wrap justify-start"
          value={options.align}
          onValueChange={(next) => {
            if (ALIGNS.includes(next as Align)) update((current) => ({ ...current, align: next as Align }));
          }}
          aria-label={t('card.favorites.options.align')}
        >
          {ALIGNS.map((align) => {
            const Icon = ALIGN_ICONS[directionOf(language) === 'rtl' ? MIRROR[align] : align];
            const word = t(`card.favorites.options.align.${align}`);
            return (
              // the trigger sits on a wrapper: on the item itself its data-state (open or closed) replaced the item's pressed state
              <Tooltip key={align}>
                <TooltipTrigger asChild>
                  <span className="inline-flex">
                    <ToggleGroupItem value={align} aria-label={word}>
                      <Icon aria-hidden="true" />
                    </ToggleGroupItem>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{word}</TooltipContent>
              </Tooltip>
            );
          })}
        </ToggleGroup>
      </Field>
      {/* a locked strip adds no name, address or site editing: the options sheet itself says it is built in and offers Duplicate */}
      {locked ? null : (
        <>
          <Separator />
          <Field>
            <FieldLabel htmlFor={nameId}>{t('card.favorites.options.name')}</FieldLabel>
            <Input
              id={nameId}
              value={stripTitle(options, t)}
              onChange={(event) => {
                const name = event.target.value;
                update((current) => ({ ...current, name, nameKey: undefined }));
              }}
            />
          </Field>
          <SourcePicker value={options.source} onChange={(source) => update((current) => ({ ...current, source }))} t={t} />
          {/* a bookmark-folder strip is read-only: its sites are the folder's, so there is nothing to add, edit or reorder here */}
          {!options.source && (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor={addressId}>{t('card.favorites.options.add')}</FieldLabel>
              <div className="flex items-center gap-2">
                <Input
                  id={addressId}
                  inputMode="url"
                  placeholder={t('card.favorites.options.addressHint')}
                  value={draft}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setProblem(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') add();
                  }}
                />
                <Button
                  variant="outline"
                  size="md"
                  shape="square"
                  icon={Plus}
                  aria-label={t('card.favorites.options.addButton')}
                  tooltip={t('card.favorites.options.addButton')}
                  disabled={adding}
                  onClick={add}
                />
              </div>
              {problem && (
                <FieldError>
                  {t(problem === 'exists' ? 'card.favorites.options.addressExists' : 'card.favorites.options.addressInvalid')}
                </FieldError>
              )}
            </Field>
          )}
        </>
      )}
      {sites.length > 0 && !options.source && (
        <>
          {locked && <Separator />}
          <Field>
            <FieldLabel>{t('card.favorites.options.order')}</FieldLabel>
            <SortableList
              items={sites.map((site) => site.id)}
              onReorder={reorder}
              layout="column"
              language={language}
              disabled={orderLocked}
              className="gap-3"
            >
              {sites.map((site) => (
                <SortableItem key={site.id} id={site.id} label={siteName(site, t)}>
                  {locked ? (
                    <div className="flex w-full items-center gap-2">
                      <SiteIcon site={site} />
                      <span className="min-w-0 flex-1 truncate">{siteName(site, t)}</span>
                    </div>
                  ) : (
                    <SiteRow
                      site={site}
                      t={t}
                      onPatch={(patch) => patchSite(site.id, patch)}
                      onRemove={() => update((current) => ({ ...current, sites: current.sites.filter((other) => other.id !== site.id) }))}
                    />
                  )}
                </SortableItem>
              ))}
            </SortableList>
          </Field>
        </>
      )}
    </div>
  );
}
