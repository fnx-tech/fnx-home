/** The skies a visitor can pick. */
export const SKY_IDS = ['garden', 'astrolabe', 'tigris', 'bauhaus', 'ukiyo', 'dunes', 'city', 'aurora'] as const;
export type SkyId = (typeof SKY_IDS)[number];

/** The owner's pick. */
export const DEFAULT_SKY: SkyId = 'astrolabe';

/** Where the choice is kept in the device store, and the version of its shape (a plain sky id). */
export const SKY_STORE_KEY = 'sky';
export const SKY_STORE_VERSION = 1;

export function isSkyId(value: unknown): value is SkyId {
  return SKY_IDS.some((id) => id === value);
}
