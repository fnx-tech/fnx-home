import { Button, Card, Slider, Text, useStillMotion } from '@fenix/ui';
import { Download, Pause, Play, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { inLanguage, type Language } from '../../../../platform/language/languages';
import type { EngineWords } from '../../backgroundEngine';
import { ChoiceTile } from '../../ChoiceTile';
import { LISTED_VIDEOS, type ListedVideo } from './motionbgs';

/** "Video: motionbgs.com", leading to the video's page. Shown wherever a listed video is in use. */
export function ListedCredit({ item, t }: { item: ListedVideo; t: EngineWords }) {
  return (
    <Button asChild size="xs" variant="link" className="self-start px-0">
      <a href={item.page} target="_blank" rel="noopener" data-testid="motionbgs-credit">
        {t('credit')}
      </a>
    </Button>
  );
}

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);

/** Seconds as m:ss. */
function clock(seconds: number) {
  const whole = Math.floor(Number.isFinite(seconds) ? seconds : 0);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The poster; while the pointer is over it (or pressing it) the video plays in its place, unless motion is reduced. */
function TilePicture({ item }: { item: ListedVideo }) {
  const isStill = useStillMotion();
  const [moving, setMoving] = useState(false);
  return (
    <div
      className="size-full bg-surface-inset"
      onPointerEnter={() => setMoving(true)}
      onPointerDown={() => setMoving(true)}
      onPointerLeave={() => setMoving(false)}
      onPointerCancel={() => setMoving(false)}
    >
      {moving && !isStill ? (
        <video src={item.video} poster={item.poster} muted loop playsInline autoPlay className="size-full object-cover" />
      ) : (
        <img src={item.poster} alt="" loading="lazy" className="size-full object-cover" />
      )}
    </div>
  );
}

interface PreviewPanelProps {
  item: ListedVideo;
  inUse: boolean;
  onUse: () => void;
  onClose: () => void;
  t: EngineWords;
  language: Language;
}

/** The opened video with a timeline: play or pause it, drag the slider to any moment, then use it or download it from its page. */
function PreviewPanel({ item, inUse, onUse, onClose, t, language }: PreviewPanelProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);

  function toggle() {
    const element = video.current;
    if (!element) return;
    if (element.paused) element.play().catch(() => setPlaying(false));
    else element.pause();
  }

  function seek(at: number) {
    if (video.current) video.current.currentTime = at;
    setTime(at);
  }

  return (
    <Card padding="none" className="flex flex-col gap-3 p-3" data-testid="listed-preview">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <Text weight="semibold" className="truncate">
            {inLanguage(item.title, language)}
          </Text>
          <Text size="xs" tone="muted">
            {t('size', { mb: megabytes(item.bytes) })}
          </Text>
        </div>
        <Button size="sm" shape="square" variant="ghost" icon={X} aria-label={t('close')} onClick={onClose} />
      </div>
      <div className="relative aspect-video w-full overflow-hidden rounded-md bg-surface-inset">
        <video
          ref={video}
          src={item.video}
          poster={item.poster}
          muted
          loop
          playsInline
          preload="metadata"
          className="size-full object-cover"
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
      </div>
      <div className="flex items-center gap-3">
        <Button
          size="sm"
          shape="square"
          variant="outline"
          icon={playing ? Pause : Play}
          aria-label={t(playing ? 'pause' : 'play')}
          onClick={toggle}
        />
        <Slider
          className="flex-1"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.1}
          value={[Math.min(time, duration > 0 ? duration : 1)]}
          disabled={!(duration > 0)}
          onValueChange={([at]) => at !== undefined && seek(at)}
          aria-label={t('timeline')}
        />
        <Text size="xs" tone="muted" className="shrink-0 tabular-nums">
          <bdi>
            {clock(time)} / {clock(duration)}
          </bdi>
        </Text>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onUse} disabled={inUse}>
          {t(inUse ? 'inUse' : 'use')}
        </Button>
        <Button asChild size="sm" variant="outline">
          <a href={item.page} target="_blank" rel="noopener">
            <Download aria-hidden />
            {t('download')}
          </a>
        </Button>
      </div>
      <ListedCredit item={item} t={t} />
    </Card>
  );
}

interface ListedVideosProps {
  /** The listed video in use, if any. */
  current: ListedVideo | undefined;
  onUse: (item: ListedVideo) => void;
  t: EngineWords;
  language: Language;
}

/** Our picks from motionbgs.com as poster tiles; a tile opens its preview panel. */
export function ListedVideos({ current, onUse, t, language }: ListedVideosProps) {
  const [opened, setOpened] = useState<ListedVideo>();
  return (
    <section className="flex flex-col gap-3">
      <Text weight="semibold">{t('listed')}</Text>
      <fieldset aria-label={t('listed')} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {LISTED_VIDEOS.map((item) => (
          <ChoiceTile
            key={item.id}
            testId={`listed-${item.id}`}
            name={inLanguage(item.title, language)}
            selected={item.id === (opened ?? current)?.id}
            {...(item.id === current?.id ? { badge: t('inUse') } : {})}
            onSelect={() => setOpened(item)}
          >
            <TilePicture item={item} />
          </ChoiceTile>
        ))}
      </fieldset>
      {opened && (
        <PreviewPanel
          key={opened.id}
          item={opened}
          inUse={opened.id === current?.id}
          onUse={() => onUse(opened)}
          onClose={() => setOpened(undefined)}
          t={t}
          language={language}
        />
      )}
      {current && !opened && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text size="sm">{inLanguage(current.title, language)}</Text>
          <ListedCredit item={current} t={t} />
        </div>
      )}
      <Text size="xs" tone="muted">
        {t('listedNote')}
      </Text>
    </section>
  );
}
