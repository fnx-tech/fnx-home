import { type BackgroundVideo, isBackgroundVideo } from '../../backgroundChoice';

/** The visitor's videos (files in the file area), and the one shown: one of theirs, or a listed video's id (`motionbgs.ts`). */
export interface VideoValue {
  current?: string;
  videos: BackgroundVideo[];
}

export const videosOf = (value: VideoValue | undefined) => (Array.isArray(value?.videos) ? value.videos : []);

/** The visitor's own video to show: the current one, else the first. */
export function ownVideo(value: VideoValue | undefined): BackgroundVideo | undefined {
  const videos = videosOf(value);
  return videos.find((item) => item.id === value?.current) ?? videos[0];
}

/** The saved videos that are well formed, and the current id when it is text. */
export function readVideo(value: unknown): VideoValue | undefined {
  if (typeof value !== 'object' || value === null || !Array.isArray((value as { videos?: unknown }).videos)) return undefined;
  const { current, videos } = value as { current?: unknown; videos: unknown[] };
  return { ...(typeof current === 'string' ? { current } : {}), videos: videos.filter(isBackgroundVideo) };
}
