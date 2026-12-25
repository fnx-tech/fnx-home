import type { SkyState } from '../skyState';

/** What every scene draws from. */
export interface SceneProps {
  state: SkyState;
  /** An id unique to this drawing, for its gradients and filters: two skies on one page must not share them. */
  idOf: (name: string) => string;
  /** False when motion is still: the scene then holds no animation at all. */
  isAnimated: boolean;
}

/** A point on an arc of the scene for the body's place on it. */
export type ArcPoint = readonly [number, number];
