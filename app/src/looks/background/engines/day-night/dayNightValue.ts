import { DEFAULT_SKY, isSkyId, type SkyId } from '../../../sky/skyIds';

/** The scene whose sky follows the hours of the day. */
export interface DayNightValue {
  scene: SkyId;
}

export const sceneOf = (value: DayNightValue | undefined): SkyId => (isSkyId(value?.scene) ? value.scene : DEFAULT_SKY);
