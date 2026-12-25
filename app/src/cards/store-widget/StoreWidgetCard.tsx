import { Badge, Button } from '@fenix/ui';
import { EllipsisVertical } from 'lucide-react';
import { useState } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { useCardCommand } from '../../platform/cards/useCardCommand';
import { MissingFile } from './MissingFile';
import { Notice } from './Notice';
import { FRAME_SANDBOX, nameOf, readOptions, type StoreWidgetOptions } from './options';
import { useFrameBridge } from './useFrameBridge';
import { useKeptCode } from './useKeptCode';

type Box = CardBox & { options?: StoreWidgetOptions };

/**
 * A widget the visitor added, in a sealed frame. Every message from the frame is checked here (`useFrameBridge`); the widget's
 * code never runs in the page. The gallery's preview draws no frame.
 */
export function StoreWidgetCard({ box }: { box: Box }) {
  const options = box.options === undefined ? undefined : readOptions(box.options);
  const [attempt, setAttempt] = useState(0);
  useCardCommand(box.id, 'reload', () => setAttempt((count) => count + 1));
  const title = options ? nameOf(options, box.language) : undefined;

  if (!options?.id || !options.info)
    return <Notice box={box} title={box.t('card.store-widget.empty')} hint={box.t('card.store-widget.empty-hint')} />;
  if (box.preview) {
    const sizes = options.info.sizes.map((size) => `${size.w}x${size.h}`).join(', ');
    return (
      <Notice
        box={box}
        title={title ?? options.id}
        hint={
          <>
            {`${box.t('card.store-widget.sizes')} `}
            <bdi dir="ltr">{sizes}</bdi>
          </>
        }
      />
    );
  }
  if (options.withdrawn) {
    return (
      <Notice
        box={box}
        kind="withdrawn"
        title={box.t('card.store-widget.withdrawn')}
        shortTitle={box.t('card.store-widget.withdrawn-short')}
        hint={options.withdrawn}
      />
    );
  }
  return <Running key={attempt} box={box} options={options} title={title ?? options.id} reload={() => setAttempt((count) => count + 1)} />;
}

interface RunningProps {
  box: Box;
  options: StoreWidgetOptions;
  title: string;
  reload: () => void;
}

/** The kept file, then the frame. `key` is the attempt, so a retry starts clean. */
function Running({ box, options, title, reload }: RunningProps) {
  const code = useKeptCode(options, 0);
  if (code.state === 'loading') return <Notice box={box} title={box.t('card.store-widget.loading')} />;
  if (code.state === 'missing') return <MissingFile box={box} options={options} />;
  if (code.state === 'offline') {
    return (
      <Notice
        box={box}
        kind="offline"
        title={box.t('card.store-widget.offline')}
        shortTitle={box.t('card.store-widget.offline-short')}
        hint={box.t('card.store-widget.offline-hint')}
        action={{ label: box.t('card.store-widget.retry'), run: reload }}
      />
    );
  }
  if (code.state === 'failed')
    return (
      <Notice
        box={box}
        kind="failed"
        title={box.t('card.store-widget.failed')}
        shortTitle={box.t('card.store-widget.failed-short')}
        hint={box.t('card.store-widget.failed-hint')}
        action={{ label: box.t('card.store-widget.retry'), run: reload }}
      />
    );
  return <Frame box={box} options={options} title={title} page={code.page} reload={reload} />;
}

interface FrameProps extends RunningProps {
  page: string;
}

function Frame({ box, options, title, page, reload }: FrameProps) {
  const { status, tooLarge, frameRef } = useFrameBridge({
    w: box.w,
    h: box.h,
    language: box.language,
    settings: options.settings,
    onSave: (settings) => box.setOptions?.({ ...options, settings }),
  });
  if (status === 'failed')
    return (
      <Notice
        box={box}
        kind="failed"
        title={box.t('card.store-widget.failed')}
        shortTitle={box.t('card.store-widget.failed-short')}
        hint={box.t('card.store-widget.failed-hint')}
        action={{ label: box.t('card.store-widget.retry'), run: reload }}
      />
    );
  if (status === 'navigated')
    return (
      <Notice
        box={box}
        kind="navigated"
        title={box.t('card.store-widget.navigated')}
        shortTitle={box.t('card.store-widget.navigated-short')}
        hint={box.t('card.store-widget.navigated-hint')}
      />
    );
  const openMenu = (button: HTMLElement) => {
    const { left, width, bottom } = button.getBoundingClientRect();
    button.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: left + width / 2, clientY: bottom }),
    );
  };
  const beta = options.tier === 'beta' && options.from === 'store';
  return (
    <div className="relative flex size-full flex-col">
      {(beta || tooLarge) && (
        <div className="flex flex-wrap gap-1 p-1">
          {beta && (
            <Badge tone="warning" size="sm">
              {box.t('card.store-widget.beta')}
            </Badge>
          )}
          {tooLarge && (
            <Badge tone="error" size="sm">
              {box.t('card.store-widget.too-large')}
            </Badge>
          )}
        </div>
      )}
      {/* The frame takes the right click, so the page's card menu opens from this button: it sends the same contextmenu event. */}
      <Button
        size="2xs"
        shape="square"
        variant="ghost"
        icon={EllipsisVertical}
        aria-label={box.t('card.store-widget.menu.open')}
        className="absolute end-1 top-1 z-10 [.fenix-anchor-grid--editing_&]:hidden"
        onClick={(event) => openMenu(event.currentTarget)}
      />
      <iframe
        ref={frameRef}
        srcDoc={page}
        title={title}
        sandbox={FRAME_SANDBOX}
        referrerPolicy="no-referrer"
        loading="lazy"
        className="min-h-0 w-full flex-1 border-0 [.fenix-anchor-grid--editing_&]:pointer-events-none"
      />
    </div>
  );
}
