import { type BackgroundPicture, isBackgroundPicture, type PictureSource } from '../../backgroundChoice';

/** The visitor's pictures, and the one shown. A picture is a light and a dark slot; one set means both. */
export interface StaticValue {
  current?: string;
  pictures: BackgroundPicture[];
}

export const isStaticValue = (value: unknown): value is StaticValue =>
  typeof value === 'object' && value !== null && Array.isArray((value as StaticValue).pictures);

export const picturesOf = (value: StaticValue | undefined) => (Array.isArray(value?.pictures) ? value.pictures : []);

/** The picture shown: the current one, else the first. */
export function shownPicture(value: StaticValue | undefined): BackgroundPicture | undefined {
  const pictures = picturesOf(value);
  return pictures.find((item) => item.id === value?.current) ?? pictures[0];
}

/** The slot for the mode; one slot set means both. */
export const sourceFor = (picture: BackgroundPicture | undefined, isDark: boolean): PictureSource | undefined =>
  picture && (isDark ? (picture.dark ?? picture.light) : (picture.light ?? picture.dark));

/** The saved pictures that are well formed, and the current id when it is text. */
export function readStatic(value: unknown): StaticValue | undefined {
  if (!isStaticValue(value)) return undefined;
  const { current, pictures } = value as { current?: unknown; pictures: unknown[] };
  return { ...(typeof current === 'string' ? { current } : {}), pictures: pictures.filter(isBackgroundPicture) };
}
