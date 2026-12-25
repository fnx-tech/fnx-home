import { Button, Field, FieldLabel, FileInput, Separator, Text } from '@fenix/ui';
import { ExternalLink, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { BackgroundVideo } from '../../backgroundChoice';
import type { BackgroundSettingsProps } from '../../backgroundEngine';
import { ChoiceTile } from '../../ChoiceTile';
import { deleteFiles, keepFiles } from '../../keepFiles';
import { SourceVideo } from '../../SourceVideo';
import { ListedVideos } from './ListedVideos';
import { listedVideo, MOTIONBGS } from './motionbgs';
import { ownVideo, type VideoValue, videosOf } from './videoValue';

/** Our motionbgs.com picks, the visitor's videos as still tiles (a click shows one, Remove deletes its file), then the file pick and the motionbgs.com link. */
export function VideoSettings({ value, onChange, onUse, t, language }: BackgroundSettingsProps<VideoValue>) {
  const videos = videosOf(value);
  const listed = listedVideo(value?.current);
  const shown = ownVideo(value);
  const [failed, setFailed] = useState(false);
  const number = (video: BackgroundVideo) => t('videoN', { n: String(videos.indexOf(video) + 1) });

  async function add(file: File) {
    const kept = await keepFiles([file], ([id]) => {
      const video: BackgroundVideo = { id: crypto.randomUUID(), file: id as string };
      return onChange({ current: video.id, videos: [...videos, video] });
    });
    setFailed(!kept);
  }

  function remove(video: BackgroundVideo) {
    const rest = videos.filter((item) => item.id !== video.id);
    const next: VideoValue = { videos: rest };
    const current = value?.current === video.id ? rest[0]?.id : value?.current;
    if (current !== undefined) next.current = current;
    if (onChange(next) && !rest.some((item) => item.file === video.file)) deleteFiles([video.file]);
  }

  return (
    <div className="flex flex-col gap-5">
      <ListedVideos
        current={listed}
        onUse={(item) => {
          if (onChange({ ...value, videos, current: item.id })) onUse?.();
        }}
        t={t}
        language={language}
      />
      <Separator />
      {shown && (
        <>
          <section className="flex flex-col gap-3">
            <Text weight="semibold">{t('yourVideos')}</Text>
            <fieldset aria-label={t('yourVideos')} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {videos.map((video) => (
                <ChoiceTile
                  key={video.id}
                  testId={`video-${video.id}`}
                  name={number(video)}
                  selected={!listed && video.id === shown.id}
                  onSelect={() => onChange({ ...value, videos, current: video.id })}
                >
                  <SourceVideo file={video.file} play={false} />
                </ChoiceTile>
              ))}
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text size="sm">{number(shown)}</Text>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(shown)}>
                {t('remove')}
              </Button>
            </div>
          </section>
          <Separator />
        </>
      )}
      <section className="flex flex-col gap-3">
        {!shown && !listed && (
          <Text size="sm" tone="muted" data-testid="nothing-added">
            {t('nothingAdded')}
          </Text>
        )}
        <Text weight="semibold">{t('addVideo')}</Text>
        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <Field>
            <FieldLabel>{t('pickVideo')}</FieldLabel>
            <FileInput
              accept="video/mp4"
              locale={language}
              clearAfterPick
              onFiles={(files) => {
                const file = files[0];
                if (file) void add(file);
              }}
            />
          </Field>
          <Button asChild variant="outline">
            <a href={MOTIONBGS} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden />
              {t('findVideo')}
            </a>
          </Button>
        </div>
        <Text size="xs" tone="muted">
          {t('videoNote')}
        </Text>
        {failed && (
          <Text size="xs" tone="error" role="alert">
            {t('saveFailed')}
          </Text>
        )}
      </section>
    </div>
  );
}
