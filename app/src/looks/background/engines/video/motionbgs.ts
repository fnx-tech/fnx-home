/** A video on motionbgs.com that the visitor can use as it is: the page plays it straight from their site, nothing is copied. */
export interface ListedVideo {
  /** Stored as the engine's `current`; never the id of a visitor's own video (those are UUIDs). */
  id: string;
  title: { en: string; ar: string };
  /** The video's page on motionbgs.com: where Download and the credit lead. */
  page: string;
  /** The MP4 their own page plays (960x540). */
  video: string;
  poster: string;
  /** The MP4's size in bytes, read from the file on 2026-10-22. */
  bytes: number;
}

export const MOTIONBGS = 'https://motionbgs.com/';

/** The engine's one outside address (FT-C5). */
export const VIDEO_OUTSIDE = [
  {
    address: 'https://motionbgs.com (the video files and their poster pictures, under /media/ and /i/c/)',
    reason: 'Plays a listed video and shows its poster straight from motionbgs.com; nothing is copied to fnx.tools.',
    when: 'when the visitor picks or uses a listed video, and while the picker shows its posters',
  },
] as const;

const listed = (id: string, media: number, en: string, ar: string, bytes: number, poster = `${id}.3840x2160.jpg`): ListedVideo => ({
  id: `motionbgs:${id}`,
  title: { en, ar },
  page: `${MOTIONBGS}${id}`,
  video: `${MOTIONBGS}media/${media}/${id}.960x540.mp4`,
  poster: `${MOTIONBGS}i/c/960x540/media/${media}/${poster}`,
  bytes,
});

/** Calm nature loops from https://motionbgs.com/tag:nature/, each address read from its page. */
export const LISTED_VIDEOS: readonly ListedVideo[] = [
  listed('snowfall-in-forest', 1041, 'Snowfall in Forest', 'تساقط الثلج في الغابة', 3214192, 'snowfall-in-forest.jpg'),
  listed('mystic-forest-glow', 10280, 'Mystic Forest Glow', 'وهج الغابة الساحرة', 1010821),
  listed('koi-pond-serenity', 10221, 'Koi Pond Serenity', 'هدوء بركة أسماك الكوي', 997780),
  listed('lake-near-forest-hills', 9430, 'Lake Near Forest Hills', 'بحيرة عند تلال الغابة', 994360),
  listed('rainy-forest', 3510, 'Rainy Forest', 'غابة ماطرة', 441290, 'rainy-forest.jpg'),
  listed('alpine-waterfall', 10042, 'Alpine Waterfall', 'شلال في جبال الألب', 1012406),
  listed('mist-over-the-pines', 9136, 'Mist Over the Pines', 'ضباب فوق أشجار الصنوبر', 985524),
  listed('summer-mountain-paradise', 9964, 'Summer Mountain Paradise', 'جنّة جبلية في الصيف', 997404),
  listed('night-sky', 3339, 'Night Sky', 'سماء الليل', 103263, 'night-sky.jpg'),
  listed('blue-moonlight-lake', 5007, 'Blue Moonlight Lake', 'بحيرة تحت ضوء القمر الأزرق', 728666, 'blue-moonlight-lake.jpg'),
  listed('twilight-at-mount-fuji', 9962, 'Twilight at Mount Fuji', 'الغسق عند جبل فوجي', 1002198),
  listed('hydrangeas-rain', 7362, 'Hydrangeas in Gentle Rain', 'أزهار الهيدرانجيا تحت مطر خفيف', 757920),
];

export const listedVideo = (id: string | undefined) => LISTED_VIDEOS.find((item) => item.id === id);

/** The id of the video engine (`engine.tsx`), kept here so the footer can name it without importing the engine. */
export const VIDEO_ENGINE = 'video';

/** The motionbgs.com page to credit while `engineId` is the video engine showing a listed video; undefined for any other background. */
export function videoCreditPage(engineId: string, settings: { current?: string } | undefined): string | undefined {
  return engineId === VIDEO_ENGINE ? listedVideo(settings?.current)?.page : undefined;
}
