import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ScrollArea,
  Separator,
  Text,
} from '@fenix/ui';
import { type ReactNode, Suspense, useState } from 'react';
import type { Language } from '../../platform/language/languages';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useColourMode } from '../mode/useColourMode';
import type { BackgroundEngine } from './backgroundEngine';
import { BACKGROUND_ENGINES, engineWords, findEngine } from './backgroundEngines';
import { ChoiceTile } from './ChoiceTile';
import { useBackground } from './useBackground';
import { backgroundWords } from './words';

export interface BackgroundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: Language;
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

/** The large picture of a preview; the caption, if any, sits under it. */
function PreviewFrame({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <figure className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="relative aspect-video overflow-hidden rounded-lg sm:aspect-[21/9]">
        <Suspense fallback={null}>{children}</Suspense>
      </div>
      {caption && (
        <figcaption>
          <Text size="xs" tone="muted">
            {caption}
          </Text>
        </figcaption>
      )}
    </figure>
  );
}

/**
 * The dialog for the page background, built around engines: the engine list at the start third (a sideways strip on a phone),
 * and the clicked engine's large live preview, "Use this" and its own settings in the other two thirds. Settings are saved as
 * they change, whether or not the engine is in use; switching engines loses nothing.
 */
export function BackgroundDialog({ open, onOpenChange, language, store }: BackgroundDialogProps) {
  const t = backgroundWords(language);
  const { engineId, setEngine, settingsOf, setSettings } = useBackground({ store });
  const { isDark } = useColourMode(store ? { store } : {});
  const [clicked, setClicked] = useState<string>();
  const shown = (clicked !== undefined ? findEngine(clicked) : undefined) ?? findEngine(engineId);
  // Closing forgets the clicked engine, so the dialog reopens on the one in use.
  const changeOpen = (next: boolean) => {
    if (!next) setClicked(undefined);
    onOpenChange(next);
  };
  const nameOf = (engine: BackgroundEngine<unknown>) => engineWords(engine.id, language)(engine.nameKey);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent size="xl" locale={language} aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t('background.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
            <ScrollArea orientation="both" className="sm:max-h-96">
              <fieldset aria-label={t('background.engines')} className="flex min-w-0 gap-2 p-1 sm:flex-col">
                {BACKGROUND_ENGINES.map((engine) => (
                  <ChoiceTile
                    key={engine.id}
                    strip
                    testId={`engine-${engine.id}`}
                    name={nameOf(engine)}
                    selected={engine.id === shown?.id}
                    badge={engine.id === engineId ? t('background.inUse') : undefined}
                    onSelect={() => setClicked(engine.id)}
                  >
                    <Suspense fallback={null}>
                      <engine.Preview value={settingsOf(engine.id)} isDark={isDark} />
                    </Suspense>
                  </ChoiceTile>
                ))}
              </fieldset>
            </ScrollArea>
            {shown && (
              <EnginePanel
                key={shown.id}
                engine={shown}
                value={settingsOf(shown.id)}
                inUse={shown.id === engineId}
                isDark={isDark}
                onUse={() => setEngine(shown.id)}
                onChange={(next) => setSettings(shown.id, next)}
                language={language}
              />
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button onClick={() => changeOpen(false)}>{t('background.done')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The clicked engine: its large live preview (light and dark side by side when it has both), the bar with Use this, its settings. */
function EnginePanel({
  engine,
  value,
  inUse,
  isDark,
  onUse,
  onChange,
  language,
}: {
  engine: BackgroundEngine<unknown>;
  value: unknown;
  inUse: boolean;
  isDark: boolean;
  onUse: () => void;
  onChange: (next: unknown) => boolean;
  language: Language;
}) {
  const t = backgroundWords(language);
  const own = engineWords(engine.id, language);
  const { Preview, Settings } = engine;

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:col-span-2" data-testid="engine-preview">
      {engine.usesColourMode ? (
        <div className="grid grid-cols-2 gap-3">
          <PreviewFrame caption={t('background.light')}>
            <Preview value={value} isDark={false} />
          </PreviewFrame>
          <PreviewFrame caption={t('background.dark')}>
            <Preview value={value} isDark />
          </PreviewFrame>
        </div>
      ) : (
        <PreviewFrame>
          <Preview value={value} isDark={isDark} />
        </PreviewFrame>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <Text weight="semibold">{own(engine.nameKey)}</Text>
            {inUse && <Badge>{t('background.inUse')}</Badge>}
          </div>
          <Text size="sm" tone="muted">
            {own(engine.descriptionKey)}
          </Text>
        </div>
        <Button size="sm" disabled={inUse} onClick={onUse}>
          {t('background.use')}
        </Button>
      </div>
      <Separator />
      <Suspense fallback={null}>
        <Settings value={value} onChange={onChange} onUse={inUse ? undefined : onUse} t={own} language={language} />
      </Suspense>
    </div>
  );
}
