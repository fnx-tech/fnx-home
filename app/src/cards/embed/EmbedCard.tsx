import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@fenix/ui';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { useCardCommand } from '../../platform/cards/useCardCommand';
import { useFitCount } from '../../platform/cards/useFitCount';
import { type EmbedOptions, embedAddress, readOptions, SANDBOX } from './options';

/** The visitor's page, straight inside the card's one Fenix frame, in a sandboxed frame, with an Open in new tab button for sites that refuse framing; with no usable address, an empty state that asks for one. */
export function EmbedCard({ box }: { box: CardBox & { options?: EmbedOptions } }) {
  const options = readOptions(box.options);
  // the right-click menu's Reload: a new key makes the frame load its page again
  const [loads, setLoads] = useState(0);
  useCardCommand(box.id, 'reload', () => setLoads((count) => count + 1));
  const address = embedAddress(options);
  // The empty state keeps what fits whole: the title first, then the button that sets the address, then the description.
  const fit = useFitCount(box.openOptions ? 3 : 2);
  // the gallery's preview is a still picture: it never loads an outside page
  if (!address || box.preview) {
    const wrong = options.address.trim() !== '' && !address;
    return (
      <div className="size-full [container-type:size]">
        {/* Under 12 rem high Fenix's own 48 px padding would leave no room for the title, so it is trimmed to 12 px. */}
        <Empty ref={fit.ref} className="h-full overflow-hidden [@container(max-height:12rem)]:gap-3 [@container(max-height:12rem)]:p-3">
          <EmptyHeader className="order-1" hidden={fit.count < 1}>
            <EmptyTitle>{box.t(wrong ? 'card.embed.invalid' : 'card.embed.empty')}</EmptyTitle>
          </EmptyHeader>
          {box.openOptions && (
            <EmptyContent className="order-3" hidden={fit.count < 2}>
              <Button variant="outline" onClick={box.openOptions}>
                {box.t('card.embed.set-address')}
              </Button>
            </EmptyContent>
          )}
          <EmptyHeader className="order-2" hidden={fit.count < (box.openOptions ? 3 : 2)}>
            <EmptyDescription>{box.t(wrong ? 'card.embed.invalid-hint' : 'card.embed.empty-hint')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }
  // in edit mode the grid root carries `.fenix-anchor-grid--editing`; the frame then lets the pointer through to the drag handle and resize grip
  const title = options?.name?.trim() || box.t(`card.embed.preset.${options?.preset ?? 'custom'}`);
  return (
    <div className="flex size-full flex-col [container-type:size]">
      <div className="relative min-h-0 flex-1">
        <iframe
          key={loads}
          src={address}
          title={title}
          sandbox={SANDBOX}
          referrerPolicy="no-referrer"
          loading="lazy"
          className="size-full border-0 [.fenix-anchor-grid--editing_&]:pointer-events-none"
        />
        <span className="absolute end-2 top-2 opacity-80 focus-within:opacity-100 hover:opacity-100 [@container(min-height:12rem)]:hidden [.fenix-anchor-grid--editing_&]:pointer-events-none">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button asChild variant="outline" size="sm" shape="square">
                <a href={address} target="_blank" rel="noopener noreferrer" aria-label={box.t('card.embed.open-new-tab')}>
                  <ExternalLink />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>{box.t('card.embed.open-new-tab')}</TooltipContent>
          </Tooltip>
        </span>
      </div>
      {/* A page that refuses framing gives the browser no event a page can read, so every frame carries this line; a card under 12 rem high keeps only the icon above. */}
      <div className="hidden items-center justify-between gap-2 px-2 py-1 [@container(min-height:12rem)]:flex [.fenix-anchor-grid--editing_&]:pointer-events-none">
        <Text size="xs" tone="muted">
          {box.t('card.embed.blocked')}
        </Text>
        <Button asChild variant="outline" size="sm" className="shrink-0">
          <a href={address} target="_blank" rel="noopener noreferrer">
            <ExternalLink aria-hidden />
            {box.t('card.embed.open-new-tab')}
          </a>
        </Button>
      </div>
    </div>
  );
}
