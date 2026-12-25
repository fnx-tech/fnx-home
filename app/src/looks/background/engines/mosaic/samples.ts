import credits from './credits.json';

export interface SampleCredit {
  file: string;
  photographer: string;
  profile: string;
  page: string;
}

/** Where each shipped sample photo came from (Unsplash licence). */
export const SAMPLE_CREDITS: readonly SampleCredit[] = credits;

/** The addresses of the sample photos in `public/mosaic-samples/`, shown until a folder is chosen. */
export const SAMPLE_URLS: string[] = SAMPLE_CREDITS.map((credit) => `/mosaic-samples/${credit.file}`);
