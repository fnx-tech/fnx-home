import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { DEFAULT_DENSITY, DENSITY_KEY, DENSITY_VERSION, type GridDensity, isGridDensity } from './gridDensity';

export interface UseGridDensityReturn {
  density: GridDensity;
  setDensity: (patch: Partial<GridDensity>) => void;
  reset: () => void;
}

/** The visitor's grid spacing and square size, kept on the device; the defaults when nothing usable is saved. */
export function useGridDensity(store?: DeviceStore): UseGridDensityReturn {
  const { value, setValue, removeValue } = useStoredValue<GridDensity>(DENSITY_KEY, { version: DENSITY_VERSION, store });
  const density = isGridDensity(value) ? value : DEFAULT_DENSITY;
  return { density, setDensity: (patch) => setValue({ ...density, ...patch }), reset: removeValue };
}
